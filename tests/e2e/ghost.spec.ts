/**
 * Contre-la-montre & fantôme : menu, course solo sans bots ni objets avec 3 « Petit Turbo de campagne »,
 * 3 tours en pilotage simulé → fantômes enregistrés (localStorage) ; après rechargement le fantôme est rejoué
 * (temps intermédiaires) ; le lien `?ghost=` lance le contre-la-montre contre « le fantôme d'un ami ».
 */
import { test, expect, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

async function load(page: Page, path = '/'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(path);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  return errors;
}

/** Fait avancer le kart du joueur le long de la ligne centrale jusqu'à `until` (arrivée par défaut). */
async function drive(page: Page, until: 'finish' | 'splits' = 'finish'): Promise<void> {
  await page.evaluate(() => {
    const g = window.__game!;
    const race = g.race;
    const tr = g.track;
    const k = race.karts[0];
    let t = tr.project(k.position).t;
    const tick = (): void => {
      if (g.race !== race || race.racers[0].finished || (window as unknown as { __stopDrive?: boolean }).__stopDrive) return;
      if (race.phase === 'racing') {
        t = (t + 0.012) % 1;
        const p = tr.centerline.getPointAt(t);
        const tan = tr.centerline.getTangentAt(t);
        const gr = tr.sampleGround(p.x, p.z);
        k.position.set(p.x, (gr?.height ?? p.y) + 0.05, p.z);
        k.prevPosition.copy(k.position);
        k.yaw = Math.atan2(tan.x, tan.z);
        k.velocity.set(tan.x * 20, 0, tan.z * 20);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  if (until === 'finish') await page.waitForFunction(() => window.__game!.race.racers[0].finished, null, { timeout: 45_000 });
  else await page.waitForFunction(() => window.__game!.ghost.splitCount >= 2, null, { timeout: 30_000 });
}

test.describe('Contre-la-montre & fantôme', () => {
  test('menu, 3 tours enregistrés, fantôme rejoué après rechargement, lien ?ghost=', async ({ page, context }) => {
    const errors = await load(page);
    await page.evaluate(() => {
      localStorage.removeItem('elysee-kart.ghosts.v1');
      localStorage.removeItem('elysee-kart.records.v1');
    });

    // ── Menu : titre → Contre-la-montre → pilote → circuit (rangée « Fantôme », pas de difficulté) ──
    await expect(page.locator('.tt-btn b')).toHaveText('Contre-la-montre');
    await openFeature(page, 'timeTrial');
    await expect(page.locator('.char-grid')).toBeVisible();
    await page.evaluate(() => window.__game!.game.menus.nav('confirm'));
    await expect(page.locator('.ghost-row')).toBeVisible();
    await expect(page.locator('.diff-levels')).toBeHidden();
    await expect(page.locator('.go-btn:not(.gp-go)')).toHaveText('Lancer le contre-la-montre');
    const sel = await page.evaluate(() => window.__game!.game.menus.selection);
    expect(sel.timeTrial).toBe(true);
    expect(sel.ghost).toBe('lap');

    // ── Course : solo, pas de bots ni d'objets, 3 tours, 150cc, 3 boosts ──
    await page.evaluate(() => window.__game!.startRace({ characterId: 'merkel', trackId: 'test', skipCountdown: true, timeTrial: { ghost: 'lap' } }));
    const st = await page.evaluate(() => {
      const g = window.__game!;
      return { n: g.racers.length, laps: g.race.laps, diff: g.race.difficulty, tt: g.ghost.timeTrial, boosts: g.ghost.boostsLeft, label: g.ghost.label };
    });
    expect(st).toEqual({ n: 1, laps: 3, diff: '150cc', tt: true, boosts: 3, label: '' });
    await expect(page.locator('.hud-tt-boosts')).toContainText('Petit Turbo de campagne');
    await expect(page.locator('.hud-tt-ghost')).toHaveText('Sans fantôme');
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1, useItem: true }));
    await page.waitForFunction(() => window.__game!.ghost.boostsLeft === 2, null, { timeout: 5_000 });
    await page.evaluate(() => window.__game!.setVirtualInput(null));
    await expect(page.locator('.hud-tt-boosts')).toContainText('▲▲△');
    await drive(page);
    await expect(page.locator('.overlay.results')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.results-records')).toContainText('Nouveau fantôme enregistré');
    await expect(page.locator('.results-records .ghost-share')).toBeVisible();
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('elysee-kart.ghosts.v1') ?? 'null'));
    expect(Object.keys(stored.ghosts).sort()).toEqual(['test|lap', 'test|race|3']);
    expect(stored.ghosts['test|race|3'].data.length).toBeLessThan(60_000);
    const recs = await page.evaluate(() => JSON.parse(localStorage.getItem('elysee-kart.records.v1') ?? 'null'));
    expect(recs.entries['test|tt|lap'].length).toBeGreaterThanOrEqual(1);
    expect(recs.entries['test|tt|total|3']).toHaveLength(1);
    await page.screenshot({ path: 'test-results/ghost-results.png' });

    // ── Rechargement : le fantôme de la course est rejoué ──
    await page.reload();
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
    await page.evaluate(() => window.__game!.startRace({ characterId: 'merkel', trackId: 'test', timeTrial: { ghost: 'race' } }));
    const label = await page.evaluate(() => window.__game!.ghost.label);
    expect(label).toMatch(/^Fantôme — \d:\d\d\.\d\d$/);
    await expect(page.locator('.hud-tt-ghost')).toHaveText(label);
    await page.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 10_000 });
    const p0 = await page.evaluate(() => window.__game!.ghost.position);
    await page.waitForTimeout(500);
    const g1 = await page.evaluate(() => ({ pos: window.__game!.ghost.position, visible: window.__game!.ghost.visible }));
    expect(g1.visible).toBe(true);
    expect(p0).not.toBeNull();
    expect(Math.hypot(g1.pos![0] - p0![0], g1.pos![2] - p0![2])).toBeGreaterThan(1);
    await page.screenshot({ path: 'test-results/ghost-replay.png' });
    await drive(page, 'splits');
    const split = await page.evaluate(() => window.__game!.ghost.lastSplitText);
    expect(split).toMatch(/^[+\u2212]\d+\.\d\d$/);
    await expect(page.locator('.hud-tt-split')).toHaveText(split);

    // ── Lien de partage → contre-la-montre contre « le fantôme d'un ami » ──
    const link = await page.evaluate(async () => {
      (window as unknown as { __stopDrive?: boolean }).__stopDrive = true;
      return window.__game!.ghost.shareLink();
    });
    expect(link?.ok).toBe(true);
    expect(link!.length).toBeLessThan(8192);
    const u = new URL(link!.url);
    await context.clearCookies();
    await load(page, `/${u.search}`);
    await page.waitForFunction(() => window.__game!.ghost.timeTrial, null, { timeout: 10_000 });
    const friend = await page.evaluate(() => ({ label: window.__game!.ghost.label, track: window.__game!.game.trackId, url: location.search }));
    expect(friend.label).toMatch(/^Fantôme d'un ami — /);
    expect(friend.track).toBe('test');
    expect(friend.url).toBe('');
    expect(errors).toEqual([]);
  });

  test('option « fantôme du record » en course solo (désactivée par défaut)', async ({ page }) => {
    await load(page);
    expect(await page.evaluate(() => window.__game!.ghost.recordGhostInRace)).toBe(false);
    await page.keyboard.press('KeyG');
    await expect(page.locator('.gs-ghost')).toContainText('Non');
    await page.locator('.gs-ghost').click();
    await expect(page.locator('.gs-ghost')).toContainText('Oui');
    await page.keyboard.press('KeyG');
    expect(await page.evaluate(() => localStorage.getItem('elysee-kart.recordGhost'))).toBe('1');
    await page.evaluate(() => window.__game!.ghost.setRecordGhostInRace(false));
  });
});
