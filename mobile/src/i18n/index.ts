import type { HeatAlert, Lang } from '@shared/api';
import { fr, type Key } from './fr';

/**
 * Wolof, pulaar et mandingue : à remplir par des traducteurs. Une clé absente s'affiche en français.
 * Aucune traduction automatique ici : une consigne de sécurité mal traduite serait dangereuse.
 */
const translations: Record<Lang, Partial<Record<Key, string>>> = { fr, wo: {}, ff: {}, mnk: {} };

export const LANGS: { code: Lang; name: string }[] = [
  { code: 'fr', name: 'Français' }, { code: 'wo', name: 'Wolof' }, { code: 'ff', name: 'Pulaar' }, { code: 'mnk', name: 'Mandinka' },
];
export const CROPS = ['rice', 'maize', 'millet', 'sorghum', 'groundnut', 'cotton', 'cashew', 'banana', 'vegetables', 'other'] as const;

export function translate(lang: Lang, key: Key, params: Record<string, string | number> = {}): string {
  const text: string = translations[lang][key] ?? fr[key];
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? ''));
}
/** Consigne d'une alerte, avec les heures à éviter quand elles sont connues. */
export const alertBody = (lang: Lang, a: HeatAlert): string => a.avoid_from !== null && a.avoid_to !== null
  ? translate(lang, `alerts.${a.level}.hours`, { from: a.avoid_from, to: a.avoid_to })
  : translate(lang, `alerts.${a.level}.body`);
export type { Key };
