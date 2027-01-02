/** Menus au doigt (retour joueur « on ne peut pas consulter les stats d'un pilote, ça l'ouvre »). */
import { test, expect, devices, type Page } from '@playwright/test';
import { driverCard, openFeature } from './helpers/menu';

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const { defaultBrowserType: _ignored, ...iphone } = devices['iPhone 13 landscape'];
test.use({ ...iphone });

async function load(page: Page, query = '?mobile=1&nosw=1'): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('elysee-kart.a2hs-dismissed', '1');
    localStorage.setItem('elysee-kart.silent-tip', '1');
  });
  await page.goto('/' + query);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
}
const screen = (page: Page) => page.evaluate(() => window.__game!.game.menus.screen);

for (const vp of [
  { width: 844, height: 390 },
  { width: 667, height: 375 },
]) {
  test(`pilote : un appui montre les stats, le deuxième valide (${vp.width}×${vp.height})`, async ({ page }) => {
    await page.setViewportSize(vp);
    await load(page);
    await openFeature(page, 'race', 'tap');
    const cards = page.locator('.char-card:visible:not(.locked)');
    for (const i of [0, 5]) {
      const name = (await cards.nth(i).getAttribute('aria-label'))!; // la carte n'affiche que le nom de famille
      await cards.nth(i).tap();
      await page.waitForTimeout(200);
      expect(await screen(page)).toBe('character');
      await expect(page.locator('.char-detail .cd-head b')).toHaveText(name);
    }
    // Aucun pilote n'a de fiche coupée : stats, pouvoir et « Choisir » dans l'écran, sans défiler.
    await page.locator('.char-box [data-tab=az]').tap();
    const all = page.locator('.char-card:visible');
    await expect(all).toHaveCount(45);
    for (let i = 0; i < (await all.count()); i++) {
      await all.nth(i).tap();
      const cut = await page.locator('.char-detail .stat, .char-detail .cd-sig > div:not(.cd-quote), .pick-btn, .char-preview').evaluateAll((l) =>
        l.filter((e) => {
          const b = e.getBoundingClientRect();
          const box = e.closest('.menu-box')?.getBoundingClientRect() ?? { bottom: innerHeight, right: innerWidth };
          return b.top < 0 || b.bottom > Math.min(innerHeight, box.bottom) + 1 || b.right > Math.min(innerWidth, box.right) + 1;
        }).map((e) => e.className || e.textContent),
      );
      expect(cut, `fiche ${i}`).toEqual([]);
      expect(await screen(page)).toBe('character');
    }
    const pick = (await page.locator('.pick-btn').boundingBox())!;
    expect(pick.height).toBeGreaterThanOrEqual(44);
    for (const sel of ['.mute-corner', '.menu-back:visible', '.menu-box:visible h2']) {
      const b = await page.locator(sel).first().evaluate((e) => {
        const r = document.createRange();
        r.selectNodeContents(e);
        const q = (e.tagName === 'H2' ? r : e).getBoundingClientRect();
        return { x: q.x, y: q.y, r: q.right, b: q.bottom };
      });
      expect(b.r <= pick.x + 1 || b.x >= pick.x + pick.width - 1 || b.b <= pick.y || b.y >= pick.y + pick.height, `« Choisir » recouvre ${sel}`).toBe(true);
    }
    await page.locator('.char-box [data-tab=candidats]').tap();
    await cards.nth(5).tap();
    await page.screenshot({ path: `test-results/pilote-${vp.width}.png` });
    await cards.nth(5).tap();
    expect(await screen(page)).toBe('track');

    // Circuit, téléphone : grandes vignettes, nom lisible, une carte coupée au bord, cibles de 44 px.
    const deck = () =>
      page.evaluate(() => {
        const list = document.querySelector<HTMLElement>('.track-list')!;
        const x = list.getBoundingClientRect().left;
        const edge = x + list.clientWidth;
        const cards = [...list.querySelectorAll<HTMLElement>('.track-card')];
        const sel = list.querySelector<HTMLElement>('.track-card.selected')!.getBoundingClientRect();
        const card = cards[0].getBoundingClientRect();
        return {
          big: card.width >= 120 && card.height >= 100 && parseFloat(getComputedStyle(cards[0].querySelector('.track-city')!).fontSize) >= 13,
          peek: cards.some((c) => c.getBoundingClientRect().left < edge && c.getBoundingClientRect().right > edge + 8),
          selected: sel.left >= x - 1 && sel.right <= edge + 1,
          small: [...list.parentElement!.querySelectorAll<HTMLElement>('.diff-btn, .diff-card, .go-btn')].filter((e) => e.checkVisibility() && (e.offsetHeight < 44 || e.offsetWidth < 44)).map((e) => e.textContent),
        };
      });
    expect(await deck()).toEqual({ big: true, peek: true, selected: true, small: [] });
    // Glisser fait défiler sans changer de circuit.
    const chosen = await page.locator('.track-card.selected').textContent();
    const box = (await page.locator('.track-list').boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.synthesizeScrollGesture', { x: box.x + box.width / 2, y: box.y + box.height / 2, xDistance: -240, gestureSourceType: 'touch' });
    await expect.poll(() => page.evaluate(() => document.querySelector('.track-list')!.scrollLeft)).toBeGreaterThan(100);
    expect(await page.locator('.track-card.selected').textContent()).toBe(chosen);
    // Clavier ou manette : la liste suit la sélection ; à la réouverture aussi.
    await page.keyboard.press('ArrowLeft');
    await expect.poll(async () => (await deck()).selected).toBe(true);
    await page.evaluate(() => {
      const m = window.__game!.game.menus;
      m.show('title');
      document.querySelector('.track-list')!.scrollLeft = 0;
      m.show('track');
    });
    expect((await deck()).selected).toBe(true);

    // Circuit : choisir une ville ne lance jamais, même en insistant ; seul le bouton lance.
    const track = page.locator('.track-card:not(.soon)').nth(1);
    await track.tap();
    await page.waitForTimeout(200);
    expect(await screen(page)).toBe('track');
    await expect(track).toHaveClass(/selected/);
    await track.tap();
    await page.waitForTimeout(200);
    expect(await screen(page)).toBe('track');
    await page.locator('.go-btn:visible').tap();
    await page.waitForFunction(() => window.__game!.game.mode === 'race', null, { timeout: 30_000 });
  });
}

test('Bardella jouable en deux appuis, « + Mon pilote » en un appui', async ({ page }) => {
  await load(page);
  await openFeature(page, 'race', 'tap');
  await expect(page.locator('.char-card.locked')).toHaveCount(0);
  const card = await driverCard(page, 'bardella', 'tap');
  await card.tap();
  await expect(page.locator('.pick-btn')).toBeEnabled();
  expect(await screen(page)).toBe('character');
  await page.locator('.char-box [data-tab=presidents]').tap();
  await page.getByTestId('perso-new').tap();
  await expect(page.locator('.workshop')).toBeVisible();
  await load(page);
  await openFeature(page, 'race', 'tap');
  await driverCard(page, 'bardella', 'tap');
  await card.tap();
  await card.tap();
  expect(await screen(page)).toBe('track');
});

test('souris : un clic choisit le pilote ; la ville cliquée reste choisie, seul le bouton lance', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false });
  const page = await ctx.newPage();
  await load(page, '?mobile=0&nosw=1');
  await openFeature(page, 'race');
  await expect(page.locator('.pick-btn')).toBeHidden();
  await page.locator('.char-card:visible:not(.locked)').nth(3).click();
  expect(await screen(page)).toBe('track');
  const city = page.locator('.track-card:not(.soon)').nth(4);
  await city.dblclick();
  await page.locator('.track-card:not(.soon)').nth(11).hover();
  await page.waitForTimeout(300);
  expect(await screen(page)).toBe('track');
  await expect(city).toHaveClass(/selected/);
  await page.locator('.go-btn:visible').click();
  await page.waitForFunction(() => window.__game!.game.mode === 'race', null, { timeout: 30_000 });
  await ctx.close();
});

test('au doigt : aucun mode à deux sur le même écran', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  // Course à deux mémorisée par une ancienne version : « Rejouer » ne la propose plus.
  await page.addInitScript(() => localStorage.setItem('elysee-kart.last-race.v1', JSON.stringify({ characterId: 'macron', characterId2: 'merkel', players: 2, mode: 'battle', trackId: 'lyon', difficulty: '100cc', laps: 3 })));
  await page.goto('/?mobile=1&nosw=1&net=loopback');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0);
  await expect(page.locator('.title-replay')).toBeHidden();
  await page.locator('.overlay.title .play-btn').tap();
  await page.locator('.battle-btn').tap();
  await expect(page.locator('.battle-go')).toBeVisible();
  await expect(page.locator('.battle-players')).toBeHidden();
  await page.screenshot({ path: 'test-results/bataille-telephone.png' });
  await page.locator('.battle-go').tap();
  expect(await page.evaluate(() => window.__game!.game.menus.playerCount)).toBe(1);
  await page.evaluate(() => window.__game!.game.menus.show('title'));
  await page.locator('.overlay.title .party-btn').tap();
  await expect(page.locator('[data-testid=net-create]')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.hub-party')).toBeHidden();
  await ctx.close();
});
