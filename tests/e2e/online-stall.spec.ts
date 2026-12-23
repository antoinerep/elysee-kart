import { expect, test, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

/** Un onglet figé quelques secondes (chargement, capture, machine chargée) ne doit pas passer pour un départ. */
const freeze = (p: Page, ms: number): Promise<void> =>
  p.evaluate((d) => {
    const end = performance.now() + d;
    while (performance.now() < end);
  }, ms);

test('En ligne — un poste figé 5 s ne coupe pas la partie', async ({ browser }) => {
  test.setTimeout(150_000);
  const ctx = await browser.newContext({ viewport: { width: 900, height: 560 } });
  const host = await ctx.newPage();
  const guest = await ctx.newPage();
  await host.goto('/?net=loopback');
  await openFeature(host, 'online');
  await host.locator('[data-testid=net-create]').click();
  const code = (await host.locator('[data-testid=net-room-code]').textContent())!.trim();
  await guest.goto(`/?net=loopback&room=${code}`);
  const count = (p: Page): Promise<number> => p.locator('[data-testid=net-players] .net-pname', { hasText: '👤' }).count();
  await expect.poll(() => count(host), { timeout: 20_000 }).toBe(2);
  await expect.poll(() => count(guest), { timeout: 20_000 }).toBe(2);
  for (const p of [guest, host]) {
    await freeze(p, 5000);
    await host.waitForTimeout(2500);
    expect(await count(host), 'joueurs vus par l’hôte').toBe(2);
    expect(await count(guest), 'joueurs vus par l’invité').toBe(2);
  }
  await ctx.close();
});
