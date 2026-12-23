/**
 * Tutoriel interactif (agent-engine-dev) : proposition de 1re visite, bandeau de consigne en haut (hors zone de
 * vision protégée), étapes validées par l'action réelle (input virtuel / giveItem), « Passer » (Tab, bouton,
 * pause), mini-course contre 3 bots lents, écran de fin sans erreur et hors records.
 */
import { test, expect, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

async function load(page: Page, query = ''): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/' + query);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  return errors;
}

const step = (page: Page) => page.evaluate(() => window.__game!.tutorial.step);
async function waitStep(page: Page, id: string, timeout = 8000): Promise<void> {
  await page.waitForFunction((s) => window.__game!.tutorial.step === s, id, { timeout });
}

test.describe('Tutoriel interactif', () => {
  test('proposition 1re visite → étapes validées / passées → écran de fin', async ({ page }) => {
    const errors = await load(page, '?tutoprompt=1');
    // Proposition non bloquante : « Jouer » reste le 1er bouton du titre.
    const prompt = page.locator('.overlay.title .title-tuto');
    await expect(prompt).toBeVisible();
    await expect(prompt).toContainText('Première fois');
    await expect(page.locator('.overlay.title .menu-btn').first()).toContainText('Jouer');
    await expect(page.locator('.title-replay')).toBeHidden(); // un seul des deux : tutoriel ou « Rejouer »
    await prompt.locator('.tuto-yes').click();

    await expect.poll(() => page.evaluate(() => window.__game!.tutorial.active)).toBe(true);
    expect(await step(page)).toBe('drive');
    expect(await page.evaluate(() => localStorage.getItem('elysee-kart.tutorial.v1'))).toBe('started');
    // Circuit d'essai, seul, hors records.
    const info = await page.evaluate(() => ({ track: window.__game!.game.trackId, racers: window.__game!.racers.length, rec: window.__game!.game.recordSession }));
    expect(info).toEqual({ track: 'test', racers: 1, rec: null });

    // Bandeau en haut, au-dessus de la zone protégée (20 % de 720 px), touches du joueur.
    const banner = page.locator('.tuto-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Accélérer');
    await expect(banner.locator('kbd').first()).toBeVisible();
    const box = await banner.boundingBox();
    expect(box!.y + box!.height).toBeLessThan(720 * 0.2);
    await expect(page.locator('.hud-race[data-player="1"] .hud-timer')).toBeHidden();

    // 1. Accélérer + tourner (action réelle via l'input virtuel).
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1, steer: 0.5 }));
    await expect(banner).toHaveClass(/praise/, { timeout: 8000 });
    await waitStep(page, 'drift');
    await page.waitForTimeout(1600);
    await page.screenshot({ path: 'test-results/tutorial-banner.png' });

    // 2. Drift maintenu.
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1, steer: 1, drift: true }));
    await waitStep(page, 'charge', 10_000);
    // Le drift tenu peut déjà avoir validé « charge » : seules les deux premières étapes sont imposées.
    expect(await page.evaluate(() => window.__game!.tutorial.results)).toMatchObject({ drive: 'done', drift: 'done' });
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));

    // 3. « Passer » : touche Tab, bouton, puis option de la pause (l'index d'étape avance à chaque fois ; le kart,
    // gaz à fond, peut aussi valider une étape au passage — ex. un pad de boost —, d'où les comparaisons ≥).
    await page.evaluate(() => window.__game!.setVirtualInput({}));
    const idx = () => page.evaluate(() => (window.__game!.tutorial.phase === 'step' ? window.__game!.tutorial.index : -1));
    await expect.poll(idx).toBeGreaterThanOrEqual(2);
    let i0 = await idx();
    await page.keyboard.press('Tab');
    await expect.poll(idx).toBeGreaterThan(i0);
    i0 = await idx();
    await banner.locator('.tuto-skip').click();
    await expect.poll(idx).toBeGreaterThan(i0);
    i0 = await idx();
    await page.keyboard.press('Escape');
    await expect(page.locator('.pause-opt.pause-tuto-skip')).toBeVisible();
    await page.locator('.pause-opt.pause-tuto-skip').click();
    await expect.poll(idx).toBeGreaterThan(i0);
    expect(await page.evaluate(() => window.__game!.game.paused)).toBe(false);
    await page.evaluate(() => {
      const g = window.__game!;
      for (let k = 0; k < 10 && !(g.tutorial.step === 'box' && g.tutorial.phase === 'step'); k++) g.tutorial.skip();
    });
    await waitStep(page, 'box');

    // 4. Boîte (giveItem) puis objet utilisé.
    await page.evaluate(() => window.__game!.giveItem(0, 'coalition'));
    await waitStep(page, 'item');
    await page.evaluate(() => window.__game!.forceUse(0, 'item'));
    await waitStep(page, 'signature');
    // Jauge remplie artificiellement par le tutoriel.
    expect(await page.evaluate(() => window.__game!.racers[0].signatureCharge)).toBe(1);
    await page.evaluate(() => window.__game!.forceUse(0, 'signature'));
    await waitStep(page, 'reset');
    // 5. Se replacer (R).
    await page.keyboard.press('KeyR');
    await waitStep(page, 'race');

    // 6. Mini-course : 1 tour contre 3 bots lents, avec feux.
    const race = await page.evaluate(() => {
      const r = window.__game!.race;
      return { racers: r.racers.length, laps: r.laps, botMult: r.botSpeedMult, phase: r.phase, practice: window.__game!.tutorial.practice };
    });
    expect(race).toEqual({ racers: 4, laps: 1, botMult: expect.any(Number), phase: 'countdown', practice: false });
    expect(race.botMult).toBeLessThan(1);
    await expect(page.locator('.hud-race[data-player="1"] .hud-timer')).toBeVisible();
    await page.evaluate(() => window.__game!.tutorial.skip());

    // Écran de fin : récap + « Jouer maintenant », pas de tableau final de course.
    const end = page.locator('.tuto-end');
    await expect(end).toBeVisible();
    await expect(end).toContainText('Tutoriel terminé');
    await expect(end.locator('.tuto-recap li')).toHaveCount(12);
    const results = await page.evaluate(() => window.__game!.tutorial.results);
    for (const id of ['drive', 'drift', 'box', 'item', 'signature', 'reset']) expect(results[id]).toBe('done');
    expect(results.race).toBe('skipped');
    await expect(end.locator('.tuto-recap li.done')).toHaveCount(Object.values(results).filter((v) => v === 'done').length);
    await expect(banner).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('elysee-kart.tutorial.v1'))).toBe('done');
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.__game!.game.hud.resultsOpen)).toBe(false);
    await page.screenshot({ path: 'test-results/tutorial-end.png' });
    await end.locator('.tuto-play').click();
    expect(await page.evaluate(() => ({ active: window.__game!.tutorial.active, mode: window.__game!.game.mode, screen: window.__game!.game.menus.screen }))).toEqual({
      active: false,
      mode: 'menu',
      screen: 'character',
    });
    // Plus de proposition à la visite suivante.
    await page.reload();
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
    expect(await page.evaluate(() => window.location.search)).toBe('?tutoprompt=1');
    await expect(page.locator('.overlay.title .title-tuto')).toBeHidden();
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('bouton « Tutoriel » du titre ; « Plus tard » mémorisé ; pas de proposition sous automatisation', async ({ page }) => {
    const errors = await load(page);
    await expect(page.locator('.overlay.title .title-tuto')).toBeHidden();
    await page.goto('/?tutoprompt=1');
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
    await page.locator('.overlay.title .title-tuto .tuto-later').click();
    await expect(page.locator('.overlay.title .title-tuto')).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('elysee-kart.tutorial.v1'))).toBe('later');
    await expect(page.locator('.overlay.title')).toBeVisible();
    await openFeature(page, 'tutorial');
    await expect.poll(() => page.evaluate(() => window.__game!.tutorial.step)).toBe('drive');
    // Pause → Quitter la course : le tutoriel s'arrête proprement.
    await page.keyboard.press('Escape');
    await page.locator('.pause .menu-btn', { hasText: 'Quitter la course' }).first().click();
    await expect.poll(() => page.evaluate(() => window.__game!.tutorial.active)).toBe(false);
    await expect(page.locator('.tuto-banner')).toBeHidden();
    expect(errors, errors.join('\n')).toEqual([]);
  });
});
