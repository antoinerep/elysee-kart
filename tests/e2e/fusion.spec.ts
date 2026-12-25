/** Fusion (agent-engine-dev, DESIGN §5.9) : deux joueurs du même écran attelés, rôles affichés, nœud, textes qui tiennent, puis séparation. */
import { test, expect } from '@playwright/test';

test('Fusion, 2 joueurs : attelage, rôles, séparation', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 20_000 });
  await page.evaluate(() => window.__game!.startRace({ mode: 'solo', players: 2, characterId: 'philippe', characterId2: 'merkel', trackId: 'berlin', skipCountdown: true } as never));
  await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
  await page.waitForTimeout(1500);
  // Le 2e joueur n'a pas de commandes virtuelles : on le met juste derrière le 1er, puis il appuie.
  const hooked = await page.evaluate(async () => {
    const race = window.__game!.race;
    const [a, b] = race.racers;
    for (let i = 0; i < 400; i++) {
      const lead = a.rank < b.rank ? a : b;
      const rear = lead === a ? b : a;
      race.racers.forEach((r) => r !== a && r !== b && race.karts[r.id].applySlow(0.2, 0.3));
      if (race.fusion!.target(rear.id) === lead.id) {
        rear.item = 'fusion';
        rear.rouletteTime = 0;
        (race.items as unknown as { useItem(r: unknown): void }).useItem(rear);
        return race.fusion!.phase;
      }
      await new Promise((r) => setTimeout(r, 25));
    }
    return 'jamais';
  });
  expect(hooked).toBe('hook');
  await page.waitForTimeout(1600);
  const s = await page.evaluate(() => {
    const race = window.__game!.race;
    const f = race.karts[race.fusion!.front];
    const k = race.karts[race.fusion!.rear];
    const seen = [...document.querySelectorAll<HTMLElement>('.pw-banner:not(.hidden), .rl-roles:not(.hidden)')];
    return {
      phase: race.fusion!.phase,
      gap: Math.hypot(f.position.x - k.position.x, f.position.z - k.position.z),
      texts: seen.map((e) => e.textContent ?? ''),
      cut: seen.filter((e) => e.scrollWidth > e.clientWidth + 1).length,
      calls: window.__game!.stats.drawCalls,
    };
  });
  await page.screenshot({ path: 'test-results/fusion.png' });
  console.log(JSON.stringify(s));
  expect(s.phase).toBe('tow');
  expect(s.gap).toBeCloseTo(2.2, 0);
  expect(s.texts.filter((x) => /J[12] dirige · J[12] drifte/.test(x))).toHaveLength(2);
  expect(s.cut).toBe(0);
  expect(s.calls).toBeLessThan(300);
  await page.waitForFunction(() => window.__game!.race.fusion!.phase === 'idle', null, { timeout: 20_000 });
  await expect(page.locator('.rl-roles:not(.hidden)')).toHaveCount(0);
  expect(errors, errors.join('\n')).toEqual([]);
});
