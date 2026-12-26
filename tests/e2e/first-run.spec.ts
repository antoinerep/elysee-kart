/** Tout premier lancement : Lyon et 100cc présélectionnés jusqu'à la première course terminée (`?firstrun=1`). */
import { test, expect, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

async function load(page: Page): Promise<void> {
  await page.goto('/?firstrun=1&tutoprompt=1');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
}

async function toTracks(page: Page): Promise<void> {
  await openFeature(page, 'race');
  await page.keyboard.press('Enter'); // pilote présélectionné
  await expect.poll(() => page.evaluate(() => window.__game!.game.menus.screen)).toBe('track');
}

const selection = (page: Page) => page.evaluate(() => {
  const s = window.__game!.game.menus.selection;
  return { track: s.trackId, difficulty: s.difficulty };
});
const stored = (page: Page, k: string) => page.evaluate((key) => localStorage.getItem(key), k);

test('nouveau joueur : Lyon et 100cc, puis 150cc après la première course', async ({ page }) => {
  await load(page);
  await expect(page.locator('.overlay.title .title-tuto')).toBeVisible();
  expect(await stored(page, 'elysee-kart.difficulty')).toBeNull();
  await toTracks(page);
  expect(await selection(page)).toEqual({ track: 'lyon', difficulty: '100cc' });
  await expect(page.locator('.diff-card.diff-100cc').first()).toBeVisible();
  await expect(page.locator('.diff-levels .diff-100cc')).toHaveClass(/selected/);

  // Rechargement avant d'avoir fini : toujours nouveau (pilote enregistré seulement).
  await load(page);
  await toTracks(page);
  expect(await selection(page)).toEqual({ track: 'lyon', difficulty: '100cc' });
  expect(await stored(page, 'elysee-kart.difficulty')).toBeNull();

  // Course lancée sans répondre au tutoriel, puis arrivée forcée.
  await page.locator('.overlay.menu:not(.hidden) .menu-btn').last().click();
  await page.waitForFunction(() => window.__game!.game.trackId === 'lyon' && window.__game!.race.phase !== 'finished' && window.__game!.game.menus.screen === null, null, { timeout: 30_000 });
  expect(await stored(page, 'elysee-kart.tutorial.v1')).toBe('later');
  await page.evaluate(() => {
    const race = window.__game!.race;
    race.finalize();
    (race as unknown as { onEvent(e: { type: 'finish'; racerId: number }): void }).onEvent({ type: 'finish', racerId: 0 });
  });
  await expect.poll(() => stored(page, 'elysee-kart.stats.v1')).not.toBeNull();
  expect((await selection(page)).difficulty).toBe('150cc');

  await load(page);
  await expect(page.locator('.overlay.title .title-tuto')).toBeHidden();
  await toTracks(page);
  expect((await selection(page)).difficulty).toBe('150cc');
});
