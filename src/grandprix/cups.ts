/**
 * Les cinq Grands Prix (DESIGN §6.1) : courses dans l'ordre, confettis, condition de déblocage.
 */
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
    name: 'Coupe de France',
    tagline: 'Tournée des régions',
    tracks: ['lille', 'monistrol', 'lyon'],
    confetti: [0x0055a4, 0xffffff, 0xef4135],
    requires: [],
  },
  {
    id: 'europe',
    name: 'Sommet Européen',
    tagline: 'Le second tour se joue à Paris',
    tracks: ['hambourg', 'rome', 'paris'],
    confetti: [0x003399, 0xffcc00, 0x003399, 0xffe680],
    requires: [],
  },
  {
    id: 'capitales',
    name: 'Coupe des Capitales',
    tagline: 'Trois sommets, zéro communiqué commun',
    tracks: ['londres', 'bruxelles', 'berlin'],
    confetti: [0xc8102e, 0xffffff, 0xffcc00, 0x1a1a1a],
    requires: [],
  },
  {
    id: 'banquet',
    name: 'Coupe du Banquet',
    tagline: 'Du Vieux-Port à la table des grands',
    tracks: ['marseille', 'venise', 'repas'],
    confetti: [0xd4af37, 0xffffff, 0x8e1b3a, 0x2f7fb5],
    requires: [],
  },
  {
    id: 'tour',
    name: "Tour d'Europe",
    tagline: 'Six villes, une seule investiture',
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
