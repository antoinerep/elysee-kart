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

for (const players of [1, 2]) {
  test(`Coup d’État (${players} joueur${players > 1 ? 's' : ''}) : le dernier prend la place du premier, prévenu 2 s avant ; caméra sans traînée`, async ({ page }) => {
    const errors = await load(page);
    await page.evaluate((n) => window.__game!.startRace({ players: n as 1 | 2, characterId: 'philippe', characterId2: 'bardella', trackId: 'berlin', difficulty: '150cc', skipCountdown: true }), players);
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
    await page.waitForTimeout(5000);
    // Le joueur 1 prend la tête ; le dernier (le joueur 2 s'il existe) lance l'objet.
    const by = await page.evaluate((n) => {
      const g = window.__game!;
      const rs = g.race.racers;
      const swap = g.race.ctx.swapPlaces!;
      const lead = rs.findIndex((r) => r.rank === 1);
      if (lead !== 0) swap(0, lead, 1.5, 0);
      let last = rs.findIndex((r) => r.rank === rs.length);
      if (n === 2 && last !== 1) swap(1, last, 1.5, 0), (last = 1);
      rs[last].item = 'coupEtat' as never;
      rs[last].rouletteTime = 0;
      const w = window as unknown as { __swap: { before: number[]; after: number[] } | null };
      w.__swap = null;
      // Chaque image : la caméra de chaque joueur reste près de son kart, même à l'échange.
      const rigs = (g.game as unknown as { split: { rigs: { camera: { position: { distanceTo(p: unknown): number } } }[] } }).split.rigs;
      Object.assign(window, { __cam: 0, __texts: new Set<string>() });
      const watch = (): void => {
        const c = window as unknown as { __cam: number; __swap: unknown; __texts: Set<string> };
        for (const el of document.querySelectorAll('.hud-cage, .hud-popup')) c.__texts.add(el.textContent ?? '');
        // Jusqu'à l'échange, le joueur 1 suit la route et les autres traînent : il reste premier.
        const k = rs[0].kart as unknown as { yaw: number; lateral: number; trackTangent: { x: number; z: number } };
        const e = Math.atan2(k.trackTangent.x, k.trackTangent.z) - k.yaw;
        g.setVirtualInput({ throttle: 1, steer: Math.max(-1, Math.min(1, -2.5 * Math.atan2(Math.sin(e), Math.cos(e)) - 0.08 * k.lateral)) });
        if (!c.__swap) rs.forEach((o, i) => i > 0 && o.kart.applySlow(0.2, 0.6));
        for (let p = 0; p < n; p++) c.__cam = Math.max(c.__cam, rigs[p].camera.position.distanceTo(rs[p].kart.position));
        requestAnimationFrame(watch);
      };
      requestAnimationFrame(watch);
      const real = g.race.ctx.swapPlaces!;
      g.race.ctx.swapPlaces = (a, b, m, t) => {
        const before = [rs[a].progress, rs[b].progress];
        real(a, b, m, t);
        w.__swap = { before, after: [rs[a].progress, rs[b].progress] };
      };
      (g.race.items as unknown as { useItem(r: unknown): void }).useItem(rs[last]);
      return last;
    }, players);
    const box = page.locator('.hud-cage').first();
    await page.waitForFunction(() => (window as unknown as { __swap: unknown }).__swap !== null, null, { timeout: 15_000, polling: 'raf' });
    const s = await page.evaluate((k) => {
      const g = window.__game!;
      const w = window as unknown as { __swap: { before: number[]; after: number[] } };
      return { ...w.__swap, items: [g.racers[k].item, g.racers[0].item], calls: g.stats.drawCalls };
    }, by);
    expect(Math.abs(s.after[0] - s.before[1])).toBeLessThan(2);
    expect(Math.abs(s.after[1] - s.before[0])).toBeLessThan(2);
    expect(s.after[0]).toBeGreaterThan(s.after[1]);
    expect(s.items[1]).toBe('fusee');
    await page.waitForTimeout(450);
    if (players === 1) expect(s.calls).toBeLessThan(150);
    await expect(box).toBeHidden({ timeout: 10_000 });
    await expect(page.locator('.hud-coup-veil').first()).toBeHidden();
    const texts = await page.evaluate(() => [...(window as unknown as { __texts: Set<string> }).__texts]);
    // Prévenu avant, par qui ; puis chacun son message.
    expect(texts.some((x) => /^Coup d’État dans 2 s !Lancé par /.test(x)), texts.join(' | ')).toBe(true);
    expect(texts.some((x) => x.startsWith('Coup d’État dans 1 s !'))).toBe(true);
    expect(texts).toContain('Coup d’État ! Prends ta Fusée et reviens !');
    if (players === 2) expect(texts).toContain('Le fauteuil est à toi !');
    expect(await page.evaluate(() => (window as unknown as { __cam: number }).__cam)).toBeLessThan(20);
    expect(errors, errors.join('\n')).toEqual([]);
  });
}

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
