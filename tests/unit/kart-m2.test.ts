import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import type { KartInput } from '../../src/core/types';
import { Kart, deriveKartParams } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';
import { ringTrack } from './helpers/ringTrack';

function input(partial: Partial<KartInput> = {}): KartInput {
  return { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false, ...partial };
}
function run(kart: Kart, seconds: number, inp: KartInput): void {
  const n = Math.round(seconds / T.FIXED_DT);
  for (let i = 0; i < n; i++) kart.step(T.FIXED_DT, inp);
}
/** Kart lancé sur une grande piste circulaire (quasi droite localement). */
function bigKart(stats?: Kart['stats'], difficulty: Kart['difficulty'] = '150cc'): Kart {
  return new Kart(ringTrack(5000, 1e5), { stats, difficulty });
}

describe('Kart — stats (DESIGN §4.1) et difficulté', () => {
  it('3/3/3/3 en 150cc = valeurs de base', () => {
    const p = deriveKartParams({ speed: 3, acceleration: 3, handling: 3, weight: 3 });
    expect(p.vmax).toBe(T.MAX_SPEED);
    expect(p.accel).toBe(T.ENGINE_ACCEL);
    expect(p.turnLow).toBe(T.TURN_RATE_LOW);
    expect(p.mass).toBe(1);
    expect(p.effectMult).toBe(1);
  });

  it('plages : vitesse 26.4 → 29.6 m/s, masse 0.5 → 1.5, difficulté ×0.8/×0.9', () => {
    expect(deriveKartParams({ speed: 1, acceleration: 3, handling: 3, weight: 1 }).vmax).toBeCloseTo(26.4);
    expect(deriveKartParams({ speed: 5, acceleration: 3, handling: 3, weight: 5 }).vmax).toBeCloseTo(29.6);
    expect(deriveKartParams({ speed: 3, acceleration: 3, handling: 3, weight: 1 }).mass).toBeCloseTo(0.5);
    expect(deriveKartParams({ speed: 3, acceleration: 3, handling: 3, weight: 5 }).mass).toBeCloseTo(1.5);
    expect(deriveKartParams({ speed: 3, acceleration: 3, handling: 3, weight: 3 }, '50cc').vmax).toBeCloseTo(T.MAX_SPEED * 0.8);
    expect(deriveKartParams({ speed: 3, acceleration: 3, handling: 3, weight: 3 }, '100cc').vmax).toBeCloseTo(T.MAX_SPEED * 0.9);
    expect(deriveKartParams({ speed: 3, acceleration: 5, handling: 3, weight: 3 }).accel).toBeCloseTo(T.ENGINE_ACCEL * 1.24);
  });

  it('Merz (V5) plafonne plus haut, Attal (A5) accélère plus vite', () => {
    const merz = bigKart({ speed: 5, acceleration: 1, handling: 2, weight: 4 });
    const attal = bigKart({ speed: 2, acceleration: 5, handling: 3, weight: 2 });
    run(merz, 1, input({ throttle: 1 }));
    run(attal, 1, input({ throttle: 1 }));
    expect(attal.speed).toBeGreaterThan(merz.speed);
    run(merz, 10, input({ throttle: 1 }));
    run(attal, 10, input({ throttle: 1 }));
    expect(merz.speed).toBeGreaterThan(attal.speed);
    expect(merz.speed).toBeCloseTo(29.6, 0);
  });
});

describe('Kart — KartControl (effets)', () => {
  it('applySpinout : perte de contrôle, vitesse ×mult, plafonnée à 1.2 s', () => {
    const k = bigKart();
    run(k, 4, input({ throttle: 1 }));
    const v = k.speed;
    k.applySpinout(5, 0.2);
    expect(k.disabled).toBe(true);
    expect(k.speed).toBeCloseTo(v * 0.2, 3);
    expect(k.spinoutTime).toBeLessThanOrEqual(T.SPINOUT_MAX_DURATION);
    const yaw0 = k.yaw;
    run(k, 0.5, input({ throttle: 1, steer: 1 }));
    expect(Math.abs(k.yaw - yaw0)).toBeLessThan(0.01); // la direction est ignorée
    expect(k.spinAngle).toBeGreaterThan(0);
    run(k, 0.8, input({ throttle: 1 }));
    expect(k.disabled).toBe(false);
    run(k, 0.5, input({ throttle: 1 }));
    expect(k.speed).toBeGreaterThan(v * 0.3); // on réaccélère
  });

  it('le poids raccourcit les effets subis', () => {
    const heavy = bigKart({ speed: 3, acceleration: 2, handling: 2, weight: 5 });
    const light = bigKart({ speed: 2, acceleration: 4, handling: 5, weight: 1 });
    heavy.applySlip(0.8, 0.5);
    light.applySlip(0.8, 0.5);
    expect(heavy.slipTime).toBeCloseTo(0.8 * 0.9);
    expect(light.slipTime).toBeCloseTo(0.8 * 1.1);
  });

  it('applySlow : vmax réduite pendant la durée', () => {
    const k = bigKart();
    run(k, 5, input({ throttle: 1 }));
    k.applySlow(2, 0.5);
    run(k, 1.5, input({ throttle: 1 }));
    expect(k.speed).toBeLessThan(T.MAX_SPEED * 0.55);
    expect(k.maxSpeed).toBeCloseTo(T.MAX_SPEED * 0.5);
    run(k, 2, input({ throttle: 1 }));
    expect(k.slowTime).toBe(0);
    expect(k.speed).toBeGreaterThan(T.MAX_SPEED * 0.8);
  });

  it('applyBoost : non cumulable (max), externalSpeedMult agit sur vmax', () => {
    const k = bigKart();
    k.applyBoost(1, 1.3);
    k.applyBoost(0.5, 1.45);
    expect(k.boostTime).toBe(1);
    expect(k.boostMult).toBe(1.45);
    expect(k.boosting).toBe(true);
    const b = bigKart();
    b.externalSpeedMult = 1.06;
    run(b, 10, input({ throttle: 1 }));
    expect(b.speed).toBeGreaterThan(T.MAX_SPEED * 1.04);
  });

  it('applyBoost ignoreOffroad (49.3 Turbo) : vmax hors-piste non réduite', () => {
    const tr = ringTrack(5000, 1e5);
    tr.sampleGround = (() => {
      const hit = { height: 0, normal: new Vector3(0, 1, 0), surface: 'offroad' as const };
      return () => hit;
    })();
    const a = new Kart(tr);
    const b = new Kart(tr);
    run(a, 3, input({ throttle: 1 }));
    run(b, 3, input({ throttle: 1 }));
    a.applyBoost(2, 1.35, { ignoreOffroad: true });
    b.applyBoost(2, 1.35);
    run(a, 1.5, input({ throttle: 1 }));
    run(b, 1.5, input({ throttle: 1 }));
    expect(a.speed).toBeGreaterThan(T.MAX_SPEED * 1.3);
    expect(b.speed).toBeLessThan(T.MAX_SPEED * 1.2);
  });

  it('push et applyGripMult', () => {
    const k = bigKart();
    k.push(new Vector3(3, 5, 0));
    expect(k.velocity.x).toBe(3);
    expect(k.velocity.y).toBe(0);
    k.applyGripMult(1, 0.4);
    expect(k.gripMult).toBe(0.4);
    run(k, 1.1, input());
    expect(k.gripMult).toBe(1);
  });

  it('surface : GroundHit.speedMult / grip appliqués', () => {
    const tr = ringTrack(5000, 1e5);
    const hit = { height: 0, normal: new Vector3(0, 1, 0), surface: 'water' as const, speedMult: 0.75, grip: 0.7 };
    tr.sampleGround = () => hit;
    const k = new Kart(tr);
    run(k, 8, input({ throttle: 1 }));
    expect(k.speed).toBeCloseTo(T.MAX_SPEED * 0.75, 0);
  });

  it('respawn automatique : bloqué contre un mur 3 s', () => {
    const k = new Kart(ringTrack(200, 6));
    k.yaw = k.prevYaw = Math.PI / 2 + Math.PI / 2; // nez vers l'extérieur
    let guard = 0;
    while (k.respawnCount === 0 && guard++ < 120 * 6) k.step(T.FIXED_DT, input({ brake: 0 }));
    // immobile mais pas contre un mur → aucun respawn
    expect(k.respawnCount).toBe(0);
    k.position.set(0, 0, 200 + 6);
    guard = 0;
    while (k.respawnCount === 0 && guard++ < 120 * 6) k.step(T.FIXED_DT, input());
    expect(k.respawnCount).toBe(1);
    expect(guard / 120).toBeGreaterThan(2.9);
  });

  it('respawn automatique : chute hors du monde', () => {
    const tr = ringTrack(200, 6);
    tr.sampleGround = (x, z) => (Math.abs(Math.hypot(x, z) - 200) < 3 ? { height: 0, normal: new Vector3(0, 1, 0), surface: 'road' } : null);
    const k = new Kart(tr);
    k.position.set(0, 0, 204); // dans les murs (6 m) mais au-dessus du vide
    let guard = 0;
    while (k.respawnCount === 0 && guard++ < 120 * 3) k.step(T.FIXED_DT, input());
    expect(k.respawnCount).toBe(1);
    expect(guard / 120).toBeLessThan(1.2);
  });
});

describe('Drift (retour playtest v0.1)', () => {
  it('courbe R ≈ 35 m à vitesse de course : violet en < 2.5 s, cap tourné < 150°', () => {
    const R = 35;
    const tr = ringTrack(R, 1e3);
    const k = new Kart(tr);
    // place sur la ligne à t = 0, face au sens de course (+X), à 26 m/s
    k.reset(new Vector3(0, 0, R), Math.PI / 2);
    k.velocity.set(26, 0, 0);
    // la courbe tourne vers la gauche (lacet croissant) → drift à gauche (steer < 0)
    const dir = -1;
    const yaw0 = k.yaw;
    let totalYaw = 0;
    let prevYaw = k.yaw;
    let t = 0;
    let reachedAt = -1;
    let maxLat = 0;
    while (t < 4 && reachedAt < 0) {
      let steer = dir;
      if (k.drifting) {
        const p = tr.project(k.position);
        const v = Math.max(1, k.speed);
        // lacet voulu : suivre la courbe + correction de l'écart latéral (lateral > 0 = extérieur)
        const want = v / R + 0.08 * p.lateral;
        const inward = Math.max(-1, Math.min(1, (want - k.driftBase) / k.driftRange));
        steer = inward * k.driftDir;
        maxLat = Math.max(maxLat, Math.abs(p.lateral));
      }
      k.step(T.FIXED_DT, input({ throttle: 1, drift: true, steer }));
      let d = k.yaw - prevYaw;
      if (d > Math.PI) d -= 2 * Math.PI;
      if (d < -Math.PI) d += 2 * Math.PI;
      totalYaw += d;
      prevYaw = k.yaw;
      t += T.FIXED_DT;
      if (k.driftLevel === 3) reachedAt = t;
    }
    expect(k.drifting).toBe(true);
    expect(reachedAt).toBeGreaterThan(0);
    expect(reachedAt).toBeLessThan(2.5);
    expect(Math.abs(totalYaw)).toBeLessThan((150 * Math.PI) / 180);
    expect(maxLat).toBeLessThan(6); // le drift suit la courbe
    void yaw0;
  });

  it('braquer vers l’extérieur charge encore (≥ ×0.7 du neutre)', () => {
    const k = new Kart(ringTrack(5000, 1e5));
    run(k, 5, input({ throttle: 1 }));
    run(k, 0.25, input({ throttle: 1, drift: true, steer: 1 }));
    expect(k.drifting).toBe(true);
    const c0 = k.driftCharge;
    run(k, 1, input({ throttle: 1, drift: true, steer: -1 }));
    expect((k.driftCharge - c0) / 1).toBeGreaterThanOrEqual(0.7 - 1e-6);
  });
});
