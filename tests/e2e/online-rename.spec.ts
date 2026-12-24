/**
 * E2E « changer de pseudo dans le salon » (`?net=loopback`, sans Internet) : hôte puis invité se renomment, l'autre
 * voit le nom dans la liste puis en course ; saisie conservée, clavier, manette et téléphone.
 */
import { test, expect, devices, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

test.setTimeout(120_000);
test.use({ actionTimeout: 15_000 });

const names = (p: Page): Promise<string[]> => p.evaluate(() => ((window.__game!.net as { players?: { name: string }[] }).players ?? []).map((x) => x.name));

async function open(ctx: BrowserContext, query: string): Promise<Page> {
  const page = await ctx.newPage();
  await page.goto(`/${query}`);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  return page;
}

async function salon(browser: Browser, opts: Parameters<Browser['newContext']>[0] = {}, query = '?net=loopback'): Promise<{ ctx: BrowserContext; host: Page; guest: Page }> {
  const ctx = await browser.newContext(opts);
  const host = await open(ctx, query);
  await openFeature(host, 'online');
  await host.getByTestId('net-name').fill('Hôtesse');
  await host.getByTestId('net-public').uncheck();
  await host.getByTestId('net-create').click();
  await expect(host.getByTestId('net-room-code')).toHaveText(/^[A-HJ-NP-Z]{5}$/);
  const guest = await open(ctx, `${query}&room=${(await host.getByTestId('net-room-code').textContent())!.trim()}`);
  await expect.poll(async () => (await names(guest)).length, { timeout: 15_000 }).toBe(2);
  await expect.poll(async () => (await names(host)).length, { timeout: 15_000 }).toBe(2);
  return { ctx, host, guest };
}

test('hôte puis invité se renomment ; nom vu par l’autre au salon et en course', async ({ browser }) => {
  const { ctx, host, guest } = await salon(browser);
  // Un seul crayon par poste : le sien.
  for (const p of [host, guest]) await expect(p.locator('.net-rename')).toHaveCount(1);

  await host.bringToFront();
  await host.getByTestId('net-rename').click();
  const field = host.getByTestId('net-rename-input');
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('Hôtesse');
  await host.keyboard.type('Mari');
  // L'état du salon arrive chaque seconde : ni la saisie ni le focus ne sont perdus.
  await host.waitForTimeout(2500);
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('Mari');
  await host.screenshot({ path: 'test-results/rename-desktop-edit.png' });
  await host.keyboard.type('anne la Grande');
  await expect(field).toHaveValue('Marianne la Gran'); // 16 caractères au plus
  const before = await host.evaluate(() => (window.__game!.net as unknown as { players: { name: string }[] }).players[0].name);
  await field.fill('Gros C0nnard');
  await field.press('Enter');
  await expect(host.getByText('Pseudo refusé : reste bon enfant !')).toBeVisible();
  expect(await host.evaluate(() => (window.__game!.net as unknown as { players: { name: string }[] }).players[0].name)).toBe(before);
  await host.getByTestId('net-rename').click();
  await field.fill('Marianne');
  await host.keyboard.press('Enter');
  await expect(field).toBeHidden();
  await expect(host.getByTestId('net-rename')).toBeFocused();
  await expect(guest.getByTestId('net-players')).toContainText('Marianne');

  await guest.bringToFront();
  await guest.getByTestId('net-rename').click();
  await guest.keyboard.type('Raté');
  await guest.keyboard.press('Escape');
  await expect(guest.getByTestId('net-players')).not.toContainText('Raté');
  await guest.getByTestId('net-rename').click();
  await guest.getByTestId('net-rename-input').fill('<b>Zoé</b>');
  await guest.getByTestId('net-rename').click(); // ✓
  await expect(host.getByTestId('net-players')).toContainText('<b>Zoé</b>');
  // Manette : crayon, saisie, validation.
  const pad = (a: string): Promise<void> => guest.evaluate((x) => (window.__game!.game as unknown as { input: { pushMenuAction(a: string): void } }).input.pushMenuAction(x), a);
  await guest.getByTestId('net-rename').focus();
  await pad('confirm');
  await expect(guest.getByTestId('net-rename-input')).toBeFocused();
  await guest.getByTestId('net-rename-input').fill('Zoé');
  await pad('confirm');
  await expect(guest.getByTestId('net-rename-input')).toBeHidden();
  await expect.poll(() => names(host)).toEqual(['Marianne', 'Zoé']);
  expect(await names(guest)).toEqual(['Marianne', 'Zoé']);
  expect(await guest.evaluate(() => localStorage.getItem('elysee-kart.net.name'))).toBe('Zoé');
  await host.bringToFront();
  await host.screenshot({ path: 'test-results/rename-desktop.png' });

  await host.getByTestId('net-track').selectOption('test');
  await host.getByTestId('net-launch').click();
  for (const [p, mine, other] of [[host, 'Marianne', 'Zoé'], [guest, 'Zoé', 'Marianne']] as const) {
    await expect(p.getByTestId('net-lobby')).toBeHidden({ timeout: 15_000 });
    const seen = await p.evaluate(() => ({
      racers: window.__game!.racers.slice(0, 2).map((r) => r.displayName),
      tag: (window.__game!.game as unknown as { nameTags(): ({ text: string } | null)[] }).nameTags()[1]!.text,
    }));
    expect(seen.racers).toEqual([mine, other]);
    expect(seen.tag).toContain(other);
    await p.bringToFront();
    await expect(p.locator('.hud-ranking')).toContainText(other);
  }
  await ctx.close();
});

test('2 joueurs sur le poste : J2 par défaut suit J1, puis garde le pseudo saisi', async ({ browser }) => {
  const { ctx, host, guest } = await salon(browser);
  await guest.bringToFront();
  await guest.getByTestId('net-duo').click();
  await expect(guest.getByTestId('net-rename2')).toBeVisible();
  const rename = async (id: string, field: string, name: string): Promise<void> => {
    await guest.getByTestId(id).click();
    await guest.getByTestId(field).fill(name);
    await guest.keyboard.press('Enter');
  };
  await rename('net-rename', 'net-rename-input', 'Léa');
  await expect(host.getByTestId('net-player-duo')).toContainText('Léa (J2)');
  await rename('net-rename2', 'net-rename-input2', 'Tom');
  await expect(guest.getByTestId('net-duo-name')).toHaveValue('Tom');
  await rename('net-rename', 'net-rename-input', 'Lou');
  await expect(host.getByTestId('net-player-duo')).toContainText('Tom');
  await expect(host.getByTestId('net-player-duo')).toContainText('J2 de Lou');
  await ctx.close();
});

for (const viewport of [{ width: 844, height: 390 }, { width: 667, height: 375 }]) {
  test(`téléphone ${viewport.width}×${viewport.height} : crayon, rappel du texte, rien ne déborde`, async ({ browser }) => {
    const { defaultBrowserType: _ignored, ...iphone } = devices['iPhone 13 landscape'];
    const { ctx, host, guest } = await salon(browser, { ...iphone, viewport }, '?mobile=1&nosw=1&net=loopback');
    await guest.bringToFront();
    const fits = async (): Promise<void> => {
      const over = await guest.evaluate(() => {
        const box = document.querySelector('.net-room')!.getBoundingClientRect();
        const bad = [...document.querySelectorAll('.net-player.me, .net-player.me *')].filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width > 0 && (r.left < box.left || r.right > box.right || r.right > e.closest('.net-player')!.getBoundingClientRect().right + 1);
        });
        const room = document.querySelector('.net-room')!;
        return { bad: bad.map((e) => e.className), wide: room.scrollWidth - room.clientWidth };
      });
      expect(over).toEqual({ bad: [], wide: 0 });
    };
    await fits();
    const pencil = guest.getByTestId('net-rename');
    const b = (await pencil.boundingBox())!;
    expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(40);
    await guest.screenshot({ path: `test-results/rename-mobile-${viewport.width}.png` });
    await pencil.tap();
    await guest.keyboard.type('Marianne');
    const echo = guest.locator('.mk-echo');
    await expect(echo).toBeVisible();
    await expect(echo.locator('.mk-echo-label')).toHaveText('Votre pseudo');
    await expect(echo.locator('.mk-echo-text')).toHaveText('Marianne');
    await fits();
    await guest.screenshot({ path: `test-results/rename-mobile-${viewport.width}-edit.png` });
    // « OK » de la bande ferme le clavier et valide.
    await echo.locator('.mk-echo-done').tap();
    await expect(echo).toBeHidden();
    await expect(guest.getByTestId('net-rename-input')).toBeHidden();
    await expect(host.getByTestId('net-players')).toContainText('Marianne');
    await ctx.close();
  });
}

test('téléphone : la liste des pilotes reste où le doigt l’a laissée quand le salon se rafraîchit', async ({ browser }) => {
  const { ctx, host, guest } = await salon(browser, { ...devices['iPhone 13'], defaultBrowserType: undefined, viewport: { width: 667, height: 375 } }, '?mobile=1&nosw=1&net=loopback');
  for (const p of [host, guest]) {
    await p.bringToFront();
    const at = (): Promise<number[]> => p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.net-room .dp-grid, .net-lobby, .net-room')].filter((e) => e.offsetParent).map((e) => Math.round(e.scrollTop)));
    const grid = p.locator('.net-room > .net-pilot .dp-grid');
    await p.locator('.net-room > .net-pilot .dp-grid > :not(.hidden)').first().click();
    expect(await grid.evaluate((g) => (g.scrollTop = g.scrollHeight))).toBeGreaterThan(0);
    await p.waitForTimeout(100);
    const before = await at();
    expect(Math.max(...before)).toBeGreaterThan(20);
    await p.waitForTimeout(2600); // l'état du salon arrive chaque seconde
    expect(await at()).toEqual(before);
    // Toucher un pilote du bas le montre sans déplacer la liste.
    await p.locator('.net-room > .net-pilot .dp-grid > :not(.hidden)').last().click();
    await p.waitForTimeout(1500);
    expect(await grid.evaluate((g) => g.scrollTop)).toBeGreaterThan(before[0] * 0.8);
  }
  await ctx.close();
});
