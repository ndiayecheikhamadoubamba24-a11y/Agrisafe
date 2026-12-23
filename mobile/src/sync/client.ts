import type { Op, Profile, PullResult, PushResult } from '@shared/api';
import { fetch } from 'expo/fetch';
import { gzipSync, strToU8 } from 'fflate';

export class ApiError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export interface SyncApi {
  push(token: string, body: { device_id: string; sent_at: string; ops: Op[] }): Promise<PushResult>;
  pull(token: string, cursor: string | null): Promise<PullResult>;
}

const BASE = `${process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000'}/api/v1`;

async function call<T>(method: string, path: string, options: { token?: string; body?: unknown; gzip?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  let body: string | Uint8Array<ArrayBuffer> | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
    // Réseau 2G : un lot de 50 déclarations passe d'environ 15 Ko à 2 ou 3 Ko.
    if (options.gzip) {
      headers['Content-Encoding'] = 'gzip';
      body = new Uint8Array(gzipSync(strToU8(body)));
    }
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  try {
    const response = await fetch(BASE + path, { method, headers, body, signal: controller.signal });
    if (!response.ok) {
      const error = (await response.json().catch(() => null)) as { message?: string } | null;
      throw new ApiError(response.status, error?.message ?? '');
    }
    return (response.status === 204 ? undefined : await response.json()) as T;
  } catch (error) {
    throw error instanceof ApiError ? error : new ApiError(0, '');
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  push: (token: string, body: unknown) => call<PushResult>('POST', '/sync/push', { token, body, gzip: true }),
  pull: (token: string, cursor: string | null) => call<PullResult>('GET', `/sync/pull${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`, { token }),
  requestCode: (phone: string) => call<{ debug_code?: string }>('POST', '/auth/otp/request', { body: { phone } }),
  verifyCode: (phone: string, code: string) => call<{ token: string; user: Profile }>('POST', '/auth/otp/verify', { body: { phone, code, device: 'mobile' } }),
  logout: (token: string) => call<void>('POST', '/auth/logout', { token }),
  deleteAccount: (token: string) => call<void>('DELETE', '/me', { token }),
  pushToken: (token: string, value: string) => call<void>('PUT', '/me/push-token', { token, body: { token: value } }),
};
