/**
 * Pièces « 1 € RF » (agent-engine-dev) : ramassage en roulant tout droit sur un groupe, perte de 3 pièces sur
 * un coup, compteur HUD, budget de draw calls sur Paris et Rome.
 */
import { test, expect, type Page, type ConsoleMessage } from '@playwright/test';

const IGNORED = [/GPU stall due to ReadPixels/i, /Automatic fallback to software WebGL/i, /WebGL.*(performance|deprecated)/i, /\[\.WebGL-.*\]/i];

async function load(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m: ConsoleMessage) => {
    if (m.type() === 'error' && !IGNORED.some((r) => r.test(m.text()))) errors.push(`console.error: ${m.text()}`);
  });
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 20_000 });
  return errors;
}

test.describe('Pièces', () => {
  test('rouler sur un groupe → compteur > 0 ; un coup → −3 ; HUD à jour', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.start());
    await page.waitForFunction(() => window.__game!.started && window.__game!.race.phase === 'racing');
    const info = await page.evaluate(() => window.__game!.coins);
    expect(info.groups.length).toBeGreaterThanOrEqual(10);
    expect(info.fixed).toBeGreaterThan(40);

    // Place le joueur 8 m avant un groupe « ligne » et roule tout droit dessus.
    await page.evaluate(() => {
      const g = window.__game!;
      const sys = g.race.coins;
      const grp = sys.layout.groups.find((x) => x.kind === 'line') ?? sys.layout.groups[0];
      const a = sys.layout.positions[grp.start];
      const b = sys.layout.positions[grp.start + grp.count - 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const start = a.clone();
      start.x -= (dx / len) * 8;
      start.z -= (dz / len) * 8;
      g.kart.reset(start, Math.atan2(dx, dz));
      g.setVirtualInput({ throttle: 1 });
    });
    await page.waitForFunction(() => window.__game!.coins.counts[0] >= 3, null, { timeout: 6000 });
    const before = await page.evaluate(() => window.__game!.coins.counts[0]);
    expect(before).toBeGreaterThanOrEqual(3);
    await expect(page.locator('.hud-coins')).toContainText(`× ${before}/10`);

    // Coup (culbute) : −3 pièces éjectées.
    const after = await page.evaluate(() => {
      const g = window.__game!;
      g.setVirtualInput({ throttle: 0 });
      // Kart immobilisé : sinon il ramasse encore les pièces fixes du groupe pendant les 300 ms d'attente (test non déterministe).
      (g.kart as unknown as { velocity: { set(x: number, y: number, z: number): void } }).velocity.set(0, 0, 0);
      const n0 = g.coins.counts[0];
      g.kart.applySpinout(1, 0.5);
      return new Promise<[number, number]>((res) => setTimeout(() => res([n0, g.coins.counts[0]]), 300));
    });
    expect(after[1]).toBe(Math.max(0, after[0] - 3));
    await expect(page.locator('.hud-coins')).toContainText(`× ${after[1]}/10`);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  for (const trackId of ['paris', 'rome']) {
    test(`${trackId} : pièces visibles, < 150 draw calls`, async ({ page }) => {
      const errors = await load(page);
      await page.evaluate((id) => window.__game!.startRace({ trackId: id, skipCountdown: true }), trackId);
      await page.waitForFunction((id) => window.__game!.started && window.__game!.game.trackId === id, trackId);
      await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
      await page.waitForTimeout(2500);
      const s = await page.evaluate(() => ({ dc: window.__game!.stats.drawCalls, coins: window.__game!.coins.active }));
      expect(s.coins).toBeGreaterThan(40);
      expect(s.dc).toBeLessThan(150);
      expect(errors, errors.join('\n')).toEqual([]);
    });
  }
});
