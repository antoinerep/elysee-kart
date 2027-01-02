/**
 * Écran titre groupé (retour PO « trop de choix ») : quatre entrées, chaque fonction en deux appuis au plus,
 * au clavier et au doigt, retour au sous-menu d'où l'on vient, manette, « Rejouer », rien ne déborde.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { driverCard, FEATURES, openFeature, openFeatureByKeys, selectedEntry, type Feature } from './helpers/menu';

const LAST_RACE = 'elysee-kart.last-race.v1';
const lastRace = { characterId: 'merkel', trackId: 'lyon', variant: 'normal', difficulty: '100cc', laps: 1, players: 1 };

async function load(page: Page, query = '?mobile=0&nosw=1', last: object | null = null): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (last) await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [LAST_RACE, JSON.stringify(last)] as const);
  await page.goto('/' + query);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  return errors;
}

/** Ce que chaque fonction affiche, et le sous-menu retrouvé en la quittant. */
const SHOWN: Record<Exclude<Feature, 'tutorial'>, string> = {
  race: '.char-grid',
  timeTrial: '.char-grid',
  duo: '.duo-sheet, .char-grid',
  gp: '.gp-menu',
  battle: '.overlay.battle-setup',
  teams: '.char-grid',
  relais: '.char-grid',
  conjugaison: '.char-grid',
  online: '[data-testid=net-lobby]',
  workshop: '.workshop',
  keys: '.controls-screen',
  audio: '.audio-settings:not(.graphics-settings)',
  graphics: '.graphics-settings',
  a11y: '.a11y-settings',
  powers: '.overlay.powers',
  records: '.overlay.records',
  stats: '.overlay.stats',
  cookies: '#consent-banner',
  about: '[data-testid=about-panel]',
  feedback: '[data-testid=fb-panel]',
};
const HOME: Record<string, string> = { '.play-btn': '.hub-play', '.party-btn': '.hub-party', '.options-btn': '.hub-options', '': '.overlay.title' };

for (const s of [
  { w: 1280, h: 720, touch: false },
  { w: 1024, h: 640, touch: false },
  { w: 844, h: 390, touch: true },
  { w: 667, h: 375, touch: true },
  { w: 568, h: 320, touch: true },
]) {
  test(`titre et sous-menus : tout tient, sans défiler (${s.w}×${s.h})`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, hasTouch: s.touch, isMobile: s.touch });
    const check = async (page: Page, what: string): Promise<void> => {
      const bad = await page.evaluate((touch) => {
        const out: string[] = [];
        const o = document.querySelector<HTMLElement>('#hud .overlay:is(.title, .hub):not(.hidden)')!;
        for (const e of [o, o.firstElementChild as HTMLElement]) {
          if (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1) out.push(`défile : ${e.className} ${e.scrollWidth}×${e.scrollHeight} > ${e.clientWidth}×${e.clientHeight}`);
        }
        const vis = [...document.querySelectorAll<HTMLElement>('#hud .overlay:is(.title, .hub):not(.hidden) button, .mute-corner, .overlay.title:not(.hidden) h1')].filter((b) => b.getClientRects().length > 0);
        const boxes = vis.map((b) => ({ b, r: b.getBoundingClientRect(), t: (b.textContent ?? '').trim().slice(0, 24) }));
        for (const { b, r, t } of boxes) {
          if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push(`hors écran : ${t}`);
          if (b.tagName === 'BUTTON' && b.scrollWidth > b.clientWidth + 1) out.push(`texte coupé : ${t}`);
          if (touch && b.tagName === 'BUTTON' && (b.offsetHeight < 44 || b.offsetWidth < 44)) out.push(`trop petit : ${t} ${b.offsetWidth}×${b.offsetHeight}`);
        }
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
          const [a, c] = [boxes[i], boxes[j]];
          const w = Math.min(a.r.right, c.r.right) - Math.max(a.r.left, c.r.left);
          const h = Math.min(a.r.bottom, c.r.bottom) - Math.max(a.r.top, c.r.top);
          if (w > 6 && h > 6) out.push(`se recouvrent : ${a.t} / ${c.t}`);
        }
        return out;
      }, s.touch);
      expect(bad, what).toEqual([]);
    };
    const q = `?mobile=${s.touch ? 1 : 0}&nosw=1&ga=G-TEST000000`;
    // 1re visite : tutoriel proposé, bandeau cookies affiché.
    const first = await ctx.newPage();
    await load(first, q + '&tutoprompt=1');
    await expect(first.locator('.title-tuto')).toBeVisible();
    await expect(first.locator('.title-replay')).toBeHidden();
    await expect(first.locator('.title-stars.ready')).toBeVisible();
    await first.waitForTimeout(250);
    await check(first, '1re visite + cookies');
    await first.getByRole('button', { name: 'Refuser' }).click();
    // Ensuite : « Rejouer », avec le résumé le plus long (2 joueurs).
    const page = await ctx.newPage();
    await load(page, q, { ...lastRace, characterId: 'villepin', characterId2: 'glucksmann', players: s.touch ? 1 : 2, difficulty: '150cc' });
    await expect(page.locator('.title-replay')).toBeVisible();
    await expect(page.locator('.title-stars.ready')).toBeVisible();
    await expect(page.locator('.overlay.title h1')).toContainText('v0.');
    await check(page, 'titre');
    await page.screenshot({ path: `test-results/titre-${s.w}x${s.h}.png` });
    for (const hub of s.touch ? ['play', 'options'] : ['play', 'party', 'options']) {
      await page.locator(`.overlay.title .${hub}-btn`).click();
      await expect(page.locator(`.hub-${hub}`)).toBeVisible();
      await check(page, hub);
      await page.screenshot({ path: `test-results/menu-${hub}-${s.w}x${s.h}.png` });
      await page.locator(`.hub-${hub} .menu-back`).click();
      await expect(page.locator('.overlay.title')).toBeVisible();
    }
    await ctx.close();
  });
}

test('clavier : chaque fonction depuis le titre, Échap ramène d’où l’on vient', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = await load(page, '?mobile=0&nosw=1&ga=G-TEST000000');
  await page.getByRole('button', { name: 'Refuser' }).click();
  await expect(page.locator('.overlay.title .menu-btn')).toHaveText(['Jouer', 'À plusieurs', 'Atelier', 'Options']);
  await expect(selectedEntry(page)).toHaveText('Jouer');
  for (const [i, f] of (Object.keys(SHOWN) as (keyof typeof SHOWN)[]).entries()) {
    const [entry, button] = FEATURES[f];
    // Flèches droite et bas en alternance : les deux parcourent tout.
    await openFeatureByKeys(page, f, entry === '' || i % 2 === 0 ? 'ArrowRight' : 'ArrowLeft');
    const shown = page.locator(SHOWN[f]).first();
    await expect(shown, f).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press('Escape');
    await expect(shown, f).toBeHidden();
    await expect(page.locator(HOME[entry]), f).toBeVisible();
    await expect(page.locator(button), f).toHaveClass(/(^| )selected( |$)/);
    if (entry) {
      await page.keyboard.press('Escape');
      await expect(page.locator('.overlay.title')).toBeVisible();
      await expect(page.locator(`.overlay.title ${entry}`)).toHaveClass(/(^| )selected( |$)/);
    }
  }
  // ↑↓ suit la disposition : Jouer → À plusieurs → Atelier → Options, et retour.
  await page.reload();
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0);
  for (const t of ['À plusieurs', 'Atelier', 'Options']) {
    await page.keyboard.press('ArrowDown');
    await expect(selectedEntry(page)).toHaveText(t);
  }
  for (const t of ['Atelier', 'À plusieurs', 'Jouer']) {
    await page.keyboard.press('ArrowUp');
    await expect(selectedEntry(page)).toHaveText(t);
  }
  // Tabulation : le focus se voit et Entrée n'agit qu'une fois (pas de double appui dans le sous-menu).
  await page.locator('.overlay.title .play-btn').focus();
  await page.keyboard.press('Tab');
  await expect(selectedEntry(page)).toHaveText('À plusieurs');
  expect(await page.locator('.party-btn').evaluate((e) => getComputedStyle(e).outlineStyle)).toBe('solid');
  await page.keyboard.press('Enter');
  await expect(page.locator('.hub-party')).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.locator('.hub-party')).toBeVisible();
  // Tutoriel.
  await page.keyboard.press('Escape');
  await openFeatureByKeys(page, 'tutorial');
  await expect.poll(() => page.evaluate(() => window.__game!.tutorial.active)).toBe(true);
  expect(errors).toEqual([]);
});

test.describe('au doigt', () => {
  const { defaultBrowserType: _d, ...phone } = devices['iPhone 13 landscape'];
  test.use({ ...phone, viewport: { width: 667, height: 375 }, deviceScaleFactor: 1 });

  test('chaque fonction en deux appuis, le bouton « ← Retour » ramène d’où l’on vient', async ({ page }) => {
    test.setTimeout(180_000);
    await page.addInitScript(() => {
      localStorage.setItem('elysee-kart.a2hs-dismissed', '1');
      localStorage.setItem('elysee-kart.silent-tip', '1');
    });
    const errors = await load(page, '?mobile=1&nosw=1&ga=G-TEST000000');
    await page.getByRole('button', { name: 'Refuser' }).tap();
    const back: Partial<Record<Feature, string>> = {
      gp: '.gp-menu .menu-back',
      workshop: '[data-testid=ws-done]',
      audio: '.audio-settings:not(.graphics-settings) .as-back',
      graphics: '.graphics-settings .as-back',
      a11y: '.a11y-settings .as-back',
      battle: '.battle-box .menu-back',
      about: '[data-testid=about-close]',
      feedback: '[data-testid=fb-close]',
    };
    await expect(page.locator('.hub-options .keys-btn')).toBeHidden(); // touches du clavier : inutile au doigt
    for (const f of (Object.keys(SHOWN) as (keyof typeof SHOWN)[]).filter((x) => !['keys', 'duo', 'teamsDuo', 'relaisDuo'].includes(x))) {
      const entry = f === 'online' ? '' : FEATURES[f][0]; // au doigt, « En ligne » s'ouvre depuis le titre
      await openFeature(page, f, 'tap');
      const shown = page.locator(SHOWN[f]).first();
      await expect(shown, f).toBeVisible({ timeout: 15_000 });
      if (f === 'cookies') await page.getByRole('button', { name: 'Refuser' }).tap();
      else if (f === 'online') await page.getByRole('button', { name: /Retour/ }).first().tap();
      else await page.locator(back[f] ?? '.overlay.menu:not(.hidden) .menu-back').tap();
      await expect(shown, f).toBeHidden();
      await expect(page.locator(HOME[entry]), f).toBeVisible();
      if (entry) await page.locator(`${HOME[entry]} .menu-back`).tap();
      await expect(page.locator('.overlay.title')).toBeVisible();
    }
    // Un appui à côté des boutons ne lance rien.
    await page.touchscreen.tap(150, 200);
    await page.waitForTimeout(200);
    await expect(page.locator('.overlay.title')).toBeVisible();
    await openFeature(page, 'tutorial', 'tap');
    await expect.poll(() => page.evaluate(() => window.__game!.tutorial.active)).toBe(true);
    expect(errors).toEqual([]);
  });
});

test('manette : A valide, B revient', async ({ page }) => {
  await page.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
    const pad = { id: 'Manette de test', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons, timestamp: 0 };
    (window as unknown as { __pad: typeof pad }).__pad = pad;
    navigator.getGamepads = () => [pad as unknown as Gamepad, null, null, null];
  });
  await load(page);
  const press = async (i: number): Promise<void> => {
    for (const v of [1, 0]) {
      await page.evaluate(([b, x]) => {
        const p = (window as unknown as { __pad: { buttons: { pressed: boolean; value: number }[] } }).__pad;
        p.buttons[b].pressed = x === 1;
        p.buttons[b].value = x;
      }, [i, v]);
      await page.waitForTimeout(150);
    }
  };
  const [A, B, DOWN] = [0, 1, 13];
  for (let i = 0; i < 3; i++) await press(DOWN);
  await expect(selectedEntry(page)).toHaveText('Options');
  await press(A);
  await expect(page.locator('.hub-options')).toBeVisible();
  await page.locator('.records-btn').hover();
  await press(A);
  await expect(page.locator('.overlay.records')).toBeVisible();
  await press(B);
  await expect(page.locator('.hub-options')).toBeVisible();
  await expect(selectedEntry(page)).toContainText('Records');
  await press(B);
  await expect(page.locator('.overlay.title')).toBeVisible();
});

test('« Rejouer » : absent la 1re fois, puis relance la dernière course en un appui', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await load(page, '?mobile=0&nosw=1&tutoprompt=1');
  const replay = page.getByTestId('title-replay');
  await expect(replay).toBeHidden();
  await expect(page.locator('.title-tuto')).toBeVisible();
  // Une course choisie dans les menus : Merkel, 2e circuit, Détente, 1 tour.
  await openFeature(page, 'race');
  await (await driverCard(page, 'merkel')).click();
  await page.locator('.diff-card').nth(0).click();
  await page.locator('.lap-btn').nth(0).click();
  const card = page.locator('.track-card').nth(1);
  const city = (await card.locator('.track-city').innerText()).trim();
  await card.click();
  await page.locator('.go-btn:not(.gp-go)').click();
  await page.waitForFunction(() => window.__game!.game.mode === 'race', null, { timeout: 30_000 });
  const race = () =>
    page.evaluate(() => {
      const g = window.__game!;
      return { id: g.racers[0].character.id, track: g.game.trackId, diff: g.race.difficulty, laps: g.race.laps, n: g.racers.length };
    });
  const played = await race();
  expect(played).toMatchObject({ id: 'merkel', diff: '50cc', laps: 1, n: 8 });
  // Titre (même sans rechargement) : « Rejouer » remplace la proposition du tutoriel, « Jouer » reste premier.
  for (const reload of [false, true]) {
    if (reload) {
      await page.reload();
      await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
    } else {
      await page.evaluate(() => window.__game!.game.toMenu());
      await page.keyboard.press('Escape');
      await expect(page.locator('.hub-play')).toBeVisible();
      await page.keyboard.press('Escape');
    }
    await expect(page.locator('.title-tuto')).toBeHidden();
    await expect(replay).toHaveText(`↻ RejouerAngela Merkel · ${city} · Détente`);
    await expect(selectedEntry(page)).toHaveText('Jouer');
    const [big, small] = await Promise.all([page.locator('.overlay.title .play-btn').boundingBox(), replay.boundingBox()]);
    expect(big!.height).toBeGreaterThan(small!.height * 1.5);
    await replay.click();
    await page.waitForFunction(() => window.__game!.game.mode === 'race', null, { timeout: 30_000 });
    expect(await race()).toEqual(played);
  }
  expect(errors).toEqual([]);
});

test('« Rejouer » : Bataille à deux et contre-la-montre ; pilote ou circuit disparu : pas de bouton', async ({ browser }) => {
  for (const [last, text] of [
    [{ ...lastRace, mode: 'battle', players: 2, characterId2: 'macron' }, 'Merkel et Macron · Bataille · Campagne'],
    [{ ...lastRace, timeTrial: true, ghost: 'none' }, 'Angela Merkel · Lyon · Contre-la-montre'],
    [{ ...lastRace, characterId: 'perso-00000000' }, ''],
    [{ ...lastRace, trackId: 'atlantide' }, ''],
  ] as const) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    const errors = await load(page, '?mobile=0&nosw=1', last);
    const replay = page.getByTestId('title-replay');
    if (!text) await expect(replay).toBeHidden();
    else {
      await expect(replay).toContainText(text);
      await replay.click();
      await page.waitForFunction(() => window.__game!.game.mode === 'race', null, { timeout: 30_000 });
      const st = await page.evaluate(() => ({ battle: window.__game!.battle !== null, tt: window.__game!.ghost.timeTrial, p: window.__game!.split.players }));
      expect(st).toEqual('mode' in last ? { battle: true, tt: false, p: 2 } : { battle: false, tt: true, p: 1 });
    }
    expect(errors).toEqual([]);
    await ctx.close();
  }
});

test('Entrée relâchée panneau ouvert : l’appui suivant compte', async ({ page }) => {
  const errors = await load(page, '?mobile=0&nosw=1');
  for (const [button, panel] of [['.about-btn', '[data-testid=about-panel]'], ['.feedback-btn', '[data-testid=fb-panel]']]) {
    await page.locator(button).focus();
    for (let i = 0; i < 2; i++) {
      await page.keyboard.down('Enter');
      await expect(page.locator(panel), `${button}, appui ${i + 1}`).toBeVisible({ timeout: 15_000 });
      await page.keyboard.up('Enter'); // le focus est dans le panneau
      await page.keyboard.press('Escape');
      await expect(page.locator(panel)).toBeHidden();
    }
  }
  expect(errors).toEqual([]);
});
