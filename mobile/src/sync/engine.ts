import type { Op, PushResult } from '@shared/api';
import type { Repo } from '../db/repo';
import { ApiError, type SyncApi } from './client';

export type SyncOutcome = 'done' | 'offline' | 'error' | 'waiting' | 'signed_out';

const BATCH = 50;
/** Reprise exponentielle du cahier technique : 30 s, 2 min, 10 min, 1 h. */
export const BACKOFF_SECONDS = [30, 120, 600, 3600] as const;

export class SyncEngine {
  private running: Promise<SyncOutcome> | null = null;

  constructor(private readonly repo: Repo, private readonly api: SyncApi, private readonly now: () => number = Date.now) {}

  /** force : bouton manuel ou retour du réseau, sans attendre la fin du délai de reprise. */
  sync(force = false): Promise<SyncOutcome> {
    this.running ??= this.run(force).finally(() => { this.running = null; });
    return this.running;
  }

  private async run(force: boolean): Promise<SyncOutcome> {
    const token = await this.repo.get('token');
    if (!token) return 'signed_out';
    if (!force && this.now() < (await this.repo.get('retry_at'))) return 'waiting';
    try {
      await this.pushAll(token);
      await this.repo.applyPull(await this.api.pull(token, await this.repo.get('cursor')));
      await this.repo.purge();
      await this.repo.set('attempts', 0);
      await this.repo.set('retry_at', 0);
      return 'done';
    } catch (error) {
      const status = error instanceof ApiError ? error.status : -1;
      if (status === 401) {
        // Session expirée : on garde toutes les déclarations, elles partiront après la reconnexion.
        await this.repo.set('token', null);
        return 'signed_out';
      }
      const attempts = await this.repo.get('attempts');
      const delay = BACKOFF_SECONDS[Math.min(attempts, BACKOFF_SECONDS.length - 1)]!;
      await this.repo.set('attempts', attempts + 1);
      await this.repo.set('retry_at', this.now() + delay * 1000);
      return status === 0 ? 'offline' : 'error';
    }
  }

  private async pushAll(token: string) {
    for (;;) {
      const ops = await this.repo.pendingOps(BATCH);
      if (ops.length === 0) return;
      const settled = await this.repo.settle(await this.send(token, ops));
      if (settled === 0) throw new Error('Le serveur n\'a traité aucune opération.');
    }
  }

  private async send(token: string, ops: Op[]): Promise<PushResult> {
    try {
      return await this.api.push(token, {
        device_id: await this.repo.get('device_id'), sent_at: new Date(this.now()).toISOString(), ops,
      });
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 422) throw error;
      // Lot refusé en entier : une seule opération mal formée ne doit pas bloquer les autres pour toujours.
      if (ops.length === 1) {
        return { accepted: [], rejected: [{ client_uuid: ops[0]!.client_uuid, code: 'invalid', message: error.message }] };
      }
      const result: PushResult = { accepted: [], rejected: [] };
      for (const op of ops) {
        const one = await this.send(token, [op]);
        result.accepted.push(...one.accepted);
        result.rejected.push(...one.rejected);
      }
      return result;
    }
  }
}
