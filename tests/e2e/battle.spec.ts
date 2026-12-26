/**
 * Mode Bataille « Débat télévisé » (agent-engine-dev) : menu Bataille → pilote → manche dans l'arène Plateau TV,
 * ballons crevés via `window.__game.battleHit`, élimination, caméra spectateur, vainqueur + « Résultats du débat »,
 * aucune erreur console, draw calls < 150 ; écran partagé 2J.
 */
import { test, expect, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

async function load(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  return errors;
}

test.describe('Mode Bataille « Débat télévisé »', () => {
  test('menu Bataille → pilote → manche ; hits forcés → éliminations → vainqueur et résultats', async ({ page }) => {
    const errors = await load(page);
    await openFeature(page, 'battle');
    await expect(page.locator('.overlay.battle-setup')).toBeVisible();
    await page.locator('.battle-go').click();
    await expect(page.locator('.overlay.menu:not(.hidden) h2')).toContainText('pilote');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__game!.game.mode === 'race' && window.__game!.battle !== null, null, { timeout: 15_000 });
    let st = await page.evaluate(() => ({ b: window.__game!.battle!, track: window.__game!.track.name, n: window.__game!.racers.length }));
    expect(st.n).toBe(8);
    expect(st.track).toContain('Plateau TV');
    expect(st.b.balloons).toEqual([3, 3, 3, 3, 3, 3, 3, 3]);
    await expect(page.locator('.battle-hud')).toBeVisible();
    await expect(page.locator('.battle-row')).toHaveCount(8);
    await expect(page.locator('.hud-pos')).toBeHidden();

    // Laisse passer le compte à rebours, puis mesure perf + draw calls en pleine bataille
    await page.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 10_000 });
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1, steer: 0.3 }));
    await page.waitForTimeout(2500);
    const perf = await page.evaluate(() => ({ dc: window.__game!.stats.drawCalls, fps: window.__game!.stats.fps }));
    console.log('[bataille] draw calls / fps :', perf);
    expect(perf.dc).toBeLessThan(150);
    await page.screenshot({ path: 'test-results/battle-arena.png' });

    // Un ballon crevé (joueur) puis élimination d'un bot (les bots ont pu déjà se toucher : mesures relatives)
    const before = await page.evaluate(() => window.__game!.battle!);
    await page.evaluate(() => window.__game!.battleHit(0, 3));
    st = await page.evaluate(() => ({ b: window.__game!.battle!, track: '', n: 0 }));
    expect(st.b.balloons[0]).toBe(before.balloons[0] - 1);
    expect(st.b.hitsDealt[3]).toBe(before.hitsDealt[3] + 1);
    await page.evaluate(() => {
      for (let i = 0; i < 3; i++) window.__game!.battleHit(5, 0); // ≤ 3 ballons : toujours éliminé
    });
    await page.waitForTimeout(300);
    st = await page.evaluate(() => ({ b: window.__game!.battle!, track: '', n: 0 }));
    expect(st.b.eliminated[5]).toBe(true);
    expect(st.b.banners.some((t) => t.includes('éliminé'))).toBe(true);
    expect(await page.locator('.battle-row.out').count()).toBeGreaterThanOrEqual(1);
    expect(await page.evaluate(() => window.__game!.game.kartOpacity(5))).toBeLessThan(0.5);

    // Joueur éliminé → caméra spectateur sur un kart encore en jeu
    await page.evaluate(() => {
      for (let i = 0; i < 3; i++) window.__game!.battleHit(0, 2);
    });
    await page.waitForTimeout(400);
    const spec = await page.evaluate(() => window.__game!.battle!);
    expect(spec.eliminated[0]).toBe(true);
    expect(spec.follow[0]).not.toBe(0);
    expect(spec.eliminated[spec.follow[0]]).toBe(false);
    await expect(page.locator('.battle-spectator')).toBeVisible();
    await page.screenshot({ path: 'test-results/battle-spectator.png' });

    // On élimine tout le monde sauf un → vainqueur + écran « Résultats du débat »
    await page.evaluate(() => {
      const b = window.__game!.battle!;
      const alive = b.eliminated.map((e, i) => (e ? -1 : i)).filter((i) => i >= 0);
      for (const id of alive.slice(1)) for (let k = 0; k < 3; k++) window.__game!.battleHit(id, alive[0]);
    });
    await page.waitForFunction(() => window.__game!.battle!.phase === 'over', null, { timeout: 5000 });
    await page.waitForFunction(() => window.__game!.battle!.resultsOpen, null, { timeout: 8000 });
    const end = await page.evaluate(() => window.__game!.battle!);
    console.log('[bataille] vainqueur :', end.winner, 'ordre :', end.order);
    expect(end.winnerId).toBeGreaterThanOrEqual(0);
    expect(end.winner).not.toBe('');
    expect(end.order[0]).toBe(end.winnerId);
    await expect(page.locator('.battle-results h1')).toContainText('Résultats du débat');
    await expect(page.locator('.battle-results tbody tr')).toHaveCount(8);
    await page.screenshot({ path: 'test-results/battle-results.png' });

    // Rejouer relance une bataille ; Menu revient aux menus (arène quittée)
    await page.waitForTimeout(1100); // écran de fin : rien ne se valide tout de suite
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__game!.battle !== null && window.__game!.battle.phase === 'main' && !window.__game!.battle.resultsOpen, null, { timeout: 8000 });
    await page.evaluate(() => window.__game!.game.toMenu());
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => ({ battle: window.__game!.battle, track: window.__game!.track.name }));
    expect(after.battle).toBeNull();
    expect(after.track).not.toContain('Plateau TV');
    await expect(page.locator('.battle-hud')).toHaveCount(0);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('chrono écoulé avec égalité → mort subite ; écran partagé 2J', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.startRace({ mode: 'battle', characterId: 'macron', characterId2: 'lepen', players: 2, skipCountdown: true }));
    await page.waitForTimeout(500);
    const s0 = await page.evaluate(() => ({ layout: window.__game!.split.layout, b: window.__game!.battle!, dc: window.__game!.split.drawCalls }));
    expect(s0.layout).not.toBe('none');
    expect(s0.b.balloons).toHaveLength(8);
    // Égalité à 3 ballons entre 0 et 1, les autres à 2 → mort subite à la fin du temps
    await page.evaluate(() => {
      for (let i = 2; i < 8; i++) window.__game!.battleHit(i, 0);
      window.__game!.battleSkipTime(200);
    });
    await page.waitForFunction(() => window.__game!.battle!.phase === 'suddenDeath', null, { timeout: 5000 });
    await expect(page.locator('.battle-clock.sudden')).toBeVisible();
    const sd = await page.evaluate(() => window.__game!.battle!);
    expect(sd.balloons[0]).toBe(1);
    expect(sd.balloons[1]).toBe(1);
    expect(sd.alive).toBe(2);
    await page.evaluate(() => window.__game!.battleHit(1, 0));
    await page.waitForFunction(() => window.__game!.battle!.phase === 'over', null, { timeout: 5000 });
    expect(await page.evaluate(() => window.__game!.battle!.winnerId)).toBe(0);
    await page.screenshot({ path: 'test-results/battle-split.png' });
    expect(errors, errors.join('\n')).toEqual([]);
  });
});
