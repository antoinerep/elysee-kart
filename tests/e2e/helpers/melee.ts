/**
 * Mêlée reproductible : horloge et hasard figés, karts tenus en formation serrée autour du joueur, dérapages, turbos,
 * objets et pouvoirs déclenchés toujours aux mêmes images. Deux versions du jeu donnent donc la même image.
 * Usage : `installClock(page)` avant `goto`, puis `page.evaluate(startMelee, …)` et `page.evaluate(stepMelee, n)`.
 */
import type { Page } from '@playwright/test';

export interface MeleeOptions {
  trackId: string;
  karts: number;
  preset: 'high' | 'low';
  players?: 1 | 2;
}

/** Horloge virtuelle : tant que `__clock.on` est faux, tout est normal ; ensuite chaque image dure 1/60 s et attend `tick`. */
export async function installClock(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    const now = performance.now.bind(performance);
    let queue: FrameRequestCallback[] = [];
    const clock = {
      on: false,
      t: 0,
      raf,
      now,
      waiting: () => queue.length,
      tick(): number {
        clock.t += 1000 / 60;
        const run = queue;
        queue = [];
        const t0 = now();
        for (const f of run) f(clock.t);
        return now() - t0;
      },
    };
    window.requestAnimationFrame = (f) => (clock.on ? queue.push(f) : raf(f));
    performance.now = () => (clock.on ? clock.t : now());
    (window as any).__clock = clock;
  });
}

/** Lance la course et prépare la formation. À exécuter dans la page. */
export async function startMelee(o: MeleeOptions): Promise<void> {
  const g = window.__game as any;
  const clock = (window as any).__clock;
  g.setGraphicsPreset(o.preset);
  g.setFpsCap(0);
  let seed = 12345;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  await g.startRace({ trackId: o.trackId, bots: o.karts - (o.players ?? 1), players: o.players ?? 1, skipCountdown: true });
  clock.t = 1e6;
  clock.on = true;
  while (!clock.waiting()) await new Promise((ok) => clock.raf(ok));
  const game = g.game;
  game.time = 100;
  const { race, track } = game;
  const L = track.length;
  const P = race.karts[0].position.clone();
  let frame = 0;
  // Départ de la formation : 60 m après la grille. Le joueur ferme la marche, les autres sont à côté et devant.
  const s0 = track.project(P).t * L + 60;
  for (let i = 0; i < race.karts.length; i++) {
    const k = race.karts[i];
    const hold = (name: string, value: unknown): void => {
      Object.defineProperty(k, name, { configurable: true, get: () => value, set: () => undefined });
    };
    if (i % 3 !== 1) {
      hold('drift', 'drifting');
      hold('driftDir', i % 2 ? 1 : -1);
      hold('driftLevel', 1 + (i % 3 === 0 ? (i / 3) % 3 : (i + 1) % 3));
    }
    // Un mini-turbo toutes les 1,5 s par kart, décalés : la dérive tenue en déclencherait un à chaque pas.
    const turbos = k.miniTurboCount;
    Object.defineProperty(k, 'miniTurboCount', { configurable: true, get: () => turbos + Math.floor((frame + i * 7) / 90), set: () => undefined });
    hold('lastMiniTurboLevel', 1 + (i % 3));
    hold('landingBoostCount', 0);
    if (i % 3 !== 2) {
      hold('boostTime', 0.6);
      hold('boostMult', 1.35);
    }
  }
  const at = track.centerline;
  (window as any).__melee = {
    get frame() {
      return frame;
    },
    place(): void {
      frame++;
      const s = s0 + (frame * 22) / 60;
      for (let i = 0; i < race.karts.length; i++) {
        const k = race.karts[i];
        const row = i === 0 || i === 1 ? 0 : 1 + Math.floor((i - 2) / 3);
        const lat = i === 0 ? -1 : i === 1 ? 2.2 : (((i - 2) % 3) - 1) * 3 + (row % 2 ? 0.8 : -0.8);
        const u = (((s + row * 4.5) / L) % 1 + 1) % 1;
        at.getPointAt(u, P);
        const p = P.clone();
        const tan = at.getTangentAt(u);
        p.x -= tan.z * lat;
        p.z += tan.x * lat;
        const h = track.sampleGround(p.x, p.z);
        p.y = h ? h.height : p.y;
        k.prevPosition.copy(p);
        k.position.copy(p);
        k.yaw = k.prevYaw = Math.atan2(tan.x, tan.z);
        k.velocity.set(tan.x * 22, 0, tan.z * 22);
        k.speed = 22;
      }
      const items = race.items;
      const at60 = (n: number): boolean => frame % 240 === n;
      const use = (i: number, item: string): void => {
        const r = race.racers[i % race.racers.length];
        r.item = item;
        items.useItem(r);
      };
      if (at60(5)) for (let i = 1; i < race.racers.length; i++) items.fireSignature(race.racers[i], items.fx[i]);
      if (at60(20)) for (const i of [1, 5, 9]) use(i, 'bouclier');
      if (at60(25)) use(2, 'etoile');
      if (at60(30)) for (const i of [3, 8]) use(i, 'tripleSondage');
      if (at60(35)) use(4, 'langueDeBois');
      if (at60(50)) for (const i of [6, 7, 10]) use(i, 'tract');
      if (at60(70)) use(0, 'sondageGuide');
      if (at60(75)) use(11, 'sondageExpress');
      if (at60(80)) use(5, 'greve');
    },
  };
}

/** Avance de `n` images ; rend le temps réel moyen d'une image (ms). */
export async function stepMelee(n: number): Promise<number> {
  const clock = (window as any).__clock;
  const melee = (window as any).__melee;
  let ms = 0;
  for (let i = 0; i < n; i++) {
    melee.place();
    ms += clock.tick();
    await new Promise((ok) => clock.raf(ok));
  }
  return ms / n;
}
