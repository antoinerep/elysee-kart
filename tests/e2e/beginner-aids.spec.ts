/** « Aides débutant » sur l'écran du pilote : clavier, manette et doigt, J1 et J2 séparés, accord avec « Accessibilité ». */
import { test, expect, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

const aids = (page: Page) => page.getByTestId('beginner-aids');
const under = (page: Page) => expect(aids(page)).toHaveClass(/(^| )cursor( |$)/);
const prefs = (page: Page) =>
  page.evaluate(() => {
    const a = JSON.parse(localStorage.getItem('elysee-kart.a11y.v1') ?? '{}').players ?? [];
    const g = JSON.parse(localStorage.getItem('elysee-kart.keys.v1') ?? '{}').autoGas ?? [];
    return [0, 1].map((i) => [a[i]?.steer ?? 'off', a[i]?.autoDrift ?? false, g[i] ?? false].join());
  });
const ON = 'strong,true,true';
const OFF = 'off,false,false';

async function load(page: Page, query = ''): Promise<void> {
  await page.addInitScript(() => Object.defineProperty(navigator, 'getBattery', { value: undefined }));
  await page.goto(`/?nosw=1${query}`);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
}
const key = async (page: Page, ...keys: string[]): Promise<void> => {
  for (const k of keys) {
    await page.keyboard.press(k);
    await page.waitForTimeout(80); // file de menu : traitée à l'image suivante
  }
};

test('clavier, à deux : chacun le sien, puis la course', async ({ page }) => {
  await load(page, '&mobile=0');
  await openFeature(page, 'duo');
  await page.mouse.move(2, 400);
  const one = page.getByTestId('duo-sheet-1').locator('.duo-aids');
  const two = page.getByTestId('duo-sheet-2').locator('.duo-aids');
  await key(page, 'KeyW', 'KeyW', 'KeyW'); // J1 (Philippe, 2e rangée) : première rangée → onglets → interrupteur
  await expect(one).toHaveClass(/cursor/);
  await key(page, 'Space');
  await expect(one).toHaveAttribute('aria-checked', 'true');
  await expect(two).toHaveAttribute('aria-checked', 'false');
  expect(await prefs(page)).toEqual([ON, OFF]);
  await key(page, 'KeyS', 'KeyS', 'Space'); // onglets, retour à la grille, pilote validé
  await two.click();
  expect(await prefs(page)).toEqual([ON, ON]);
  await two.click();
  expect(await prefs(page)).toEqual([ON, OFF]);
  await key(page, 'Semicolon'); // le clic n'a pas gardé le focus
  await expect.poll(() => page.evaluate(() => window.__game!.game.menus.screen)).toBe('track');
  // Course sans toucher à rien : le kart du J1 avance, celui du J2 reste sur place.
  await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', characterId2: 'attal', players: 2, trackId: 'test', laps: 3, bots: 0, skipCountdown: true } as never));
  await expect.poll(() => page.evaluate(() => window.__game!.game.race!.karts[0].speed)).toBeGreaterThan(8);
  expect(await page.evaluate(() => Math.abs(window.__game!.game.race!.karts[1].speed))).toBeLessThan(1);
  expect(await page.evaluate(() => window.__game!.a11y.assisted.slice(0, 2))).toEqual([true, false]);
});

test('manette ; le panneau « Accessibilité » reste d’accord', async ({ page }) => {
  await page.addInitScript(() => {
    const pad = { id: 'Pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    (window as unknown as { __pad: typeof pad }).__pad = pad;
    navigator.getGamepads = () => [pad] as unknown as Gamepad[];
  });
  const tap = async (i: number): Promise<void> => {
    for (const on of [true, false]) {
      await page.evaluate(([b, v]) => Object.assign((window as unknown as { __pad: { buttons: object[] } }).__pad.buttons[b as number], { pressed: v, value: v ? 1 : 0 }), [i, on] as const);
      await page.waitForTimeout(120);
    }
  };
  await load(page, '&mobile=0');
  await openFeature(page, 'race');
  await page.mouse.move(2, 400);
  await tap(12);
  await tap(12);
  await under(page);
  await tap(0);
  await expect(aids(page)).toHaveAttribute('aria-checked', 'true');
  await tap(1); // retour
  await key(page, 'Escape');
  await openFeature(page, 'a11y');
  await expect(page.getByTestId('a11y-steer-p1')).toContainText('Forte');
  await page.getByTestId('a11y-drift-p1').click(); // coupé à la main
  await key(page, 'Escape', 'Escape');
  await openFeature(page, 'race');
  await expect(aids(page)).toHaveAttribute('aria-checked', 'false');
});

test('téléphone : au doigt, nouveau joueur mis en avant sans rien activer', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await load(page, '&mobile=1&firstrun=1');
  await openFeature(page, 'race', 'tap');
  await expect(aids(page)).toHaveClass(/(^| )new( |$)/);
  await expect(aids(page)).toHaveAttribute('aria-checked', 'false');
  expect((await aids(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await aids(page).tap();
  await expect(aids(page)).toHaveAttribute('aria-checked', 'true');
  expect(await prefs(page)).toEqual([ON, OFF]);
  await ctx.close();
});
