/**
 * En ligne, fluidité : un appareil dépassé passe en mode Fluide, la course garde sa vitesse, l'invité et l'hôte savent
 * d'où vient le lag, et un hôte sur téléphone est signalé au salon. La lenteur est simulée par du travail ajouté à
 * chaque image : le résultat ne dépend pas de la machine.
 */
import { pick } from './helpers/choice';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

const gfx = (p: Page): Promise<{ fluidTier: number; dynLevel: number }> =>
  p.evaluate(() => ({ fluidTier: window.__game!.game.graphics.fluidTier, dynLevel: window.__game!.game.graphics.dyn.level }));
const lag = (p: Page): Promise<string> => p.evaluate(() => String(window.__game!.net.lag));

/** Alourdit chaque image de `ms` (0 = normal). */
const burden = (p: Page, ms: number): Promise<void> =>
  p.evaluate((d) => {
    const g = window.__game!.game as unknown as { drawScene(): void; __draw?: () => void };
    g.__draw ??= g.drawScene.bind(g);
    g.drawScene = () => {
      const end = performance.now() + d;
      while (performance.now() < end);
      g.__draw!();
    };
  }, ms);

async function race(browser: Browser, hostQuery: string, guestQuery: string): Promise<{ host: Page; guest: Page; errors: string[] }> {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 } });
  const errors: string[] = [];
  const open = async (q: string): Promise<Page> => {
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(`/?net=loopback&nosw${q}`);
    await p.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
    return p;
  };
  const host = await open(hostQuery);
  await openFeature(host, 'online');
  await host.locator('[data-testid=net-create]').click();
  const code = (await host.locator('[data-testid=net-room-code]').textContent())!.trim();
  const guest = await open(`${guestQuery}&room=${code}`);
  await guest.waitForFunction(() => (window.__game!.net.players as unknown[] | undefined)?.length === 2, null, { timeout: 20_000 });
  await host.locator('[data-testid=net-track]').selectOption('lille');
  await pick(host, 'net-variant', 'braderie');
  return { host, guest, errors };
}

async function launch(host: Page, guest: Page): Promise<void> {
  await host.locator('[data-testid=net-launch]').click();
  for (const p of [host, guest]) await p.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 40_000 });
}

test.setTimeout(150_000);

test('hôte dépassé : la course garde sa vitesse, son image s’allège, tout le monde sait pourquoi', async ({ browser }) => {
  const { host, guest, errors } = await race(browser, '', '');
  await expect(host.locator('[data-testid=net-host-advice]')).toBeHidden();
  await launch(host, guest);
  await burden(host, 60);
  await expect.poll(async () => (await gfx(host)).fluidTier, { timeout: 8000 }).toBeGreaterThanOrEqual(2);
  await expect(host.locator('[data-testid=net-ping]')).toContainText('Appareil lent');
  await expect(guest.locator('[data-testid=net-ping]')).toContainText('L’hôte est lent');
  // À moins de 17 images par seconde, l'hôte simule toujours en temps réel.
  const speed = await guest.evaluate(async () => {
    const tick = (): number => (window.__game!.net.race as { hostTick: number }).hostTick;
    const a = tick();
    const t = performance.now();
    await new Promise((r) => setTimeout(r, 4000));
    return (tick() - a) / 60 / ((performance.now() - t) / 1000);
  });
  expect(speed).toBeGreaterThan(0.93);
  await burden(host, 0);
  await expect.poll(() => lag(host), { timeout: 15_000 }).toBe('');
  await expect.poll(() => lag(guest), { timeout: 15_000 }).toBe('');
  expect(errors).toEqual([]);
  await guest.context().close();
});

test('invité sur téléphone : léger d’emblée, 30 images régulières au pire ; Haute choisie : rien ne change', async ({ browser }) => {
  const { host, guest, errors } = await race(browser, '', '&mobile=1');
  await launch(host, guest);
  expect((await gfx(guest)).fluidTier).toBe(2);
  expect((await gfx(host)).fluidTier).toBe(0);
  await burden(guest, 24);
  const last = await guest.evaluate(() => window.__game!.game.graphics.dyn.levels.length - 1);
  await expect.poll(async () => (await gfx(guest)).dynLevel, { timeout: 12_000 }).toBe(last);
  expect(await guest.evaluate(() => window.__game!.game.renderer.getPixelRatio())).toBeCloseTo(0.6, 2);
  expect(await guest.evaluate(() => window.__game!.game.limiter.limit)).toBe(30);
  await guest.evaluate(() => window.__game!.setGraphicsPreset('high'));
  expect((await gfx(guest)).fluidTier).toBe(0);
  expect(errors).toEqual([]);
  await guest.context().close();
});

test('téléphone hôte : le salon conseille la personne qui a l’ordinateur', async ({ browser }) => {
  const { host, guest } = await race(browser, '&mobile=1', '');
  const cores = await guest.evaluate(() => navigator.hardwareConcurrency);
  for (const p of [host, guest]) await expect(p.locator('[data-testid=net-host-advice]')).toContainText(cores > 4 ? 'son ordinateur est plus rapide' : 'depuis un ordinateur');
  await guest.context().close();
});
