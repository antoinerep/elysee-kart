/**
 * Écran partagé 2 joueurs (agent-engine-dev) : menu 1/2 joueurs, pilotes J1 ≠ J2, deux viewports,
 * contrôle indépendant au clavier (ZQSD vs flèches), HUD par moitié, course 1 tour complète, FPS / draw calls.
 */
import { test, expect, type Page } from '@playwright/test';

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
  test('menu : 2 joueurs → J1 puis J2 (pilotes différents) → course à 2 viewports', async ({ page }) => {
    const errors = await load(page);
    await expect(page.locator('.overlay.title .menu-btn', { hasText: '2 joueurs' })).toHaveCount(1);
    // Flèches jusqu'au bouton « 2 joueurs » (la rangée du titre s'enrichit au fil des versions)
    for (let i = 0; i < 8; i++) {
      if (((await page.locator('.overlay.title .menu-btn.selected').textContent()) ?? '').includes('2 joueurs')) break;
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(120); // la file de menu est traitée à la frame suivante
    }
    await expect(page.locator('.overlay.title .menu-btn.selected')).toContainText('2 joueurs');
    await page.keyboard.press('Enter');
    await expect(page.locator('.overlay.menu:not(.hidden) h2')).toContainText('Joueur 1');
    await expect(page.locator('.char-keys')).toContainText('Espace');
    await page.keyboard.press('Enter'); // J1 = pilote surligné (Philippe)
    await expect(page.locator('.overlay.menu:not(.hidden) h2')).toContainText('Joueur 2');
    await expect(page.locator('.char-card.taken')).toHaveCount(1);
    await expect(page.locator('.char-keys')).toContainText('Shift droit');
    // J2 ne peut pas reprendre le pilote de J1
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    await expect(page.locator('.overlay.menu:not(.hidden) h2')).toContainText('Joueur 2');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter'); // J2 = Attal
    await expect(page.locator('.track-card')).toHaveCount(7);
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
    expect(st.players[0].id).not.toBe(st.players[1].id);
    expect(st.players[0].vp.y).toBeGreaterThan(st.players[1].vp.y); // J1 en haut
    await expect(page.locator('.hud-race[data-player="1"]')).toBeVisible();
    await expect(page.locator('.hud-race[data-player="2"]')).toBeVisible();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: 'test-results/split-start.png' });
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('contrôle indépendant au clavier (ZQSD = J1, flèches = J2), HUD par joueur, FPS / draw calls', async ({ page }) => {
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
    // J2 seul accélère (flèche haut) et J1 ralentit
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(1500);
    sp = await page.evaluate(() => window.__game!.players.map((p) => p.kart.speed));
    console.log('[split] ↑ :', sp);
    expect(sp[1]).toBeGreaterThan(8);
    // Braquage de J2 (flèche gauche) sans effet sur J1
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(300);
    const steer = await page.evaluate(() => window.__game!.players.map((p) => p.racer.input.steer));
    expect(steer[1]).toBe(-1);
    expect(steer[0]).toBe(0);
    await page.keyboard.up('ArrowLeft');
    await page.keyboard.up('ArrowUp');
    // Objet de J2 (Option droite) : J1 garde le sien
    await page.evaluate(() => {
      window.__game!.giveItem(0, 'bouclier');
      window.__game!.giveItem(1, 'bouclier');
    });
    await expect(page.locator('.hud-race[data-player="2"] .hud-item-name')).toContainText('Bouclier');
    await page.keyboard.down('AltRight');
    await page.waitForTimeout(150);
    await page.keyboard.up('AltRight');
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
