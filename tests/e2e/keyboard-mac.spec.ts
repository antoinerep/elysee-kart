/**
 * Testeur de touches de l'écran « Commandes » (retour PO clavier Mac AZERTY) + relâchement des touches
 * à la perte de focus — agent-engine-dev.
 */
import { test, expect, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

async function load(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(() => localStorage.removeItem('elysee-kart.keys.v1'));
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  return errors;
}

test.describe('Testeur de touches', () => {
  test('« Appuie sur une touche » : libellé, code, action et joueur ; flèches décrites sans naviguer ; Échap termine', async ({ page }) => {
    const errors = await load(page);
    await openFeature(page, 'keys');
    const scr = page.locator('.controls-screen');
    await expect(scr).toBeVisible();
    await expect(scr.locator('.ctl-layout')).not.toBeEmpty();

    await scr.locator('.ctl-test').click();
    await expect(scr.locator('.ctl-test-out')).toContainText('Appuie sur une touche');

    // Drift de J2 (préréglage IJKL) : position Semicolon (« M » sur un AZERTY Mac).
    await page.keyboard.press('Semicolon');
    const out = scr.locator('.ctl-test-out');
    await expect(out).toHaveAttribute('data-code', 'Semicolon');
    await expect(out).toContainText('Drift');
    const t = await page.evaluate(() => window.__game!.game.controls.lastTest);
    expect(t?.code).toBe('Semicolon');
    expect(t?.p2).toEqual(['drift']);

    // Z/W physique : accélérer en solo et pour J1 ; la touche est surlignée tant qu'elle est tenue.
    await page.keyboard.down('KeyW');
    await expect(scr.locator('.kb-key.held[data-code="KeyW"]')).toHaveCount(1);
    await expect(out).toContainText('Accélérer');
    await page.keyboard.up('KeyW');
    await expect(scr.locator('.kb-key.held')).toHaveCount(0);

    // Flèche haut : décrite (J2 au préréglage flèches → rien en IJKL), ne navigue pas ; le testeur reste actif.
    await page.keyboard.press('ArrowUp');
    await expect(out).toHaveAttribute('data-code', 'ArrowUp');
    await expect(scr.locator('.ctl-test-log li')).toHaveCount(3);
    expect(await page.evaluate(() => window.__game!.game.controls.report())).toContain('Semicolon');

    // Échap : fin du test (l'écran reste ouvert), puis Échap ferme.
    await page.keyboard.press('Escape');
    await expect(scr.locator('.ctl-test')).toHaveText('Tester mes touches');
    await expect(scr).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(scr).toBeHidden();
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('perte de focus en course : les touches tenues sont relâchées', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', skipCountdown: true, trackId: 'test', laps: 1, bots: 0 }));
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.__game!.game.input.anyKeyHeld())).toBe(true);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    expect(await page.evaluate(() => window.__game!.game.input.anyKeyHeld())).toBe(false);
    await page.keyboard.up('ArrowUp');
    expect(errors, errors.join('\n')).toEqual([]);
  });
});
