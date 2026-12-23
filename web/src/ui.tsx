import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { number } from './fr';

export const HIDDEN = 'Données insuffisantes';

export function Page({ title, intro, actions, children }: { title: string; intro?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-forest">{title}</h1>
          {intro && <p className="mt-1 max-w-[65ch] text-muted">{intro}</p>}
        </div>
        {actions}
      </header>
      {children}
    </>
  );
}

export function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="min-w-0 border-t border-line pt-4">
      <h2 className="text-lg font-bold">{title}</h2>
      {note && <p className="mt-0.5 text-sm text-muted">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Attente, erreur, puis contenu. */
export function Load<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (query.isPending) return <p className="py-10 text-muted">Chargement…</p>;
  if (query.isError) return <ErrorNote message={query.error.message} />;
  return <>{children(query.data)}</>;
}

export const ErrorNote = ({ message }: { message: string }) => (
  <p role="alert" className="my-3 rounded-md bg-danger/10 px-4 py-3 text-danger">{message}</p>
);

export function Figure({ label, value, suffix = '' }: { label: string; value: number | null; suffix?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-sm text-muted">{label}</div>
      {value === null
        ? <div className="mt-2 text-lg text-muted">{HIDDEN}</div>
        : <div className="text-5xl font-bold text-forest">{number(value)}<span className="text-2xl font-semibold text-muted">{suffix}</span></div>}
    </div>
  );
}

export interface BarRow { label: string; value: number | null; color?: string }

/** Barres horizontales : libellé et valeur en toutes lettres, la couleur n'est jamais seule. */
export function Bars({ rows, suffix = '', max }: { rows: BarRow[]; suffix?: string; max?: number }) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value ?? 0));
  if (rows.length === 0) return <p className="text-muted">Aucune donnée sur cette période.</p>;
  return (
    <ul className="grid gap-3">
      {rows.map((row) => (
        <li key={row.label}>
          <div className="flex justify-between gap-4 text-sm">
            <span>{row.label}</span>
            <span className={row.value === null ? 'text-muted' : 'font-semibold'}>
              {row.value === null ? HIDDEN : `${number(row.value)}${suffix}`}
            </span>
          </div>
          <div className="mt-1 h-2.5 rounded-r bg-mist">
            {row.value !== null && row.value > 0 && (
              <div className="h-full rounded-r" style={{ width: `${(100 * row.value) / top}%`, background: row.color ?? '#1f6b45' }} />
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function LevelTag({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 font-semibold">
      <span aria-hidden className="size-3 rounded-full" style={{ background: color }} />{children}
    </span>
  );
}

export function Labeled({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return <label className={`grid gap-1 text-sm font-semibold ${className}`}>{label}{children}</label>;
}
