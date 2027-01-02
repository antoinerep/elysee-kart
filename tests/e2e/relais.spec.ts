/**
 * Mode Relais (docs/mode-relais.md) : menus, témoin au clavier, à la manette et au doigt, course de 4 tours jusqu'au tableau
 * final, seul puis à deux sur un kart, « Nouveau relais », « Rejouer », aucun record, rendu au passage.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { driverCard, openFeature, openFeatureByKeys } from './helpers/menu';

const LAST_RACE = 'elysee-kart.last-race.v1';

async function load(page: Page, query = '?mobile=0&nosw=1'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('elysee-kart.a2hs-dismissed', '1');
    localStorage.setItem('elysee-kart.silent-tip', '1');
  });
  await page.goto('/' + query);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  return errors;
}

const racing = (page: Page): Promise<unknown> => page.waitForFunction(() => window.__game!.game.mode === 'race' && !window.__game!.race.demo, null, { timeout: 30_000 });
const go = (page: Page): Promise<unknown> => page.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 30_000 });
const mine = (page: Page) =>
  page.evaluate(() => {
    const g = window.__game!;
    const r = g.race.player;
    return { pilot: r.character.id, active: r.relais!.active, passes: r.relais!.passes, success: r.relais!.success, item: r.item, drivers: r.relais!.drivers.map((d) => d.id), laps: g.race.laps, n: g.race.racers.length, views: g.game.localPlayers, two: !!g.game.crew };
  });

/** Pose le kart à `s` secondes de la ligne, tour bouclé, conduit par l'ordinateur : seul le témoin reste à jouer. */
const nearLine = (page: Page, s: number): Promise<void> =>
  page.evaluate((s) => {
    const { race, track } = window.__game!;
    const k = race.karts[0];
    const it = (race as any).internals[0];
    const v = 24;
    const t = 1 - (s * v) / track.length;
    const p = track.centerline.getPointAt(t);
    const d = track.centerline.getTangentAt(t);
    it.crossedStart = true;
    race.player.nextCheckpoint = 0;
    it.prevT = k.trackT = t;
    k.position.set(p.x, (track.sampleGround(p.x, p.z)?.height ?? p.y) + 0.02, p.z);
    k.prevPosition.copy(k.position);
    k.yaw = k.prevYaw = Math.atan2(d.x, d.z);
    k.velocity.set(d.x * v, 0, d.z * v);
    k.speed = v;
    race.setAutopilot(0, true);
  }, s);
const inWindow = (page: Page): Promise<unknown> => page.waitForFunction(() => { const h = window.__game!.race.handoffOf(0)!; return h.zone && h.eta < 0.38; }, null, { polling: 'raf' });
const passed = (page: Page, n: number): Promise<unknown> => page.waitForFunction((n) => window.__game!.race.player.relais!.passes >= n, n, { polling: 'raf' });
/** Message bref (1,8 s) : guetté à chaque image, sinon une machine chargée le manque. */
const noted = (page: Page, text: string): Promise<unknown> =>
  page.waitForFunction((t) => document.querySelector('[data-testid="relais-note"]')?.textContent === t, text, { polling: 'raf' });

/**
 * Joue toute la course en accéléré, vraie physique : l'ordinateur tient le volant, le joueur (à deux : celui qui part)
 * prend chaque témoin dans la fenêtre. Va jusqu'au tableau final.
 */
async function playToEnd(page: Page): Promise<void> {
  await page.evaluate(() => {
    const G = window.__game!;
    const g = G.game as any;
    const race = G.race;
    race.setAutopilot(0, true);
    const mk = (useItem: boolean) => ({ steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem, useSignature: false });
    const tick = (): void => {
      if (G.race !== race || race.player.finished) {
        g.setVirtualInput(null);
        g.setVirtualInput(null, 1);
        return;
      }
      for (let i = 0; i < 60 && !race.player.finished; i++) {
        const h = race.handoffOf(0)!;
        const press = h.zone && h.eta < 0.3;
        const taker = g.crew ? g.crew.holder : 0;
        const a = mk(press && taker === 0);
        const b = mk(press && taker === 1);
        g.setVirtualInput(a, 0);
        if (g.crew) g.setVirtualInput(b, 1);
        race.step(1 / 120, g.crew ? g.crewInput(g.crew, a, b) : a);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.waitForFunction(() => window.__game!.race.player.finished, null, { timeout: 200_000 });
  await expect(page.locator('.overlay.results')).toBeVisible({ timeout: 15_000 });
  await page.evaluate(() => window.__game!.race.finalize());
}

/** Rien ne sort de l'écran, n'est coupé, ni ne se recouvre parmi `sels`. */
const problems = (page: Page, sels: string): Promise<string[]> =>
  page.evaluate((s) => {
    const out: string[] = [];
    // Circuits sur téléphone : une rangée qui défile au doigt, seule la partie visible d'une carte compte.
    const shown = (e: HTMLElement): { left: number; right: number; top: number; bottom: number } => {
      const b = e.getBoundingClientRect();
      const list = e.closest<HTMLElement>('.track-list');
      if (!list || list.scrollWidth <= list.clientWidth || !/auto|scroll/.test(getComputedStyle(list).overflowX)) return b;
      const x = list.getBoundingClientRect().left;
      return { left: Math.max(b.left, x), right: Math.min(b.right, x + list.clientWidth), top: b.top, bottom: b.bottom };
    };
    const r = [...document.querySelectorAll<HTMLElement>(s)]
      .filter((e) => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 0 && (e.textContent || !/popup/.test(e.className)))
      .map((e) => ({ n: `${e.className} « ${(e.textContent ?? '').trim().slice(0, 24)} »`, e, b: shown(e) }))
      .filter((x) => x.b.right > x.b.left);
    r.forEach((x, i) => {
      if (x.b.left < -1 || x.b.top < -1 || x.b.right > innerWidth + 1 || x.b.bottom > innerHeight + 1) out.push(`hors écran : ${x.n}`);
      if (/^(BUTTON|TD)$/.test(x.e.tagName) && x.e.scrollWidth > x.e.clientWidth + 1) out.push(`texte coupé : ${x.n}`);
      for (const y of r.slice(i + 1)) {
        if (x.e.contains(y.e) || y.e.contains(x.e)) continue;
        const w = Math.min(x.b.right, y.b.right) - Math.max(x.b.left, y.b.left);
        const h = Math.min(x.b.bottom, y.b.bottom) - Math.max(x.b.top, y.b.top);
        if (w > 1 && h > 1) out.push(`se recouvrent : ${x.n} / ${y.n}`);
      }
    });
    return out;
  }, sels);

const HUD = '.rl-roles, .rl-gauge, .rl-next, .rl-note, .rl-badge, .hud-item-slot, .hud-item-name, .hud-sig, .hud-timer > div, .hud-pos, .hud-speed, .hud-minimap, .mk-top, .mk-btn';

async function checkBoard(page: Page): Promise<void> {
  await expect(page.getByTestId('relais-results').locator('tr')).toHaveCount(8);
  await expect(page.getByTestId('relais-results').locator('tr.me')).toHaveCount(1);
  await expect(page.locator('.results-table')).toBeHidden();
  await expect(page.locator('.results .menu-btn:not(.hidden)')).toHaveText(['Nouveau relais', 'Changer de pilotes', 'Menu']);
  await page.waitForTimeout(400);
  expect(await problems(page, '.results-box h1, .relais-results td, .results .menu-btn')).toEqual([]);
}

test('seul, au clavier et à la manette : choix, témoin, 4 tours, tableau, « Nouveau relais », « Rejouer »', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await load(page);
  const title = page.locator('.overlay.menu:not(.hidden) h2');
  await openFeatureByKeys(page, 'relais');
  await expect(title).toHaveText('Relais : ton 1er pilote');
  await page.keyboard.press('Enter');
  await expect(title).toHaveText('Relais : ton 2e pilote');
  await page.keyboard.press('Escape');
  await expect(title).toHaveText('Relais : ton 1er pilote');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(title).toHaveText('Relais : choisis ton circuit');
  await expect(page.locator('.relais-lap-btn')).toHaveText(['2 tours', '4 tours']);
  await expect(page.locator('.relais-lap-btn.selected')).toHaveText('4 tours');
  await expect(page.locator('.laps-row')).toBeHidden();
  // Aucun record affiché ; seule la mention du circuit réservé à la course simple (Les Marches du pouvoir).
  expect((await page.locator('.track-rec').allTextContents()).join('')).toBe('Course simple seulement');
  await page.locator('.track-card').first().click(); // circuit d'essai, le plus court
  await page.locator('.go-btn:not(.gp-go)').click();
  await racing(page);
  const first = await mine(page);
  expect(first).toMatchObject({ active: 0, passes: 0, laps: 4, n: 8, views: 1, two: false });
  expect(first.drivers[0]).not.toBe(first.drivers[1]);
  const note = page.getByTestId('relais-note');
  await expect(note).toContainText(/ part, .+ attend\.$/);
  await go(page);

  // Clavier : l'appui réussit et n'utilise pas l'objet, même tenu ; relâché puis appuyé, il l'utilise.
  await page.evaluate(() => window.__game!.giveItem(0, 'bouclier'));
  await nearLine(page, 3.5);
  await expect(note).toContainText(/^Témoin dans un instant : .+ se prépare\. Touche .+ sur la ligne !$/);
  await inWindow(page);
  expect(await problems(page, HUD)).toEqual([]);
  await page.keyboard.down('KeyX');
  await Promise.all([passed(page, 1), noted(page, 'Passation réussie !')]);
  await page.waitForTimeout(400);
  expect(await mine(page)).toMatchObject({ pilot: first.drivers[1], active: 1, passes: 1, success: 1, item: 'bouclier' });
  await page.keyboard.up('KeyX');
  await expect(page.getByTestId('relais-gauge')).toBeHidden();
  await page.evaluate(() => { const r = window.__game!.race; r.setAutopilot(0, false); });
  await page.waitForTimeout(100); // le relâchement doit être vu par au moins une image
  await page.keyboard.press('KeyX', { delay: 80 });
  await expect.poll(async () => (await mine(page)).item).toBeNull();

  // Manette (bouton 2), puis un passage sans appui.
  await page.evaluate(() => {
    const pad = { index: 0, connected: true, id: 'test', mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })) };
    (window as any).pad = pad;
    navigator.getGamepads = () => [pad as unknown as Gamepad, null, null, null];
  });
  await nearLine(page, 1.4);
  await inWindow(page);
  await page.evaluate(() => ((window as any).pad.buttons[2].pressed = true));
  await Promise.all([passed(page, 2), noted(page, 'Passation réussie !')]);
  await page.evaluate(() => ((window as any).pad.buttons[2].pressed = false));
  await nearLine(page, 1);
  await passed(page, 3);
  await expect(note).toContainText(/^Témoin passé\. À .+ !$/);
  await expect(page.getByTestId('relais-next')).toBeHidden(); // dernier tour : plus personne n'attend
  expect(await mine(page)).toMatchObject({ passes: 3, success: 2, active: 1 });

  // Une course entière, puis les boutons du tableau.
  // La manette reste branchée : la débrancher en course met en pause (gamepad.spec.ts).
  await page.evaluate(() => window.__game!.game.restartRace());
  await go(page);
  await playToEnd(page);
  expect(await mine(page)).toMatchObject({ passes: 3, success: 3, active: 1, drivers: first.drivers });
  await checkBoard(page);
  await expect(page.getByTestId('relais-results').locator('tr.me')).toContainText('3/3');
  expect(await page.evaluate(() => [localStorage.getItem('elysee-kart.records.v1'), localStorage.getItem('elysee-kart.ghosts.v1')])).toEqual([null, null]);
  await page.waitForTimeout(1100); // écran de fin : rien ne se valide tout de suite
  await page.keyboard.press('Enter');
  await expect(page.locator('.overlay.results')).toBeHidden();
  expect(await mine(page)).toEqual({ ...first, item: null });
  await go(page);
  await page.evaluate(() => window.__game!.race.finalize());
  await page.locator('.results .menu-btn', { hasText: 'Changer de pilotes' }).click();
  await expect(title).toHaveText('Relais : ton 1er pilote');

  await page.reload();
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  await expect(page.getByTestId('title-replay')).toContainText('Relais');
  await page.getByTestId('title-replay').click();
  await racing(page);
  expect(await mine(page)).toEqual({ ...first, item: null });
  expect(JSON.parse((await page.evaluate((k) => localStorage.getItem(k), LAST_RACE))!)).toMatchObject({ mode: 'relais', players: 1, laps: 4 });

  // Course simple ensuite : plus aucune trace du mode.
  await page.evaluate(() => window.__game!.startRace({ skipCountdown: true, trackId: 'test' }));
  await page.waitForTimeout(300);
  await expect(page.getByTestId('relais-next')).toBeHidden();
  await page.evaluate(() => window.__game!.race.finalize());
  await expect(page.locator('.results-box h1')).toHaveText('Classement');
  await expect(page.locator('.results .menu-btn:not(.hidden)')).toHaveText(['Rejouer', /Revoir/, 'Circuit suivant', 'Menu']);
  expect(errors).toEqual([]);
});

test('à deux sur un kart : plein écran, rôles inversés à chaque passage, 4 tours, tableau', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await load(page);
  const title = page.locator('.overlay.menu:not(.hidden) h2');
  await openFeature(page, 'relaisDuo');
  await expect(title).toHaveText('Joueur 1 : tu pars en premier');
  await expect(page.locator('.split-row')).toBeHidden();
  await page.locator('.char-card[data-char=philippe]').click();
  await expect(title).toHaveText('Joueur 2 : tu prends le relais');
  await (await driverCard(page, 'washington')).click();
  await expect(title).toHaveText('Relais : choisissez votre circuit');
  await page.locator('.track-card').first().click();
  await page.locator('.go-btn:not(.gp-go)').click();
  await racing(page);
  expect(await mine(page)).toMatchObject({ drivers: ['philippe', 'washington'], views: 1, two: true, laps: 4 });
  const roles = page.locator('.rl-roles:not(.fusion)');
  await expect(roles).toHaveText('J1 conduit · J2 lance objets et pouvoirs');
  await go(page);
  await page.evaluate(() => window.__game!.giveItem(0, 'bouclier'));
  // Le conducteur (J1, touche X) ne peut pas lancer l'objet ; J2 ne dirige pas (J = gauche).
  await page.keyboard.press('KeyX', { delay: 80 });
  await expect(page.getByTestId('relais-note')).toHaveText('C’est ton équipier qui lance objets et pouvoirs !');
  await page.keyboard.down('KeyJ');
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.__game!.race.player.input.steer)).toBe(0);
  await page.keyboard.up('KeyJ');
  expect((await mine(page)).item).toBe('bouclier');
  // Pouvoir : pas pour le conducteur (J1, touche E), seulement pour J2 (touche O, affichée sous la jauge).
  const charge = () => page.evaluate(() => window.__game!.race.player.signatureCharge);
  await page.evaluate(() => { window.__game!.race.player.signatureCharge = 1; });
  await expect(page.locator('.hud-sig-key').first()).toContainText('O');
  await page.keyboard.press('KeyE', { delay: 80 });
  expect(await charge()).toBe(1);
  await page.keyboard.press('KeyO', { delay: 80 });
  await expect.poll(charge).toBeLessThan(0.5);
  await nearLine(page, 3.5);
  await expect(page.getByTestId('relais-note')).toContainText(/^J2, à toi ! Touche U sur la ligne !$/);
  await inWindow(page);
  expect(await problems(page, HUD)).toEqual([]);
  await page.keyboard.down('KeyU');
  // Dès le passage, l'ordinateur rend le volant : sinon il lancerait lui-même l'objet.
  await page.waitForFunction(() => { const r = window.__game!.race; if (r.player.relais!.passes < 1) return false; r.setAutopilot(0, false); return true; }, null, { polling: 'raf' });
  await page.keyboard.up('KeyU');
  await expect(roles).toHaveText('J2 conduit · J1 lance objets et pouvoirs');
  expect(await mine(page)).toMatchObject({ pilot: 'washington', success: 1, item: 'bouclier' });
  await page.waitForTimeout(1100);
  await page.keyboard.press('KeyX', { delay: 80 }); // J1 tient maintenant l'objet
  await expect.poll(async () => (await mine(page)).item).toBeNull();
  // Pause : pas de réglage de partage d'écran.
  await page.keyboard.press('Escape');
  await expect(page.locator('.overlay.pause')).toBeVisible();
  await page.locator('.pause-settings').click();
  await expect(page.locator('.pause-split')).toBeHidden();
  await page.evaluate(() => { window.__game!.game.setPaused(false); window.__game!.game.restartRace(); });
  await go(page);
  await playToEnd(page);
  expect(await mine(page)).toMatchObject({ passes: 3, success: 3, two: true });
  await checkBoard(page);
  await page.locator('.results .menu-btn', { hasText: 'Menu' }).click();
  await expect(page.locator('.hub-party')).toBeVisible();
  expect(errors).toEqual([]);
});

test('rendu sur Paris : 8 modèles visibles, moins de 150 draw calls, rien de créé au passage', async ({ page }) => {
  test.setTimeout(120_000);
  await load(page);
  await page.evaluate(() => window.__game!.startRace({ mode: 'relais', characterId: 'philippe', characterId2: 'washington', trackId: 'paris', skipCountdown: true }));
  await page.waitForTimeout(3000);
  const info = () =>
    page.evaluate(() => {
      const G = window.__game!;
      const g = G.game as any;
      let n = 0;
      G.game.scene.traverse(() => n++);
      const all = [...g.models, ...g.cast.models];
      return { objects: n, visible: all.filter((m: any) => m.root.visible).length, total: all.length, geometries: g.renderer.info.memory.geometries, programs: g.renderer.info.programs.length, draws: G.stats.drawCalls };
    });
  const before = await info();
  expect(before).toMatchObject({ visible: 8, total: 16 });
  // Un passage sans autre effet : temps d'image du changement comparé à la course.
  await nearLine(page, 1.2);
  const frames = await page.evaluate(
    () =>
      new Promise<{ swap: number; work: number }>((done) => {
        const G = window.__game!;
        let last = performance.now();
        let swap = 0;
        let n = 0;
        const tick = (now: number): void => {
          if (G.race.player.relais!.passes > 0) {
            swap = Math.max(swap, now - last);
            if (++n > 12) return done({ swap, work: 0 });
          }
          last = now;
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
  const after = await info();
  console.info(`image la plus longue après le passage : ${frames.swap.toFixed(1)} ms ; ${after.draws} draw calls`);
  expect(after).toMatchObject({ objects: before.objects, visible: 8, geometries: before.geometries, programs: before.programs });
  expect(Math.max(before.draws, after.draws)).toBeLessThan(150);
  // Tous les bots passent aussi : toujours 8 modèles.
  await page.evaluate(() => { const r = window.__game!.race; for (let i = 0; i < 120 * 100; i++) r.step(1 / 120, r.player.input); });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__game!.race.racers.every((r) => r.relais!.passes > 0))).toBe(true);
  expect(await info()).toMatchObject({ objects: before.objects, visible: 8 });
});

test.describe('téléphone', () => {
  const { defaultBrowserType: _d, ...phone } = devices['iPhone 13 landscape'];
  test.use({ ...phone, deviceScaleFactor: 2 });
  for (const s of [
    { w: 844, h: 390 },
    { w: 568, h: 320 },
  ]) {
    test(`au doigt, ${s.w}×${s.h} : témoin, 4 tours, tableau`, async ({ page }) => {
      test.setTimeout(300_000);
      await page.setViewportSize({ width: s.w, height: s.h });
      const errors = await load(page, '?mobile=1&nosw=1');
      await page.locator('.title-main .party-btn, .title-entries .party-btn').first().tap();
      // Au doigt, « À plusieurs » ouvre le jeu en ligne : aucun mode à deux sur l'écran.
      await expect(page.locator('.net-home')).toBeVisible({ timeout: 15_000 });
      await expect(page.locator('.hub-party')).toBeHidden();
      await page.getByRole('button', { name: /Retour/ }).first().tap();
      await expect(page.locator('.overlay.title')).toBeVisible();
      await openFeature(page, 'relais', 'tap');
      for (const c of ['philippe', 'washington']) {
        await (await driverCard(page, c, 'tap')).tap();
        await page.locator('.pick-btn').tap();
      }
      await expect(page.locator('.relais-lap-btn')).toHaveCount(2);
      expect(await problems(page, '.track-card, .variant-row, .diff-card, .relais-laps-row, .go-btn')).toEqual([]);
      await page.locator('.track-card').first().tap();
      await page.locator('.overlay.menu:not(.hidden) .go-btn').tap();
      await racing(page);
      await go(page);
      await page.evaluate(() => window.__game!.giveItem(0, 'censure'));
      await Promise.all([nearLine(page, 3.5), noted(page, 'Washington se prépare : touche le témoin sur la ligne !')]);
      await page.waitForFunction(() => window.__game!.race.handoffOf(0)!.zone, null, { polling: 'raf' });
      await expect(page.locator('.mk-item')).toHaveText('TÉMOIN');
      expect(await problems(page, HUD)).toEqual([]);
      await nearLine(page, 1.2);
      // Vrai événement tactile, envoyé dans la page : l'aller-retour de Playwright mangerait la fenêtre.
      await page.evaluate(
        () =>
          new Promise<void>((done) => {
            const b = document.querySelector<HTMLElement>('.mk-item')!;
            const c = b.getBoundingClientRect();
            const o = { bubbles: true, cancelable: true, pointerId: 77, pointerType: 'touch', clientX: c.x + c.width / 2, clientY: c.y + c.height / 2 };
            const wait = (): void => {
              const h = window.__game!.race.handoffOf(0)!;
              if (!h.zone || h.eta > 0.3) return void requestAnimationFrame(wait);
              b.dispatchEvent(new PointerEvent('pointerdown', o));
              setTimeout(() => { b.dispatchEvent(new PointerEvent('pointerup', o)); done(); }, 80);
            };
            wait();
          }),
      );
      await passed(page, 1);
      await expect.poll(async () => (await mine(page)).success).toBe(1);
      expect((await mine(page)).item).toBe('censure');
      await expect(page.locator('.mk-item')).toHaveText('OBJET');
      await playToEnd(page);
      expect(await mine(page)).toMatchObject({ passes: 3, success: 3 });
      await checkBoard(page);
      const fit = await page.locator('.results-box').evaluate((e) => [e.scrollHeight - e.clientHeight, document.documentElement.scrollHeight - innerHeight]);
      expect(Math.max(...fit), 'le tableau tient sans défiler').toBeLessThanOrEqual(1);
      expect(errors).toEqual([]);
    });
  }
});
