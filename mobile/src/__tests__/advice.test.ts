import type { ForecastDay } from '@shared/api';
import type { OutboxRow } from '../db/repo';
import { dailyAdvice } from '../lib/advice';

const day = (date: string, extra: Partial<ForecastDay> = {}): ForecastDay =>
  ({ day: date, heat_index: 41, temperature: 40, stale: false, level: 'red', rising: false, avoid_from: 12, avoid_to: 18, ...extra });
const at = (hour: number) => new Date(2027, 2, 10, hour);
const report = (date: string, epi: string[], subject: string | null = null) => ({
  entity: 'exposure_report', subject_uuid: subject, client_ts: `${date}T17:00:00.000Z`,
  payload: JSON.stringify({ work_date: date, sun_hours: 5, peak_sun_hours: 2, products: [{ product_id: 1, epi, reentry_respected: null }] }),
}) as OutboxRow;
const advice = (extra: Partial<Parameters<typeof dailyAdvice>[0]> = {}) =>
  dailyAdvice({ now: at(9), forecast: [day('2027-03-10')], rows: [], subject: null, treatments: [], ...extra });
const kinds = (extra = {}) => advice(extra).lines.map((l) => l.kind);

it('donne les heures de danger, l\'eau et le repos', () => {
  expect(advice()).toEqual({ day: 'today', lines: [{ kind: 'stop', from: 12, to: 18 }, { kind: 'water' }, { kind: 'rest' }] });
});
it('adapte le conseil au niveau de chaleur', () => {
  expect(kinds({ forecast: [day('2027-03-10', { level: 'orange', rising: true })] })).toEqual(['avoid', 'water', 'rising']);
  expect(kinds({ forecast: [day('2027-03-10', { level: 'green', avoid_from: null, avoid_to: null })] })).toEqual(['noHeat', 'drink']);
});
it('reste prudent sans météo', () => {
  expect(kinds({ forecast: [] })).toEqual(['heatUnknown', 'water', 'rest']);
});
it('parle de demain à partir de 18 h', () => {
  const forecast = [day('2027-03-10'), day('2027-03-11', { avoid_from: 11 })];
  expect(advice({ now: at(17), forecast }).day).toBe('today');
  expect(advice({ now: at(18), forecast })).toMatchObject({ day: 'tomorrow', lines: [{ kind: 'stop', from: 11 }, {}, {}] });
});
it('rappelle le champ encore dangereux, jusqu\'à la dernière échéance', () => {
  const treatments = [{ until: at(8) }, { until: at(12) }, { until: at(20) }];
  expect(advice({ treatments }).lines[3]).toEqual({ kind: 'reentry', until: at(20) });
  expect(kinds({ treatments: [{ until: at(8) }] })).not.toContain('reentry');
});
it('rappelle la protection oubliée au dernier traitement de cette personne', () => {
  const all = ['gloves', 'mask', 'long_clothes', 'boots'];
  expect(advice({ rows: [report('2027-03-08', all), report('2027-03-09', ['gloves', 'boots'])] }).lines[3]).toEqual({ kind: 'epi', missing: ['mask', 'long_clothes'] });
  expect(kinds({ rows: [report('2027-03-08', []), report('2027-03-09', all)] })).not.toContain('epi');
  expect(kinds({ rows: [report('2027-03-01', [])] })).not.toContain('epi');
  expect(kinds({ rows: [report('2027-03-09', [], 'autre')] })).not.toContain('epi');
});
