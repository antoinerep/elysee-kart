/** Fête des conscrits en ligne : les chars qui roulent sont au même endroit chez l'hôte et chez l'invité. */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

type Net = { players?: unknown[]; race?: { started: boolean } | null };

async function open(browser: Browser, query: string, errors: string[]): Promise<Page> {
  const ctx = browser.contexts()[0] ?? (await browser.newContext());
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/${query}`);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  return page;
}

test('conscrits : mêmes chars roulants chez les deux joueurs', async ({ browser }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  const host = await open(browser, '?net=loopback', errors);
  await openFeature(host, 'online');
  await host.locator('[data-testid=net-name]').fill('Hôtesse');
  await host.locator('[data-testid=net-create]').click();
  const code = (await host.locator('[data-testid=net-room-code]').textContent())!.trim();
  const guest = await open(browser, `?net=loopback&room=${code}`, errors);
  await guest.waitForFunction(() => ((window.__game!.net as Net).players?.length ?? 0) === 2, null, { timeout: 15_000 });
  await host.locator('[data-testid=net-track]').selectOption('monistrol');
  await host.locator('[data-testid=net-variant]').selectOption('conscrits');
  await expect(guest.locator('[data-testid=net-variant]')).toHaveValue('conscrits');
  await host.locator('[data-testid=net-launch]').click();
  for (const p of [host, guest]) {
    await p.waitForFunction(() => window.__game!.race?.phase === 'racing' && window.__game!.race.raceTime > 2, null, { timeout: 45_000 });
    expect(await p.evaluate(() => (window.__game!.game as unknown as { trackId: string }).trackId)).toBe('monistrol:conscrits');
  }
  const read = (p: Page): Promise<{ time: number; wall: number; at: number[][] }> =>
    p.evaluate(() => {
      const { race, track } = window.__game!;
      return { time: race.raceTime, wall: Date.now(), at: track.movingObstacles!.filter((o) => o.soft).map((o) => o.position.toArray()) };
    });
  const [a, b] = await Promise.all([read(host), read(guest)]);
  expect(a.at.some((q) => q[0] < 1e4)).toBe(true);
  // même horloge de course, à la latence près : moins de 2 m d'écart à 4,5 m/s
  expect(Math.abs(a.time - b.time - (a.wall - b.wall) / 1000)).toBeLessThan(0.45);
  // et, au même temps de course, exactement les mêmes positions
  const same = await guest.evaluate((time) => {
    const { track } = window.__game!;
    track.stepObstacles!(time);
    return track.movingObstacles!.filter((o) => o.soft).map((o) => o.position.toArray());
  }, a.time);
  const rest = await host.evaluate((time) => {
    const { track } = window.__game!;
    track.stepObstacles!(time);
    return track.movingObstacles!.filter((o) => o.soft).map((o) => o.position.toArray());
  }, a.time);
  expect(same).toEqual(rest);
  expect(errors).toEqual([]);
});
