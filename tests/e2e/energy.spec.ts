/**
 * Énergie : la boucle ne calcule et ne dessine que ce qui sert (limite d'images, menus, pause, téléphone en portrait).
 * Les seuils portent sur des nombres d'images, pas sur des durées : ils ne dépendent pas de la charge de la machine.
 */
import { test, expect, devices, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

async function load(page: Page, query = '?nosw'): Promise<void> {
  await page.goto('/' + query);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
}
/** Images calculées et dessinées par seconde pendant `ms`. */
function rates(page: Page, ms = 2000): Promise<{ run: number; drawn: number }> {
  return page.evaluate(async (d) => {
    const c = window.__game!.game.frameCount;
    const a = { ...c };
    const t = performance.now();
    await new Promise((r) => setTimeout(r, d));
    const s = (performance.now() - t) / 1000;
    return { run: (c.run - a.run) / s, drawn: (c.drawn - a.drawn) / s };
  }, ms);
}

test('menus : 30 images par seconde ; panneau ouvert : démo figée ; course : plus de 30', async ({ page }) => {
  await load(page);
  await page.waitForTimeout(1200);
  const title = await rates(page);
  expect(title.drawn).toBeGreaterThan(5);
  expect(title.drawn).toBeLessThan(33);
  await page.keyboard.press('g');
  await expect(page.locator('.graphics-settings')).toBeVisible();
  await page.waitForTimeout(700);
  expect((await rates(page, 1000)).drawn).toBe(0);
  // réglage des images par seconde : 60 → 30 → sans limite → 60, mémorisé
  const row = page.locator('.gs-fps');
  await expect(row).toContainText('60');
  await row.click();
  await expect(row).toContainText('30');
  expect(await page.evaluate(() => localStorage.getItem('elysee-kart.fpsCap'))).toBe('30');
  await row.click();
  await expect(row).toContainText('Sans limite');
  await row.click();
  await expect(row).toContainText('60');
  await page.keyboard.press('g');
  await page.evaluate(() => window.__game!.start());
  await page.waitForTimeout(1500);
  const race = await rates(page);
  expect(race.drawn).toBeLessThan(66);
  expect(race.drawn).toBeCloseTo(race.run, 0);
});

test('pause : plus de dessin en continu, réveil à la moindre action, reprise normale', async ({ page }) => {
  await load(page);
  await page.evaluate(() => window.__game!.start());
  await page.waitForTimeout(1000);
  await page.keyboard.press('Escape');
  await expect(page.locator('.overlay.pause')).toBeVisible();
  await page.waitForTimeout(1500);
  const t0 = await page.evaluate(() => window.__game!.race.raceTime);
  expect((await rates(page, 1000)).drawn).toBe(0);
  const before = await page.evaluate(() => window.__game!.game.frameCount.drawn);
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => page.evaluate(() => window.__game!.game.frameCount.drawn)).toBeGreaterThan(before);
  expect(await page.evaluate(() => window.__game!.race.raceTime)).toBe(t0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.overlay.pause')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__game!.race.raceTime)).toBeGreaterThan(t0 + 0.2);
});

test('menus laissés sans action : figés, puis repris au premier geste', async ({ page }) => {
  await load(page);
  await page.waitForTimeout(1200);
  // une minute s'est écoulée depuis la dernière action
  await page.evaluate(() => ((window.__game!.game.activity as unknown as { lastInput: number }).lastInput = performance.now() - 61_000));
  await page.waitForTimeout(400);
  expect((await rates(page, 1000)).drawn).toBe(0);
  await page.mouse.move(200, 200);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(500);
  expect((await rates(page, 1000)).drawn).toBeGreaterThan(5);
});

test.describe('téléphone', () => {
  const { defaultBrowserType: _d, ...iphone } = devices['iPhone 13 landscape'];
  test.use({ ...iphone });
  test('en portrait, la course n’est plus dessinée ; elle l’est au retour en paysage', async ({ page }) => {
    await load(page, '?mobile=1&nosw=1');
    await page.evaluate(() => window.__game!.start());
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: size.height, height: size.width });
    await page.waitForTimeout(800);
    expect((await rates(page, 1000)).drawn).toBe(0);
    await page.setViewportSize(size);
    await page.waitForTimeout(500);
    expect((await rates(page, 1000)).drawn).toBeGreaterThan(5);
  });
});

test('onglet masqué : son suspendu, repris au retour ; la pause du jeu reste muette', async ({ page }) => {
  await load(page);
  await page.keyboard.press('ArrowDown'); // débloque l'audio
  const audio = (): Promise<string | undefined> => page.evaluate(() => window.__game!.audio.context?.state);
  await expect.poll(audio).toBe('running');
  const hide = (v: boolean): Promise<void> =>
    page.evaluate((h) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
      document.dispatchEvent(new Event('visibilitychange'));
    }, v);
  await hide(true);
  await expect.poll(audio).toBe('suspended');
  await hide(false);
  await expect.poll(audio).toBe('running');
  await page.evaluate(() => window.__game!.start());
  await page.keyboard.press('Escape');
  await expect.poll(audio).toBe('suspended');
  await hide(true);
  await hide(false);
  await page.waitForTimeout(300);
  expect(await audio()).toBe('suspended');
});

test('économie de batterie : proposée à batterie basse, jamais imposée, mémorisée, réversible', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'getBattery', { value: () => Promise.resolve({ charging: false, level: 0.28, addEventListener: () => undefined }) });
  });
  await load(page);
  const eco = (): Promise<boolean> => page.evaluate(() => window.__game!.game.graphics.eco);
  await expect(page.locator('.eco-prompt')).toBeVisible();
  expect(await eco()).toBe(false);
  await openFeature(page, 'workshop');
  await expect(page.getByTestId('ws-save')).toBeVisible();
  await expect(page.locator('.eco-prompt')).toBeHidden(); // ne recouvre pas « Enregistrer »
  await page.getByTestId('ws-done').or(page.locator('.overlay.workshop').getByRole('button', { name: '← Retour' })).first().click();
  await expect(page.locator('.eco-prompt')).toBeVisible();
  await openFeature(page, 'race');
  await expect(page.locator('.char-card').first()).toBeVisible();
  await expect(page.locator('.eco-prompt')).toBeHidden(); // ne recouvre pas les cartes à choisir
  await page.evaluate(() => window.__game!.start());
  await expect(page.locator('.eco-prompt')).toBeHidden(); // rien pendant la course
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  await page.locator('.eco-prompt .eco-yes').click();
  expect(await eco()).toBe(true);
  await expect(page.locator('.eco-prompt')).toBeHidden();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  expect((await rates(page, 2000)).drawn).toBeLessThan(33);
  expect(await page.evaluate(() => window.__game!.game.renderer.shadowMap.enabled)).toBe(false);
  await load(page);
  expect(await eco()).toBe(true);
  await page.evaluate(() => window.__game!.game.setEco(false));
  expect(await page.evaluate(() => window.__game!.game.renderer.shadowMap.enabled)).toBe(true);
});

test('batterie à 18 % : économie d’elle-même au départ, dite pendant les feux, retirée d’un bouton, plus jamais remise', async ({ page }) => {
  await page.addInitScript(() => {
    const b = { charging: false, level: 0.18, addEventListener: () => undefined };
    (window as unknown as { __battery: typeof b }).__battery = b;
    Object.defineProperty(navigator, 'getBattery', { value: () => Promise.resolve(b) });
  });
  await load(page);
  const eco = (): Promise<boolean> => page.evaluate(() => window.__game!.game.graphics.eco);
  const race = (skipCountdown: boolean): Promise<void> => page.evaluate((s) => window.__game!.game.startRace({ characterId: 'philippe', trackId: 'test', skipCountdown: s }), skipCountdown);
  const prompt = page.locator('.eco-prompt');
  expect(await eco()).toBe(false); // rien avant un départ
  await race(false);
  expect(await eco()).toBe(true);
  await expect(prompt).toContainText('18 % : économie activée. Pour l’enlever');
  await expect(prompt.locator('button').first()).toBeHidden();
  await page.waitForFunction(() => window.__game!.race.phase === 'racing');
  await expect(prompt).toBeHidden(); // rien pendant la conduite
  expect((await rates(page)).drawn).toBeLessThan(33);
  // rebranché : réglage d'avant au départ suivant
  await page.evaluate(() => ((window as unknown as { __battery: { charging: boolean } }).__battery.charging = true));
  expect(await eco()).toBe(true);
  await race(true);
  expect(await eco()).toBe(false);
  await page.evaluate(() => ((window as unknown as { __battery: { charging: boolean } }).__battery.charging = false));
  await race(true);
  expect(await eco()).toBe(true);
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  await prompt.locator('.eco-no').click();
  expect(await eco()).toBe(false);
  await expect(prompt).toBeHidden();
  await race(true);
  expect(await eco()).toBe(false);
  await load(page);
  await race(true);
  expect(await eco()).toBe(false); // choix mémorisé
});

test('salon en ligne sans action : écran assombri, rallumé par un geste ou une arrivée', async ({ context }) => {
  const open = async (q: string): Promise<Page> => {
    const p = await context.newPage();
    await load(p, q);
    return p;
  };
  const host = await open('?nosw&net=loopback');
  await openFeature(host, 'online');
  await host.locator('[data-testid=net-public]').uncheck();
  await host.locator('[data-testid=net-create]').click();
  await expect(host.locator('[data-testid=net-room-code]')).toHaveText(/^[A-Z]{5}$/);
  const code = await host.locator('[data-testid=net-room-code]').textContent();
  const resting = (): Promise<boolean> => host.evaluate(() => document.documentElement.classList.contains('resting'));
  const wait = (): Promise<void> => host.evaluate(() => void ((window.__game!.game.activity as unknown as { lastInput: number }).lastInput = performance.now() - 21_000));
  expect(await resting()).toBe(false);
  await wait();
  await expect.poll(resting).toBe(true);
  await host.waitForTimeout(500); // fin du réveil dû au dernier clic
  expect((await rates(host, 1000)).drawn).toBe(0);
  await host.mouse.move(300, 300);
  await expect.poll(resting).toBe(false);
  await wait();
  await expect.poll(resting).toBe(true);
  const guest = await open(`?nosw&net=loopback&room=${code}`);
  await expect.poll(() => host.evaluate(() => (window.__game!.net as { seats: number }).seats)).toBe(2);
  await expect.poll(resting).toBe(false);
  await host.waitForTimeout(3000); // les pings ne comptent pas comme une activité
  await wait();
  await expect.poll(resting).toBe(true);
  await host.waitForTimeout(3000);
  expect(await resting()).toBe(true);
  await guest.locator('[data-testid=net-emotes] button').first().click();
  await expect.poll(resting).toBe(false);
  // Économie chez l'hôte : il calcule toujours à 60 images par seconde pour les autres, et n'en dessine qu'une sur deux.
  await host.locator('[data-testid=net-track]').selectOption('test');
  await host.locator('[data-testid=net-launch]').click();
  await host.waitForFunction(() => window.__game!.race.phase === 'racing' && window.__game!.race.raceTime > 0.5, null, { timeout: 40_000 });
  await host.evaluate(() => window.__game!.game.setEco(true));
  await host.waitForTimeout(1500);
  const r = await rates(host);
  expect(r.drawn / r.run).toBeGreaterThan(0.4);
  expect(r.drawn / r.run).toBeLessThan(0.6);
});
