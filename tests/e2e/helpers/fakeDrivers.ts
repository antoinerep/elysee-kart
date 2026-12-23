/**
 * Quatre pilotes perso FACTICES, pour vérifier l'écran de choix à 43 cartes. Ils n'existent que dans les tests : le jeu
 * n'a que le point d'entrée `__game.setRoster`, sans aucune donnée.
 */
import type { Page } from '@playwright/test';
import { CHARACTERS } from '../../../src/data/characters';
import type { CharacterDef } from '../../../src/core/types';

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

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

/** Les 38 pilotes du jeu et 4 pilotes perso (43 cartes avec « + Mon pilote »). */
export async function useFakeCustoms(page: Page): Promise<void> {
  await page.evaluate(([b, c]) => window.__game!.setRoster(b, c), [clone(CHARACTERS), customs4()] as const);
}
