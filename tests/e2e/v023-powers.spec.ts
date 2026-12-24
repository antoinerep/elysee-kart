/**
 * v0.2.3 (agent-engine-dev) — retours PO : mode 1 tour, lisibilité des pouvoirs (bandeaux d'action et de
 * conséquence, icônes d'état, télégraphe, fiche « Pouvoir », écran « Pouvoirs », journal, sous-titres).
 */
import { test, expect, type Page, type ConsoleMessage } from '@playwright/test';
import { openFeatureByKeys, selectedEntry } from './helpers/menu';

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

async function installAutopilot(page: Page): Promise<void> {
  await page.evaluate(() => {
    const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
    const tick = (): void => {
      const g = window.__game!;
      if (g.started && g.race && !g.racers[0].finished) {
        const k = g.kart;
        const p = g.track.project(k.position);
        const tgt = g.track.centerline.getPointAt((p.t + 0.012) % 1);
        const err = wrap(Math.atan2(tgt.x - k.position.x, tgt.z - k.position.z) - k.yaw);
        g.setVirtualInput({ throttle: 1, steer: Math.max(-1, Math.min(1, -err * 2.5)), brake: Math.abs(err) > 1.2 ? 0.5 : 0 });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

test.describe('v0.2.3 — mode 1 tour', () => {
  test('menu « Tours : 1 » persisté, HUD 1/1, course complète jusqu’au classement', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await load(page);
    await openFeatureByKeys(page, 'race');
    await page.keyboard.press('Enter'); // pilote → circuit
    await expect(page.locator('.lap-btn')).toHaveCount(3);
    await expect(page.locator('.lap-btn.selected')).toContainText('3 tours');
    // Ordre des lignes : circuits → variante (miroir pour tous) → difficulté → tours.
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown'); // ligne « Tours »
    await expect(page.locator('.laps-row')).toHaveClass(/row-active/);
    await page.keyboard.press('ArrowLeft');
    await expect(page.locator('.lap-btn.selected')).toContainText('1 tour');
    expect(await page.evaluate(() => localStorage.getItem('elysee-kart.laps'))).toBe('1');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__game!.started && window.__game!.race.laps === 1, null, { timeout: 8000 });
    await expect(page.locator('.hud-lapnum')).toContainText('1/1');
    await installAutopilot(page);
    await page.waitForFunction(() => window.__game!.racers[0].finished, null, { timeout: 120_000 });
    await expect(page.locator('.overlay.results')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.results-table tr')).toHaveCount(8);
    // Rejouer garde le mode 1 tour
    await page.locator('.overlay.results .menu-btn', { hasText: 'Rejouer' }).click();
    expect(await page.evaluate(() => window.__game!.race.laps)).toBe(1);
    // persistance : rechargement → « 1 tour » présélectionné
    await page.reload();
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 20_000 });
    await openFeatureByKeys(page, 'race');
    await page.keyboard.press('Enter');
    await expect(page.locator('.lap-btn.selected')).toContainText('1 tour');
    expect(errors, errors.join('\n')).toEqual([]);
  });
});

test.describe('v0.2.3 — difficulté', () => {
  test('4 niveaux visibles (Détente → Élysée 200cc), défaut Présidentielle, choix persisté, tap', async ({ page }) => {
    const errors = await load(page);
    await openFeatureByKeys(page, 'race');
    await page.keyboard.press('Enter');
    await expect(page.locator('.diff-card')).toHaveCount(4);
    await expect(page.locator('.diff-card.selected')).toContainText('Présidentielle');
    await expect(page.locator('.diff-card').nth(3)).toContainText('200cc');
    await expect(page.locator('.diff-card').nth(3)).toContainText('ne pardonnent rien');
    await page.keyboard.press('ArrowDown'); // ligne « Variante » (miroir disponible partout)
    await page.keyboard.press('ArrowDown'); // ligne « Difficulté »
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.diff-card.selected')).toContainText('Élysée');
    expect(await page.evaluate(() => localStorage.getItem('elysee-kart.difficulty'))).toBe('elysee');
    // pointerdown (tap) sélectionne aussi
    await page.locator('.diff-card').nth(0).dispatchEvent('pointerdown');
    await expect(page.locator('.diff-card.selected')).toContainText('Détente');
    await page.locator('.diff-card').nth(3).click();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__game!.game.mode === 'race' && !window.__game!.race.demo, null, { timeout: 8000 });
    expect(await page.evaluate(() => window.__game!.race.difficulty as string)).toBe('elysee');
    await page.waitForTimeout(1500);
    const v = await page.evaluate(() => window.__game!.race.karts.map((k) => k.vmax).every(Number.isFinite));
    expect(v).toBe(true);
    expect(errors, errors.join('\n')).toEqual([]);
  });
});

test.describe('v0.2.3 — lisibilité des pouvoirs', () => {
  test('bandeau de conséquence quand un bot touche le joueur (Sondage Express), icône de culbute', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.startRace({ characterId: 'philippe', skipCountdown: true, trackId: 'test' }));
    await page.waitForTimeout(300);
    const r = await page.evaluate(async () => {
      const g = window.__game!;
      const me = g.race.karts[0];
      const bot = g.race.karts[1];
      const fx = Math.sin(me.yaw);
      const fz = Math.cos(me.yaw);
      const place = (): void => {
        bot.reset(me.position.clone().set(me.position.x - fx * 9, me.position.y, me.position.z - fz * 9), me.yaw);
      };
      place();
      g.giveItem(1, 'sondageExpress');
      g.forceUse(1, 'item');
      let spin = 0;
      let status = '';
      for (let i = 0; i < 120; i++) {
        await new Promise((res) => requestAnimationFrame(() => res(null)));
        if (g.racers[1].item !== null) place();
        spin = Math.max(spin, me.spinoutTime);
        if (g.powers.status[0] === 'spinout') status = 'spinout';
        if (g.powers.lastHit && status) break;
      }
      return { spin, hit: g.powers.lastHit, status, journal: g.powers.journal };
    });
    console.log('[v0.2.3] touché :', JSON.stringify(r));
    await expect(page.locator('.pw-hit')).toBeVisible();
    await expect(page.locator('.pw-hit')).toContainText(/Sondage Express de .+ !/);
    await expect(page.locator('.pw-hit')).toContainText(/culbute .* s/i);
    expect(r.status).toBe('spinout');
    expect(r.journal.some((l) => /Sondage Express/.test(l))).toBe(true);
    await page.screenshot({ path: 'test-results/v023-hit-banner.png' });
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('bandeau d’action, fiche « Pouvoir » (1re fois, mémorisée), bouclier au-dessus du kart', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => localStorage.removeItem('elysee-kart.seenPowers'));
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', skipCountdown: true }));
    await page.evaluate(() => window.__game!.giveItem(0, 'bouclier'));
    // giveItem ne passe pas par la roulette : on simule l'évènement d'obtention
    await page.evaluate(() => window.__game!.race.ctx.emit({ type: 'itemGet', racerId: 0, label: 'Bouclier Européen', power: 'bouclier' }));
    await expect(page.locator('.pw-card')).toBeVisible();
    await expect(page.locator('.pw-card')).toContainText('Bouclier Européen');
    await page.evaluate(() => window.__game!.forceUse(0, 'item'));
    await expect(page.locator('.pw-action')).toContainText('BOUCLIER EUROPÉEN —');
    await expect.poll(() => page.evaluate(() => window.__game!.powers.status[0])).toBe('shield');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('elysee-kart.seenPowers') ?? '[]'))).toContain('bouclier');
    // signature Macron : fiche puis bandeau d'action explicite
    await page.evaluate(() => window.__game!.setSignatureCharge(0, 1));
    await expect(page.locator('.pw-card')).toContainText('En même temps');
    await page.evaluate(() => window.__game!.forceUse(0, 'signature'));
    await expect(page.locator('.pw-action')).toContainText(/EN MÊME TEMPS.* — boost .* ET bouclier/);
    await page.screenshot({ path: 'test-results/v023-action-banner.png' });
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('télégraphe : cône de l’Ippon quand la jauge de Riner est pleine', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.startRace({ characterId: 'riner', skipCountdown: true }));
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => window.__game!.powers.telegraph)).toBe('');
    await page.evaluate(() => window.__game!.setSignatureCharge(0, 1));
    await expect.poll(() => page.evaluate(() => window.__game!.powers.telegraph)).toBe('sig');
    await page.screenshot({ path: 'test-results/v023-telegraph.png' });
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('écran « Pouvoirs » depuis le titre : 52 entrées (14 objets + 36 signatures)', async ({ page }) => {
    const errors = await load(page);
    // Titre → Options → « Pouvoirs », au clavier.
    await openFeatureByKeys(page, 'powers');
    await expect(page.locator('.overlay.powers')).toBeVisible();
    await expect(page.locator('.power-entry')).toHaveCount(52);
    await expect(page.locator('.power-entry.item')).toHaveCount(14);
    await expect(page.locator('.power-entry', { hasText: 'Douane !' })).toContainText('0,8 s');
    await expect(page.locator('.power-entry', { hasText: 'Hologramme' })).toContainText('La République, c’est moi');
    await page.screenshot({ path: 'test-results/v023-powers-screen.png' });
    await page.keyboard.press('Escape');
    // Retour là d'où l'on vient : les Options, « Pouvoirs » sélectionné ; puis le titre, et la course.
    await expect(page.locator('.hub-options')).toBeVisible();
    await expect(selectedEntry(page)).toContainText('Pouvoirs');
    await page.keyboard.press('Escape');
    await expect(page.locator('.overlay.title')).toBeVisible();
    await openFeatureByKeys(page, 'race');
    await expect(page.locator('.char-grid')).toBeVisible();
    await expect(page.locator('.char-card')).toHaveCount(44);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('sous-titres de voix (bas centre)', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', skipCountdown: true }));
    await page.evaluate(() => window.__game!.showSubtitle('Emmanuel Macron', 'For Sure !', 1.5));
    await expect(page.locator('.pw-subtitle')).toBeVisible();
    await expect(page.locator('.pw-subtitle')).toContainText('For Sure !');
    await expect(page.locator('.pw-subtitle')).toBeHidden({ timeout: 6000 });
    expect(errors, errors.join('\n')).toEqual([]);
  });

  for (const id of ['paris', 'rome']) {
    test(`perf ${id} : 8 karts affectés (icônes + halos) + télégraphe, < 150 draw calls`, async ({ page }) => {
      test.setTimeout(90_000);
      const errors = await load(page);
      await page.evaluate((t) => window.__game!.startRace({ trackId: t, characterId: 'riner', skipCountdown: true }), id);
      await page.waitForTimeout(800);
      const res = await page.evaluate(async () => {
        const g = window.__game!;
        let dc = 0;
        let shown = 0;
        for (let i = 0; i < 60; i++) {
          g.setSignatureCharge(0, 1);
          for (let k = 0; k < g.racers.length; k++) {
            g.racers[k].shieldTime = 2;
            if (k % 2) g.race.karts[k].applySlow(1, 0.7);
          }
          await new Promise((res) => requestAnimationFrame(() => res(null)));
          dc = Math.max(dc, g.stats.drawCalls);
          shown = g.powers.status.filter((s) => s !== 'none').length;
        }
        return { dc, shown, tele: g.powers.telegraph };
      });
      console.log(`[v0.2.3] ${id} :`, JSON.stringify(res));
      expect(res.shown).toBe(8);
      expect(res.tele).toBe('sig');
      expect(res.dc).toBeLessThan(150);
      await page.screenshot({ path: `test-results/v023-status-${id}.png` });
      expect(errors, errors.join('\n')).toEqual([]);
    });
  }
});
