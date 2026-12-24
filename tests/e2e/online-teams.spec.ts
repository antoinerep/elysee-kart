/**
 * E2E « Coalitions en ligne » (DESIGN §17.8, §17.11 tests 16 à 18), SANS Internet (`?net=loopback`) :
 * hôte + invité, puis poste à 2 joueurs + invité. Salon, camps, course, même score final partout, retour au salon.
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { driverCard, openFeature } from './helpers/menu';

test.setTimeout(300_000);
test.use({ actionTimeout: 15_000 });

type Player = { name: string; char: string; team: string; duo: { char: string; team: string } | null };
type Net = { role: string; mode?: string; seats?: number; players?: Player[]; myGlobals?: number[]; lobbyInRace?: boolean; log?: string[]; race?: { started: boolean } | null };
const net = (p: Page): Promise<Net> => p.evaluate(() => window.__game!.net as unknown as Net);
const SIZES = [
  [1280, 720],
  [844, 390],
  [667, 375],
  [568, 320],
] as const;

async function open(browser: Browser, query: string): Promise<{ page: Page; errors: string[] }> {
  const ctx = browser.contexts()[0] ?? (await browser.newContext());
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/${query}`);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  return { page, errors };
}

async function createRoom(host: Page, two = false): Promise<string> {
  await openFeature(host, 'online');
  await host.getByTestId('net-name').fill('Hôtesse');
  await host.getByTestId('net-public').uncheck();
  if (two) await host.getByTestId('net-duo').click();
  await host.getByTestId('net-create').click();
  await expect(host.getByTestId('net-room-code')).toHaveText(/^[A-HJ-NP-Z]{5}$/);
  await host.getByTestId('net-track').selectOption('test');
  await host.getByTestId('net-laps').selectOption('1');
  return (await host.getByTestId('net-room-code').textContent())!.trim();
}

/** Les pages partagent le même stockage, donc le même pseudo : l'invité prend le sien. */
async function rename(p: Page, name: string): Promise<void> {
  await p.getByTestId('net-rename').click();
  await p.getByTestId('net-rename-input').fill(name);
  await p.getByTestId('net-rename-input').press('Enter');
  await expect(p.getByTestId('net-players')).toContainText(name);
}

const seats = (p: Page, n: number): Promise<unknown> => p.waitForFunction((k) => (window.__game!.net as unknown as Net).seats === k, n, { timeout: 20_000 });
const pick = async (p: Page, id: string, local = 0): Promise<void> => (await driverCard(p, id, 'click', `[data-testid=net-chars${local ? 2 : ''}]`)).click();
const team = (p: Page, t: string, local = 0): Promise<void> => p.getByTestId(local ? 'net-team-row2' : 'net-team-row').locator(`[data-team=${t}]`).click();

/** Rien de coupé ni de plus large que l'écran dans le salon ; chaque bouton de camp est atteignable. */
async function lobbyProblems(p: Page): Promise<string[]> {
  return p.evaluate(() => {
    const out: string[] = [];
    const box = document.querySelector<HTMLElement>('.net-room')!;
    if (box.scrollWidth > box.clientWidth + 1) out.push(`salon plus large que son cadre : ${box.scrollWidth} > ${box.clientWidth}`);
    if (document.documentElement.scrollWidth > innerWidth) out.push('page plus large que l’écran');
    const b = box.getBoundingClientRect();
    if (b.left < 0 || b.right > innerWidth + 1 || b.top < 0 || b.bottom > innerHeight + 1) out.push('cadre hors écran');
    const seen = [...box.querySelectorAll<HTMLElement>('.net-camp, .net-player, .net-team-row, .net-team-row .team-btn, .net-settings select, .net-actions .net-btn, .net-notice, .team-badge')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().width > 0);
    for (const e of seen) {
      const r = e.getBoundingClientRect();
      const what = `${e.className} « ${(e.textContent ?? '').trim().slice(0, 30)} »`;
      if (r.left < b.left - 1 || r.right > b.right + 1) out.push(`dépasse : ${what}`);
      if (e.scrollWidth > e.clientWidth + 1 && e.tagName !== 'SELECT') out.push(`coupé : ${what} ${e.scrollWidth} > ${e.clientWidth}`);
    }
    const rows = seen.filter((e) => e.matches('.net-camp, .net-player'));
    rows.forEach((x, i) =>
      rows.slice(i + 1).forEach((y) => {
        const [s, t] = [x.getBoundingClientRect(), y.getBoundingClientRect()];
        if (Math.min(s.right, t.right) - Math.max(s.left, t.left) > 1 && Math.min(s.bottom, t.bottom) - Math.max(s.top, t.top) > 1) out.push(`se recouvrent : ${x.textContent} / ${y.textContent}`);
      }),
    );
    return out;
  });
}

async function shots(p: Page, name: string): Promise<void> {
  const problems: string[] = [];
  for (const [width, height] of SIZES) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(300);
    problems.push(...(await lobbyProblems(p)).map((x) => `${name} ${width}×${height} ${x}`));
    await p.locator('.net-room').evaluate((e) => (e.scrollTop = 0));
    await p.screenshot({ path: `test-results/coalitions-ligne-${name}-${width}.png` });
    if (name === 'salon-course') continue;
    await p.getByTestId('net-team-row').evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await p.screenshot({ path: `test-results/coalitions-ligne-${name}-${width}-camp.png` });
  }
  await p.setViewportSize({ width: 1280, height: 720 });
  await p.locator('.net-room').evaluate((e) => (e.scrollTop = 0));
  expect(problems).toEqual([]);
}

/** Camps, pilotes et rangs, relus dans l'ordre des ids de l'hôte. */
async function lineup(p: Page): Promise<{ char: string; team?: string }[]> {
  const mine = (await net(p)).role === 'client' ? (await net(p)).myGlobals! : [];
  return p.evaluate((ids) => {
    const r = window.__game!.racers.map((x) => ({ char: x.character.id, team: x.team }));
    ids.forEach((g, l) => ([r[l], r[g]] = [r[g], r[l]]));
    return r;
  }, mine.slice().reverse());
}

/** Mène les joueurs de l'hôte à l'arrivée ; les karts des invités sont posés eux aussi (l'hôte simule tout). */
async function finishAll(host: Page): Promise<void> {
  await host.waitForFunction(() => window.__game!.race.phase === 'racing' && window.__game!.race.raceTime > 3, null, { timeout: 40_000 });
  await host.evaluate(() => {
    const g = window.__game!;
    const race = g.race;
    const tr = g.track;
    race.humanIds.forEach((id) => {
      const k = race.karts[id];
      let t = tr.project(k.position).t;
      const tick = (): void => {
        if (g.race !== race || race.racers[id].finished) return;
        t = (t + 0.01) % 1;
        const p = tr.centerline.getPointAt(t);
        const tan = tr.centerline.getTangentAt(t);
        k.position.set(p.x, (tr.sampleGround(p.x, p.z)?.height ?? p.y) + 0.05, p.z);
        k.prevPosition.copy(k.position);
        k.velocity.set(tan.x * 20, 0, tan.z * 20);
        requestAnimationFrame(tick);
      };
      setTimeout(tick, id * 400);
    });
  });
}

const board = (p: Page): Promise<{ title: string; totals: number[]; me: string[]; cut: string[]; others: string[]; rows: number; order: string[] }> =>
  p.evaluate(() => {
    const q = (s: string): string[] => [...document.querySelectorAll(s)].map((e) => e.textContent ?? '');
    return {
      title: q('.results-box h1')[0],
      totals: q('[data-testid^=team-total-]').map(Number),
      me: q('.tm-col tr.me .tm-full'),
      cut: [...document.querySelectorAll('.tm-col .tm-driver')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent ?? ''),
      others: q('.tm-col .tm-who'),
      rows: q('.tm-col tbody tr').length,
      order: q('.tm-col tbody tr td:first-child'),
    };
  });

/** Course terminée partout : même titre et mêmes totaux, seuls les joueurs du poste sont surlignés. */
async function sameResult(host: Page, guest: Page, locals: [number, number]): Promise<void> {
  await host.waitForFunction(() => window.__game!.race.playerFinishTime >= 0, null, { timeout: 60_000 });
  await host.evaluate(() => window.__game!.race.finalize());
  for (const p of [host, guest]) await expect(p.locator('.results-box h1')).toHaveText(/^Majorité pour Rive (gauche|droite) !$/, { timeout: 15_000 });
  for (const p of [host, guest]) await expect(p.locator('.results')).toContainText(/Retour au salon dans \d+ s/); // plus rien de provisoire
  const [a, b] = [await board(host), await board(guest)];
  expect(a.totals[0] + a.totals[1]).toBe(39);
  expect(a.title).toBe(`Majorité pour Rive ${a.totals[0] > a.totals[1] ? 'gauche' : 'droite'} !`);
  expect({ ...b, me: [], others: [] }).toEqual({ ...a, me: [], others: [] });
  expect([a.others.length, b.others.length]).toEqual([locals[1], locals[0]]); // pseudos des joueurs des autres postes
  expect([a.rows, a.me.length, b.me.length]).toEqual([8, ...locals]);
  for (const p of [host, guest]) await expect(p.locator('.results .menu-btn', { hasText: 'Changer de pilote' })).toBeHidden();
}

test('hôte + invité : camps, course à 4 contre 4, même score, retour au salon, départ de l’hôte', async ({ browser }) => {
  const { page: host, errors: e1 } = await open(browser, '?net=loopback');
  const code = await createRoom(host);
  const { page: guest, errors: e2 } = await open(browser, `?net=loopback&room=${code}`);
  for (const p of [host, guest]) await seats(p, 2);
  await rename(guest, 'Invité');
  // Course normale par défaut : aucune trace des camps.
  await expect(host.getByTestId('net-mode')).toHaveValue('race');
  await expect(host.locator('.net-lobby .team-badge')).toHaveCount(0);
  await expect(host.getByTestId('net-team-row')).toBeHidden();
  await shots(host, 'salon-course');
  await host.getByTestId('net-bots-chk').uncheck();

  await host.getByTestId('net-mode').selectOption('teams');
  await expect(guest.getByTestId('net-mode')).toHaveValue('teams');
  await expect(guest.getByTestId('net-mode')).toBeDisabled();
  await expect(host.getByTestId('net-bots-chk')).toBeChecked();
  await expect(host.getByTestId('net-bots-chk')).toBeDisabled();
  await pick(host, 'melenchon');
  await pick(guest, 'merkel');
  await expect(host.getByTestId('net-team-row')).toHaveText(/Son camp : ‹ Rive gauche/);
  await expect(guest.getByTestId('net-team-row').locator('.selected')).toHaveText('Peu importe');
  await expect(host.getByTestId('net-camp-auto')).toBeVisible();
  // Un pilote libre change de camp autant qu'il veut ; tout le monde le voit.
  for (const [t, i] of [['gauche', 2], ['droite', 1]] as const) {
    await team(guest, t);
    await expect(host.getByTestId(`net-camp-${t}`)).toContainText(`${i} / 4`);
  }
  await expect(host.getByTestId('net-bots')).toContainText('6 bots');
  await expect(host.getByTestId('net-camp-auto')).toHaveCount(0);
  await shots(host, 'salon-hote');
  await shots(guest, 'salon-invite');

  await host.getByTestId('net-launch').click();
  for (const p of [host, guest]) await p.waitForFunction(() => (window.__game!.net as unknown as Net).race?.started === true, null, { timeout: 20_000 });
  const [la, lb] = [await lineup(host), await lineup(guest)];
  expect(lb).toEqual(la);
  expect(la.slice(0, 2)).toEqual([{ char: 'melenchon', team: 'gauche' }, { char: 'merkel', team: 'droite' }]);
  expect(la.filter((x) => x.team === 'gauche')).toHaveLength(4);
  await expect(host.getByTestId('team-band').locator('.mine')).toContainText('GAUCHE');
  await expect(guest.getByTestId('team-band').locator('.mine')).toContainText('DROITE');
  await finishAll(host);
  await guest.waitForTimeout(1500);
  await guest.screenshot({ path: 'test-results/coalitions-ligne-course-invite.png' });
  await sameResult(host, guest, [1, 1]);
  await host.screenshot({ path: 'test-results/coalitions-ligne-final-hote.png' });
  for (const [width, height] of SIZES) {
    await guest.setViewportSize({ width, height });
    await guest.waitForTimeout(250);
    await guest.screenshot({ path: `test-results/coalitions-ligne-final-invite-${width}.png` });
  }
  await guest.setViewportSize({ width: 1280, height: 720 });
  expect(await guest.evaluate(() => localStorage.getItem('elysee-kart.records.v1'))).toBeNull();

  // Retour au salon : mode et camps gardés ; la case des bots de l'hôte retrouve son choix en course normale.
  for (const p of [host, guest]) await expect(p.getByTestId('net-lobby')).toBeVisible({ timeout: 30_000 });
  const st = await net(host);
  expect([st.mode, st.players!.map((x) => x.team)]).toEqual(['teams', ['auto', 'droite']]);
  await expect(guest.getByTestId('net-team-row').locator('.selected')).toHaveText('Droite ›');
  await host.getByTestId('net-mode').selectOption('race');
  await expect(host.getByTestId('net-bots-chk')).not.toBeChecked();
  await expect(guest.locator('.net-lobby .team-badge')).toHaveCount(0);

  // Deuxième course par équipes, coupée par le départ de l'hôte : aucun vainqueur.
  await host.getByTestId('net-mode').selectOption('teams');
  await expect(guest.getByTestId('net-camp-droite')).toBeVisible();
  await host.getByTestId('net-launch').click();
  await guest.waitForFunction(() => window.__game!.race.phase === 'racing' && window.__game!.race.teams, null, { timeout: 30_000 });
  await guest.waitForTimeout(1000);
  await host.close();
  await expect(guest.getByTestId('net-status')).toHaveText(/^Dissolution ! .*Score provisoire : ‹ Gauche \d+ – \d+ Droite ›, aucun camp n’est déclaré vainqueur\.$/, { timeout: 40_000 });
  await guest.screenshot({ path: 'test-results/coalitions-ligne-dissolution.png' });
  expect([e1, e2]).toEqual([[], []]);
  await guest.close();
});

test('poste à 2 joueurs + invité : deux choix de camp, bandeau J1 et J2, même score, relance', async ({ browser }) => {
  const { page: host, errors: e1 } = await open(browser, '?net=loopback');
  const code = await createRoom(host, true);
  const { page: guest, errors: e2 } = await open(browser, `?net=loopback&room=${code}`);
  for (const p of [host, guest]) await seats(p, 3);
  await rename(guest, 'Invité');
  await host.getByTestId('net-mode').selectOption('teams');
  await expect(guest.getByTestId('net-mode')).toHaveValue('teams');
  await pick(host, 'philippe');
  await pick(host, 'macron', 1);
  await pick(guest, 'retailleau');
  await team(host, 'gauche');
  await team(host, 'droite', 1);
  await expect(guest.getByTestId('net-camp-droite')).toContainText('2 / 4');
  await expect(guest.getByTestId('net-camp-gauche')).toContainText('1 / 4');
  await shots(host, 'salon-duo');
  await host.getByTestId('net-launch').click();
  for (const p of [host, guest]) await p.waitForFunction(() => (window.__game!.net as unknown as Net).race?.started === true, null, { timeout: 20_000 });
  const la = await lineup(host);
  expect(await lineup(guest)).toEqual(la);
  expect(la.slice(0, 3).map((x) => x.team)).toEqual(['gauche', 'droite', 'droite']);
  await expect(host.locator('.tm-players .p1')).toHaveText('J1');
  await expect(host.locator('.tm-players .p2')).toHaveText('J2');
  // L'invité, seul sur son poste, n'a pas de pastille : son camp est souligné.
  await expect(guest.locator('.tm-players i')).toHaveCount(0);
  await expect(guest.getByTestId('team-band').locator('.mine')).toContainText('DROITE');
  await finishAll(host);
  await host.waitForTimeout(1200);
  await host.screenshot({ path: 'test-results/coalitions-ligne-duo-course.png' });
  await sameResult(host, guest, [2, 1]);
  await host.screenshot({ path: 'test-results/coalitions-ligne-duo-final.png' });

  // « Relancer une course » : mêmes choix, sans repasser par le salon.
  await host.getByTestId('results-relaunch').click();
  await guest.waitForFunction(() => window.__game!.race.teams && window.__game!.race.phase === 'countdown', null, { timeout: 20_000 });
  expect((await lineup(guest)).slice(0, 3)).toEqual(la.slice(0, 3));
  expect(await lineup(guest)).toEqual(await lineup(host));
  expect([e1, e2]).toEqual([[], []]);
  await host.close();
  await guest.close();
});

test('camp complet : pilotes et bouton grisés ; passage en Coalitions avec un cinquième pilote de gauche, joueur prévenu', async ({ browser }) => {
  const { page: host, errors } = await open(browser, '?net=loopback');
  const code = await createRoom(host, true);
  await host.getByTestId('net-mode').selectOption('teams');
  await pick(host, 'melenchon');
  await pick(host, 'roussel', 1);
  const { page: g } = await open(browser, `?net=loopback&room=${code}`);
  await seats(g, 3);
  await g.getByTestId('net-duo').click();
  await seats(g, 4);
  await pick(g, 'poutou');
  await pick(g, 'royal', 1);
  const { page: c } = await open(browser, `?net=loopback&room=${code}`);
  await seats(c, 5);
  await pick(c, 'attal');
  await expect(c.getByTestId('net-camp-gauche')).toContainText('Rive complète');
  await expect(c.getByTestId('net-team-row').locator('[data-team=gauche]')).toBeDisabled();
  await expect(c.locator('.net-char[data-char=hollande]')).toContainText('Rive complète');
  await shots(c, 'complet');
  // Le même salon sur un téléphone : colonnes et choix du pilote propres au tactile.
  const { page: m } = await open(browser, `?mobile=1&nosw=1&net=loopback&room=${code}`);
  await seats(m, 6);
  await shots(m, 'telephone');
  await m.close();
  await seats(host, 5);
  await host.getByTestId('net-mode').selectOption('race');
  await expect(c.getByTestId('net-mode')).toHaveValue('race');
  await pick(c, 'hollande');
  await expect.poll(async () => (await net(host)).players![2].char).toBe('hollande');
  await host.getByTestId('net-mode').selectOption('teams');
  await expect(c.getByTestId('net-notice')).toHaveText('Rive complète : on vous a trouvé un pilote sans boussole.');
  await c.screenshot({ path: 'test-results/coalitions-ligne-complet-message.png' });
  expect((await net(host)).players![2].team).toBe('auto');
  expect(errors).toEqual([]);
  for (const p of [c, g, host]) await p.close();
});

/** Téléphone : une ligne par pseudo et par pilote, rien qui se chevauche, cibles de 44 px, code et lancement toujours en vue. */
async function phoneProblems(p: Page): Promise<string[]> {
  return p.evaluate(() => {
    const out: string[] = [];
    const room = document.querySelector<HTMLElement>('.net-room')!;
    const shown = (e: Element): boolean => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 0;
    for (const top of [0, room.scrollHeight]) {
      room.scrollTop = top;
      for (const s of ['.net-code', '[data-testid=net-launch]']) {
        const r = document.querySelector(s)!.getBoundingClientRect();
        if (!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.matches(s)) out.push(`${s} masqué (défilement ${room.scrollTop})`);
      }
    }
    room.scrollTop = 0;
    for (const li of room.querySelectorAll('.net-player:not(.net-bots)')) {
      const box = li.getBoundingClientRect();
      const who = (li.textContent ?? '').trim();
      if (box.height > 50) out.push(`ligne trop haute (${box.height}) : ${who}`);
      const parts = [...li.children].filter(shown).map((e) => ({ e, r: e.getBoundingClientRect() }));
      parts.forEach(({ e, r }, i) => {
        if (r.left < box.left || r.right > box.right + 1) out.push(`${e.className} sort de la ligne : ${who}`);
        if (!e.matches('.net-pname') && e.scrollWidth > e.clientWidth + 1) out.push(`${e.className} coupé : ${who}`);
        if (e.matches('.net-pname') && r.width < 100) out.push(`pseudo trop étroit (${r.width}) : ${who}`);
        if (parts.slice(i + 1).some((o) => Math.min(r.right, o.r.right) - Math.max(r.left, o.r.left) > 1)) out.push(`chevauchement : ${who}`);
      });
    }
    for (const e of room.querySelectorAll('button, select, summary')) {
      const r = e.getBoundingClientRect();
      if (shown(e) && !e.matches('.dp-grid *') && Math.min(r.width, r.height) < 43.9) out.push(`cible ${Math.round(r.width)}×${Math.round(r.height)} : ${e.className || e.tagName} ${e.textContent}`);
    }
    return out;
  });
}

for (const lang of ['fr', 'en', 'de']) {
  test(`salon sur téléphone (${lang}) : liste lisible avec un poste à 2 joueurs, course et Coalitions`, async ({ browser }) => {
    const ctx = await browser.newContext({ locale: lang });
    const load = async (query: string): Promise<Page> => {
      const p = await ctx.newPage();
      await p.goto(`/?nosw=1&net=loopback&lang=${lang}&${query}`);
      await p.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
      return p;
    };
    const host = await load('mobile=1');
    await host.setViewportSize({ width: 844, height: 390 });
    const code = await createRoom(host);
    await rename(host, 'Maximilienne');
    const guest = await load(`mobile=0&room=${code}`);
    await seats(host, 2);
    await rename(guest, 'MMMMWWWWMMMM');
    await guest.getByTestId('net-duo').click();
    await seats(host, 3);
    const problems: string[] = [];
    for (const mode of ['race', 'teams']) {
      await host.getByTestId('net-mode').selectOption(mode);
      await expect(guest.getByTestId('net-mode')).toHaveValue(mode);
      for (const [width, height] of SIZES.slice(1)) {
        for (const p of [host, guest]) await p.setViewportSize({ width, height });
        await host.waitForTimeout(300);
        const found = [...(await lobbyProblems(host)), ...(await phoneProblems(host)), ...(await lobbyProblems(guest)).map((x) => `poste à 2 : ${x}`)];
        problems.push(...found.map((x) => `${mode} ${width}×${height} ${x}`));
      }
    }
    expect(problems).toEqual([]);
    await ctx.close();
  });
}
