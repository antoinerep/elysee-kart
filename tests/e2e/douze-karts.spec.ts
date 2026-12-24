/**
 * Départ à 12 karts (`__game.startRace({ bots: 11 })`, sans entrée dans les menus), sur ordinateur et sur téléphone :
 * tous affichés, classés, moins de 150 appels d'affichage. La course normale reste à 8.
 */
import { test, expect } from '@playwright/test';

for (const [device, query] of [['ordinateur', '/?nosw'], ['téléphone', '/?nosw&mobile=1']] as const) {
  test(`départ à 12, ${device}`, async ({ page }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize(device === 'ordinateur' ? { width: 1280, height: 720 } : { width: 844, height: 390 });
    await page.goto(query);
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
    for (const [trackId, variant] of [['repas'], ['paris', 'strike']] as const) {
      const r = await page.evaluate(async ([id, v]) => {
        const g = window.__game!;
        await g.startRace({ trackId: id, variant: v as 'strike' | undefined, bots: 11, skipCountdown: true });
        (g.race as unknown as { demo: boolean }).demo = true;
        let draws = 0;
        const t0 = performance.now();
        while (performance.now() - t0 < 4000) {
          await new Promise((ok) => requestAnimationFrame(ok));
          draws = Math.max(draws, g.stats.drawCalls);
        }
        return {
          draws,
          ranks: g.race.racers.map((x) => x.rank).sort((a, b) => a - b),
          moving: g.race.karts.filter((k) => k.speed > 5).length,
          status: g.powers.status.length,
        };
      }, [trackId, variant] as const);
      expect(r.ranks, trackId).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
      expect(r.moving, trackId).toBeGreaterThan(8);
      expect(r.status).toBe(12);
      expect(r.draws, trackId).toBeLessThan(150);
    }
    if (device === 'ordinateur') {
      const rows = page.locator('.hud-ranking .hud-rank-row');
      await expect(rows).toHaveCount(12);
      const last = await rows.last().boundingBox();
      const pos = await page.locator('.hud-pos').boundingBox();
      expect(last!.y + last!.height).toBeLessThanOrEqual(pos!.y);
    }
    await page.evaluate(() => window.__game!.startRace({ trackId: 'repas', skipCountdown: true }));
    expect(await page.evaluate(() => window.__game!.race.racers.length)).toBe(8);
    expect(errors).toEqual([]);
  });
}
