/** Pause commune en ligne (docs/ONLINE.md § Pause) : elle fige tous les postes, seuls le demandeur et l'hôte reprennent. */
import { pick } from './helpers/choice';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { startMiniBroker } from './helpers/miniBroker';
import { openFeature } from './helpers/menu';

test.use({ launchOptions: { args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] } });
test.setTimeout(180_000);

type Net = { seats?: number; frozen?: boolean; inRace?: boolean; pause?: { name: string; mine: boolean; goAt: number } | null; race?: { started: boolean } | null };
const net = (p: Page): Promise<Net> => p.evaluate(() => window.__game!.net as Net);

async function open(ctx: BrowserContext, q: string, name: string): Promise<Page> {
  const p = await ctx.newPage();
  await p.addInitScript((n) => localStorage.setItem('elysee-kart.net.name', n), name);
  await p.goto(`/${q}`);
  await p.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000, polling: 250 });
  return p;
}
/** Salon à deux, course lancée, les deux joueurs roulent. */
async function race(ctx: BrowserContext, o: { q?: string; guestQuery?: string; guestCtx?: BrowserContext; hostName?: string } = {}): Promise<{ host: Page; guest: Page }> {
  const q = o.q ?? '?net=loopback';
  const host = await open(ctx, q, o.hostName ?? 'Hôtesse');
  await openFeature(host, 'online');
  await host.locator('[data-testid=net-public]').uncheck();
  await host.locator('[data-testid=net-create]').click();
  await expect(host.locator('[data-testid=net-room-code]')).toHaveText(/^[A-HJ-NP-Z]{5}$/);
  const code = (await host.locator('[data-testid=net-room-code]').textContent())!.trim();
  const guest = await open(o.guestCtx ?? ctx, `${q}&room=${code}${o.guestQuery ?? ''}`, 'Invité');
  for (const p of [host, guest]) await expect.poll(async () => (await net(p)).seats, { timeout: 30_000 }).toBe(2);
  await host.locator('[data-testid=net-track]').selectOption('test');
  await pick(host, 'net-laps', '3');
  await host.locator('[data-testid=net-launch]').click();
  for (const p of [host, guest]) {
    await p.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
    await p.waitForFunction(() => window.__game!.race.phase === 'racing' && window.__game!.race.raceTime > 2, null, { timeout: 60_000, polling: 100 });
  }
  return { host, guest };
}
const state = (p: Page): Promise<number[]> => p.evaluate(() => window.__game!.race.karts.flatMap((k) => [k.position.x, k.position.y, k.position.z]).concat(window.__game!.race.raceTime));
const frozen = (p: Page, v: boolean): Promise<void> => expect.poll(async () => (await net(p)).frozen, { timeout: 8000 }).toBe(v);
const menu = (p: Page) => p.locator('.overlay.pause');
const resume = (p: Page) => p.locator('.pause-resume');
/** Le 3-2-1 passe chez tous, les menus sont fermés, puis les karts repartent. */
async function restarts(pages: Page[]): Promise<void> {
  for (const p of pages) await expect(p.locator('[data-testid=net-pause] b')).toHaveText(/[123]/);
  for (const p of pages) await expect(menu(p)).toBeHidden();
  const at = await Promise.all(pages.map(state));
  for (const p of pages) await frozen(p, false);
  await pages[0].waitForTimeout(1000);
  const now = await Promise.all(pages.map(state));
  now.forEach((s, i) => expect(s.at(-1)! - at[i].at(-1)!).toBeGreaterThan(0.5));
}

test('l’invité met en pause plus longtemps que NET_TIMEOUT, l’hôte reprend ; l’hôte met en pause, l’invité ne peut pas reprendre', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { host, guest } = await race(ctx);
  await guest.keyboard.press('Escape');
  for (const p of [host, guest]) await frozen(p, true);
  await expect(host.locator('[data-testid=pause-note]')).toContainText('Pause demandée par Invité');
  await expect(guest.locator('[data-testid=pause-note]')).toContainText('Vous avez mis la course en pause');
  const at = await Promise.all([host, guest].map(state));
  await host.waitForTimeout(10_000); // NET_TIMEOUT = 7 s, NET_RELAY_TIMEOUT = 8 s
  expect(await Promise.all([host, guest].map(state))).toEqual(at);
  expect([(await net(host)).seats, (await net(guest)).inRace]).toEqual([2, true]);
  await expect(resume(host)).toHaveText('Reprendre');
  await resume(host).click();
  await restarts([host, guest]);

  await host.keyboard.press('Escape');
  for (const p of [host, guest]) await frozen(p, true);
  await expect(resume(guest)).toHaveText('En attente de Hôtesse');
  await expect(resume(guest)).toHaveAttribute('aria-disabled', 'true');
  await guest.screenshot({ path: 'test-results/pause-autre-1280.png' });
  await resume(guest).click({ force: true }); // bouton inactif : rien ne doit se passer
  await guest.keyboard.press('Escape');
  await guest.waitForTimeout(1500);
  expect([(await net(guest)).pause?.goAt, (await net(host)).pause?.goAt]).toEqual([0, 0]);
  await expect(menu(guest)).toBeVisible();
  // Réglages accessibles, et refermés par la reprise.
  await guest.locator('.pause-settings').click();
  await expect(guest.locator('[data-testid=settings-hub]')).toBeVisible();
  await host.keyboard.press('Escape');
  await expect(guest.locator('[data-testid=net-pause] b')).toHaveText(/[123]/);
  await guest.screenshot({ path: 'test-results/pause-reprise-1280.png' });
  await restarts([host, guest]);
  await expect(guest.locator('[data-testid=settings-hub]')).toBeHidden();
  await ctx.close();
});

test('celui qui a mis en pause part : la course reprend ; un départ voulu aussi', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 640 } });
  const { host, guest } = await race(ctx);
  await guest.keyboard.press('Escape');
  for (const p of [host, guest]) await frozen(p, true);
  await guest.locator('.pause-menu').click();
  await expect(guest.locator('[data-testid=net-lobby]')).toBeVisible();
  await expect(host.locator('[data-testid=net-pause]')).toContainText('Invité est parti');
  await restarts([host]);
  await ctx.close();

  const ctx2 = await browser.newContext({ viewport: { width: 1000, height: 640 } });
  const two = await race(ctx2);
  await two.guest.keyboard.press('Escape');
  await frozen(two.host, true);
  await two.guest.close();
  await restarts([two.host]);
  await ctx2.close();
});

test('téléphone en paysage : le menu de la pause d’un autre tient à l’écran', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true });
  // Sous 20 % de batterie, le jeu passe en économie d'énergie : le test ne doit pas dépendre du Mac.
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'getBattery', { value: undefined }));
  const { host, guest } = await race(ctx, { guestQuery: '&mobile=1', hostName: 'Marie-Hélène' });
  // Téléphone en ligne : qualité Basse d'emblée.
  const gfx = (p: Page) => p.evaluate(() => { const g = window.__game!.game; return { low: g.graphics.fluid, shadows: g.renderer.shadowMap.enabled, ratio: g.renderer.getPixelRatio() <= 1 }; });
  expect(await gfx(guest)).toEqual({ low: true, shadows: false, ratio: true });
  await host.keyboard.press('Escape');
  await frozen(guest, true);
  await expect(menu(guest)).toBeVisible();
  await guest.waitForTimeout(500);
  await guest.screenshot({ path: 'test-results/pause-autre-844.png' });
  for (const sel of ['[data-testid=pause-note]', '.pause-resume', '.pause-settings', '.pause-menu']) {
    const b = (await guest.locator(sel).boundingBox())!;
    expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= 844 && b.y + b.height <= 390, `${sel} ${JSON.stringify(b)}`).toBe(true);
  }
  await host.keyboard.press('Escape');
  await expect(guest.locator('[data-testid=net-pause] b')).toHaveText(/[123]/);
  await guest.screenshot({ path: 'test-results/pause-reprise-844.png' });
  await restarts([host, guest]);
  await ctx.close();
});

test('par le relais chiffré : pause de l’invité plus longue que les délais de silence, puis reprise', async ({ browser }) => {
  const broker = await startMiniBroker(40, 50);
  const viewport = { width: 1000, height: 640 };
  const ctx = await browser.newContext({ viewport });
  const guestCtx = await browser.newContext({ viewport });
  const { host, guest } = await race(ctx, { q: `?net=relay-local&relay=${broker.url}`, guestCtx });
  await guest.keyboard.press('Escape');
  for (const p of [host, guest]) await frozen(p, true);
  const at = await Promise.all([host, guest].map(state));
  await host.waitForTimeout(12_000);
  expect(await Promise.all([host, guest].map(state))).toEqual(at);
  expect([(await net(host)).seats, (await net(guest)).inRace]).toEqual([2, true]);
  // Onglet de l'hôte masqué pendant la pause : plus aucune image, la minuterie fait repartir la course.
  await host.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    window.requestAnimationFrame = () => 0;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await guest.keyboard.press('Escape');
  await restarts([guest, host]);
  await ctx.close();
  await guestCtx.close();
  await broker.close();
});
