/** Lignes de vitesse : comparaison au pixel, avec et sans, sur une image figée. Route et centre intacts, chacun sa moitié. */
import { test, expect } from '@playwright/test';

for (const players of [1, 2]) {
  test(`turbo : lignes au bord seulement, ${players} joueur(s)`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem('elysee-kart.splitLayout', 'horizontal'));
    await page.goto('/?nosw');
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
    await page.evaluate((n) => {
      window.__game!.setGraphicsPreset('high'); // pas de palier automatique : les lignes restent permises
      window.__game!.startRace({ trackId: 'test', players: n, skipCountdown: true });
    }, players);
    await page.waitForFunction((n) => window.__game!.split.players === n, players);
    await page.evaluate(() => window.__game!.race.karts[0].applyBoost(3, 1.4));
    await page.waitForFunction(() => (window.__game!.game as unknown as { cameraRig: { lines: number } }).cameraRig.lines > 0.8);
    const r = await page.evaluate((n) => {
      const g = window.__game!.game as unknown as {
        renderer: { getContext(): WebGL2RenderingContext };
        split: { rigs: { lines: number }[] };
        stats: { drawCalls: number };
        drawScene(): void;
      };
      const gl = g.renderer.getContext();
      const W = gl.drawingBufferWidth;
      const H = gl.drawingBufferHeight;
      const shot = (a: number, b: number): { px: Uint8Array; calls: number } => {
        g.split.rigs[0].lines = a;
        g.split.rigs[1].lines = b;
        g.drawScene();
        const px = new Uint8Array(W * H * 4);
        gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return { px, calls: g.stats.drawCalls };
      };
      const diff = (a: number, b: number): { calls: number; views: number[]; minX: number; minY: number } => {
        shot(0, 0);
        const off = shot(0, 0);
        const on = shot(a, b);
        const out = { calls: on.calls - off.calls, views: [0, 0], minX: 1, minY: 1 };
        for (let y = 0; y < H; y++)
          for (let x = 0; x < W; x++) {
            const i = (y * W + x) * 4;
            if (Math.abs(on.px[i] - off.px[i]) + Math.abs(on.px[i + 1] - off.px[i + 1]) + Math.abs(on.px[i + 2] - off.px[i + 2]) < 3) continue;
            const vh = H / n;
            out.views[n === 2 && y < vh ? 1 : 0]++;
            out.minX = Math.min(out.minX, Math.abs((2 * x) / W - 1));
            out.minY = Math.min(out.minY, (2 * (y % vh)) / vh - 1);
          }
        return out;
      };
      return n === 2 ? [diff(1, 0), diff(0, 1), diff(1, 1)] : [diff(1, 0)];
    }, players);
    for (const d of r) {
      expect(d.minX).toBeGreaterThan(0.69); // tiers central (0,33) très largement dégagé
      expect(d.minY).toBeGreaterThan(-0.17); // rien sur la route, sous l'horizon
    }
    expect(r[0].calls).toBe(1);
    expect(r[0].views[0]).toBeGreaterThan(500);
    if (players === 2) {
      expect(r[0].views[1]).toBe(0);
      expect(r[1].views[0]).toBe(0);
      expect(r[1].views[1]).toBeGreaterThan(500);
      expect(r[2].calls).toBe(2);
    }
    // turbo fini : plus rien à dessiner
    await page.waitForFunction(() => window.__game!.race.karts[0].boostTime === 0, null, { timeout: 15_000 });
    await page.waitForTimeout(100);
    if (players === 1) expect(await page.evaluate(() => (window.__game!.game as unknown as { speedLines: { mesh: { visible: boolean } } }).speedLines.mesh.visible)).toBe(false);
    expect(errors).toEqual([]);
  });
}
