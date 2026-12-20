/**
 * Accessibilité (agent-engine-dev) : panneau du titre, aides à la conduite (direction forte + drift auto),
 * mode daltonien / contraste élevé, puis course d'1 tour sans erreur en ne tenant QUE l'accélérateur.
 */
import { test, expect, type Page } from '@playwright/test';

async function load(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(() => {
    localStorage.removeItem('elysee-kart.a11y.v1');
    localStorage.removeItem('elysee-kart.keys.v1');
  });
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  return errors;
}

test.describe('Accessibilité', () => {
  test('panneau du titre : options activées, persistées, appliquées au HUD', async ({ page }) => {
    const errors = await load(page);
    await page.locator('.a11y-btn').click();
    const panel = page.locator('.a11y-settings');
    await expect(panel).toBeVisible();
    // J1 : aide Légère → Forte, drift auto ; mode daltonien ; contraste élevé.
    await panel.locator('[data-testid="a11y-steer-p1"]').click();
    await panel.locator('[data-testid="a11y-steer-p1"]').click();
    await expect(panel.locator('[data-testid="a11y-steer-p1"] b')).toHaveText('Forte');
    await panel.locator('[data-testid="a11y-drift-p1"]').click();
    await panel.locator('[data-testid="a11y-cb"]').click();
    await expect(panel.locator('[data-testid="a11y-cb"] b')).toHaveText('Deutéranopie');
    await panel.locator('[data-testid="a11y-hc"]').click();
    const a = await page.evaluate(() => window.__game!.a11y);
    expect(a.prefs.players[0]).toEqual({ steer: 'strong', autoDrift: true });
    expect(a.prefs.colorBlind).toBe('deuteranopia');
    expect(a.htmlClasses).toEqual(expect.arrayContaining(['a11y-cb', 'a11y-cb-deuteranopia', 'a11y-hc']));
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('elysee-kart.a11y.v1') ?? '{}').colorBlind)).toBe('deuteranopia');
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('aide forte + drift auto : 1 tour bouclé en tenant seulement l’accélérateur, sans erreur', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await load(page);
    await page.evaluate(() => window.__game!.a11y.set({ colorBlind: 'tritanopia', reducedMotion: 'on', players: [{ steer: 'strong', autoDrift: true }] }));
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', skipCountdown: true, trackId: 'test', laps: 1, bots: 0 }));
    expect(await page.evaluate(() => window.__game!.a11y.assisted[0])).toBe(true);
    await expect(page.locator('.hud-race[data-player="1"] .assist-badge').first()).toBeAttached({ timeout: 5000 });
    await page.keyboard.down('KeyW');
    await page.waitForFunction(() => window.__game!.race.racers[0].finished, null, { timeout: 130_000, polling: 500 });
    await page.keyboard.up('KeyW');
    const k = await page.evaluate(() => ({ respawns: window.__game!.kart.respawnCount, walls: window.__game!.kart.wallHitCount, a: window.__game!.a11y }));
    // Le kart a suivi le circuit tout seul (aucun replacement), le drift auto a servi au moins une fois.
    expect(k.respawns).toBe(0);
    expect(k.a.autoDrifts[0]).toBeGreaterThan(0);
    expect(k.a.htmlClasses).toEqual(expect.arrayContaining(['a11y-cb-tritanopia', 'a11y-reduced-motion']));
    await page.screenshot({ path: 'test-results/a11y-finish.png' });
    expect(errors, errors.join('\n')).toEqual([]);
  });
});
