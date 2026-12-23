import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { get, type Options } from './api';
import { CROPS } from './fr';
import { Labeled } from './ui';

const KEYS = ['from', 'to', 'zone_id', 'crop'] as const;

/** Les filtres vivent dans l'adresse : ils suivent l'utilisateur d'une page à l'autre et se partagent. */
export function useFilters() {
  const [params, setParams] = useSearchParams();
  const active = new URLSearchParams();
  for (const key of KEYS) {
    const value = params.get(key);
    if (value) active.set(key, value);
  }
  const set = (changes: Partial<Record<(typeof KEYS)[number], string>>) => {
    const next = new URLSearchParams(active);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true });
  };
  return { query: active.toString(), get: (key: (typeof KEYS)[number]) => active.get(key) ?? '', set };
}

export const useOptions = () => useQuery({ queryKey: ['options'], queryFn: () => get<Options>('dashboard/options'), staleTime: Infinity });

export function useDashboard<T>(page: string) {
  const { query } = useFilters();
  return useQuery({ queryKey: ['dashboard', page, query], queryFn: () => get<T>(`dashboard/${page}?${query}`) });
}

export function FilterBar() {
  const filters = useFilters();
  const options = useOptions();
  const active = filters.query !== '';
  return (
    <div className="mb-8 grid grid-cols-2 items-end gap-3 border-y border-line bg-mist/60 px-4 py-3 sm:flex sm:flex-wrap">
      <Labeled label="Du"><input id="from" type="date" className="field w-full" value={filters.get('from')} onChange={(e) => filters.set({ from: e.target.value })} /></Labeled>
      <Labeled label="Au"><input id="to" type="date" className="field w-full" value={filters.get('to')} onChange={(e) => filters.set({ to: e.target.value })} /></Labeled>
      <Labeled label="Village">
        <select id="zone" className="field w-full" value={filters.get('zone_id')} onChange={(e) => filters.set({ zone_id: e.target.value, crop: '' })}>
          <option value="">Tous</option>
          {options.data?.zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
        </select>
      </Labeled>
      <Labeled label="Culture">
        <select id="crop" className="field w-full" value={filters.get('crop')} onChange={(e) => filters.set({ crop: e.target.value, zone_id: '' })}>
          <option value="">Toutes</option>
          {options.data?.crops.map((c) => <option key={c} value={c}>{CROPS[c] ?? c}</option>)}
        </select>
      </Labeled>
      {active && <button type="button" className="btn-quiet" onClick={() => filters.set({ from: '', to: '', zone_id: '', crop: '' })}>Effacer</button>}
      <p className="col-span-full basis-full text-sm text-muted">
        8 dernières semaines par défaut, en semaines entières. Village ou culture, un seul à la fois, pour que personne ne soit reconnaissable.
      </p>
    </div>
  );
}
