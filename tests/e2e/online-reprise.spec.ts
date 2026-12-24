/**
 * Page d'un invité rechargée ou tuée (docs/ONLINE.md § Reprise après rechargement), sans Internet (`?net=loopback`) :
 * il reprend le même kart, refuse, ou apprend que le salon a disparu. L'hôte et l'invité sont deux onglets du même
 * navigateur : la mémoire de reprise doit rester propre à l'onglet.
 */
import { pick } from './helpers/choice';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

test.use({ launchOptions: { args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] } });
test.setTimeout(120_000);

const KEY = 'elysee-kart.net.resume';
type Net = { role: string; seats: number; inRace: boolean; localPlayers: number; myGlobals: number[]; players: { name: string; char: string }[]; log?: string[]; race?: { started: boolean } | null };
const net = (p: Page): Promise<Net> => p.evaluate(() => window.__game!.net as unknown as Net);
const isBot = (host: Page, i: number): Promise<boolean> => host.evaluate((k) => (window.__game!.game as unknown as { net: { isBot(i: number): boolean } }).net.isBot(k), i);
const stored = (p: Page): Promise<string | null> => p.evaluate((k) => sessionStorage.getItem(k), KEY);
const box = (p: Page) => p.locator('[data-testid=net-resume]');
const racing = (p: Page) => p.waitForFunction(() => (window.__game?.net as unknown as Net | undefined)?.race?.started === true && window.__game!.race.phase === 'racing', null, { timeout: 40_000 });

async function race(browser: Browser, duo = false): Promise<{ host: Page; guest: Page; close: () => Promise<void> }> {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 560 } });
  const host = await ctx.newPage();
  await host.goto('/?net=loopback');
  await openFeature(host, 'online');
  await host.locator('[data-testid=net-public]').uncheck();
  await host.locator('[data-testid=net-create]').click();
  await expect(host.locator('[data-testid=net-room-code]')).toHaveText(/^[A-HJ-NP-Z]{5}$/);
  const code = (await host.locator('[data-testid=net-room-code]').textContent())!.trim();
  const guest = await ctx.newPage();
  await guest.goto('/?net=loopback');
  await openFeature(guest, 'online');
  await guest.locator('[data-testid=net-name]').fill('Zoé');
  if (duo) await guest.locator('[data-testid=net-duo]').click();
  await guest.locator('[data-testid=net-code-input]').fill(code);
  await guest.locator('[data-testid=net-join]').click();
  for (const p of [host, guest]) await p.waitForFunction((n) => (window.__game!.net as unknown as Net).seats === n, duo ? 3 : 2, { timeout: 30_000 });
  await host.locator('[data-testid=net-track]').selectOption('test');
  await pick(host, 'net-laps', '3');
  await host.locator('[data-testid=net-launch]').click();
  for (const p of [host, guest]) await racing(p);
  return { host, guest, close: () => ctx.close() };
}

/** Écart entre le kart local `l` de l'invité et le kart `g` de l'hôte. */
async function gap(host: Page, guest: Page, g: number, l: number): Promise<number> {
  const pos = (p: Page, i: number): Promise<number[]> => p.evaluate((k) => window.__game!.race.karts[k].position.toArray(), i);
  const [a, b] = await Promise.all([pos(host, g), pos(guest, l)]);
  return Math.hypot(a[0] - b[0], a[2] - b[2]);
}

/** Le kart `g` obéit au joueur local `l` : il s'arrête sans gaz (un stagiaire roulerait), puis repart. */
async function drives(host: Page, guest: Page, g: number, l: number): Promise<void> {
  const speed = (): Promise<number> => host.evaluate((k) => Math.abs(window.__game!.race.karts[k].speed), g);
  await expect.poll(speed, { timeout: 15_000 }).toBeLessThan(1);
  await guest.evaluate((k) => window.__game!.setVirtualInput({ throttle: 1 }, k), l);
  await expect.poll(speed, { timeout: 10_000 }).toBeGreaterThan(5);
  await guest.evaluate((k) => window.__game!.setVirtualInput({ throttle: 0 }, k), l);
  await expect.poll(() => gap(host, guest, g, l), { timeout: 15_000 }).toBeLessThan(3);
}

test('page rechargée en course : reprise proposée, acceptée au clavier, même kart et même tour', async ({ browser }) => {
  const { host, guest, close } = await race(browser);
  const errors: string[] = [];
  guest.on('pageerror', (e) => errors.push(e.message));
  const before = await net(guest);
  const char = await guest.evaluate(() => window.__game!.race.racers[0].character.id);
  await guest.reload();
  await expect(box(guest)).toBeVisible({ timeout: 30_000 });
  await expect(guest.locator('[data-testid=net-resume-yes]')).toBeFocused();
  // Rien sans l'accord du joueur : un stagiaire conduit.
  await expect.poll(() => isBot(host, 1)).toBe(true);
  await host.waitForTimeout(1500);
  expect((await net(host)).seats).toBe(1);
  await host.evaluate(() => {
    window.__game!.race.racers[1].lap = 2;
    window.__game!.race.racers[1].coins = 7;
  });
  await guest.keyboard.press('Enter');
  await racing(guest);
  await expect(box(guest)).toBeHidden();
  await expect.poll(() => isBot(host, 1), { timeout: 15_000 }).toBe(false);
  await drives(host, guest, 1, 0);
  const after = await net(guest);
  expect([after.myGlobals, after.seats, (await net(host)).seats]).toEqual([before.myGlobals, 2, 2]);
  expect((await net(host)).players.map((p) => p.name)).toContain('Zoé');
  const state = (p: Page, i: number) => p.evaluate((k) => { const r = window.__game!.race.racers[k]; return [r.character.id, r.lap, r.coins, r.item]; }, i);
  expect((await state(guest, 0))[0]).toBe(char);
  expect((await state(guest, 0))[1]).toBe(2);
  expect(await state(guest, 0)).toEqual(await state(host, 1));
  expect(Math.abs((await guest.evaluate(() => window.__game!.race.raceTime)) - (await host.evaluate(() => window.__game!.race.raceTime)))).toBeLessThan(1.5);
  expect(errors).toEqual([]);
  await close();
});

test('page à 2 joueurs tuée (sans adieu) : les deux karts reviennent, un seul poste dans le salon', async ({ browser }) => {
  const { host, guest, close } = await race(browser, true);
  // Page tuée : `pagehide` n'atteint pas le jeu, l'hôte croit encore l'ancienne page présente.
  await guest.evaluate(() => addEventListener('pagehide', (e) => e.stopImmediatePropagation(), true));
  await guest.reload();
  await guest.locator('[data-testid=net-resume-yes]').click({ timeout: 30_000 });
  await racing(guest);
  await expect.poll(async () => [await isBot(host, 1), await isBot(host, 2)], { timeout: 15_000 }).toEqual([false, false]);
  await drives(host, guest, 1, 0);
  await drives(host, guest, 2, 1);
  const g = await net(guest);
  expect([g.localPlayers, g.myGlobals, g.seats, (await net(host)).players.length]).toEqual([2, [1, 2], 3, 2]);
  await close();
});

test('« Non merci » : retour au titre, clé effacée, le stagiaire garde le volant ; quitter le salon efface aussi la clé', async ({ browser }) => {
  const { host, guest, close } = await race(browser);
  await guest.reload();
  await expect(box(guest)).toBeVisible({ timeout: 30_000 });
  expect(await stored(guest)).not.toBeNull();
  expect(await stored(host)).toBeNull();
  await guest.keyboard.press('ArrowRight');
  await expect(guest.locator('[data-testid=net-resume-no]')).toBeFocused();
  await guest.keyboard.press('Enter');
  await expect(guest.locator('.overlay.title')).toBeVisible();
  await expect(box(guest)).toBeHidden();
  expect([await stored(guest), (await net(guest)).role, await isBot(host, 1)]).toEqual([null, 'off', true]);
  await guest.reload();
  await expect(guest.locator('.overlay.title')).toBeVisible({ timeout: 30_000 });
  await expect(box(guest)).toBeHidden();
  await close();
});

test('salon disparu : message clair, clé effacée, retour au menu', async ({ browser }) => {
  const { host, guest, close } = await race(browser);
  await guest.reload();
  await expect(box(guest)).toBeVisible({ timeout: 30_000 });
  await host.close();
  await guest.locator('[data-testid=net-resume-yes]').click({ timeout: 30_000 });
  await expect(guest.locator('[data-testid=net-resume-text]')).toContainText('Salon introuvable', { timeout: 40_000 });
  expect(await stored(guest)).toBeNull();
  await guest.locator('[data-testid=net-resume-no]').click();
  await expect(guest.locator('.overlay.title')).toBeVisible();
  await close();
});
