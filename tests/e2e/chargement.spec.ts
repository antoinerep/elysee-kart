/**
 * Chargement à la demande (`?alademande=1` : sans lui, un navigateur piloté charge tout d'avance) : rien de superflu
 * avant l'écran titre, ville absente, invitation à froid, départ en ligne qui attend les villes, hors ligne.
 */
import { test, expect, type Page } from '@playwright/test';

const Q = '?mobile=0&alademande=1';
const CITY = /assets\/(lyon|hambourg|monistrol|lille|paris|rome|berlin|marseille|bruxelles|londres|venise|repas|chambre|caventou|stadtpark|musee|stade|marches)-/;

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

test.describe('écran de chargement', () => {
  const open = async (page: Page, query = '&nosw=1&mobile=1'): Promise<void> => {
    await page.goto('/?alademande=1' + query);
    await ready(page);
    await page.evaluate(() => window.__game!.game.loadEverything());
  };
  const loading = (page: Page) => page.getByTestId('race-loading');
  const settled = (page: Page, id: string): Promise<unknown> =>
    page.waitForFunction((k) => window.__game!.game.trackId === k && !window.__game!.game.loading.open && window.__game!.race.phase === 'countdown', id, { timeout: 30_000 });
  /** Circuits en mémoire : gardés et d'avance. */
  const kept = (page: Page): Promise<[number, string | null]> =>
    page.evaluate(() => {
      const g = window.__game!.game;
      return [(g as unknown as { trackCache: Map<string, unknown> }).trackCache.size, g.ahead.value && g.ahead.id];
    });

  test('ville, étapes, puis décompte entier ; mêmes départs à la suite, rejouer compris', async ({ page }) => {
    test.setTimeout(120_000);
    const w = watch(page);
    await open(page);
    for (const [trackId, name] of [['paris', 'Paris'], ['lille', 'Lille'], ['berlin', 'Berlin']]) {
      await pick(page, trackId);
      await expect(loading(page)).toContainText(name);
      await settled(page, trackId);
      expect(await page.evaluate(() => window.__game!.race.raceTime)).toBeLessThan(-2);
      expect(await kept(page)).toEqual([1, null]);
      expect(await page.evaluate(() => window.__game!.stats.drawCalls)).toBeGreaterThan(20);
      expect(await page.evaluate(() => (window.__game!.game as unknown as { models: { opacity: number }[] }).models.every((m) => m.opacity === 1))).toBe(true);
    }
    await page.evaluate(() => window.__game!.game.restartRace());
    await settled(page, 'berlin');
    await page.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 20_000 });
    expect(w.errors).toEqual([]);
  });

  test('Échap y renonce ; la course suivante part normalement', async ({ page }) => {
    const w = watch(page);
    await open(page);
    // Même tâche : l'appui arrive avant la construction.
    expect(
      await page.evaluate(async () => {
        const g = window.__game!.game;
        const p = g.startRace({ trackId: 'rome' });
        const shown = g.loading.open;
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
        return [shown, await p, g.loading.open, g.mode, g.ahead.id];
      }),
    ).toEqual([true, false, false, 'menu', null]);
    await pick(page, 'lille');
    await settled(page, 'lille');
    expect(w.errors).toEqual([]);
  });

  test('écran du circuit au téléphone : ville choisie construite d’avance, une seule en mémoire, puis bon départ', async ({ page }) => {
    test.setTimeout(120_000);
    const w = watch(page);
    await open(page);
    const card = async (id: string): Promise<void> => {
      const i = await page.evaluate((k) => (window.__game!.game.menus as unknown as { tracks: { id: string }[] }).tracks.findIndex((x) => x.id === k), id);
      await page.locator('.track-card').nth(i).click();
    };
    const ahead = (id: string): Promise<unknown> => page.waitForFunction((k) => window.__game!.game.ahead.value !== null && window.__game!.game.ahead.id === k, id, { timeout: 20_000 });
    const toTracks = (): Promise<void> => page.evaluate(() => (window.__game!.game.menus.show('character'), window.__game!.game.menus.show('track')));
    await toTracks();
    await card('paris');
    await ahead('paris');
    await card('lyon');
    await ahead('lyon');
    expect(await page.evaluate(() => window.__game!.game.mode)).toBe('menu'); // choisir ne lance rien
    expect(await kept(page)).toEqual([1, 'lyon']);
    await page.evaluate(() => window.__game!.game.menus.selectVariant('mirror'));
    await page.evaluate(() => (window.__game!.game.menus as unknown as { launch(): void }).launch()); // variante changée au dernier moment
    await settled(page, 'lyon:mirror');
    expect(await kept(page)).toEqual([1, null]);
    // Course suivante : la ville affichée derrière le menu est libérée avant de construire l'autre.
    await page.evaluate(() => window.__game!.game.toMenu());
    await toTracks();
    await card('paris');
    await ahead('paris');
    expect(await kept(page)).toEqual([1, 'paris']);
    expect(await page.evaluate(() => window.__game!.game.trackId)).toBe('test');
    await page.evaluate(() => window.__game!.game.menus.show('title'));
    await expect.poll(() => kept(page)).toEqual([1, null]);
    await toTracks();
    await ahead('paris');
    await page.locator('.go-btn:not(.gp-go)').click();
    await settled(page, 'paris');
    expect(await kept(page)).toEqual([1, null]);
    expect(w.errors).toEqual([]);
  });

  test('salon sur téléphone : rien n’est construit d’avance (deux circuits en mémoire feraient recharger la page)', async ({ page }) => {
    await open(page, '&nosw=1&net=loopback&mobile=1');
    await page.evaluate(async () => {
      window.__game!.game.menus.onOnline!();
      await new Promise((r) => setTimeout(r, 500));
      await window.__game!.lobby.create();
      window.__game!.lobby.session!.setSettings({ trackId: 'berlin' });
    });
    await page.waitForTimeout(4000);
    expect(await page.evaluate(() => [window.__game!.game.ahead.id, window.__game!.game.ahead.value])).toEqual([null, null]);
  });

  test('salon sur ordinateur : circuit construit d’avance une fois l’écran immobile, un seul, puis plus rien', async ({ page }) => {
    test.setTimeout(90_000);
    const w = watch(page);
    await open(page, '&nosw=1&net=loopback');
    await page.evaluate(async () => {
      window.__game!.game.menus.onOnline!();
      await new Promise((r) => setTimeout(r, 500));
      await window.__game!.lobby.create();
      window.__game!.lobby.session!.setSettings({ trackId: 'berlin' });
    });
    const ahead = (id: string): Promise<unknown> => page.waitForFunction((k) => window.__game!.game.ahead.value !== null && window.__game!.game.ahead.id === k, id, { timeout: 20_000 });
    await ahead('berlin');
    await page.evaluate(() => window.__game!.lobby.session!.setSettings({ trackId: 'lille:braderie' }));
    expect(await page.evaluate(() => window.__game!.game.ahead.value)).toBeNull();
    await ahead('lille:braderie');
    // Fini : la boucle ne construit plus rien et ne dessine pas.
    const before = await page.evaluate(() => ({ ...window.__game!.game.frameCount }));
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => window.__game!.game.frameCount.drawn)).toBe(before.drawn);
    expect(await kept(page)).toEqual([1, 'lille:braderie']);
    await page.evaluate(() => window.__game!.lobby.session!.launch());
    await settled(page, 'lille:braderie');
    expect(await kept(page)).toEqual([2, null]); // ordinateur : TRACKS_KEPT
    await page.evaluate(() => window.__game!.lobby.leave());
    await page.waitForTimeout(3000);
    expect((await kept(page))[1]).toBeNull();
    expect(w.errors).toEqual([]);
  });
});
