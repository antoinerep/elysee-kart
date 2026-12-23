/**
 * Disposition en course sur téléphone : aucun recouvrement entre HUD et boutons (rectangles mesurés), de 568×320 à
 * 932×430, encoche comprise, pour toutes les tailles / hauteurs de boutons, droitier et gaucher.
 * L'encoche n'existe pas en émulation : les marges de sécurité (`--sl`…) sont posées à la main.
 */
import { test, expect, devices, type Page } from '@playwright/test';

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const { defaultBrowserType: _ignored, ...iphone } = devices['iPhone 13 landscape'];
test.use({ ...iphone });

const SCREENS = [
  { w: 568, h: 320, side: 0, bottom: 0 },
  { w: 667, h: 375, side: 0, bottom: 0 },
  { w: 844, h: 390, side: 47, bottom: 21 },
  { w: 932, h: 430, side: 59, bottom: 21 },
];

async function race(page: Page, opts: Record<string, unknown> = {}): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('elysee-kart.a2hs-dismissed', '1');
    localStorage.setItem('elysee-kart.silent-tip', '1');
  });
  await page.goto('/?mobile=1&nosw=1');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  await page.evaluate((o) => window.__game!.startRace({ characterId: 'macron', trackId: 'test', laps: 3, skipCountdown: true, ...o } as never), opts);
  await expect(page.locator('.mk-touch')).toBeVisible({ timeout: 30_000 });
}

async function notch(page: Page, side: number, bottom: number): Promise<void> {
  await page.evaluate(
    ([s, b]) => {
      const st = document.documentElement.style;
      st.setProperty('--sl', `${s}px`);
      st.setProperty('--sr', `${s}px`);
      st.setProperty('--sb', `${b}px`);
    },
    [side, bottom],
  );
}

/** Éléments de `sels` qui se recouvrent (> 1 px) ou sortent de l'écran. */
async function overlaps(page: Page, sels: string[]): Promise<string[]> {
  return page.evaluate((list) => {
    const out: string[] = [];
    const r = list.flatMap((s) =>
      [...document.querySelectorAll<HTMLElement>(s)]
        .filter((e) => e.checkVisibility({ visibilityProperty: true }))
        .map((e) => ({ s, b: e.getBoundingClientRect() }))
        .filter((x) => x.b.width > 0 && x.b.height > 0),
    );
    const fmt = (b: DOMRect): string => `[${b.left.toFixed(0)}..${b.right.toFixed(0)} × ${b.top.toFixed(0)}..${b.bottom.toFixed(0)}]`;
    for (let i = 0; i < r.length; i++) {
      const a = r[i].b;
      if (a.left < -1 || a.top < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1) out.push(`${r[i].s} hors écran ${fmt(a)}`);
      for (let j = i + 1; j < r.length; j++) {
        const b = r[j].b;
        const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (x > 1 && y > 1) out.push(`${r[i].s} ${fmt(a)} / ${r[j].s} ${fmt(b)}`);
      }
    }
    return out;
  }, sels);
}

const CONTROLS = ['.mk-stick-base', '.mk-drift', '.mk-item', '.mk-sig', '.mk-brake', '.mk-gas', '.mk-pause', '.mk-reset', '.net-emote-fab'];
const HUD = ['.hud-timer > div', '.hud-pos', '.hud-speed', '.hud-item-slot', '.hud-item-name', '.hud-sig', '.hud-minimap', '.hud-drift', '.hud-drift-label', '.hud-trick-live', '.net-hud-ping'];

/** État chargé : objet au nom long, jauge pleine, drift, figure, vitesse à 3 chiffres, émotes et ping (en ligne). */
async function busyHud(page: Page): Promise<void> {
  await page.evaluate(() => {
    const g = window.__game!;
    g.giveItem(0, 'censure');
    g.setSignatureCharge(0, 1);
    g.game.setPaused(true); // fige le HUD : les textes posés ci-dessous ne sont plus réécrits
    document.querySelector('.overlay.pause')!.classList.add('hidden');
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const $ = (s: string): HTMLElement => document.querySelector(s)!;
    $('.mk-touch').style.setProperty('display', 'block', 'important');
    $('.pw-card').classList.add('hidden'); // elle masquerait la minimap et la jauge (testée à part)
    $('.hud-speed-num').textContent = '188';
    $('.hud-coins').textContent = '🪙 × 10/10';
    $('.hud-pos-num').textContent = '8e';
    $('.hud-trick-live').textContent = 'FIGURE ×3';
    $('.hud-drift').classList.add('active');
    $('.hud-drift-label').textContent = '››› DRIFT ›››';
    $('.net-emote-fab').classList.remove('hidden');
    $('.net-hud-ping').classList.remove('hidden');
    $('.net-hud-ping').textContent = '128 ms';
  });
}

for (const s of SCREENS) {
  test(`aucun recouvrement ${s.w}×${s.h}, toutes tailles / hauteurs, droitier et gaucher`, async ({ page }) => {
    await page.setViewportSize({ width: s.w, height: s.h });
    await race(page);
    await page.waitForTimeout(1500);
    await busyHud(page);
    const bad: string[] = [];
    for (const side of new Set([0, s.side])) {
      await notch(page, side, side ? s.bottom : 0);
      for (const left of [false, true])
        for (const gas of [false, true])
          for (const size of [0.85, 1, 1.15])
            for (const up of [0, 14, 28]) {
              await page.evaluate(
                ([l, g, z, u]) => {
                  const c = window.__game!.mobile.controls!;
                  c.setLeftHanded(l as boolean);
                  c.setAutoAccel(!(g as boolean));
                  c.setButtonSize(z as number);
                  c.setButtonHeight(u as number);
                },
                [left, gas, size, up],
              );
              const o = await overlaps(page, [...CONTROLS, ...HUD]);
              // Cible tactile minimale
              const small = await page.locator('.mk-btn:not(.hidden), .mk-pause, .mk-reset, .net-emote-fab').evaluateAll((l) => l.filter((e) => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height) < 40).map((e) => `${e.className} < 40 px`));
              if (o.length + small.length > 0) bad.push(`encoche ${side} gaucher ${left} gaz ${gas} taille ${size} hauteur ${up} : ${[...o, ...small].join(' | ')}`);
            }
      for (const left of [false, true]) {
        await page.evaluate((l) => {
          const c = window.__game!.mobile.controls!;
          c.setLeftHanded(l);
          c.setAutoAccel(true);
          c.setButtonSize(1);
          c.setButtonHeight(0);
        }, left);
        await page.screenshot({ path: `test-results/layout-${s.w}-${side}-${left ? 'gaucher' : 'droitier'}.png` });
        // Minimap et pause du côté des boutons, jamais dans la moitié du joystick.
        const mid = s.w / 2;
        for (const sel of ['.hud-minimap', '.mk-pause']) {
          const b = (await page.locator(sel).boundingBox())!;
          expect(left ? b.x + b.width < mid : b.x > mid, `${sel} côté joystick`).toBe(true);
        }
      }
    }
    expect(bad.slice(0, 6), `${bad.length} dispositions fautives`).toEqual([]);
  });

  test(`feux, GO !, bandeaux, fiche et sous-titre ne touchent rien ${s.w}×${s.h}`, async ({ page }) => {
    await page.setViewportSize({ width: s.w, height: s.h });
    await race(page, { skipCountdown: false });
    await page.waitForFunction(() => window.__game!.race.raceTime > -2.5, null, { timeout: 30_000 });
    await notch(page, s.side, s.bottom);
    await page.evaluate(() => window.__game!.game.setPaused(true));
    await page.evaluate(() => {
      const $ = (q: string): HTMLElement => document.querySelector(q)!;
      $('.overlay.pause').classList.add('hidden');
      $('.mk-touch').style.setProperty('display', 'block', 'important');
      const p = $('.hud-popup');
      p.textContent = 'GO ! TOUR UNIQUE';
      p.style.opacity = '0.9';
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: `test-results/feux-${s.w}.png` });
    expect(await overlaps(page, [...CONTROLS, '.hud-timer > div', '.hud-pos', '.hud-speed', '.hud-item-slot', '.hud-sig', '.hud-minimap', '.hud-lights', '.hud-popup'])).toEqual([]);

    await page.evaluate(() => {
      const g = window.__game!;
      const $ = (q: string): HTMLElement => document.querySelector(q)!;
      $('.hud-lights').classList.add('hidden');
      $('.hud-popup').textContent = 'ATTERRISSAGE PARFAIT ! ×3';
      g.showSubtitle('Emmanuel Macron', 'En même temps, je vous ai compris, et je vais vous expliquer longuement pourquoi.', 60);
      g.game.hud.recordBanner('NOUVEAU RECORD DU TOUR !');
      g.game.hud.showLapResult(62.5, -0.42, true);
      g.game.hud.powers.showHit('Sondage Express de Marine Le Pen ! Ralenti 2 s', '#ff4b4b');
    });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `test-results/messages-${s.w}.png` });
    expect(await overlaps(page, [...CONTROLS, '.hud-timer > div', '.hud-pos', '.hud-speed', '.hud-item-slot', '.hud-sig', '.hud-minimap', '.hud-popup', '.pw-banners', '.pw-subtitle', '.hud-drift'])).toEqual([]);

    // Fiche « 1re fois » : à la place de la minimap et de la jauge de signature.
    await page.evaluate(() => {
      const c = document.querySelector<HTMLElement>('.pw-card')!;
      c.innerHTML = '<div class="pw-card-head"><svg width="40" height="40"></svg><div><small>Objet commun · 1re fois</small><b>Motion de censure</b></div></div><p>effet</p><p class="pw-card-key">bouton <b>OBJET</b> pour l\'utiliser</p>';
      c.classList.remove('hidden');
    });
    await page.screenshot({ path: `test-results/fiche-${s.w}.png` });
    expect(await overlaps(page, [...CONTROLS, '.hud-timer > div', '.hud-pos', '.hud-speed', '.hud-item-slot', '.hud-sig', '.hud-minimap', '.pw-card'])).toEqual([]);
  });
}

test('gaucher : le joystick braque à droite, les boutons sont à gauche, réglages mémorisés', async ({ page }) => {
  await race(page);
  // Préférences d'une ancienne version : conservées, les nouvelles prennent leur défaut.
  await page.evaluate(() => localStorage.setItem('elysee-kart.touch', JSON.stringify({ autoAccel: false, gyro: false, steerSens: 1.25, gyroSens: 0.75 })));
  await page.reload();
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  const prefs = () => page.evaluate(() => JSON.parse(localStorage.getItem('elysee-kart.touch')!) as Record<string, unknown>);
  expect(await page.evaluate(() => [window.__game!.mobile.autoAccel, window.__game!.mobile.steerSensitivity, window.__game!.mobile.controls!.leftHanded, window.__game!.mobile.controls!.buttonSize])).toEqual([false, 1.25, false, 1]);
  await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', trackId: 'test', laps: 3, skipCountdown: true }));
  await page.locator('.mk-pause').tap();
  await page.locator('.pause-settings').tap();
  await page.locator('.set-touch').tap();
  const opt = (c: string) => page.locator(`.touch-settings .${c}`);
  await opt('pause-hand').tap();
  await expect(opt('pause-hand')).toHaveText('Maingaucher');
  await opt('pause-btn-size').tap();
  await expect(opt('pause-btn-size')).toHaveText('Taille des boutonsgrands');
  await opt('pause-btn-height').tap();
  await expect(opt('pause-btn-height')).toHaveText('Hauteur des boutonsmoyenne');
  await opt('pause-minimap').tap();
  await expect(opt('pause-minimap')).toHaveText('Minimapmasquée');
  await page.screenshot({ path: 'test-results/pause-mobile.png' });
  expect(await prefs()).toEqual({ autoAccel: false, gyro: false, steerSens: 1.25, gyroSens: 0.75, btnSize: 1.15, btnUp: 14, leftHanded: true });
  await page.locator('.touch-settings .ek-back').tap();
  await page.locator('.hub-settings .ek-back').tap();
  await page.locator('.overlay.pause .menu-btn', { hasText: 'Reprendre' }).tap();
  await expect(page.locator('.mk-touch')).toBeVisible();
  await expect(page.locator('.hud-minimap')).toBeHidden();
  const vp = page.viewportSize()!;
  const drift = (await page.locator('.mk-drift').boundingBox())!;
  expect(drift.x + drift.width).toBeLessThan(vp.width / 2);
  // Vrai test de zone : l'élément sous le pouce droit est bien la zone du joystick.
  const x = vp.width * 0.8;
  const y = vp.height * 0.6;
  expect(await page.evaluate(([a, b]) => (document.elementFromPoint(a, b) as HTMLElement).dataset.act, [x, y])).toBe('stick');
  const zone = page.locator('.mk-zone-left');
  const ev = { pointerId: 4, pointerType: 'touch', isPrimary: true, bubbles: true, clientY: y };
  await zone.dispatchEvent('pointerdown', { ...ev, clientX: x });
  await zone.dispatchEvent('pointermove', { ...ev, clientX: x + 60 });
  await page.waitForFunction(() => window.__game!.input.touch.steer > 0.4);
  await zone.dispatchEvent('pointerup', { ...ev, clientX: x + 60 });
  await page.reload();
  await page.waitForFunction(() => !!window.__game, null, { timeout: 60_000 });
  expect(await page.evaluate(() => document.documentElement.classList.contains('mk-left'))).toBe(true);
});

test('finitions : pas de FPS ni de touche clavier au doigt, photo utilisable à 568×320', async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await race(page);
  await expect(page.locator('.hud-fps')).toBeHidden();
  await page.locator('.mk-pause').tap();
  const kb = /\((F|R|N|H|X|Échap|Entrée)\)|touche [A-Z]\b/;
  const pause = page.locator('.overlay.pause');
  await expect(pause).toBeVisible({ timeout: 20_000 });
  expect(await pause.evaluate((e) => (e as HTMLElement).innerText)).not.toMatch(kb);
  await pause.locator('.pause-settings').tap();
  await expect(page.locator('.hub-settings .set-touch')).toBeVisible();
  await expect(page.locator('.hub-settings .set-keys')).toBeHidden();
  await page.locator('.hub-settings .ek-back').tap();
  await pause.locator('.menu-btn', { hasText: 'Mode photo' }).tap();
  const panel = page.locator('.rp-photo-panel');
  await expect(panel).toBeVisible();
  expect(await panel.evaluate((e) => (e as HTMLElement).innerText)).not.toMatch(kb);
  await page.screenshot({ path: 'test-results/photo-mobile.png' });
  await panel.locator('button', { hasText: 'Quitter' }).tap();
  await expect(panel).toBeHidden();
});

for (const mode of ['battle', 'timeTrial'] as const) {
  test(`${mode} : HUD propre au mode, sans recouvrement (568×320 et 844×390)`, async ({ page }) => {
    await page.setViewportSize({ width: 568, height: 320 });
    await race(page, mode === 'battle' ? { mode: 'battle' } : { trackId: 'paris', timeTrial: {} });
    await page.waitForTimeout(1500);
    const sels = [...CONTROLS, '.battle-board', '.battle-clock', '.hud-tt', '.hud-timer > div', '.hud-speed', '.hud-item-slot', '.hud-sig', '.hud-minimap', '.hud-drift'];
    expect(await page.locator(mode === 'battle' ? '.battle-board' : '.hud-tt').isVisible()).toBe(true);
    for (const [w, h, side] of [[568, 320, 0], [844, 390, 47]]) {
      await page.setViewportSize({ width: w, height: h });
      await notch(page, side, side ? 21 : 0);
      for (const left of [false, true]) {
        await page.evaluate((l) => window.__game!.mobile.controls!.setLeftHanded(l), left);
        await page.screenshot({ path: `test-results/${mode}-${w}${left ? '-gaucher' : ''}.png` });
        expect(await overlaps(page, sels), `${w} gaucher ${left}`).toEqual([]);
      }
    }
  });
}

/** Pose le kart du joueur le long du circuit jusqu'à l'arrivée (1 tour). */
async function finishRace(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 30_000 });
  await page.evaluate(() => {
    const g = window.__game!;
    const race = g.race;
    const tr = g.track;
    const k = race.karts[0];
    let t = tr.project(k.position).t;
    const tick = (): void => {
      if (g.race !== race || race.racers[0].finished) return;
      t = (t + 0.012) % 1;
      const p = tr.centerline.getPointAt(t);
      const tan = tr.centerline.getTangentAt(t);
      k.position.set(p.x, (tr.sampleGround(p.x, p.z)?.height ?? p.y) + 0.05, p.z);
      k.prevPosition.copy(k.position);
      k.velocity.set(tan.x * 20, 0, tan.z * 20);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.waitForFunction(() => window.__game!.racers[0].finished, null, { timeout: 40_000 });
  await expect(page.locator('.overlay.results')).toBeVisible({ timeout: 10_000 });
}

for (const s of SCREENS) {
  test(`tableau final : classement visible, boutons atteignables ${s.w}×${s.h}`, async ({ page }) => {
    await page.setViewportSize({ width: s.w, height: s.h });
    await race(page, { laps: 1 });
    await notch(page, s.side, s.bottom);
    await finishRace(page);
    await expect(page.locator('.results-table tr').first()).toBeVisible();
    expect(await page.locator('.results-table tbody tr').count()).toBeGreaterThanOrEqual(8);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `test-results/resultats-${s.w}.png` });
    await expect(page.locator('.rp-prompt')).toBeHidden();
    // Tout tient à l'écran sans défiler : titre, 8 lignes et boutons.
    const out = await page.evaluate(() =>
      [...document.querySelectorAll('.overlay.results h1, .results-table tr, .overlay.results .menu-buttons > *')]
        .filter((e) => (e as HTMLElement).offsetParent !== null)
        .map((e) => ({ t: e.textContent?.slice(0, 20), r: e.getBoundingClientRect() }))
        .filter(({ r }) => r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth)
        .map(({ t }) => t),
    );
    expect(out).toEqual([]);
  });
}
