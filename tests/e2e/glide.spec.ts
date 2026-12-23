/**
 * Vol plané « Parachute doré » (agent-engine-dev) : le circuit d'essai reçoit un tremplin « vol » et des anneaux EN
 * MÉMOIRE (aucun fichier de circuit modifié). Vol au clavier, HUD, caméra, écran partagé, 8 parachutes à la fois.
 */
import { test, expect, type Page } from '@playwright/test';
import type { AirRing } from '../../src/core/types';
import { openFeature } from './helpers/menu';

test.setTimeout(120_000);

async function load(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  return errors;
}

/** Course sur `trackId` avec un tremplin « vol » en mémoire, joueurs posés avec élan devant le tremplin. */
async function start(page: Page, o: { trackId?: string; ramp?: number; players?: number; bots?: number; character?: string; rings?: boolean }): Promise<void> {
  await page.evaluate((opt) => {
    const g = window.__game!;
    const run = (): void =>
      g.startRace({ characterId: opt.character ?? 'macron', characterId2: 'riner', players: opt.players ?? 1, trackId: opt.trackId ?? 'test', skipCountdown: true, bots: opt.bots ?? 0, laps: 3 });
    run();
    const t = g.track;
    const r = t.ramps[opt.ramp ?? 0];
    const V = r.position.clone();
    r.launchUp = 19;
    r.glide = { landingT: (t.project(r.position).t + 60 / t.length) % 1 };
    if (opt.rings) {
      const at = (d: number, y: number, x: number): AirRing => {
        const p = V.clone().addScaledVector(r.forward, d);
        p.x += -r.forward.z * x;
        p.z += r.forward.x * x;
        p.y += y;
        return { position: p, forward: r.forward.clone(), radius: 2.6 };
      };
      t.airRings = [at(40, 9.2, 0), at(62, 6.8, 0), at(62, 6.8, 6)];
      run(); // le rendu des anneaux est créé avec la course
    }
  }, o);
}

async function launch(page: Page, player = 0, ramp = 0, side = 0): Promise<void> {
  await page.evaluate(
    ([p, ri, s]) => {
      const g = window.__game!;
      const k = g.players[p].kart;
      const r = g.track.ramps[ri];
      const at = r.position.clone().addScaledVector(r.forward, -14);
      at.x += -r.forward.z * s;
      at.z += r.forward.x * s;
      k.reset(at, Math.atan2(r.forward.x, r.forward.z));
      k.velocity.copy(r.forward).multiplyScalar(k.vmax);
      k.speed = k.vmax;
    },
    [player, ramp, side],
  );
}

test('vol au clavier : ouverture, piqué au second appui, anneaux, atterrissage aligné, HUD et caméra', async ({ page }) => {
  const errors = await load(page);
  await start(page, { rings: true });
  await page.keyboard.down('KeyW');
  await launch(page);
  await page.waitForFunction(() => window.__game!.glide.flight, null, { polling: 'raf', timeout: 10_000 });
  await expect(page.locator('.hud-race[data-player="1"] .hud-glide-hint, .hud-glide-hint').first()).toBeVisible();
  await page.waitForFunction(() => window.__game!.glide.open && window.__game!.glide.time > 0.7, null, { polling: 'raf', timeout: 10_000 });
  await page.screenshot({ path: 'docs/screenshots/glide-flight.png' });
  const mid = await page.evaluate(() => ({ g: { ...window.__game!.glide, at: null }, hint: document.querySelector('.hud-glide-hint')?.textContent, draws: window.__game!.stats.drawCalls }));
  console.log('[vol]', JSON.stringify(mid));
  expect(mid.g.canopy).toBeGreaterThan(0.95);
  expect(mid.g.posture).toBe(0);
  expect(mid.hint).toMatch(/piquer.*planer/);
  await page.waitForFunction(() => !window.__game!.glide.flight, null, { polling: 'raf', timeout: 10_000 });
  const end = await page.evaluate(() => ({ g: { ...window.__game!.glide, at: null }, boost: window.__game!.kart.boostTime }));
  console.log('[atterrissage]', JSON.stringify(end));
  expect(end.g.lands).toBe(1);
  expect(end.g.aligned).toBe(1);
  expect(end.g.rings).toBeGreaterThanOrEqual(1);
  expect(end.boost).toBeGreaterThan(0.4);
  // Second vol : piqué
  await launch(page);
  await page.waitForFunction(() => window.__game!.glide.open, null, { polling: 'raf', timeout: 10_000 });
  await page.keyboard.down('ShiftLeft');
  await page.waitForFunction(() => window.__game!.glide.pitch > 0.6 || !window.__game!.glide.open, null, { polling: 'raf', timeout: 10_000 });
  expect(await page.evaluate(() => window.__game!.glide.posture)).toBe(1);
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.up('KeyW');
  expect(errors).toEqual([]);
});

test('écran partagé : J1 et J2 volent en même temps', async ({ page }) => {
  const errors = await load(page);
  await start(page, { players: 2 });
  await launch(page, 0, 0, -2);
  await launch(page, 1, 0, 2);
  await page.waitForFunction(() => window.__game!.players.every((p) => p.kart.gliding && p.kart.glideTime > 0.8), null, { polling: 'raf', timeout: 10_000 });
  await page.screenshot({ path: 'docs/screenshots/glide-split.png' });
  const d = await page.evaluate(() => window.__game!.stats.drawCalls);
  console.log('[split] draw calls', d);
  expect(d).toBeLessThan(220);
  expect(errors).toEqual([]);
});

// Repas : ses vrais anneaux et son tremplin de vol (index repéré sur le circuit).
for (const [trackId, rampIndex] of [['test', 0], ['marseille', 0], ['monistrol', 0], ['repas', -1], ['chambre', 0]] as const)
  test(`8 karts en vol sur ${trackId} : moins de 150 draw calls`, async ({ page }) => {
    let ramp: number = rampIndex;
    const errors = await load(page);
    if (ramp < 0) {
      await page.evaluate((id) => window.__game!.startRace({ trackId: id, skipCountdown: true, bots: 0 }), trackId);
      ramp = await page.evaluate(() => window.__game!.track.ramps.findIndex((r) => r.glide));
    }
    await start(page, { trackId, ramp, bots: 7, rings: trackId !== 'repas', character: 'riner' });
    const max = await page.evaluate(async (ri) => {
      const g = window.__game!;
      const r = g.track.ramps[ri];
      let m = 0;
      let flying = 0;
      const t0 = performance.now();
      // Les 8 karts tenus en formation devant la caméra du joueur, parachutes ouverts.
      while (performance.now() - t0 < 2500) {
        const u = 20 + ((performance.now() - t0) / 1000) * 12;
        g.race.karts.forEach((k, i) => {
          k.position.copy(r.position).addScaledVector(r.forward, u + (i === 0 ? 0 : 3 + Math.floor((i - 1) / 3) * 5));
          const s = i === 0 ? 0 : ((i - 1) % 3) * 4 - 4;
          k.position.x += -r.forward.z * s;
          k.position.z += r.forward.x * s;
          k.position.y += 7;
          k.prevPosition.copy(k.position);
          k.yaw = k.prevYaw = Math.atan2(r.forward.x, r.forward.z);
          k.grounded = false;
          k.verticalVel = -1;
          k.velocity.copy(r.forward).multiplyScalar(12);
          k.respawnTime = 0;
          k.syncGlide(true, true, false, 0.6, 0, ri);
        });
        await new Promise((res) => requestAnimationFrame(res));
        const n = g.race.karts.filter((_k, i) => (g.glide.at(i)?.canopy ?? 0) > 0.9).length;
        if (n === 8) {
          flying = 8;
          m = Math.max(m, g.stats.drawCalls);
        }
      }
      return { m, flying };
    }, ramp);
    await page.screenshot({ path: `test-results/glide-8-${trackId}.png` });
    console.log(`[8 en vol] ${trackId}`, JSON.stringify(max));
    expect(max.flying).toBe(8);
    expect(max.m).toBeLessThan(150);
    expect(errors).toEqual([]);
  });

test('salon : les touches affichées pour J1 et J2 sont celles réellement configurées', async ({ page }) => {
  await page.goto('/?net=loopback');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  await openFeature(page, 'online');
  await page.locator('[data-testid=net-create]').click();
  await page.locator('[data-testid=net-duo]').check();
  const tip = page.locator('[data-testid=net-duo-keys]');
  await expect(tip).toBeVisible();
  // Une ligne par joueur, touches en <kbd> (libellés AZERTY, comme sur le Mac du PO)
  await expect(tip).toContainText(/Touches J1\s*ZQSD\s*·\s*drift\s*Espace/);
  await expect(tip).toContainText(/Touches J2\s*IJKL\s*·\s*drift\s*M/);
  await expect(tip).not.toContainText('flèches');
});
