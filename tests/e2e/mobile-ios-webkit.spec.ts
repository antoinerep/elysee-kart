/**
 * iPhone dans le vrai moteur WebKit (Playwright WebKit, `npx playwright install webkit`) — ignoré s'il n'est pas installé.
 * Vérifie que le jeu démarre sans erreur sous WebKit avec un profil iPhone 14, détection mobile, bandeau
 * « écran d'accueil », menus au doigt, joystick → braquage. (Le comportement tactile propre à iOS — capture
 * implicite, permission du gyroscope — reste à confirmer sur un vrai iPhone : docs/MOBILE-IOS.md.)
 */
import { existsSync } from 'node:fs';
import { test, expect, devices } from '@playwright/test';
import { webkit } from 'playwright-core';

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

    await page.locator('.overlay.title .menu-btn').first().tap();
    await page.locator('.char-card:not(.locked)').first().tap();
    await page.locator('.track-card:not(.soon)').first().tap();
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
});
