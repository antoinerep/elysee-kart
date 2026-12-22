/**
 * Records (localStorage) + têtes sur la minimap : une course d'1 tour finie enregistre le record du tour et le
 * temps total ; après rechargement de la page, ils sont toujours affichés (écran circuit + écran Records).
 */
import { test, expect, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

async function load(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  return errors;
}

/** Fait avancer le kart du joueur le long de la ligne centrale (pas < écart max des checkpoints) jusqu'à l'arrivée. */
async function driveOneLap(page: Page): Promise<void> {
  await page.evaluate(() => {
    const g = window.__game!;
    const race = g.race;
    const tr = g.track;
    const k = race.karts[0];
    let t = tr.project(k.position).t;
    const step = 0.012;
    const tick = (): void => {
      if (g.race !== race || race.racers[0].finished) return;
      t = (t + step) % 1;
      const p = tr.centerline.getPointAt(t);
      const tan = tr.centerline.getTangentAt(t);
      const gr = tr.sampleGround(p.x, p.z);
      k.position.set(p.x, (gr?.height ?? p.y) + 0.05, p.z);
      k.prevPosition.copy(k.position);
      k.velocity.set(tan.x * 20, 0, tan.z * 20);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.waitForFunction(() => window.__game!.race.racers[0].finished, null, { timeout: 30_000 });
}

test.describe('Records & têtes sur la minimap', () => {
  test('1 tour fini → record enregistré, toujours affiché après rechargement', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => localStorage.removeItem('elysee-kart.records.v1'));
    await page.evaluate(() => window.__game!.startRace({ characterId: 'merkel', difficulty: '150cc', laps: 1, trackId: 'test', skipCountdown: true }));
    await expect(page.locator('canvas.hud-minimap')).toBeVisible();
    await expect(page.locator('.hud-record')).toContainText('--:--.---');
    await driveOneLap(page);
    await expect(page.locator('.overlay.results')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.results-records')).toContainText('Meilleur tour');
    await expect(page.locator('.results-records')).toContainText('RECORD');
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('elysee-kart.records.v1') ?? 'null'));
    expect(stored.version).toBe(1);
    const lap = stored.entries['test|150cc|lap'];
    const tot = stored.entries['test|150cc|total|1'];
    expect(lap).toHaveLength(1);
    expect(tot).toHaveLength(1);
    expect(lap[0].characterId).toBe('merkel');
    expect(lap[0].time).toBeGreaterThan(0);
    // les bots ne comptent jamais : uniquement le pilote du joueur
    const ids = Object.values(stored.entries as Record<string, { characterId: string }[]>).flat().map((e) => e.characterId);
    expect(new Set(ids)).toEqual(new Set(['merkel']));
    await page.screenshot({ path: 'test-results/records-results.png' });

    // ── Rechargement : écran circuit ──
    await page.reload();
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
    await page.evaluate(() => {
      localStorage.setItem('elysee-kart.difficulty', '150cc');
      localStorage.setItem('elysee-kart.laps', '1');
    });
    await page.reload();
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
    await page.evaluate(() => window.__game!.game.menus.show('track'));
    const card = page.locator('.track-card').first();
    await expect(card.locator('.track-rec')).toContainText('Tour :');
    const shown = await card.locator('.track-rec').innerText();
    expect(shown).toMatch(/\d\d:\d\d\.\d\d\d/);
    await page.screenshot({ path: 'test-results/records-track.png' });

    // ── Écran Records depuis le titre ──
    await page.evaluate(() => window.__game!.game.menus.show('title'));
    await openFeature(page, 'records');
    await expect(page.locator('.overlay.records')).toBeVisible();
    await expect(page.locator('.records-body')).toContainText('Meilleur tour');
    await expect(page.locator('.records-body')).toContainText('Merkel');
    await page.screenshot({ path: 'test-results/records-screen.png' });

    // ── Effacer avec confirmation ──
    await page.locator('.rec-clear').click();
    await expect(page.locator('.rec-confirm')).toBeVisible();
    await page.locator('.rec-yes').click();
    await expect(page.locator('.records-body')).not.toContainText('Merkel');
    expect(await page.evaluate(() => localStorage.getItem('elysee-kart.records.v1'))).toBeNull();
    expect(errors).toEqual([]);
  });

  test('minimap : médaillons dessinés à ≤ 30 Hz, coût faible', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', skipCountdown: true }));
    await page.waitForTimeout(300);
    const a = await page.evaluate(() => ({ n: window.__game!.game.minimap.drawCount, t: performance.now() }));
    await page.waitForTimeout(2000);
    const b = await page.evaluate(() => ({ n: window.__game!.game.minimap.drawCount, t: performance.now(), ms: window.__game!.minimap.ms }));
    const hz = ((b.n - a.n) * 1000) / (b.t - a.t);
    console.log('[records] minimap Hz', hz.toFixed(1), 'ms', b.ms.toFixed(3));
    expect(hz).toBeGreaterThan(5);
    expect(hz).toBeLessThanOrEqual(31);
    await page.locator('canvas.hud-minimap').screenshot({ path: 'test-results/minimap-heads.png' });
    expect(errors).toEqual([]);
  });
});
