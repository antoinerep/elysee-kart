/** Départ de l'hôte en pleine course (`?net=loopback`, sans Internet) : la partie continue chez les deux invités. */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

type Net = { role: string; hostId?: string; selfId?: string; electing?: boolean; frozen?: boolean; players?: unknown[] };
const net = (p: Page): Promise<Net> => p.evaluate(() => window.__game!.net as unknown as Net);

async function open(browser: Browser, query: string): Promise<{ page: Page; errors: string[] }> {
  const ctx = browser.contexts()[0] ?? (await browser.newContext({ viewport: { width: 960, height: 540 } }));
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/${query}`);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  return { page, errors };
}

test('l’hôte ferme son onglet en course : un invité prend sa suite', async ({ browser }) => {
  test.setTimeout(240_000);
  const { page: host } = await open(browser, '?net=loopback');
  await openFeature(host, 'online');
  await host.getByTestId('net-name').fill('Ancien');
  await host.getByTestId('net-create').click();
  const code = (await host.getByTestId('net-room-code').textContent())!.trim();
  const a = await open(browser, `?net=loopback&room=${code}`);
  const b = await open(browser, `?net=loopback&room=${code}`);
  await host.waitForFunction(() => (window.__game!.net as unknown as Net).players?.length === 3, null, { timeout: 60_000 });
  await host.getByTestId('net-launch').click();
  for (const p of [a.page, b.page]) await p.waitForFunction(() => window.__game!.race.phase === 'racing' && window.__game!.race.raceTime > 1, null, { timeout: 90_000 });
  const t = await b.page.evaluate(() => window.__game!.race.raceTime);
  await host.close();
  await b.page.getByText(/la partie continue dans un instant|est maintenant l’hôte/).first().waitFor({ timeout: 15_000 });
  await b.page.screenshot({ path: 'test-results/net-hote-message.png' });
  for (const p of [a.page, b.page]) await p.waitForFunction((from) => window.__game!.race.raceTime > from + 3, t, { timeout: 60_000 });
  const [na, nb] = [await net(a.page), await net(b.page)];
  expect([na.role, nb.role].sort()).toEqual(['client', 'host']);
  expect(new Set([na.hostId, nb.hostId]).size).toBe(1);
  expect([...a.errors, ...b.errors]).toEqual([]);
});
