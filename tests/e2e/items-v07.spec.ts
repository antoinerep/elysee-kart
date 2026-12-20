/**
 * v0.7 (agent-ai-gameplay) — Nouveaux objets : chacun donné via `giveItem` puis utilisé sans erreur,
 * pictogramme SVG dans le slot du HUD, draw calls < 150.
 */
import { test, expect, type Page } from '@playwright/test';

const NEW_ITEMS = ['langueDeBois', 'promesse', 'tripleSondage', 'referendum', 'greve', 'remaniement'];

async function load(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 20_000 });
  return errors;
}

async function pulseItem(page: Page): Promise<void> {
  await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1, useItem: true }));
  await page.waitForTimeout(120);
  await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
  await page.waitForTimeout(350);
}

test('v0.7 — les 6 nouveaux objets s’utilisent sans erreur, icône SVG au HUD, < 150 draw calls', async ({ page }) => {
  const errors = await load(page);
  await page.evaluate(() => window.__game!.startRace({ characterId: 'philippe', skipCountdown: true }));
  await page.waitForTimeout(1200);
  let maxCalls = 0;
  for (const kind of NEW_ITEMS) {
    await page.evaluate((k) => window.__game!.giveItem(0, k as never), kind);
    expect(await page.evaluate(() => window.__game!.racers[0].item)).toBe(kind);
    await page.waitForTimeout(150);
    expect(await page.locator('.hud-item-icon svg.item-icon').count()).toBeGreaterThan(0);
    // Triple Sondage : 1 appui pour l'orbite + 3 tirs.
    const presses = kind === 'tripleSondage' ? 4 : 1;
    for (let i = 0; i < presses; i++) await pulseItem(page);
    const after = await page.evaluate(() => ({ item: window.__game!.racers[0].item, calls: window.__game!.stats.drawCalls }));
    expect(after.item, `${kind} non consommé`).toBeNull();
    maxCalls = Math.max(maxCalls, after.calls);
    if (kind === 'remaniement') await page.screenshot({ path: 'test-results/items-v07-remaniement.png' });
  }
  console.log(`[v0.7] draw calls max pendant les objets : ${maxCalls}`);
  expect(maxCalls).toBeLessThan(150);
  expect(errors, errors.join('\n')).toEqual([]);
});
