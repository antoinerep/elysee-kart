/** En ligne, fluidité : retard adapté à la gigue, raccord des extrapolations, tampon d'entrées, envois en attente. */
import { describe, expect, it } from 'vitest';
import { AdaptiveClock, PoseBlend, type PoseSample } from '../../src/net/interp';
import { Backlog } from '../../src/net/transport';
import { NET_BACKLOG_MAX, NET_BLEND_MAX, NET_INTERP_MAX, NET_INTERP_MIN } from '../../src/physics/tuning';

const pose = (): PoseSample => ({ t: 0, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0 });

function rng(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Hôte à 30 instantanés/s, kart à 30 m/s en ligne droite ; renvoie retard, pas affichés et horloge. */
function run(jitterMs: number, loss: number, seconds: number, clock = new AdaptiveClock(), from = 0, buf = new PoseBlend()): { steps: number[]; delay: number; late: number } {
  const rand = rng(7);
  const queue: { at: number; t: number }[] = [];
  for (let i = 0; i < seconds * 30; i++) {
    const t = from + i / 30;
    if (rand() >= loss) queue.push({ at: t + 0.02 + (rand() * jitterMs) / 1000, t });
  }
  queue.sort((a, b) => a.at - b.at);
  const steps: number[] = [];
  const out = pose();
  let newest = -1;
  let last: number | null = null;
  let late = 0;
  for (let f = 0; f < seconds * 60; f++) {
    const now = from + f / 60;
    while (queue.length && queue[0].at <= now) {
      const { t } = queue.shift()!;
      if (t <= newest) continue; // périmé, comme dans ClientRaceDriver
      newest = t;
      clock.onSnapshot(t);
      buf.push(t, 30 * t, 0, 0, 0, 30, 0, 0);
    }
    const ht = clock.advance(1 / 60);
    if (!buf.sample(ht, 1 / 60, out)) continue;
    if (last !== null && f > seconds * 30) {
      steps.push(out.x - last);
      if (ht > newest) late++;
    }
    last = out.x;
  }
  return { steps, delay: clock.delay, late: late / steps.length };
}

describe('retard d’affichage adapté à la gigue', () => {
  it('court sur un bon Wi-Fi, plus long sur un mauvais, borné', () => {
    expect(run(5, 0, 8).delay).toBeLessThan(0.075);
    const bad = run(80, 0.03, 8).delay;
    expect(bad).toBeGreaterThan(0.09);
    expect(bad).toBeLessThan(0.15);
    expect(run(900, 0, 8).delay).toBe(NET_INTERP_MAX);
    expect(run(0, 0, 8).delay).toBeGreaterThanOrEqual(NET_INTERP_MIN);
  });

  it('40 ± 40 ms et 3 % de pertes : les karts avancent d’un pas régulier', () => {
    const { steps, late } = run(80, 0.03, 12);
    for (const s of steps) expect(Math.abs(s - 0.5)).toBeLessThan(0.13); // 0,5 m par image
    expect(late).toBeLessThan(0.05);
  });

  it('un incident isolé est oublié en quelques secondes', () => {
    const clock = new AdaptiveClock();
    const buf = new PoseBlend();
    run(5, 0, 4, clock, 0, buf);
    // L'hôte se fige 0,4 s : son horloge a pris autant de retard, définitivement.
    for (let i = 0; i < 24; i++) clock.advance(1 / 60);
    expect(run(5, 0, 8, clock, 4, buf).delay).toBeLessThan(0.075);
  });
});

describe('raccord après une extrapolation', () => {
  it('le kart rejoint sa vraie position sans saut', () => {
    const b = new PoseBlend();
    const o = pose();
    b.push(0, 0, 0, 0, 0, 30, 0, 0);
    b.push(0.1, 3, 0, 0, 0, 30, 0, 0);
    b.sample(0.2, 1 / 60, o); // prolongé tout droit : x = 6
    expect(o.x).toBeCloseTo(6, 5);
    b.push(0.2, 4, 0, 1, 0.5, 5, 0, 0); // en fait il a freiné et tourné
    b.push(0.4, 5, 0, 1, 0.5, 5, 0, 0);
    let x = o.x;
    for (let i = 1; i <= 12; i++) {
      b.sample(0.2 + i / 60, 1 / 60, o);
      expect(Math.abs(o.x - x)).toBeLessThan(0.35);
      x = o.x;
    }
    for (let i = 0; i < 60; i++) b.sample(0.4, 1 / 60, o);
    expect(o.x).toBeCloseTo(5, 1);
  });

  it('un replacement sur la piste reste franc', () => {
    const b = new PoseBlend();
    const o = pose();
    b.push(0, 0, 0, 0, 0, 0, 0, 0);
    b.push(0.1, 0, 0, 0, 0, 0, 0, 0);
    b.sample(0.15, 1 / 60, o);
    b.push(0.15, NET_BLEND_MAX + 1, 0, 0, 0, 0, 0, 0);
    b.sample(0.15, 1 / 60, o);
    expect(o.x).toBeCloseTo(NET_BLEND_MAX + 1, 5);
  });
});

describe('choc prédit avec un kart distant', () => {
  /** Kart d'en face à 20 m/s, poussé à 26 m/s au tick 10 ; l'hôte le confirme `lag` ticks plus tard, ou jamais. */
  const run = (seen: boolean): { x: number; vx: number }[] => {
    const b = new PoseBlend();
    const o = pose();
    const T = 1 / 60;
    const lag = 8;
    const truth = (n: number): number => 20 * n * T + (seen && n > 10 ? 6 * (n - 10) * T : 0);
    const out: { x: number; vx: number }[] = [];
    b.push(-T, truth(-1), 0, 0, Math.PI / 2, 20, 0, 0);
    for (let n = 0; n < 90; n++) {
      if (n >= lag && n % 2 === 0) {
        b.confirm(n - lag);
        b.push((n - lag) * T, truth(n - lag), 0, 0, Math.PI / 2, seen && n - lag >= 10 ? 26 : 20, 0, 0);
      }
      b.sample(n * T, T, o, 0.3);
      if (n === 10) b.kick(10, 0, 0, 6, 0, Math.PI / 2);
      out.push({ x: o.x - truth(n), vx: o.vx });
    }
    return out;
  };

  it('il part tout de suite, et la confirmation de l’hôte ne le déplace pas', () => {
    const r = run(true);
    expect(r[11].vx).toBeGreaterThan(25);
    for (const s of r) expect(Math.abs(s.x)).toBeLessThan(0.15); // 0,8 m sans réaction prédite
  });

  it('choc que l’hôte n’a pas vu : il revient à sa place sans saut', () => {
    const r = run(false);
    expect(Math.max(...r.map((s) => s.x))).toBeGreaterThan(0.4);
    for (let i = 1; i < r.length; i++) expect(Math.abs(r[i].x - r[i - 1].x)).toBeLessThan(0.15);
    expect(r[89].x).toBeCloseTo(0, 1);
  });
});

describe('tampon d’envoi', () => {
  it('un paquet d’état est abandonné plutôt que mis en file', () => {
    const b = new Backlog();
    expect(b.full('a', { bufferedAmount: NET_BACKLOG_MAX })).toBe(false);
    expect(b.clogged('a')).toBe(false);
    expect(b.full('a', { bufferedAmount: NET_BACKLOG_MAX + 1 })).toBe(true);
    expect(b.clogged('a')).toBe(true);
    expect(b.clogged('b')).toBe(false);
  });
});
