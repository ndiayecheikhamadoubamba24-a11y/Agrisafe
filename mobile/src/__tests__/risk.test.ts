import fixtures from '@shared/risk-fixtures.json';
import { type DayInput, heatIndexC, riskScore, topFactors } from '@shared/risk';
import type { OutboxRow } from '../db/repo';
import { localDay, todayScore } from '../lib/score';
import { DEFAULT_RULES } from '@shared/risk';

describe('mêmes résultats que le serveur', () => {
  it.each(fixtures.heat_index)('indice de chaleur : $name', (c) => {
    expect(Math.abs(heatIndexC(c.temp_c, c.humidity) - c.expected_c)).toBeLessThan(0.3);
  });
  it.each(fixtures.scores)('score : $name', (c) => {
    const result = riskScore(c.day as DayInput);
    expect(result).toMatchObject({ total: c.total, level: c.level, heat_unknown: 'heat_unknown' in c });
    expect(result.factors.map((f) => f.points)).toEqual(c.points);
  });
});

it('affiche les deux facteurs les plus lourds', () => {
  const { factors } = riskScore({ heat_index: 33, peak_sun_hours: 1, uses: [{ who_class: 'II', epi: ['gloves', 'long_clothes', 'boots'], reentry_respected: null }], symptom_severities: [] });
  expect(topFactors(factors).map((f) => f.reasons)).toEqual([['heat'], ['no_mask']]);
});

describe('score du jour sur le téléphone', () => {
  const now = new Date(2027, 2, 10, 15);
  const row = (entity: string, payload: object, daysAgo = 0, subject: string | null = null) => ({
    entity, payload: JSON.stringify(payload), subject_uuid: subject, client_ts: new Date(now.getTime() - daysAgo * 86_400_000).toISOString(),
  }) as OutboxRow;
  const base = { now, consents: ['collecte', 'sante'] as const, products: [], rules: DEFAULT_RULES, server: null, subject: null,
    forecast: [{ day: localDay(now), heat_index: 40, temperature: 38, stale: false, level: 'red' as const, rising: false, avoid_from: 12, avoid_to: 18 }] };
  const score = (rows: OutboxRow[], extra: object = {}) => todayScore({ ...base, consents: [...base.consents], rows, ...extra });

  it('utilise la prévision déjà reçue et la journée déclarée', () => {
    const exposure = (day: string) => row('exposure_report', { work_date: day, sun_hours: 6, peak_sun_hours: 3, products: [] });
    expect(score([exposure(localDay(now)), exposure('2027-03-09')])).toMatchObject({ total: 40, level: 'orange', heatUnknown: false });
  });
  it('oublie les symptômes de plus de 7 jours, d\'une autre personne ou sans consentement', () => {
    const severe = (days: number, subject: string | null = null) => row('symptom_report', { symptom: 'nausea', severity: 3 }, days, subject);
    expect(score([severe(6)]).level).toBe('red');
    expect(score([severe(7)]).level).toBe('orange');
    expect(score([severe(0, 'autre')]).level).toBe('orange');
    expect(score([severe(0)], { consents: ['collecte'] }).level).toBe('orange');
  });
  it('garde le score du serveur s\'il est plus élevé et daté du jour', () => {
    const server = { date: localDay(now), total: 70, level: 'red', items: [], severe_symptom: false, heat_unknown: false, heat_index: 41, heat_stale: false };
    expect(score([], { server }).total).toBe(70);
    expect(score([], { server: { ...server, date: '2027-03-09' } }).total).toBe(30);
  });
});
