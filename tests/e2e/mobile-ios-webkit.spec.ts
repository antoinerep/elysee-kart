/**
 * iPhone dans le vrai moteur WebKit (Playwright WebKit, `npx playwright install webkit`) — ignoré s'il n'est pas installé.
 * Vérifie que le jeu démarre sans erreur sous WebKit avec un profil iPhone 14, détection mobile, bandeau
 * « écran d'accueil », menus au doigt, joystick → braquage. (Le comportement tactile propre à iOS — capture
 * implicite, permission du gyroscope — reste à confirmer sur un vrai iPhone : docs/MOBILE-IOS.md.)
 */
import { existsSync } from 'node:fs';
import { test, expect, devices } from '@playwright/test';
import { webkit } from 'playwright-core';
import { openFeature } from './helpers/menu';

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const { defaultBrowserType: _ignored, ...iphone } = devices['iPhone 14 landscape'];
let installed = false;
try {
  installed = existsSync(webkit.executablePath());
} catch {
  installed = false;
}

test.use({ ...iphone, browserName: 'webkit', channel: '', launchOptions: {} });

test.describe('WebKit iPhone', () => {
  test.skip(!installed, 'WebKit Playwright non installé (npx playwright install webkit)');

  test('démarre sans erreur, bandeau écran d’accueil, joystick braque', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/?nosw=1');
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
    expect(await page.evaluate(() => window.__game!.mobile.enabled)).toBe(true);
    await expect(page.locator('.mk-a2hs')).toBeVisible();

    await openFeature(page, 'race', 'tap');
    await page.locator('.char-card:not(.locked)').first().tap();
    await page.locator('.pick-btn').tap();
    await page.locator('.track-card:not(.soon)').first().tap();
    await page.locator('.go-btn:visible').tap();
    await page.waitForFunction(() => window.__game!.game.mode === 'race', null, { timeout: 15_000 });
    await expect(page.locator('.mk-touch')).toBeVisible();

    const vp = page.viewportSize()!;
    const sx = vp.width * 0.2;
    const sy = vp.height * 0.6;
    const zone = page.locator('.mk-zone-left');
    const ev = { pointerId: 5, pointerType: 'touch', isPrimary: true, bubbles: true, clientY: sy };
    await zone.dispatchEvent('pointerdown', { ...ev, clientX: sx });
    await zone.dispatchEvent('lostpointercapture', { ...ev, clientX: sx });
    await zone.dispatchEvent('pointermove', { ...ev, clientX: sx + 60 });
    await page.waitForFunction(() => window.__game!.input.touch.steer > 0.5);
    await zone.dispatchEvent('pointerup', { ...ev, clientX: sx + 60 });
    await page.waitForFunction(() => window.__game!.input.touch.steer === 0);
    expect(errors).toEqual([]);
  });

  test('pavé du code, bande de rappel, gaucher', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/?nosw=1&net=loopback');
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
    await openFeature(page, 'online', 'tap');
    await page.getByTestId('net-code-input').tap();
    for (const c of 'KLMNP') await page.locator('.code-pad-key', { hasText: c }).tap();
    await expect(page.locator('.code-pad-cells')).toHaveText('KLMNP');
    await expect(page.getByTestId('code-pad-join')).toBeEnabled();
    await expect(page.locator('.mk-tip')).toBeHidden();
    await page.screenshot({ path: 'test-results/webkit-code-pad.png' });
    await page.getByTestId('code-pad-close').tap();
    await page.getByTestId('net-name').tap();
    await page.keyboard.type('Marianne');
    await expect(page.locator('.mk-echo-text')).toHaveText('Marianne');
    await page.locator('.mk-echo-done').tap();
    await expect(page.locator('.mk-echo')).toBeHidden();
    await page.evaluate(() => {
      window.__game!.lobby.close();
      window.__game!.mobile.controls!.setLeftHanded(true);
      window.__game!.startRace({ characterId: 'macron', trackId: 'test', laps: 3, skipCountdown: true });
    });
    await expect(page.locator('.mk-drift')).toBeVisible();
    const half = page.viewportSize()!.width / 2;
    for (const sel of ['.mk-drift', '.mk-pause', '.hud-minimap']) {
      const b = (await page.locator(sel).boundingBox())!;
      expect(b.width).toBeGreaterThan(40);
      expect(b.x + b.width).toBeLessThan(half);
    }
    await page.screenshot({ path: 'test-results/webkit-gaucher.png' });
    expect(errors).toEqual([]);
  });
});
