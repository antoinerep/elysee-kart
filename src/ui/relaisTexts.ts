/** Textes du mode Relais (docs/mode-relais.md §6 et §7) : tous ici, pour les traductions. */
import type { RelaisState } from '../core/types';
import { familyName } from '../data/characters';
import type { RelaisDuoId } from '../data/relaisDuos';

export const DUO_NAMES: Readonly<Record<RelaisDuoId, string>> = {
  passation: 'Passation de pouvoirs',
  chancellerie: 'Chancellerie Express',
  loupsDeMer: 'Les Loups de mer',
  selfie: 'Génération Selfie',
  barriereTapis: 'Barrière et Tapis rouge',
  union: 'Union (provisoire)',
  fromagePotager: 'Fromage et Potager',
  paveTirade: 'Pavé et Tirade',
  piquetMobile: 'Le Piquet mobile',
  judoJogging: 'Judo et Jogging',
  siffletCarton: 'Sifflet et Carton vert',
  giteCouvert: 'Le Gîte et le Couvert',
  exRegionales: 'Les Ex-Régionales',
  pyrenees: 'Les Pyrénées à fond',
  sortieOrbite: 'Sortie d’orbite',
};

export const RELAIS_TEXTS = {
  card: { label: 'Relais', hint: 'Deux pilotes, un témoin : un tour chacun', icon: '🤝' },
  cardDuo: { label: 'Relais à deux', hint: 'Même équipe : l’un conduit, l’autre lance objets et pouvoirs', icon: '🤝' },
  pickSolo: ['Relais : ton 1er pilote', 'Relais : ton 2e pilote'],
  pickDuo: ['Joueur 1 : tu pars en premier', 'Joueur 2 : tu prends le relais'],
  /** Marque du 1er pilote sur sa carte, pendant le choix du 2e. */
  taken: '1er',
  track: 'Relais : choisis ton circuit',
  trackDuo: 'Relais : choisissez votre circuit',
  laps: (n: number): string => `${n} tours`,
  next: 'Prochain :',
  ok: 'Passation réussie !',
  early: 'Un peu tôt… le témoin est passé quand même.',
  blocked: 'C’est ton équipier qui lance objets et pouvoirs !',
  replay: 'Nouveau relais',
  driver: 'Changer de pilotes',
  /** Bouton tactile Objet pendant la zone. */
  touch: 'TÉMOIN',
  running: 'en course…',
  batons: 'témoins',
};

/** Nom de l'équipe : celui du duo, sinon les deux pilotes. */
export function teamName(r: RelaisState): string {
  return (r.duo && DUO_NAMES[r.duo as RelaisDuoId]) || `${familyName(r.drivers[0])} et ${familyName(r.drivers[1])}`;
}

export function startText(r: RelaisState): string {
  return `${teamName(r)} : ${familyName(r.drivers[0])} part, ${familyName(r.drivers[1])} attend.`;
}

export function announceText(name: string, key: string): string {
  return `Témoin dans un instant : ${name} se prépare. Touche ${key} sur la ligne !`;
}

export function announceTouchText(name: string): string {
  return `${name} se prépare : touche le témoin sur la ligne !`;
}

/** À deux : `player` = 1 ou 2, celui qui va prendre le témoin. */
export function announceDuoText(player: number, key: string): string {
  return `J${player}, à toi ! Touche ${key} sur la ligne !`;
}

export function passedText(name: string): string {
  return `Témoin passé. À ${name} !`;
}

/** Rôles à deux : « J1 conduit » et « J2 lance objets et pouvoirs » (pastilles à la couleur des joueurs). */
export const ROLE_TEXTS = { drives: 'conduit', holds: 'lance objets et pouvoirs' };

/** Titre du tableau final, selon la place de l'équipe humaine. */
export function resultTitle(rank: number): string {
  if (rank === 1) return 'Passation de pouvoirs réussie !';
  return rank <= 3 ? 'Belle cohabitation !' : 'Le témoin est arrivé, c’est l’essentiel.';
}
