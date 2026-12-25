/**
 * v0.2.2 (agent-engine-dev) : minimap en course (touche N) et occlusion caméra (« un kart collé derrière
 * ne cache pas le joueur »).
 */
import { test, expect, type Page } from '@playwright/test';

async function load(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 20_000 });
  return errors;
}

test.describe('v0.2.2 — caméra & minimap', () => {
  test('la minimap existe en course, se masque avec N, coût < 0,3 ms', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => localStorage.setItem('elysee-kart.minimap', '0')); // ancien réglage « masquée » : ignoré
    await expect(page.locator('canvas.hud-minimap')).toBeHidden();
    await page.evaluate(() => window.__game!.startRace({ characterId: 'merkel', skipCountdown: true }));
    await expect(page.locator('canvas.hud-minimap')).toBeVisible();
    await page.waitForTimeout(1500);
    const mm = await page.evaluate(() => window.__game!.minimap);
    console.log('[v0.2.2] minimap :', JSON.stringify(mm));
    expect(mm.visible).toBe(true);
    expect(mm.scale).toBeGreaterThan(0);
    expect(mm.ms).toBeLessThan(0.3);
    await page.screenshot({ path: 'test-results/minimap.png' });
    await page.keyboard.press('KeyN');
    await expect(page.locator('canvas.hud-minimap')).toBeHidden();
    await page.evaluate(() => window.__game!.startRace({ characterId: 'merkel', skipCountdown: true })); // course suivante : de retour
    await expect(page.locator('canvas.hud-minimap')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('un bot collé derrière est estompé, sans étiquette, et la caméra remonte', async ({ page }) => {
    const errors = await load(page);
    // compte à rebours : les karts sont immobiles, on colle le bot 1 à 3 m derrière le joueur à chaque frame
    await page.evaluate(() => {
      const g = window.__game!;
      g.startRace({ characterId: 'philippe', skipCountdown: false });
      const stick = (): void => {
        const r = g.race;
        if (r.phase !== 'countdown') return;
        const me = r.karts[0];
        const bot = r.karts[1];
        const fx = Math.sin(me.yaw);
        const fz = Math.cos(me.yaw);
        bot.position.set(me.position.x - fx * 3, me.position.y, me.position.z - fz * 3);
        bot.prevPosition.copy(bot.position);
        bot.velocity.set(0, 0, 0);
        requestAnimationFrame(stick);
      };
      requestAnimationFrame(stick);
    });
    await page.waitForTimeout(1500);
    const st = await page.evaluate(() => {
      const g = window.__game!;
      return {
        phase: g.race.phase,
        bot: g.kartOpacity(1),
        player: g.kartOpacity(0),
        tag: g.tagVisible(1),
        farTag: g.tagVisible(7),
        tailgate: g.cameraTailgate,
      };
    });
    console.log('[v0.2.2] occlusion :', JSON.stringify(st));
    expect(st.phase).toBe('countdown');
    expect(st.bot).toBeLessThan(0.5);
    expect(st.player).toBe(1);
    expect(st.tag).toBe(false);
    expect(st.tailgate).toBeGreaterThan(0.5);
    await page.screenshot({ path: 'test-results/occlusion.png' });
    expect(errors).toEqual([]);
  });
});
