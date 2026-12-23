import type { Consent, GroupMember, HeatAlert, Lang, Product, Profile, PullResult, TrainingModule } from '@shared/api';
import type { EpiItem, Severity } from '@shared/risk';
import * as Crypto from 'expo-crypto';
import { create } from 'zustand';
import { openDb } from './db/open';
import { type OutboxRow, Repo } from './db/repo';
import { type Key, translate } from './i18n';
import { type Advice, dailyAdvice } from './lib/advice';
import { type ExposurePayload, localDay, todayScore, type TodayScore } from './lib/score';
import { api, ApiError } from './sync/client';
import { SyncEngine, type SyncOutcome } from './sync/engine';

/** À augmenter dès que le texte d'un consentement change : l'accord est lié à une version. */
export const CONSENT_VERSION = '2027-01';

export interface Treatment { uuid: string; product: string | null; field: string | null; until: Date }
interface State {
  ready: boolean; failed: boolean; onboarded: boolean; signedIn: boolean; profile: Profile; group: GroupMember[];
  /** Personne pour qui l'animateur saisit ; null = soi-même. */
  subject: GroupMember | null;
  score: TodayScore | null; advice: Advice | null; pending: number; rejected: OutboxRow[]; syncing: boolean; outcome: SyncOutcome | null; lastSync: string | null;
  products: Product[]; modules: TrainingModule[]; completed: string[]; alerts: HeatAlert[]; treatments: Treatment[];
  zones: PullResult['zones']; facilities: PullResult['facilities']; reentryHours: number;
}

export const useStore = create<State>(() => ({
  ready: false, failed: false, onboarded: false, signedIn: false,
  profile: { uuid: null, name: null, role: 'worker', lang: 'fr', crop: null, zone_id: null, consents: [] }, group: [], subject: null,
  score: null, advice: null, pending: 0, rejected: [], syncing: false, outcome: null, lastSync: null, products: [], modules: [], completed: [], alerts: [],
  treatments: [], zones: [], facilities: [], reentryHours: 48,
}));

let opening: Promise<{ repo: Repo; engine: SyncEngine }> | null = null;

/** Ouvre la base une seule fois, que l'on vienne de l'écran ou de la tâche de fond. */
export function services() {
  opening ??= openDb().then(async (db) => {
    const repo = new Repo(db);
    if (!(await repo.get('device_id'))) await repo.set('device_id', Crypto.randomUUID());
    return { repo, engine: new SyncEngine(repo, api) };
  }).catch((error) => { opening = null; throw error; });
  return opening;
}
const uuid = () => Crypto.randomUUID();

export async function refresh() {
  const { repo } = await services();
  const [onboarded, token, profile, group, products, modules, completed, alerts, zones, facilities, reentryHours, forecast, rules, server, pending, rejected, lastSync] =
    await Promise.all([repo.get('onboarded'), repo.get('token'), repo.get('profile'), repo.get('group'), repo.products(), repo.modules(), repo.get('completed'),
      repo.alerts(), repo.get('zones'), repo.get('facilities'), repo.get('reentry_hours'), repo.get('forecast'), repo.get('rules'), repo.get('score'),
      repo.pendingCount(), repo.rejected(), repo.get('last_sync')]);
  const now = new Date();
  const rows = await repo.history(new Date(now.getTime() - 60 * 86_400_000).toISOString());
  const subject = group.find((m) => m.uuid === useStore.getState().subject?.uuid) ?? null;
  const names = new Map(products.map((p) => [p.id, p.name]));
  const treatments = rows.filter((r) => r.entity === 'treatment' && (r.subject_uuid ?? null) === (subject?.uuid ?? null)).map((r) => {
    const p = JSON.parse(r.payload) as { product_id: number | null; field_name: string | null; treated_at: string; reentry_hours: number };
    return { uuid: r.client_uuid, product: p.product_id === null ? null : names.get(p.product_id) ?? null, field: p.field_name,
      until: new Date(Date.parse(p.treated_at) + p.reentry_hours * 3_600_000) };
  });
  const score = todayScore({ now, rows, consents: (subject ?? profile).consents, forecast, products, rules, server, subject: subject?.uuid ?? null });
  const advice = dailyAdvice({ now, forecast, rows, subject: subject?.uuid ?? null, treatments });
  useStore.setState({ ready: true, onboarded, signedIn: token !== null, profile, group, subject, products, modules, completed, alerts, zones, facilities,
    reentryHours, score, advice, pending, rejected, lastSync, treatments });
}

/** Lance un envoi puis met l'écran à jour. Ne lève jamais d'erreur : la saisie est déjà en sécurité. */
export async function sync(force = false): Promise<SyncOutcome> {
  const { engine } = await services();
  useStore.setState({ syncing: true });
  let outcome: SyncOutcome = 'error';
  try {
    outcome = await engine.sync(force);
  } finally {
    useStore.setState({ syncing: false, ...(outcome === 'waiting' ? {} : { outcome }) });
    await refresh();
  }
  return outcome;
}

async function write(work: (repo: Repo) => Promise<unknown>) {
  const { repo } = await services();
  await work(repo);
  await refresh();
  void sync(true).catch(() => undefined);
}
const subjectId = () => useStore.getState().subject?.uuid ?? null;

export const actions = {
  setLang: (lang: Lang) => write((r) => r.updateProfile(uuid(), { lang })),
  updateProfile: (change: Parameters<Repo['updateProfile']>[1]) => write((r) => r.updateProfile(uuid(), change)),
  setConsent: (purpose: Consent, granted: boolean) => write((r) => r.setConsent(uuid(), purpose, granted, CONSENT_VERSION, subjectId())),
  finishOnboarding: async () => { const { repo } = await services(); await repo.set('onboarded', true); await refresh(); },
  selectSubject: async (member: GroupMember | null) => { useStore.setState({ subject: member }); await refresh(); },
  addMember: async (name: string, consents: Consent[]) => {
    const { profile } = useStore.getState();
    const member = { uuid: uuid(), name, crop: profile.crop, zone_id: profile.zone_id, consents };
    useStore.setState({ subject: member });
    await write((r) => r.addMember(member, CONSENT_VERSION));
  },
  declare: (d: Omit<ExposurePayload, 'work_date'>) =>
    write((r) => r.enqueue(uuid(), 'exposure_report', { work_date: localDay(new Date()), ...d }, subjectId())),
  symptoms: (items: { symptom: string; severity: Severity }[]) => write(async (r) => {
    for (const item of items) await r.enqueue(uuid(), 'symptom_report', item, subjectId());
  }),
  treatment: (t: { product_id: number | null; field_name: string | null; reentry_hours: number }) =>
    write((r) => r.enqueue(uuid(), 'treatment', { ...t, treated_at: new Date().toISOString() }, subjectId())),
  incident: (type: string, location?: { lat: number; lng: number }) =>
    write((r) => r.enqueue(uuid(), 'incident', { type, ...(location ? { location } : {}) }, subjectId())),
  completeModule: (slug: string) => write((r) => r.completeModule(uuid(), slug)),

  /** Renvoie une clé de message en cas d'échec, sinon null. */
  verifyCode: async (phone: string, code: string): Promise<string | null> => {
    const { repo } = await services();
    try {
      const result = await api.verifyCode(phone, code);
      const local = await repo.get('profile');
      if (local.uuid && local.uuid !== result.user.uuid) return translate(local.lang, 'login.other');
      await repo.set('token', result.token);
      await repo.set('retry_at', 0);
      await repo.set('profile', { ...local, uuid: result.user.uuid, role: result.user.role });
      await sync(true);
      return null;
    } catch (error) { return loginError(error); }
  },
  requestCode: async (phone: string): Promise<{ code?: string; error?: string }> => {
    try { return { code: (await api.requestCode(phone)).debug_code ?? '' }; } catch (error) { return { error: loginError(error) }; }
  },
  logout: async (deleteAccount = false): Promise<boolean> => {
    const { repo } = await services();
    const token = await repo.get('token');
    if (token) {
      try { await (deleteAccount ? api.deleteAccount(token) : api.logout(token)); } catch { if (deleteAccount) return false; }
    }
    await repo.wipe();
    await repo.set('device_id', uuid());
    useStore.setState({ subject: null, outcome: null });
    await refresh();
    return true;
  },
};

function loginError(error: unknown): string {
  const { lang } = useStore.getState().profile;
  if (error instanceof ApiError && error.status === 0) return translate(lang, 'login.offline');
  return (error instanceof ApiError && error.status < 500 && error.message) || translate(lang, 'login.error');
}

export function useT() {
  const lang = useStore((s) => s.profile.lang);
  return (key: Key, params?: Record<string, string | number>) => translate(lang, key, params);
}
export const EPI_ICONS: Record<EpiItem, string> = { gloves: '🧤', mask: '😷', long_clothes: '🧥', boots: '👢' };
