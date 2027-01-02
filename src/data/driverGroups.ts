/**
 * Classement des pilotes à l'écran de choix (DESIGN §4) : quatre groupes, et l'ordre alphabétique par nom de famille.
 * Sans effet sur le tirage des adversaires. Les pilotes de l'Atelier n'ont pas de groupe : `driverPicker.ts` les montre partout.
 *
 * Ajouter un pilote : rien à faire ici. `group: 'candidat'` va dans « Candidats 2027 », `'invite'` (étrangers) dans
 * « Invités du monde », le reste dans « Figures françaises ». Seul un président français s'inscrit dans `FRENCH_PRESIDENTS`.
 */
import type { CharacterDef } from '../core/types';

export const DRIVER_GROUPS = ['candidats', 'presidents', 'figures', 'monde'] as const;
export type DriverGroup = (typeof DRIVER_GROUPS)[number];

/** Présidents de la République française, anciens ou en exercice. */
const FRENCH_PRESIDENTS: ReadonlySet<string> = new Set(['degaulle', 'giscard', 'mitterrand', 'chirac', 'sarkozy', 'hollande', 'macron']);

/** Groupe d'un pilote du jeu. Un président qui se représente est d'abord candidat. */
export function driverGroup(c: Pick<CharacterDef, 'id' | 'group'>): DriverGroup {
  if (c.group === 'candidat') return 'candidats';
  if (FRENCH_PRESIDENTS.has(c.id)) return 'presidents';
  return c.group === 'invite' ? 'monde' : 'figures';
}

/** Nom qui sert au tri : sans prénom ni particule (« Gaulle », « Villepin »), mais « Le Pen » et « Giscard d’Estaing » entiers. */
export function sortName(name: string): string {
  return name.replace(/^\S+\s+/, '').replace(/^(?:(?:de|du|des)\s+|d[’'])/, '');
}

const collator = new Intl.Collator('fr', { sensitivity: 'base' });

/** Ordre alphabétique par nom de famille, accents ignorés ; même nom : par prénom. */
export function byFamilyName(a: Pick<CharacterDef, 'name'>, b: Pick<CharacterDef, 'name'>): number {
  return collator.compare(sortName(a.name), sortName(b.name)) || collator.compare(a.name, b.name);
}
