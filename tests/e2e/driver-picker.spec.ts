/**
 * Écran de choix du pilote (docs/pilotes-2.md §16) : 45 pilotes du jeu, puis 45 + 4 pilotes perso (50 cartes,
 * pilotes perso factices de `helpers/fakeDrivers.ts`), aux 5 tailles d'écran ; onglets par groupe et « A → Z », « Au hasard », choix à deux, réouverture, doigt.
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { CHARACTERS } from '../../src/data/characters';
import { byFamilyName, driverGroup, DRIVER_GROUPS, type DriverGroup } from '../../src/data/driverGroups';
import { driverCard, duoGrid, openFeature } from './helpers/menu';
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

/** Cartes en tout : 45 pilotes et « + Mon pilote », avec ou sans 4 pilotes perso. Onglets : compte lu dans la liste. */
type Cards = 46 | 50;
type Tab = DriverGroup | 'az';
const TABS: readonly Tab[] = [...DRIVER_GROUPS, 'az'];
const LABELS = ['Candidats 2027', 'Présidents français', 'Figures françaises', 'Invités du monde', 'A → Z'];
/** Pilotes du jeu attendus dans un onglet, dans l'ordre. */
const inTab = (id: Tab): string[] => CHARACTERS.filter((c) => id === 'az' || driverGroup(c) === id).sort(byFamilyName).map((c) => c.id);
const count = (id: Tab): number => inTab(id).length;
/** Cartes de l'Atelier, au bout de chaque onglet : « + Mon pilote » et les pilotes perso. */
const extras = (cards: Cards): number => cards - CHARACTERS.length;
const tab = (page: Page, id: Tab) => page.locator(`.char-box [data-tab="${id}"]`);

async function open(browser: Browser, w: number, h: number, cards: Cards, feature: 'race' | 'duo' = 'race'): Promise<Page> {
  const touch = h <= 500;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
  // Sous 30 % de batterie, le jeu propose l'économie d'énergie par-dessus le menu : le test ne doit pas dépendre du Mac.
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'getBattery', { value: undefined }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => {
    throw e;
  });
  await page.goto(`/?nosw=1&mobile=${touch ? 1 : 0}`);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  if (cards === 50) await useFakeCustoms(page);
  await openFeature(page, feature, touch ? 'tap' : 'click');
  const grids = feature === 'duo' ? 2 : 1;
  await expect(page.locator('.char-grid > *')).toHaveCount(cards * grids);
  await expect(page.locator('.char-grid > :visible')).toHaveCount((count('candidats') + extras(cards)) * grids); // premier groupe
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
  for (const cards of [46, 50] as const)
    test(`ordinateur ${w}×${h}, ${cards} cartes : tout tient, fiche fixe`, async ({ browser }) => {
      const page = await open(browser, w, h, cards);
      const top = () => page.locator('.char-bottom').evaluate((e) => Math.round(e.getBoundingClientRect().top));
      const y = await top();
      await expect(page.locator('.char-box .dp-face canvas:not(.fresh)')).toHaveCount(count('candidats') + extras(cards) - 1); // apparitions terminées dans l'onglet ouvert
      for (const id of TABS) {
        await tab(page, id).click();
        const visible = page.locator('.char-grid > :visible');
        await expect(visible).toHaveCount(count(id) + extras(cards));
        for (let i = 0; i < (await visible.count()); i++) {
          await visible.nth(i).hover();
          expect(await problems(page, false), `${id}, carte ${i}`).toEqual([]);
          expect(await top()).toBe(y);
        }
        await page.screenshot({ path: `test-results/pilotes-${cards}-${w}-${id}.png` });
      }
      await tab(page, 'candidats').click();
      // Portraits déjà peints : pas de nouvelle apparition au changement d'onglet.
      expect(await page.locator('.char-box .dp-face canvas').evaluateAll((l) => l.filter((c) => c.getAnimations().length).length)).toBe(0);
      await page.waitForTimeout(400); // aperçu 3D différé
      await expect(page.locator('.char-box .dp-face canvas')).toHaveCount(cards - 1);
      await page.screenshot({ path: `test-results/pilotes-${cards}-${w}.png` });
      await page.context().close();
      const duo = await open(browser, w, h, cards, 'duo');
      for (const id of TABS) {
        for (const p of [1, 2] as const) {
          await duo.locator(`${duoGrid(p)} [data-tab=${id}]`).click();
          const g = await duo.locator(`${duoGrid(p)} .char-grid`).evaluate((e) => e.scrollHeight - e.clientHeight);
          if (id === 'az') expect(g, 'à deux, A → Z défile').toBeGreaterThan(20);
          else expect(g, `à deux, ${id} tient sans défiler`).toBeLessThanOrEqual(1);
        }
        expect(await problems(duo, id === 'az'), `à deux, ${id}`).toEqual([]);
      }
      await duo.locator(`${duoGrid(1)} .char-card:visible`).nth(2).click();
      await expect(duo.locator('.char-card.duo-locked .duo-tag.p1')).toHaveText('J1 ✓');
      expect(await problems(duo, true), 'à deux').toEqual([]);
      await duo.context().close();
    });

for (const { w, h } of PHONES)
  for (const cards of [46, 50] as const)
    test(`téléphone ${w}×${h}, ${cards} cartes : grille défilante, fiche fixe, deux appuis`, async ({ browser }) => {
      const page = await open(browser, w, h, cards);
      const grid = page.locator('.char-grid');
      const g = await grid.evaluate((e) => {
        const c = [...e.children].map((x) => x.getBoundingClientRect()).filter((r) => r.width > 0);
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

      const tabs = await page.locator('.char-box .dp-chip').evaluateAll((l) => l.map((e) => e.getBoundingClientRect()).filter((r) => r.width < 44 || r.height < 44).length);
      expect(tabs, 'onglets trop petits').toBe(0);
      await tab(page, 'figures').tap();
      await expect(page.locator('.char-grid > :visible')).toHaveCount(count('figures') + extras(cards));
      expect(await problems(page, true)).toEqual([]);
      await page.screenshot({ path: `test-results/pilotes-${cards}-${w}-figures.png` });
      expect(await screen(page)).toBe('character');

      // 1er appui : voir ; autre carte : voir ; 2e appui : valider.
      const last = page.locator('.char-card:visible').last();
      await last.tap();
      await expect(last).toHaveClass(/selected/);
      expect(await problems(page, true)).toEqual([]);
      const other = page.locator('.char-card:visible').nth(8);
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

test('onglets : répartition, rôles, « Au hasard » dans l’onglet, clavier seul', async ({ browser }) => {
  let page = await open(browser, 1280, 720, 46);
  await expect(page.locator('.char-box [role=tablist] [role=tab]')).toHaveText(TABS.map((id, k) => `${LABELS[k]} ${count(id)}`));
  await expect(page.getByRole('tab', { name: `Candidats 2027, ${count('candidats')} pilotes` })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: `Candidats 2027, ${count('candidats')} pilotes` })).toBeVisible();
  const ids = () => page.locator('.char-card:visible').evaluateAll((l) => l.map((e) => (e as HTMLElement).dataset.char));
  expect(await ids()).toEqual(inTab('candidats'));
  /** « Au hasard » balayé d'un bout à l'autre du tirage. */
  const draw = () =>
    page.evaluate(() => {
      const real = Math.random;
      const out = new Set<string>();
      for (let k = 0; k < 200; k++) {
        Math.random = () => (k + 0.5) / 200;
        document.querySelector<HTMLElement>('.char-box .dp-random')!.click();
        Math.random = real;
        out.add(document.querySelector<HTMLElement>('.char-box .char-card.selected')!.dataset.char!);
      }
      return [...out].sort();
    });
  expect(await draw()).toEqual((await ids()).sort());
  for (const id of TABS.slice(1)) {
    await tab(page, id).click();
    await expect(tab(page, id)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('perso-new')).toBeVisible();
    expect(await ids()).toEqual(inTab(id));
    // Jamais Jean-Marie Le Pen, pourtant affiché et choisissable.
    expect(await draw()).toEqual((await ids()).filter((x) => x !== 'jmlepen').sort());
  }
  await page.context().close();

  page = await open(browser, 1280, 720, 50);
  await expect(page.locator('.char-box .dp-tab')).toHaveText(TABS.map((id, k) => `${LABELS[k]} ${id === 'az' ? 49 : count(id)}`));
  const press = async (...keys: string[]) => {
    for (const k of keys) {
      await page.keyboard.press(k);
      await page.waitForTimeout(60); // file de menu : une action par image
    }
  };
  // Depuis la 1re rangée : haut → onglets, droite → l'onglet suivant s'ouvre aussitôt ; après « A → Z », « Au hasard ».
  await page.locator('.char-card:visible').first().hover();
  await press('ArrowUp');
  for (const id of TABS.slice(1)) {
    await press('ArrowRight');
    await expect(tab(page, id)).toHaveClass(/on/);
    await expect(page.locator('.char-grid > :visible')).toHaveCount(count(id) + 5);
  }
  await press('ArrowRight', 'Enter');
  await expect(tab(page, 'az')).toHaveClass(/on/);
  await expect(page.locator('.driver-picker.in-bar')).toHaveCount(0);
  // De retour dans un groupe, on retrouve le pilote qu'on y regardait.
  await tab(page, 'figures').click();
  await page.locator('.char-card:visible').nth(3).hover();
  const was = await selected(page).getAttribute('data-char');
  await tab(page, 'monde').click();
  await expect(selected(page)).not.toHaveAttribute('data-char', was!);
  await tab(page, 'figures').click();
  await expect(selected(page)).toHaveAttribute('data-char', was!);
  // Bas depuis la 1re colonne → début de la 2e rangée, puis « + Mon pilote » et les pilotes perso, sur leur rangée.
  await page.locator('.char-card:visible').first().hover();
  const cols = await page.locator('.char-box .driver-picker').evaluate((el) => Number(getComputedStyle(el).getPropertyValue('--cols')));
  expect(cols).toBeGreaterThanOrEqual(8);
  await press('ArrowDown');
  await expect(selected(page)).toHaveAttribute('data-char', inTab('figures')[cols]);
  await press('ArrowDown');
  await expect(page.getByTestId('perso-new')).toHaveClass(/selected/);
  await press('ArrowRight');
  await expect(selected(page)).toHaveAttribute('data-char', 'perso-00000000');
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
  await (await driverCard(page, 'merz')).click();
  await page.keyboard.press('Escape');
  await (await driverCard(page, 'attal')).hover();
  await page.keyboard.press('Escape');
  await expect(page.locator('.solo-btn')).toBeVisible();
  await openFeature(page, 'race');
  await expect(selected(page)).toHaveAttribute('data-char', 'merz');
  await go();
  await expect(selected(page)).toHaveAttribute('data-char', 'merz');
  await expect(selected(page)).toBeVisible();
  await expect(tab(page, 'monde')).toHaveClass(/on/);
  // « A → Z » est retenu, curseur sur le même pilote.
  await tab(page, 'az').click();
  await expect(selected(page)).toHaveAttribute('data-char', 'merz');
  await go();
  await expect(tab(page, 'az')).toHaveClass(/on/);
  await expect(selected(page)).toHaveAttribute('data-char', 'merz');
});

test('à deux : chacun ses onglets, au clavier et à la souris, sans bouger l’autre', async ({ browser }) => {
  const page = await open(browser, 1280, 720, 46, 'duo');
  await page.mouse.move(2, 400);
  const on = (p: 1 | 2) => page.locator(`${duoGrid(p)} .dp-tab.on`);
  const cur = (p: 1 | 2) => page.locator(`${duoGrid(p)} .cur-p${p}`);
  const press = async (...keys: string[]) => {
    for (const k of keys) {
      await page.keyboard.press(k);
      await page.waitForTimeout(60);
    }
  };
  const two = (await cur(2).getAttribute('data-char'))!;
  // J1 (ZQSD) : première rangée → onglets → « Présidents français ».
  await page.evaluate(() => window.__game!.game.menus.show('character'));
  while (!(await page.locator(`${duoGrid(1)} .dp-tab.cursor`).count())) await press('KeyW');
  await press('KeyD');
  await expect(on(1)).toHaveAttribute('data-tab', 'presidents');
  await expect(on(2)).toHaveAttribute('data-tab', 'candidats');
  await expect(cur(2)).toHaveAttribute('data-char', two);
  await expect(cur(1)).toHaveAttribute('data-char', inTab('presidents')[0]);
  await press('KeyS', 'KeyD', 'Space');
  await expect(page.getByTestId('duo-sheet-1')).toHaveClass(/ready/);
  await expect(page.getByTestId('duo-sheet-1').locator('.duo-name')).toHaveText('Charles de Gaulle');
  // J2 à la souris, dans sa moitié ; le pilote du J1 y est pris.
  await page.locator(`${duoGrid(2)} [data-tab=presidents]`).click();
  const taken = page.locator(`${duoGrid(2)} [data-char=degaulle]`);
  await expect(taken).toHaveClass(/taken/);
  await expect(taken.locator('.pick-badge')).toHaveText('J1');
  await taken.click();
  await expect(page.getByTestId('duo-sheet-2')).not.toHaveClass(/ready/);
  await page.locator(`${duoGrid(2)} [data-tab=az]`).click();
  await expect(on(1)).toHaveAttribute('data-tab', 'presidents');
  // « A → Z » défile avec le curseur du J2.
  await press('KeyI', 'KeyI', 'KeyI');
  await expect(cur(2)).toBeVisible();
  for (let i = 0; i < 6; i++) await press('KeyK');
  await expect(cur(2)).toBeInViewport({ ratio: 0.9 });
  // Un clic dans la moitié du J1 change SON choix.
  await page.locator(`${duoGrid(1)} [data-char=chirac]`).click();
  await expect(page.getByTestId('duo-sheet-1').locator('.duo-name')).toHaveText('Jacques Chirac');
  await (await driverCard(page, 'trump', 'click', duoGrid(2))).click();
  await expect.poll(() => screen(page)).toBe('track');
  const s = await page.evaluate(() => window.__game!.game.menus.selection);
  expect([s.characterId, s.characterId2]).toEqual(['chirac', 'trump']);
  await page.context().close();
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
  await expect(page.locator('.char-card')).toHaveCount(CHARACTERS.length);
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

    // Onglets du salon : celui qu'on consulte reste ouvert quand la souris sort de la grille ou qu'un message arrive.
    const lobbyTab = (id: string) => host.locator(`[data-testid=net-chars] [data-tab="${id}"]`);
    await expect(lobbyTab('candidats')).toHaveAttribute('aria-selected', 'true');
    await lobbyTab('candidats').focus();
    await host.keyboard.press('ArrowRight');
    await expect(lobbyTab('presidents')).toBeFocused();
    await expect(lobbyTab('presidents')).toHaveAttribute('aria-selected', 'true');
    await host.locator('.net-char[data-char="giscard"]').hover();
    await host.mouse.move(2, 2);
    await host.waitForTimeout(300);
    await expect(host.locator('.net-char:visible')).toHaveCount(count('presidents'));

    const pick = '.net-char:visible:not(.taken):not(.locked)';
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
