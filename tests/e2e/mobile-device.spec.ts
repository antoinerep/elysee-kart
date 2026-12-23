/** Écran allumé en course et reprise du son (API simulées : ni veille ni bouton silencieux en émulation). */
import { test, expect, devices } from '@playwright/test';
import { openFeature } from './helpers/menu';

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const { defaultBrowserType: _ignored, ...iphone } = devices['iPhone 13 landscape'];
test.use({ ...iphone });

test('écran allumé en course, rendu en pause ; son relancé au retour ; astuce iOS une seule fois', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const w = window as unknown as { __vis: string };
    w.__vis = 'visible';
    Object.defineProperty(document, 'visibilityState', { get: () => w.__vis, configurable: true });
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => {
          const t = new EventTarget() as EventTarget & { release?: () => Promise<void> };
          t.release = async () => void t.dispatchEvent(new Event('release'));
          return t;
        },
      },
    });
  });
  await page.goto('/?mobile=1&nosw=1');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  const lock = () => page.evaluate(() => window.__game!.mobile.wakeLock);
  const ctx = () => page.evaluate(() => window.__game!.audio.context?.state ?? null);
  expect(await lock()).toBe(false);

  await openFeature(page, 'race', 'tap');
  await expect(page.locator('.mk-tip')).toBeVisible();
  await expect.poll(ctx).toBe('running');
  await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', trackId: 'test', laps: 3, skipCountdown: true }));
  await expect.poll(lock).toBe(true);

  const vis = (v: string) => page.evaluate((s) => {
    (window as unknown as { __vis: string }).__vis = s;
    document.dispatchEvent(new Event('visibilitychange'));
  }, v);
  await vis('hidden');
  await expect.poll(ctx).toBe('suspended');
  await vis('visible');
  await expect.poll(ctx).toBe('running');

  await page.locator('.mk-pause').tap();
  await expect.poll(lock).toBe(false);
  await expect.poll(ctx).toBe('suspended');
  // Toucher un réglage ne relance pas le son pendant la pause.
  await page.locator('.pause-settings').tap();
  await page.locator('.set-touch').tap();
  await page.locator('.touch-settings .pause-hand').tap();
  await page.waitForTimeout(500);
  expect(await ctx()).toBe('suspended');
  await page.locator('.touch-settings .ek-back').tap();
  await page.locator('.hub-settings .ek-back').tap();
  await page.locator('.overlay.pause .menu-btn', { hasText: 'Reprendre' }).tap();
  await expect.poll(lock).toBe(true);
  await expect.poll(ctx).toBe('running');

  await page.reload();
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  await openFeature(page, 'race', 'tap');
  await page.waitForTimeout(500);
  await expect(page.locator('.mk-tip')).toHaveCount(0);
  expect(errors).toEqual([]);
});
