/**
 * Écran de choix du pilote (docs/pilotes-2.md §16) : 38 pilotes du jeu, puis 38 + 4 pilotes perso (43 cartes,
 * pilotes perso factices de `helpers/fakeDrivers.ts`), aux 5 tailles d'écran ; filtres, « Au hasard », réouverture, doigt.
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';
import { useFakeCustoms } from './helpers/fakeDrivers';

const WIDE = [
  { w: 1440, h: 900 },
  { w: 1280, h: 720 },
];
const PHONES = [
  { w: 844, h: 390 },
  { w: 667, h: 375 },
  { w: 568, h: 320 },
];

async function open(browser: Browser, w: number, h: number, cards: 39 | 43, feature: 'race' | 'duo' = 'race'): Promise<Page> {
  const touch = h <= 500;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => {
    throw e;
  });
  await page.goto(`/?nosw=1&mobile=${touch ? 1 : 0}`);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  if (cards === 43) await useFakeCustoms(page);
  await openFeature(page, feature, touch ? 'tap' : 'click');
  await expect(page.locator('.char-grid > :visible')).toHaveCount(cards);
  return page;
}
const selected = (page: Page) => page.locator('.char-grid > .selected');
const screen = (page: Page) => page.evaluate(() => window.__game!.game.menus.screen);

/** Noms coupés, éléments hors de l'écran, défilement de la boîte. */
const problems = (page: Page, scrollingGrid: boolean) =>
  page.evaluate((scrolls) => {
    const out: string[] = [];
    const box = document.querySelector('.char-box') as HTMLElement;
    if (box.scrollHeight > box.clientHeight + 1) out.push(`boîte ${box.scrollHeight}>${box.clientHeight}`);
    // Largeur réelle du texte (fractions de pixel) : `scrollWidth`, arrondi, laisse passer un « … ».
    const textWidth = (n: HTMLElement): number => {
      const r = document.createRange();
      r.selectNodeContents(n);
      return Math.max(...[...r.getClientRects()].map((x) => x.width));
    };
    for (const n of box.querySelectorAll<HTMLElement>('.char-name')) if (n.offsetWidth && textWidth(n) > n.getBoundingClientRect().width + 0.01) out.push(`nom coupé : ${n.textContent} ${n.scrollWidth}>${n.clientWidth} à ${getComputedStyle(n).fontSize}`);
    const sel = `.dp-chip, .char-preview, .cd-head, .stat, .cd-sig-short, .pick-btn${scrolls ? '' : ', .dp-grid > *, .cd-sig-long, .cd-quote, .cd-lock'}`;
    const bottom = document.querySelector('.char-bottom')!.getBoundingClientRect().bottom;
    for (const e of box.querySelectorAll<HTMLElement>(sel)) {
      const r = e.getBoundingClientRect();
      if (!r.width) continue;
      if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push(`hors écran : ${e.className}`);
      if (e.closest('.char-bottom') && r.bottom > bottom + 1) out.push(`fiche coupée : ${e.className}`);
    }
    return out;
  }, scrollingGrid);

for (const { w, h } of WIDE)
  for (const cards of [39, 43] as const)
    test(`ordinateur ${w}×${h}, ${cards} cartes : tout tient, fiche fixe`, async ({ browser }) => {
      const page = await open(browser, w, h, cards);
      const top = () => page.locator('.char-bottom').evaluate((e) => Math.round(e.getBoundingClientRect().top));
      const y = await top();
      const n = await page.locator('.char-grid > *').count();
      await expect(page.locator('.char-box .dp-face canvas:not(.fresh)')).toHaveCount(cards - 1); // apparitions terminées
      for (let i = 0; i < n; i++) {
        await page.locator('.char-grid > *').nth(i).hover();
        expect(await problems(page, false), `carte ${i}`).toEqual([]);
        expect(await top()).toBe(y);
      }
      await page.locator('.char-box [data-filter="invite"]').click();
      expect(await top()).toBe(y);
      await page.locator('.char-box [data-filter="all"]').click();
      // Portraits déjà peints : pas de nouvelle apparition au changement de filtre.
      expect(await page.locator('.char-box .dp-face canvas').evaluateAll((l) => l.filter((c) => c.getAnimations().length).length)).toBe(0);
      await page.waitForTimeout(400); // aperçu 3D différé
      await expect(page.locator('.char-box .dp-face canvas')).toHaveCount(cards - 1);
      await page.screenshot({ path: `test-results/pilotes-${cards}-${w}.png` });
      await page.context().close();
      const duo = await open(browser, w, h, cards, 'duo');
      await duo.locator('.char-card').nth(2).click();
      await expect(duo.locator('.char-card.taken .pick-badge')).toHaveText('J1');
      expect(await problems(duo, false), 'à deux').toEqual([]);
      await duo.context().close();
    });

for (const { w, h } of PHONES)
  for (const cards of [39, 43] as const)
    test(`téléphone ${w}×${h}, ${cards} cartes : grille défilante, fiche fixe, deux appuis`, async ({ browser }) => {
      const page = await open(browser, w, h, cards);
      const grid = page.locator('.char-grid');
      const g = await grid.evaluate((e) => {
        const c = [...e.children].map((x) => x.getBoundingClientRect());
        return {
          scrolls: e.scrollHeight > e.clientHeight,
          cols: getComputedStyle(e).gridTemplateColumns.split(' ').length,
          small: c.filter((r) => r.width < 44 || r.height < 44).length,
          gap: c[1].left - c[0].right,
        };
      });
      expect(g).toMatchObject({ scrolls: true, cols: 5, small: 0 });
      expect(g.gap).toBeGreaterThanOrEqual(7.5);
      expect(await problems(page, true)).toEqual([]);
      await expect(page.locator('.char-pick-help')).toBeVisible();
      await expect(page.locator('.char-box .dp-face canvas')).toHaveCount(cards - 1);
      await page.screenshot({ path: `test-results/pilotes-${cards}-${w}.png` });

      // Défilement au doigt : le pilote montré ne change pas et rien n'est validé.
      const before = await selected(page).getAttribute('data-char');
      const b = (await grid.boundingBox())!;
      const cdp = await page.context().newCDPSession(page);
      const at = (y: number) => [{ x: b.x + b.width / 2, y }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(b.y + b.height - 12) });
      for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(b.y + b.height - 12 - i * 12) });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect.poll(() => grid.evaluate((e) => e.scrollTop)).toBeGreaterThan(40);
      expect(await selected(page).getAttribute('data-char')).toBe(before);
      expect(await screen(page)).toBe('character');

      // 1er appui : voir ; autre carte : voir ; 2e appui : valider.
      const last = page.locator('.char-card:not(.locked)').last();
      await last.tap();
      await expect(last).toHaveClass(/selected/);
      expect(await problems(page, true)).toEqual([]);
      const other = page.locator('.char-card:not(.locked)').nth(8);
      await other.tap();
      await last.tap();
      expect(await screen(page)).toBe('character');
      await last.tap();
      expect(await screen(page)).toBe('track');
      await page.locator('.menu-back:visible').tap();
      await expect(page.locator('.char-pick-help')).toBeHidden();
      await expect(last).toHaveClass(/selected/);
      await page.locator('.pick-btn').tap();
      expect(await screen(page)).toBe('track');
      await page.context().close();
    });

test('filtres : familles vides masquées, « Au hasard » dans la famille, clavier seul', async ({ browser }) => {
  let page = await open(browser, 1280, 720, 39);
  await expect(page.locator('.char-box .dp-filter')).toHaveText(['Tous', '2027', 'Anciens', 'Invités']);
  await page.locator('.char-box [data-filter="candidat"]').click();
  await expect(page.locator('.char-card:visible')).toHaveCount(15);
  for (const id of ['macron', 'bardella', 'bove', 'besancenot', 'laguiller', 'cope', 'hue', 'taubira', 'jmlepen', 'merkel', 'merz', 'hollande', 'royal', 'tondelier', 'joly', 'washington']) await expect(page.locator(`.char-box [data-char="${id}"]`)).toBeHidden();
  await page.locator('.char-box [data-filter="ancien"]').click();
  await expect(page.locator('.char-card:visible')).toHaveCount(19);
  // « Au hasard » balayé d'un bout à l'autre du tirage : jamais Jean-Marie Le Pen, pourtant affiché et choisissable.
  await expect(page.locator('.char-box [data-char="jmlepen"]')).toBeVisible();
  const drawn = await page.evaluate(() => {
    const real = Math.random;
    const out = new Set<string>();
    for (let k = 0; k < 200; k++) {
      Math.random = () => (k + 0.5) / 200;
      document.querySelector<HTMLElement>('.char-box .dp-random')!.click();
      Math.random = real;
      out.add(document.querySelector<HTMLElement>('.char-box .char-card.selected')!.dataset.char!);
    }
    return [...out];
  });
  expect(drawn).toHaveLength(18);
  expect(drawn).not.toContain('jmlepen');
  await page.context().close();

  page = await open(browser, 1280, 720, 43);
  await expect(page.locator('.char-box .dp-filter')).toHaveText(['Tous', '2027', 'Anciens', 'Invités']);
  const press = async (...keys: string[]) => {
    for (const k of keys) {
      await page.keyboard.press(k);
      await page.waitForTimeout(60); // file de menu : une action par image
    }
  };
  // Philippe (1re rangée) → barre de filtres → Invités → Au hasard : le tirage reste chez les invités, puis Entrée valide.
  await press('ArrowUp', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'Enter');
  await expect(page.locator('.char-box [data-filter="invite"]')).toHaveClass(/on/);
  await expect(page.locator('.char-grid > :visible')).toHaveCount(4);
  await press('ArrowRight', 'Enter');
  expect(['macron', 'merkel', 'merz', 'washington']).toContain(await selected(page).getAttribute('data-char'));
  await press('ArrowUp', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'Enter', 'ArrowDown');
  await expect(page.locator('.char-grid > :visible')).toHaveCount(43);
  // Rangées de 13 : bas depuis la 1re colonne → 14e, 27e pilote, puis la rangée des pilotes perso.
  await page.locator('.char-card').first().hover();
  const seen: (string | null)[] = [];
  for (let i = 0; i < 3; i++) {
    await press('ArrowDown');
    seen.push(await selected(page).getAttribute('data-char'));
  }
  expect(seen).toEqual(['macron', 'hamon', 'perso-00000000']);
  await press('Enter');
  expect(await screen(page)).toBe('track');
  await page.context().close();
});

test('rouvre sur le dernier pilote validé, même après rechargement et sous une souris immobile', async ({ page }) => {
  const go = async (): Promise<void> => {
    await page.goto('/?nosw=1&mobile=0');
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
    await openFeature(page, 'race');
  };
  await go();
  await page.locator('.char-box [data-char="merkel"]').click();
  await page.keyboard.press('Escape');
  await page.locator('.char-box [data-char="attal"]').hover();
  await page.keyboard.press('Escape');
  await expect(page.locator('.solo-btn')).toBeVisible();
  await openFeature(page, 'race');
  await expect(selected(page)).toHaveAttribute('data-char', 'merkel');
  await go();
  await expect(selected(page)).toHaveAttribute('data-char', 'merkel');
});

test('portraits : créés un par un après l’ouverture, sans longue image', async ({ page }) => {
  await page.goto('/?nosw=1&mobile=0');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  await useFakeCustoms(page);
  const r = await page.evaluate(async () => {
    const counts: number[] = [];
    const n = () => document.querySelectorAll('.char-box .dp-face canvas').length;
    let t = 0;
    let worst = 0;
    const m = window.__game!.game.menus;
    m.setPlayers(1);
    m.show('character');
    counts.push(n());
    t = performance.now();
    while (n() < 42 && counts.length < 400) {
      await new Promise(requestAnimationFrame);
      const now = performance.now();
      worst = Math.max(worst, now - t);
      t = now;
      counts.push(n());
    }
    return { counts, worst, steps: Math.max(...counts.slice(1).map((c, i) => c - counts[i])) };
  });
  console.log(`[pilotes] 42 portraits en ${r.counts.length - 1} images, image la plus longue ${r.worst.toFixed(0)} ms`);
  expect(r.counts[0]).toBe(0);
  expect(r.counts.at(-1)).toBe(42);
  expect(r.steps).toBeLessThanOrEqual(2);
});

test('pilotes factices absents du jeu normal', async ({ page }) => {
  await page.goto('/?nosw=1&mobile=0');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  await openFeature(page, 'race');
  await expect(page.locator('.char-card')).toHaveCount(38);
  await expect(page.locator('.perso-card:not(.perso-new)')).toHaveCount(0);
});

test.describe('en ligne', () => {
  test('pilote pris grisé avec le pseudo, mêmes bots chez l’hôte et l’invité', async ({ browser }) => {
    test.setTimeout(90_000);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const load = async (query: string): Promise<Page> => {
      const p = await ctx.newPage();
      await p.goto(`/?nosw=1&mobile=0&net=loopback${query}`);
      await p.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
      return p;
    };
    const host = await load('');
    await openFeature(host, 'online');
    await host.getByTestId('net-name').fill('Hôtesse');
    await host.getByTestId('net-create').click();
    const code = (await host.getByTestId('net-room-code').textContent())!.trim();
    const guest = await load(`&room=${code}`);
    await expect(host.getByTestId('net-bots')).toContainText('6 bots', { timeout: 15_000 });

    const pick = '.net-char:not(.taken):not(.locked)';
    const mine = await host.locator(pick).last().getAttribute('data-char');
    await host.locator(pick).last().click();
    const taken = guest.locator(`.net-char[data-char="${mine}"]`);
    await expect(taken).toHaveClass(/taken/);
    await expect(taken.locator('.pick-badge')).toHaveText('Hôtesse');

    await host.getByTestId('net-track').selectOption('test');
    await host.getByTestId('net-launch').click();
    const ids = async (p: Page): Promise<string[]> => {
      await p.waitForFunction(() => (window.__game!.net as { race?: { started: boolean } | null }).race?.started === true, null, { timeout: 15_000 });
      return p.evaluate(() => window.__game!.racers.map((r) => r.character.id));
    };
    const [a, b] = [await ids(host), await ids(guest)];
    expect(a).toHaveLength(8);
    expect(new Set(a).size).toBe(8);
    expect(a.slice(2)).toEqual(b.slice(2)); // bots : même liste, même ordre
    expect([...a].sort()).toEqual([...b].sort());
    await ctx.close();
  });
});
