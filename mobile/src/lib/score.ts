import type { Consent, ForecastDay, Product, ServerScore } from '@shared/api';
import { type EpiItem, type Factor, type Level, riskScore, type RiskRules, type Severity } from '@shared/risk';
import type { OutboxRow } from '../db/repo';

export interface TodayScore {
  total: number; level: Level; factors: Factor[]; severe: boolean; heatUnknown: boolean; heatStale: boolean; heatIndex: number | null;
}
export interface ExposurePayload {
  work_date: string; sun_hours: number; peak_sun_hours: number;
  products: { product_id: number | null; epi: EpiItem[]; reentry_respected: boolean | null }[];
  location?: { lat: number; lng: number };
}

/** Date locale AAAA-MM-JJ (toISOString donnerait la date UTC). */
export const localDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const startOfWindow = (now: Date) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);

/**
 * Score du jour calculé sur le téléphone, donc disponible sans réseau. Le score du serveur peut connaître des
 * saisies faites ailleurs : on garde le plus élevé des deux, par prudence.
 */
export function todayScore(input: {
  now: Date; rows: OutboxRow[]; consents: Consent[]; forecast: ForecastDay[]; products: Product[]; rules: RiskRules;
  server: ServerScore | null; subject: string | null;
}): TodayScore {
  const today = localDay(input.now);
  const rows = input.rows.filter((r) => (r.subject_uuid ?? null) === input.subject);
  const exposures = rows.filter((r) => r.entity === 'exposure_report')
    .map((r) => JSON.parse(r.payload) as ExposurePayload).filter((p) => p.work_date === today);
  const since = startOfWindow(input.now).toISOString();
  const severities = input.consents.includes('sante')
    ? rows.filter((r) => r.entity === 'symptom_report' && r.client_ts >= since)
      .map((r) => (JSON.parse(r.payload) as { severity: Severity }).severity)
    : [];
  const classes = new Map(input.products.map((p) => [p.id, p.who_class]));
  const heat = input.forecast.find((f) => f.day === today) ?? null;
  const local = riskScore({
    heat_index: heat?.heat_index ?? null,
    peak_sun_hours: Math.min(5, exposures.reduce((sum, e) => sum + e.peak_sun_hours, 0)),
    uses: exposures.flatMap((e) => e.products).map((p) => ({
      who_class: (p.product_id !== null && classes.get(p.product_id)) || 'unknown', epi: p.epi, reentry_respected: p.reentry_respected,
    })),
    symptom_severities: severities,
  }, input.rules);

  const { server } = input;
  const rank = { green: 0, orange: 1, red: 2 };
  if (input.subject === null && server?.date === today
    && (rank[server.level] > rank[local.level] || (server.level === local.level && server.total > local.total))) {
    return { total: server.total, level: server.level, factors: server.items, severe: server.severe_symptom,
      heatUnknown: server.heat_unknown, heatStale: server.heat_stale, heatIndex: server.heat_index };
  }
  return { total: local.total, level: local.level, factors: local.factors, severe: local.severe_symptom,
    heatUnknown: local.heat_unknown, heatStale: heat?.stale ?? false, heatIndex: heat?.heat_index ?? null };
}
