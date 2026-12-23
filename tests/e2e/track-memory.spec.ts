/** Circuits enchaînés : la mémoire du GPU revient au niveau du premier, et un circuit libéré se rejoue normalement. */
import { expect, test, type Page } from '@playwright/test';

const CITIES = ['paris', 'lille', 'lyon', 'rome', 'berlin', 'venise'];

async function play(page: Page, trackId: string): Promise<{ geometries: number; textures: number; calls: number; kept: number }> {
  // Sans bots : les pilotes tirés au sort ont leur propre cache et brouilleraient la mesure.
  await page.evaluate((id) => window.__game!.startRace({ trackId: id, skipCountdown: true, bots: 0 }), trackId);
  await page.waitForTimeout(500);
  return page.evaluate(() => {
    const g = window.__game!.game;
    const kept = (g as unknown as { trackCache: Map<string, unknown> }).trackCache.size;
    return { ...g.renderer.info.memory, calls: g.renderer.info.render.calls, kept };
  });
}

for (const [device, query, keep] of [['téléphone', '&mobile=1', 1], ['ordinateur', '', 3]] as const) {
  test(`${device} : six circuits, puis retour au premier`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto(`/?nosw${query}`);
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0);
    const first = await play(page, CITIES[0]);
    let last = first;
    for (const c of CITIES.slice(1)) {
      last = await play(page, c);
      expect(last.kept).toBeLessThanOrEqual(keep);
    }
    const back = await play(page, CITIES[0]);
    console.log(device, JSON.stringify({ first, last, back }));
    expect(back.geometries).toBeLessThan(first.geometries * (keep === 1 ? 1.1 : 2.2));
    expect(back.textures).toBeLessThan(first.textures * (keep === 1 ? 1.1 : 1.6));
    expect(back.calls).toBeGreaterThan(20);
    // Ralenti sur le circuit reconstruit, puis démo derrière les menus.
    await page.waitForTimeout(2500);
    expect(await page.evaluate(() => window.__game!.game.startReplay('last' as never))).toBe(true);
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      window.__game!.game.stopReplay();
      window.__game!.game.toMenu();
    });
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => window.__game!.game.renderer.info.render.calls)).toBeGreaterThan(20);
    expect(errors).toEqual([]);
  });
}
