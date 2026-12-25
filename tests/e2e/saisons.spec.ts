/** Fêtes de saison : étoile et pastille selon la date de l'appareil, rien n'est présélectionné, la pastille ne lance pas la course. */
import { test, expect, type Browser, type Page } from '@playwright/test';

const PC = { w: 1280, h: 720, q: '?mobile=0&nosw=1' };
const PHONE = { w: 667, h: 375, q: '?mobile=1&nosw=1&alademande=1' };
const PHONE_PLUS = { w: 844, h: 390, q: PHONE.q };
const SMALL = { w: 568, h: 320, q: '?mobile=1&nosw=1&alademande=1' };

/** Titre affiché le jour demandé (midi, heure locale). */
async function open(browser: Browser, day: string, s = PC, lang = 'fr'): Promise<Page> {
  const touch = s.w < 1000;
  const page = await (await browser.newContext({ viewport: { width: s.w, height: s.h }, hasTouch: touch, isMobile: touch })).newPage();
  await page.clock.setFixedTime(new Date(`${day}T12:00:00`));
  await page.addInitScript(() => {
    localStorage.setItem('elysee-kart.a2hs-dismissed', '1');
    localStorage.setItem('elysee-kart.silent-tip', '1');
  });
  await page.goto(`/${s.q}&lang=${lang}`);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  await expect(page.locator('.title-stars.ready')).toBeVisible();
  return page;
}
const tracks = (page: Page) => page.evaluate(() => window.__game!.game.menus.show('track'));
const picked = (page: Page) => page.evaluate(() => { const m = window.__game!.game.menus; return { mode: window.__game!.game.mode, screen: m.screen, track: m.selection.trackId, variant: m.selection.variant }; });
const shot = async (page: Page, name: string): Promise<void> => {
  if (!process.env.SAISONS_SHOTS) return;
  await page.waitForTimeout(500); // fondu des pilotes en vedette
  await page.screenshot({ path: `${process.env.SAISONS_SHOTS}/${name}.png` });
};
const pill = (page: Page) => page.getByTestId('title-season');

test('Noël : étoiles sans présélection ; la pastille mène à la ville et au mode, sans lancer', async ({ browser }) => {
  const page = await open(browser, '2026-12-25');
  await expect(pill(page)).toHaveText('En ce moment : Nuit de Noël');
  await shot(page, 'noel-titre-1280');
  const keys = () => page.evaluate(() => Object.keys(localStorage).sort());
  const before = await keys();
  await tracks(page);
  expect(await picked(page)).toMatchObject({ track: 'test', variant: 'normal' }); // première carte, comme sans fête
  const star = page.locator('.track-list .season-badge');
  await expect(star).toHaveCount(1);
  await expect(star).toHaveAttribute('aria-label', 'En ce moment : Nuit de Noël');
  await expect(page.locator('.track-card.in-season')).toContainText('La Chambre');
  await expect(page.locator('.variant-btn .season-badge')).toHaveCount(0);
  await page.locator('.track-card.in-season').click();
  expect(await picked(page)).toMatchObject({ track: 'chambre', variant: 'normal' });
  await expect(page.locator('.variant-btn.in-season')).toHaveText('Nuit de Noël');
  expect(await keys()).toEqual(before);

  // Pastille au clavier : pilote, retour au titre, puis jusqu'à l'écran circuit.
  await page.evaluate(() => window.__game!.game.menus.show('title'));
  await pill(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.char-grid')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.overlay.title')).toBeVisible();
  await pill(page).click();
  await expect(page.locator('.char-grid')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('.track-list')).toBeVisible();
  await page.waitForTimeout(400);
  expect(await picked(page)).toEqual({ mode: 'menu', screen: 'track', track: 'chambre', variant: 'noel' });
  await expect(page.locator('.variant-btn.in-season')).toHaveClass(/selected/);
  await shot(page, 'noel-circuit-1280');
  await page.context().close();
});

test('hors période : ni pastille ni étoile', async ({ browser }) => {
  for (const s of [PC, PHONE]) {
    const page = await open(browser, '2026-07-01', s);
    await expect(pill(page)).toBeHidden();
    await shot(page, `hors-titre-${s.w}`);
    await tracks(page);
    await expect(page.locator('.season-badge')).toHaveCount(0);
    await shot(page, `hors-circuit-${s.w}`);
    await page.context().close();
  }
});

test('téléphone : étoiles entières, pastille sur les grands seulement ; trois langues, noms longs', async ({ browser }) => {
  test.setTimeout(150_000);
  for (const lang of ['fr', 'en', 'de'])
    for (const [day, s] of [['2026-12-25', PHONE], ['2026-12-25', PHONE_PLUS], ['2026-12-08', SMALL], ['2026-05-05', SMALL], ['2026-05-05', PC]] as const) {
      const page = await open(browser, day, s, lang);
      const where = `${lang} ${day} ${s.w}`;
      if (s === PC || s === PHONE_PLUS) {
        await expect(pill(page)).toBeVisible();
        expect(await pill(page).evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && e.offsetHeight <= 44), where).toBe(true);
      } else await expect(pill(page)).toBeHidden();
      await shot(page, `${lang}-${day}-titre-${s.w}`);
      await tracks(page);
      await page.locator('.track-card.in-season').click();
      await expect(page.locator('.season-badge')).toHaveCount(2);
      const bad = await page.evaluate(() => {
        const out: string[] = [];
        for (const b of document.querySelectorAll('.season-badge')) {
          const r = b.getBoundingClientRect();
          if (r.width < 14 || r.left < 0 || r.top < 0) out.push('étoile coupée');
          const range = document.createRange();
          range.selectNodeContents(b.parentElement!.querySelector('.track-city') ?? b.parentElement!.firstChild!);
          for (const q of range.getClientRects()) if (Math.min(q.right, r.right) - Math.max(q.left, r.left) > 2 && Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > 2) out.push('étoile sur le texte');
        }
        const box = document.querySelector('.menu-box:has(> .track-list)')!;
        if (box.scrollHeight > box.clientHeight + 1) out.push('défile');
        return out;
      });
      await shot(page, `${lang}-${day}-circuit-${s.w}`);
      expect(bad, where).toEqual([]);
      await page.context().close();
    }
});
