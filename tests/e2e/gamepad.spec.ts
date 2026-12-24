/**
 * Manettes simulées dans la page (`navigator.getGamepads` remplacé, moteur de vibration espion) : solo, deux joueurs,
 * téléphone 844×390. Libellés, vibrations au bon joueur, boutons tactiles masqués, pause au débranchement.
 */
import { test, expect, type Page } from '@playwright/test';

type Effect = { duration: number; strongMagnitude: number };
interface FakePad {
  id: string;
  buttons: { pressed: boolean; value: number; touched: boolean }[];
  axes: number[];
  effects: Effect[];
}
declare global {
  interface Window {
    __pads: (FakePad | null)[];
  }
}
const XBOX = 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)';
const DUALSENSE = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)';
const SWITCH = 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)';

async function load(page: Page, query: string, ids: string[]): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript((list) => {
    localStorage.setItem('elysee-kart.a2hs-dismissed', '1');
    localStorage.setItem('elysee-kart.silent-tip', '1');
    window.__pads = list.map((id, index) => {
      const effects: Effect[] = [];
      const pad = {
        id, index, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], effects,
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
        vibrationActuator: { playEffect: (_t: string, p: Effect) => (effects.push({ ...p }), Promise.resolve('complete')) },
      };
      return pad;
    });
    navigator.getGamepads = () => window.__pads as unknown as Gamepad[];
  }, ids);
  await page.goto('/' + query);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  return errors;
}
const hold = (page: Page, pad: number, i: number, v: boolean) =>
  page.evaluate(([p, b, on]) => Object.assign(window.__pads[p as number]!.buttons[b as number], { pressed: on, value: on ? 1 : 0 }), [pad, i, v] as const);
async function tap(page: Page, pad: number, i: number): Promise<void> {
  await hold(page, pad, i, true);
  await page.waitForTimeout(120);
  await hold(page, pad, i, false);
  await page.waitForTimeout(120);
}
const effects = (page: Page, pad: number) => page.evaluate((p) => window.__pads[p]!.effects.length, pad);
const start = (page: Page, o: Record<string, unknown> = {}) =>
  page.evaluate((x) => window.__game!.startRace({ characterId: 'macron', trackId: 'test', laps: 3, bots: 0, skipCountdown: true, ...x } as never), o);
const unplug = (page: Page, i: number) => page.evaluate((p) => { const w = window as unknown as { __kept: unknown[] }; (w.__kept ??= [])[p] = window.__pads[p]; window.__pads[p] = null; }, i);
const replug = (page: Page, i: number) => page.evaluate((p) => { window.__pads[p] = (window as unknown as { __kept: FakePad[] }).__kept[p]; }, i);
const paused = (page: Page) => page.evaluate(() => window.__game!.game.paused);

test('solo : libellés, vibrations, réglage, débranchement et retour', async ({ page }) => {
  const errors = await load(page, '?mobile=0&nosw=1', [DUALSENSE]);
  await start(page);
  const sig = page.locator('.hud-race[data-player="1"] .hud-sig-key');
  await expect(sig.locator('.kb-only')).toBeVisible(); // branchée, pas encore touchée : clavier
  await hold(page, 0, 7, true);
  await expect(sig.locator('.pad-only')).toBeVisible();
  await expect(sig.locator('.pad-only')).toHaveText('△');
  await expect(sig.locator('.kb-only')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__game!.kart.speedKmh)).toBeGreaterThan(20);

  const hit = () => page.evaluate(() => window.__game!.kart.applySpinout(0.6, 0.8));
  const before = await effects(page, 0);
  await hit();
  await expect.poll(() => effects(page, 0)).toBe(before + 1);

  // Réglage unique, mémorisé ; remis à « Oui », il se fait sentir.
  await page.evaluate(() => window.__game!.game.a11ySettings.toggle(true));
  const row = page.getByTestId('a11y-vibration');
  await expect(row).toContainText('Oui');
  await row.click();
  await expect(row).toContainText('Non');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('elysee-kart.a11y.v1')!).vibration)).toBe(false);
  const n = await effects(page, 0);
  await page.evaluate(() => { window.__game!.game.a11ySettings.toggle(false); window.__game!.game.setPaused(false); });
  await page.waitForTimeout(700);
  await hit();
  await page.waitForTimeout(200);
  expect(await effects(page, 0)).toBe(n);
  await page.evaluate(() => window.__game!.game.a11ySettings.toggle(true));
  await row.click();
  expect(await effects(page, 0)).toBe(n + 1);
  await page.evaluate(() => { window.__game!.game.a11ySettings.toggle(false); window.__game!.game.setPaused(false); });

  // En ligne : un message, jamais de pause (partie en ligne simulée le temps de l'appel).
  const net = await page.evaluate(() => {
    const g = window.__game!.game as unknown as { net: unknown; paused: boolean; padLost(p: number, inHand: boolean): void };
    g.net = {};
    g.padLost(0, true);
    g.net = null;
    return g.paused;
  });
  expect(net).toBe(false);
  await expect(page.locator('.hud-toast.show')).toHaveText('Manette débranchée');

  // Débranchée : pause et message ; l'appui qui la réveille ne relance pas la course.
  await unplug(page, 0);
  await expect.poll(() => paused(page)).toBe(true);
  await expect(page.getByTestId('pause-note')).toContainText('Manette débranchée');
  await page.evaluate(() => Object.assign((window as unknown as { __kept: FakePad[] }).__kept[0].buttons[0], { pressed: true, value: 1 }));
  await replug(page, 0);
  await expect(page.getByTestId('pause-note')).toContainText('✕ pour reprendre');
  await page.waitForTimeout(300);
  expect(await paused(page)).toBe(true);
  await hold(page, 0, 0, false);
  await page.waitForTimeout(120);
  await tap(page, 0, 0);
  expect(await paused(page)).toBe(false);
  expect(errors).toEqual([]);
});

test('à deux : chacun sa manette, ses libellés et ses vibrations ; débranchement attribué', async ({ page }) => {
  const errors = await load(page, '?mobile=0&nosw=1', [XBOX, SWITCH]);
  await start(page, { players: 2, characterId2: 'philippe' });
  await tap(page, 0, 7);
  await tap(page, 1, 7);
  await expect(page.locator('.hud-race[data-player="1"] .hud-sig-key .pad-only')).toHaveText('Y');
  await expect(page.locator('.hud-race[data-player="2"] .hud-sig-key .pad-only')).toHaveText('X'); // Nintendo : X est en haut
  await page.evaluate(() => window.__game!.race.karts[1].applySpinout(0.6, 0.8));
  await expect.poll(() => effects(page, 1)).toBe(1);
  expect(await effects(page, 0)).toBe(0);

  await unplug(page, 1);
  await expect.poll(() => paused(page)).toBe(true);
  await expect(page.getByTestId('pause-note')).toContainText('Manette de J2 débranchée');
  expect(await page.evaluate(() => [window.__game!.input.padOf(0), window.__game!.input.padOf(1)])).toEqual([0, null]);
  await replug(page, 1);
  await expect.poll(() => page.evaluate(() => window.__game!.input.padOf(1))).toBe(1);
  expect(errors).toEqual([]);
});

test.describe('téléphone', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('boutons tactiles masqués à la manette, de retour au toucher ; tutoriel et pause', async ({ page }) => {
    const errors = await load(page, '?mobile=1&nosw=1', [XBOX]);
    await page.evaluate(() => window.__game!.game.tutorial.start());
    const drift = page.locator('.mk-drift');
    const text = page.locator('.tuto-text');
    await expect(drift).toBeVisible();
    await expect(text).not.toContainText('RT');
    await hold(page, 0, 7, true);
    await expect(drift).toBeHidden();
    await expect(page.locator('.mk-pause')).toBeVisible();
    await expect(page.locator('.mk-reset')).toBeHidden();
    await expect(text).toContainText('RT');
    // Rien de neuf sur la route : la consigne reste au-dessus de la zone protégée.
    const b = (await page.locator('.tuto-banner').boundingBox())!;
    expect(b.y + b.height).toBeLessThan(390 * 0.3);

    await page.touchscreen.tap(420, 330); // gâchette toujours tenue
    await expect(drift).toBeVisible();
    await expect(text).not.toContainText('RT');
    await tap(page, 0, 5);
    await expect(drift).toBeHidden();
    await page.locator('.mk-pause').tap();
    await expect.poll(() => paused(page)).toBe(true);
    await page.evaluate(() => window.__game!.game.setPaused(false));
    await tap(page, 0, 5);
    await unplug(page, 0);
    await expect(page.getByTestId('pause-note')).toContainText('boutons à l’écran');
    await page.evaluate(() => window.__game!.game.setPaused(false));
    await expect(drift).toBeVisible();
    expect(errors).toEqual([]);
  });
});
