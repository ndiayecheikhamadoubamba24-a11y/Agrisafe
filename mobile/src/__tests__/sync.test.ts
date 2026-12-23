import type { Op, PullResult, PushResult } from '@shared/api';
import { DEFAULT_RULES } from '@shared/risk';
import { Repo } from '../db/repo';
import { ApiError, type SyncApi } from '../sync/client';
import { SyncEngine } from '../sync/engine';
import { memoryDb } from './helpers';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));

const pullResult = (extra: Partial<PullResult> = {}): PullResult => ({
  cursor: '2027-03-01T10:00:00Z',
  profile: { uuid: 'u1', name: null, role: 'worker', lang: 'fr', crop: 'rice', zone_id: 1, consents: ['collecte'] },
  score: { date: '2027-03-01', total: 0, level: 'green', items: [], severe_symptom: false, heat_unknown: true, heat_index: null, heat_stale: false },
  risk_rules: { value: DEFAULT_RULES, version: 1 }, forecast: [], alerts: [], products: [], modules: [], completed_modules: [],
  zones: [], facilities: [], default_reentry_hours: 48, group: [], ...extra,
});

/** Serveur simulé, idempotent comme le vrai. */
class FakeServer implements SyncApi {
  stored = new Map<string, Op>();
  batches: number[] = [];
  /** null = normal ; 'before' = coupure avant l'arrivée ; 'after' = enregistré mais réponse perdue. */
  cut: 'before' | 'after' | null = null;
  status = 0;
  result = pullResult();
  duringPull: () => Promise<void> = async () => undefined;

  async push(_: string, { ops }: { ops: Op[] }): Promise<PushResult> {
    this.batches.push(ops.length);
    if (this.cut === 'before') throw new ApiError(this.status, '');
    if (ops.some((o) => o.payload.malformed)) throw new ApiError(422, 'mal formé');
    for (const op of ops) this.stored.set(op.client_uuid, op);
    if (this.cut === 'after') throw new ApiError(0, '');
    return { accepted: ops.map((o) => o.client_uuid), rejected: [] };
  }
  async pull() { await this.duringPull(); return this.result; }
}

async function setup() {
  let time = Date.parse('2027-03-01T09:00:00Z');
  const repo = new Repo(await memoryDb(), () => new Date(time));
  const server = new FakeServer();
  await repo.set('token', 't');
  const add = async (n: number, payload = {}) => { for (let i = 0; i < n; i++) await repo.enqueue(`op-${Math.random()}`, 'exposure_report', payload); };
  return { repo, server, engine: new SyncEngine(repo, server, () => time), add, advance: (s: number) => { time += s * 1000; } };
}

it('envoie par lots de 50 dans l\'ordre de saisie', async () => {
  const { repo, server, engine, add } = await setup();
  await repo.enqueue('premier', 'consent', {});
  await add(119);
  expect(await engine.sync()).toBe('done');
  expect(server.batches).toEqual([50, 50, 20]);
  expect([...server.stored.keys()][0]).toBe('premier');
  expect(await repo.pendingCount()).toBe(0);
});

it('une réponse perdue ne crée ni perte ni doublon', async () => {
  const { repo, server, engine, add } = await setup();
  await add(3);
  server.cut = 'after';
  expect(await engine.sync()).toBe('offline');
  expect(await repo.pendingCount()).toBe(3);
  server.cut = null;
  expect(await engine.sync(true)).toBe('done');
  expect(server.stored.size).toBe(3);
  expect(await repo.pendingCount()).toBe(0);
});

it('attend 30 s, 2 min, 10 min puis 1 h entre deux essais', async () => {
  const { server, engine, add, advance } = await setup();
  await add(1);
  server.cut = 'before';
  await engine.sync();
  for (const delay of [30, 120, 600, 3600, 3600]) {
    advance(delay - 1);
    expect(await engine.sync()).toBe('waiting');
    advance(1);
    expect(await engine.sync()).toBe('offline');
  }
  server.cut = null;
  expect(await engine.sync()).toBe('waiting');
  expect(await engine.sync(true)).toBe('done');
});

it('une opération mal formée est mise de côté sans bloquer les autres', async () => {
  const { repo, server, engine, add } = await setup();
  await add(2);
  await add(1, { malformed: true });
  await add(2);
  expect(await engine.sync()).toBe('done');
  expect(server.stored.size).toBe(4);
  expect((await repo.rejected()).map((r) => r.reason)).toEqual(['mal formé']);
});

it('session expirée : les déclarations restent sur le téléphone', async () => {
  const { repo, server, engine, add } = await setup();
  await add(2);
  server.cut = 'before';
  server.status = 401;
  expect(await engine.sync()).toBe('signed_out');
  expect(await repo.pendingCount()).toBe(2);
});

it('deux synchronisations simultanées n\'envoient qu\'une fois', async () => {
  const { server, engine, add } = await setup();
  await add(5);
  await Promise.all([engine.sync(), engine.sync(true)]);
  expect(server.batches).toEqual([5]);
});

it('une modification faite pendant la réception n\'est pas écrasée', async () => {
  const { repo, server, engine } = await setup();
  server.duringPull = () => repo.updateProfile('p1', { crop: 'maize' });
  await engine.sync();
  expect((await repo.get('profile')).crop).toBe('maize');
  server.duringPull = async () => undefined;
  server.result = pullResult({ profile: { ...pullResult().profile, crop: 'maize' } });
  await engine.sync();
  expect(server.stored.get('p1')?.payload).toEqual({ crop: 'maize' });
});

it('une transaction qui échoue n\'emporte pas une saisie faite en même temps', async () => {
  const db = await memoryDb();
  const repo = new Repo(db);
  const failing = db.transaction(async (tx) => {
    await tx.run("INSERT INTO kv VALUES ('x', '1')");
    await new Promise((r) => setTimeout(r, 10));
    throw new Error('coupure');
  });
  const saved = repo.enqueue('a', 'exposure_report', {});
  await expect(failing).rejects.toThrow('coupure');
  await saved;
  expect(await repo.pendingCount()).toBe(1);
  expect(await db.all("SELECT * FROM kv WHERE key = 'x'")).toEqual([]);
});

it('efface après 30 jours ce qui est envoyé, jamais ce qui attend', async () => {
  const { repo, server, engine, add, advance } = await setup();
  await add(1);
  await engine.sync();
  advance(31 * 86_400);
  server.cut = 'before';
  await add(1);
  await repo.purge();
  expect(await repo.pendingCount()).toBe(1);
  expect(await repo.history('2000')).toHaveLength(1);
});

it('la déconnexion vide le téléphone et les modules livrés restent disponibles', async () => {
  const { repo, add } = await setup();
  await add(1);
  await repo.setConsent('c', 'sante', true, 'v1');
  expect((await repo.get('profile')).consents).toEqual(['sante']);
  await repo.wipe();
  expect(await repo.pendingCount()).toBe(0);
  expect(await repo.get('token')).toBeNull();
  expect(await repo.modules()).toHaveLength(5);
});
