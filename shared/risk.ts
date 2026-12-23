/**
 * Score de risque par règles, version téléphone. Mêmes règles que api/app/Domain/Risk/RiskScorer.php :
 * le travailleur voit son niveau sans réseau. risk-fixtures.json garantit que les deux donnent le même résultat.
 */
export type Level = 'green' | 'orange' | 'red';
export type EpiItem = 'gloves' | 'mask' | 'long_clothes' | 'boots';
export type WhoClass = 'Ia' | 'Ib' | 'II' | 'III' | 'U' | 'unknown';
export type Severity = 1 | 2 | 3;
export type Reason = 'heat' | 'peak_sun' | 'product' | 'reentry' | 'symptoms' | `no_${EpiItem}`;
export type FactorKey = 'heat' | 'sun' | 'pesticides' | 'symptoms';

export const EPI: readonly EpiItem[] = ['gloves', 'mask', 'long_clothes', 'boots'];

export interface Band { min?: number; above?: number; points: number }
export interface RiskRules {
  heat: { max: number; bands: Band[] };
  sun: { max: number; bands: Band[] };
  pesticides: { max: number; missing_epi: number; reentry_not_respected: number; classes: Record<WhoClass, number> };
  symptoms: { max: number; severity: Record<'1' | '2' | '3', number> };
  levels: { orange: number; red: number };
}
export interface DayInput {
  heat_index: number | null;
  peak_sun_hours: number;
  uses: { who_class: WhoClass; epi: EpiItem[]; reentry_respected: boolean | null }[];
  symptom_severities: Severity[];
}
export interface Factor { key: FactorKey; points: number; max: number; reasons: Reason[] }
export interface RiskResult {
  total: number; level: Level; severe_symptom: boolean; heat_unknown: boolean; factors: Factor[];
}

/** Valeurs de départ, à valider par un spécialiste ; remplacées par celles du serveur à la synchronisation. */
export const DEFAULT_RULES: RiskRules = {
  heat: { max: 40, bands: [{ min: 27, points: 10 }, { min: 32, points: 20 }, { min: 39, points: 30 }, { above: 52, points: 40 }] },
  sun: { max: 15, bands: [{ above: 0, points: 5 }, { min: 2, points: 10 }, { above: 4, points: 15 }] },
  pesticides: { max: 30, missing_epi: 2.5, reentry_not_respected: 5, classes: { Ia: 20, Ib: 20, II: 12, III: 5, U: 5, unknown: 12 } },
  symptoms: { max: 15, severity: { 1: 3, 2: 6, 3: 10 } },
  levels: { orange: 30, red: 60 },
};

export function heatIndexC(tempC: number, humidity: number): number {
  const t = (tempC * 9) / 5 + 32;
  const r = humidity;
  // Rothfusz seulement à partir de 80 °F et 40 % d'humidité (cahier technique, 9.1).
  const hi = t < 80 || r < 40
    ? 0.5 * (t + 61 + (t - 68) * 1.2 + r * 0.094)
    : -42.379 + 2.04901523 * t + 10.14333127 * r - 0.22475541 * t * r - 0.00683783 * t * t
      - 0.05481717 * r * r + 0.00122874 * t * t * r + 0.00085282 * t * r * r - 0.00000199 * t * t * r * r;
  return ((hi - 32) * 5) / 9;
}

const band = (bands: Band[], value: number): number =>
  bands.reduce((points, b) => ((b.min !== undefined ? value >= b.min : value > (b.above ?? Infinity)) ? Math.max(points, b.points) : points), 0);

export function riskScore(day: DayInput, rules: RiskRules = DEFAULT_RULES): RiskResult {
  const heat = day.heat_index === null ? 0 : band(rules.heat.bands, day.heat_index);
  const sun = band(rules.sun.bands, day.peak_sun_hours);

  const chemReasons = new Set<Reason>();
  let chem = 0;
  for (const use of day.uses) {
    chem += rules.pesticides.classes[use.who_class] ?? rules.pesticides.classes.unknown;
    for (const item of EPI) {
      if (!use.epi.includes(item)) {
        chem += rules.pesticides.missing_epi;
        chemReasons.add(`no_${item}`);
      }
    }
    if (use.reentry_respected === false) {
      chem += rules.pesticides.reentry_not_respected;
      chemReasons.add('reentry');
    }
  }
  if (day.uses.length > 0 && chemReasons.size === 0) chemReasons.add('product');

  const symptoms = day.symptom_severities.reduce((sum, s) => sum + rules.symptoms.severity[s], 0);

  const factor = (key: FactorKey, points: number, reasons: Reason[]): Factor =>
    ({ key, points: Math.min(rules[key].max, points), max: rules[key].max, reasons });
  const factors = [
    factor('heat', heat, heat > 0 ? ['heat'] : []),
    factor('sun', sun, sun > 0 ? ['peak_sun'] : []),
    factor('pesticides', chem, [...chemReasons]),
    factor('symptoms', symptoms, symptoms > 0 ? ['symptoms'] : []),
  ];
  const total = Math.min(100, Math.round(factors.reduce((sum, f) => sum + f.points, 0)));
  const severe = day.symptom_severities.includes(3);
  const level: Level = severe || total >= rules.levels.red ? 'red' : total >= rules.levels.orange ? 'orange' : 'green';
  return { total, level, severe_symptom: severe, heat_unknown: day.heat_index === null, factors };
}

/** Les deux facteurs qui pèsent le plus (cahier technique, 9.2). */
export function topFactors(factors: Factor[]): Factor[] {
  return [...factors].filter((f) => f.points > 0).sort((a, b) => b.points - a.points).slice(0, 2);
}
