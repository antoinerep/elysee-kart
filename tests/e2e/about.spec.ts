/**
 * Écran « ℹ️ À propos » (src/ui/AboutPanel.ts) + ligne « Œuvre satirique » du titre : ouverture par le bouton
 * secondaire et par la ligne du titre, crédits, hébergeur, liens externes sûrs, Échap ferme, rien ne
 * déborde en 1280×720 et en paysage mobile 844×390 ; « À propos » n'est plus dans la pause.
 */
import { test, expect, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

async function load(page: Page, query: string): Promise<void> {
  await page.goto('/' + query);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 20_000 });
}

/** Boîte du panneau et éléments interactifs entièrement dans la fenêtre. */
async function aboutFits(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const bad: string[] = [];
    const box = document.querySelector<HTMLElement>('[data-testid=about-panel] .about-box')!;
    const r = box.getBoundingClientRect();
    if (r.top < -0.5 || r.left < -0.5 || r.bottom > innerHeight + 0.5 || r.right > innerWidth + 0.5) bad.push(`box ${Math.round(r.width)}×${Math.round(r.height)}`);
    if (box.scrollWidth > box.clientWidth + 1) bad.push('défilement horizontal');
    for (const b of box.querySelectorAll<HTMLElement>('.fb-head button, .fb-actions button')) {
      const q = b.getBoundingClientRect();
      if (q.top < -0.5 || q.bottom > innerHeight + 0.5 || q.right > innerWidth + 0.5) bad.push((b.textContent ?? '').trim());
    }
    return bad;
  });
}

for (const s of [
  { w: 1280, h: 720, q: '?mobile=0&nosw=1' },
  { w: 844, h: 390, q: '?mobile=1&nosw=1' },
]) {
  test(`À propos : crédits, hébergeur, liens, Échap — tient en ${s.w}×${s.h}`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, hasTouch: s.w < 1000 });
    const page = await ctx.newPage();
    await load(page, s.q);
    const satire = page.locator('[data-testid=title-satire]');
    await expect(satire).toHaveText('Œuvre satirique — personnages caricaturés, rien de sérieux.');
    await expect(satire).toBeInViewport({ ratio: 1 });
    await openFeature(page, 'about');
    const panel = page.locator('[data-testid=about-panel]');
    await expect(panel).toBeVisible();
    const credits = panel.locator('[data-testid=about-credits]');
    await expect(credits).toContainText('antoinerep');
    await expect(credits).toContainText('Sam, Pab, Jojo et leur correspondant Juju');
    await expect(panel.locator('[data-testid=about-legal]')).toContainText('GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107');
    await expect(panel).toContainText('Une personne représentée souhaite un changement ? Écrivez-nous, ce sera fait rapidement.');
    await expect(panel).toContainText('PolyForm Noncommercial 1.0.0');
    await expect(panel).toContainText('CC BY-NC-SA 4.0');
    const links = await panel.locator('a').evaluateAll((as) => as.map((a) => [(a as HTMLAnchorElement).href, a.getAttribute('target'), a.getAttribute('rel')]));
    expect(links.map((l) => l[0])).toEqual(
      expect.arrayContaining([
        'https://github.com/antoinerep',
        'https://github.com/antoinerep/elysee-kart/discussions',
        'https://github.com/antoinerep/elysee-kart/issues',
        'https://github.com/antoinerep/elysee-kart/blob/main/LICENSE.md',
        'https://github.com/antoinerep/elysee-kart/blob/main/LICENSE-CONTENT.md',
      ]),
    );
    for (const l of links) expect([l[1], l[2]]).toEqual(['_blank', 'noopener']);
    expect(await aboutFits(page)).toEqual([]);
    if (s.w === 1280) await page.screenshot({ path: 'test-results/about-1280.png' });
    // Les touches n'atteignent pas le menu ; Échap ferme, le titre reste affiché.
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    expect(await page.evaluate(() => [window.__game!.game.menus.screen, window.__game!.game.mode])).toEqual(['title', 'menu']);
    // Même chose quand les deux touches arrivent dans la même image : le panneau ne se rouvre pas (défaut corrigé).
    await openFeature(page, 'about');
    await page.evaluate(() => {
      for (const code of ['Enter', 'Escape']) {
        for (const type of ['keydown', 'keyup']) (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(type, { key: code, code, bubbles: true, cancelable: true }));
      }
    });
    await page.waitForTimeout(400);
    await expect(panel).toBeHidden();
    // La ligne « Œuvre satirique » ouvre aussi le panneau (sans lancer « Jouer »).
    await satire.click();
    await expect(panel).toBeVisible();
    await panel.locator('[data-testid=about-close]').click();
    await expect(panel).toBeHidden();
    expect(await page.evaluate(() => window.__game!.game.menus.screen)).toBe('title');
    // Lien « Donner son avis » du panneau → formulaire.
    await satire.click();
    await panel.locator('[data-testid=about-feedback]').click();
    await expect(page.locator('[data-testid=fb-panel]')).toBeVisible({ timeout: 15_000 });
    await ctx.close();
  });
}

test('panneau ouvert depuis la pause : Échap le ferme sans reprendre la course ; « À propos » reste au titre', async ({ page }) => {
  await load(page, '?mobile=0&nosw=1');
  await page.evaluate(() => window.__game!.start());
  await page.waitForFunction(() => window.__game!.game.mode === 'race', null, { timeout: 30_000 });
  await page.evaluate(() => window.__game!.game.setPaused(true));
  await expect(page.locator('.overlay.pause')).not.toContainText('À propos');
  await page.locator('.pause-feedback').click();
  const panel = page.locator('[data-testid=fb-panel]');
  await expect(panel).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.overlay.pause')).toBeHidden(); // remplacé, pas recouvert
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(page.locator('.overlay.pause')).toBeVisible();
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__game!.game.paused)).toBe(true);
});
