/** Tableau final d'une course simple : « Circuit suivant » (clavier, tactile), et record discret hors du podium. */
import { test, expect, type Page } from '@playwright/test';

async function open(page: Page, query = '/'): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('elysee-kart.a2hs-dismissed', '1');
    localStorage.setItem('elysee-kart.silent-tip', '1');
  });
  await page.goto(query);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
}

/** Le joueur attend que `after` rivaux soient arrivés, puis boucle son tour, téléporté le long du circuit. */
async function finishLap(page: Page, after = 0): Promise<void> {
  await page.waitForFunction((n) => window.__game!.race.racers.filter((r) => r.finished).length >= n, after, { timeout: 100_000 });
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

const start = (page: Page, o: object): Promise<void> => page.evaluate((x) => void window.__game!.startRace(x), { characterId: 'merkel', difficulty: '100cc', laps: 1, skipCountdown: true, ...o });
const state = (page: Page): Promise<object> =>
  page.evaluate(() => {
    const r = window.__game!.race;
    return { track: window.__game!.game.trackId, id: r.racers[0].character.id, difficulty: r.difficulty, laps: r.laps, finished: r.racers[0].finished };
  });

test('hors podium : record gardé mais discret, puis « Circuit suivant » au clavier', async ({ page }) => {
  test.setTimeout(180_000);
  await open(page);
  await start(page, { trackId: 'test' });
  await finishLap(page, 3);
  const rec = page.locator('.results-records');
  await expect(rec).toContainText('premier temps enregistré');
  await expect(rec).not.toContainText('RECORD');
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('elysee-kart.records.v1')!).entries).sort())).toEqual(['test|100cc|lap', 'test|100cc|total|1']);
  await expect(page.locator('.results .menu-btn.selected')).toHaveText('Rejouer');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.results .menu-btn.selected')).toHaveText('Circuit suivant');
  await page.waitForTimeout(1100); // écran de fin : rien ne se valide tout de suite
  await page.keyboard.press('Enter');
  await expect.poll(() => state(page)).toEqual({ track: 'lyon', id: 'merkel', difficulty: '100cc', laps: 1, finished: false });
  await expect(page.locator('.overlay.results')).toBeHidden();
});

test('téléphone 844×390 : les quatre boutons tiennent, le bouton répond au doigt', async ({ browser }) => {
  test.setTimeout(120_000);
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  for (const lang of ['de', 'en', 'fr']) {
    await open(page, `/?mobile=1&nosw=1&lang=${lang}`);
    await start(page, { trackId: 'test' });
    await finishLap(page);
    const buttons = page.locator('.results .menu-btn:not(.hidden)');
    await expect(buttons).toHaveCount(4);
    expect(
      await buttons.evaluateAll((l) =>
        l.map((e) => e.getBoundingClientRect()).filter((b, i, all) => b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight || b.height < 40 || (i > 0 && b.left < all[i - 1].right)),
      ),
      lang,
    ).toEqual([]);
  }
  await page.waitForTimeout(1100); // écran de fin : rien ne se valide tout de suite
  await page.getByTestId('results-next').tap();
  await expect.poll(() => state(page)).toMatchObject({ track: 'lyon', id: 'merkel', finished: false });
  await start(page, { trackId: 'test', timeTrial: { ghost: 'none' } });
  expect(await page.evaluate(() => document.querySelector('[data-testid="results-next"]')!.classList.contains('hidden'))).toBe(true);
  await ctx.close();
});
