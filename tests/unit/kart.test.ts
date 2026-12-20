import { describe, expect, it } from 'vitest';
import { CatmullRomCurve3, Group, Vector3 } from 'three';
import type { GroundHit, KartInput, TrackData, TrackProjection } from '../../src/core/types';
import { Kart } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';

const LENGTH = 2000;
const RAMP_START = 150;
const RAMP_END = 154;

/** Piste plate infinie le long de +Z ; tremplin (surface 'ramp') entre z=150 et 154. */
function flatTrack(wallHalfWidth = 10): TrackData {
  const hit: GroundHit = { height: 0, normal: new Vector3(0, 1, 0), surface: 'road' };
  const proj: TrackProjection = { t: 0, point: new Vector3(), tangent: new Vector3(0, 0, 1), lateral: 0 };
  return {
    name: 'flat-test',
    root: new Group(),
    centerline: new CatmullRomCurve3([new Vector3(0, 0, 0), new Vector3(0, 0, 10), new Vector3(0, 0, 20)]),
    roadHalfWidth: 8,
    wallHalfWidth,
    length: LENGTH,
    spawn: { position: new Vector3(0, 0, 0), forward: new Vector3(0, 0, 1) },
    ramps: [{ position: new Vector3(0, 0, RAMP_START), forward: new Vector3(0, 0, 1), launchUp: 12 }],
    sampleGround(_x: number, z: number) {
      hit.surface = z >= RAMP_START && z <= RAMP_END ? 'ramp' : 'road';
      return hit;
    },
    project(p: Vector3) {
      proj.point.set(0, 0, p.z);
      proj.lateral = -p.x; // droite du pilote (face à +Z) = -X
      proj.t = (((p.z % LENGTH) + LENGTH) % LENGTH) / LENGTH;
      return proj;
    },
  };
}

function input(partial: Partial<KartInput> = {}): KartInput {
  return { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false, ...partial };
}

function run(kart: Kart, seconds: number, inp: KartInput): void {
  const n = Math.round(seconds / T.FIXED_DT);
  for (let i = 0; i < n; i++) kart.step(T.FIXED_DT, inp);
}

describe('Kart — physique arcade', () => {
  it('accélère nerveusement jusqu’à ~vmax', () => {
    const kart = new Kart(flatTrack());
    run(kart, 2, input({ throttle: 1 }));
    // DESIGN §3.1 : 0→80 % en ~1.66 s
    expect(kart.speed).toBeGreaterThan(T.MAX_SPEED * 0.82);
    expect(kart.speed).toBeLessThan(T.MAX_SPEED * 0.92);
    run(kart, 4, input({ throttle: 1 }));
    expect(kart.speed).toBeGreaterThan(T.MAX_SPEED * 0.97);
    expect(kart.speed).toBeLessThanOrEqual(T.MAX_SPEED + 1e-6);
    expect(kart.speedKmh).toBeGreaterThan(115);
  });

  it('drift : charge niveau 3 (~2.7 s au neutre + hop) puis mini-turbo au relâchement', () => {
    const kart = new Kart(flatTrack(1e6));
    run(kart, 5, input({ throttle: 1 }));
    // appui drift + direction : hop puis drift à droite
    run(kart, 0.25, input({ throttle: 1, drift: true, steer: 1 }));
    expect(kart.drifting).toBe(true);
    expect(kart.driftDir).toBe(1);
    run(kart, 1.0, input({ throttle: 1, drift: true, steer: 0 }));
    expect(kart.driftLevel).toBe(1);
    run(kart, 1.95, input({ throttle: 1, drift: true, steer: 0 }));
    expect(kart.driftLevel).toBe(3);
    const turbos = kart.miniTurboCount;
    run(kart, 0.1, input({ throttle: 1, drift: false }));
    expect(kart.drifting).toBe(false);
    expect(kart.miniTurboCount).toBe(turbos + 1);
    expect(kart.lastMiniTurboLevel).toBe(3);
    expect(kart.boostTime).toBeGreaterThan(1.2);
    run(kart, 0.4, input({ throttle: 1 }));
    expect(kart.speed).toBeGreaterThan(T.MAX_SPEED * 1.05);
  });

  it('drift : braquer vers l’intérieur charge ×1.5 (violet en ~1.8 s)', () => {
    const kart = new Kart(flatTrack(1e6));
    run(kart, 5, input({ throttle: 1 }));
    run(kart, 0.25, input({ throttle: 1, drift: true, steer: -1 }));
    expect(kart.driftDir).toBe(-1);
    run(kart, 1.75, input({ throttle: 1, drift: true, steer: -1 }));
    expect(kart.driftLevel).toBe(3);
  });

  it('un choc franc contre un mur annule le drift', () => {
    const kart = new Kart(flatTrack(10));
    run(kart, 3, input({ throttle: 1 }));
    run(kart, 0.25, input({ throttle: 1, drift: true, steer: 1 }));
    expect(kart.drifting).toBe(true);
    const hits = kart.wallHitCount;
    let guard = 0;
    while (kart.wallHitCount === hits && guard++ < 1000) kart.step(T.FIXED_DT, input({ throttle: 1, drift: true, steer: 1 }));
    expect(kart.wallHitCount).toBeGreaterThan(hits);
    expect(kart.drifting).toBe(false);
    expect(kart.driftCharge).toBe(0);
  });

  it('drift sans direction : simple hop, pas de drift', () => {
    const kart = new Kart(flatTrack());
    run(kart, 4, input({ throttle: 1 }));
    run(kart, 0.05, input({ throttle: 1, drift: true }));
    expect(kart.airborne).toBe(true);
    run(kart, 0.5, input({ throttle: 1, drift: true }));
    expect(kart.airborne).toBe(false);
    expect(kart.drifting).toBe(false);
  });

  it('tremplin → en l’air ; figure + atterrissage → boost', () => {
    const kart = new Kart(flatTrack());
    run(kart, 5, input({ throttle: 1 }));
    expect(kart.position.z).toBeLessThan(RAMP_START);
    let guard = 0;
    while (!kart.airborne && guard++ < 2000) kart.step(T.FIXED_DT, input({ throttle: 1 }));
    expect(kart.airborne).toBe(true);
    expect(kart.position.z).toBeGreaterThan(RAMP_END);
    kart.step(T.FIXED_DT, input({ throttle: 1, trick: true }));
    expect(kart.trickActive).toBe(true);
    const boosts = kart.landingBoostCount;
    guard = 0;
    while (kart.airborne && guard++ < 2000) kart.step(T.FIXED_DT, input({ throttle: 1 }));
    expect(kart.airborne).toBe(false);
    expect(kart.landingBoostCount).toBe(boosts + 1);
    expect(kart.lastLandingTricks).toBe(1);
    expect(kart.lastLandingPerfect).toBe(false);
    expect(kart.boostTime).toBeGreaterThan(0.4);
    run(kart, 0.3, input({ throttle: 1 }));
    expect(kart.speed).toBeGreaterThan(T.MAX_SPEED * 1.02);
  });

  it('enchaînement : la 2e figure n’est acceptée qu’à ≥ 80 % de la 1re ; atterrissage parfait = bonus', () => {
    const kart = new Kart(flatTrack());
    run(kart, 5, input({ throttle: 1 }));
    let guard = 0;
    while (!kart.airborne && guard++ < 2000) kart.step(T.FIXED_DT, input({ throttle: 1 }));
    // air ≈ 2·12/30 = 0.8 s : figure 1 à ~0.04 s, figure 2 enchaînée → fin ≈ 0.76 s (≤ 0.15 s avant contact)
    run(kart, 0.04, input({ throttle: 1 }));
    kart.step(T.FIXED_DT, input({ throttle: 1, trick: true }));
    kart.step(T.FIXED_DT, input({ throttle: 1 }));
    kart.step(T.FIXED_DT, input({ throttle: 1, trick: true })); // trop tôt : ignorée
    while (kart.trickTime < T.TRICK_DURATION * 0.85) kart.step(T.FIXED_DT, input({ throttle: 1 }));
    kart.step(T.FIXED_DT, input({ throttle: 1, trick: true })); // dans la fenêtre : mise en file
    guard = 0;
    while (kart.airborne && guard++ < 2000) kart.step(T.FIXED_DT, input({ throttle: 1 }));
    expect(kart.trickFailCount).toBe(0);
    expect(kart.lastLandingTricks).toBe(2);
    expect(kart.lastLandingPerfect).toBe(true);
    expect(kart.lastLandingBoost).toBeCloseTo(T.LANDING_BOOST_BASE + T.LANDING_BOOST_PER_EXTRA + T.TRICK_PERFECT_BONUS, 5);
  });

  it('atterrir pendant une figure non finie → pas de boost, ralentissement', () => {
    const kart = new Kart(flatTrack());
    run(kart, 5, input({ throttle: 1 }));
    let guard = 0;
    while (!kart.airborne && guard++ < 2000) kart.step(T.FIXED_DT, input({ throttle: 1 }));
    // attendre la fin de l'ascension, puis lancer une figure trop tard
    guard = 0;
    while (kart.position.y > 0.6 || kart.verticalVel > 0) {
      kart.step(T.FIXED_DT, input({ throttle: 1 }));
      if (guard++ > 2000) break;
    }
    kart.step(T.FIXED_DT, input({ throttle: 1, trick: true }));
    expect(kart.trickActive).toBe(true);
    const fails = kart.trickFailCount;
    guard = 0;
    while (kart.airborne && guard++ < 2000) kart.step(T.FIXED_DT, input({ throttle: 1 }));
    expect(kart.trickFailCount).toBe(fails + 1);
    expect(kart.boostTime).toBe(0);
  });

  it('les murs bloquent le kart', () => {
    const kart = new Kart(flatTrack(10));
    run(kart, 3, input({ throttle: 1 }));
    const hits = kart.wallHitCount;
    run(kart, 3, input({ throttle: 1, steer: 1 }));
    run(kart, 1, input({ throttle: 1 }));
    expect(Math.abs(kart.lateral)).toBeLessThanOrEqual(10 - T.KART_RADIUS + 1e-3);
    expect(Math.abs(kart.position.x)).toBeLessThanOrEqual(10 - T.KART_RADIUS + 1e-3);
    expect(kart.wallHitCount).toBeGreaterThan(hits);
  });

  it('nez planté dans le mur : le kart se réoriente et repart le long du mur', () => {
    const kart = new Kart(flatTrack(10));
    kart.yaw = kart.prevYaw = -Math.PI / 2 + 0.05; // face au mur droit (-X)
    run(kart, 4, input({ throttle: 1 }));
    expect(Math.abs(kart.position.x)).toBeLessThanOrEqual(10 - T.KART_RADIUS + 1e-3);
    expect(kart.speed).toBeGreaterThan(10);
  });

  it('R / respawn : reposé sur la ligne centrale face au sens de course, relâché à 40 % vmax en 1.2 s', () => {
    const kart = new Kart(flatTrack());
    kart.position.set(5, 0, 40);
    kart.yaw = 2;
    kart.resetToTrack();
    expect(kart.position.x).toBeCloseTo(0);
    expect(kart.yaw).toBeCloseTo(0);
    expect(kart.speed).toBe(0);
    run(kart, 0.6, input({ throttle: 1 }));
    expect(kart.respawnTime).toBeGreaterThan(0);
    expect(kart.position.y).toBeGreaterThan(0);
    run(kart, 0.62, input());
    expect(kart.respawnTime).toBe(0);
    expect(kart.position.y).toBeCloseTo(0);
    expect(kart.speed).toBeCloseTo(T.MAX_SPEED * T.RESPAWN_SPEED_FRAC, 0);
  });
});
