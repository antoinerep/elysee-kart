/**
 * Fin de course en ligne : l'hôte arrive le premier, les derniers finissent leur course (docs/ONLINE.md § Fin de course).
 * En direct (loopback) et par relais (broker MQTT local, contextes séparés).
 */
import { pick } from './helpers/choice';
import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { startMiniBroker } from './helpers/miniBroker';
import { openFeature } from './helpers/menu';

test.use({ launchOptions: { args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] } });

type Net = Record<string, unknown> & { seats?: number; inRace?: boolean; lobbyInRace?: boolean; race?: { started: boolean } | null };

let pages = 0;
async function open(browser: Browser, q: string, ctx?: BrowserContext): Promise<Page> {
  const c = ctx ?? (await browser.newContext({ viewport: { width: 1000, height: 640 } }));
  const p = await c.newPage();
  // Pseudos distincts (le pseudo par défaut est tiré au hasard, deux invités peuvent avoir le même).
  await p.addInitScript((n) => localStorage.setItem('elysee-kart.net.name', n), `P${++pages}`);
  await p.goto(`/${q}`);
  await p.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60000, polling: 250 });
  return p;
}
async function createRoom(p: Page, duo = false): Promise<string> {
  await openFeature(p, 'online');
  await p.locator('[data-testid=net-public]').uncheck();
  if (duo) await p.locator('[data-testid=net-duo]').click();
  await p.locator('[data-testid=net-create]').click();
  await expect(p.locator('[data-testid=net-room-code]')).toHaveText(/^[A-HJ-NP-Z]{5}$/);
  return (await p.locator('[data-testid=net-room-code]').textContent())!.trim();
}
/** Pilote le kart ; `throttle` < 1 : joueur lent. */
async function drive(p: Page, player = 0, throttle = 1): Promise<void> {
  await p.evaluate(
    ([pl, th]) => {
      const g = window.__game!;
      const w = window as unknown as { __drive?: Record<number, number> };
      window.clearInterval((w.__drive ??= {})[pl]);
      w.__drive[pl] = window.setInterval(() => {
        const k = g.race.karts[pl];
        const tr = g.track;
        if (!k || !tr) return;
        const t = tr.centerline.getPointAt((tr.project(k.position).t + 12 / tr.length) % 1);
        let d = Math.atan2(t.x - k.position.x, t.z - k.position.z) - k.yaw;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        g.setVirtualInput({ throttle: k.speed > 34 * th ? 0 : 1, steer: Math.max(-1, Math.min(1, -d * 2.5)) }, pl);
      }, 16);
    },
    [player, throttle] as const,
  );
}
const seats = (p: Page, n: number): Promise<unknown> => p.waitForFunction((k) => ((window.__game!.net as Net).seats ?? 0) === k, n, { timeout: 60000, polling: 250 });
const arrived = (p: Page, id = 0): Promise<unknown> => p.waitForFunction((k) => window.__game!.race.racers[k].finished, id, { timeout: 180000, polling: 250 });
const arrivedTimes = (p: Page): Promise<{ c: string; t: number; est: boolean }[]> =>
  p.evaluate(() => window.__game!.race.humanIds.map((h) => ({ c: window.__game!.race.racers[h].character.id, t: window.__game!.race.racers[h].finishTime, est: window.__game!.race.isEstimated(h) })).sort((a, b) => a.c.localeCompare(b.c)));

async function launch(host: Page, all: Page[]): Promise<void> {
  await host.locator('[data-testid=net-track]').selectOption('test');
  await pick(host, 'net-laps', '1');
  await host.locator('[data-testid=net-launch]').click();
  for (const p of all) await p.waitForFunction(() => ((window.__game!.net as Net).race?.started ?? false) === true, null, { timeout: 60000, polling: 250 });
}

test.describe('En ligne — tout le monde finit sa course', () => {
  test.setTimeout(420_000);
  test.use({ actionTimeout: 20_000 });

  for (const mode of ['direct', 'relais'] as const)
    test(`3 postes (${mode}) : hôte premier, un invité plus de 30 s après`, async ({ browser }) => {
      const broker = mode === 'relais' ? await startMiniBroker(40, 50) : null;
      const q = broker ? `?net=relay-local&relay=${broker.url}` : '?net=loopback';
      const shared = broker ? undefined : await browser.newContext({ viewport: { width: 1000, height: 640 } });
      const host = await open(browser, q, shared);
      const code = await createRoom(host);
      const quick = await open(browser, `${q}&room=${code}`, shared);
      const slow = await open(browser, `${q}&room=${code}`, shared);
      for (const p of [host, quick, slow]) await seats(p, 3);
      await launch(host, [host, quick, slow]);
      await drive(host);
      await quick.waitForTimeout(12_000);
      await drive(quick, 0);
      await arrived(host);
      for (const p of [host, quick, slow]) {
        const s = await p.evaluate(() => ({ inRace: (window.__game!.net as Net).inRace, log: (window.__game!.net as { log: string[] }).log.join('\n') }));
        expect(s.inRace, `toujours en course\n${s.log}`).toBe(true);
      }
      const t0 = await host.evaluate(() => window.__game!.race.racers[0].finishTime);
      for (const p of [quick, slow]) expect(await p.evaluate(() => window.__game!.race.racers[0].finished), 'hôte premier').toBe(false);
      // Le dernier ne part que maintenant : plus de 30 s de retard, sans dépendre des chocs de course.
      await drive(slow, 0);
      // Classement provisoire immédiat, sans bouton qui couperait la course.
      const note = host.locator('.results-note');
      await expect(note).toContainText('en attente de', { timeout: 5000 });
      await expect(host.locator('[data-testid=results-relaunch]')).toHaveCount(0);
      await expect(host.locator('[data-testid=results-end-all]')).toBeVisible();
      await expect(host.locator('[data-testid=results-watch]')).toHaveClass(/selected/);
      await host.screenshot({ path: `test-results/finish-provisoire-${mode}.png` });
      // Regarder les autres, changer de joueur, revenir.
      await host.locator('[data-testid=results-watch]').click();
      const watch = host.locator('[data-testid=net-watch]');
      await expect(watch).toBeVisible();
      const name = await watch.locator('b').textContent();
      await host.waitForTimeout(700);
      await host.screenshot({ path: `test-results/finish-spectateur-${mode}.png` });
      await host.keyboard.press('ArrowRight');
      await expect(watch.locator('b')).not.toHaveText(name!);
      await host.keyboard.press('Enter');
      await expect(watch).toBeHidden();
      // « Terminer pour tout le monde » demande confirmation ; refuser ne coupe rien.
      await host.locator('[data-testid=results-end-all]').click();
      await expect(host.locator('[data-testid=net-confirm]')).toBeVisible();
      await host.screenshot({ path: `test-results/finish-confirmation-${mode}.png` });
      await host.locator('[data-testid=net-confirm-keep]').click();
      // L'invité rapide arrive, puis rentre seul au salon.
      await arrived(quick);
      await expect(quick.locator('.results-note')).toContainText('en attente de 1 joueur', { timeout: 6000 });
      await quick.getByRole('button', { name: /salon/i }).last().click();
      await expect(quick.locator('[data-testid=net-lobby]')).toBeVisible();
      expect(await slow.evaluate(() => (window.__game!.net as Net).inRace)).toBe(true);
      // Le dernier finit pour de vrai.
      await arrived(slow);
      const times = await arrivedTimes(slow);
      expect(Math.max(...times.map((t) => t.t)) - t0, 'écart hôte → dernier').toBeGreaterThan(30);
      await host.waitForFunction(() => window.__game!.race.playerFinishTime >= 0, null, { timeout: 60000, polling: 250 });
      const ref = await arrivedTimes(host);
      expect(ref.every((r) => !r.est)).toBe(true);
      for (const p of [host, slow]) await expect(p.locator('[data-testid=net-lobby]')).toBeVisible({ timeout: 40_000 });
      expect((await host.evaluate(() => window.__game!.net as Net)).seats).toBe(3);
      console.log(`[fin ${mode}]`, JSON.stringify(ref));
      for (const p of [host, quick, slow]) await p.close();
      await broker?.close();
    });

  test('hôte à 2 joueurs arrivé ; déconnexion du dernier invité : la course se termine', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 640 } });
    const host = await open(browser, '?net=loopback', ctx);
    const code = await createRoom(host, true);
    const a = await open(browser, `?net=loopback&room=${code}`, ctx);
    const b = await open(browser, `?net=loopback&room=${code}`, ctx);
    await seats(host, 4);
    await launch(host, [host, a, b]);
    await drive(host, 0);
    await drive(host, 1);
    await drive(a, 0, 0.8);
    await drive(b, 0, 0.3);
    await arrived(host, 0);
    await arrived(host, 1);
    await expect(host.locator('.results-note')).toContainText('en attente de', { timeout: 6000 });
    await arrived(a);
    expect(await b.evaluate(() => (window.__game!.net as Net).inRace)).toBe(true);
    await b.close();
    await host.waitForFunction(() => window.__game!.race.playerFinishTime >= 0, null, { timeout: 60000, polling: 250 });
    for (const p of [host, a]) await expect(p.locator('[data-testid=net-lobby]')).toBeVisible({ timeout: 40_000 });
    await ctx.close();
  });

  test('pause → menu chez l’hôte, onglet masqué, invité immobile prévenu puis remplacé', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 640 } });
    const host = await open(browser, '?net=loopback', ctx);
    const code = await createRoom(host);
    const guest = await open(browser, `?net=loopback&room=${code}`, ctx);
    await seats(host, 2);
    await launch(host, [host, guest]);
    await drive(host);
    await host.waitForTimeout(8000);
    // En pleine course, le menu pause demande confirmation au lieu de couper.
    await host.keyboard.press('Escape');
    await host.locator('.overlay.pause button', { hasText: 'Quitter la course' }).first().click();
    await expect(host.locator('[data-testid=net-confirm]')).toBeVisible();
    await host.locator('[data-testid=net-confirm-keep]').click();
    await host.keyboard.press('Escape');
    expect(await guest.evaluate(() => (window.__game!.net as Net).inRace)).toBe(true);
    await arrived(host);
    // Onglet de l'hôte en arrière-plan : plus aucune image, la course continue par la minuterie.
    await host.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      window.requestAnimationFrame = () => 0;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await host.waitForTimeout(500);
    const t1 = await host.evaluate(() => window.__game!.race.raceTime);
    await host.waitForTimeout(4000);
    expect((await host.evaluate(() => window.__game!.race.raceTime)) - t1).toBeGreaterThan(3);
    await expect(guest.locator('[data-testid=net-idle]')).toContainText('stagiaire prend le volant dans', { timeout: 60_000 });
    await guest.screenshot({ path: 'test-results/finish-inactif.png' });
    await host.waitForFunction(() => window.__game!.race.playerFinishTime >= 0, null, { timeout: 40_000, polling: 500 });
    await expect(guest.locator('[data-testid=net-lobby]')).toBeVisible({ timeout: 40_000 });
    await ctx.close();
  });
});
