/** Options → Sauvegarde : export dans un navigateur, import dans un autre (ordinateur et téléphone), au clavier aussi. */
import { readFileSync } from 'node:fs';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { openFeature, openFeatureByKeys } from './helpers/menu';

const DAY = Date.UTC(2026, 11, 20);
const RECORDS = 'elysee-kart.records.v1';
const lap = (time: number, characterId: string, assisted?: true) => ({ time, characterId, date: DAY, ...(assisted ? { assisted } : {}) });
const records = (entries: object): string => JSON.stringify({ version: 1, entries });

async function open(browser: Browser, w: number, h: number, stored: Record<string, string>, locale = 'fr-FR'): Promise<{ page: Page; errors: string[] }> {
  const touch = h < 500;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, locale, acceptDownloads: true });
  await ctx.addInitScript((s) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
  }, { 'elysee-kart.a2hs-dismissed': '1', 'elysee-kart.silent-tip': '1', ...stored });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/?mobile=${touch ? 1 : 0}&nosw=1&net=loopback`);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  return { page, errors };
}

/** Rien ne dépasse de l'écran ni n'est coupé ; boutons d'au moins 40 px. */
async function fits(page: Page, what: string): Promise<void> {
  const r = await page.locator('.backup-panel').evaluate((root) => {
    const box = root.querySelector('.bk-box') as HTMLElement;
    const b = [...root.querySelectorAll<HTMLElement>('button')].filter((e) => e.getClientRects().length > 0);
    return {
      code: [...root.querySelectorAll('textarea')].filter((e) => e.getClientRects().length > 0 && e.clientHeight < 70).length,
      scroll: box.scrollHeight - box.clientHeight,
      bad: b.filter((e) => { const q = e.getBoundingClientRect(); return q.height < 40 || q.bottom > innerHeight || q.right > innerWidth || e.scrollWidth > e.clientWidth + 1; }).map((e) => e.textContent),
    };
  });
  expect(r.bad, what).toEqual([]);
  expect(r.code, `${what} : champ écrasé`).toBe(0);
  expect(r.scroll, `${what} : défilement`).toBeLessThanOrEqual(1);
}

const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);
const preview = (page: Page) => page.getByTestId('backup-preview');

test('fichier de l’ordinateur vers le téléphone : aperçu, fusion, annulation, réglages au choix', async ({ browser }) => {
  test.setTimeout(120_000);
  const a = await open(browser, 1280, 720, {
    [RECORDS]: records({ 'lyon|150cc|lap': [lap(41, 'macron')], 'rome|150cc|lap': [lap(50, 'attal', true)] }),
    'elysee-kart.laps': '5',
    'elysee-kart.admin.v1': JSON.stringify({ v: 1, sk: 'a'.repeat(64) }),
  });
  const sent: string[] = [];
  a.page.on('request', (r) => sent.push(`${r.method()} ${r.url()}`));
  await openFeature(a.page, 'backup');
  await expect(a.page.getByTestId('backup-download')).toBeVisible();
  await fits(a.page, 'accueil, ordinateur');
  sent.length = 0;
  const [dl] = await Promise.all([a.page.waitForEvent('download'), a.page.getByTestId('backup-download').click()]);
  expect(dl.suggestedFilename()).toMatch(/^elysee-kart-\d{4}-\d\d-\d\d\.json$/);
  const buffer = readFileSync((await dl.path())!);
  expect(buffer.toString()).not.toContain('a'.repeat(64));
  await expect(a.page.getByTestId('backup-status')).toContainText('Fichier créé');
  await expect(a.page.getByTestId('backup-persist')).toContainText('conserver');
  expect(sent.filter((u) => !/^GET (blob:|http:\/\/127\.0\.0\.1:\d+\/[^?]*$)/.test(u))).toEqual([]);

  const mine = records({ 'lyon|150cc|lap': [lap(40, 'riner')] });
  const b = await open(browser, 667, 375, { [RECORDS]: mine });
  await openFeature(b.page, 'backup', 'tap');
  await fits(b.page, 'accueil, téléphone');
  const file = b.page.getByTestId('backup-file');
  await file.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: buffer.subarray(0, buffer.length - 30) });
  await expect(b.page.getByTestId('backup-status')).toContainText('Rien n’a changé');
  expect(await stored(b.page, RECORDS)).toBe(mine);
  await file.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer });
  await expect(preview(b.page)).toContainText('2 records · 1 nouveau ou meilleur');
  await fits(b.page, 'aperçu, téléphone');
  await b.page.getByTestId('backup-confirm').tap();
  await expect(b.page.getByTestId('backup-status')).toContainText('Import terminé');
  await fits(b.page, 'fin, téléphone');
  const best = () => b.page.evaluate(() => [window.__game!.game.records.bestLap('lyon', '150cc')?.time, window.__game!.game.records.bestLap('rome', '150cc')?.assisted]);
  expect(await best()).toEqual([40, true]); // sans rechargement
  expect(await stored(b.page, 'elysee-kart.laps')).not.toBe('5');
  await b.page.getByTestId('backup-undo').tap();
  await expect(b.page.getByTestId('backup-status')).toContainText('Import annulé');
  expect(await best()).toEqual([40, undefined]);
  expect(await stored(b.page, RECORDS)).toBe(mine);

  await file.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer });
  await b.page.getByTestId('backup-settings').tap();
  await expect(b.page.getByTestId('backup-settings')).toHaveAttribute('aria-checked', 'true');
  await b.page.getByTestId('backup-confirm').tap();
  await fits(b.page, 'fin avec réglages, téléphone');
  await Promise.all([b.page.waitForEvent('load'), b.page.getByTestId('backup-reload').tap()]);
  await b.page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0);
  expect(await b.page.evaluate(() => window.__game!.game.menus.selection.laps)).toBe(5);
  expect(await best()).toEqual([40, true]);
  expect(await stored(b.page, 'elysee-kart.admin.v1')).toBeNull();
  expect([...a.errors, ...b.errors]).toEqual([]);
  await a.page.context().close();
  await b.page.context().close();
});

test('code du téléphone (allemand) vers l’ordinateur (anglais), au clavier', async ({ browser }) => {
  test.setTimeout(120_000);
  const a = await open(browser, 667, 375, { [RECORDS]: records({ 'lyon|150cc|lap': [lap(41, 'macron')] }) }, 'de-DE');
  await openFeature(a.page, 'backup', 'tap');
  await fits(a.page, 'accueil en allemand, téléphone');
  await a.page.getByTestId('backup-code').tap();
  await expect(a.page.getByTestId('backup-code-out')).toBeVisible();
  const code = await a.page.getByTestId('backup-code-out').inputValue();
  expect(code).toMatch(/^EKS1\.z/);
  await fits(a.page, 'code, téléphone');
  await a.page.locator('.backup-panel .ek-back').tap();
  await a.page.evaluate(() => localStorage.removeItem('elysee-kart.records.v1'));
  await a.page.getByTestId('backup-paste').tap();
  await a.page.getByTestId('backup-code-in').fill(code);
  await fits(a.page, 'collage, téléphone');
  await a.page.getByTestId('backup-check').tap();
  await a.page.getByTestId('backup-confirm').tap();
  await a.page.locator('.backup-panel .ek-back').tap();
  await expect(a.page.getByTestId('backup-undo-home')).toBeVisible();
  await fits(a.page, 'accueil après import, téléphone');
  await a.page.getByTestId('backup-download').tap();
  await expect(a.page.getByTestId('backup-persist')).not.toBeEmpty();
  await fits(a.page, 'accueil après export, téléphone');

  const b = await open(browser, 1280, 720, {}, 'en-GB');
  const { page } = b;
  await openFeatureByKeys(page, 'backup');
  await expect(page.locator('.backup-panel')).toBeVisible();
  const reach = async (id: string): Promise<void> => {
    for (let i = 0; i < 8 && !(await page.getByTestId(id).evaluate((e) => e.classList.contains('selected'))); i++) {
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(120);
    }
    await expect(page.getByTestId(id)).toBeFocused();
    await page.keyboard.press('Enter');
  };
  await reach('backup-paste');
  const field = page.getByTestId('backup-code-in');
  await expect(field).toBeFocused();
  await field.fill('<img src=x onerror=alert(1)>');
  await page.keyboard.press('Escape');
  await reach('backup-check');
  await expect(page.getByTestId('backup-status')).toContainText('not an Élysée Kart backup');
  await field.fill(code);
  await page.keyboard.press('Escape');
  await reach('backup-check');
  await expect(preview(page)).toContainText('1 record · 1 new or better');
  await expect(page.getByTestId('backup-confirm')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('backup-status')).toContainText('Import finished');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('backup-undo-home')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.hub-options')).toBeVisible();
  await expect(page.locator('.backup-btn')).toBeFocused();
  expect([...a.errors, ...b.errors]).toEqual([]);
  await a.page.context().close();
  await page.context().close();
});
