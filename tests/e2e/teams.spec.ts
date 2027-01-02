/**
 * Mode Coalitions (DESIGN §17), seul contre les bots puis à deux sur un écran : menu → pilote et camp → course → tableau final → « Nouveau scrutin »,
 * au clavier, à la souris et au doigt ; aucun record ni fantôme ; « Rejouer » retrouve le mode et le choix de camp.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { driverCard, openFeature, openFeatureByKeys, duoGrid } from './helpers/menu';

const RECORDS = 'elysee-kart.records.v1';
const GHOSTS = 'elysee-kart.ghosts.v1';
const LAST_RACE = 'elysee-kart.last-race.v1';

async function load(page: Page, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (sessionStorage.getItem('teams-init')) return;
    sessionStorage.setItem('teams-init', '1');
    localStorage.setItem('elysee-kart.laps', '1');
    localStorage.setItem('elysee-kart.a2hs-dismissed', '1');
    localStorage.setItem('elysee-kart.silent-tip', '1');
  });
  await page.goto('/' + query);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  return errors;
}

const racing = (page: Page): Promise<unknown> => page.waitForFunction(() => window.__game!.game.mode === 'race' && !window.__game!.race.demo, null, { timeout: 30_000 });
const state = (page: Page) =>
  page.evaluate(() => {
    const g = window.__game!;
    const mine = g.racers[0].team;
    return { pilot: g.racers[0].character.id, team: mine, rank: g.racers[0].rank, track: g.game.trackId, allies: g.racers.filter((r) => r.team === mine).length, n: g.racers.length };
  });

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

/** Rien ne sort de l'écran, ne défile, ni ne se recouvre parmi `sels`. */
async function layoutProblems(page: Page, sels: string): Promise<string[]> {
  return page.evaluate((s) => {
    const out: string[] = [];
    const r = [...document.querySelectorAll<HTMLElement>(s)]
      .filter((e) => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 0)
      .map((e) => ({ n: `${e.className} « ${(e.textContent ?? '').trim().slice(0, 20)} »`, e, b: e.getBoundingClientRect() }));
    r.forEach((x, i) => {
      if (x.b.left < -1 || x.b.top < -1 || x.b.right > innerWidth + 1 || x.b.bottom > innerHeight + 1) out.push(`hors écran : ${x.n}`);
      if (x.e.tagName === 'BUTTON' && x.e.scrollWidth > x.e.clientWidth + 1) out.push(`texte coupé : ${x.n}`);
      for (const y of r.slice(i + 1)) {
        if (x.e.contains(y.e) || y.e.contains(x.e)) continue;
        const w = Math.min(x.b.right, y.b.right) - Math.max(x.b.left, y.b.left);
        const h = Math.min(x.b.bottom, y.b.bottom) - Math.max(x.b.top, y.b.top);
        if (w > 1 && h > 1) out.push(`se recouvrent : ${x.n} / ${y.n}`);
      }
    });
    return out;
  }, sels);
}

test('au clavier : camp choisi, course, tableau final, « Nouveau scrutin », aucun record', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = await load(page, '?mobile=0&nosw=1');
  await openFeatureByKeys(page, 'teams');
  await expect(page.locator('.char-card .team-badge')).toHaveCount(await page.locator('.char-card').count());
  await expect(page.locator('.char-card[data-char=merkel] .team-badge')).toHaveText('Sans boussole');
  expect(await page.locator('.char-grid').textContent()).not.toMatch(/Libre/i);
  // Philippe (sans boussole) est proposé d'office : Entrée donne la main au sélecteur de camp.
  const row = page.getByTestId('team-row');
  await expect(row.locator('.team-btn.selected')).toHaveText('Peu importe');
  await page.keyboard.press('Enter');
  await expect(row).toHaveClass(/active/);
  await expect(page.locator('.char-box h2')).toHaveText('Choisis ton camp');
  await page.keyboard.press('Escape');
  await expect(row).not.toHaveClass(/active/);
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await expect(row.locator('.team-btn.selected')).toHaveText('Droite ›');
  expect(await badgeProblems(page)).toEqual([]);
  await page.screenshot({ path: 'test-results/coalitions-pilote-1280.png' });
  await page.keyboard.press('Enter');
  await expect(page.locator('.overlay.menu:not(.hidden) h2')).toHaveText('Coalitions : choisis ton circuit');
  expect((await page.locator('.track-rec').allTextContents()).join('')).toBe('');
  await page.keyboard.press('Enter');
  await racing(page);
  const first = await state(page);
  expect(first).toMatchObject({ pilot: 'philippe', team: 'droite', rank: 8, allies: 4, n: 8 });

  await page.waitForFunction(() => window.__game!.race.raceTime > 6, null, { timeout: 40_000 });
  const band = page.getByTestId('team-band');
  await expect(band).toBeVisible();
  await expect(band).toHaveText(/^‹GAUCHE\d+–\d+DROITE›$/);
  await expect(band.locator('.mine')).toContainText('DROITE');
  const total = (await band.locator('.tm-score').allTextContents()).map(Number);
  expect(total[0] + total[1]).toBe(39);
  await expect(page.locator('.hud-pos')).toHaveText(/^\der? ?e? ?· \d+ pts?$/);
  await expect(page.locator('.hud-rank-row .tm-chip')).toHaveCount(8);
  await page.evaluate(() => window.__game!.giveItem(0, 'censure'));
  expect(await layoutProblems(page, '.hud-teams, .hud-item-slot, .hud-item-name, .hud-sig, .hud-timer, .hud-ranking, .hud-pos, .hud-minimap')).toEqual([]);
  // Zone de vision protégée : le bandeau reste au-dessus de 20 % de la hauteur.
  const b = (await band.boundingBox())!;
  expect(b.y + b.height).toBeLessThanOrEqual(720 * 0.2);
  await page.screenshot({ path: 'test-results/coalitions-course-1280.png' });

  await finishRace(page);
  const title = page.locator('.results-box h1');
  if (await page.evaluate(() => window.__game!.race.phase !== 'finished')) {
    await expect(page.locator('.tm-line')).toHaveText(/^Vote enregistré : \d+ pts?\. On attend les autres bulletins\.$/);
    await expect(page.locator('.tm-face')).toHaveCount(0);
    await expect(title).toHaveText('Dépouillement en cours…');
    await expect(page.locator('.tm-col.won')).toHaveCount(0);
    await page.screenshot({ path: 'test-results/coalitions-depouillement-1280.png' });
  }
  await page.evaluate(() => window.__game!.race.finalize());
  await expect(title).toHaveText(/^Majorité pour Rive (gauche|droite) !$/);
  const sums = [Number(await page.getByTestId('team-total-gauche').textContent()), Number(await page.getByTestId('team-total-droite').textContent())];
  expect(sums[0] + sums[1]).toBe(39);
  await expect(title).toHaveText(`Majorité pour Rive ${sums[0] > sums[1] ? 'gauche' : 'droite'} !`);
  await expect(page.locator('.tm-col tbody tr')).toHaveCount(8);
  await expect(page.locator('.tm-col.droite tr.me')).toHaveCount(1);
  await expect(page.locator('.results-table')).toBeHidden();
  expect(await layoutProblems(page, '.results-box h1, .tm-face, .tm-line, .tm-col, .results .menu-btn')).toEqual([]);
  await expect(page.locator('.tm-faces.droite .tm-face, .tm-faces.gauche .tm-face')).toHaveCount(4);
  await page.screenshot({ path: 'test-results/coalitions-final-1280.png' });
  expect(await page.evaluate(([r, g]) => [localStorage.getItem(r), localStorage.getItem(g)], [RECORDS, GHOSTS])).toEqual([null, null]);

  // « Nouveau scrutin » (bouton sélectionné) : même circuit, même pilote, même camp.
  await expect(page.locator('.results .menu-btn.selected')).toHaveText('Nouveau scrutin');
  await page.waitForTimeout(1100); // écran de fin : rien ne se valide tout de suite
  await page.keyboard.press('Enter');
  await expect(page.locator('.overlay.results')).toBeHidden();
  await page.waitForFunction(() => window.__game!.race.phase === 'countdown');
  expect(await state(page)).toEqual(first);

  // « Changer de pilote », puis une course simple : plus aucune trace du mode.
  await page.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 30_000 });
  await page.evaluate(() => window.__game!.race.finalize());
  await page.locator('.results .menu-btn', { hasText: 'Changer de pilote' }).click();
  await expect(page.locator('.char-grid')).toBeVisible();
  await expect(row.locator('.team-btn.selected')).toHaveText('Droite ›');
  await page.keyboard.press('Escape');
  await page.locator('.solo-btn').click();
  await expect(page.locator('.team-badge')).toHaveCount(0);
  await expect(row).toBeHidden();
  await page.evaluate(() => window.__game!.startRace({ skipCountdown: true, trackId: 'test' }));
  await page.waitForTimeout(500);
  await expect(band).toBeHidden();
  await expect(page.locator('.hud-pos')).toHaveText(/ \/ 8$/);
  await page.evaluate(() => window.__game!.race.finalize());
  await expect(title).toHaveText('Classement');
  await expect(page.locator('.results-table tr')).toHaveCount(8);
  await expect(page.locator('.results .menu-btn:not(.hidden)')).toHaveText(['Rejouer', /Revoir/, 'Circuit suivant', 'Menu']);
  expect(errors).toEqual([]);
});

test('à la souris : un pilote à camp imposé, puis « Rejouer » garde le mode et « Peu importe »', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await load(page, '?mobile=0&nosw=1');
  await openFeature(page, 'teams');
  const row = page.getByTestId('team-row');
  await page.locator('.char-card[data-char=melenchon]').hover();
  await expect(row).toContainText('Son camp : ‹ Rive gauche');
  await expect(row.locator('.team-btn:not(.hidden)')).toHaveCount(0);
  await page.locator('.char-card[data-char=melenchon]').click();
  await expect(page.locator('.track-list')).toBeVisible(); // aucun choix à faire
  await page.keyboard.press('Escape');
  await expect(row).toBeVisible(); // l'écran pilote est revenu : sinon l'onglet serait changé à tort
  // Sans boussole : le clic donne la main au sélecteur, et survoler d'autres cartes n'y change rien.
  await (await driverCard(page, 'merkel')).click();
  await expect(row).toHaveClass(/active/);
  await page.locator('.char-card[data-char=trump]').hover();
  await expect(page.locator('.char-card.selected')).toHaveAttribute('data-char', 'merkel');
  await row.locator('.team-btn.auto').click();
  await expect(page.locator('.track-list')).toBeVisible();
  await page.locator('.overlay.menu:not(.hidden) .go-btn').click();
  await racing(page);
  expect(await state(page)).toMatchObject({ pilot: 'merkel', allies: 4, rank: 8 });
  expect(JSON.parse((await page.evaluate((k) => localStorage.getItem(k), LAST_RACE))!)).toMatchObject({ mode: 'teams', team: 'auto' });

  await page.reload();
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  const replay = page.getByTestId('title-replay');
  await expect(replay).toContainText('Coalitions');
  await replay.click();
  await racing(page);
  expect(await state(page)).toMatchObject({ pilot: 'merkel', allies: 4, rank: 8, n: 8 });
  expect(JSON.parse((await page.evaluate((k) => localStorage.getItem(k), LAST_RACE))!)).toMatchObject({ mode: 'teams', team: 'auto' });
  expect(errors).toEqual([]);
});

test.describe('téléphone', () => {
  const { defaultBrowserType: _d, ...phone } = devices['iPhone 13 landscape'];
  test.use({ ...phone, deviceScaleFactor: 2 });
  for (const s of [
    { w: 568, h: 320 },
    { w: 667, h: 375 },
    { w: 844, h: 390 },
  ]) {
    test(`au doigt, ${s.w}×${s.h} : camp, course, tableau final`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: s.w, height: s.h });
      const shot = (n: string): Promise<unknown> => page.screenshot({ path: `test-results/coalitions-${n}-${s.w}.png` });
      const errors = await load(page, '?mobile=1&nosw=1');
      await page.evaluate(() => localStorage.setItem('elysee-kart.laps', '3'));
      await page.reload();
      await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
      await page.locator('.overlay.title .title-main .play-btn').tap();
      await expect(page.locator('.teams-btn')).toBeVisible();
      await shot('modes');
      await page.locator('.teams-btn').tap();
      await (await driverCard(page, 'merkel', 'tap')).tap();
      const row = page.getByTestId('team-row');
      await row.locator('.team-btn.gauche').tap(); // camp touché d'abord : « Choisir » suffit ensuite
      await expect(row.locator('.team-btn.selected')).toHaveText('‹ Gauche');
      await page.waitForTimeout(600);
      expect(await layoutProblems(page, '.char-bottom .cd-head, .char-preview, .cd-stats, .cd-sig, .team-btn, .pick-btn')).toEqual([]);
      for (const b of await row.locator('.team-btn').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await badgeProblems(page)).toEqual([]);
      await shot('pilote');
      await page.locator('.pick-btn').tap();
      await expect(page.locator('.track-list')).toBeVisible();
      await page.locator('.overlay.menu:not(.hidden) .go-btn').tap();
      await racing(page);
      expect(await state(page)).toMatchObject({ team: 'gauche', allies: 4 });
      await page.waitForFunction(() => window.__game!.race.raceTime > 3, null, { timeout: 40_000 });
      await page.evaluate(() => window.__game!.giveItem(0, 'censure'));
      const band = page.getByTestId('team-band');
      await expect(band.locator('.tm-name').first()).toBeHidden();
      // Pire cas de largeur : 1er, 10 points (HUD figé pour que le texte posé tienne).
      await page.evaluate(() => {
        window.__game!.game.setPaused(true);
        document.querySelector('.overlay.pause')!.classList.add('hidden');
        document.querySelector('.hud-pos-num')!.textContent = '1er';
        document.querySelector('.hud-pos-total')!.textContent = ' · 10 pts';
      });
      await page.waitForTimeout(200);
      expect(await layoutProblems(page, '.hud-teams, .hud-item-slot, .hud-item-name, .hud-sig, .hud-timer > div, .hud-pos, .hud-speed, .hud-minimap, .mk-top')).toEqual([]);
      await shot('course');
      await page.evaluate(() => window.__game!.game.setPaused(false));
      await page.evaluate(() => window.__game!.race.finalize());
      await expect(page.locator('.results-box h1')).toHaveText(/^Majorité pour/);
      await page.waitForTimeout(300);
      await expect(page.locator('.tm-col tbody tr').last()).toBeVisible();
      await expect(page.getByTestId('team-total-droite')).toBeVisible();
      expect(await layoutProblems(page, '.results-box h1, .tm-face, .tm-line, .tm-col, .results .menu-btn, .hud-minimap')).toEqual([]);
      const fit = await page.locator('.results-box').evaluate((e) => [e.scrollHeight - e.clientHeight, document.documentElement.scrollHeight - innerHeight]);
      expect(Math.max(...fit), 'le tableau tient sans défiler').toBeLessThanOrEqual(1);
      await shot('final');
      await page.waitForTimeout(1100); // écran de fin : rien ne se valide tout de suite
      await page.locator('.results .menu-btn', { hasText: 'Nouveau scrutin' }).tap();
      await page.waitForFunction(() => window.__game!.race.phase === 'countdown');
      expect(await state(page)).toMatchObject({ pilot: 'merkel', team: 'gauche', allies: 4 });
      expect(errors).toEqual([]);
    });
  }
});

/** Portraits recouverts par l'étiquette de camp, ou étiquettes sur deux lignes ou coupées. */
const badgeProblems = (page: Page): Promise<string[]> =>
  page.locator('.char-card:visible:has(.team-badge)').evaluateAll((cards) =>
    cards.flatMap((c) => {
      const b = c.querySelector<HTMLElement>('.team-badge')!;
      const f = c.querySelector('.dp-face')!.getBoundingClientRect();
      const r = b.getBoundingClientRect();
      const n = b.textContent ?? '';
      return [
        ...(r.top < f.bottom - 0.5 ? [`sur le visage : ${n}`] : []),
        ...(r.height > 17 ? [`deux lignes : ${n}`] : []),
        ...(b.scrollWidth > b.clientWidth + 1 ? [`coupé : ${n}`] : []),
        ...(f.height < 26 ? [`portrait trop petit : ${f.height}`] : []),
      ];
    }),
  );

const DUO_HUD =
  '#hud > .hud-teams, .hud-race .hud-item-slot, .hud-race .hud-item-name, .hud-race .hud-sig, .hud-race .hud-timer, .hud-race .hud-pos, .hud-race .hud-speed-num, .hud-race .hud-drift, .hud-minimap';

for (const layout of ['horizontal', 'vertical'] as const) {
  test(`à deux, partage ${layout} : camps de chacun, alliés puis adversaires, bandeau unique, tableau`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.addInitScript((l) => localStorage.setItem('elysee-kart.splitLayout', l), layout);
    const errors = await load(page, '?mobile=0&nosw=1');
    await openFeature(page, 'teamsDuo');
    const [s1, s2] = [page.getByTestId('duo-sheet-1'), page.getByTestId('duo-sheet-2')];
    const duo = page.getByTestId('duo-allies');
    await expect(s1.locator('.menu-player')).toHaveText(`Joueur 1 ${layout === 'vertical' ? 'à gauche' : 'en haut'}`);
    await expect(s2.locator('.menu-player')).toHaveText(`Joueur 2 ${layout === 'vertical' ? 'à droite' : 'en bas'}`);
    // J1 : Merkel, rive gauche. J2 : Macron, rive gauche → alliés. Chacun avec ses touches.
    await (await driverCard(page, 'merkel', 'click', duoGrid(1))).click();
    await expect(s1.locator('.duo-camp')).toHaveClass(/active/);
    await page.keyboard.press('KeyA');
    await page.keyboard.press('Space');
    await expect(s1).toHaveClass(/ready/);
    await expect(s1.locator('.team-btn.selected')).toHaveText('‹ Gauche');
    await expect(s2.locator('.team-btn.selected')).toHaveText('Peu importe'); // le choix de J1 ne passe pas à J2
    await (await driverCard(page, 'macron', 'click', duoGrid(2))).click();
    await expect(duo).toHaveText('Camps opposés : débat en direct.'); // « Peu importe » va en face
    await page.keyboard.press('KeyJ');
    await expect(duo).toHaveText('Même camp : vous voilà alliés.');
    expect(await layoutProblems(page, '.char-box .driver-picker, .char-box .dp-tab, .duo-sheet, .duo-sheet button, .duo-foot, .char-box .split-row, .char-bottom .char-preview')).toEqual([]);
    await page.screenshot({ path: `test-results/coalitions-duo-pilote-${layout}.png` });
    await page.keyboard.press('Semicolon');
    await expect(page.locator('.team-duo-line')).toHaveText('Même camp : vous voilà alliés.');
    await page.locator('.overlay.menu:not(.hidden) .go-btn').click();
    await racing(page);
    const duoState = () =>
      page.evaluate(() => {
        const g = window.__game!;
        return { pilots: g.racers.slice(0, 2).map((r) => r.character.id), teams: g.racers.slice(0, 2).map((r) => r.team), left: g.racers.filter((r) => r.team === 'gauche').length, grid: g.racers.slice(0, 2).map((r) => r.rank).sort(), layout: g.split.layout };
      });
    expect(await duoState()).toEqual({ pilots: ['merkel', 'macron'], teams: ['gauche', 'gauche'], left: 4, grid: [5, 8], layout });
    await expect(page.locator('.hud-team-note:not(.hidden)')).toHaveText(['Vous roulez pour Rive gauche.', 'Vous roulez pour Rive gauche.']);

    // Adversaires : bandeau unique au centre, pastilles J1 et J2, rien de recouvert.
    await page.evaluate(() => {
      const g = window.__game!;
      g.startRace({ mode: 'teams', players: 2, characterId: 'melenchon', characterId2: 'lepen', trackId: 'test', skipCountdown: true });
      g.race.setAutopilot(0, true);
      g.race.setAutopilot(1, true);
    });
    expect(await duoState()).toMatchObject({ teams: ['gauche', 'droite'], left: 4, grid: [7, 8] });
    await page.waitForFunction(() => window.__game!.race.raceTime > 5, null, { timeout: 40_000 });
    await page.evaluate(() => {
      window.__game!.giveItem(0, 'censure');
      window.__game!.giveItem(1, 'censure');
    });
    const band = page.getByTestId('team-band');
    await expect(band).toHaveCount(1);
    await expect(band).toHaveText(/^J1‹GAUCHE\d+–\d+DROITE›J2$/);
    const b = (await band.boundingBox())!;
    expect(Math.abs(b.x + b.width / 2 - 640)).toBeLessThan(12);
    expect(Math.abs(b.y + b.height / 2 - 360)).toBeLessThan(3);
    expect(await layoutProblems(page, DUO_HUD)).toEqual([]);
    await page.screenshot({ path: `test-results/coalitions-duo-course-${layout}.png` });
    await page.evaluate(() => window.__game!.race.finalize());
    await expect(page.locator('.results-box h1')).toHaveText(/^Majorité pour/);
    await expect(band).toBeHidden();
    await expect(page.locator('.results .menu-btn').first()).toHaveText('Nouveau scrutin'); // même après une 2e course d'affilée
    await expect(page.locator('.tm-faces .tm-face')).toHaveCount(4);
    await expect(page.locator('.tm-lost')).toHaveText(/^J[12] : Place à l’opposition constructive\.$/);
    await expect(page.locator('.tm-col .ptag')).toHaveText(['J1', 'J2']);
    await expect(page.locator('.hud-minimap')).toBeHidden();
    await page.evaluate(() => window.__game!.showSubtitle('Speaker', 'Victoire !', 3));
    await expect(page.locator('.pw-subtitle').first()).toBeHidden(); // sinon posé sur les colonnes
    expect(await layoutProblems(page, '.results-box h1, .tm-face, .tm-line, .tm-col, .results .menu-btn')).toEqual([]);
    await page.screenshot({ path: `test-results/coalitions-duo-final-${layout}.png` });
    // Mêmes humains, mêmes camps ; puis « Changer de pilote » reprend au choix de J1, et une course simple n'a plus de bandeau.
    await page.waitForTimeout(1100); // écran de fin : rien ne se valide tout de suite
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__game!.race.phase === 'countdown');
    expect(await duoState()).toMatchObject({ pilots: ['melenchon', 'lepen'], teams: ['gauche', 'droite'] });
    await page.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 30_000 });
    await page.evaluate(() => window.__game!.race.finalize());
    await page.locator('.results .menu-btn', { hasText: 'Changer de pilote' }).click();
    await expect(s1).toBeVisible();
    await expect(s1).not.toHaveClass(/ready/);
    await page.evaluate(() => window.__game!.startRace({ skipCountdown: true, trackId: 'test', players: 2 }));
    await page.waitForTimeout(400);
    await expect(band).toBeHidden();
    await expect(page.locator('.hud-team-note:not(.hidden)')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
}

test('à deux : « Rejouer » retrouve les deux choix de camp', async ({ page }) => {
  await page.addInitScript(
    (k) => localStorage.setItem(k, JSON.stringify({ mode: 'teams', players: 2, characterId: 'merkel', characterId2: 'macron', team: 'droite', team2: 'droite', trackId: 'test', difficulty: '100cc', laps: 1 })),
    LAST_RACE,
  );
  await load(page, '?mobile=0&nosw=1');
  await page.getByTestId('title-replay').click();
  await racing(page);
  expect(await page.evaluate(() => window.__game!.racers.slice(0, 2).map((r) => `${r.character.id} ${r.team}`))).toEqual(['merkel droite', 'macron droite']);
});

test('marques de camp : au plus deux draw calls, et moins de 150 à Paris et à Lyon de nuit', async ({ page }) => {
  test.setTimeout(120_000);
  await load(page, '?mobile=0&nosw=1');
  for (const [trackId, variant] of [['paris', 'normal'], ['lyon', 'night']] as const) {
    const calls = await page.evaluate(
      async ([id, v]) => {
        const g = window.__game!;
        g.startRace({ mode: 'teams', trackId: id, variant: v as 'normal', characterId: 'merkel', team: 'gauche', skipCountdown: true });
        await new Promise((r) => setTimeout(r, 1500));
        g.game.setPaused(true); // image figée : seule la présence des marques change
        const frames = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
        const scene = (g.game as unknown as { scene: { getObjectByName(n: string): { visible: boolean } | undefined } }).scene;
        const draw = async (): Promise<number> => {
          (g.game as unknown as { drawScene(): void }).drawScene();
          await frames();
          return g.stats.drawCalls;
        };
        const marks = scene.getObjectByName('kart-teams')!;
        const on = await draw();
        marks.visible = false;
        const off = await draw();
        marks.visible = true;
        g.game.setPaused(false);
        return { on, off };
      },
      [trackId, variant],
    );
    console.log(`[coalitions] ${trackId} ${variant} : ${calls.on} draw calls, ${calls.off} sans les marques`);
    expect(calls.on - calls.off).toBeGreaterThan(0);
    expect(calls.on - calls.off).toBeLessThanOrEqual(2);
    expect(calls.on).toBeLessThan(150);
  }
});
