/**
 * Mode Coalitions (DESIGN §17), seul contre les bots : menu → pilote et camp → course → tableau final → « Nouveau scrutin »,
 * au clavier, à la souris et au doigt ; aucun record ni fantôme ; « Rejouer » retrouve le mode et le choix de camp.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { openFeature, openFeatureByKeys } from './helpers/menu';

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
  expect(await layoutProblems(page, '.results-box h1, .tm-line, .tm-col, .results .menu-btn')).toEqual([]);
  await page.screenshot({ path: 'test-results/coalitions-final-1280.png' });
  expect(await page.evaluate(([r, g]) => [localStorage.getItem(r), localStorage.getItem(g)], [RECORDS, GHOSTS])).toEqual([null, null]);

  // « Nouveau scrutin » (bouton sélectionné) : même circuit, même pilote, même camp.
  await expect(page.locator('.results .menu-btn.selected')).toHaveText('Nouveau scrutin');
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
  await expect(page.locator('.results .menu-btn:not(.hidden)')).toHaveText(['Rejouer', /Revoir/, 'Menu']);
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
  // Sans boussole : le clic donne la main au sélecteur, et survoler d'autres cartes n'y change rien.
  await page.locator('.char-card[data-char=merkel]').click();
  await expect(row).toHaveClass(/active/);
  await page.locator('.char-card[data-char=zemmour]').hover();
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
      await page.locator('.char-card[data-char=merkel]').tap();
      const row = page.getByTestId('team-row');
      await row.locator('.team-btn.gauche').tap(); // camp touché d'abord : « Choisir » suffit ensuite
      await expect(row.locator('.team-btn.selected')).toHaveText('‹ Gauche');
      await page.waitForTimeout(600);
      expect(await layoutProblems(page, '.char-bottom .cd-head, .char-preview, .cd-stats, .cd-sig, .team-btn, .pick-btn')).toEqual([]);
      for (const b of await row.locator('.team-btn').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      const cut = await page.locator('.team-badge').evaluateAll((l) => l.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
      expect(cut).toEqual([]);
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
      expect(await layoutProblems(page, '.results-box h1, .tm-line, .tm-col, .results .menu-btn, .hud-minimap')).toEqual([]);
      await shot('final');
      await page.locator('.results .menu-btn', { hasText: 'Nouveau scrutin' }).tap();
      await page.waitForFunction(() => window.__game!.race.phase === 'countdown');
      expect(await state(page)).toMatchObject({ pilot: 'merkel', team: 'gauche', allies: 4 });
      expect(errors).toEqual([]);
    });
  }
});

test('à plusieurs : le mode n’est pas proposé', async ({ page }) => {
  await load(page, '?mobile=0&nosw=1');
  await page.locator('.party-btn').click();
  await expect(page.locator('.hub-party .hub-card')).toHaveText([/2 joueurs|écran/i, /ligne/i]);
  await page.locator('.duo-btn').click();
  await expect(page.locator('.char-grid')).toBeVisible();
  await expect(page.locator('.team-badge')).toHaveCount(0);
  await expect(page.getByTestId('team-row')).toBeHidden();
});
