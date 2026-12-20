/**
 * Validation e2e du Milestone 1 (agent-qa-tester).
 * Pilote le jeu via `window.__game` (setVirtualInput, kart, track, stats) dans le Chrome installé (headless).
 * Les boucles de pilotage tournent DANS la page (requestAnimationFrame) pour éviter la latence
 * aller-retour Playwright ↔ page qui rendrait les tests instables.
 */
import { test, expect, type Page, type ConsoleMessage } from '@playwright/test';

/** Messages console tolérés (bruit du GPU/driver de Chrome headless, pas des erreurs du jeu). */
const IGNORED_CONSOLE = [
  /GPU stall due to ReadPixels/i,
  /Automatic fallback to software WebGL/i,
  /WebGL.*(performance|deprecated)/i,
  /\[\.WebGL-.*\]/i,
];

interface Watch {
  errors: string[];
  ignored: string[];
}

function watchErrors(page: Page): Watch {
  const w: Watch = { errors: [], ignored: [] };
  page.on('pageerror', (e) => w.errors.push(`pageerror: ${e.message}`));
  page.on('console', (m: ConsoleMessage) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    const text = m.text();
    if (IGNORED_CONSOLE.some((r) => r.test(text))) w.ignored.push(`${m.type()}: ${text}`);
    else if (m.type() === 'error') w.errors.push(`console.error: ${text}`);
    else w.ignored.push(`warning: ${text}`);
  });
  return w;
}

async function load(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 20_000 });
}

async function startGame(page: Page): Promise<void> {
  await page.evaluate(() => window.__game!.start());
  await expect(page.locator('.overlay.title')).toBeHidden();
}

/**
 * Code injecté une fois dans la page : helpers de pilotage (autopilote suivant la ligne centrale,
 * placement du kart, boucle rAF avec enregistrement).
 */
async function installHelpers(page: Page): Promise<void> {
  await page.evaluate(() => {
    const g = window.__game!;
    const k = g.kart;
    const tr = g.track;
    const wrap = (a: number): number => {
      while (a > Math.PI) a -= Math.PI * 2;
      while (a < -Math.PI) a += Math.PI * 2;
      return a;
    };
    const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
    const yawOf = (x: number, z: number): number => Math.atan2(x, z);
    const h = {
      wrap,
      clamp,
      /** Erreur de cap vers un point de la ligne centrale situé `ahead` (fraction de tour) devant. */
      headingErr(ahead: number): number {
        const p = tr.project(k.position);
        const target = tr.centerline.getPointAt((p.t + ahead) % 1);
        return wrap(yawOf(target.x - k.position.x, target.z - k.position.z) - k.yaw);
      },
      /** Braquage autopilote (+1 = droite = lacet décroissant). */
      autoSteer(): number {
        return clamp(-h.headingErr(0.015) * 2.5, -1, 1);
      },
      /** Place le kart sur la ligne centrale au paramètre t, face au sens de course, à `speed` m/s. */
      place(t: number, speed: number): void {
        const pt = tr.centerline.getPointAt(t);
        const pr = tr.project(pt);
        const pos = k.position.clone().set(pr.point.x, pr.point.y, pr.point.z);
        const yaw = yawOf(pr.tangent.x, pr.tangent.z);
        k.reset(pos, yaw);
        k.velocity.set(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed);
        k.speed = speed;
        g.game.cameraRig.snap();
      },
      /** Boucle rAF pendant `ms` : `ctl(t_ms)` renvoie l'input, `rec()` enregistre un échantillon. */
      run<S>(ms: number, ctl: (t: number) => Record<string, unknown> | null | undefined, rec?: (t: number) => S): Promise<S[]> {
        return new Promise((resolve) => {
          const out: S[] = [];
          const t0 = performance.now();
          const tick = (): void => {
            const t = performance.now() - t0;
            if (rec) out.push(rec(t));
            const inp = t >= ms ? undefined : ctl(t);
            if (inp === undefined) {
              resolve(out); // fin (durée écoulée ou ctl → undefined) : l'input virtuel courant est conservé
              return;
            }
            g.setVirtualInput(inp as never);
            requestAnimationFrame(tick);
          };
          tick();
        });
      },
    };
    (window as unknown as { __qa: typeof h }).__qa = h;
  });
}

type QA = {
  wrap(a: number): number;
  clamp(v: number, a: number, b: number): number;
  headingErr(ahead: number): number;
  autoSteer(): number;
  place(t: number, speed: number): void;
  run<S>(ms: number, ctl: (t: number) => Record<string, unknown> | null | undefined, rec?: (t: number) => S): Promise<S[]>;
};
declare global {
  interface Window {
    __qa?: QA;
  }
}

test.describe('Milestone 1 — Core Driving & Feel', () => {
  test('chargement : canvas WebGL, écran titre, aucune erreur, Entrée démarre', async ({ page }) => {
    const w = watchErrors(page);
    await load(page);
    const canvas = page.locator('#app canvas');
    await expect(canvas).toHaveCount(1);
    const isWebGL = await page.evaluate(() => {
      const c = document.querySelector('#app canvas') as HTMLCanvasElement;
      const gl = c.getContext('webgl2') ?? c.getContext('webgl');
      return !!gl && (window.__game!.game.renderer.getContext() === gl);
    });
    expect(isWebGL).toBe(true);
    await expect(page.locator('.overlay.title')).toBeVisible();
    await expect(page.locator('.overlay.title h1')).toContainText('Élysée Kart');
    expect(await page.evaluate(() => window.__game!.started)).toBe(false);
    // la boucle tourne derrière l'écran titre
    const d0 = await page.evaluate(() => window.__game!.stats.drawCalls);
    expect(d0).toBeGreaterThan(0);
    await page.keyboard.press('Enter');
    await expect(page.locator('.overlay.title')).toBeHidden();
    expect(await page.evaluate(() => window.__game!.started)).toBe(true);
    await page.waitForTimeout(1500);
    if (w.ignored.length) console.log('[QA] messages console ignorés (GPU headless) :\n  ' + w.ignored.join('\n  '));
    expect(w.errors, w.errors.join('\n')).toEqual([]);
  });

  test('accélération : > 60 km/h en 3 s et le chrono avance + capture en jeu', async ({ page }) => {
    const w = watchErrors(page);
    await load(page);
    await startGame(page);
    await installHelpers(page);
    const lap0 = await page.locator('.hud-laptime').textContent();
    const samples = await page.evaluate(() =>
      window.__qa!.run(
        3000,
        () => ({ throttle: 1, steer: window.__qa!.autoSteer() }),
        () => window.__game!.kart.speedKmh,
      ),
    );
    const vmax = Math.max(...samples);
    console.log(`[QA] vitesse après 3 s : ${samples[samples.length - 1].toFixed(1)} km/h (max ${vmax.toFixed(1)})`);
    expect(samples[samples.length - 1]).toBeGreaterThan(60);
    const lap1 = await page.locator('.hud-laptime').textContent();
    expect(lap1).not.toBe(lap0);
    expect(lap1).not.toBe('00:00.000');
    const speedHud = Number(await page.locator('.hud-speed-num').textContent());
    expect(speedHud).toBeGreaterThan(60);
    await page.screenshot({ path: 'test-results/m1-ingame.png' });
    expect(w.errors, w.errors.join('\n')).toEqual([]);
  });

  test('drift : niveau ≥ 2 dans l\'épingle puis mini-turbo au relâchement + capture', async ({ page }) => {
    const w = watchErrors(page);
    await load(page);
    await startGame(page);
    await installHelpers(page);
    const res = await page.evaluate(async () => {
      const g = window.__game!;
      const k = g.kart;
      const qa = window.__qa!;
      const tr = g.track;
      // Sens de l'épingle (t 0.25 → 0.34) : lacet croissant ⇒ braquage négatif (gauche).
      const a = tr.project(tr.centerline.getPointAt(0.25)).tangent;
      const b = tr.project(tr.centerline.getPointAt(0.32)).tangent;
      const dYaw = qa.wrap(Math.atan2(b.x, b.z) - Math.atan2(a.x, a.z));
      const dir = dYaw > 0 ? -1 : 1; // signe du braquage = driftDir
      qa.place(0.24, 24);
      let maxLevel = 0;
      let shot = false;
      let phase: 'hop' | 'drift' | 'done' = 'hop';
      const log: string[] = [];
      await qa.run(
        4500,
        (t) => {
          if (phase === 'hop') {
            if (k.drifting) phase = 'drift';
            return { throttle: 1, steer: dir, drift: true };
          }
          if (phase === 'drift') {
            if (!k.drifting) {
              phase = 'done';
              return { throttle: 1, steer: qa.autoSteer() };
            }
            maxLevel = Math.max(maxLevel, k.driftLevel);
            // Contrôleur : lacet voulu ∝ erreur de cap, converti en « inward » ∈ [-1,1].
            const want = qa.headingErr(0.02) * 3; // rad/s (signe : + = lacet croissant)
            const inward = qa.clamp((-want * k.driftDir - 1.55) / 0.95, -1, 1);
            if (k.driftLevel >= 2 && !shot) {
              shot = true;
              (window as unknown as { __shotReady: boolean }).__shotReady = true;
            }
            if (k.driftLevel >= 3 || (k.driftLevel >= 2 && t > 3500)) {
              phase = 'done';
              log.push(`release at ${t.toFixed(0)}ms level ${k.driftLevel}`);
              return { throttle: 1, steer: qa.autoSteer() };
            }
            return { throttle: 1, steer: k.driftDir * inward, drift: true };
          }
          return { throttle: 1, steer: qa.autoSteer() };
        },
      );
      return { maxLevel, log, phase };
    });
    console.log('[QA] drift :', JSON.stringify(res));
    expect(res.maxLevel).toBeGreaterThanOrEqual(2);
    expect(res.phase).toBe('done');
    const after = await page.evaluate(() => ({
      mini: window.__game!.kart.miniTurboCount,
      lvl: window.__game!.kart.lastMiniTurboLevel,
    }));
    expect(after.mini).toBeGreaterThanOrEqual(1);
    expect(after.lvl).toBeGreaterThanOrEqual(2);
    expect(w.errors, w.errors.join('\n')).toEqual([]);
  });

  test('drift : boost > vmax au relâchement (mesure fine) + capture en drift', async ({ page }) => {
    await load(page);
    await startGame(page);
    await installHelpers(page);
    // Drift dans l'épingle jusqu'au niveau ≥ 2, drift maintenu pendant la capture, puis relâchement.
    const state = await page.evaluate(async () => {
      const g = window.__game!;
      const k = g.kart;
      const qa = window.__qa!;
      const tr = g.track;
      const a = tr.project(tr.centerline.getPointAt(0.25)).tangent;
      const b = tr.project(tr.centerline.getPointAt(0.32)).tangent;
      const dir = qa.wrap(Math.atan2(b.x, b.z) - Math.atan2(a.x, a.z)) > 0 ? -1 : 1;
      qa.place(0.24, 24);
      let reached = false;
      await qa.run(4000, (t) => {
        if (k.drifting && k.driftLevel >= 2) {
          reached = true;
          return undefined; // stop : le dernier input (drift maintenu) reste actif pour la capture
        }
        if (!k.drifting) return { throttle: 1, steer: dir, drift: t < 3800 };
        const want = qa.headingErr(0.02) * 3;
        const inward = qa.clamp((-want * k.driftDir - 1.55) / 0.95, -1, 1);
        return { throttle: 1, steer: k.driftDir * inward, drift: true };
      });
      return { drifting: k.drifting, level: k.driftLevel, reached };
    });
    expect(state.level, JSON.stringify(state)).toBeGreaterThanOrEqual(2);
    expect(state.drifting).toBe(true);
    await page.screenshot({ path: 'test-results/m1-drift.png' });
    await expect(page.locator('.hud-drift')).toHaveClass(/active/);
    const boost = await page.evaluate(async () => {
      const g = window.__game!;
      const k = g.kart;
      const qa = window.__qa!;
      const mini0 = k.miniTurboCount;
      let maxBoostTime = 0;
      let maxSpeed = 0;
      await qa.run(
        700,
        () => ({ throttle: 1, steer: qa.autoSteer() }),
        () => {
          maxBoostTime = Math.max(maxBoostTime, k.boostTime);
          maxSpeed = Math.max(maxSpeed, k.speed);
          return 0;
        },
      );
      return { mini: k.miniTurboCount - mini0, maxBoostTime, maxSpeed, lvl: k.lastMiniTurboLevel };
    });
    console.log('[QA] mini-turbo :', JSON.stringify(boost));
    expect(boost.mini).toBe(1);
    expect(boost.lvl).toBeGreaterThanOrEqual(2);
    expect(boost.maxBoostTime).toBeGreaterThan(0);
    expect(boost.maxSpeed).toBeGreaterThan(28); // MAX_SPEED (tuning.ts)
  });

  test('tremplin + figure : décollage, figure, boost d\'atterrissage', async ({ page }) => {
    const w = watchErrors(page);
    await load(page);
    await startGame(page);
    await installHelpers(page);
    const res = await page.evaluate(async () => {
      const g = window.__game!;
      const k = g.kart;
      const qa = window.__qa!;
      const ramp = g.track.ramps[0];
      const t = g.track.project(ramp.position).t;
      const len = g.track.length;
      qa.place((t - 35 / len + 1) % 1, 26); // 35 m avant le pied du tremplin, ~vmax
      const landing0 = k.landingBoostCount;
      let wasAir = false;
      let rampAir = false;
      let maxTricks = 0;
      let trickPressedAt = -1;
      let maxBoostAfter = 0;
      let landed = false;
      let maxY = -1e9;
      await qa.run(
        4000,
        (tm) => {
          const steer = k.airborne ? 0 : qa.autoSteer();
          if (k.airborne) {
            wasAir = true;
            if (k.launchedFromRamp) rampAir = true;
            maxTricks = Math.max(maxTricks, k.trickCount);
            maxY = Math.max(maxY, k.position.y);
            // Front montant : appui une frame après le décollage, relâché ensuite.
            if (k.launchedFromRamp && trickPressedAt < 0) {
              trickPressedAt = tm;
              return { throttle: 1, steer: 0, trick: true, trickDir: 'frontflip' };
            }
            return { throttle: 1, steer: 0 };
          }
          if (wasAir && !landed && k.landingBoostCount > landing0) landed = true;
          if (landed) maxBoostAfter = Math.max(maxBoostAfter, k.boostTime);
          return { throttle: 1, steer };
        },
      );
      return {
        wasAir,
        rampAir,
        maxTricks,
        maxY,
        landed,
        landingBoosts: k.landingBoostCount - landing0,
        lastLandingBoost: k.lastLandingBoost,
        lastLandingTricks: k.lastLandingTricks,
        trickFail: k.trickFailCount,
        maxBoostAfter,
      };
    });
    console.log('[QA] tremplin :', JSON.stringify(res));
    expect(res.rampAir).toBe(true);
    expect(res.maxTricks).toBeGreaterThanOrEqual(1);
    expect(res.trickFail).toBe(0);
    expect(res.landingBoosts).toBe(1);
    expect(res.lastLandingTricks).toBeGreaterThanOrEqual(1);
    expect(res.lastLandingBoost).toBeGreaterThan(0);
    expect(res.maxBoostAfter).toBeGreaterThan(0);
    expect(w.errors, w.errors.join('\n')).toEqual([]);
  });

  test('tremplin 2 (grand) : figures enchaînées ×2', async ({ page }) => {
    await load(page);
    await startGame(page);
    await installHelpers(page);
    const res = await page.evaluate(async () => {
      const g = window.__game!;
      const k = g.kart;
      const qa = window.__qa!;
      const ramp = g.track.ramps[1];
      const t = g.track.project(ramp.position).t;
      qa.place((t - 35 / g.track.length + 1) % 1, 26);
      let maxTricks = 0;
      let presses = 0;
      let prev = false;
      const lb0 = k.landingBoostCount;
      await qa.run(4000, () => {
        if (k.airborne && k.launchedFromRamp) {
          maxTricks = Math.max(maxTricks, k.trickCount + (k.trickActive ? 1 : 0));
          // 1er appui au décollage, 2e appui dès que la fenêtre d'enchaînement est ouverte (≥ 80 % de la figure).
          const want = (presses === 0) || (presses === 1 && k.trickActive && k.trickProgress >= 0.85);
          const press = want && !prev;
          if (press) presses++;
          prev = press;
          return { throttle: 1, steer: 0, trick: press, trickDir: 'spin' };
        }
        prev = false;
        return { throttle: 1, steer: k.airborne ? 0 : qa.autoSteer() };
      });
      return { maxTricks, presses, lastLandingTricks: k.lastLandingTricks, fails: k.trickFailCount, landingBoosts: k.landingBoostCount - lb0, lastLandingBoost: k.lastLandingBoost, perfect: k.lastLandingPerfect };
    });
    console.log('[QA] tremplin 2 :', JSON.stringify(res));
    expect(res.maxTricks).toBeGreaterThanOrEqual(2);
    expect(res.fails).toBe(0);
    expect(res.lastLandingTricks).toBe(2);
    expect(res.landingBoosts).toBe(1);
    expect(res.lastLandingBoost).toBeGreaterThanOrEqual(0.85 - 1e-6); // LANDING_BOOST_BASE + 1 × PER_EXTRA
  });

  test('murs : braquage à fond pendant 6 s, le kart reste dans wallHalfWidth', async ({ page }) => {
    const w = watchErrors(page);
    await load(page);
    await startGame(page);
    await installHelpers(page);
    for (const steer of [1, -1]) {
      const res = await page.evaluate(async (s) => {
        const g = window.__game!;
        const k = g.kart;
        const qa = window.__qa!;
        qa.place(0.0, 20);
        const hits0 = k.wallHitCount;
        let maxLat = 0;
        await qa.run(
          6000,
          () => ({ throttle: 1, steer: s }),
          () => {
            const p = g.track.project(k.position);
            maxLat = Math.max(maxLat, Math.abs(p.lateral));
            return 0;
          },
        );
        return { maxLat, wall: g.track.wallHalfWidth, hits: k.wallHitCount - hits0 };
      }, steer);
      console.log(`[QA] murs (steer ${steer}) :`, JSON.stringify(res));
      expect(res.maxLat).toBeLessThanOrEqual(res.wall + 0.05);
      expect(res.hits).toBeGreaterThan(0);
    }
    expect(w.errors, w.errors.join('\n')).toEqual([]);
  });

  test('perf : FPS moyen sur 5 s de conduite, draw calls < 150', async ({ page }) => {
    await load(page);
    await startGame(page);
    await installHelpers(page);
    const res = await page.evaluate(async () => {
      const g = window.__game!;
      const qa = window.__qa!;
      qa.place(0.0, 0);
      const samples = await qa.run(
        5000,
        () => ({ throttle: 1, steer: qa.autoSteer() }),
        (t) => ({ t, fps: g.stats.fps, dc: g.stats.drawCalls, tri: g.stats.triangles }),
      );
      const frames = samples.length;
      const dur = samples[frames - 1].t / 1000;
      const avgStats = samples.reduce((a, s) => a + s.fps, 0) / frames;
      return {
        rafFps: (frames - 1) / dur,
        avgStatsFps: avgStats,
        maxDraw: Math.max(...samples.map((s) => s.dc)),
        maxTri: Math.max(...samples.map((s) => s.tri)),
        t: g.kart.trackT,
      };
    });
    console.log(
      `[QA] perf : rAF ${res.rafFps.toFixed(1)} FPS, stats.fps moyen ${res.avgStatsFps.toFixed(1)}, drawCalls max ${res.maxDraw}, triangles max ${res.maxTri}, t=${res.t.toFixed(3)}`,
    );
    expect(res.avgStatsFps).toBeGreaterThanOrEqual(30);
    expect(res.maxDraw).toBeLessThan(150);
  });

  test('pause (Échap) et reset (R)', async ({ page }) => {
    await load(page);
    await startGame(page);
    await installHelpers(page);
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
    await page.waitForFunction(() => window.__game!.kart.speedKmh > 30);
    await page.keyboard.press('Escape');
    await expect(page.locator('.overlay.pause')).toBeVisible();
    expect(await page.evaluate(() => window.__game!.game.paused)).toBe(true);
    const p0 = await page.evaluate(() => window.__game!.kart.position.toArray());
    const lap0 = await page.locator('.hud-laptime').textContent();
    await page.waitForTimeout(600);
    const p1 = await page.evaluate(() => window.__game!.kart.position.toArray());
    expect(p1).toEqual(p0);
    expect(await page.locator('.hud-laptime').textContent()).toBe(lap0);
    await page.keyboard.press('Escape');
    await expect(page.locator('.overlay.pause')).toBeHidden();
    await page.waitForTimeout(300);
    const p2 = await page.evaluate(() => window.__game!.kart.position.toArray());
    expect(p2).not.toEqual(p1);

    // Reset : on envoie le kart contre un mur hors trajectoire, puis R → replacé au centre, face à la course.
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1, steer: 1 }));
    await page.waitForTimeout(2000);
    const before = await page.evaluate(() => Math.abs(window.__game!.track.project(window.__game!.kart.position).lateral));
    await page.evaluate(() => window.__game!.setVirtualInput(null));
    await page.keyboard.press('KeyR');
    await page.waitForFunction(() => window.__game!.kart.respawnTime > 0 || window.__game!.kart.lateral === 0);
    const after = await page.evaluate(() => {
      const g = window.__game!;
      const k = g.kart;
      const p = g.track.project(k.position);
      const tangYaw = Math.atan2(p.tangent.x, p.tangent.z);
      let d = k.yaw - tangYaw;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      return { lat: Math.abs(p.lateral), yawErr: Math.abs(d), resp: k.respawnTime };
    });
    console.log(`[QA] reset : |lateral| ${before.toFixed(2)} → ${after.lat.toFixed(2)}, yawErr ${after.yawErr.toFixed(3)}`);
    expect(after.lat).toBeLessThan(0.5);
    expect(after.yawErr).toBeLessThan(0.05);
    // Après le respawn (1,2 s), le kart repart à 40 % de vmax.
    await page.waitForFunction(() => window.__game!.kart.respawnTime === 0);
    expect(await page.evaluate(() => window.__game!.kart.speed)).toBeGreaterThan(5);
  });

  test('input clavier : ↑ / W accélèrent, ← / A braquent (event.code)', async ({ page }) => {
    await load(page);
    await startGame(page);
    for (const [up, left] of [['ArrowUp', 'ArrowLeft'], ['KeyW', 'KeyA']]) {
      await page.evaluate(() => window.__game!.game.kart.reset(window.__game!.track.spawn.position.clone(), Math.atan2(window.__game!.track.spawn.forward.x, window.__game!.track.spawn.forward.z)));
      await page.keyboard.down(up);
      await page.waitForTimeout(1200);
      const v = await page.evaluate(() => window.__game!.kart.speedKmh);
      await page.keyboard.down(left);
      await page.waitForTimeout(300);
      const steer = await page.evaluate(() => window.__game!.kart.steer);
      await page.keyboard.up(left);
      await page.keyboard.up(up);
      console.log(`[QA] clavier ${up}/${left} : ${v.toFixed(1)} km/h, steer ${steer.toFixed(2)}`);
      expect(v).toBeGreaterThan(30);
      expect(steer).toBeLessThan(-0.5);
    }
  });

  test('input manette (Gamepad API simulée) : RT accélère, stick braque', async ({ page }) => {
    await page.addInitScript(() => {
      const btn = (v: number): GamepadButton => ({ pressed: v > 0.5, touched: v > 0, value: v });
      const pad = {
        id: 'QA Virtual Pad (STANDARD GAMEPAD)',
        index: 0,
        connected: true,
        mapping: 'standard',
        timestamp: 0,
        axes: [0.9, 0, 0, 0],
        buttons: Array.from({ length: 17 }, (_, i) => btn(i === 7 ? 1 : 0)),
        vibrationActuator: null,
        hapticActuators: [],
      };
      Object.defineProperty(navigator, 'getGamepads', { value: () => [pad, null, null, null] });
    });
    await load(page);
    await startGame(page);
    await page.waitForTimeout(1500);
    const st = await page.evaluate(() => ({ v: window.__game!.kart.speedKmh, steer: window.__game!.kart.steer, name: window.__game!.input.gamepadName }));
    console.log('[QA] manette :', JSON.stringify(st));
    expect(st.name).toContain('QA Virtual Pad');
    expect(st.v).toBeGreaterThan(30);
    expect(st.steer).toBeGreaterThan(0.5);
  });

  test('caméra : FOV augmente avec la vitesse, resize met à jour l\'aspect', async ({ page }) => {
    await load(page);
    await startGame(page);
    await installHelpers(page);
    const fov0 = await page.evaluate(() => window.__game!.game.cameraRig.camera.fov);
    await page.evaluate(() => window.__qa!.run(3000, () => ({ throttle: 1, steer: window.__qa!.autoSteer() })));
    const fov1 = await page.evaluate(() => window.__game!.game.cameraRig.camera.fov);
    console.log(`[QA] FOV ${fov0.toFixed(1)} → ${fov1.toFixed(1)}`);
    expect(fov1).toBeGreaterThan(fov0 + 5);
    await page.setViewportSize({ width: 900, height: 900 });
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const c = document.querySelector('#app canvas') as HTMLCanvasElement;
      return { aspect: window.__game!.game.cameraRig.camera.aspect, w: c.clientWidth, h: c.clientHeight };
    });
    expect(r.aspect).toBeCloseTo(1, 2);
    expect(r.w).toBe(900);
    expect(r.h).toBe(900);
  });

  test('circuit : 2 tremplins, pad de boost en sortie d\'épingle déclenche un boost', async ({ page }) => {
    await load(page);
    await startGame(page);
    await installHelpers(page);
    const res = await page.evaluate(async () => {
      const g = window.__game!;
      const k = g.kart;
      const qa = window.__qa!;
      qa.place(0.345 - 25 / g.track.length, 15);
      const n0 = k.boostPadCount;
      let maxSpeed = 0;
      await qa.run(2000, () => ({ throttle: 1, steer: qa.autoSteer() }), () => (maxSpeed = Math.max(maxSpeed, k.speed)));
      return { ramps: g.track.ramps.length, pads: k.boostPadCount - n0, maxSpeed, len: g.track.length };
    });
    console.log('[QA] circuit :', JSON.stringify(res));
    expect(res.ramps).toBe(2);
    expect(res.pads).toBeGreaterThanOrEqual(1);
    expect(res.maxSpeed).toBeGreaterThan(28);
  });
});
