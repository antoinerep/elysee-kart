/**
 * Smoke test e2e du Milestone 2 (agent-engine-dev) : menus clavier, compte à rebours, HUD course,
 * objet/signature via `__game`, tableau final et « Rejouer ».
 */
import { test, expect, type Page } from '@playwright/test';
import { openFeatureByKeys } from './helpers/menu';

async function load(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 20_000 });
  return errors;
}

test.describe('Milestone 2 — Course, Bots & Objets', () => {
  test('roster v0.2.1 : Riner présent, Bertrand absent, réplique affichée', async ({ page }) => {
    const errors = await load(page);
    await openFeatureByKeys(page, 'race');
    await expect(page.locator('.char-card')).toHaveCount(44);
    await expect(page.locator('.char-card .char-name', { hasText: 'Bertrand' })).toHaveCount(0);
    const riner = page.locator('.char-card', { hasText: 'Riner' });
    await expect(riner).toHaveCount(1);
    await riner.hover();
    await expect(page.locator('.char-detail .cd-quote')).toContainText('Ippon !');
    await page.waitForTimeout(400);
    await page.screenshot({ path: 'test-results/roster.png' });
    expect(errors).toEqual([]);
  });

  test('menus clavier : titre → pilote → circuit → course avec feux', async ({ page }) => {
    const errors = await load(page);
    await expect(page.locator('.overlay.title')).toBeVisible();
    await openFeatureByKeys(page, 'race');
    await expect(page.locator('.char-card')).toHaveCount(44);
    await expect(page.locator('.char-card.locked')).toHaveCount(0);
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.char-card.selected .char-name')).toContainText('Attal');
    await page.keyboard.press('Enter');
    // Les 17 circuits sont livrés (test, Lyon, Hambourg, Monistrol, Lille, Paris, Rome, Berlin, Marseille, Bruxelles, Londres, Venise, Repas présidentiel, La Chambre, Caventou, Stadtpark, Les Marches du pouvoir) : tous sélectionnables.
    await expect(page.locator('.track-card')).toHaveCount(18);
    await expect(page.locator('.track-card.soon')).toHaveCount(0);
    await expect(page.locator('.track-soon')).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(page.locator('.hud-lights')).toBeVisible();
    const st = await page.evaluate(() => ({
      phase: window.__game!.race.phase,
      n: window.__game!.racers.length,
      me: window.__game!.racers[0].character.id,
      mods: window.__game!.modules,
    }));
    console.log('[M2] départ :', JSON.stringify(st));
    expect(st.phase).toBe('countdown');
    expect(st.n).toBe(8);
    expect(st.me).toBe('attal');
    await page.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 6000 });
    await expect(page.locator('.hud-pos-total')).toContainText('/ 8');
    await expect(page.locator('.hud-lapnum')).toContainText('1/3');
    await page.waitForTimeout(1500);
    const dc = await page.evaluate(() => window.__game!.stats.drawCalls);
    expect(dc).toBeLessThan(150);
    expect(errors).toEqual([]);
  });

  test('HUD : objet, jauge de signature, mini-classement', async ({ page }) => {
    await load(page);
    await page.evaluate(() => window.__game!.startRace({ characterId: 'merkel', skipCountdown: true }));
    await page.evaluate(() => window.__game!.giveItem(0, 'bouclier'));
    await expect(page.locator('.hud-item-name')).toContainText('Bouclier');
    await page.evaluate(() => window.__game!.setSignatureCharge(0, 1));
    await expect(page.locator('.hud-sig')).toHaveClass(/ready/);
    await expect(page.locator('.hud-sig-name')).toContainText('Raute');
    await expect(page.locator('.hud-rank-row')).toHaveCount(8);
    await expect(page.locator('.hud-rank-row.me')).toHaveCount(1);
  });

  test('Macron : popup « EN MÊME TEMPS — FOR SURE ! » à la signature, réplique au menu', async ({ page }) => {
    await load(page);
    await openFeatureByKeys(page, 'race');
    const idx = await page.locator('.char-card .char-name').allTextContents();
    const macron = idx.findIndex((n) => n.includes('Macron'));
    await page.locator('.char-card').nth(macron).hover();
    await expect(page.locator('.char-detail .cd-quote')).toContainText('For Sure !');
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', skipCountdown: true }));
    await page.evaluate(() => window.__game!.race.ctx.emit({ type: 'signature', racerId: 0 }));
    await expect(page.locator('.hud-popup')).toContainText('FOR SURE');
  });

  test('tableau final : 8 lignes, Rejouer relance une course', async ({ page }) => {
    await load(page);
    await page.evaluate(() => window.__game!.startRace({ skipCountdown: true }));
    await page.waitForTimeout(500);
    await page.evaluate(() => window.__game!.race.finalize());
    await expect(page.locator('.overlay.results')).toBeVisible();
    await expect(page.locator('.results-table tr')).toHaveCount(8);
    const race0 = await page.evaluate(() => window.__game!.race.raceTime);
    await page.locator('.overlay.results .menu-btn', { hasText: 'Rejouer' }).click();
    await expect(page.locator('.overlay.results')).toBeHidden();
    const st = await page.evaluate(() => ({ phase: window.__game!.race.phase, t: window.__game!.race.raceTime }));
    expect(st.phase).toBe('countdown');
    expect(st.t).toBeLessThan(race0);
  });
});
