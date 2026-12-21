/**
 * Accessibilité (agent-engine-dev) : panneau du titre, aides à la conduite (direction forte + drift auto),
 * mode daltonien / contraste élevé, puis course d'1 tour sans erreur en ne tenant QUE l'accélérateur.
 */
import { test, expect, type Page } from '@playwright/test';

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
    await page.locator('.a11y-btn').click();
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

  test('aide au choix du mode daltonien : 4 cartes simulées, choix enregistré, rien ne déborde à 1280×720', async ({ page }) => {
    const errors = await load(page);
    await page.locator('.a11y-btn').click();
    const panel = page.locator('.a11y-settings');
    await panel.locator('[data-testid="a11y-cb-help"]').click();
    const pick = panel.locator('[data-testid="cvd-pick"]');
    await expect(pick).toBeVisible();
    const cards = pick.locator('.cvd-card');
    await expect(cards).toHaveCount(4);
    for (const m of ['off', 'protanopia', 'deuteranopia', 'tritanopia']) {
      await expect(pick.locator(`[data-testid="cvd-card-${m}"] canvas`)).toBeVisible();
    }
    // Les images sont bien dessinées et différentes (simulation) : comparaison des pixels.
    const sigs = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLCanvasElement>('.cvd-card canvas')].map((c) => {
        const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
        let s = 0;
        for (let i = 0; i < d.length; i += 97) s = (s * 31 + d[i]) % 1_000_003;
        return s;
      }),
    );
    expect(new Set(sigs).size).toBe(4);
    // Rien ne déborde : panneau entièrement visible, pas de défilement interne.
    const box = await pick.evaluate((e) => {
      const r = e.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, sh: e.scrollHeight, ch: e.clientHeight, sw: e.scrollWidth, cw: e.clientWidth };
    });
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.bottom).toBeLessThanOrEqual(720);
    expect(box.right).toBeLessThanOrEqual(1280);
    expect(box.sh).toBeLessThanOrEqual(box.ch + 1);
    expect(box.sw).toBeLessThanOrEqual(box.cw + 1);
    // Petit test : paire « vert faible » confondue → carte suggérée.
    await pick.locator('[data-testid="cvd-test-deuteranopia"] [data-answer="yes"]').click();
    await expect(pick.locator('[data-testid="cvd-card-deuteranopia"]')).toHaveClass(/suggested/);
    // Choisir une carte → préférence enregistrée + appliquée.
    await pick.locator('[data-testid="cvd-card-protanopia"]').click();
    await expect(pick.locator('[data-testid="cvd-card-protanopia"]')).toHaveClass(/active/);
    await expect(pick.locator('.cvd-preview[data-mode="protanopia"]')).toBeVisible();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('elysee-kart.a11y.v1') ?? '{}').colorBlind)).toBe('protanopia');
    expect(await page.evaluate(() => window.__game!.a11y.htmlClasses)).toEqual(expect.arrayContaining(['a11y-cb', 'a11y-cb-protanopia']));
    await page.screenshot({ path: 'docs/screenshots/a11y-daltonien.png' });
    // Clavier : ↓ depuis Protanopie (en haut à droite) → Tritanopie, Entrée la choisit.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => window.__game!.a11y.prefs.colorBlind)).toBe('tritanopia');
    // Échap : retour à la liste des réglages, puis fermeture.
    await page.keyboard.press('Escape');
    await expect(pick).toBeHidden();
    await expect(panel.locator('[data-testid="a11y-cb"] b')).toHaveText('Tritanopie');
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('aide au choix du mode daltonien : utilisable sur mobile paysage 844×390', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    const errors = await load(page);
    await page.evaluate(() => window.__game!.game.a11ySettings.toggle(true));
    await page.evaluate(() => window.__game!.game.a11ySettings.openPicker());
    const pick = page.locator('[data-testid="cvd-pick"]');
    await expect(pick).toBeVisible();
    const r = await pick.evaluate((e) => {
      const b = e.getBoundingClientRect();
      return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, sw: e.scrollWidth, cw: e.clientWidth };
    });
    expect(r.top).toBeGreaterThanOrEqual(0);
    expect(r.bottom).toBeLessThanOrEqual(390);
    expect(r.right).toBeLessThanOrEqual(844);
    expect(r.sw).toBeLessThanOrEqual(r.cw + 1);
    const card = pick.locator('[data-testid="cvd-card-tritanopia"]');
    await card.scrollIntoViewIfNeeded();
    await card.click();
    expect(await page.evaluate(() => window.__game!.a11y.prefs.colorBlind)).toBe('tritanopia');
    await page.screenshot({ path: 'test-results/a11y-daltonien-mobile.png' });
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
