/**
 * Pilotes FACTICES, pour vérifier l'écran de choix à 28 pilotes et 4 pilotes perso (33 cartes). Ils n'existent que
 * dans les tests : le jeu n'a que le point d'entrée `__game.setRoster`, sans aucune donnée. Noms : ceux des futurs
 * pilotes (docs/pilotes-2.md), pour vérifier que les plus longs tiennent sur une carte.
 */
import type { Page } from '@playwright/test';
import { CHARACTERS } from '../../../src/data/characters';
import type { CharacterDef, CharacterGroup } from '../../../src/core/types';

const NAMES: [string, CharacterGroup, number][] = [
  ['François Hollande', 'ancien', 0xd9547a],
  ['Philippe Poutou', 'ancien', 0xc4161c],
  ['Christine Boutin', 'ancien', 0x5b8fc7],
  ['Jean Lassalle', 'ancien', 0x4f8a3a],
  ['Jacques Cheminade', 'ancien', 0x6a6f8a],
  ['George Washington', 'invite', 0x1f3a6b],
  ['Ségolène Royal', 'ancien', 0xe86a92],
  ['Nicolas Sarkozy', 'ancien', 0x1a55b0],
  ['François Bayrou', 'ancien', 0xf08a1d],
  ['Valérie Pécresse', 'ancien', 0x3f7fd8],
  ['Benoît Hamon', 'ancien', 0x2fa06a],
  ['Nicolas Dupont-Aignan', 'ancien', 0x20407a],
];
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** Les 16 pilotes du jeu + 12 factices (fiche d'un pilote existant). */
export const roster28 = (): CharacterDef[] => [
  ...clone(CHARACTERS),
  ...NAMES.map(([name, group, body], i): CharacterDef => ({
    ...clone(CHARACTERS[(i * 5 + 2) % CHARACTERS.length]),
    id: `factice-${i}`,
    name,
    shortName: undefined,
    group,
    status: group === 'invite' ? 'Invité' : 'Ancien candidat',
    colors: { body, accent: 0xffffff, driver: 0x222222 },
    unlocked: true,
  })),
];
export const customs4 = (): CharacterDef[] =>
  ['Capitaine Quiche', 'Turbo', 'Mamie Brioche', 'Éric le Rouge'].map((name, i): CharacterDef => ({
    ...clone(CHARACTERS[i + 2]),
    id: `perso-0000000${i}`,
    name,
    shortName: undefined,
    group: undefined,
    status: 'Pilote perso',
    colors: { body: [0xd7263d, 0x2e9e5b, 0xf6d02f, 0x7a3fb8][i], accent: 0xf2f2f2, driver: 0x222222 },
    custom: true,
  }));

/** Remplace les pilotes affichés : 28 (29 cartes avec « + Mon pilote ») ou 28 + 4 pilotes perso (33 cartes). */
export async function useFakeDrivers(page: Page, customs: boolean): Promise<void> {
  await page.evaluate(([b, c]) => window.__game!.setRoster(b, c), [roster28(), customs ? customs4() : []] as const);
}
