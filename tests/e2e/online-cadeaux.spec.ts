/** Fusée et étoile en ligne : l'objet d'un invité, donné par l'hôte, s'active et se voit sur les deux postes, puis se termine. */
import { expect, test, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

type Net = { players?: unknown[]; inRace?: boolean };
type K = Record<string, number>;

async function open(ctx: import('@playwright/test').BrowserContext, query: string): Promise<Page> {
  const page = await ctx.newPage();
  await page.goto(`/${query}`);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  return page;
}

test('fusée, étoile, cage de la Valise de l’invité, puis Révolution, vues par l’hôte et l’invité', async ({ browser }) => {
  test.setTimeout(150_000);
  const ctx = await browser.newContext();
  const errors: string[] = [];
  ctx.on('weberror', (e) => errors.push(e.error().message));
  const host = await open(ctx, '?net=loopback');
  await openFeature(host, 'online');
  await host.getByTestId('net-create').click();
  const code = (await host.getByTestId('net-room-code').textContent())!.trim();
  const guest = await open(ctx, `?net=loopback&room=${code}`);
  for (const p of [host, guest]) await p.waitForFunction(() => ((window.__game!.net as Net).players?.length ?? 0) === 2, null, { timeout: 20_000 });
  await host.getByTestId('net-track').selectOption('test');
  await host.getByTestId('net-launch').click();
  for (const p of [host, guest]) await p.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 40_000 });
  const char = await guest.evaluate(() => window.__game!.race.racers[0].character.id);
  const idx = (p: Page): Promise<number> => p.evaluate((c) => window.__game!.race.racers.findIndex((r) => r.character.id === c), char);
  const [onHost, onGuest] = [await idx(host), await idx(guest)];
  // Grosse Valise : l'hôte seul tire ; ici, il perd à coup sûr.
  await host.evaluate(() => void ((window.__game!.race.items as unknown as { suitcase: { rng: () => number } }).suitcase.rng = () => 0.999));
  for (const [kind, field] of [['fusee', 'rocketTime'], ['etoile', 'starTime'], ['valise', 'cageTime']] as const) {
    await host.evaluate(([i, k]) => window.__game!.giveItem(i as number, k as never), [onHost, kind]);
    await guest.waitForFunction(([i, k]) => window.__game!.race.racers[i as number].item === k, [onGuest, kind], { timeout: 10_000 });
    const active = ([i, f]: (string | number)[]): boolean => (window.__game!.race.racers[i as number].kart as unknown as K)[f] > 0;
    // Un appui pendant un tête-à-queue (un bot l'a touché) est perdu, chez l'hôte comme chez l'invité : on réappuie, comme un joueur.
    await expect(async () => {
      await guest.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
      await guest.waitForTimeout(100);
      await guest.evaluate(() => window.__game!.setVirtualInput({ throttle: 1, useItem: true }));
      await Promise.all([host.waitForFunction(active, [onHost, field], { timeout: 2500 }), guest.waitForFunction(active, [onGuest, field], { timeout: 2500 })]);
    }).toPass({ timeout: 12_000 });
    await guest.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
    const over = ([i, f]: (string | number)[]): boolean => !((window.__game!.race.racers[i as number].kart as unknown as K)[f] > 0);
    await Promise.all([host.waitForFunction(over, [onHost, field], { timeout: 20_000 }), guest.waitForFunction(over, [onGuest, field], { timeout: 20_000 })]);
    // Comparés à l'arrêt : en roulant, deux mesures à 0,2 s d'écart donnent déjà 8 m sur une machine chargée.
    await guest.evaluate(() => window.__game!.setVirtualInput({ throttle: 0 }));
    const still = (i: number): boolean => window.__game!.race.racers[i].kart.velocity.length() < 0.3;
    await Promise.all([host.waitForFunction(still, onHost, { timeout: 20_000 }), guest.waitForFunction(still, onGuest, { timeout: 20_000 })]);
    // Un bot peut encore les bousculer : l'écart doit se refermer, sans quoi les deux écrans divergent pour de bon.
    const pos = (p: Page, i: number): Promise<number[]> => p.evaluate((n) => window.__game!.race.racers[n].kart.position.toArray(), i);
    const gap = async (): Promise<number> => {
      const [a, b] = await Promise.all([pos(host, onHost), pos(guest, onGuest)]);
      return Math.hypot(a[0] - b[0], a[2] - b[2]);
    };
    await expect.poll(gap, { message: `${kind} : même endroit chez l'hôte et l'invité`, timeout: 5_000 }).toBeLessThan(0.6);
  }
  // Révolution lancée par l'hôte : l'invité, visé, voit l'annonce puis la cage ; l'hôte la voit aussi.
  await host.waitForFunction((i) => window.__game!.race.racers[i].kart.cageGuard === 0, onHost, { timeout: 10_000 }); // protection de sortie finie
  // Messages brefs : guettés à chaque image, avant même de lancer l'objet.
  const cage = (text: string): Promise<unknown> => guest.waitForFunction((t) => document.querySelector('.hud-cage')?.textContent?.includes(t), text, { polling: 'raf', timeout: 15_000 });
  const seen = Promise.all([cage('Révolution ! 3 s en cage'), cage('En cage ! Sortie dans'), host.waitForFunction((i) => window.__game!.race.racers[i].kart.cageTime > 0, onHost, { polling: 'raf', timeout: 15_000 })]);
  await host.evaluate((i) => {
    const race = window.__game!.race;
    const items = race.items as unknown as { suitcase: { fx: { cooldown: number }[] }; revolution: { targets(i: number): number }; useItem(r: unknown): void };
    items.suitcase.fx[i].cooldown = 0;
    const real = items.revolution.targets.bind(items.revolution);
    items.revolution.targets = (k) => {
      const keep = race.racers.map((r) => r.rank);
      race.racers.forEach((r, j) => (r.rank = j === i ? 1 : j + 2));
      const n = real(k);
      race.racers.forEach((r, j) => (r.rank = keep[j]));
      return n;
    };
    const by = race.racers[0]; // l'hôte
    by.item = 'revolution' as never;
    items.useItem(by);
  }, onHost);
  await seen;
  await expect(guest.locator('.hud-cage').first()).toBeHidden({ timeout: 10_000 });
  expect(errors).toEqual([]);
});
