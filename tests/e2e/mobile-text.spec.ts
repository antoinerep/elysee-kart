/**
 * Saisie de texte en mobile (retour joueur « on ne voit pas ce qu'on tape ») : pavé du code de salon sans clavier
 * système, bande de rappel pour les autres champs. Réseau : `?net=loopback` (BroadcastChannel, sans Internet).
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const { defaultBrowserType: _ignored, ...iphone } = devices['iPhone 13 landscape'];
test.use({ ...iphone });

async function load(page: Page, query = '?mobile=1&nosw=1&net=loopback'): Promise<void> {
  await page.goto('/' + query);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
}

/** Le clavier du téléphone n'existe pas en émulation : on réduit la zone visible comme il le ferait. */
async function keyboard(page: Page, height: number): Promise<void> {
  await page.evaluate((h) => {
    const vv = window.visualViewport!;
    Object.defineProperty(vv, 'height', { get: () => window.innerHeight - h, configurable: true });
    vv.dispatchEvent(new Event('resize'));
  }, height);
}

for (const vp of [
  { width: 844, height: 390 },
  { width: 667, height: 375 },
  { width: 568, height: 320 },
]) {
  test(`pavé de code : tout visible, cibles ≥ 40 px (${vp.width}×${vp.height})`, async ({ page }) => {
    await page.setViewportSize(vp);
    await load(page);
    await openFeature(page, 'online', 'tap');
    const input = page.getByTestId('net-code-input');
    await expect(input).toHaveAttribute('readonly', '');
    await expect(input).toHaveAttribute('inputmode', 'none');
    await input.tap();
    await expect(page.getByTestId('code-pad')).toBeVisible();
    await expect(page.locator('.code-pad-key')).toHaveCount(26);
    await expect(page.locator('.code-pad-key:enabled')).toHaveCount(24); // I et O grisés
    const boxes = await page.locator('.code-pad button, .code-pad-cell').evaluateAll((l) =>
      l.map((e) => {
        const r = e.getBoundingClientRect();
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return { t: e.textContent, x: r.x, y: r.y, r: r.right, b: r.bottom, w: r.width, h: r.height, free: top === e };
      }),
    );
    for (const b of boxes) {
      expect(b.w, `${b.t} largeur`).toBeGreaterThanOrEqual(40);
      expect(b.h, `${b.t} hauteur`).toBeGreaterThanOrEqual(40);
      expect(b.x >= 0 && b.y >= 0 && b.r <= vp.width && b.b <= vp.height, `${b.t} hors écran`).toBe(true);
      expect(b.free, `${b.t} recouvert`).toBe(true);
    }
    for (const c of 'KLM') await page.locator('.code-pad-key', { hasText: c }).tap();
    await expect(page.locator('.code-pad-cells')).toHaveText('KLM');
    await page.screenshot({ path: `test-results/code-pad-${vp.width}.png` });
    await page.getByTestId('code-pad-close').tap();
    await expect(page.getByTestId('code-pad')).toBeHidden();
    await expect(input).toHaveValue('KLM');
  });
}

test('pavé de code : effacer, coller un lien, rejoindre un vrai salon', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const host = await context.newPage();
  await load(host);
  await openFeature(host, 'online', 'tap');
  await host.getByTestId('net-create').tap();
  await expect(host.getByTestId('net-room-code')).toHaveText(/^[A-HJ-NP-Z]{5}$/);
  const code = (await host.getByTestId('net-room-code').textContent())!;

  await page.bringToFront();
  await load(page);
  await openFeature(page, 'online', 'tap');
  await page.getByTestId('net-code-input').tap();
  const cells = page.locator('.code-pad-cells');
  const join = page.getByTestId('code-pad-join');
  await expect(join).toBeDisabled();
  for (const c of 'ABC') await page.locator('.code-pad-key', { hasText: c }).tap();
  await page.getByTestId('code-pad-erase').tap();
  await expect(cells).toHaveText('AB');
  await page.getByTestId('code-pad-clear').tap();
  await expect(cells).toHaveText('');
  await page.evaluate((c) => navigator.clipboard.writeText(`Viens : https://exemple.fr/?room=${c}`), code);
  await page.getByTestId('code-pad-paste').tap();
  await expect(cells).toHaveText(code);
  await page.getByTestId('code-pad-clear').tap();
  for (const c of code) await page.locator('.code-pad-key', { hasText: c }).tap();
  await join.tap();
  await expect(page.getByTestId('code-pad')).toBeHidden();
  await expect(page.getByTestId('net-room-code')).toHaveText(code, { timeout: 30_000 });
  await expect(page.getByTestId('net-players').locator('.net-player:not(.net-bots)')).toHaveCount(2, { timeout: 30_000 });
});

test('lien d’invitation : le code est repris sans passer par le pavé', async ({ page }) => {
  await load(page, '?mobile=1&nosw=1&net=loopback&room=KLMNP');
  await expect(page.getByTestId('net-code-input')).toHaveValue('KLMNP');
  await expect(page.getByTestId('net-room-code')).toHaveText('KLMNP', { timeout: 30_000 });
  await expect(page.getByTestId('code-pad')).toBeHidden();
});

test('autres champs : le texte tapé reste visible au-dessus du clavier', async ({ page }) => {
  await load(page);
  const echo = page.locator('.mk-echo');
  await openFeature(page, 'online', 'tap');
  await page.getByTestId('net-name').tap();
  await keyboard(page, 230);
  await page.keyboard.type('Marianne');
  await expect(echo).toBeVisible();
  await expect(echo.locator('.mk-echo-label')).toHaveText('Pseudo');
  await expect(echo.locator('.mk-echo-text')).toHaveText('Marianne');
  const b = (await echo.boundingBox())!;
  expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.y + b.height).toBeLessThan(160);
  await page.screenshot({ path: 'test-results/echo-pseudo.png' });
  // « Retour » d'Android : clavier fermé, champ toujours actif → la bande s'efface.
  await keyboard(page, 0);
  await expect(echo).toBeHidden();
  await keyboard(page, 230);
  await expect(echo).toBeVisible();
  await echo.locator('.mk-echo-done').tap();
  await expect(echo).toBeHidden();
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);

  // Atelier (nom du pilote) et retours des joueurs (texte long)
  await page.evaluate(() => {
    window.__game!.lobby.close();
    window.__game!.feedbackUi.show();
  });
  await page.getByTestId('fb-text').tap();
  await page.keyboard.type('Une idée de circuit. '.repeat(20) + 'FIN');
  await expect(echo).toBeVisible();
  // La fin du texte (là où l'on tape) est dans la partie visible de la bande.
  await expect
    .poll(() => page.evaluate(() => {
      const box = document.querySelector('.mk-echo-text')!.getBoundingClientRect();
      const caret = document.querySelector('.mk-echo-text i')!.getBoundingClientRect();
      return caret.top >= box.top - 1 && caret.bottom <= box.bottom + 6;
    }))
    .toBe(true);
  await page.screenshot({ path: 'test-results/echo-retour.png' });
  await page.getByTestId('fb-close').dispatchEvent('click');
  await expect(echo).toBeHidden();
  await page.evaluate(() => window.__game!.workshop.show());
  await page.getByTestId('ws-name').tap();
  await expect(echo).toBeVisible();
  await expect(echo.locator('.mk-echo-label')).toHaveText('Nom du pilote');
  for (const sel of ['input[type=text]', 'input:not([type])', 'textarea'])
    for (const s of await page.locator(sel).evaluateAll((l) => l.map((e) => parseFloat(getComputedStyle(e).fontSize)))) expect(s).toBeGreaterThanOrEqual(16);
});

test('ordinateur : champ du code normal, ni pavé ni bande', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false });
  const page = await ctx.newPage();
  await load(page, '?mobile=0&nosw=1&net=loopback');
  await openFeature(page, 'online');
  await page.getByTestId('net-code-input').fill('abcde');
  await expect(page.getByTestId('net-code-input')).toHaveValue('abcde');
  await expect(page.locator('.code-pad, .mk-echo')).toHaveCount(0);
  await ctx.close();
});
