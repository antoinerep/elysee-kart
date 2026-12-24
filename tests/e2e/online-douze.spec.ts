/**
 * E2E « Salon à 12 joueurs », SANS Internet (`?net=loopback`) : 7 postes, dont 5 à deux joueurs et un téléphone. Salon plein et
 * lisible, 13e refusé, Coalitions refusées, course à 12 karts chez les invités, départ d'un poste, pause commune.
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

test.setTimeout(240_000);
test.use({ actionTimeout: 20_000 });

type Net = { seats?: number; maxSeats?: number; myGlobals?: number[]; frozen?: boolean; race?: { started: boolean; snapshotsReceived: number } | null };
const net = (p: Page): Promise<Net> => p.evaluate(() => window.__game!.net as unknown as Net);
const seats = (p: Page, n: number): Promise<unknown> => p.waitForFunction((k) => (window.__game!.net as unknown as Net).seats === k, n, { timeout: 30_000 });
const errors: string[] = [];

/** Contexte partagé entre les tests d'un même worker : une page laissée ouverte finirait sa course et y noterait un record. */
test.afterEach(async ({ browser }) => {
  for (const c of browser.contexts()) for (const p of c.pages()) await p.close();
});

async function open(browser: Browser, query: string, size = { width: 480, height: 320 }): Promise<Page> {
  const ctx = browser.contexts()[0] ?? (await browser.newContext());
  const page = await ctx.newPage();
  await page.setViewportSize(size);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/${query}`);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 40_000 });
  return page;
}

async function createRoom(host: Page, two: boolean): Promise<string> {
  await openFeature(host, 'online');
  await host.getByTestId('net-name').fill('Maximilienne-Ann');
  await host.getByTestId('net-public').uncheck();
  if (two) await host.getByTestId('net-duo').click();
  await host.getByTestId('net-create').click();
  await expect(host.getByTestId('net-room-code')).toHaveText(/^[A-HJ-NP-Z]{5}$/);
  return (await host.getByTestId('net-room-code').textContent())!.trim();
}

/** Lignes des joueurs : toutes dans le salon, ni coupées ni superposées, atteignables ; pseudo et pilote lisibles. */
const listProblems = (p: Page): Promise<string[]> =>
  p.evaluate(() => {
    const out: string[] = [];
    const box = document.querySelector<HTMLElement>('.net-room')!;
    if (box.scrollWidth > box.clientWidth + 1) out.push(`salon trop large : ${box.scrollWidth} > ${box.clientWidth}`);
    if (document.documentElement.scrollWidth > innerWidth) out.push('page plus large que l’écran');
    const rows = [...document.querySelectorAll<HTMLElement>('.net-players .net-player')];
    if (rows.length !== 12) out.push(`${rows.length} lignes`);
    const list = document.querySelector<HTMLElement>('.net-players')!.getBoundingClientRect();
    rows.forEach((e, i) => {
      const r = e.getBoundingClientRect();
      const name = e.querySelector<HTMLElement>('.net-pname')!;
      const what = (e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
      if (r.left < list.left - 1 || r.right > list.right + 1) out.push(`dépasse : ${what}`);
      if (e.scrollWidth > e.clientWidth + 1) out.push(`coupé : ${what}`);
      if (name.scrollHeight > name.clientHeight + 1) out.push(`texte rogné (${name.scrollHeight} > ${name.clientHeight}, ligne ${Math.round(r.height)}) : ${what}`);
      const n = name.getBoundingClientRect();
      if (n.top < r.top || n.bottom > r.bottom) out.push(`texte plus haut que sa ligne : ${what}`);
      if (name.clientWidth < 90) out.push(`pseudo trop étroit (${name.clientWidth}) : ${what}`);
      // Le pseudo lui-même (hors nom du pilote, qui peut finir par « … »).
      const range = document.createRange();
      range.setStart(name, 0);
      range.setEndBefore(name.querySelector('small')!);
      if (range.getBoundingClientRect().right > name.getBoundingClientRect().right + 1) out.push(`pseudo coupé : ${what}`);
      for (const f of rows.slice(i + 1)) {
        const s = f.getBoundingClientRect();
        if (Math.min(r.right, s.right) - Math.max(r.left, s.left) > 1 && Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 1) out.push(`se recouvrent : ${what}`);
      }
    });
    return out;
  });

test('12 joueurs sur 7 postes : salon plein, course chez les invités, départ et pause', async ({ browser }) => {
  errors.length = 0;
  const host = await open(browser, '?net=loopback', { width: 1280, height: 720 });
  const code = await createRoom(host, true);
  await host.getByTestId('net-track').selectOption('test');
  await host.getByTestId('net-laps').selectOption('1');
  await expect(host.getByTestId('net-seats')).toHaveText('2/12');
  const guests: Page[] = [];
  for (let i = 0; i < 6; i++) {
    const phone = i === 5;
    const g = await open(browser, `?net=loopback&room=${code}${phone ? '&mobile=1' : ''}`, phone ? { width: 667, height: 375 } : undefined);
    await g.waitForFunction(() => ((window.__game!.net as unknown as Net).seats ?? 0) > 1, null, { timeout: 30_000 });
    await g.getByTestId('net-rename').click();
    await g.getByTestId('net-rename-input').fill(`Wilhelmina-Mag-${i}`);
    await g.getByTestId('net-rename-input').press('Enter');
    if (i < 4) await g.getByTestId('net-duo').check();
    guests.push(g);
  }
  const phone = guests[5];
  const all = [host, ...guests];
  for (const p of all) await seats(p, 12);
  await expect(host.getByTestId('net-seats')).toHaveText('12/12');
  await expect(phone.getByTestId('net-seats')).toHaveText('12/12');
  await expect(host.getByTestId('net-bots')).toHaveCount(0);

  // Treizième : refusé avec la raison.
  const late = await open(browser, `?net=loopback&room=${code}`);
  await expect(late.getByTestId('net-status')).toContainText('Salon complet (12 députés maximum)', { timeout: 20_000 });
  await late.close();
  await host.getByTestId('net-mode').selectOption('teams');
  await expect(host.getByTestId('net-notice')).toHaveText('Mode Coalitions impossible : 8 joueurs maximum, vous êtes 12.');
  await expect(host.getByTestId('net-mode')).toHaveValue('race');

  const problems: string[] = [];
  for (const [p, name, sizes] of [[host, 'ordi', [[1280, 720]]], [phone, 'tel', [[667, 375], [568, 320]]]] as const)
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(300);
      problems.push(...(await listProblems(p)).map((x) => `${name} ${width} ${x}`));
      await p.locator('.net-players').evaluate((e) => e.scrollIntoView({ block: innerHeight > 500 ? 'center' : 'start' }));
      await p.screenshot({ path: `test-results/douze-${name}-${width}.png` });
      // Chaque ligne se découvre en faisant défiler, sans rien par-dessus.
      const hidden = await p.locator('.net-players .net-player').evaluateAll((rows) =>
        rows.filter((e) => {
          e.scrollIntoView({ block: 'center' });
          const r = e.getBoundingClientRect();
          return [r.top + 3, r.bottom - 3].some((y) => !e.contains(document.elementFromPoint(r.left + 40, y)));
        }).map((e) => e.textContent),
      );
      problems.push(...hidden.map((x) => `${name} ${width} masquée : ${x}`));
      await p.screenshot({ path: `test-results/douze-${name}-${width}-bas.png` });
    }
  expect(problems).toEqual([]);
  await phone.setViewportSize({ width: 667, height: 375 });

  await expect(host.getByTestId('net-launch')).toHaveText('Ouvrir la séance (12 joueurs)');
  await host.getByTestId('net-launch').click();
  for (const p of all) await p.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 40_000 });
  for (const p of all) expect(await p.evaluate(() => [window.__game!.race.humanIds.length, window.__game!.racers.length])).toEqual([12, 12]);
  expect((await net(phone)).myGlobals).toEqual([11]);
  // Le téléphone roule, et l'hôte voit avancer ce 12e kart.
  await phone.evaluate(() => {
    const g = window.__game!;
    setInterval(() => {
      const k = g.race.karts[0];
      const at = g.track.centerline.getPointAt((g.track.project(k.position).t + 12 / g.track.length) % 1);
      const d = Math.atan2(at.x - k.position.x, at.z - k.position.z) - k.yaw;
      g.setVirtualInput({ throttle: 1, steer: Math.max(-1, Math.min(1, -Math.atan2(Math.sin(d), Math.cos(d)) * 2.5)) }, 0);
    }, 16);
  });
  const progress = (p: Page, i: number): Promise<number> => p.evaluate((k) => window.__game!.racers[k].progress, i);
  const from = await progress(host, 11);
  await expect.poll(() => progress(host, 11), { timeout: 30_000 }).toBeGreaterThan(from + 30);
  expect((await net(phone)).race!.snapshotsReceived).toBeGreaterThan(30);
  await host.screenshot({ path: 'test-results/douze-course-ordi.png' });
  await phone.screenshot({ path: 'test-results/douze-course-tel.png' });

  // Un poste à deux s'en va : deux stagiaires, la course continue à 12 karts chez les autres.
  await guests[3].close();
  await seats(host, 10);
  await seats(phone, 10);
  expect(await phone.evaluate(() => window.__game!.racers.length)).toBe(12);
  // Pause demandée par le téléphone : figée partout, puis reprise.
  const rest = all.filter((p) => p !== guests[3]);
  const frozen = (p: Page, on: boolean): Promise<unknown> => p.waitForFunction((v) => (window.__game!.net as unknown as Net).frozen === v, on, { timeout: 20_000 });
  await phone.keyboard.press('Escape');
  for (const p of rest) await frozen(p, true);
  await phone.keyboard.press('Escape');
  for (const p of rest) await frozen(p, false);
  expect(errors).toEqual([]);
});

test('hôte sur téléphone : le salon annonce 8 places', async ({ browser }) => {
  const host = await open(browser, '?net=loopback&mobile=1', { width: 667, height: 375 });
  await createRoom(host, false);
  await expect(host.getByTestId('net-seats')).toHaveText('1/8');
});
