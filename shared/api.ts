import type { Factor, Level, RiskRules, WhoClass } from './risk';

/** Contrat de /sync/push et /sync/pull, partagé avec l'application mobile. */
export type Consent = 'collecte' | 'sante' | 'partage';
export type Lang = 'fr' | 'wo' | 'ff' | 'mnk';
export type Entity = 'exposure_report' | 'symptom_report' | 'treatment' | 'incident' | 'module_progress'
  | 'profile' | 'consent' | 'assisted_worker';

export interface Op {
  client_uuid: string; entity: Entity; op: 'create' | 'update'; client_ts: string;
  subject_uuid?: string; payload: Record<string, unknown>;
}
export interface PushResult { accepted: string[]; rejected: { client_uuid: string; code: string; message: string }[] }

export interface Profile {
  uuid: string | null; name: string | null; role: string; lang: Lang; crop: string | null; zone_id: number | null; consents: Consent[];
}
export interface Product { id: number; name: string; active_substance: string | null; who_class: WhoClass; reentry_hours: number | null; active: boolean }
export interface TrainingModule {
  slug: string; position: number; title: string; icon: string; active: boolean;
  slides: { icon: string; text: string }[];
  audios: { lang: Lang; size_bytes: number; url: string; updated_at: string }[];
}
export interface HeatAlert {
  id: number; level: 'orange' | 'red'; date: string; heat_index: number | null; stale: boolean;
  avoid_from: number | null; avoid_to: number | null; valid_from: string; valid_to: string;
}
export interface ServerScore {
  date: string; total: number; level: Level; items: Factor[]; severe_symptom: boolean; heat_unknown: boolean;
  heat_index: number | null; heat_stale: boolean;
}
export interface ForecastDay {
  day: string; heat_index: number; temperature: number; stale: boolean; level: Level;
  /** Chaleur nettement plus forte que la semaine passée. */
  rising: boolean;
  /** Heures à éviter ; null si aucune forte chaleur n'est prévue. */
  avoid_from: number | null; avoid_to: number | null;
}
export interface GroupMember { uuid: string; name: string; crop: string | null; zone_id: number | null; consents: Consent[] }
export interface PullResult {
  cursor: string; profile: Profile; score: ServerScore; risk_rules: { value: RiskRules; version: number };
  forecast: ForecastDay[]; alerts: HeatAlert[]; products: Product[]; modules: TrainingModule[]; completed_modules: string[];
  zones: { id: number; name: string }[]; facilities: { id: number; name: string; phone: string | null; zone_id: number | null }[];
  default_reentry_hours: number; group: GroupMember[];
}
