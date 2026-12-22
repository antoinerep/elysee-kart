/**
 * Sens inverse (alerte en haut de l'écran, hors zone de vision protégée) et écran « Commandes »
 * (préréglages J2, réattribution, conflit, sauvegarde) — agent-engine-dev.
 */
import { test, expect, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

async function load(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(() => localStorage.removeItem('elysee-kart.keys.v1'));
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  return errors;
}

/** Fait faire demi-tour au kart `id` (cap et vitesse inversés). */
async function uTurn(page: Page, id: number): Promise<void> {
  await page.evaluate((i) => {
    const k = window.__game!.race.karts[i];
    k.yaw += Math.PI;
    k.prevYaw = k.yaw;
    k.velocity.multiplyScalar(-1);
  }, id);
}

test.describe('Sens inverse', () => {
  test('demi-tour → « SENS INVERSE » en haut, flèche ; repartir dans le bon sens → disparaît', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', skipCountdown: true, trackId: 'test', laps: 3, bots: 0 }));
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(1200);
    const ww = page.locator('.hud-race[data-player="1"] .hud-wrongway');
    await expect(ww).toBeHidden();
    await uTurn(page, 0);
    await expect(ww).toBeVisible({ timeout: 3000 });
    await expect(ww).toContainText('SENS INVERSE');
    expect(await page.evaluate(() => window.__game!.race.isWrongWay(0))).toBe(true);
    // En haut, au-dessus de la zone de vision protégée (20 % de la hauteur)
    const box = await ww.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeLessThan(720 * 0.2);
    await page.screenshot({ path: 'test-results/wrongway.png' });
    // Astuce « se replacer » après WRONG_WAY_TIP_TIME s
    await page.evaluate(() => {
      // kart maintenu à contresens : vitesse entretenue sans attendre 4 s réelles de conduite
      const k = window.__game!.race.karts[0];
      k.velocity.setLength(Math.max(8, k.velocity.length()));
    });
    await expect(ww.locator('.ww-tip')).toBeVisible({ timeout: 6000 });
    await expect(ww.locator('.ww-tip')).toContainText('se replacer');
    // Demi-tour dans le bon sens
    await uTurn(page, 0);
    await expect(ww).toBeHidden({ timeout: 3000 });
    await page.keyboard.up('KeyW');
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('écran partagé : l’alerte s’affiche dans la moitié du joueur concerné seulement', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', characterId2: 'lepen', players: 2, skipCountdown: true, trackId: 'test', laps: 3, bots: 0 }));
    await page.keyboard.down('KeyI'); // J2 accélère (préréglage IJKL)
    await page.waitForTimeout(1200);
    await uTurn(page, 1);
    await expect(page.locator('.hud-race[data-player="2"] .hud-wrongway')).toBeVisible({ timeout: 3000 });
    await expect(page.locator('.hud-race[data-player="1"] .hud-wrongway')).toBeHidden();
    const box = await page.locator('.hud-race[data-player="2"] .hud-wrongway').boundingBox();
    // moitié basse (360..720) : sous 20 % de cette vue
    expect(box!.y + box!.height).toBeLessThan(360 + 360 * 0.2);
    await page.keyboard.up('KeyI');
    expect(errors, errors.join('\n')).toEqual([]);
  });
});

test.describe('Commandes à 2 joueurs', () => {
  test('préréglage IJKL par défaut : J1 (ZQSD + A objet) et J2 (IJKL + U objet) indépendants', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', characterId2: 'lepen', players: 2, skipCountdown: true, trackId: 'test', laps: 1, bots: 0 }));
    await page.waitForTimeout(300);
    await page.keyboard.down('KeyI');
    await page.keyboard.down('KeyJ');
    await page.waitForTimeout(1200);
    let st = await page.evaluate(() => window.__game!.players.map((p) => ({ sp: p.kart.speed, steer: p.racer.input.steer, gas: p.racer.input.throttle })));
    expect(st[1].sp).toBeGreaterThan(6);
    expect(st[1].steer).toBe(-1);
    expect(st[0].gas).toBe(0); // J1 n'accélère pas (sa vitesse peut venir d'un choc avec J2)
    expect(st[0].steer).toBe(0);
    await page.keyboard.up('KeyJ');
    await page.keyboard.up('KeyI');
    await page.keyboard.down('KeyW');
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(1200);
    st = await page.evaluate(() => window.__game!.players.map((p) => ({ sp: p.kart.speed, steer: p.racer.input.steer, gas: p.racer.input.throttle })));
    expect(st[0].sp).toBeGreaterThan(6);
    expect(st[0].steer).toBe(1);
    expect(st[1].steer).toBe(0);
    expect(st[1].gas).toBe(0);
    await page.keyboard.up('KeyD');
    await page.keyboard.up('KeyW');
    // Objets : U = J2, A (KeyQ physique) = J1
    await page.evaluate(() => {
      window.__game!.giveItem(0, 'bouclier');
      window.__game!.giveItem(1, 'bouclier');
    });
    await page.keyboard.down('KeyU');
    await page.waitForTimeout(150);
    await page.keyboard.up('KeyU');
    await expect.poll(() => page.evaluate(() => window.__game!.racers[1].item)).toBeNull();
    expect(await page.evaluate(() => window.__game!.racers[0].item)).toBe('bouclier');
    await page.keyboard.down('KeyQ');
    await page.waitForTimeout(150);
    await page.keyboard.up('KeyQ');
    await expect.poll(() => page.evaluate(() => window.__game!.racers[0].item)).toBeNull();
    // Aide H : touches réellement attribuées
    await page.keyboard.press('KeyH');
    await expect(page.locator('.hud-help-split')).toBeVisible();
    await expect(page.locator('.hud-help-split')).toContainText('IJKL');
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('écran Commandes (titre) : préréglage flèches, réattribution, conflit, sauvegarde', async ({ page }) => {
    const errors = await load(page);
    await openFeature(page, 'keys');
    const scr = page.locator('.controls-screen');
    await expect(scr).toBeVisible();
    await expect(scr.locator('.kb-key.p1')).not.toHaveCount(0);
    await expect(scr.locator('.kb-key.p2')).not.toHaveCount(0);
    // Préréglage « J2 aux flèches »
    await scr.locator('.ctl-preset[data-preset="arrows"]').click();
    await expect(scr.locator('.kb-key[data-code="ArrowUp"]')).toHaveClass(/p2/);
    // Réattribution : drift de J1 → T
    await scr.locator('.ctl-cell[data-player="0"][data-action="drift"]').click();
    await expect(scr.locator('.ctl-cell.listening')).toHaveCount(1);
    await page.keyboard.press('KeyT');
    await expect(scr.locator('.kb-key[data-code="KeyT"]')).toHaveClass(/p1/);
    // Touche réservée refusée
    await scr.locator('.ctl-cell[data-player="0"][data-action="item"]').click();
    await page.keyboard.press('KeyP');
    await expect(scr.locator('.controls-msg')).toContainText('refusée');
    // Conflit : objet de J1 ← flèche haut (J2) → signalé, J2 garde une touche
    await page.keyboard.press('ArrowUp');
    await expect(scr.locator('.controls-msg')).toContainText('Conflit');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('elysee-kart.keys.v1') ?? '{}'));
    expect(saved.preset).toBe('arrows');
    expect(saved.p1.drift).toEqual(['KeyT']);
    expect(saved.p1.item).toEqual(['ArrowUp']);
    expect(saved.p2.up.length).toBeGreaterThan(0);
    expect(saved.p2.up).not.toContain('ArrowUp');
    // Par défaut
    await scr.locator('.ctl-default').click();
    await page.keyboard.press('Escape');
    await expect(scr).toBeHidden();
    const def = await page.evaluate(() => JSON.parse(localStorage.getItem('elysee-kart.keys.v1') ?? '{}'));
    expect(def.p1.drift).toEqual(['Space']);
    expect(def.p2.up).toEqual(['ArrowUp']); // défaut du préréglage choisi (flèches)
    // J2 aux flèches en course
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', characterId2: 'lepen', players: 2, skipCountdown: true, trackId: 'test', laps: 1, bots: 0 }));
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(1200);
    const sp = await page.evaluate(() => window.__game!.players.map((p) => p.kart.speed));
    expect(sp[1]).toBeGreaterThan(6);
    expect(Math.abs(sp[0])).toBeLessThan(1);
    await page.keyboard.up('ArrowUp');
    expect(errors, errors.join('\n')).toEqual([]);
  });
});
