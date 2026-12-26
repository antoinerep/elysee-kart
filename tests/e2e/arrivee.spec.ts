/** Arrivée et pause : la conduite ne valide pas le tableau final, le portrait met en pause, rien ne couvre la pause. */
import { test, expect, type Page } from '@playwright/test';

const SHOTS = process.env.SHOTS;
const shot = async (page: Page, name: string): Promise<void> => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

async function open(page: Page, query = '/'): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('elysee-kart.a2hs-dismissed', '1');
    localStorage.setItem('elysee-kart.silent-tip', '1');
  });
  await page.goto(query);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
}

/** Le joueur boucle son tour, téléporté le long du circuit. */
async function finishLap(page: Page): Promise<void> {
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
  await expect(page.locator('.overlay.results')).toBeVisible({ timeout: 40_000 });
}

const start = (page: Page, o: object): Promise<void> => page.evaluate((x) => void window.__game!.startRace(x), { characterId: 'merkel', difficulty: '100cc', laps: 1, skipCountdown: true, trackId: 'test', ...o });
const finished = (page: Page): Promise<boolean> => page.evaluate(() => window.__game!.race.racers[0].finished);

test('Espace martelé à l’arrivée ne relance rien ; Entrée relance après un court délai', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page);
  await start(page, {});
  await finishLap(page);
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(150);
  }
  await expect(page.locator('.overlay.results')).toBeVisible();
  expect(await finished(page)).toBe(true);
  await page.keyboard.press('Enter');
  await expect(page.locator('.overlay.results')).toBeHidden();
});

test('téléphone en portrait : la course attend, menu pause au retour en paysage', async ({ browser }) => {
  test.setTimeout(120_000);
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await open(page, '/?mobile=1&nosw=1');
  await start(page, {});
  await page.waitForFunction(() => window.__game!.race.raceTime > 1);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  const t0 = await page.evaluate(() => window.__game!.race.raceTime);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => window.__game!.race.raceTime)).toBeCloseTo(t0, 1);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('.overlay.pause')).toBeVisible();
  await page.waitForTimeout(400);
  await shot(page, 'retour-paysage');
  await page.locator('.overlay.pause .pause-resume').tap();
  await expect.poll(() => page.evaluate(() => window.__game!.race.raceTime)).toBeGreaterThan(t0 + 0.5);
  // Un pouce qui tape là où les boutons apparaissent ne choisit rien tout de suite.
  await finishLap(page);
  await page.locator('.results .menu-btn').first().tap();
  await page.waitForTimeout(150);
  await page.locator('.results .menu-btn').first().tap();
  await expect(page.locator('.overlay.results')).toBeVisible();
  await page.waitForTimeout(1500);
  await page.locator('.results .menu-btn').first().tap();
  await expect(page.locator('.overlay.results')).toBeHidden();
  await ctx.close();
});

test('Coalitions à deux : rien de la course ne passe par-dessus la pause', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page);
  for (const layout of ['horizontal', 'vertical']) {
    await page.evaluate((l) => localStorage.setItem('elysee-kart.splitLayout', l), layout);
    await open(page);
    await start(page, { mode: 'teams', players: 2, characterId: 'melenchon', characterId2: 'lepen', laps: 3 });
    await page.waitForFunction(() => window.__game!.race.raceTime > 2, null, { timeout: 40_000 });
    await page.keyboard.press('Escape');
    await expect(page.locator('.overlay.pause')).toBeVisible();
    await page.waitForTimeout(300);
    await shot(page, `pause-coalitions-${layout}`);
    // Ce qui est peint au-dessus du voile de pause, hors du menu lui-même.
    const above = await page.evaluate(() => {
      const pause = document.querySelector('.overlay.pause')!;
      const out: string[] = [];
      const style = document.createElement('style');
      style.textContent = '#hud * { pointer-events: auto !important }';
      document.head.appendChild(style);
      for (const e of document.querySelectorAll<HTMLElement>('#hud *')) {
        if (pause.contains(e) || e.matches('.rp-ui, .mute-corner') || e.closest('.mute-corner, .mute-button, .gear-button, .hud-help, .hud-help-hint') || !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
        const r = e.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        if (top === e) out.push(e.className.toString() || e.tagName);
      }
      style.remove();
      return out;
    });
    expect(above, layout).toEqual([]);
  }
});
