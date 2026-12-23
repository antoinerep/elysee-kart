/**
 * Perf (agent-engine-dev) — conditions réalistes : écran Retina (deviceScaleFactor 2), fenêtre 1600×1000,
 * sans plafond vsync. Course de 8 karts (joueur en autopilote) sur Paris et Rome : temps de frame p95.
 * Objectif p95 < 20 ms sur la machine de test : rapporté (annotation + console), n'échoue pas si dépassé
 * (dépend du GPU et de la charge). Échecs durs : erreurs JS, pixelRatio non plafonné, shaders compilés en course.
 */
import { test, expect } from '@playwright/test';

test.use({
  viewport: { width: 1600, height: 1000 },
  deviceScaleFactor: 2,
  launchOptions: {
    args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'],
  },
});

const P95_TARGET_MS = 20;

for (const trackId of ['paris', 'rome']) {
  test(`perf DPR 2 — ${trackId}`, async ({ page }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/?nosw');
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
    const res = await page.evaluate(async (id) => {
      const g = window.__game!;
      g.setGraphicsPreset('high'); // résolution fixe : mesure reproductible (pas de palier dynamique)
      g.setFpsCap(0); // mesure du coût par image : sans la limite de 60
      g.startRace({ trackId: id, skipCountdown: true });
      (g.race as unknown as { demo: boolean }).demo = true; // le joueur est piloté par l'autopilote
      await new Promise((r) => setTimeout(r, 2000));
      const progs0 = g.graphics.programs;
      const dts: number[] = [];
      let last = -1;
      await new Promise<void>((done) => {
        const t0 = performance.now();
        const tick = (now: number): void => {
          if (last >= 0) dts.push(now - last);
          last = now;
          if (now - t0 < 6000) requestAnimationFrame(tick);
          else done();
        };
        requestAnimationFrame(tick);
      });
      dts.sort((a, b) => a - b);
      const mean = dts.reduce((a, b) => a + b, 0) / dts.length;
      return {
        frames: dts.length,
        mean,
        p95: dts[Math.floor(dts.length * 0.95)],
        p99: dts[Math.floor(dts.length * 0.99)],
        pixelRatio: g.graphics.pixelRatio,
        dpr: devicePixelRatio,
        drawCalls: g.stats.drawCalls,
        newPrograms: g.graphics.programs - progs0,
      };
    }, trackId);
    const line = `[perf] ${trackId} DPR ${res.dpr} pr ${res.pixelRatio} : ${res.frames} frames, moy ${res.mean.toFixed(2)} ms, p95 ${res.p95.toFixed(2)} ms, p99 ${res.p99.toFixed(2)} ms, ${res.drawCalls} draw calls, +${res.newPrograms} programmes en course`;
    console.log(line);
    test.info().annotations.push({ type: 'perf', description: line });
    if (res.p95 >= P95_TARGET_MS) test.info().annotations.push({ type: 'warning', description: `p95 ${res.p95.toFixed(1)} ms ≥ ${P95_TARGET_MS} ms (non bloquant)` });
    expect(errors).toEqual([]);
    expect(res.dpr).toBe(2);
    expect(res.pixelRatio).toBeLessThanOrEqual(1.5);
    expect(res.drawCalls).toBeLessThan(150);
    expect(res.newPrograms).toBeLessThanOrEqual(2);
  });
}
