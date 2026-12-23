/**
 * Zone de vision protégée (agent-engine-dev) : en messages « compacts » (défaut), aucun texte persistant du HUD
 * dans le tiers central × 20–75 % de la hauteur de chaque vue ; densité « minimum » ; partage gauche/droite.
 */
import { test, expect, type Page } from '@playwright/test';

async function load(page: Page, query = '/', storage: Record<string, string> = {}): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript((s) => {
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
    localStorage.removeItem('elysee-kart.seenPowers');
  }, storage);
  await page.goto(query);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  return errors;
}

/** Déclenche tous les messages : bandeaux d'action / conséquence, fiche, record, sous-titre, popup. */
async function fireMessages(page: Page): Promise<void> {
  await page.evaluate(() => {
    const g = window.__game!;
    const hud = g.game.hud;
    g.giveItem(0, 'censure');
    g.forceUse(0, 'item');
    g.racers[0].signatureCharge = 1;
    hud.recordBanner('NOUVEAU RECORD DU TOUR !');
    hud.showLapResult(62.5, -0.42, true);
    hud.powers.showHit('Sondage Express de Marine Le Pen ! Ralenti 2 s', '#ff4b4b');
    hud.showSubtitle('Macron', 'En même temps, je vous ai compris, et je vais vous expliquer longuement pourquoi.', 4);
  });
  await page.waitForTimeout(400);
}

/**
 * Éléments texte visibles du HUD (hors overlays / menus / popups brefs ≤ 1 s) qui empiètent sur la zone protégée
 * d'une des vues (`views` en px CSS, origine en haut à gauche).
 */
async function offenders(page: Page, views: { x: number; y: number; w: number; h: number }[]): Promise<string[]> {
  return page.evaluate((vs) => {
    const out: string[] = [];
    const brief = '.hud-popup, .overlay, .audio-settings, .hud-lights, .hud-help, .rp-ui, .mk-touch';
    const root = document.getElementById('hud')!;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const txt = (n.textContent ?? '').trim();
      const elx = n.parentElement;
      if (!txt || !elx || elx.closest(brief)) continue;
      // visible ? (display, visibility, opacité cumulée)
      let op = 1;
      let hidden = false;
      for (let e: HTMLElement | null = elx; e && e !== root.parentElement; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.display === 'none' || cs.visibility === 'hidden') hidden = true;
        op *= Number(cs.opacity);
      }
      if (hidden || op < 0.05) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const rr = range.getBoundingClientRect();
      // texte tronqué (ellipsis) : on ne garde que la partie visible, rognée par les ancêtres `overflow: hidden`
      const r = { left: rr.left, top: rr.top, right: rr.right, bottom: rr.bottom, width: 0, height: 0 };
      for (let e: HTMLElement | null = elx; e && e !== root; e = e.parentElement) {
        if (getComputedStyle(e).overflow === 'visible') continue;
        const c = e.getBoundingClientRect();
        r.left = Math.max(r.left, c.left);
        r.top = Math.max(r.top, c.top);
        r.right = Math.min(r.right, c.right);
        r.bottom = Math.min(r.bottom, c.bottom);
      }
      r.width = r.right - r.left;
      r.height = r.bottom - r.top;
      if (r.width <= 0 || r.height <= 0) continue;
      for (const v of vs) {
        const zx0 = v.x + v.w / 3;
        const zx1 = v.x + (v.w * 2) / 3;
        const zy0 = v.y + v.h * 0.2;
        const zy1 = v.y + v.h * 0.75;
        if (r.left < zx1 && r.right > zx0 && r.top < zy1 && r.bottom > zy0) {
          out.push(`${elx.className || elx.tagName} « ${txt.slice(0, 40)} » @${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)}`);
          break;
        }
      }
    }
    return out;
  }, views);
}

test.describe('HUD — zone de vision protégée', () => {
  test('solo, messages compacts : route devant le kart dégagée', async ({ page }) => {
    const errors = await load(page);
    expect(await page.evaluate(() => window.__game!.split.hudMessages)).toBe('compact');
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', skipCountdown: true, trackId: 'test', laps: 3 }));
    await page.waitForTimeout(800);
    await fireMessages(page);
    await expect(page.locator('.pw-card')).toBeVisible();
    await expect(page.locator('.pw-subtitle')).toBeVisible();
    const bad = await offenders(page, [{ x: 0, y: 0, w: 1280, h: 720 }]);
    console.log('[hud-zone] solo :', bad);
    expect(bad).toEqual([]);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('densité « minimum » : bandeaux, journal, sous-titres et ticker coupés ; position / tour / chrono / objet gardés', async ({ page }) => {
    const errors = await load(page, '/', { 'elysee-kart.hudMessages': 'minimum' });
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', skipCountdown: true, trackId: 'test', laps: 3 }));
    await page.waitForTimeout(800);
    await fireMessages(page);
    for (const sel of ['.pw-banners', '.pw-card', '.pw-journal', '.pw-subtitle', '.news-ticker', '.hud-ranking']) await expect(page.locator(sel).first()).toBeHidden();
    for (const sel of ['.hud-pos', '.hud-lapnum', '.hud-laptime', '.hud-item-slot']) await expect(page.locator(sel).first()).toBeVisible();
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('2 joueurs en partage vertical : 2 viewports gauche/droite, zone dégagée, option en pause, course 1 tour', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await load(page, '/', { 'elysee-kart.splitLayout': 'vertical' });
    await page.evaluate(() => {
      const g = window.__game!;
      g.startRace({ characterId: 'philippe', characterId2: 'merkel', players: 2, skipCountdown: true, trackId: 'test', laps: 1 });
    });
    await page.waitForTimeout(600);
    const st = await page.evaluate(() => ({ split: window.__game!.split, vps: window.__game!.players.map((p) => p.viewport) }));
    console.log('[hud-zone] split :', JSON.stringify(st));
    expect(st.split.layout).toBe('vertical');
    expect(st.split.pref).toBe('vertical');
    expect(st.vps).toHaveLength(2);
    expect(st.vps[0].x).toBe(0);
    expect(st.vps[1].x).toBeGreaterThan(0);
    expect(st.vps[0].h).toBe(st.vps[1].h);
    expect(st.vps[0].w).toBeLessThan(st.vps[0].h); // moitié étroite
    await fireMessages(page);
    const bad = await offenders(page, [
      { x: 0, y: 0, w: 640, h: 720 },
      { x: 640, y: 0, w: 640, h: 720 },
    ]);
    console.log('[hud-zone] split-v :', bad);
    expect(bad).toEqual([]);
    // « Partage de l'écran » dans les réglages de la pause : bascule haut/bas puis retour gauche/droite
    await page.keyboard.press('Escape');
    await page.locator('.pause-settings').click();
    const opt = page.locator('.hub-settings .pause-split');
    await expect(opt).toBeVisible();
    await expect(opt).toContainText('vertical');
    await opt.click(); // vertical → auto
    await expect(opt).toContainText('auto');
    await opt.click(); // auto → horizontal
    await expect.poll(() => page.evaluate(() => window.__game!.split.layout)).toBe('horizontal');
    await opt.click(); // horizontal → vertical
    await expect.poll(() => page.evaluate(() => window.__game!.split.layout)).toBe('vertical');
    expect(await page.evaluate(() => localStorage.getItem('elysee-kart.splitLayout'))).toBe('vertical');
    await page.keyboard.press('Escape'); // pause
    await expect(page.locator('.overlay.pause')).toBeVisible();
    await page.keyboard.press('Escape'); // course
    await expect(page.locator('.overlay.pause')).toBeHidden();
    await page.evaluate(() => {
      const g = window.__game!;
      g.race.setAutopilot(0, true);
      g.race.setAutopilot(1, true);
    });
    await page.screenshot({ path: 'test-results/split-vertical.png' });
    await page.waitForFunction(() => window.__game!.racers[0].finished && window.__game!.racers[1].finished, null, { timeout: 150_000, polling: 500 });
    await expect(page.locator('.overlay.results:not(.battle-results)')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.results-table tr.me')).toHaveCount(2);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('écran pilote à 2 : choix du partage (V) et bouton Retour', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => {
      const m = window.__game!.game.menus;
      m.setPlayers(2);
      m.show('character');
    });
    await expect(page.locator('.split-row')).toBeVisible();
    await page.locator('.split-btn.split-vertical').click();
    await expect(page.locator('.split-btn.split-vertical')).toHaveClass(/selected/);
    expect(await page.evaluate(() => window.__game!.split.pref)).toBe('vertical');
    await page.keyboard.press('KeyV');
    await expect(page.locator('.split-btn.split-auto')).toHaveClass(/selected/);
    await page.locator('.overlay.menu:not(.hidden) .menu-back').click();
    await expect.poll(() => page.evaluate(() => window.__game!.game.menus.screen)).toBe('party'); // « À plusieurs », d'où l'on vient
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('mobile (?mobile=1) : réglages tactiles depuis la pause, zone dégagée', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    const errors = await load(page, '/?mobile=1');
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', skipCountdown: true, trackId: 'test', laps: 3 }));
    await page.waitForTimeout(800);
    await fireMessages(page);
    const bad = await offenders(page, [{ x: 0, y: 0, w: 844, h: 390 }]);
    console.log('[hud-zone] mobile :', bad);
    expect(bad).toEqual([]);
    await expect(page.locator('.mk-top .mk-auto')).toBeHidden();
    await page.evaluate(() => window.__game!.input.pushPause());
    await page.locator('.pause-settings').click();
    await page.locator('.set-touch').click();
    await expect(page.locator('.touch-settings .pause-auto')).toBeVisible();
    const before = await page.evaluate(() => window.__game!.mobile.autoAccel);
    await page.locator('.touch-settings .pause-auto').click();
    expect(await page.evaluate(() => window.__game!.mobile.autoAccel)).toBe(!before);
    expect(errors, errors.join('\n')).toEqual([]);
  });
});
