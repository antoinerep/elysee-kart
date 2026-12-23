/**
 * E2E « En ligne » (src/net) — deux pages du même navigateur, SANS Internet :
 *  - `?net=loopback`     : transport BroadcastChannel (salon, jonction, course 1 tour complète, hôte qui part) ;
 *  - `?net=loopback-rtc` : vrai WebRTC signalé par BroadcastChannel → valide le canal `fast` pré-négocié.
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { driverCard, openFeature } from './helpers/menu';

// WebRTC entre deux onglets sans STUN : candidats ICE en IP locale (pas d'obfuscation mDNS).
test.use({ launchOptions: { args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns'] } });

type Net = Record<string, unknown> & {
  role: string;
  players?: { name: string; char: string; ready: boolean }[];
  peers?: { id: string; rtt: number; fast: boolean }[];
  inRace?: boolean;
  bytesInPerSec?: number;
  bytesOutPerSec?: number;
  race?: { started: boolean; snapshotsReceived: number; snapshotsSent: number; reconcileError: number; tick: number } | null;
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

/** Pilote automatique dans la page : suit la ligne centrale via setVirtualInput. */
async function autopilot(p: Page): Promise<void> {
  await p.evaluate(() => {
    const g = window.__game!;
    const w = window as unknown as { __ap?: number };
    if (w.__ap) clearInterval(w.__ap);
    w.__ap = window.setInterval(() => {
      const k = g.race.karts[0];
      const tr = g.track;
      const pr = tr.project(k.position);
      const target = tr.centerline.getPointAt((pr.t + 12 / tr.length) % 1);
      const want = Math.atan2(target.x - k.position.x, target.z - k.position.z);
      let d = want - k.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      // steer +1 = droite ; le cap augmente vers la gauche (avant = (sin yaw, cos yaw))
      g.setVirtualInput({ throttle: 1, steer: Math.max(-1, Math.min(1, -d * 2.5)) });
    }, 16);
  });
}

async function createRoom(host: Page, name: string): Promise<string> {
  await openFeature(host, 'online');
  await expect(host.locator('[data-testid=net-lobby]')).toBeVisible();
  await host.locator('[data-testid=net-name]').fill(name);
  await host.locator('[data-testid=net-create]').click();
  const code = (await host.locator('[data-testid=net-room-code]').textContent())?.trim() ?? '';
  expect(code).toMatch(/^[A-HJ-NP-Z]{5}$/);
  return code;
}

test.describe('En ligne — pair-à-pair, hôte autoritaire', () => {
  test.setTimeout(240_000);

  test('variante au salon : Lille en Braderie, la même course chez les deux joueurs', async ({ browser }) => {
    const { page: host, errors: e1 } = await open(browser, '?net=loopback');
    const code = await createRoom(host, 'Hôtesse');
    const { page: guest, errors: e2 } = await open(browser, `?net=loopback&room=${code}`);
    await guest.waitForFunction(() => ((window.__game!.net as Net).players?.length ?? 0) === 2, null, { timeout: 15_000 });
    const pick = host.locator('[data-testid=net-variant]');
    await host.locator('[data-testid=net-track]').selectOption('paris');
    await pick.selectOption('strike');
    await expect(guest.locator('[data-testid=net-variant]')).toHaveValue('strike');
    // Changer de ville repart du circuit normal.
    await host.locator('[data-testid=net-track]').selectOption('lille');
    await expect(pick).toHaveValue('normal');
    await pick.selectOption('braderie');
    await expect(guest.locator('[data-testid=net-track]')).toHaveValue('lille');
    await expect(guest.locator('[data-testid=net-variant]')).toHaveValue('braderie');
    await expect(guest.locator('[data-testid=net-variant]')).toBeDisabled();
    await host.screenshot({ path: 'test-results/online-variant.png' });
    await host.locator('[data-testid=net-launch]').click();
    for (const p of [host, guest]) {
      await p.waitForFunction(() => ((window.__game!.net as Net).race?.started ?? false) === true, null, { timeout: 30_000 });
      expect(await p.evaluate(() => (window.__game!.game as unknown as { trackId: string }).trackId)).toBe('lille:braderie');
      await p.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 30_000 });
    }
    expect([...e1, ...e2]).toEqual([]);
  });

  test('salon, jonction par lien, course 1 tour complète, hôte qui part', async ({ browser }) => {
    const { page: host, errors: e1 } = await open(browser, '?net=loopback');
    const code = await createRoom(host, 'Hôtesse');
    // Le client ouvre le lien d'invitation.
    const { page: guest, errors: e2 } = await open(browser, `?net=loopback&room=${code}`);
    await host.waitForFunction(() => ((window.__game!.net as Net).players?.length ?? 0) === 2, null, { timeout: 15_000 });
    await guest.waitForFunction(() => ((window.__game!.net as Net).players?.length ?? 0) === 2, null, { timeout: 15_000 });
    const hn = await net(host);
    expect(hn.role).toBe('host');
    expect((await net(guest)).role).toBe('client');
    // Pilotes uniques
    const chars = hn.players!.map((p) => p.char);
    expect(new Set(chars).size).toBe(2);
    // Le client choisit un pilote déjà pris → refusé
    await (await driverCard(guest, chars[0], 'click', '[data-testid=net-chars]')).click();
    await guest.waitForTimeout(400);
    expect((await net(host)).players![1].char).not.toBe(chars[0]);
    // Salon neuf : circuit tiré au hasard (jamais le circuit d'essai), le même affiché chez l'invité.
    const drawn = await host.locator('[data-testid=net-track]').inputValue();
    expect(drawn).not.toBe('test');
    await expect(guest.locator('[data-testid=net-track]')).toHaveValue(drawn);
    // L'hôte règle 1 tour sur le circuit d'essai. Plus de bouton « Prêt » : un invité présent est prêt, l'hôte lance quand il veut.
    await host.locator('[data-testid=net-track]').selectOption('test');
    await host.locator('[data-testid=net-laps]').selectOption('1');
    await expect(guest.locator('[data-testid=net-ready]')).toHaveCount(0);
    await expect(host.locator('[data-testid=net-launch]')).toBeEnabled({ timeout: 5000 });
    await expect(host.locator('[data-testid=net-launch]')).toHaveText('Ouvrir la séance (2 joueurs)');
    // Salon : joueurs (👤) distincts des bots (🤖).
    await expect(host.locator('[data-testid=net-players] .net-pname').first()).toContainText('👤');
    await expect(host.locator('[data-testid=net-bots]')).toContainText('6 bots');
    // Émotes du salon : 2 répliques du pilote + « Bravo ! » + « Hein ?! ».
    await expect(guest.locator('[data-testid=net-emotes] button').nth(2)).toContainText('Bravo !');
    await host.screenshot({ path: 'test-results/online-lobby.png' });
    await host.locator('[data-testid=net-launch]').click();

    for (const p of [host, guest]) await p.waitForFunction(() => ((window.__game!.net as Net).race?.started ?? false) === true, null, { timeout: 15_000 });
    // Le salon (plein écran) s'efface des deux côtés : la course est visible.
    for (const p of [host, guest]) await expect(p.locator('[data-testid=net-lobby]')).toBeHidden();
    expect(await guest.evaluate(() => window.__game!.race.laps)).toBe(1);
    expect(await guest.evaluate(() => window.__game!.racers.length)).toBe(8);
    // Humains vs bots : étiquette pseudo 👤 pour l'autre humain, 🤖 discret pour les bots (chez les deux).
    for (const p of [host, guest]) {
      const tags = await p.evaluate(() => (window.__game!.game as unknown as { nameTags(): ({ kind: string; text: string } | null)[] }).nameTags());
      expect(tags[0]).toBeNull();
      expect(tags[1]!.kind).toBe('human');
      expect(tags[1]!.text).toContain('👤');
      for (const t of tags.slice(2)) expect(t!.kind).toBe('bot');
      await expect(p.locator('.hud-rank-row.bot')).toHaveCount(6);
      await expect(p.locator('.hud-ranking .ptag')).toHaveCount(2);
    }
    const hostSeen = await host.evaluate(() => window.__game!.racers[1].displayName);
    const guestName = (await net(host)).players![1].name;
    expect(hostSeen).toBe(guestName);
    await autopilot(host);
    await autopilot(guest);

    // Émotes : touche 3 chez l'invité → « Bravo ! » en bulle au-dessus de son kart et sous-titre chez l'hôte.
    await guest.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 15_000 });
    await guest.keyboard.press('Digit3');
    await expect(host.locator('[data-testid=net-emote-pop]').last()).toContainText('Bravo !', { timeout: 5000 });
    await host.waitForFunction(() => (window.__game!.game as unknown as { bubbleText(i: number): string }).bubbleText(1) === 'Bravo !', null, { timeout: 5000 });
    await guest.waitForFunction(() => (window.__game!.game as unknown as { bubbleText(i: number): string }).bubbleText(0) === 'Bravo !', null, { timeout: 5000 });
    // Anti-spam : une 2e émote dans la foulée est refusée (toast côté invité, rien chez l'hôte).
    await guest.keyboard.press('Digit4');
    await expect(guest.locator('[data-testid=net-top-toast]')).toContainText('Doucement');
    await host.waitForTimeout(800);
    await expect(host.locator('[data-testid=net-emote-pop]', { hasText: 'Hein' })).toHaveCount(0);
    // Roue tactile : bouton 💬 → 4 choix.
    await expect(guest.locator('[data-testid=net-emote-fab]')).toBeVisible();
    await guest.locator('[data-testid=net-emote-fab]').click();
    await expect(guest.locator('[data-testid=net-emote-wheel] button')).toHaveCount(4);
    await expect(guest.locator('[data-testid=net-emote-wheel]')).toBeVisible();
    await guest.locator('[data-testid=net-emote-fab]').click();
    await expect(guest.locator('[data-testid=net-emote-wheel]')).toBeHidden();

    // Les deux voient les deux karts humains bouger (id 1 = l'autre humain côté hôte ; côté client, l'hôte est l'id 1).
    const p0 = await Promise.all([host, guest].map((p) => p.evaluate(() => window.__game!.race.karts.map((k) => [k.position.x, k.position.z]))));
    await host.waitForTimeout(6000);
    const p1 = await Promise.all([host, guest].map((p) => p.evaluate(() => window.__game!.race.karts.map((k) => [k.position.x, k.position.z]))));
    for (let pg = 0; pg < 2; pg++)
      for (const i of [0, 1]) {
        const d = Math.hypot(p1[pg][i][0] - p0[pg][i][0], p1[pg][i][1] - p0[pg][i][1]);
        expect(d, `page ${pg} kart ${i} a bougé`).toBeGreaterThan(10);
      }
    // Cohérence : le kart du client vu par l'hôte ≈ le kart prédit par le client (≤ quelques mètres).
    const [hk, gk] = await Promise.all([
      host.evaluate(() => [window.__game!.race.karts[1].position.x, window.__game!.race.karts[1].position.z]),
      guest.evaluate(() => [window.__game!.race.karts[0].position.x, window.__game!.race.karts[0].position.z]),
    ]);
    expect(Math.hypot(hk[0] - gk[0], hk[1] - gk[1])).toBeLessThan(8);
    const gn = await net(guest);
    console.log('[online] client :', JSON.stringify({ ping: gn.ping, in: gn.bytesInPerSec, out: gn.bytesOutPerSec, race: gn.race }));
    console.log('[online] hôte :', JSON.stringify({ out: (await net(host)).bytesOutPerSec }));
    expect(gn.race!.snapshotsReceived).toBeGreaterThan(100);
    expect(gn.bytesInPerSec ?? 0).toBeLessThan(30_000);
    await guest.screenshot({ path: 'test-results/online-race-guest.png' });

    // Course 1 tour : les deux humains finissent (l'hôte calcule l'arrivée, le client la reçoit).
    for (const p of [host, guest]) await p.waitForFunction(() => window.__game!.racers[0].finished, null, { timeout: 150_000 });
    const [hr, gr] = await Promise.all([
      host.evaluate(() => window.__game!.racers.slice(0, 2).map((r) => ({ c: r.character.id, rank: r.rank, t: r.finishTime }))),
      guest.evaluate(() => window.__game!.racers.slice(0, 2).map((r) => ({ c: r.character.id, rank: r.rank, t: r.finishTime }))),
    ]);
    console.log('[online] arrivée hôte', JSON.stringify(hr), 'client', JSON.stringify(gr));
    // Le client (global 1) voit son temps d'arrivée = celui calculé par l'hôte.
    expect(Math.abs(gr[0].t - hr[1].t)).toBeLessThan(0.01);
    expect(gr[0].c).toBe(hr[1].c);
    await guest.screenshot({ path: 'test-results/online-finish-guest.png' });

    // Tableau final en ligne : « Revenir au salon » (invité), + « Relancer une course » (hôte), compte à rebours visible.
    await expect(guest.locator('[data-testid=results-lobby]')).toHaveText('Revenir au salon', { timeout: 15_000 });
    await expect(guest.locator('[data-testid=results-relaunch]')).toBeHidden();
    await expect(host.locator('[data-testid=results-relaunch]')).toHaveText('Relancer une course', { timeout: 15_000 });
    await expect(host.locator('[data-testid=results-note]')).toContainText('Retour au salon dans');
    await expect(guest.locator('[data-testid=results-note]')).toContainText('Retour au salon dans', { timeout: 5000 });
    // Retour automatique au salon pour tous, 12 s après l'arrivée du dernier humain.
    for (const p of [host, guest]) await expect(p.locator('[data-testid=net-lobby]')).toBeVisible({ timeout: 20_000 });
    expect((await net(host)).lobbyInRace).toBe(false);

    // L'hôte part : le client affiche « Dissolution ! » et revient à l'écran en ligne.
    await host.close();
    await guest.waitForFunction(() => (window.__game!.net as Net).role === 'off', null, { timeout: 8000 });
    await expect(guest.locator('[data-testid=net-status]')).toContainText('Dissolution');
    expect(await guest.evaluate(() => window.__game!.game.mode)).toBe('menu');
    expect(e1).toEqual([]);
    expect(e2).toEqual([]);
    await guest.close();
  });

  test('hôte seul → invité arrivé en course attend → retour au salon → 2e course à deux', async ({ browser }) => {
    const { page: host, errors: e1 } = await open(browser, '?net=loopback');
    await createRoom(host, 'Solitaire');
    const code = (await host.locator('[data-testid=net-room-code]').textContent())!.trim();
    await host.locator('[data-testid=net-track]').selectOption('test');
    await host.locator('[data-testid=net-laps]').selectOption('1');
    // Hôte seul : bouton principal inactif, solo via bouton secondaire + confirmation.
    const launch = host.locator('[data-testid=net-launch]');
    await expect(launch).toHaveText('Attendre des joueurs…');
    await expect(launch).toBeDisabled();
    const solo = host.locator('[data-testid=net-launch-solo]');
    await expect(solo).toBeVisible();
    await solo.click();
    await expect(solo).toContainText('Confirmer');
    expect(await host.evaluate(() => window.__game!.game.mode)).not.toBe('race');
    await solo.click();
    await host.waitForFunction(() => ((window.__game!.net as Net).race?.started ?? false) === true, null, { timeout: 15_000 });
    await expect(host.locator('[data-testid=net-lobby]')).toBeHidden();
    await autopilot(host);

    // Un invité rejoint pendant la course : message clair côté invité, toast en haut côté hôte.
    const { page: guest, errors: e2 } = await open(browser, `?net=loopback&room=${code}`);
    await host.waitForFunction(() => ((window.__game!.net as Net).players?.length ?? 0) === 2, null, { timeout: 15_000 });
    await expect(guest.locator('[data-testid=net-race-wait]')).toContainText('déjà commencé', { timeout: 10_000 });
    await expect(host.locator('[data-testid=net-top-toast]')).toContainText('attend dans le salon');
    const box = await host.locator('[data-testid=net-top-toast]').boundingBox();
    const vh = host.viewportSize()!.height;
    expect(box!.y + box!.height).toBeLessThan(vh * 0.15); // en haut, hors zone centrale

    // Fin de course de l'hôte → tableau final → retour au salon (l'invité y est inclus).
    await host.waitForFunction(() => window.__game!.racers[0].finished, null, { timeout: 150_000 });
    await host.evaluate(() => clearInterval((window as unknown as { __ap?: number }).__ap));
    const back = host.locator('.results .menu-btn').last();
    await expect(back).toBeVisible({ timeout: 15_000 });
    await back.click({ timeout: 10_000 });
    await expect(host.locator('[data-testid=net-lobby]')).toBeVisible();
    await expect(guest.locator('[data-testid=net-race-wait]')).toBeHidden({ timeout: 5000 });
    await expect(launch).toHaveText('Ouvrir la séance (2 joueurs)');
    await expect(launch).toBeEnabled({ timeout: 5000 });

    // 2e course : les deux y prennent part.
    await launch.click({ timeout: 10_000 });
    for (const p of [host, guest]) await p.waitForFunction(() => ((window.__game!.net as Net).race?.started ?? false) === true, null, { timeout: 15_000 });
    await guest.waitForFunction(() => ((window.__game!.net as Net).race?.snapshotsReceived ?? 0) > 60, null, { timeout: 20_000 });
    expect(await guest.evaluate(() => window.__game!.game.mode)).toBe('race');
    for (const p of [host, guest]) await expect(p.locator('[data-testid=net-lobby]')).toBeHidden();
    expect(e1).toEqual([]);
    expect(e2).toEqual([]);
    await host.close();
    await guest.close();
  });

  test('tableau final : l’hôte relance directement une course avec les mêmes joueurs', async ({ browser }) => {
    const { page: host, errors: e1 } = await open(browser, '?net=loopback');
    const code = await createRoom(host, 'Relance');
    const { page: guest, errors: e2 } = await open(browser, `?net=loopback&room=${code}`);
    await host.waitForFunction(() => ((window.__game!.net as Net).players?.length ?? 0) === 2, null, { timeout: 15_000 });
    await host.locator('[data-testid=net-track]').selectOption('test');
    await host.locator('[data-testid=net-laps]').selectOption('1');
    await host.locator('[data-testid=net-launch]').click({ timeout: 10_000 });
    for (const p of [host, guest]) await p.waitForFunction(() => ((window.__game!.net as Net).race?.started ?? false) === true, null, { timeout: 15_000 });
    await autopilot(host);
    await autopilot(guest);
    for (const p of [host, guest]) await p.waitForFunction(() => window.__game!.racers[0].finished, null, { timeout: 150_000 });
    const relaunch = host.locator('[data-testid=results-relaunch]');
    await expect(relaunch).toBeVisible({ timeout: 15_000 });
    await relaunch.click();
    // Nouvelle course chez les deux (sans repasser par le salon), mêmes joueurs.
    for (const p of [host, guest]) {
      await p.waitForFunction(() => !window.__game!.racers[0].finished && window.__game!.race.raceTime < 5, null, { timeout: 15_000 });
      await expect(p.locator('[data-testid=net-lobby]')).toBeHidden();
      await expect(p.locator('.results')).toBeHidden();
    }
    await guest.waitForFunction(() => ((window.__game!.net as Net).race?.snapshotsReceived ?? 0) > 60, null, { timeout: 20_000 });
    expect((await net(host)).players!.length).toBe(2);
    expect(await guest.evaluate(() => window.__game!.game.mode)).toBe('race');
    expect(e1).toEqual([]);
    expect(e2).toEqual([]);
    await host.close();
    await guest.close();
  });

  test('WebRTC réel (loopback-rtc) : canal « fast » pré-négocié ouvert, snapshots reçus', async ({ browser }) => {
    const { page: host, errors: e1 } = await open(browser, '?net=loopback-rtc');
    const code = await createRoom(host, 'Hôte RTC');
    const { page: guest, errors: e2 } = await open(browser, `?net=loopback-rtc&room=${code}`);
    await host.waitForFunction(() => ((window.__game!.net as Net).players?.length ?? 0) === 2, null, { timeout: 20_000 });
    const fast = await Promise.all([host, guest].map((p) => p.evaluate(() => ((window.__game!.net as Net).peers ?? []).map((x) => x.fast))));
    console.log('[online-rtc] fast ouverts :', JSON.stringify(fast));
    expect(fast[0]).toContain(true);
    expect(fast[1]).toContain(true);
    await expect(host.locator('[data-testid=net-launch]')).toBeEnabled({ timeout: 5000 });
    await host.locator('[data-testid=net-launch]').click();
    await guest.waitForFunction(() => ((window.__game!.net as Net).race?.snapshotsReceived ?? 0) > 60, null, { timeout: 20_000 });
    expect(e1).toEqual([]);
    expect(e2).toEqual([]);
    await host.close();
    await guest.close();
  });
});
