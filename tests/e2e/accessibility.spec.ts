/**
 * Accessibilité (agent-engine-dev) : panneau du titre, aides à la conduite (direction forte + drift auto),
 * mode daltonien / contraste élevé, puis course d'1 tour sans erreur en ne tenant QUE l'accélérateur.
 */
import { test, expect, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

async function load(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(() => {
    localStorage.removeItem('elysee-kart.a11y.v1');
    localStorage.removeItem('elysee-kart.keys.v1');
  });
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  return errors;
}

test.describe('Accessibilité', () => {
  test('panneau du titre : options activées, persistées, appliquées au HUD', async ({ page }) => {
    const errors = await load(page);
    await openFeature(page, 'a11y');
    const panel = page.locator('.a11y-settings');
    await expect(panel).toBeVisible();
    // J1 : aide Légère → Forte, drift auto ; mode daltonien ; contraste élevé.
    await panel.locator('[data-testid="a11y-steer-p1"]').click();
    await panel.locator('[data-testid="a11y-steer-p1"]').click();
    await expect(panel.locator('[data-testid="a11y-steer-p1"] b')).toHaveText('Forte');
    await panel.locator('[data-testid="a11y-drift-p1"]').click();
    await panel.locator('[data-testid="a11y-cb"]').click();
    await expect(panel.locator('[data-testid="a11y-cb"] b')).toHaveText('Deutéranopie');
    await panel.locator('[data-testid="a11y-hc"]').click();
    const a = await page.evaluate(() => window.__game!.a11y);
    expect(a.prefs.players[0]).toEqual({ steer: 'strong', autoDrift: true });
    expect(a.prefs.colorBlind).toBe('deuteranopia');
    expect(a.htmlClasses).toEqual(expect.arrayContaining(['a11y-cb', 'a11y-cb-deuteranopia', 'a11y-hc']));
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('elysee-kart.a11y.v1') ?? '{}').colorBlind)).toBe('deuteranopia');
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('test daltonien à planches : parcours complet à la souris, résultat « Rouge faible », appliqué, sans débordement à 1280×720', async ({ page }) => {
    const errors = await load(page);
    await openFeature(page, 'a11y');
    const panel = page.locator('.a11y-settings');
    await panel.locator('[data-testid="a11y-cb-help"]').click();
    const pick = panel.locator('[data-testid="cvd-pick"]');
    await expect(pick).toBeVisible();
    await expect(pick.locator('[data-testid="cvd-plate"]')).toBeVisible();
    await expect(pick.locator('.cvd-disclaimer')).toContainText('pas un test médical');
    await expect(pick.locator('.cvd-mode')).toHaveCount(4);
    const st0 = await page.evaluate(() => window.__game!.a11y.cvd);
    expect(st0.total).toBe(7);
    expect(st0.plates[0].kind).toBe('control');
    // La planche est bien dessinée (pastilles de plusieurs couleurs).
    const colours = await page.evaluate(() => {
      const c = document.querySelector<HTMLCanvasElement>('[data-testid="cvd-plate"]')!;
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      const set = new Set<number>();
      for (let i = 0; i < d.length; i += 4 * 101) if (d[i + 3] > 0) set.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
      return set.size;
    });
    expect(colours).toBeGreaterThan(20);
    // Tout tient sans défilement.
    const fits = async (w: number, h: number): Promise<void> => {
      const box = await pick.evaluate((e) => {
        const r = e.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, sh: e.scrollHeight, ch: e.clientHeight, sw: e.scrollWidth, cw: e.clientWidth };
      });
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.bottom).toBeLessThanOrEqual(h);
      expect(box.right).toBeLessThanOrEqual(w);
      expect(box.sh).toBeLessThanOrEqual(box.ch + 1);
      expect(box.sw).toBeLessThanOrEqual(box.cw + 1);
    };
    await fits(1280, 720);
    // Parcours : planches « rouge » non vues, les autres lues.
    for (let i = 0; i < st0.total; i++) {
      const st = await page.evaluate(() => window.__game!.a11y.cvd);
      expect(st.index).toBe(i);
      await expect(pick.locator('[data-testid="cvd-progress"]')).toHaveText(`Planche ${i + 1} / 7`);
      const plate = st.plates[i];
      if (i === 0) await page.screenshot({ path: 'docs/screenshots/cvd-planche-controle.png' });
      if (plate.kind === 'deuteranopia' && i < 3) await page.screenshot({ path: 'docs/screenshots/cvd-planche-vert.png' });
      if (plate.kind === 'protanopia') await pick.locator('[data-testid="cvd-choice-3"]').click();
      else await pick.locator(`.cvd-choice[data-value="${plate.number}"]`).click();
    }
    const res = await page.evaluate(() => window.__game!.a11y.cvd);
    expect(res.step).toBe('result');
    expect(res.result!.mode).toBe('protanopia');
    await expect(pick.locator('[data-testid="cvd-result"]')).toContainText('Rouge faible');
    await expect(pick.locator('[data-testid="cvd-preview"]')).toBeVisible();
    await expect(pick.locator('[data-testid="cvd-preview"]')).toHaveAttribute('data-mode', 'protanopia');
    await expect(pick.locator('[data-testid="cvd-mode-protanopia"]')).toHaveClass(/suggested/);
    await fits(1280, 720);
    // Appliquer.
    await pick.locator('[data-testid="cvd-apply"]').click();
    await expect(pick.locator('[data-testid="cvd-apply"]')).toHaveClass(/done/);
    await expect(pick.locator('[data-testid="cvd-mode-protanopia"]')).toHaveClass(/active/);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('elysee-kart.a11y.v1') ?? '{}').colorBlind)).toBe('protanopia');
    expect(await page.evaluate(() => window.__game!.a11y.htmlClasses)).toEqual(expect.arrayContaining(['a11y-cb', 'a11y-cb-protanopia']));
    await page.screenshot({ path: 'docs/screenshots/cvd-resultat.png' });
    // Refaire : nouvelle série, retour à la planche 1.
    await pick.locator('[data-testid="cvd-redo"]').click();
    const again = await page.evaluate(() => window.__game!.a11y.cvd);
    expect(again.step).toBe('plate');
    expect(again.index).toBe(0);
    expect(again.seed).toBe(st0.seed + 1);
    // Accès direct à un mode.
    await pick.locator('[data-testid="cvd-mode-tritanopia"]').click();
    expect(await page.evaluate(() => window.__game!.a11y.prefs.colorBlind)).toBe('tritanopia');
    // Retour : liste des réglages (entrées inchangées), puis fermeture.
    await pick.locator('[data-testid="cvd-back"]').click();
    await expect(pick).toBeHidden();
    await expect(panel.locator('[data-testid="a11y-cb"] b')).toHaveText('Tritanopie');
    await expect(panel.locator('[data-testid="a11y-cb-help"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('test daltonien à planches : tout au clavier (flèches + Entrée), résultat « Normal » appliqué', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.a11y.set({ colorBlind: 'deuteranopia' }));
    await page.evaluate(() => window.__game!.game.a11ySettings.toggle(true));
    await page.evaluate(() => window.__game!.game.a11ySettings.openPicker());
    const pick = page.locator('[data-testid="cvd-pick"]');
    await expect(pick).toBeVisible();
    const total = (await page.evaluate(() => window.__game!.a11y.cvd)).total;
    for (let i = 0; i < total; i++) {
      const st = await page.evaluate(() => window.__game!.a11y.cvd);
      const k = st.plates[i].choices.indexOf(st.plates[i].number);
      // Focus initial : case en haut à gauche du pavé 2 × 2.
      await expect(pick.locator('[data-testid="cvd-choice-0"]')).toHaveClass(/selected/);
      if (k & 1) await page.keyboard.press('ArrowRight');
      if (k & 2) await page.keyboard.press('ArrowDown');
      await expect(pick.locator(`[data-testid="cvd-choice-${k}"]`)).toHaveClass(/selected/);
      await page.keyboard.press('Enter');
      // Les actions de menu sont lues par la boucle de jeu : on attend la planche suivante.
      await expect.poll(() => page.evaluate(() => window.__game!.a11y.cvd.answers.length)).toBe(i + 1);
    }
    const res = await page.evaluate(() => window.__game!.a11y.cvd);
    expect(res.step).toBe('result');
    expect(res.answers).toEqual(res.plates.map((p) => p.number));
    expect(res.result!.mode).toBe('off');
    await expect(pick.locator('[data-testid="cvd-result"]')).toContainText('Normal');
    await expect(pick.locator('[data-testid="cvd-apply"]')).toHaveClass(/selected/);
    await page.keyboard.press('Enter');
    await expect(pick.locator('[data-testid="cvd-apply"]')).toHaveClass(/done/);
    expect(await page.evaluate(() => window.__game!.a11y.prefs.colorBlind)).toBe('off');
    // ↓ : ligne des modes ; → → : « Vert faible ».
    await page.keyboard.press('ArrowDown');
    await expect(pick.locator('[data-testid="cvd-mode-off"]')).toHaveClass(/selected/);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(pick.locator('[data-testid="cvd-mode-deuteranopia"]')).toHaveClass(/selected/);
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => window.__game!.a11y.prefs.colorBlind)).toBe('deuteranopia');
    await page.keyboard.press('Escape');
    await expect(pick).toBeHidden();
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('test daltonien à planches : tient sans défilement en mobile paysage 844×390 et 667×375, au doigt', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    const errors = await load(page);
    await page.evaluate(() => window.__game!.game.a11ySettings.toggle(true));
    await page.evaluate(() => window.__game!.game.a11ySettings.openPicker());
    const pick = page.locator('[data-testid="cvd-pick"]');
    await expect(pick).toBeVisible();
    for (const [w, h] of [[844, 390], [667, 375]] as const) {
      await page.setViewportSize({ width: w, height: h });
      for (const step of ['plate', 'result'] as const) {
        if (step === 'result') {
          const total = (await page.evaluate(() => window.__game!.a11y.cvd)).total;
          for (let i = 0; i < total; i++) await pick.locator('[data-testid="cvd-choice-3"]').click();
        }
        const r = await pick.evaluate((e) => {
          const b = e.getBoundingClientRect();
          const inside = [...e.querySelectorAll<HTMLElement>('.cvd-btn, canvas, .cvd-disclaimer')]
            .filter((x) => x.offsetParent !== null)
            .every((x) => {
              const q = x.getBoundingClientRect();
              return q.top >= b.top - 1 && q.bottom <= b.bottom + 1 && q.right <= b.right + 1;
            });
          return { top: b.top, bottom: b.bottom, right: b.right, sh: e.scrollHeight, ch: e.clientHeight, sw: e.scrollWidth, cw: e.clientWidth, inside };
        });
        expect(r.top, `${w}×${h} ${step}`).toBeGreaterThanOrEqual(0);
        expect(r.bottom, `${w}×${h} ${step}`).toBeLessThanOrEqual(h);
        expect(r.right).toBeLessThanOrEqual(w);
        expect(r.sh, `${w}×${h} ${step}`).toBeLessThanOrEqual(r.ch + 1);
        expect(r.sw).toBeLessThanOrEqual(r.cw + 1);
        expect(r.inside, `${w}×${h} ${step}`).toBe(true);
        if (step === 'plate') {
          // Grandes cibles tactiles.
          const bb = await pick.locator('[data-testid="cvd-choice-0"]').boundingBox();
          expect(bb!.height).toBeGreaterThanOrEqual(44);
          expect(bb!.width).toBeGreaterThanOrEqual(90);
          await page.screenshot({ path: `test-results/cvd-mobile-${w}x${h}-planche.png` });
        } else {
          // Tout « rien vu » (contrôle compris) → à refaire, mode Normal proposé.
          const res = (await page.evaluate(() => window.__game!.a11y.cvd)).result!;
          expect(res.mode).toBe('off');
          expect(res.sure).toBe(false);
          await page.screenshot({ path: `test-results/cvd-mobile-${w}x${h}-resultat.png` });
          await pick.locator('[data-testid="cvd-redo"]').click();
          expect((await page.evaluate(() => window.__game!.a11y.cvd)).index).toBe(0);
        }
      }
    }
    await pick.locator('[data-testid="cvd-mode-tritanopia"]').click();
    expect(await page.evaluate(() => window.__game!.a11y.prefs.colorBlind)).toBe('tritanopia');
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('aide forte + drift auto : 1 tour bouclé en tenant seulement l’accélérateur, sans erreur', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await load(page);
    await page.evaluate(() => window.__game!.a11y.set({ colorBlind: 'tritanopia', reducedMotion: 'on', players: [{ steer: 'strong', autoDrift: true }] }));
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', skipCountdown: true, trackId: 'test', laps: 1, bots: 0 }));
    expect(await page.evaluate(() => window.__game!.a11y.assisted[0])).toBe(true);
    await expect(page.locator('.hud-race[data-player="1"] .assist-badge').first()).toBeAttached({ timeout: 5000 });
    await page.keyboard.down('KeyW');
    await page.waitForFunction(() => window.__game!.race.racers[0].finished, null, { timeout: 130_000, polling: 500 });
    await page.keyboard.up('KeyW');
    const k = await page.evaluate(() => ({ respawns: window.__game!.kart.respawnCount, walls: window.__game!.kart.wallHitCount, a: window.__game!.a11y }));
    // Le kart a suivi le circuit tout seul (aucun replacement), le drift auto a servi au moins une fois.
    expect(k.respawns).toBe(0);
    expect(k.a.autoDrifts[0]).toBeGreaterThan(0);
    expect(k.a.htmlClasses).toEqual(expect.arrayContaining(['a11y-cb-tritanopia', 'a11y-reduced-motion']));
    await page.screenshot({ path: 'test-results/a11y-finish.png' });
    expect(errors, errors.join('\n')).toEqual([]);
  });
});
