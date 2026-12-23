/**
 * E2E « En ligne à 2 sur un poste » (src/net, protocole v2) — SANS Internet (`?net=loopback`, BroadcastChannel) :
 *  - hôte à 2 joueurs (écran partagé) + invité distant à 1 joueur ;
 *  - hôte à 1 joueur + invité à 2 joueurs.
 * Vérifie : places du salon (un poste à 2 = 2 places), course lancée avec 3 humains qui bougent, les deux vues
 * du poste à 2 (écran partagé, HUD ×2), étiquettes 👤, puis retour au salon après l'arrivée de tous les humains.
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { driverCard, openFeature } from './helpers/menu';

type Net = Record<string, unknown> & {
  role: string;
  players?: { name: string; char: string; duo: { name: string; char: string } | null }[];
  seats?: number;
  localPlayers?: number;
  myGlobals?: number[];
  lobbyInRace?: boolean;
  race?: { started: boolean; snapshotsReceived: number; reconcileError: number } | null;
};

async function open(browser: Browser, query: string): Promise<{ page: Page; errors: string[] }> {
  const ctx = browser.contexts()[0] ?? (await browser.newContext());
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/${query}`);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  return { page, errors };
}

const net = (p: Page): Promise<Net> => p.evaluate(() => window.__game!.net as Net);

/** Pilote automatique du joueur local `player` (0 = J1, 1 = J2) : suit la ligne centrale via setVirtualInput. */
async function autopilot(p: Page, player: number): Promise<void> {
  await p.evaluate((pl) => {
    const g = window.__game!;
    const w = window as unknown as Record<string, number | undefined>;
    const key = `__ap${pl}`;
    if (w[key]) clearInterval(w[key]);
    w[key] = window.setInterval(() => {
      const k = g.race.karts[pl];
      const tr = g.track;
      const pr = tr.project(k.position);
      const target = tr.centerline.getPointAt((pr.t + 12 / tr.length) % 1);
      const want = Math.atan2(target.x - k.position.x, target.z - k.position.z);
      let d = want - k.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      g.setVirtualInput({ throttle: 1, steer: Math.max(-1, Math.min(1, -d * 2.5)) }, pl);
    }, 16);
  }, player);
}

async function createRoom(host: Page, name: string, two = false): Promise<string> {
  await openFeature(host, 'online');
  await expect(host.locator('[data-testid=net-lobby]')).toBeVisible();
  await host.locator('[data-testid=net-name]').fill(name);
  await host.locator('[data-testid=net-public]').uncheck();
  // Cartes « 1 joueur » / « 2 joueurs » : visibles d'emblée, au-dessus de « Créer » et « Rejoindre ».
  await expect(host.locator('[data-testid=net-solo]')).toBeChecked();
  const top = (id: string): Promise<number> => host.locator(`[data-testid=${id}]`).evaluate((e) => e.getBoundingClientRect().top);
  expect(await top('net-duo')).toBeLessThan(await top('net-create'));
  expect(await top('net-duo')).toBeLessThan(await top('net-join'));
  if (two) {
    await host.locator('[data-testid=net-duo]').click();
    await expect(host.locator('[data-testid=net-duo]')).toBeChecked();
    await expect(host.locator('[data-testid=net-duo-name]')).toBeVisible();
    await expect(host.locator('[data-testid=net-duo-keys] kbd').first()).toBeVisible();
    await host.screenshot({ path: 'test-results/online-duo-home.png' });
  }
  await host.locator('[data-testid=net-create]').click();
  const code = (await host.locator('[data-testid=net-room-code]').textContent())?.trim() ?? '';
  expect(code).toMatch(/^[A-HJ-NP-Z]{5}$/);
  return code;
}

/** Positions des karts locaux 0..n-1 (x, z). */
const poses = (p: Page): Promise<number[][]> => p.evaluate(() => window.__game!.race.karts.map((k) => [k.position.x, k.position.z]));

async function runDuoRace(duoPage: Page, soloPage: Page, duoIsHost: boolean): Promise<void> {
  const host = duoIsHost ? duoPage : soloPage;
  const guest = duoIsHost ? soloPage : duoPage;
  for (const p of [host, guest]) await p.waitForFunction(() => ((window.__game!.net as Net).race?.started ?? false) === true, null, { timeout: 15_000 });
  for (const p of [host, guest]) await expect(p.locator('[data-testid=net-lobby]')).toBeHidden();
  // Poste à 2 : écran partagé (2 joueurs locaux, 2 vues), HUD de J2 affiché.
  const sp = await duoPage.evaluate(() => window.__game!.split);
  expect(sp.players).toBe(2);
  expect(['horizontal', 'vertical']).toContain(sp.layout);
  expect((await net(duoPage)).localPlayers).toBe(2);
  const views = await duoPage.evaluate(() => window.__game!.players.map((p) => ({ id: p.racerId, w: p.viewport.w, h: p.viewport.h })));
  expect(views).toHaveLength(2);
  for (const v of views) expect(v.w * v.h).toBeGreaterThan(1280 * 720 * 0.4);
  // Poste à 1 : vue unique.
  expect((await soloPage.evaluate(() => window.__game!.split)).players).toBe(1);
  // 3 humains, 5 bots.
  for (const p of [host, guest]) {
    expect(await p.evaluate(() => window.__game!.race.humanIds.length)).toBe(3);
    expect(await p.evaluate(() => window.__game!.racers.length)).toBe(8);
  }
  // Étiquettes : sur le poste à 2, tous les humains ont une étiquette 👤 (masquée seulement dans la vue de son pilote).
  const tags = await duoPage.evaluate(() => (window.__game!.game as unknown as { nameTags(): ({ kind: string; text: string } | null)[] }).nameTags());
  for (const i of [0, 1, 2]) expect(tags[i]!.kind, `étiquette humain ${i}`).toBe('human');
  for (const t of tags.slice(3)) expect(t!.kind).toBe('bot');
  // J2 local en cyan, J1 en jaune.
  const colors = await duoPage.evaluate(() => window.__game!.racers.slice(0, 2).map((r) => r.displayColor));
  expect(colors).toEqual(['#ffd23f', '#3fd1ff']);

  await duoPage.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 15_000 });
  await autopilot(duoPage, 0);
  await autopilot(duoPage, 1);
  await autopilot(soloPage, 0);
  const p0 = await Promise.all([duoPage, soloPage].map(poses));
  await duoPage.waitForTimeout(6000);
  const p1 = await Promise.all([duoPage, soloPage].map(poses));
  // Les 3 humains bougent, vus des deux postes (ids 0, 1, 2 = humains dans les deux courses locales).
  for (let pg = 0; pg < 2; pg++)
    for (const i of [0, 1, 2]) {
      const d = Math.hypot(p1[pg][i][0] - p0[pg][i][0], p1[pg][i][1] - p0[pg][i][1]);
      expect(d, `page ${pg} kart ${i} a bougé`).toBeGreaterThan(10);
    }
  // Cohérence : les karts du poste invité vus par l'hôte ≈ prédits chez l'invité.
  const mine = duoIsHost ? [2] : ((await net(guest)).myGlobals ?? []);
  expect(mine.length).toBe(duoIsHost ? 1 : 2);
  // (lus en parallèle : à ~30 m/s, chaque 100 ms d'écart entre les deux lectures vaut 3 m)
  const [hostKarts, guestKarts] = await Promise.all([
    host.evaluate((ids) => ids.map((g) => [window.__game!.race.karts[g].position.x, window.__game!.race.karts[g].position.z]), mine),
    guest.evaluate((n) => window.__game!.race.karts.slice(0, n).map((k) => [k.position.x, k.position.z]), mine.length),
  ]);
  for (let l = 0; l < mine.length; l++) expect(Math.hypot(hostKarts[l][0] - guestKarts[l][0], hostKarts[l][1] - guestKarts[l][1]), `kart invité ${l}`).toBeLessThan(10);
  await duoPage.screenshot({ path: `test-results/online-duo-${duoIsHost ? 'host' : 'guest'}.png` });

  // Arrivée des 3 humains → tableau final → retour automatique au salon pour tous.
  for (const p of [host, guest]) await p.waitForFunction(() => window.__game!.race.playerFinishTime >= 0, null, { timeout: 150_000 });
  for (const p of [host, guest]) await expect(p.locator('[data-testid=net-lobby]')).toBeVisible({ timeout: 25_000 });
  expect((await net(host)).lobbyInRace).toBe(false);
  // Le poste à 2 revient au salon avec ses 2 joueurs (prêts pour la course suivante).
  const st = await net(host);
  expect(st.seats).toBe(3);
  expect((await duoPage.evaluate(() => window.__game!.split)).players).toBe(1); // menus : vue unique
  for (const p of [duoPage, soloPage]) await p.evaluate(() => {
    const w = window as unknown as Record<string, number | undefined>;
    clearInterval(w.__ap0);
    clearInterval(w.__ap1);
  });
}

test.describe('En ligne — 2 joueurs sur un même poste', () => {
  test.setTimeout(300_000);
  test.use({ actionTimeout: 15_000 });

  test('hôte à 2 joueurs (écran partagé) + invité distant à 1 joueur', async ({ browser }) => {
    const { page: host, errors: e1 } = await open(browser, '?net=loopback');
    const code = await createRoom(host, 'Duo', true);
    // Choisi à l'accueil, gardé dans le salon : J2 avec pseudo par défaut et pilote unique.
    await expect(host.locator('[data-testid=net-duo]')).toBeChecked();
    await host.waitForFunction(() => ((window.__game!.net as Net).seats ?? 0) === 2, null, { timeout: 5000 });
    let hn = await net(host);
    expect(hn.players![0].duo!.name).toBe('Duo (J2)');
    expect(hn.players![0].duo!.char).not.toBe(hn.players![0].char);
    await expect(host.locator('[data-testid=net-player-duo]')).toContainText('Duo (J2)');
    await expect(host.locator('[data-testid=net-bots]')).toContainText('6 bots');
    // J2 ne peut pas prendre le pilote de J1.
    await (await driverCard(host, hn.players![0].char, 'click', '[data-testid=net-chars2]')).click();
    await host.waitForTimeout(200);
    expect((await net(host)).players![0].duo!.char).not.toBe(hn.players![0].char);

    const { page: guest, errors: e2 } = await open(browser, `?net=loopback&room=${code}`);
    await host.waitForFunction(() => ((window.__game!.net as Net).seats ?? 0) === 3, null, { timeout: 15_000 });
    await guest.waitForFunction(() => ((window.__game!.net as Net).seats ?? 0) === 3, null, { timeout: 15_000 });
    hn = await net(host);
    const chars = [hn.players![0].char, hn.players![0].duo!.char, hn.players![1].char];
    expect(new Set(chars).size).toBe(3);
    // L'invité ne peut pas prendre le pilote de J2 de l'hôte (grisé).
    await expect(guest.locator(`.net-char[data-char="${chars[1]}"]`)).toHaveClass(/taken/);
    await host.locator('[data-testid=net-track]').selectOption('test');
    await host.locator('[data-testid=net-laps]').selectOption('1');
    await expect(host.locator('[data-testid=net-launch]')).toHaveText('Ouvrir la séance (3 joueurs)', { timeout: 5000 });
    await expect(host.locator('[data-testid=net-bots]')).toContainText('5 bots');
    await host.screenshot({ path: 'test-results/online-duo-lobby.png' });
    await host.locator('[data-testid=net-launch]').click();
    await runDuoRace(host, guest, true);
    // Toujours 2 joueurs sur le poste de l'hôte au retour au salon.
    await expect(host.locator('[data-testid=net-duo]')).toBeChecked();
    expect(e1).toEqual([]);
    expect(e2).toEqual([]);
    await host.close();
    await guest.close();
  });

  test('hôte à 1 joueur + invité à 2 joueurs (prédiction des deux karts)', async ({ browser }) => {
    const { page: host, errors: e1 } = await open(browser, '?net=loopback');
    const code = await createRoom(host, 'Hote');
    const { page: guest, errors: e2 } = await open(browser, `?net=loopback&room=${code}`);
    await host.waitForFunction(() => ((window.__game!.net as Net).seats ?? 0) === 2, null, { timeout: 15_000 });
    await guest.locator('[data-testid=net-duo]').check();
    await host.waitForFunction(() => ((window.__game!.net as Net).seats ?? 0) === 3, null, { timeout: 10_000 });
    // Renommage du J2 (pseudo par défaut « <pseudo> (J2) »).
    await guest.locator('[data-testid=net-duo-name]').fill('Zoé');
    await guest.locator('[data-testid=net-duo-name]').press('Tab');
    await host.waitForFunction(() => (window.__game!.net as Net).players?.[1]?.duo?.name === 'Zoé', null, { timeout: 10_000 });
    const hn = await net(host);
    expect(hn.players![1].duo!.name).toBe('Zoé');
    await expect(guest.locator('[data-testid=net-duo]')).toBeChecked();
    await host.locator('[data-testid=net-track]').selectOption('test');
    await host.locator('[data-testid=net-laps]').selectOption('1');
    await expect(host.locator('[data-testid=net-launch]')).toHaveText('Ouvrir la séance (3 joueurs)', { timeout: 5000 });
    await host.locator('[data-testid=net-launch]').click();
    await runDuoRace(guest, host, false);
    await guest.waitForFunction(() => ((window.__game!.net as Net).race ?? null) === null, null, { timeout: 5000 });
    expect(e1).toEqual([]);
    expect(e2).toEqual([]);
    await host.close();
    await guest.close();
  });

  test('cartes 1 / 2 joueurs : clavier, manette, tenue à l’écran, état dans le salon', async ({ browser }) => {
    const { page: p } = await open(browser, '?net=loopback');
    await p.setViewportSize({ width: 1440, height: 789 }); // MacBook Air 13", Chrome
    await createRoom(p, 'Clavier');
    const one = p.locator('[data-testid=net-solo]');
    const two = p.locator('[data-testid=net-duo]');
    await one.focus();
    await p.keyboard.press('ArrowRight');
    await expect(two).toBeChecked();
    await expect(two).toBeFocused();
    await p.waitForFunction(() => (window.__game!.net as Net).seats === 2);
    await p.waitForTimeout(400);
    await p.screenshot({ path: 'test-results/online-duo-macbook.png' });
    // Le bouton de lancement reste visible sans défiler.
    const bottom = await p.locator('[data-testid=net-launch]').evaluate((e) => e.getBoundingClientRect().bottom);
    expect(bottom).toBeLessThanOrEqual(789);
    await p.keyboard.press('ArrowLeft');
    await p.waitForFunction(() => (window.__game!.net as Net).seats === 1);
    await expect(p.locator('[data-testid=net-duo-box]')).toBeHidden();
    // Manette : les actions de menu déplacent le focus et valident.
    const pad = (a: string): Promise<void> => p.evaluate((x) => (window.__game!.game as unknown as { input: { pushMenuAction(a: string): void } }).input.pushMenuAction(x), a);
    await p.evaluate(() => (document.activeElement as HTMLElement).blur());
    await pad('down'); // premier appui : la carte choisie prend le focus
    await expect(one).toBeFocused();
    await pad('right');
    await expect(two).toBeFocused();
    await pad('confirm');
    await expect(two).toBeChecked();
    await p.waitForFunction(() => (window.__game!.net as Net).seats === 2);
    // Quitter puis revenir : l'accueil garde le choix, toujours en tête.
    await p.locator('[data-testid=net-leave]').click();
    await expect(p.locator('.net-home')).toBeVisible(); // « ← Retour » : l'écran d'avant
    await p.locator('.ek-back:visible').click();
    await expect(p.locator('.hub-party')).toBeVisible();
    await openFeature(p, 'online');
    await expect(two).toBeVisible();
    await expect(two).toBeChecked();
    await p.close();
  });
});
