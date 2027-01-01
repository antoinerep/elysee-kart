/** Petites fenêtres : écran circuit en 568×320 (toutes les villes, trois langues) et HUD de course en fenêtre d'ordinateur basse. */
import { test, expect, type Page } from '@playwright/test';

async function open(page: Page, query: string): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('elysee-kart.a2hs-dismissed', '1');
    localStorage.setItem('elysee-kart.silent-tip', '1');
  });
  await page.goto('/' + query);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
}

/** Paires d'éléments visibles qui se recouvrent, et éléments hors de la fenêtre. */
const clashes = (page: Page, sels: string): Promise<string[]> =>
  page.evaluate((s) => {
    const out: string[] = [];
    // Liste qui défile (téléphone) : seule la partie visible d'une carte compte.
    const shown = (e: HTMLElement): { left: number; right: number; top: number; bottom: number } => {
      const b = e.getBoundingClientRect();
      const list = e.parentElement;
      if (!e.matches('.track-card') || !list || list.scrollWidth <= list.clientWidth) return b;
      const x = list.getBoundingClientRect().left;
      return { left: Math.max(b.left, x), right: Math.min(b.right, x + list.clientWidth), top: b.top, bottom: b.bottom };
    };
    const l = [...document.querySelectorAll<HTMLElement>(s)].filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => ({ e, n: `${e.className} « ${(e.textContent ?? '').slice(0, 20)} »`, b: shown(e) })).filter((x) => x.b.right > x.b.left);
    l.forEach((x, i) => {
      if (x.b.left < -0.5 || x.b.top < -0.5 || x.b.right > innerWidth + 0.5 || x.b.bottom > innerHeight + 0.5) out.push(`hors écran : ${x.n}`);
      for (const y of l.slice(i + 1))
        if (Math.min(x.b.right, y.b.right) - Math.max(x.b.left, y.b.left) > 1 && Math.min(x.b.bottom, y.b.bottom) - Math.max(x.b.top, y.b.top) > 1) out.push(`${x.n} recouvre ${y.n}`);
    });
    return out;
  }, sels);

test('568×320 : « Lancer la course » ne recouvre rien, pour toutes les villes', async ({ browser }) => {
  test.setTimeout(150_000);
  for (const lang of ['fr', 'en', 'de']) {
    const ctx = await browser.newContext({ viewport: { width: 568, height: 320 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await open(page, `?mobile=1&nosw=1&lang=${lang}`);
    await page.evaluate(() => window.__game!.game.menus.show('track'));
    const cards = page.locator('.track-card');
    await expect(cards).toHaveCount(21);
    for (let i = 0; i < 21; i++) {
      await cards.nth(i).tap();
      await expect(cards.nth(i)).toHaveClass(/selected/);
      const where = `${lang}, ${(await cards.nth(i).locator('.track-city').textContent())!}`;
      expect(await clashes(page, '.track-card, .variant-btn, .surprise-note, .lap-btn, .diff-card, .fall-btn, .go-btn:not(.gp-go), .ek-back'), where).toEqual([]);
      const r = await page.evaluate(() => {
        const box = document.querySelector<HTMLElement>('.menu-box:has(> .track-list)')!;
        const targets = [...box.querySelectorAll<HTMLElement>('.track-card, .variant-btn, .lap-btn, .diff-card, .fall-btn, .go-btn')].filter((e) => e.checkVisibility());
        const list = box.querySelector<HTMLElement>('.track-list')!;
        const sel = list.querySelector<HTMLElement>('.track-card.selected')!.getBoundingClientRect();
        const x = list.getBoundingClientRect().left;
        return {
          hidden: sel.left < x - 1 || sel.right > x + list.clientWidth + 1,
          scroll: Math.max(box.scrollHeight - box.clientHeight, box.parentElement!.scrollHeight - box.parentElement!.clientHeight),
          small: targets.filter((e) => e.offsetHeight < 44 || e.offsetWidth < 44).map((e) => e.textContent),
          cut: targets.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent),
        };
      });
      expect(r.scroll, where).toBeLessThanOrEqual(1);
      expect({ small: r.small, cut: r.cut, hidden: r.hidden }, where).toEqual({ small: [], cut: [], hidden: false });
    }
    await ctx.close();
  }
});

test('ordinateur : « Lancer la course » visible sans défiler, pour tous les circuits', async ({ page }) => {
  test.setTimeout(150_000);
  for (const lang of ['fr', 'de']) {
    await page.setViewportSize({ width: 1280, height: 720 });
    // En allemand, un record sur chaque carte : la ligne de plus doit tenir aussi. En français, aucun.
    if (lang === 'de')
      await page.evaluate(() => {
        const best = [{ time: 61.234, characterId: 'merkel', date: 1 }];
        const ids = 'test lyon hambourg monistrol lille paris rome berlin marseille bruxelles londres venise repas chambre caventou stadtpark musee stade saintquentin saintefoy marches'.split(' ');
        const entries = Object.fromEntries(ids.flatMap((id) => ['50cc', '100cc', '150cc', '200cc'].flatMap((d) => [[`${id}|${d}|lap`, best], [`${id}|${d}|total|3`, best]])));
        localStorage.setItem('elysee-kart.records.v1', JSON.stringify({ version: 1, entries }));
      });
    await open(page, `?mobile=0&nosw=1&lang=${lang}`);
    await page.evaluate(() => window.__game!.game.menus.show('track'));
    const cards = page.locator('.track-card');
    await expect(page.locator('.track-panel svg')).toHaveCount(1); // tracés chargés à l'ouverture
    expect(await page.locator('.track-card .track-rec:not(:empty)').count()).toBe(lang === 'de' ? 20 : 0);
    for (const [width, height] of [[1280, 720], [1366, 768], [1440, 900], [1024, 640]]) {
      await page.setViewportSize({ width, height });
      for (let i = 0; i < 21; i++) {
        await cards.nth(i).click();
        await expect(cards.nth(i)).toHaveClass(/selected/);
        const where = `${lang}, ${width}×${height}, ${(await cards.nth(i).locator('.track-city').textContent())!}`;
        expect(await clashes(page, '.track-card, .track-panel, .variant-btn, .surprise-note, .lap-btn, .diff-card, .fall-btn, .go-btn:not(.gp-go), .ek-back'), where).toEqual([]);
        const r = await page.evaluate(() => {
          const box = document.querySelector<HTMLElement>('.menu-box:has(> .track-list)')!;
          const go = box.querySelector<HTMLElement>('.go-btn')!.getBoundingClientRect();
          const cut = [...box.querySelectorAll<HTMLElement>('.track-card, .track-panel')].filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1).map((e) => e.textContent);
          return { below: Math.max(0, Math.ceil(go.bottom - Math.min(innerHeight, box.getBoundingClientRect().bottom))), scroll: Math.max(0, box.scrollHeight - box.clientHeight - 1), cut };
        });
        expect(r, where).toEqual({ below: 0, scroll: 0, cut: [] });
      }
    }
  }
  expect(await page.evaluate(() => window.__game!.game.mode)).toBe('menu'); // choisir une carte ne lance jamais la course
});

test('fenêtre d’ordinateur basse : classement, place et minimap lisibles ensemble', async ({ page }) => {
  await open(page, '?mobile=0&nosw=1');
  await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', skipCountdown: true, trackId: 'test', laps: 3 }));
  await expect(page.locator('.hud-rank-row.me')).toHaveCount(1);
  for (const [w, h, rows] of [[960, 540, 8], [1024, 600, 8], [1280, 650, 8], [900, 510, 5]]) {
    await page.setViewportSize({ width: w, height: h });
    await expect(page.locator('.hud-minimap')).toBeVisible();
    await expect(page.locator('.hud-rank-row:visible')).toHaveCount(rows);
    await expect(page.locator('.hud-rank-row.me')).toBeVisible();
    expect(await clashes(page, '.hud-timer, .hud-rank-row, .hud-pos, .hud-minimap'), `${w}×${h}`).toEqual([]);
  }
  // Classement raccourci : cinq lignes, le joueur dedans, quelle que soit sa place.
  const windows = await page.evaluate(() => {
    const l = [...document.querySelectorAll<HTMLElement>('.hud-ranking .hud-rank-row')];
    return l.map((_, me) => {
      l.forEach((r, i) => r.classList.toggle('me', i === me));
      return l.map((r, i) => (r.checkVisibility() ? i + 1 : 0)).filter(Boolean).join('');
    });
  });
  expect(windows).toEqual(['12345', '12345', '12345', '23456', '34567', '45678', '45678', '45678']);
});
