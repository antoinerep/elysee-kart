/**
 * Écran partagé 2 joueurs (agent-engine-dev) : menu 1/2 joueurs, pilotes J1 ≠ J2, deux viewports,
 * contrôle indépendant au clavier (ZQSD vs IJKL, préréglage par défaut), HUD par moitié, course 1 tour complète, FPS / draw calls.
 */
import { test, expect, type Page } from '@playwright/test';
import { openFeatureByKeys } from './helpers/menu';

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

test.describe('Écran partagé 2 joueurs', () => {
  test('menu : 2 joueurs choisissent en même temps, chacun avec ses touches → course à 2 viewports', async ({ page }) => {
    const errors = await load(page);
    await openFeatureByKeys(page, 'duo'); // À plusieurs → « 2 joueurs sur cet écran »
    const [s1, s2] = [page.getByTestId('duo-sheet-1'), page.getByTestId('duo-sheet-2')];
    const at = () => page.evaluate(() => [1, 2].map((p) => document.querySelector<HTMLElement>(`.cur-p${p}`)?.dataset.char));
    await expect(s1).toContainText('Joueur 1 en haut');
    await expect(s1.locator('.duo-keys')).toContainText('Espace');
    await expect(s2.locator('.duo-keys')).toContainText('IJKL'); // J2 : préréglage « IJKL » par défaut
    const [a, b] = await at();
    expect(a).not.toBe(b);
    // Chacun son curseur ; les deux sur la même carte, deux étiquettes.
    await page.keyboard.press('KeyJ');
    await expect.poll(at).toEqual([a, a]);
    await expect(page.locator('.cur-p1 .duo-tag')).toHaveText(['J1', 'J2']);
    // J1 valide (Espace) : J2 ne peut plus prendre ce pilote, même avec sa touche.
    await page.keyboard.press('Space');
    await expect(s1.locator('.duo-state')).toContainText('Prêt');
    await expect(s2.locator('.duo-state')).toHaveText('Pris par J1');
    await page.keyboard.press('Semicolon');
    await expect(s2.locator('.duo-state')).toHaveText('Pris par J1');
    await page.keyboard.press('KeyD'); // prêt : son curseur ne bouge plus
    await page.keyboard.press('ArrowRight'); // flèches de secours : au joueur pas prêt
    await expect.poll(at).toEqual([a, b]);
    // Changer d'avis : la même touche, ou Échap.
    await page.keyboard.press('Space');
    await expect(s1).not.toHaveClass(/ready/);
    await page.keyboard.press('Space');
    await page.keyboard.press('Escape');
    await expect(s1).not.toHaveClass(/ready/);
    await page.keyboard.press('Space');
    await page.keyboard.press('Semicolon');
    await expect(s2).toHaveClass(/ready/);
    await page.waitForFunction(() => window.__game!.game.menus.screen === 'track'); // tout seul
    await expect(page.locator('.track-card').first()).toBeVisible();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__game!.game.mode === 'race', null, { timeout: 15_000 });
    const st = await page.evaluate(() => ({
      layout: window.__game!.split.layout,
      players: window.__game!.players.map((p) => ({ id: p.racer.character.id, human: p.racer.isPlayer, vp: p.viewport })),
      n: window.__game!.racers.length,
      humans: window.__game!.race.humanIds,
    }));
    console.log('[split] départ :', JSON.stringify(st));
    expect(st.layout).toBe('horizontal');
    expect(st.n).toBe(8);
    expect(st.humans).toEqual([0, 1]);
    expect(st.players).toHaveLength(2);
    expect(st.players.map((p) => p.id)).toEqual([a, b]);
    expect(st.players[0].vp.y).toBeGreaterThan(st.players[1].vp.y); // J1 en haut
    await expect(page.locator('.hud-race[data-player="1"]')).toBeVisible();
    await expect(page.locator('.hud-race[data-player="2"]')).toBeVisible();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: 'test-results/split-start.png' });
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('contrôle indépendant au clavier (ZQSD = J1, IJKL = J2), HUD par joueur, FPS / draw calls', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', characterId2: 'lepen', players: 2, skipCountdown: true, trackId: 'test', laps: 1, bots: 0 }));
    await page.waitForTimeout(300);
    // J1 seul accélère (W physique = Z en AZERTY)
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(1500);
    let sp = await page.evaluate(() => window.__game!.players.map((p) => p.kart.speed));
    console.log('[split] W :', sp);
    expect(sp[0]).toBeGreaterThan(8);
    expect(Math.abs(sp[1])).toBeLessThan(1);
    await page.keyboard.up('KeyW');
    // J2 seul accélère (I) et J1 ralentit
    await page.keyboard.down('KeyI');
    await page.waitForTimeout(1500);
    sp = await page.evaluate(() => window.__game!.players.map((p) => p.kart.speed));
    console.log('[split] I :', sp);
    expect(sp[1]).toBeGreaterThan(8);
    // Braquage de J2 (J) sans effet sur J1
    await page.keyboard.down('KeyJ');
    await page.waitForTimeout(300);
    const steer = await page.evaluate(() => window.__game!.players.map((p) => p.racer.input.steer));
    expect(steer[1]).toBe(-1);
    expect(steer[0]).toBe(0);
    await page.keyboard.up('KeyJ');
    await page.keyboard.up('KeyI');
    // Objet de J2 (U) : J1 garde le sien
    await page.evaluate(() => {
      window.__game!.giveItem(0, 'bouclier');
      window.__game!.giveItem(1, 'bouclier');
    });
    await expect(page.locator('.hud-race[data-player="2"] .hud-item-name')).toContainText('Bouclier');
    await page.keyboard.down('KeyU');
    await page.waitForTimeout(150);
    await page.keyboard.up('KeyU');
    await expect.poll(() => page.evaluate(() => window.__game!.racers[1].item)).toBeNull();
    expect(await page.evaluate(() => window.__game!.racers[0].item)).toBe('bouclier');
    // HUD par joueur : vitesse de chaque moitié
    const hudSpeeds = await page.evaluate(() =>
      [...document.querySelectorAll('.hud-race .hud-speed-num')].map((e) => Number(e.textContent)),
    );
    expect(hudSpeeds).toHaveLength(2);
    // Pause commune
    await page.keyboard.press('Escape');
    await expect(page.locator('.overlay.pause')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.overlay.pause')).toBeHidden();
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('course 1 tour complète à 2 : arrivée des deux joueurs, classement final J1/J2, retour au solo', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await load(page);
    await page.evaluate(() => {
      const g = window.__game!;
      g.startRace({ characterId: 'philippe', characterId2: 'merkel', players: 2, skipCountdown: true, trackId: 'test', laps: 1 });
      // Les deux humains confiés à l'IA pour boucler le tour de façon fiable.
      g.race.setAutopilot(0, true);
      g.race.setAutopilot(1, true);
    });
    // Perf en course à 8 (2 viewports) : 2,5 s de mesure
    await page.waitForTimeout(2500);
    const perf = await page.evaluate(() => ({ fps: window.__game!.stats.fps, dc: window.__game!.stats.drawCalls, split: window.__game!.split, pass: (window.__game!.game as unknown as { split: { passCalls: number[] } }).split.passCalls }));
    console.log('[split] perf :', JSON.stringify(perf));
    expect(perf.dc).toBeLessThan(220);
    expect(perf.fps).toBeGreaterThan(20); // headless : borne lâche, mesure affichée ci-dessus
    await page.screenshot({ path: 'test-results/split-race.png' });
    await page.waitForFunction(() => window.__game!.racers[0].finished && window.__game!.racers[1].finished, null, { timeout: 150_000, polling: 500 });
    await expect(page.locator('.overlay.results:not(.battle-results)')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.results-table tr.me')).toHaveCount(2);
    await expect(page.locator('.results-table .ptag.p1')).toHaveCount(1);
    await expect(page.locator('.results-table .ptag.p2')).toHaveCount(1);
    await page.screenshot({ path: 'test-results/split-results.png' });
    await page.locator('.overlay.results:not(.hidden) .menu-btn', { hasText: /^Menu$/ }).last().click();
    await page.waitForFunction(() => window.__game!.game.mode === 'menu');
    const st = await page.evaluate(() => ({ layout: window.__game!.split.layout, n: document.querySelectorAll('.hud-race').length }));
    expect(st.layout).toBe('none');
    expect(st.n).toBe(1);
    expect(errors, errors.join('\n')).toEqual([]);
  });
});
