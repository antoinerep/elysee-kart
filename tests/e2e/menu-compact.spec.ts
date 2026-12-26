/**
 * Menus compacts (retour PO « le menu principal ne tient pas à l'écran ») : titre, pilote et circuit tiennent
 * sans défilement en 1280×720, 1440×900 et en paysage mobile (844×390, 667×375) ; logo ≤ 18 % de la hauteur ;
 * bandeau cookies qui ne masque aucun bouton du titre ; bouton du son. Parcours du titre : title-menu.spec.ts.
 */
import { test, expect, type Page } from '@playwright/test';
import { openFeatureByKeys } from './helpers/menu';

async function load(page: Page, query: string): Promise<void> {
  await page.goto('/' + query);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 20_000 });
}

/** Aucun défilement de l'écran visible et aucun bouton hors de la fenêtre. */
async function fits(page: Page): Promise<{ overflow: string[]; cut: string[] }> {
  return page.evaluate(() => {
    const overflow: string[] = [];
    const cut: string[] = [];
    for (const o of document.querySelectorAll<HTMLElement>('#hud .overlay:not(.hidden)')) {
      if (o.scrollHeight > o.clientHeight + 1) overflow.push(`${o.className} ${o.scrollHeight}>${o.clientHeight}`);
      const box = o.firstElementChild as HTMLElement | null;
      if (box && box.scrollHeight > box.clientHeight + 1 && getComputedStyle(box).overflowY !== 'visible') overflow.push(`${box.className} ${box.scrollHeight}>${box.clientHeight}`);
      for (const b of o.querySelectorAll<HTMLElement>('button, .diff-btn, .diff-card, .char-card, .track-card')) {
        const r = b.getBoundingClientRect();
        if (r.width === 0) continue;
        // Téléphone : la grille des pilotes défile (docs/pilotes-2.md §16), ses cartes peuvent dépasser en bas.
        const g = b.closest('.char-grid');
        if (g && getComputedStyle(g).overflowY === 'auto' && g.scrollHeight > g.clientHeight && g.getBoundingClientRect().bottom <= innerHeight) continue;
        // Téléphone : les circuits défilent en largeur, les cartes suivantes dépassent à droite.
        const l = b.closest('.track-list');
        if (l && l.scrollWidth > l.clientWidth && r.top >= 0 && r.bottom <= innerHeight) continue;
        if (r.top < -0.5 || r.bottom > innerHeight + 0.5 || r.left < -0.5 || r.right > innerWidth + 0.5) cut.push((b.textContent ?? '').trim().slice(0, 24));
      }
    }
    return { overflow, cut };
  });
}

const SIZES = [
  { w: 1440, h: 900, q: '?mobile=0&nosw=1' },
  { w: 1280, h: 720, q: '?mobile=0&nosw=1' },
  { w: 844, h: 390, q: '?mobile=1&nosw=1' },
  { w: 667, h: 375, q: '?mobile=1&nosw=1' },
];

for (const s of SIZES) {
  test(`titre, pilote, circuit sans défilement en ${s.w}×${s.h}`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, hasTouch: s.w < 1000 });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await load(page, s.q);
    await expect(page.locator('.overlay.title')).toBeVisible();
    // Quatre entrées seulement, « Jouer » en premier.
    await expect(page.locator('.overlay.title .menu-btn').first()).toContainText('Jouer');
    await expect(page.locator('.overlay.title .menu-btn')).toHaveCount(4);
    await expect(page.locator('.overlay.title table')).toHaveCount(0);
    const h1 = await page.evaluate(() => (document.querySelector('.overlay.title h1') as HTMLElement).getBoundingClientRect().height / innerHeight);
    expect(h1).toBeLessThanOrEqual(0.18);
    expect(await fits(page)).toEqual({ overflow: [], cut: [] });
    if (s.w < 1000) {
      // Au doigt : toutes les cibles du titre (dont 🔊/🔇) ≥ 44 px.
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.overlay.title button')]
          .filter((b) => b.offsetWidth > 0 && (b.offsetHeight < 44 || b.offsetWidth < 44))
          .map((b) => b.textContent),
      );
      expect(small).toEqual([]);
    }
    for (const players of [1, 2]) {
      await page.evaluate((n) => {
        const m = window.__game!.game.menus;
        m.setPlayers(n);
        m.show('character');
      }, players);
      expect(await fits(page), `pilote ${players}J`).toEqual({ overflow: [], cut: [] });
    }
    await page.evaluate(() => window.__game!.game.menus.show('track'));
    expect(await fits(page), 'circuit').toEqual({ overflow: [], cut: [] });
    if (s.w === 1280) await page.screenshot({ path: 'test-results/menu-compact-circuit.png' });
    expect(errors, errors.join('\n')).toEqual([]);
    await ctx.close();
  });
}

test('bandeau cookies : ne masque aucun bouton du titre (desktop et mobile)', async ({ browser }) => {
  for (const s of [
    { w: 1280, h: 720, q: '?mobile=0&nosw=1&ga=G-TEST000000' },
    { w: 667, h: 375, q: '?mobile=1&nosw=1&ga=G-TEST000000' },
  ]) {
    const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, hasTouch: s.w < 1000 });
    const page = await ctx.newPage();
    await load(page, s.q);
    await expect(page.locator('#consent-banner')).toBeVisible();
    await page.waitForTimeout(200);
    const covered = await page.evaluate(() => {
      const r = (document.getElementById('consent-banner') as HTMLElement).getBoundingClientRect();
      return [...document.querySelectorAll<HTMLElement>('.overlay.title button')]
        .filter((b) => {
          const q = b.getBoundingClientRect();
          return q.width > 0 && q.bottom > r.top && q.top < r.bottom && q.right > r.left && q.left < r.right;
        })
        .map((b) => b.textContent);
    });
    expect(covered, `${s.w}×${s.h}`).toEqual([]);
    expect(await fits(page)).toEqual({ overflow: [], cut: [] });
    await ctx.close();
  }
});

test('bouton 🔊/🔇 : coupe tout le son, persistant après rechargement ; coin des menus', async ({ page }) => {
  await load(page, '?mobile=0&nosw=1');
  const btn = page.locator('.overlay.title .mute-btn');
  await expect(btn).toHaveText('🔊');
  const box = (await btn.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);
  await btn.click();
  await expect(btn).toHaveText('🔇');
  expect(await page.evaluate(() => window.__game!.game.mode)).toBe('menu'); // le clic ne lance pas la partie
  expect(await page.evaluate(() => window.__game!.audio.getVolumes().muted)).toBe(true);
  const vols = await page.evaluate(() => JSON.parse(localStorage.getItem('elysee-kart.audio') ?? '{}'));
  expect(vols.muted).toBe(true);
  // Rechargement : toujours coupé, volumes conservés
  await page.reload();
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 20_000 });
  await expect(page.locator('.overlay.title .mute-btn')).toHaveText('🔇');
  expect(await page.evaluate(() => window.__game!.audio.getVolumes())).toMatchObject({ muted: true, music: vols.music, sfx: vols.sfx });
  // Coin haut-droit : masqué au titre, visible sur les autres menus ; re-clic = son rétabli.
  await expect(page.locator('.mute-corner')).toBeHidden();
  await openFeatureByKeys(page, 'race');
  await expect(page.locator('.char-grid')).toBeVisible();
  const corner = page.locator('.mute-corner');
  await expect(corner).toBeVisible();
  await expect(corner).toHaveText('🔇');
  await corner.click();
  await expect(corner).toHaveText('🔊');
  expect(await page.evaluate(() => window.__game!.audio.getVolumes().muted)).toBe(false);
  await expect(page.locator('.overlay.menu:not(.hidden) .char-card')).toHaveCount(45); // toujours à l'écran pilote
});
