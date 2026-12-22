/**
 * Vol plané de Monistrol « Au-dessus des gorges du Bilhard » (DESIGN §15.6) : vols réels simulés avec `Kart` en
 * 4 cylindrées, avec et sans boost, dans les trois postures, en normal et en miroir.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack, GREAT_FALL_OFFSET, MARMITE_COINS_RISKY, MARMITE_COINS_SAFE, MARMITE_LANDING_T, MARMITE_RAMP_INDEX, MARMITE_RINGS, MONISTROL_CHECKPOINTS, MONISTROL_RAMPS, STREAM_SHORTCUT } from '../../src/track/cities/monistrol';
import { mirrorTrack } from '../../src/track/variants/mirror';
import { Kart } from '../../src/physics/Kart';
import { simulateGlide } from '../../src/physics/glideSim';
import { COIN_PICKUP_HEIGHT, COIN_PICKUP_RADIUS, FIXED_DT, GLIDE_OVERSHOOT_MAX } from '../../src/physics/tuning';
import type { BuiltTrack } from '../../src/track/TrackBuilder';
import type { Difficulty, GlidePosture, KartInput, TrackData } from '../../src/core/types';

const base = createTrack() as BuiltTrack;
const L = base.length;
const ramp = MONISTROL_RAMPS[MARMITE_RAMP_INDEX];
const lip = ramp.t * L + ramp.length;
const landing = MARMITE_LANDING_T * L;
const LEVELS: Difficulty[] = ['50cc', '100cc', '150cc', 'elysee'];
const KART_CENTER_Y = 0.5;
const POSTURES: GlidePosture[] = [-1, 0, 1];
/** Circuit et signe des latéraux (le miroir inverse la gauche et la droite). */
const VARIANTS: Record<string, { track: TrackData; sg: number }> = {
  normal: { track: base, sg: 1 },
  miroir: { track: mirrorTrack(createTrack()), sg: -1 },
};

/** Latéral visé à la distance `d` de la lèvre, le long d'une ligne brisée. */
function lineAt(pts: readonly (readonly [number, number])[], d: number): number {
  if (d <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = pts[i - 1];
    const [c, e] = pts[i];
    if (d <= c) return b + ((e - b) * (d - a)) / (c - a);
  }
  return pts[pts.length - 1][1];
}

interface Line {
  pts: readonly (readonly [number, number])[];
  posture: (d: number) => GlidePosture;
}
const SAFE: Line = { pts: [[0, 0]], posture: () => 0 };
const ROAD: Line = { pts: [[-30, 7.3], [30, 7.3], [60, 3]], posture: () => 0 };
const RISKY: Line = { pts: [[-20, 3], [20, 4.5], [34, 6.2], [60, 6.6], [80, 4.5]], posture: (d) => (d < 18 ? 0 : d < 42 ? 1 : -1) };

/** Roule de 80 m avant le tremplin à 170 m après la lèvre ; `hold` impose le braquage en vol. */
function drive(track: TrackData, sg: number, difficulty: Difficulty, line: Line, o: { boost?: boolean; hold?: number } = {}): { time: number; rings: number; aligned: number; respawns: number; coins: Set<number>; ts: number[] } {
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  track.centerline.getPointAt((ramp.t * L - 80) / L, p);
  track.centerline.getTangentAt((ramp.t * L - 80) / L, t);
  const k = new Kart(track, { difficulty });
  k.reset(p, Math.atan2(t.x, t.z));
  k.velocity.set(t.x, 0, t.z).setLength(k.vmax);
  if (o.boost) k.setBoost(3, 1.3);
  const inp: KartInput = { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false };
  const ts: number[] = [];
  const coins = new Set<number>();
  let time = 0;
  for (; time < 30; time += FIXED_DT) {
    const d = k.trackT * L - lip;
    if (d > 170) break;
    const q = k.gliding ? line.posture(d) : 0;
    inp.brake = q < 0 ? 1 : 0;
    inp.drift = q > 0;
    const tan = k.trackTangent;
    const v = k.speed > 3 ? Math.atan2(k.velocity.x, k.velocity.z) : k.yaw;
    const slip = Math.atan2(Math.sin(v - k.yaw), Math.cos(v - k.yaw));
    const e = Math.atan2(tan.x, tan.z) - Math.atan2(sg * lineAt(line.pts, d + 12) - k.lateral, 12) - k.yaw - slip / 2;
    inp.steer = Math.max(-1, Math.min(1, -3.5 * Math.atan2(Math.sin(e), Math.cos(e))));
    if (o.hold !== undefined && k.gliding && k.respawnCount === 0) inp.steer = o.hold;
    k.step(FIXED_DT, inp);
    ts.push(k.trackT);
    // même règle de ramassage que CoinSystem (centre du kart à KART_CENTER_Y des roues)
    (track.airCoins ?? []).forEach((c, i) => {
      if (Math.hypot(c.x - k.position.x, c.z - k.position.z) <= COIN_PICKUP_RADIUS && Math.abs(c.y - k.position.y - KART_CENTER_Y) <= COIN_PICKUP_HEIGHT) coins.add(i);
    });
  }
  return { time, rings: k.airRingCount, aligned: k.glideAlignedCount, respawns: k.respawnCount, coins, ts };
}

describe('Monistrol — zone de vol plané : tracé', () => {
  it('un seul tremplin « vol », 3 anneaux, bien après la sortie du raccourci', () => {
    expect(base.ramps.map((r) => !!r.glide)).toEqual([false, false, false, true]);
    expect(base.airRings).toHaveLength(MARMITE_RINGS.length);
    expect(ramp.t * L - STREAM_SHORTCUT.sOut).toBeGreaterThan(80);
    // passage par la route conservé à côté du tremplin
    expect(base.roadHalfWidth - ramp.halfWidth).toBeGreaterThanOrEqual(3);
  });

  it('anneaux : à droite, le long de la falaise, entre les murs, au-dessus de la chaussée, face au sens de course', () => {
    for (const r of base.airRings ?? []) {
      const pr = base.project(r.position);
      expect(pr.lateral).toBeGreaterThan(4);
      expect(pr.lateral + r.radius).toBeLessThan(base.wallHalfWidth);
      expect(r.forward.dot(pr.tangent)).toBeGreaterThan(0.95);
      expect(r.position.y - r.radius).toBeGreaterThan((base.sampleGround(r.position.x, r.position.z)?.height ?? Infinity) + 0.5);
    }
    // la grande cascade borde la ligne risquée
    const fall = ramp.t * L + ramp.length + 12 + GREAT_FALL_OFFSET;
    expect(fall / L).toBeGreaterThan(MARMITE_RINGS[0].t);
    expect(fall / L).toBeLessThan(MARMITE_RINGS[2].t);
  });

  it('réception dégagée jusqu’à la fermeture forcée : route pleine, sans boîte, pad, tremplin ni obstacle, sans virage serré', () => {
    const s1 = landing + GLIDE_OVERSHOOT_MAX;
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    base.spline.frameAt(landing - 8, p, t, r);
    const h0 = Math.atan2(t.x, t.z);
    for (let s = landing - 8; s <= s1; s += 2) {
      base.spline.frameAt(s, p, t, r);
      for (const lat of [-8, -4, 0, 4, 8]) expect(base.sampleGround(p.x + r.x * lat, p.z + r.z * lat)?.surface).toBe('road');
      expect(Math.abs(Math.atan2(t.x, t.z) - h0)).toBeLessThan(0.15);
    }
    const inZone = (q: THREE.Vector3): boolean => {
      const s = base.project(q).t * L;
      return s > lip && s < s1;
    };
    expect((base.itemBoxes ?? []).some(inZone)).toBe(false);
    expect((base.movingObstacles ?? []).some((o) => inZone(o.position))).toBe(false);
  });
});

describe.each(Object.keys(VARIANTS))('Monistrol — vol plané (%s)', (name) => {
  const { track, sg } = VARIANTS[name];

  it('4 cylindrées × 3 postures × avec / sans boost : 1,8 à 4,2 s, atterrissage aligné sur la chaussée', () => {
    for (const difficulty of LEVELS)
      for (const entrySpeed of [1, 1.3]) {
        const res = POSTURES.map((posture) => simulateGlide(track, MARMITE_RAMP_INDEX, { difficulty, entrySpeed, posture }));
        for (const q of res) {
          expect(q.outcome).toBe('land');
          expect(q.time).toBeGreaterThan(1.8);
          expect(q.time).toBeLessThan(4.2);
          expect(q.offroad).toBe(false);
          expect(q.aligned).toBe(true);
          expect(q.pastLanding).toBeGreaterThan(-6);
          expect(q.pastLanding).toBeLessThan(GLIDE_OVERSHOOT_MAX);
        }
        const [pull, neutral, dive] = res;
        expect(neutral.time).toBeGreaterThan(2.5);
        expect(neutral.time).toBeLessThan(4);
        expect(dive.time).toBeLessThan(neutral.time);
        expect(pull.time).toBeGreaterThan(neutral.time);
        console.info(`[vol ${name}] ${difficulty} ×${entrySpeed} : ` + res.map((q, i) => `${['redressé', 'neutre', 'piqué'][i]} ${q.time.toFixed(2)} s ${q.distance.toFixed(0)} m`).join(' · '));
      }
  });

  it('conduites approximatives : toutes se posent entre les murs (aucun replacement)', () => {
    for (const difficulty of LEVELS)
      for (const entrySpeed of [0.5, 0.75, 1, 1.3])
        for (const lateral of [-5, 0, 5])
          for (const posture of POSTURES)
            for (const trick of [false, true])
              for (const mode of ['center', 'straight', -1, 1] as const) {
                // −1 / 1 : plein braquage 0,3 s après l'ouverture, puis on se remet dans l'axe
                const steer =
                  typeof mode === 'string'
                    ? mode
                    : (k: Kart): number => {
                        if (!k.glideFlight) return 0;
                        if (k.gliding && k.glideTime < 0.3) return mode;
                        const e = Math.atan2(k.trackTangent.x, k.trackTangent.z) - k.yaw;
                        return Math.max(-1, Math.min(1, -2.5 * Math.atan2(Math.sin(e), Math.cos(e))));
                      };
                const q = simulateGlide(track, MARMITE_RAMP_INDEX, { difficulty, entrySpeed, lateral, posture, trick, steer });
                expect(q.outcome, `${difficulty} ×${entrySpeed} lat ${lateral} posture ${posture} ${mode} figure ${trick}`).toBe('land');
              }
  }, 60_000);

  it('ligne risquée : 3 anneaux, gain net modeste ; la ligne sûre bat la route', () => {
    for (const difficulty of LEVELS) {
      const road = drive(track, sg, difficulty, ROAD);
      const safe = drive(track, sg, difficulty, SAFE);
      const risky = drive(track, sg, difficulty, RISKY);
      console.info(`[vol ${name}] ${difficulty} : route ${road.time.toFixed(2)} · sûre ${safe.time.toFixed(2)} · risquée ${risky.time.toFixed(2)} s (${risky.rings} anneaux)`);
      expect(road.respawns + safe.respawns + risky.respawns).toBe(0);
      expect(safe.rings).toBe(0);
      expect(risky.rings).toBe(3);
      expect(risky.aligned).toBe(1);
      expect(safe.time).toBeLessThan(road.time);
      expect(safe.time - risky.time).toBeGreaterThan(0.15);
      // toujours moins que le raccourci du ruisseau pour un expert (+0,53 s)
      expect(safe.time - risky.time).toBeLessThan(0.53);
    }
  });

  it('pièces : la ligne sûre et la ligne risquée ramassent les leurs, la risquée davantage', () => {
    const nSafe = MARMITE_COINS_SAFE.length;
    expect(track.airCoins).toHaveLength(nSafe + MARMITE_COINS_RISKY.length);
    for (const difficulty of LEVELS) {
      const safe = drive(track, sg, difficulty, SAFE).coins;
      const risky = drive(track, sg, difficulty, RISKY).coins;
      console.info(`[vol ${name}] ${difficulty} : pièces ${safe.size}/${nSafe} (sûre), ${risky.size}/${MARMITE_COINS_RISKY.length} (risquée)`);
      expect([...safe].every((i) => i < nSafe)).toBe(true);
      expect([...risky].every((i) => i >= nSafe)).toBe(true);
      expect(safe.size).toBeGreaterThanOrEqual(nSafe - 1);
      expect(risky.size).toBeGreaterThan(safe.size);
    }
  });

  it('vol raté (braquage bloqué vers la paroi) : replacé avant le tremplin, plus lent que la route, portes dans l’ordre', () => {
    for (const difficulty of LEVELS)
      for (const hold of [-1, 1])
        for (const boost of [false, true]) {
          const miss = drive(track, sg, difficulty, SAFE, { hold, boost });
          expect(miss.respawns).toBe(1);
          expect(miss.time).toBeGreaterThan(drive(track, sg, difficulty, ROAD, { boost }).time + 1);
          // jamais d'avance au replacement : le seul saut de t est un recul
          for (let i = 1; i < miss.ts.length; i++) expect((miss.ts[i] - miss.ts[i - 1]) * L).toBeLessThan(3);
        }
    const gates = MONISTROL_CHECKPOINTS.filter((c) => c * L > lip && c * L < lip + 165);
    expect(gates).toEqual([0.62, 0.69]);
    for (const line of [SAFE, RISKY]) {
      const { ts } = drive(track, sg, 'elysee', line, { boost: true });
      const crossed = gates.map((g) => ts.findIndex((t, i) => i > 0 && ts[i - 1] < g && t >= g));
      expect(crossed[0]).toBeGreaterThan(0);
      expect(crossed[1]).toBeGreaterThan(crossed[0]);
    }
  });
});
