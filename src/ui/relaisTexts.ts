/** Textes du mode Relais (docs/mode-relais.md §6 et §7) : traduits dans `i18n/<langue>/relais.ts`. */
import type { RelaisState } from '../core/types';
import { familyName } from '../data/characters';
import type { RelaisDuoId } from '../data/relaisDuos';
import { t } from '../i18n';
import { playerTag } from '../i18n/names';

export const DUO_NAMES: Readonly<Record<RelaisDuoId, string>> = {
  passation: t('relais.duo.passation'),
  chancellerie: t('relais.duo.chancellerie'),
  loupsDeMer: t('relais.duo.loupsDeMer'),
  selfie: t('relais.duo.selfie'),
  barriereTapis: t('relais.duo.barriereTapis'),
  union: t('relais.duo.union'),
  fromagePotager: t('relais.duo.fromagePotager'),
  paveTirade: t('relais.duo.paveTirade'),
  piquetMobile: t('relais.duo.piquetMobile'),
  judoJogging: t('relais.duo.judoJogging'),
  siffletCarton: t('relais.duo.siffletCarton'),
  giteCouvert: t('relais.duo.giteCouvert'),
  exRegionales: t('relais.duo.exRegionales'),
  pyrenees: t('relais.duo.pyrenees'),
  sortieOrbite: t('relais.duo.sortieOrbite'),
  camarades: t('relais.duo.camarades'),
  moustachePlume: t('relais.duo.moustachePlume'),
  grandEcart: t('relais.duo.grandEcart'),
  cohabitation: t('relais.duo.cohabitation'),
  bonnesManieres: t('relais.duo.bonnesManieres'),
  histoires: t('relais.duo.histoires'),
};

export const RELAIS_TEXTS = {
  card: { label: t('relais.name'), hint: t('relais.hint'), icon: '🤝' },
  cardDuo: { label: t('relais.duo'), hint: t('relais.duoHint'), icon: '🤝' },
  pickSolo: [t('relais.pick1'), t('relais.pick2')],
  pickDuo: [t('relais.pickDuo1'), t('relais.pickDuo2')],
  /** Marque du 1er pilote sur sa carte, pendant le choix du 2e. */
  taken: t('relais.taken'),
  track: t('relais.track'),
  trackDuo: t('relais.trackDuo'),
  laps: (n: number): string => t('relais.laps', { n }),
  next: t('relais.next'),
  ok: t('relais.ok'),
  early: t('relais.early'),
  blocked: t('relais.blocked'),
  replay: t('relais.replay'),
  driver: t('relais.driver'),
  /** Bouton tactile Objet pendant la zone. */
  touch: t('relais.touch'),
  running: t('relais.running'),
  batons: t('relais.batons'),
};

/** Nom de l'équipe : celui du duo, sinon les deux pilotes. */
export function teamName(r: RelaisState): string {
  return (r.duo && DUO_NAMES[r.duo as RelaisDuoId]) || t('relais.team', { a: familyName(r.drivers[0]), b: familyName(r.drivers[1]) });
}

export function startText(r: RelaisState): string {
  return t('relais.start', { team: teamName(r), a: familyName(r.drivers[0]), b: familyName(r.drivers[1]) });
}

export function announceText(name: string, key: string): string {
  return t('relais.announce', { name, key });
}

export function announceTouchText(name: string): string {
  return t('relais.announceTouch', { name });
}

/** À deux : `player` = 1 ou 2, celui qui va prendre le témoin. */
export function announceDuoText(player: number, key: string): string {
  return t('relais.announceDuo', { who: playerTag(player - 1), key });
}

export function passedText(name: string): string {
  return t('relais.passed', { name });
}

/** Rôles à deux : « J1 conduit » et « J2 lance objets et pouvoirs » (pastilles à la couleur des joueurs). */
export const ROLE_TEXTS = { drives: t('relais.drives'), holds: t('relais.holds') };

/** Titre du tableau final, selon la place de l'équipe humaine. */
export function resultTitle(rank: number): string {
  if (rank === 1) return t('relais.win');
  return rank <= 3 ? t('relais.podium') : t('relais.end');
}
