/**
 * Marseille — zone de vol plané du Vallon des Auffes (DESIGN §15) : réception dégagée, 4 cylindrées × 3 postures en
 * normal et en miroir, ligne risquée (4 anneaux, plus rapide qu'un piqué au centre), braquage et pilotage aléatoire, chute sans gain de temps, portes
 * dans l'ordre, budget de la signalétique.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Difficulty, GlidePosture, KartInput, TrackData } from '../../src/core/types';
import { Kart } from '../../src/physics/Kart';
import { simulateGlide } from '../../src/physics/glideSim';
import { CoinSystem } from '../../src/coins/CoinSystem';
import { CHECKPOINT_MAX_STEP_T, COIN_PICKUP_HEIGHT, COIN_PICKUP_RADIUS, FIXED_DT } from '../../src/physics/tuning';
import { createTrack, type MarseilleTrack } from '../../src/track/cities/marseille';
import { AUFFES_FLIGHT, FLIGHT_POINTUS } from '../../src/track/props/marseille/flight';
import { getTrackEntry } from '../../src/track/registry';
import { replayGates } from './helpers/shortcutDrive';

const base: MarseilleTrack = createTrack();
const mirror = getTrackEntry('marseille')!.create!({ variant: 'mirror' });
const L = base.length;
const S0 = base.features.rampT * L;
const R = base.roadHalfWidth;
const W = base.wallHalfWidth;
const CC: Difficulty[] = ['50cc', '100cc', '150cc', 'elysee'];
const SIDES: Array<{ name: string; track: TrackData; sign: 1 | -1 }> = [
  { name: 'normal', track: base, sign: 1 },
  { name: 'miroir', track: mirror, sign: -1 },
];
const ahead = (t: number): number => {
  const d = t - S0 / L;
  return (d - Math.round(d)) * L;
};

interface Run {
  time: number;
  crashes: number;
  rings: number;
  /** Pièces en l'air ramassées (rang dans AUFFES_FLIGHT.coins). */
  coins: Set<number>;
  walls: number;
  landings: Array<{ at: number; lateral: number; grounded: boolean }>;
  crashAt: number[];
  ts: number[];
  reached: boolean;
}

/** Conduit de −60 m à `end` m du pied du tremplin. `input` reçoit la distance ; il gère cap et posture. */
function drive(track: TrackData, difficulty: Difficulty, lateral: number, input: (k: Kart, d: number, inp: KartInput) => void, end = 140, maxTime = 40): Run {
  const k = new Kart(track, { difficulty });
  const p = track.centerline.getPointAt((S0 - 60) / L);
  const pr = track.project(p);
  const f = pr.tangent.clone();
  p.x += -f.z * lateral;
  p.z += f.x * lateral;
  k.reset(p, Math.atan2(f.x, f.z));
  k.velocity.copy(f).multiplyScalar(k.vmax);
  const inp: KartInput = { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false };
  const out: Run = { time: 0, crashes: 0, rings: 0, coins: new Set(), walls: 0, landings: [], crashAt: [], ts: [(S0 - 60) / L], reached: false };
  while (out.time < maxTime) {
    const d = ahead(out.ts[out.ts.length - 1]);
    if (d >= end) {
      out.reached = true;
      break;
    }
    const flying = k.glideFlight;
    inp.steer = inp.brake = 0;
    inp.drift = false;
    input(k, d, inp);
    k.step(FIXED_DT, inp);
    out.time += FIXED_DT;
    out.ts.push(k.trackT);
    // même règle de ramassage que CoinSystem (centre du kart à +0,5 m)
    (track.airCoins ?? []).forEach((c, i) => {
      if (Math.hypot(c.x - k.position.x, c.z - k.position.z) <= COIN_PICKUP_RADIUS && Math.abs(c.y - k.position.y - 0.5) <= COIN_PICKUP_HEIGHT) out.coins.add(i);
    });
    if (flying && !k.glideFlight) {
      if (k.respawnTime > 0) out.crashAt.push(ahead(k.trackT));
      else out.landings.push({ at: ahead(k.trackT), lateral: k.lateral, grounded: k.grounded });
    }
  }
  out.crashes = k.glideCrashCount;
  out.rings = k.airRingCount;
  out.walls = k.wallHitCount;
  return out;
}

/** Suit un latéral donné en fonction de la distance (+ = droite du sens de la course). */
function follow(lat: (d: number) => number): (k: Kart, d: number, inp: KartInput) => void {
  return (k, d, inp) => {
    const la = d + Math.max(3, k.vmax * 0.3);
    const want = Math.atan((lat(la + 1) - lat(la - 1)) / 2 + 0.06 * (lat(d) - k.lateral));
    const t = k.trackTangent;
    let e = k.yaw - Math.atan2(t.x, t.z);
    e -= Math.round(e / (2 * Math.PI)) * 2 * Math.PI;
    inp.steer = Math.max(-1, Math.min(1, 3 * (want + e)));
  };
}

const posture = (inp: KartInput, k: Kart, p: GlidePosture): void => {
  if (!k.gliding) return;
  inp.drift = p === 1;
  inp.brake = p === -1 ? 1 : 0;
};
/** Interpolation lisse et monotone entre points [distance, latéral]. */
function path(k: readonly (readonly [number, number])[]): (d: number) => number {
  const slope = (i: number): number => (k[i + 1][1] - k[i][1]) / (k[i + 1][0] - k[i][0]);
  const m = (i: number): number => {
    if (i <= 0 || i >= k.length - 1) return 0;
    const a = slope(i - 1);
    const b = slope(i);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  return (d) => {
    if (d <= k[0][0]) return k[0][1];
    let i = 0;
    while (i < k.length - 1 && d > k[i + 1][0]) i++;
    if (i === k.length - 1) return k[i][1];
    const h = k[i + 1][0] - k[i][0];
    const u = (d - k[i][0]) / h;
    return k[i][1] * (2 * u ** 3 - 3 * u * u + 1) + h * m(i) * (u ** 3 - 2 * u * u + u) + k[i + 1][1] * (3 * u * u - 2 * u ** 3) + h * m(i + 1) * (u ** 3 - u * u);
  };
}
/** Fin de mesure (m) : après la retombée du boost d'atterrissage le plus tardif ; toutes les lignes évitent le petit tremplin par le même côté. */
const FAR = 235;
/** Ligne risquée : par la gauche au-dessus de la crique, le long du muret, puis retour sur la route. */
const risky = (sign: number): ((d: number) => number) => path([[-36, 0], [2, -2.5 * sign], [43, -9.6 * sign], [62, -9.6 * sign], [82, -7.6 * sign], [104, -3 * sign], [130, -6.5 * sign]]);
const centre = (sign: number): ((d: number) => number) => path([[105, 0], [130, -6.5 * sign]]);
const aside = (sign: number): ((d: number) => number) => path([[-36, 0], [-20, 6.8 * sign], [12, 6.8 * sign], [40, 0], [105, 0], [130, -6.5 * sign]]);

describe('Marseille — zone de vol plané des Auffes', () => {
  it('tremplin de vol, réception droite et dégagée jusqu’à l’entrée du Vieux-Port', () => {
    const ramp = base.ramps[0];
    expect(ramp.glide).toEqual({ landingT: (S0 + AUFFES_FLIGHT.landing) / L, maxTime: AUFFES_FLIGHT.maxTime, halfWidth: AUFFES_FLIGHT.halfWidth });
    expect(base.ramps[1].glide).toBeUndefined();
    const clear = (t: number): boolean => ahead(t) < 0 || ahead(t) > AUFFES_FLIGHT.clearEnd;
    for (const b of base.itemBoxes ?? []) expect(clear(base.project(b).t)).toBe(true);
    for (const p of base.boostPads) expect(clear(p.s0 / L)).toBe(true);
    expect(clear(base.features.smallRampT)).toBe(true);
    // ligne droite et plate en travers du décollage à la fin de la réception
    for (let d = 0; d <= AUFFES_FLIGHT.clearEnd; d += 2) {
      const p = base.centerline.getPointAt((S0 + d) / L);
      expect(base.project(p).tangent.dot(ramp.forward)).toBeGreaterThan(0.995);
      expect(base.spline.bankTanAt(S0 + d)).toBe(0);
    }
    // la passe (entrée du port) est juste après la réception, la seule section survolée est la Corniche
    expect(ahead(base.features.passe[0] / L)).toBeGreaterThan(AUFFES_FLIGHT.clearEnd);
    const flown = (base.checkpoints ?? []).filter((t) => ahead(t) > 0 && ahead(t) < 135);
    expect(flown).toHaveLength(2);
  });

  it('l’eau et des pointus sont sous le vol, un anneau au large du muret', () => {
    const rings = base.airRings ?? [];
    expect(rings).toHaveLength(4);
    for (const [i, r] of rings.entries()) {
      if (i < 3) expect(base.features.terrain.isWater(r.position.x, r.position.z)).toBe(true);
      expect(r.position.y - r.radius).toBeGreaterThan(base.spline.surfaceY(base.project(r.position).t * L, 0));
    }
    expect(Math.min(...rings.map((r) => base.project(r.position).lateral))).toBeLessThan(-W);
    for (const [x, z] of FLIGHT_POINTUS) {
      expect(base.features.terrain.isWater(x, z)).toBe(true);
      const lat = base.project(new THREE.Vector3(x, 0, z)).lateral;
      expect(lat).toBeLessThan(-W - 2);
    }
  });

  for (const { name, track } of SIDES) {
    it(`${name} : 4 cylindrées × 3 postures × élans et écarts : toujours posé sur la route, 1,6 à 4,3 s`, () => {
      const rows: string[] = [];
      for (const difficulty of CC) {
        for (const p of [0, 1, -1] as const) {
          let t0 = Infinity;
          let t1 = 0;
          let d0 = Infinity;
          let d1 = 0;
          for (const entrySpeed of [0.8, 1, 1.3]) {
            for (const lateral of [-3.5, 0, 3.5]) {
              const r = simulateGlide(track, 0, { difficulty, posture: p, entrySpeed, lateral });
              const at = r.pastLanding + AUFFES_FLIGHT.landing;
              const id = `${name} ${difficulty} posture ${p} élan ${entrySpeed} écart ${lateral}`;
              expect(r.outcome, id).toBe('land');
              expect(r.offroad, id).toBe(false);
              expect(Math.abs(r.lateral), id).toBeLessThan(R);
              expect(at, id).toBeLessThan(AUFFES_FLIGHT.clearEnd);
              if (p === 0) expect(r.aligned, id).toBe(true);
              t0 = Math.min(t0, r.time);
              t1 = Math.max(t1, r.time);
              d0 = Math.min(d0, at);
              d1 = Math.max(d1, at);
            }
          }
          expect(t0).toBeGreaterThan(p === 1 ? 1.6 : 3.2);
          expect(t1).toBeLessThan(4.3);
          rows.push(`${difficulty} ${p === 0 ? 'neutre' : p === 1 ? 'piqué' : 'redressé'} ${t0.toFixed(2)}–${t1.toFixed(2)} s, pied + ${d0.toFixed(0)}–${d1.toFixed(0)} m`);
        }
      }
      // eslint-disable-next-line no-console
      console.log(`[marseille vol ${name}]\n${rows.join('\n')}`);
    });

    it(`${name} : une figure au décollage ne change pas l’issue`, () => {
      for (const difficulty of CC) for (const entrySpeed of [0.8, 1.3]) expect(simulateGlide(track, 0, { difficulty, entrySpeed, trick: true }).outcome).toBe('land');
    });
  }

  for (const { name, track, sign } of SIDES) {
    it(`${name} : ligne risquée — 4 anneaux, réception sur la route, plus rapide que le vol neutre et que le piqué au centre`, () => {
      for (const difficulty of CC) {
        const line = follow(risky(sign));
        const mid = follow(centre(sign));
        const safe = drive(track, difficulty, 0, mid, FAR);
        const dive = drive(
          track,
          difficulty,
          0,
          (k, d, inp) => {
            mid(k, d, inp);
            posture(inp, k, 1);
          },
          FAR,
        );
        const road = drive(track, difficulty, 0, follow(aside(sign)), FAR);
        const risk = drive(track, difficulty, 0, (k, d, inp) => {
          line(k, d, inp);
          posture(inp, k, d > 98 ? 1 : 0); // les anneaux passés, piquer pour se poser avant la fin de la réception
        }, FAR);
        // eslint-disable-next-line no-console
        console.log(`[marseille vol ${name}] ${difficulty} −60→+235 m : route ${road.time.toFixed(2)} s · sûre ${safe.time.toFixed(2)} s · piqué ${dive.time.toFixed(2)} s · risquée ${risk.time.toFixed(2)} s (${risk.rings} anneaux, pièces ${[...risk.coins].join('')} / sûre ${[...safe.coins].join('')}, posé à ${risk.landings.map((l) => `${l.at.toFixed(0)} m / ${l.lateral.toFixed(1)}`).join()})`);
        for (const r of [safe, dive, road, risk]) {
          expect(r.reached).toBe(true);
          expect(r.crashes).toBe(0);
          expect(r.walls).toBe(0);
        }
        expect(road.landings).toHaveLength(0);
        expect(safe.time).toBeLessThanOrEqual(road.time + 0.05);
        expect(risk.rings).toBe(4);
        expect([...safe.coins]).toEqual([0, 1, 2, 3]);
        expect([...risk.coins].filter((i) => i >= 4).length).toBeGreaterThanOrEqual(5);
        expect(Math.abs(risk.landings[0].lateral)).toBeLessThan(R);
        expect(risk.time).toBeLessThan(safe.time);
        expect(safe.time - risk.time).toBeLessThan(1); // très inférieur aux 2,40 s des Escaliers du Panier
        expect(dive.time - risk.time).toBeGreaterThan(0.2);
        expect(dive.time - risk.time).toBeLessThan(0.45);
      }
    });

    it(`${name} : finir à l’eau coûte du temps, replacement avant le tremplin, portes dans l’ordre`, () => {
      const gates = track.checkpoints ?? [];
      for (const difficulty of CC) {
        const road = drive(track, difficulty, 0, follow((d) => (d > -26 && d < 12 ? 6.8 * sign : 0)));
        for (const side of [-1, 1]) {
          let failed = false;
          const r = drive(track, difficulty, 0, (k, d, inp) => {
            if (k.glideCrashCount > 0) failed = true;
            if (k.glideFlight && !failed) inp.steer = side;
            else follow(() => 0)(k, d, inp);
          });
          expect(r.reached).toBe(true);
          expect(r.crashes).toBe(1);
          expect(r.crashAt[0]).toBeLessThan(0);
          expect(r.time).toBeGreaterThan(road.time + 2);
          const g = replayGates(gates, r.ts, CHECKPOINT_MAX_STEP_T);
          expect(g.passed).toBeGreaterThanOrEqual(g.expected);
        }
      }
    });

    it(`${name} : pilotage aléatoire — posé dans les murs ou replacé avant le tremplin, jamais plus loin`, () => {
      let seed = 7;
      const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
      let crashes = 0;
      const N = 160;
      for (let i = 0; i < N; i++) {
        const difficulty = CC[i % 4];
        const amp = 0.3 + 0.7 * rnd();
        let until = -1e3;
        let steer = 0;
        let p: GlidePosture = 0;
        const r = drive(track, difficulty, (rnd() - 0.5) * 7, (k, d, inp) => {
          if (k.glideFlight && k.glideCrashCount === 0) {
            if (d > until) {
              until = d + 8 + rnd() * 20;
              steer = (rnd() * 2 - 1) * amp;
              p = (Math.floor(rnd() * 3) - 1) as GlidePosture;
            }
            inp.steer = steer;
            posture(inp, k, p);
          } else follow(() => 0)(k, d, inp);
        });
        expect(r.reached, `essai ${i}`).toBe(true);
        expect(r.landings.length + r.crashAt.length, `essai ${i}`).toBeGreaterThan(0);
        for (const l of r.landings) {
          expect(Math.abs(l.lateral)).toBeLessThanOrEqual(W);
          expect(l.at).toBeLessThan(AUFFES_FLIGHT.clearEnd);
        }
        for (const c of r.crashAt) expect(c).toBeLessThan(0);
        const g = replayGates(track.checkpoints ?? [], r.ts, CHECKPOINT_MAX_STEP_T);
        expect(g.passed).toBeGreaterThanOrEqual(g.expected);
        crashes += r.crashes;
      }
      // eslint-disable-next-line no-console
      console.log(`[marseille vol ${name}] pilotage aléatoire : ${crashes} chutes sur ${N} vols`);
    });
  }

  it('le miroir retourne anneaux et couloir de vol', () => {
    expect(mirror.ramps[0].glide).toEqual(base.ramps[0].glide);
    (base.airCoins ?? []).forEach((c, i) => expect(mirror.airCoins![i].x).toBeCloseTo(-c.x, 6));
    for (const t of [base, mirror]) expect(new CoinSystem(t, []).layout.positions.length).toBeGreaterThanOrEqual(40 + AUFFES_FLIGHT.coins.length);
    (base.airRings ?? []).forEach((r, i) => {
      const m = mirror.airRings![i];
      expect(m.position.x).toBeCloseTo(-r.position.x, 6);
      expect(mirror.project(m.position).lateral).toBeCloseTo(-base.project(r.position).lateral, 3);
    });
  });
});
