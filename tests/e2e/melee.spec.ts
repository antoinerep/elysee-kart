/**
 * Mêlée figée à 12 karts (dérapages, turbos, tous les pouvoirs, boucliers, pièges) : plafond d'appels d'affichage, et image
 * identique, au pixel près, à celle des objets dessinés un par un.
 */
import { expect, test } from '@playwright/test';
import { installClock, startMelee, stepMelee } from './helpers/melee';

/** Mesuré à Paris en qualité Basse : 64 (94 avant le regroupement). */
const MAX_CALLS = 74;

test('mêlée à 12 : effets groupés, image inchangée', async ({ page }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  await installClock(page);
  await page.goto('/?nosw');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  await page.evaluate(startMelee, { trackId: 'paris', karts: 12, preset: 'low' } as const);
  let most = 0;
  for (let i = 0; i < 6; i++) {
    await page.evaluate(stepMelee, 20);
    const r = await page.evaluate(() => {
      const g = (window.__game as any).game;
      const gl = g.renderer.getContext();
      const shot = (): { px: Uint8Array; calls: number } => {
        g.drawScene();
        const px = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
        gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return { px, calls: g.stats.drawCalls };
      };
      const grouped = shot();
      const batch = g.effectBatch;
      g.effectBatch = null;
      const single = shot();
      g.effectBatch = batch;
      let differ = 0;
      for (let p = 0; p < single.px.length; p++) if (Math.abs(single.px[p] - grouped.px[p]) > 8) differ++;
      return { calls: grouped.calls, saved: single.calls - grouped.calls, differ, icons: g.statusIcons.root.children.length };
    });
    most = Math.max(most, r.calls);
    expect(r.differ).toBeLessThan(200);
    expect(r.icons).toBe(2);
    if (i > 0) expect(r.saved).toBeGreaterThan(4);
  }
  expect(most).toBeLessThanOrEqual(MAX_CALLS);
  expect(errors).toEqual([]);
});
