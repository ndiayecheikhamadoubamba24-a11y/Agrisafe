import type { EpiItem, Level, WhoClass } from '@shared/risk';

/** Tous les libellés codés par l'API. Une autre langue = un autre fichier de même forme. */
export const LEVELS: Record<Level, string> = { green: 'Faible', orange: 'Modéré', red: 'Élevé' };
export const LEVEL_COLORS: Record<Level, string> = { green: '#1f6b45', orange: '#d9922b', red: '#b3261e' };
export const EPI_LABELS: Record<EpiItem, string> = {
  gloves: 'Gants', mask: 'Masque', long_clothes: 'Vêtements longs', boots: 'Bottes',
};
export const CLASSES: Record<WhoClass, string> = {
  Ia: 'Ia : extrêmement dangereux', Ib: 'Ib : très dangereux', II: 'II : modérément dangereux',
  III: 'III : peu dangereux', U: 'U : danger aigu improbable', unknown: 'Classe inconnue',
};
export const SYMPTOMS: Record<string, string> = {
  headache: 'Mal de tête', dizziness: 'Vertige', nausea: 'Nausée', skin: 'Peau irritée', eyes: 'Yeux irrités',
};
export const SEVERITIES: Record<string, string> = { 1: 'Léger', 2: 'Modéré', 3: 'Sévère' };
export const INCIDENTS: Record<string, string> = { poisoning: 'Intoxication', malaise: 'Malaise', accident: 'Accident' };
export const CROPS: Record<string, string> = {
  rice: 'Riz', maize: 'Maïs', millet: 'Mil', sorghum: 'Sorgho', groundnut: 'Arachide', cotton: 'Coton',
  cashew: 'Anacarde', banana: 'Banane', vegetables: 'Maraîchage', other: 'Autre',
};
export const ROLES: Record<string, string> = {
  worker: 'Travailleur', producer: 'Producteur', facilitator: 'Animateur', cooperative: 'Coopérative',
  institution: 'Institution', admin: 'Administrateur',
};
export const LANGS: Record<string, string> = { fr: 'Français', wo: 'Wolof', ff: 'Pulaar', mnk: 'Mandingue' };

export const day = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const number = (n: number) => n.toLocaleString('fr-FR');
