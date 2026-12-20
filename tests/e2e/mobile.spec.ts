/**
 * Mode mobile : émulation iPhone 13 en paysage (Chrome installé, tactile) + `?mobile=1`.
 * Contrôles tactiles affichés en course, tap Drift → input.drift, course lancée au doigt via les menus,
 * overlay « Tourne ton téléphone » en portrait, PWA (manifest + sw.js).
 */
import { test, expect, devices, type Page } from '@playwright/test';

// defaultBrowserType ne peut pas être surchargé dans un groupe : on garde Chrome (channel du config).
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const { defaultBrowserType: _ignored, ...iphone } = devices['iPhone 13 landscape'];

test.use({ ...iphone });

async function load(page: Page, query = '?mobile=1&nosw=1'): Promise<void> {
  await page.goto('/' + query);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 20_000 });
}

test('desktop sans ?mobile : pas de contrôles tactiles', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  await load(page, '?mobile=0&nosw=1');
  expect(await page.evaluate(() => window.__game!.mobile.enabled)).toBe(false);
  await expect(page.locator('.mk-touch')).toHaveCount(0);
  await ctx.close();
});

test('course lancée au doigt, contrôles visibles, tap Drift = drift', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await load(page);
  const st = await page.evaluate(() => ({ en: window.__game!.mobile.enabled, q: window.__game!.mobile.quality, pr: window.__game!.game.renderer.getPixelRatio() }));
  expect(st.en).toBe(true);
  expect(st.q).toBe('mobile');
  expect(st.pr).toBeLessThanOrEqual(1.5);
  // En menu : contrôles masqués
  await expect(page.locator('.mk-touch')).toBeHidden();

  // Titre → pilote → circuit, uniquement au doigt
  await page.locator('.overlay.title .menu-btn').first().tap();
  await page.locator('.char-card:not(.locked)').first().tap();
  await page.locator('.track-card:not(.soon)').first().tap();
  await page.waitForFunction(() => window.__game!.game.mode === 'race', null, { timeout: 10_000 });
  await expect(page.locator('.mk-touch')).toBeVisible();
  await expect(page.locator('.mk-drift')).toBeVisible();
  await expect(page.locator('.mk-item')).toBeVisible();
  await expect(page.locator('.mk-sig')).toBeVisible();
  await expect(page.locator('.mk-pause')).toBeVisible();

  // Drift maintenu → input.drift
  const box = (await page.locator('.mk-drift').boundingBox())!;
  const at = { pointerId: 7, pointerType: 'touch', isPrimary: false, bubbles: true, clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 };
  await page.locator('.mk-drift').dispatchEvent('pointerdown', at);
  await page.waitForFunction(() => window.__game!.input.touch.drift === true);
  expect(await page.evaluate(() => window.__game!.input.poll().drift)).toBe(true);
  await page.locator('.mk-drift').dispatchEvent('pointerup', at);
  await page.waitForFunction(() => window.__game!.input.touch.drift === false);

  // Joystick (moitié gauche) → braquage
  const vp = page.viewportSize()!;
  const sx = vp.width * 0.2;
  const sy = vp.height * 0.6;
  const zone = page.locator('.mk-zone-left');
  await zone.dispatchEvent('pointerdown', { pointerId: 9, pointerType: 'touch', bubbles: true, clientX: sx, clientY: sy });
  await zone.dispatchEvent('pointermove', { pointerId: 9, pointerType: 'touch', bubbles: true, clientX: sx + 60, clientY: sy });
  await page.waitForFunction(() => window.__game!.input.touch.steer > 0.5);
  await zone.dispatchEvent('pointerup', { pointerId: 9, pointerType: 'touch', bubbles: true, clientX: sx + 60, clientY: sy });
  await page.waitForFunction(() => window.__game!.input.touch.steer === 0);

  // Accélération auto une fois le feu vert passé
  await page.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 15_000 });
  await page.waitForFunction(() => window.__game!.input.touch.throttle === 1);
  await page.waitForFunction(() => window.__game!.kart.speed > 3, null, { timeout: 10_000 });

  // Pause tactile
  await page.locator('.mk-pause').tap();
  await page.waitForFunction(() => window.__game!.game.paused === true);
  await expect(page.locator('.mk-touch')).toBeHidden();
  expect(errors).toEqual([]);
});

test('portrait : overlay « Tourne ton téléphone »', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await load(page);
  await expect(page.locator('.mk-rotate')).toBeVisible();
  await page.setViewportSize({ width: 664, height: 390 });
  await expect(page.locator('.mk-rotate')).toBeHidden();
});

test('PWA : manifest, icônes, service worker relatifs', async ({ page }) => {
  await load(page);
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBe('./manifest.webmanifest');
  const man = await (await page.request.get('/manifest.webmanifest')).json();
  expect(man.name).toBe('Élysée Kart');
  expect(man.orientation).toBe('landscape');
  expect((await page.request.get('/' + man.icons[0].src)).ok()).toBe(true);
  const sw = await (await page.request.get('/sw.js')).text();
  expect(sw).toContain('elysee-kart-');
  expect(sw).not.toMatch(/"\/assets/);
});
