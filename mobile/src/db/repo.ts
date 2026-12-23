import type { Consent, Entity, ForecastDay, GroupMember, HeatAlert, Op, Product, Profile, PullResult, PushResult, ServerScore, TrainingModule } from '@shared/api';
import bundledModules from '@shared/modules.json';
import { DEFAULT_RULES, type RiskRules } from '@shared/risk';
import type { Db, Sql } from './db';

/** Petites valeurs gardées sous forme clé / JSON. */
interface Kv {
  token: string | null; device_id: string; cursor: string | null; onboarded: boolean; profile: Profile;
  score: ServerScore | null; rules: RiskRules; forecast: ForecastDay[]; zones: PullResult['zones'];
  facilities: PullResult['facilities']; group: GroupMember[]; completed: string[]; reentry_hours: number;
  attempts: number; retry_at: number; last_sync: string | null; notified: number[]; push_token: string | null;
}
const DEFAULTS: Kv = {
  token: null, device_id: '', cursor: null, onboarded: false,
  profile: { uuid: null, name: null, role: 'worker', lang: 'fr', crop: null, zone_id: null, consents: [] },
  score: null, rules: DEFAULT_RULES, forecast: [], zones: [], facilities: [], group: [], completed: [], reentry_hours: 48,
  attempts: 0, retry_at: 0, last_sync: null, notified: [], push_token: null,
};

export interface OutboxRow {
  seq: number; client_uuid: string; entity: Entity; op: 'create' | 'update'; subject_uuid: string | null; payload: string;
  client_ts: string; status: 'pending' | 'sent' | 'rejected'; reason: string | null;
}

export class Repo {
  constructor(private readonly db: Db, private readonly now: () => Date = () => new Date()) {}

  async get<K extends keyof Kv>(key: K): Promise<Kv[K]> {
    const [row] = await this.db.all<{ value: string }>('SELECT value FROM kv WHERE key = ?', key);
    return row ? (JSON.parse(row.value) as Kv[K]) : DEFAULTS[key];
  }

  set<K extends keyof Kv>(key: K, value: Kv[K], sql: Sql = this.db) {
    return sql.run('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, JSON.stringify(value));
  }

  /** Toute saisie passe par ici : elle est sur le téléphone avant toute tentative d'envoi. */
  enqueue(uuid: string, entity: Entity, payload: Record<string, unknown>, subject: string | null = null, sql: Sql = this.db) {
    return sql.run('INSERT INTO outbox (client_uuid, entity, op, subject_uuid, payload, client_ts) VALUES (?, ?, ?, ?, ?, ?)',
      uuid, entity, entity === 'profile' ? 'update' : 'create', subject, JSON.stringify(payload), this.now().toISOString());
  }

  /** Change un consentement sur le téléphone et prépare son envoi, d'un seul bloc. */
  async setConsent(uuid: string, purpose: Consent, granted: boolean, version: string, subject: string | null = null) {
    const change = (list: Consent[]) => (granted ? [...new Set([...list, purpose])] : list.filter((c) => c !== purpose));
    const profile = await this.get('profile');
    const group = await this.get('group');
    await this.db.transaction(async (tx) => {
      if (subject) {
        await this.set('group', group.map((m) => (m.uuid === subject ? { ...m, consents: change(m.consents) } : m)), tx);
      } else {
        await this.set('profile', { ...profile, consents: change(profile.consents) }, tx);
        await this.set('score', null, tx); // le score du serveur ne tient pas encore compte de ce choix
      }
      await this.enqueue(uuid, 'consent', { purpose, granted, version }, subject, tx);
    });
  }

  async updateProfile(uuid: string, change: Partial<Pick<Profile, 'lang' | 'crop' | 'zone_id' | 'role' | 'name'>>) {
    const profile = await this.get('profile');
    await this.db.transaction(async (tx) => {
      await this.set('profile', { ...profile, ...change }, tx);
      if ('zone_id' in change) {
        // Météo et alertes de l'ancien village : à oublier tout de suite.
        await this.set('forecast', [], tx);
        await this.set('score', null, tx);
        await this.set('cursor', null, tx);
        await tx.run('DELETE FROM items WHERE kind = ?', 'alert');
      }
      await this.enqueue(uuid, 'profile', change, null, tx);
    });
  }

  async addMember(member: GroupMember, version: string) {
    const group = await this.get('group');
    await this.db.transaction(async (tx) => {
      await this.set('group', [...group, member], tx);
      await this.enqueue(member.uuid, 'assisted_worker', {
        name: member.name, crop: member.crop, zone_id: member.zone_id, consent_version: version,
        consents: { collecte: true, sante: member.consents.includes('sante'), partage: member.consents.includes('partage') },
      }, null, tx);
    });
  }

  async completeModule(uuid: string, slug: string) {
    const completed = await this.get('completed');
    if (completed.includes(slug)) return;
    await this.db.transaction(async (tx) => {
      await this.set('completed', [...completed, slug], tx);
      await this.enqueue(uuid, 'module_progress', { module_slug: slug }, null, tx);
    });
  }

  async pendingOps(limit: number): Promise<Op[]> {
    const rows = await this.db.all<OutboxRow>("SELECT * FROM outbox WHERE status = 'pending' ORDER BY seq LIMIT ?", limit);
    return rows.map((r) => ({
      client_uuid: r.client_uuid, entity: r.entity, op: r.op, client_ts: r.client_ts,
      ...(r.subject_uuid ? { subject_uuid: r.subject_uuid } : {}), payload: JSON.parse(r.payload) as Record<string, unknown>,
    }));
  }

  /** Renvoie le nombre d'opérations réglées. */
  settle(result: PushResult): Promise<number> {
    const at = this.now().toISOString();
    return this.db.transaction(async (tx) => {
      for (const uuid of result.accepted) {
        await tx.run("UPDATE outbox SET status = 'sent', reason = NULL, sent_at = ? WHERE client_uuid = ?", at, uuid);
      }
      for (const r of result.rejected) {
        await tx.run("UPDATE outbox SET status = 'rejected', reason = ?, sent_at = ? WHERE client_uuid = ?", r.message, at, r.client_uuid);
      }
      return result.accepted.length + result.rejected.length;
    });
  }

  history(sinceIso: string): Promise<OutboxRow[]> {
    return this.db.all<OutboxRow>("SELECT * FROM outbox WHERE status <> 'rejected' AND client_ts >= ? ORDER BY seq DESC", sinceIso);
  }

  rejected(): Promise<OutboxRow[]> {
    return this.db.all<OutboxRow>("SELECT * FROM outbox WHERE status = 'rejected' ORDER BY seq DESC LIMIT 20");
  }

  async pendingCount(): Promise<number> {
    return (await this.db.all<{ n: number }>("SELECT count(*) AS n FROM outbox WHERE status = 'pending'"))[0]!.n;
  }

  async applyPull(pull: PullResult) {
    // Une modification locale pas encore envoyée ne doit pas être effacée par l'ancienne version du serveur.
    await this.db.transaction(async (tx) => {
      const waiting = new Set((await tx.all<{ entity: Entity }>("SELECT DISTINCT entity FROM outbox WHERE status = 'pending'")).map((r) => r.entity));
      if (!waiting.has('profile') && !waiting.has('consent')) await this.set('profile', pull.profile, tx);
      if (!waiting.has('assisted_worker') && !waiting.has('consent')) await this.set('group', pull.group, tx);
      if (!waiting.has('module_progress')) await this.set('completed', pull.completed_modules, tx);
      await this.set('score', pull.score, tx);
      await this.set('rules', pull.risk_rules.value, tx);
      await this.set('forecast', pull.forecast, tx);
      await this.set('zones', pull.zones, tx);
      await this.set('facilities', pull.facilities, tx);
      await this.set('reentry_hours', pull.default_reentry_hours, tx);
      const put = (kind: string, id: string | number, value: unknown) =>
        tx.run('INSERT INTO items (kind, id, value) VALUES (?, ?, ?) ON CONFLICT (kind, id) DO UPDATE SET value = excluded.value', kind, String(id), JSON.stringify(value));
      for (const p of pull.products) await put('product', p.id, p);
      for (const m of pull.modules) await put('module', m.slug, m);
      for (const a of pull.alerts) await put('alert', a.id, a);
      await this.set('cursor', pull.cursor, tx);
      await this.set('last_sync', this.now().toISOString(), tx);
    });
  }

  private async items<T>(kind: string): Promise<T[]> {
    return (await this.db.all<{ value: string }>('SELECT value FROM items WHERE kind = ?', kind)).map((r) => JSON.parse(r.value) as T);
  }

  async products() {
    return (await this.items<Product>('product')).filter((p) => p.active).sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Les modules livrés avec l'application servent jusqu'à la première synchronisation. */
  async modules(): Promise<TrainingModule[]> {
    const items = await this.items<TrainingModule>('module');
    const all = items.length ? items : bundledModules.map((m, i) => ({ ...m, position: i + 1, active: true, audios: [] }));
    return all.filter((m) => m.active).sort((a, b) => a.position - b.position);
  }

  async alerts() {
    return (await this.items<HeatAlert>('alert')).sort((a, b) => b.valid_from.localeCompare(a.valid_from));
  }

  /** Efface du téléphone ce qui a été envoyé il y a plus de 30 jours. */
  async purge() {
    const limit = new Date(this.now().getTime() - 30 * 86_400_000).toISOString();
    await this.db.run("DELETE FROM outbox WHERE status <> 'pending' AND sent_at < ?", limit);
    for (const alert of await this.alerts()) {
      if (alert.valid_to < limit) await this.db.run("DELETE FROM items WHERE kind = 'alert' AND id = ?", String(alert.id));
    }
  }

  /** Déconnexion : rien ne doit rester pour la personne suivante sur un téléphone partagé. */
  wipe() {
    return this.db.transaction(async (tx) => {
      for (const table of ['kv', 'outbox', 'items']) await tx.run(`DELETE FROM ${table}`);
    });
  }
}
