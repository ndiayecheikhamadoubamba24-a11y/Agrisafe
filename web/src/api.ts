import type { Level, WhoClass } from '@shared/risk';

const BASE = `${import.meta.env.VITE_API_URL ?? 'http://localhost:8000'}/api/v1`;
const KEY = 'agrisafe.session';

export interface Session { token: string; role: string }
export interface Period { from: string; to: string }
/** null = moins de personnes que le seuil d'anonymisation. */
export type Hidden<T> = T | null;
export interface Summary extends Period {
  reports: Hidden<number>; active_users: Hidden<number>; average_score: Hidden<number>;
  levels: Record<Level, Hidden<number>>;
  weeks: { week: string; reports: Hidden<number>; average_score: Hidden<number>; insufficient: boolean }[];
}
export interface Zone { id: number; name: string; lat: number; lng: number; heat_index: number | null; temperature: number | null; stale: boolean | null }
export interface Cell { lat: number; lng: number; size: number; insufficient: boolean; reports?: number; overall?: number; heat?: number; pesticides?: number }
export interface MapData extends Period { cells: Cell[]; zones: Zone[] }
export interface Chemicals extends Period {
  uses: Hidden<number>; products: { name: string; count: Hidden<number> }[];
  classes: Record<WhoClass, Hidden<number>>; epi: Record<string, Hidden<number>>; reentry_respected: Hidden<number>;
}
export interface Health extends Period {
  symptoms: Record<string, Hidden<number>>; severities: Record<string, Hidden<number>>; incidents: Record<string, Hidden<number>>;
  weeks: { week: string; symptoms: Hidden<number>; incidents: Hidden<number> }[];
}
export interface Training extends Period { users: Hidden<number>; modules: { title: string; completion: Hidden<number> }[] }
export interface AlertRow { id: number; zone: string; zone_id: number; level: Level; date: string; heat_index: number | null; stale: boolean }
export interface Options { zones: { id: number; name: string }[]; crops: string[]; minimum: number }
export interface Product { id: number; name: string; active_substance: string | null; who_class: WhoClass; reentry_hours: number | null; notes: string | null; active: boolean }
export interface Slide { icon: string; text: string }
export interface Module { id: number; slug: string; position: number; title: string; icon: string; slides: Slide[]; active: boolean; audios: { lang: string; size_bytes: number }[] }
export interface UserRow { id: number; name: string | null; phone: string | null; role: string; zone_id: number | null; cooperative_id: number | null; created_at: string }
export interface Places { zones: { id: number; name: string; lat: number; lng: number }[]; cooperatives: { id: number; name: string; zone_id: number | null }[] }

// sessionStorage : la session se ferme avec l'onglet, utile sur un poste partagé.
export const session = {
  get(): Session | null {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  },
  set: (value: Session) => sessionStorage.setItem(KEY, JSON.stringify(value)),
  clear: () => sessionStorage.removeItem(KEY),
};

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const token = session.get()?.token;
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${BASE}/${path}`, { ...init, headers });
  } catch {
    throw new Error('Le serveur ne répond pas. Vérifiez la connexion.');
  }
  if (response.status === 401 && token) {
    session.clear();
    window.location.reload();
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new Error(body?.message || `Erreur ${response.status}`);
  }
  return response;
}

export const get = async <T,>(path: string) => (await request(path)).json() as Promise<T>;
export const send = async <T,>(method: 'POST' | 'PUT', path: string, body: unknown) => {
  const response = await request(path, { method, body: body instanceof FormData ? body : JSON.stringify(body) });
  return (response.status === 204 ? null : await response.json()) as T;
};

export async function download(path: string, fallbackName: string) {
  const response = await request(path);
  const name = /filename="?([^";]+)/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
