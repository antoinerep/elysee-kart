/** Carte « Surprise » de l'écran circuit : choisie sans lancer, tirage au départ, « Recommencer » identique, aucun débordement. */
import { test, expect, type Page } from '@playwright/test';
import { openFeature, type Feature } from './helpers/menu';

const state = (page: Page) => page.evaluate(() => ({ mode: window.__game!.game.mode, screen: window.__game!.game.menus.screen, track: window.__game!.game.trackId }));
const last = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('elysee-kart.last-race.v1') ?? 'null') as { trackId: string; variant: string; laps: number } | null);

async function openTracks(page: Page, query: string): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('elysee-kart.a2hs-dismissed', '1');
    localStorage.setItem('elysee-kart.silent-tip', '1');
  });
  await page.goto('/' + query);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  await page.evaluate(() => window.__game!.game.menus.show('track'));
}

/** Éléments hors de l'écran, texte coupé dans la carte, écran qui défile. */
const problems = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const o = document.querySelector<HTMLElement>('.overlay:has(.track-list)')!;
    const box = o.firstElementChild as HTMLElement;
    for (const e of [o, box]) if (e.scrollHeight > e.clientHeight + 1) out.push(`défile ${e.className} ${e.scrollHeight}>${e.clientHeight}`);
    for (const e of o.querySelectorAll<HTMLElement>('.track-card, .surprise-note, .diff-card, .lap-btn, .go-btn')) {
      const r = e.getBoundingClientRect();
      // Téléphone : les circuits défilent en largeur ; seule la carte choisie doit être entière.
      if (innerHeight <= 500 && e.matches('.track-card:not(.selected)')) continue;
      if (r.width && (r.top < 0 || r.left < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5)) out.push(`coupé ${e.className}`);
    }
    const card = o.querySelector<HTMLElement>('.surprise-card')!;
    const c = card.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(card);
    const q = range.getBoundingClientRect();
    if (q.left < c.left || q.right > c.right || q.top < c.top || q.bottom > c.bottom) out.push('la carte déborde');
    const cards = [...o.querySelectorAll('.track-card')].map((e) => Math.round(e.getBoundingClientRect().top));
    const rows = innerHeight > 500 ? 3 : 1; // ordinateur : trois rangées à gauche du panneau ; téléphone : une rangée qui défile
    if (new Set(cards).size !== rows) out.push(`pas ${rows} rangées`);
    return out;
  });

for (const s of [
  { name: 'ordinateur', w: 1280, h: 720, q: '?mobile=0&nosw=1', touch: false },
  { name: 'téléphone', w: 667, h: 375, q: '?mobile=1&nosw=1&alademande=1', touch: true },
]) {
  test(`choisir, lancer, recommencer (${s.name})`, async ({ browser }) => {
    test.setTimeout(150_000);
    const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, hasTouch: s.touch, isMobile: s.touch });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openTracks(page, s.q);
    const card = page.locator('.surprise-card');
    const how = s.touch ? 'tap' : 'click';
    await card[how]();
    await card[how]();
    await page.waitForTimeout(300);
    expect((await state(page)).screen).toBe('track');
    await expect(card).toHaveClass(/selected/);
    await expect(page.locator('.surprise-note')).toBeVisible();
    await expect(page.locator('.variant-btn')).toHaveCount(0);
    expect(await problems(page)).toEqual([]);
    await page.locator('.lap-btn').first()[how]();
    await expect(card).toHaveClass(/selected/);

    await page.locator('.go-btn:visible')[how]();
    await page.waitForFunction(() => window.__game!.game.mode === 'race', null, { timeout: 60_000 });
    await expect(page.getByTestId('race-loading')).toBeHidden({ timeout: 60_000 });
    await expect(page.locator('.hud-toast.show')).toContainText('Surprise : ');
    if (process.env.SURPRISE_SHOTS) await page.screenshot({ path: `${process.env.SURPRISE_SHOTS}/depart-${s.w}.png` });
    const sel = (await last(page))!;
    expect(['test', 'marches']).not.toContain(sel.trackId);
    expect(sel.laps).toBe(1);
    const drawn = sel.variant === 'normal' ? sel.trackId : `${sel.trackId}:${sel.variant}`;
    expect((await state(page)).track).toBe(drawn);
    await page.evaluate(() => window.__game!.game.restartRace());
    await page.waitForFunction(() => window.__game!.game.mode === 'race');
    expect((await state(page)).track).toBe(drawn);
    expect(errors).toEqual([]);
    await ctx.close();
  });
}

test('clavier : flèche gauche depuis la première ville, Entrée lance ; une ville rend ses variantes', async ({ page }) => {
  await openTracks(page, '?mobile=0&nosw=1');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.surprise-card')).toHaveClass(/selected/);
  await page.keyboard.press('ArrowDown'); // la phrase ne se règle pas : ligne suivante = difficulté
  await expect(page.locator('.diff-levels')).toHaveClass(/row-active/);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.surprise-note')).toBeHidden();
  await expect(page.locator('.variant-btn').first()).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.surprise-card')).toHaveClass(/selected/);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__game!.game.mode === 'race', null, { timeout: 60_000 });
});

test('langues et modes : la carte tient', async ({ browser }) => {
  test.setTimeout(150_000);
  for (const lang of ['fr', 'en', 'de'])
    for (const s of [
      { w: 1440, h: 900, q: 'mobile=0' },
      { w: 1280, h: 720, q: 'mobile=0' },
      { w: 667, h: 375, q: 'mobile=1' },
    ]) {
      const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, hasTouch: s.w < 1000, isMobile: s.w < 1000 });
      const page = await ctx.newPage();
      await openTracks(page, `?${s.q}&nosw=1&lang=${lang}`);
      await page.locator('.surprise-card').click();
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      expect(await problems(page), `${lang} ${s.w}`).toEqual([]);
      if (process.env.SURPRISE_SHOTS) await page.screenshot({ path: `${process.env.SURPRISE_SHOTS}/${lang}-${s.w}.png` });
      await page.evaluate(() => {
        const m = window.__game!.game.menus;
        m.setTimeTrialMode(true);
        m.show('track');
      });
      expect(await problems(page), `${lang} ${s.w} contre-la-montre`).toEqual([]);
      await ctx.close();
    }
});

test('contre-la-montre, Relais, Conjugaison, deux joueurs : le tirage lance bien le mode choisi', async ({ page }) => {
  test.setTimeout(150_000);
  const modes: [Feature, (l: Record<string, unknown>) => boolean][] = [
    ['timeTrial', (l) => l.timeTrial === true],
    ['relais', (l) => l.mode === 'relais'],
    ['conjugaison', (l) => l.mode === 'conjugaison'],
    ['duo', (l) => l.players === 2],
  ];
  for (const [feature, ok] of modes) {
    await openTracks(page, '?mobile=0&nosw=1');
    await page.evaluate(() => window.__game!.game.menus.show('title'));
    await openFeature(page, feature);
    for (let i = 0; i < 3 && (await state(page)).screen !== 'track'; i++) {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(250);
    }
    await page.locator('.surprise-card').click();
    await expect(page.locator('.go-btn:visible')).toBeEnabled();
    await page.locator('.go-btn:visible').click();
    await page.waitForFunction(() => window.__game!.game.mode === 'race', null, { timeout: 60_000 });
    const l = (await last(page))!;
    expect(ok(l as unknown as Record<string, unknown>), feature).toBe(true);
    expect(['test', 'marches']).not.toContain(l.trackId);
    expect((await state(page)).track).toBe(l.variant === 'normal' ? l.trackId : `${l.trackId}:${l.variant}`);
    await expect(page.locator('.hud-toast.show')).toContainText('Surprise : ');
  }
});
