/** Options → « Mon palmarès » : une course finie s'y ajoute une fois, reste après rechargement, puis s'efface. Rien ne déborde. */
import { expect, test, type Browser, type Page } from '@playwright/test';
import { openFeature, openFeatureByKeys } from './helpers/menu';

const KEY = 'elysee-kart.stats.v1';
const FULL = {
  v: 1, races: 1284, wins: 312, podiums: 760, streak: 2, best: 14, coins: 20417, tricks: 3981, falls: 127, glide: 3.9,
  drivers: { villepin: 340, merkel: 200 },
  tracks: { stadtpark: 210, 'stadtpark:oldtimer': 60, 'hambourg:hafenfest': 12, lyon: 80, 'lyon:night': 30, 'marseille:sardine': 4, 'chambre:noel': 9, marches: 3, test: 1 },
};

async function open(browser: Browser, w: number, h: number, stats: object | null, locale = 'fr-FR'): Promise<{ page: Page; errors: string[] }> {
  const touch = h < 500;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, locale });
  await ctx.addInitScript(([k, v]) => {
    localStorage.setItem('elysee-kart.a2hs-dismissed', '1');
    localStorage.setItem('elysee-kart.silent-tip', '1');
    if (v && !sessionStorage.getItem('seeded')) localStorage.setItem(k, v);
    sessionStorage.setItem('seeded', '1');
  }, [KEY, stats ? JSON.stringify(stats) : ''] as const);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/?mobile=${touch ? 1 : 0}&nosw=1`);
  await ready(page);
  return { page, errors };
}
const ready = (page: Page) => page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
const value = (page: Page, id: string) => page.getByTestId(`stats-${id}`);

/** Sans défilement, rien hors de l'écran ni coupé, boutons à la taille du doigt. */
async function fits(page: Page, what: string): Promise<void> {
  const bad = await page.locator('.stats-box').evaluate((box) => {
    const out: string[] = [];
    if (box.scrollHeight > box.clientHeight + 1) out.push(`défile : ${box.scrollHeight} > ${box.clientHeight}`);
    for (const e of box.querySelectorAll<HTMLElement>('button, dt, dd, li, .st-fav, h3, p')) {
      const r = e.getBoundingClientRect();
      if (r.width === 0) continue;
      const name = `${e.className || e.tagName} ${(e.textContent ?? '').slice(0, 30)}`;
      if (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push(`hors écran : ${name}`);
      if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0) out.push(`coupé : ${name}`);
      if (e.tagName === 'BUTTON' && r.height < 44) out.push(`petit : ${name}`);
    }
    return out;
  });
  expect(bad, what).toEqual([]);
}

/** Pose le kart du joueur porte après porte jusqu'à l'arrivée. */
async function finishRace(page: Page): Promise<void> {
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
  await page.waitForFunction(() => window.__game!.race.racers[0].finished, null, { timeout: 40_000 });
}

for (const [w, h] of [[1280, 720], [667, 375]] as const) {
  test(`course finie → palmarès → rechargement → remise à zéro (${w}×${h})`, async ({ browser }) => {
    test.setTimeout(150_000);
    const { page, errors } = await open(browser, w, h, null);
    const how = h < 500 ? 'tap' : 'click';
    await openFeature(page, 'stats', how);
    await expect(page.locator('.overlay.stats')).toContainText('tout neuf');
    await expect(value(page, 'reset')).toBeHidden();
    await fits(page, 'vide');

    const start = () => page.evaluate(async () => void (await window.__game!.startRace({ characterId: 'merkel', difficulty: '50cc', laps: 1, trackId: 'test', skipCountdown: true })));
    await start();
    await page.evaluate(() => window.__game!.game.restartRace()); // recommencée : ne compte pas
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBeNull();
    await start();
    await finishRace(page);
    await page.waitForFunction((k) => localStorage.getItem(k) !== null, KEY);
    const place = await page.evaluate(() => window.__game!.race.racers[0].rank);
    await page.evaluate(() => window.__game!.game.toMenu());
    await page.reload();
    await ready(page);
    await openFeature(page, 'stats', how);
    await expect(value(page, 'races')).toHaveText('1');
    await expect(value(page, 'wins')).toHaveText(place === 1 ? '1' : '0');
    await expect(value(page, 'driver')).toContainText('Merkel');
    await expect(value(page, 'tracks').locator('h3')).toHaveText(/ 1 sur \d+$/);
    await expect(value(page, 'parties').locator('h3')).toHaveText(/ 0 sur \d+$/);
    await fits(page, 'une course');

    await value(page, 'reset')[how]();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await value(page, 'no')[how]();
    await expect(value(page, 'races')).toHaveText('1');
    await value(page, 'reset')[how]();
    await fits(page, 'confirmation');
    await value(page, 'yes')[how]();
    await expect(page.locator('.overlay.stats')).toContainText('tout neuf');
    expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBeNull();
    expect(errors).toEqual([]);
    await page.context().close();
  });
}

test('bien rempli : tient sans défiler, dans les trois langues', async ({ browser }) => {
  test.setTimeout(240_000);
  for (const [w, h] of [[1440, 900], [1280, 720], [1024, 640], [667, 375]] as const)
    for (const locale of ['fr-FR', 'en-GB', 'de-DE']) {
      const { page } = await open(browser, w, h, FULL, locale);
      await page.evaluate(() => window.__game!.game.menus.show('options'));
      await page.locator('.stats-btn').click();
      await expect(value(page, 'races')).toHaveText('1284');
      await page.screenshot({ path: `test-results/palmares-${w}-${locale.slice(0, 2)}.png` });
      await fits(page, `${w}×${h} ${locale}`);
      await page.context().close();
    }
});

test('clavier : Entrée n’efface rien d’emblée, Échap annule puis revient', async ({ browser }) => {
  const { page } = await open(browser, 1280, 720, FULL);
  await openFeatureByKeys(page, 'stats');
  const screen = page.locator('.overlay.stats');
  await expect(screen).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(value(page, 'reset')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(value(page, 'no')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(value(page, 'races')).toHaveText('1284');
  await page.keyboard.press('Escape');
  await expect(page.locator('.hub-options')).toBeVisible();
  await expect(page.locator('.stats-btn')).toHaveClass(/selected/);
  await page.context().close();
});
