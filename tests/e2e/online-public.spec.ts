/**
 * E2E liste publique des salons, SANS Internet (`?net=loopback` → annuaire BroadcastChannel) :
 * l'hôte crée un salon public, une autre page le voit dans « En ligne », rejoint ; le salon disparaît quand l'hôte part.
 * Le vrai chemin Nostr est couvert par online-real.spec.ts (ONLINE_REAL=1).
 */
import { test, expect } from '@playwright/test';
import { openFeature } from './helpers/menu';

test('liste publique (loopback) : annonce, rejoindre, retrait', async ({ browser }) => {
  test.setTimeout(120_000);
  const ctx = await browser.newContext();
  const host = await ctx.newPage();
  await host.goto('/?net=loopback');
  await host.waitForFunction(() => !!window.__game, null, { timeout: 30_000 });
  await openFeature(host, 'online');
  await host.locator('[data-testid=net-name]').fill('Hôtesse');
  await expect(host.locator('[data-testid=net-public]')).toBeChecked();
  await host.locator('[data-testid=net-create]').click();
  await expect(host.locator('[data-testid=net-room-code]')).toHaveText(/^[A-HJ-NP-Z]{5}$/);
  const code = (await host.locator('[data-testid=net-room-code]').textContent())!.trim();
  const roomName = await host.evaluate(() => (window.__game!.net as { roomName?: string }).roomName ?? '');
  expect(roomName).toMatch(/^\S+ (des?|du|de la) .+ \d{1,2}$/);

  const guest = await ctx.newPage();
  await guest.goto('/?net=loopback');
  await guest.waitForFunction(() => !!window.__game, null, { timeout: 30_000 });
  await openFeature(guest, 'online');
  const row = guest.locator(`.net-public-room[data-code=${code}]`);
  await expect(row).toContainText(roomName, { timeout: 15_000 });
  await expect(row).toContainText('1/12');
  await row.locator('[data-testid=net-public-join]').click();
  await host.waitForFunction(() => ((window.__game!.net as { players?: unknown[] }).players?.length ?? 0) === 2, null, { timeout: 15_000 });
  // Diagnostic visible dans le salon
  await expect(guest.locator('[data-testid=net-diag-summary]')).toContainText('1 pair');
  expect(((await guest.evaluate(() => (window.__game!.net as { log?: string[] }).log)) ?? []).length).toBeGreaterThan(2);

  // Un 3e observateur voit le salon (2/8) puis le voit disparaître quand l'hôte ferme.
  const watcher = await ctx.newPage();
  await watcher.goto('/?net=loopback');
  await watcher.waitForFunction(() => !!window.__game, null, { timeout: 30_000 });
  await openFeature(watcher, 'online');
  const wrow = watcher.locator(`.net-public-room[data-code=${code}]`);
  await expect(wrow).toContainText('2/12', { timeout: 15_000 });
  // Un invité est là : le premier appui prévient, le second ferme le salon.
  await host.locator('[data-testid=net-leave]').click();
  await expect(host.locator('[data-testid=net-notice]')).toContainText('fermer le salon');
  await expect(host.locator('.net-room')).toBeVisible();
  await host.locator('[data-testid=net-leave]').click();
  await expect(host.locator('.net-home')).toBeVisible();
  await expect(wrow).toHaveCount(0, { timeout: 15_000 });
});
