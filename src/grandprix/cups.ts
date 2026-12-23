/**
 * Les cinq Grands Prix (DESIGN §6.1) : courses dans l'ordre, confettis, condition de déblocage.
 */
import { t } from '../i18n';

export type CupId = 'france' | 'europe' | 'capitales' | 'banquet' | 'tour';

export interface CupDef {
  id: CupId;
  name: string;
  /** Sous-titre satirique de la carte. */
  tagline: string;
  /** Ids de circuits (registre `src/track/registry.ts`), dans l'ordre. */
  tracks: readonly string[];
  /** Couleurs des confettis du podium. */
  confetti: readonly number[];
  /** Coupes à terminer (podium non requis) pour débloquer celle-ci. */
  requires: readonly CupId[];
}

export const CUPS: readonly CupDef[] = [
  {
    id: 'france',
    name: t('gp.france'),
    tagline: t('gp.france.tag'),
    tracks: ['lille', 'monistrol', 'lyon'],
    confetti: [0x0055a4, 0xffffff, 0xef4135],
    requires: [],
  },
  {
    id: 'europe',
    name: t('gp.europe'),
    tagline: t('gp.europe.tag'),
    tracks: ['hambourg', 'rome', 'paris'],
    confetti: [0x003399, 0xffcc00, 0x003399, 0xffe680],
    requires: [],
  },
  {
    id: 'capitales',
    name: t('gp.capitals'),
    tagline: t('gp.capitals.tag'),
    tracks: ['londres', 'bruxelles', 'berlin'],
    confetti: [0xc8102e, 0xffffff, 0xffcc00, 0x1a1a1a],
    requires: [],
  },
  {
    id: 'banquet',
    name: t('gp.banquet'),
    tagline: t('gp.banquet.tag'),
    tracks: ['marseille', 'venise', 'repas'],
    confetti: [0xd4af37, 0xffffff, 0x8e1b3a, 0x2f7fb5],
    requires: [],
  },
  {
    id: 'tour',
    name: t('gp.tour'),
    tagline: t('gp.tour.tag'),
    tracks: ['lille', 'monistrol', 'lyon', 'hambourg', 'rome', 'paris'],
    confetti: [0x0055a4, 0xffffff, 0xef4135, 0xffcc00],
    requires: ['france', 'europe'],
  },
];

export function getCup(id: string): CupDef | undefined {
  return CUPS.find((c) => c.id === id);
}

/** Coupe débloquée selon les coupes déjà terminées. */
export function cupUnlocked(cup: CupDef, completed: readonly string[]): boolean {
  return cup.requires.every((r) => completed.includes(r));
}
