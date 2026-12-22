/**
 * Mesure d'audience (src/analytics) : bandeau de consentement au menu (ID de test `?ga=G-TEST000000`),
 * aucune requête Google avant / sans acceptation, gtag.js demandé après acceptation, bandeau absent en course.
 */
import { test, expect, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

async function load(page: Page, query: string): Promise<{ gtm: string[]; errors: string[] }> {
  const gtm: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Toute requête Google est comptée puis bloquée (aucun envoi réel).
  await page.route(/googletagmanager\.com|google-analytics\.com/, (route) => {
    gtm.push(route.request().url());
    return route.abort();
  });
  await page.goto(query);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  return { gtm, errors };
}

test('navigateur piloté sans ?ga= : module inerte (aucun bandeau, aucune requête)', async ({ page }) => {
  const { gtm } = await load(page, '/');
  await page.waitForTimeout(400);
  expect(await page.locator('#consent-banner').count()).toBe(0);
  expect(await page.evaluate(() => window.__game!.analytics.enabled)).toBe(false);
  expect(gtm).toHaveLength(0);
});

test('Refuser : aucune requête vers googletagmanager.com', async ({ page }) => {
  const { gtm, errors } = await load(page, '/?ga=G-TEST000000');
  const banner = page.locator('#consent-banner');
  await expect(banner).toBeVisible();
  await expect(banner).toContainText('à des fins statistiques uniquement');
  // Boutons de même taille
  const sizes = await page.$$eval('#consent-banner .ek-consent-btn', (bs) => bs.map((b) => [b.getBoundingClientRect().width, b.getBoundingClientRect().height]));
  expect(sizes).toHaveLength(2);
  expect(Math.abs(sizes[0][0] - sizes[1][0])).toBeLessThan(1);
  expect(sizes[0][1]).toBe(sizes[1][1]);
  await page.getByRole('button', { name: 'Refuser' }).click();
  await expect(banner).toBeHidden();
  await page.waitForTimeout(500);
  expect(gtm).toHaveLength(0);
  const d = await page.evaluate(() => window.__game!.analytics);
  expect(d.consent).toBe('denied');
  expect(d.scriptLoaded).toBe(false);
  expect(await page.evaluate(() => typeof (window as unknown as { gtag?: unknown }).gtag)).toBe('undefined');
  expect(await page.evaluate(() => document.cookie.includes('_ga'))).toBe(false);
  // choix mémorisé : pas de bandeau au rechargement
  await page.reload();
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  await page.waitForTimeout(400);
  await expect(page.locator('#consent-banner')).toBeHidden();
  expect(gtm).toHaveLength(0);
  expect(errors).toEqual([]);
});

test('Accepter : gtag.js demandé une fois ; « Paramètres des cookies » rouvre le bandeau', async ({ page }) => {
  const { gtm } = await load(page, '/?ga=G-TEST000000');
  await page.getByRole('button', { name: 'Accepter' }).click();
  await expect(page.locator('#consent-banner')).toBeHidden();
  await expect.poll(() => gtm.filter((u) => u.includes('gtag/js')).length).toBe(1);
  expect(gtm[0]).toContain('id=G-TEST000000');
  const d = await page.evaluate(() => window.__game!.analytics);
  expect(d.consent).toBe('granted');
  expect(d.scriptLoaded).toBe(true);
  // Options → « Cookies » rouvre le bandeau sans lancer la partie.
  await openFeature(page, 'cookies');
  await expect(page.locator('#consent-banner')).toBeVisible();
  expect(await page.evaluate(() => window.__game!.game.mode)).toBe('menu');
  await page.getByRole('button', { name: 'Refuser' }).click();
  expect(await page.evaluate(() => window.__game!.analytics.consent)).toBe('denied');
});

test('bandeau jamais affiché en course', async ({ page }) => {
  await load(page, '/?ga=G-TEST000000');
  await expect(page.locator('#consent-banner')).toBeVisible();
  await page.evaluate(() => window.__game!.start());
  await page.waitForTimeout(600);
  await expect(page.locator('#consent-banner')).toBeHidden();
  await page.evaluate(() => window.__game!.game.toMenu());
  await expect(page.locator('#consent-banner')).toBeVisible();
});

test('GTM (?ga=GTM-TEST000) : gtm.js demandé seulement après Accepter', async ({ page }) => {
  const { gtm } = await load(page, '/?ga=GTM-TEST000');
  await expect(page.locator('#consent-banner')).toBeVisible();
  await page.waitForTimeout(500);
  expect(gtm).toHaveLength(0);
  expect(await page.evaluate(() => (window as unknown as { dataLayer?: unknown[] }).dataLayer)).toBeUndefined();
  await page.getByRole('button', { name: 'Accepter' }).click();
  await expect.poll(() => gtm.filter((u) => u.includes('/gtm.js?id=GTM-TEST000')).length).toBe(1);
  expect(gtm.some((u) => u.includes('gtag/js'))).toBe(false);
  // Les événements du jeu sont poussés en ek_* dans la couche de données.
  await page.evaluate(() => window.__game!.start());
  await expect
    .poll(() => page.evaluate(() => ((window as unknown as { dataLayer: { event?: string }[] }).dataLayer ?? []).some((e) => e.event === 'ek_race_start')))
    .toBe(true);
});

test('GTM : Refuser ⇒ aucune requête', async ({ page }) => {
  const { gtm } = await load(page, '/?ga=GTM-TEST000');
  await page.getByRole('button', { name: 'Refuser' }).click();
  await page.evaluate(() => window.__game!.start());
  await page.waitForTimeout(600);
  expect(gtm).toHaveLength(0);
});
