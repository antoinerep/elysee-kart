/**
 * Cadeaux des derniers (agent-ai-gameplay) : Fusée Remontada et Immunité étoilée, données via `giveItem` puis
 * déclenchées : effet visible, pictogramme au HUD, < 150 draw calls, 1 et 2 joueurs, aucune erreur.
 */
import { test, expect, type Page } from '@playwright/test';

async function load(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 20_000 });
  return errors;
}

for (const [kind, field] of [['fusee', 'rocketTime'], ['etoile', 'starTime']] as const) {
  test(`${kind} : pictogramme, effet, capture, < 150 draw calls`, async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.startRace({ characterId: 'philippe', skipCountdown: true }));
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
    await page.waitForTimeout(1500);
    await page.evaluate((k) => window.__game!.giveItem(0, k as never), kind);
    await page.waitForTimeout(300);
    expect(await page.locator('.hud-item-icon svg.item-icon').count()).toBeGreaterThan(0);
    await page.screenshot({ path: `test-results/cadeaux-${kind}-hud.png` });
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1, useItem: true }));
    await page.waitForTimeout(120);
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
    await page.waitForTimeout(900);
    const s = await page.evaluate((f) => {
      const g = window.__game!;
      return { item: g.racers[0].item, on: (g.racers[0].kart as unknown as Record<string, number>)[f], calls: g.stats.drawCalls };
    }, field);
    await page.screenshot({ path: `test-results/cadeaux-${kind}.png` });
    expect(s.item).toBeNull();
    expect(s.on).toBeGreaterThan(0);
    expect(s.calls).toBeLessThan(150);
    await page.waitForFunction((f) => (window.__game!.racers[0].kart as unknown as Record<string, number>)[f] === 0, field, { timeout: 30_000 });
    expect(errors, errors.join('\n')).toEqual([]);
  });
}

for (const [name, roll, field] of [['gagnée', 0, 'boostTime'], ['perdue', 0.999, 'cageTime']] as const) {
  test(`Grosse Valise ${name} : pari affiché avant l’appui, effet, < 150 draw calls`, async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.startRace({ characterId: 'philippe', trackId: 'berlin', skipCountdown: true }));
    await page.evaluate((v) => {
      const g = window.__game!;
      (g.race.items as unknown as { suitcase: { rng: () => number } }).suitcase.rng = () => v;
      g.setVirtualInput({ throttle: 1 });
    }, roll);
    await page.waitForTimeout(1500);
    await page.evaluate(() => window.__game!.giveItem(0, 'valise' as never));
    await expect(page.locator('.hud-odds:not(.hidden) svg').first()).toBeVisible();
    await expect(page.locator('.hud-item-name').first()).toHaveText('2 chances sur 3');
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1, useItem: true }));
    await page.waitForFunction((f) => (window.__game!.racers[0].kart as unknown as Record<string, number>)[f] > 0, field, { timeout: 10_000 });
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
    await page.waitForTimeout(700);
    if (roll) await expect(page.locator('.hud-cage').first()).toContainText('En cage ! Sortie dans');
    expect(await page.evaluate(() => window.__game!.stats.drawCalls)).toBeLessThan(150);
    await page.waitForFunction((f) => (window.__game!.racers[0].kart as unknown as Record<string, number>)[f] === 0, field, { timeout: 30_000 });
    await expect(page.locator('.hud-cage').first()).toBeHidden();
    expect(errors, errors.join('\n')).toEqual([]);
  });
}

test('Révolution : le visé sait pourquoi et combien de temps, trois cages, < 150 draw calls', async ({ page }) => {
  const errors = await load(page);
  await page.evaluate(() => window.__game!.startRace({ characterId: 'philippe', trackId: 'berlin', skipCountdown: true }));
  await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
  await page.waitForTimeout(1500);
  // Le joueur mène, le dernier la lance.
  await page.evaluate(() => {
    const g = window.__game!;
    const items = g.race.items as unknown as { revolution: { targets(i: number): number }; useItem(r: unknown): void };
    const rs = g.race.racers;
    const real = items.revolution.targets.bind(items.revolution);
    items.revolution.targets = (i) => {
      const keep = rs.map((r) => r.rank);
      rs.forEach((r, j) => (r.rank = j + 1));
      const n = real(i);
      rs.forEach((r, j) => (r.rank = keep[j]));
      return n;
    };
    rs[7].item = 'revolution' as never;
    items.useItem(rs[7]);
  });
  const box = page.locator('.hud-cage').first();
  await expect(box).toContainText('Révolution ! 3 s en cage');
  await expect(box).toContainText('Tu es dans le premier tiers de la course');
  await expect(page.locator('.pw-hit').first()).toContainText('Révolution lancée par');
  await expect(box).toContainText('En cage ! Sortie dans', { timeout: 10_000 });
  expect(await page.evaluate(() => window.__game!.race.karts.filter((k) => k.cageTime > 0).length)).toBe(3);
  expect(await page.evaluate(() => window.__game!.stats.drawCalls)).toBeLessThan(150);
  await expect(box).toBeHidden({ timeout: 15_000 });
  expect(errors, errors.join('\n')).toEqual([]);
});

test('2 joueurs : fusée pour l’un, étoile pour l’autre', async ({ page }) => {
  const errors = await load(page);
  await page.evaluate(() => window.__game!.startRace({ players: 2, characterId: 'philippe', characterId2: 'bardella', trackId: 'test', skipCountdown: true }));
  await page.waitForFunction(() => window.__game!.split.players === 2, null, { timeout: 10_000 });
  await page.waitForTimeout(1500);
  const before = await page.evaluate(() => window.__game!.stats.drawCalls);
  const on = await page.evaluate(async () => {
    const g = window.__game!;
    g.giveItem(0, 'fusee' as never);
    g.giveItem(1, 'etoile' as never);
    const race = (g.game as unknown as { race: { forceUse(id: number, w: string): void } }).race;
    race.forceUse(0, 'item');
    race.forceUse(1, 'item');
    await new Promise((r) => setTimeout(r, 900));
    const k = (i: number): { rocketTime: number; starTime: number } => g.racers[i].kart as unknown as { rocketTime: number; starTime: number };
    return { rocket: k(0).rocketTime, star: k(1).starTime, calls: g.stats.drawCalls };
  });
  await page.screenshot({ path: 'test-results/cadeaux-2-joueurs.png' });
  expect(on.rocket).toBeGreaterThan(0);
  expect(on.star).toBeGreaterThan(0);
  console.log(`[cadeaux] 2 joueurs : ${before} → ${on.calls} draw calls`);
  // Au plus quatre appels de plus par vue (fusée, flamme/traînée, halo, étoiles).
  expect(on.calls - before).toBeLessThanOrEqual(24);
  expect(errors, errors.join('\n')).toEqual([]);
});
