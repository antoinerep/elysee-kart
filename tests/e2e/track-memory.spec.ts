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

test('téléphone : les images gardées ne s’accumulent ni au choix du pilote ni de course en course', async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => {
    const made: WeakRef<HTMLCanvasElement>[] = ((window as unknown as { __canvases: unknown }).__canvases = []);
    const create = document.createElement.bind(document);
    document.createElement = ((name: string, o?: ElementCreationOptions) => {
      const e = create(name, o);
      if (name === 'canvas') made.push(new WeakRef(e as HTMLCanvasElement));
      return e;
    }) as typeof document.createElement;
  });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/?nosw&mobile=1');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0);
  const cdp = await page.context().newCDPSession(page);
  const megabytes = async (): Promise<number> => {
    for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage');
    return page.evaluate(() => {
      const made = (window as unknown as { __canvases: WeakRef<HTMLCanvasElement>[] }).__canvases;
      return made.reduce((n, r) => n + (r.deref()?.width ?? 0) * (r.deref()?.height ?? 0) * 4, 0) / 1e6;
    });
  };
  await page.locator('.overlay.title .play-btn').click();
  await page.locator('.solo-btn').click();
  await expect(page.locator('.char-box .dp-face canvas')).toHaveCount(44);
  // Chaque pilote montré à son tour : l'aperçu n'en garde que quelques-uns.
  for (const card of await page.locator('.char-card:visible').all()) await card.hover();
  const picker = await megabytes();
  const races: number[] = [];
  for (const trackId of ['rome', 'berlin', 'rome']) {
    await page.evaluate((id) => window.__game!.startRace({ trackId: id, skipCountdown: true }), trackId);
    await page.waitForTimeout(800);
    races.push(await megabytes());
  }
  console.log('canvas (Mo)', JSON.stringify({ picker, races }));
  expect(picker).toBeLessThan(16);
  for (const r of races) expect(r).toBeLessThan(12);
  expect(races[2]).toBeLessThan(races[0] + 1);
});
