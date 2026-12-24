/**
 * Chargement à la demande (`?alademande=1` : sans lui, un navigateur piloté charge tout d'avance) : rien de superflu
 * avant l'écran titre, ville absente, invitation à froid, départ en ligne qui attend les villes, hors ligne.
 */
import { test, expect, type Page } from '@playwright/test';

const Q = '?mobile=0&alademande=1';
const CITY = /assets\/(lyon|hambourg|monistrol|lille|paris|rome|berlin|marseille|bruxelles|londres|venise|repas|chambre)-/;

function watch(page: Page): { files: string[]; errors: string[] } {
  const w = { files: [] as string[], errors: [] as string[] };
  page.on('request', (r) => w.files.push(r.url()));
  page.on('pageerror', (e) => w.errors.push(e.message));
  return w;
}
const ready = (page: Page): Promise<unknown> => page.waitForFunction(() => !!window.__game && window.__game.game.menus.screen === 'title', null, { timeout: 30_000 });
const pick = (page: Page, trackId: string): Promise<void> =>
  page.evaluate((id) => void window.__game!.game.menus.onStart!({ characterId: 'macron', trackId: id, variant: 'normal', difficulty: '150cc', laps: 3, players: 1 } as never), trackId);
const racing = (page: Page, trackId: string): Promise<unknown> =>
  page.waitForFunction((id) => window.__game!.game.mode === 'race' && window.__game!.game.trackId === id && window.__game!.modules.items, trackId, { timeout: 20_000 });

test('aucune ville avant le titre, puis seulement celle de la course ; Bataille et Atelier s’ouvrent', async ({ page }) => {
  const w = watch(page);
  await page.goto('/' + Q + '&nosw=1');
  await ready(page);
  expect(w.files.filter((f) => CITY.test(f) || /LobbyUI|Workshop/.test(f))).toEqual([]);
  await expect(page.locator('#splash')).toHaveCount(0);
  await pick(page, 'venise');
  await racing(page, 'venise');
  expect(w.files.filter((f) => CITY.test(f)).every((f) => f.includes('venise'))).toBe(true);
  await page.evaluate(() => window.__game!.game.toMenu());
  await page.evaluate(() => window.__game!.startRace({ mode: 'battle', characterId: 'macron' }));
  expect(await page.evaluate(() => window.__game!.battle !== null)).toBe(true);
  await page.evaluate(() => window.__game!.game.toMenu());
  await page.evaluate(() => window.__game!.game.openWorkshop());
  await expect(page.locator('.workshop')).toBeVisible();
  expect(w.errors).toEqual([]);
});

test('ville introuvable : nouveaux essais, message, menu toujours utilisable', async ({ page }) => {
  const w = watch(page);
  await page.route(/assets\/rome-/, (r) => r.fulfill({ status: 404, body: '' }));
  await page.goto('/' + Q + '&nosw=1');
  await ready(page);
  await pick(page, 'rome');
  await expect(page.getByTestId('chunk-loading')).toBeVisible();
  await expect(page.getByTestId('chunk-failed')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('chunk-reload')).toHaveText('Recharger le jeu');
  await expect(page.getByTestId('chunk-loading')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('chunk-failed')).toBeHidden();
  expect(await page.evaluate(() => window.__game!.game.mode)).toBe('menu');
  await pick(page, 'lille');
  await racing(page, 'lille');
  expect(w.errors).toEqual([]);
});

test('jeu introuvable au démarrage : bouton « Recharger le jeu », jamais un écran noir', async ({ page }) => {
  await page.route(/assets\/three-/, (r) => r.fulfill({ status: 404, body: '' }));
  await page.goto('/' + Q + '&nosw=1');
  await expect(page.locator('#splash-reload')).toHaveText('Recharger le jeu', { timeout: 15_000 });
});

test('invitation à froid : l’hôte attend que l’invité ait la ville', async ({ context, page: host }) => {
  const h = watch(host);
  await host.goto('/' + Q + '&nosw=1&net=loopback');
  await ready(host);
  await host.evaluate(() => window.__game!.game.menus.onOnline!());
  await expect(host.getByTestId('net-lobby')).toBeVisible();
  const code = await host.evaluate(async () => {
    const l = window.__game!.lobby;
    await l.create();
    l.session!.setSettings({ trackId: 'berlin' });
    return l.session!.code;
  });
  const guest = await context.newPage();
  const g = watch(guest);
  let release = (): void => {};
  const gate = new Promise<void>((r) => (release = r));
  await guest.route(/assets\/berlin-/, async (r) => {
    await gate;
    await r.continue();
  });
  await guest.goto('/' + Q + `&nosw=1&net=loopback&room=${code}`);
  await host.waitForFunction(() => window.__game!.lobby.session!.state.players.length === 2, null, { timeout: 20_000 });
  await host.waitForTimeout(600);
  expect(await host.evaluate(() => window.__game!.lobby.session!.launch())).toBe(true);
  await host.waitForTimeout(1500);
  expect(await host.evaluate(() => [window.__game!.lobby.session!.waitingCity, window.__game!.game.mode])).toEqual([true, 'menu']);
  release();
  await racing(host, 'berlin');
  await racing(guest, 'berlin');
  expect([...h.errors, ...g.errors]).toEqual([]);
});

test('hors ligne après la première visite : toutes les villes', async ({ context, page }) => {
  const w = watch(page);
  await page.goto('/' + Q);
  await ready(page);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 40_000 });
  await context.setOffline(true);
  await page.reload();
  await ready(page);
  await pick(page, 'marseille');
  await racing(page, 'marseille');
  expect(w.errors).toEqual([]);
});
