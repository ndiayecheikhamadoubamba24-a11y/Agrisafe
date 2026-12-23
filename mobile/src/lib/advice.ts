import type { ForecastDay } from '@shared/api';
import { EPI, type EpiItem } from '@shared/risk';
import type { OutboxRow } from '../db/repo';
import { type ExposurePayload, localDay } from './score';

/** Après cette heure, la journée de travail est finie : le conseil porte sur demain. */
const EVENING = 18;

export type AdviceLine =
  | { kind: 'stop' | 'avoid'; from: number; to: number }
  | { kind: 'noHeat' | 'heatUnknown' | 'water' | 'drink' | 'rising' | 'rest' }
  | { kind: 'reentry'; until: Date }
  | { kind: 'epi'; missing: EpiItem[] };
export interface Advice { day: 'today' | 'tomorrow'; lines: AdviceLine[] }

/**
 * Conseil du jour : quand s'arrêter, boire, se reposer, puis ce que la personne a elle-même noté
 * (champ traité, protection oubliée). Calculé sur le téléphone à partir des prévisions déjà reçues.
 */
export function dailyAdvice({ now, forecast, rows, subject, treatments }: {
  now: Date; forecast: ForecastDay[]; rows: OutboxRow[]; subject: string | null; treatments: { until: Date }[];
}): Advice {
  const evening = now.getHours() >= EVENING;
  const date = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + (evening ? 1 : 0)));
  const heat = forecast.find((f) => f.day === date);
  const lines: AdviceLine[] = [];

  if (!heat) lines.push({ kind: 'heatUnknown' });
  else if (heat.level === 'green' || heat.avoid_from === null || heat.avoid_to === null) lines.push({ kind: 'noHeat' });
  else lines.push({ kind: heat.level === 'red' ? 'stop' : 'avoid', from: heat.avoid_from, to: heat.avoid_to });

  // Sans météo, on garde le conseil le plus prudent.
  const hot = !heat || heat.level !== 'green';
  lines.push({ kind: hot ? 'water' : 'drink' });
  if (hot) lines.push({ kind: heat?.rising ? 'rising' : 'rest' });

  const waiting = treatments.map((t) => t.until).filter((until) => until > now).sort((a, b) => b.getTime() - a.getTime());
  if (waiting[0]) lines.push({ kind: 'reentry', until: waiting[0] });

  const missing = lastMissingEpi(rows, subject, now);
  if (missing.length > 0) lines.push({ kind: 'epi', missing });
  return { day: evening ? 'tomorrow' : 'today', lines };
}

/** Protections absentes la dernière fois que la personne a utilisé un produit, dans les 7 derniers jours. */
function lastMissingEpi(rows: OutboxRow[], subject: string | null, now: Date): EpiItem[] {
  const since = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7));
  const last = rows.filter((r) => r.entity === 'exposure_report' && (r.subject_uuid ?? null) === subject)
    .map((r) => ({ at: r.client_ts, report: JSON.parse(r.payload) as ExposurePayload }))
    .filter(({ report }) => report.products.length > 0 && report.work_date >= since)
    .sort((a, b) => b.at.localeCompare(a.at))[0];
  return last ? EPI.filter((item) => last.report.products.some((p) => !p.epi.includes(item))) : [];
}
