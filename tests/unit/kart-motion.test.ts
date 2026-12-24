import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { KartMotion, Spring, type MotionSource } from '../../src/render/KartMotion';
import { KartModel, type KartVisualState } from '../../src/render/KartModel';
import { SEAT } from '../../src/render/characters/driver';
import { CHARACTERS } from '../../src/data/characters';
import { randomCustomDriver } from '../../src/custom/model';
import { registerCustomDrivers } from '../../src/custom/store';
import { Kart } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';

type State = { -readonly [K in keyof KartVisualState]: KartVisualState[K] };
const state = (o: Partial<State> = {}): State => ({
  visualUp: new THREE.Vector3(0, 1, 0), driftVisualYaw: 0, spinAngle: 0, wobbleTime: 0, slipTime: 0, trickProgress: 0, trickActive: false,
  trickKind: 'spin', wheelSpin: 0, steer: 0, drifting: false, driftDir: 0, speed: 0, hitCount: 0, yaw: 0, grounded: true, gliding: false,
  boostTime: 0, bumpCount: 0, spinoutTime: 0, ...o,
});
let seed = 11;
const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
const parts = (m: KartMotion): Spring[] => [m.roll, m.pitch, m.heave, m.lean, m.nod, m.hop];
const LIMITS = [
  [-T.MOTION_ROLL_LIMIT, T.MOTION_ROLL_LIMIT],
  [-T.MOTION_PITCH_UP_LIMIT, T.MOTION_PITCH_DOWN_LIMIT],
  [-T.MOTION_HEAVE_DOWN_LIMIT, T.MOTION_HEAVE_UP_LIMIT],
  [-T.MOTION_LEAN_LIMIT, T.MOTION_LEAN_LIMIT],
  [-T.MOTION_NOD_LIMIT, T.MOTION_NOD_LIMIT],
  [0, T.MOTION_HOP_LIMIT],
];

/** Conduit `m` pendant `time` s : le kart avance selon son cap, `f` modifie l'état à chaque image. */
function drive(m: KartMotion, k: State, time: number, f: (t: number, pos: THREE.Vector3) => void = () => undefined, dt = 1 / 60, pos = new THREE.Vector3(), seen?: (t: number) => void): THREE.Vector3 {
  for (let t = dt; t <= time + 1e-9; t += dt) {
    f(t, pos);
    pos.x += Math.sin(k.yaw) * k.speed * dt;
    pos.z += Math.cos(k.yaw) * k.speed * dt;
    m.update(k as MotionSource, pos, k.yaw, dt);
    seen?.(t);
  }
  return pos;
}

/** Tombe de `h` m puis roule. */
function land(m: KartMotion, h: number, dt = 1 / 60, seen?: (t: number) => void): void {
  const k = state({ speed: 20 });
  const pos = drive(m, k, 0.5, undefined, dt);
  k.grounded = false;
  pos.y = h;
  let v = 0;
  drive(m, k, Math.sqrt((2 * h) / T.GRAVITY) - dt, (_, p) => void (p.y = Math.max(0, p.y - (v += T.GRAVITY * dt) * dt)), dt, pos);
  pos.y = 0;
  k.grounded = true;
  drive(m, k, 1.5, undefined, dt, pos, seen);
}

afterEach(() => void (KartMotion.calm = false));

describe('ressorts du kart et du pilote', () => {
  it('bornés et finis avec des entrées quelconques, à toute cadence', () => {
    for (const weight of [1, 3, 5])
      for (const dt of [1 / 144, 1 / 60, 1 / 30, 0.1, 0.4, 0]) {
        const m = new KartMotion(weight);
        const k = state();
        const pos = new THREE.Vector3();
        for (let i = 0; i < 1500; i++) {
          if (rnd() < 0.2) Object.assign(k, { speed: rnd() * 80 - 20, drifting: rnd() < 0.5, driftDir: rnd() < 0.5 ? 1 : -1, grounded: rnd() < 0.6, boostTime: rnd() * 2, spinoutTime: rnd() < 0.2 ? 1 : 0, trickActive: rnd() < 0.3 });
          if (rnd() < 0.05) k.hitCount++;
          pos.y += (rnd() - 0.5) * 3;
          m.update(k, pos, (rnd() - 0.5) * 6.28, dt);
          parts(m).forEach((s, j) => {
            expect(s.x).toBeGreaterThanOrEqual(LIMITS[j][0]);
            expect(s.x).toBeLessThanOrEqual(LIMITS[j][1]);
            expect(Number.isFinite(s.v)).toBe(true);
          });
        }
      }
  });

  it('revient au repos après un virage et un choc, sans trembler', () => {
    const m = new KartMotion(1);
    const k = state({ speed: 25 });
    const pos = drive(m, k, 1, () => void (k.yaw += 0.025));
    k.hitCount++;
    drive(m, k, 1.6, undefined, 1 / 60, pos);
    for (const s of parts(m)) expect(Math.abs(s.x)).toBeLessThan(0.002);
    // En ligne droite, une cadence irrégulière ne se voit pas.
    for (let i = 0; i < 200; i++) {
      const dt = 0.008 + rnd() * 0.02;
      k.speed += dt * 2;
      pos.z += k.speed * dt;
      m.update(k, pos, k.yaw, dt);
      expect(Math.abs(m.roll.x)).toBeLessThan(0.002);
      expect(Math.abs(m.pitch.x)).toBeLessThan(0.012);
    }
  });

  it('caisse vers l’extérieur, pilote vers l’intérieur ; plonge au freinage, se cabre au turbo', () => {
    const left = new KartMotion(3);
    const k = state({ speed: 25 });
    drive(left, k, 1, () => void (k.yaw += 0.02));
    expect(left.roll.x).toBeGreaterThan(0.04);
    expect(left.lean.x).toBeLessThan(-0.08);
    const drift = new KartMotion(3);
    const d = state({ speed: 25, drifting: true, driftDir: 1 });
    drive(drift, d, 1, () => void (d.yaw -= 0.02));
    expect(drift.roll.x).toBeLessThan(-left.roll.x - 0.02);
    const brake = new KartMotion(3);
    const b = state({ speed: 28 });
    drive(brake, b, 0.4, () => void (b.speed -= T.BRAKE_DECEL / 60));
    expect(brake.pitch.x).toBeGreaterThan(0.03);
    const boost = new KartMotion(3);
    const o = state({ speed: 28 });
    let min = 0;
    drive(boost, o, 0.6, (t) => void (o.boostTime = t > 0.1 ? 1.1 - t : 0), 1 / 60, undefined, () => void (min = Math.min(min, boost.pitch.x)));
    expect(min).toBeLessThan(-0.05);
  });

  it('atterrissage : s’écrase puis rebondit une seule fois, même hauteur à 30 et 144 images par seconde', () => {
    const depth: number[] = [];
    for (const dt of [1 / 30, 1 / 144]) {
      const m = new KartMotion(3);
      const xs: number[] = [];
      land(m, 3, dt, () => xs.push(m.heave.x));
      depth.push(Math.min(...xs));
      expect(Math.min(...xs)).toBeLessThan(-0.05);
      // Bosses visibles (plus de 4 mm) au-dessus du repos après l'écrasement.
      const after = xs.slice(xs.indexOf(Math.min(...xs)));
      let bumps = 0;
      for (let i = 1; i < after.length; i++) if (after[i] > 0.004 && after[i - 1] <= 0.004) bumps++;
      expect(bumps).toBe(1);
      expect(Math.abs(xs[xs.length - 1])).toBeLessThan(0.002);
    }
    expect(depth[0] / depth[1]).toBeGreaterThan(0.75);
    expect(depth[0] / depth[1]).toBeLessThan(1.33);
  });

  it('léger plus ample que lourd ; mouvements réduits : moins du quart', () => {
    const worst = (weight: number): number => {
      const m = new KartMotion(weight);
      let x = 0;
      land(m, 3, 1 / 120, () => void (x = Math.max(x, -m.heave.x)));
      return x;
    };
    const [light, heavy] = [worst(1), worst(5)];
    expect(light).toBeGreaterThan(heavy * 1.05);
    KartMotion.calm = true;
    expect(worst(1)).toBeLessThan(light * 0.25);
  });

  it('kart lointain ou qualité réduite : roulis seul ; réapparition : aucun à-coup', () => {
    const m = new KartMotion(3);
    m.simple = true;
    const k = state({ speed: 25 });
    const pos = drive(m, k, 1, () => void ((k.yaw += 0.02), (k.hitCount += 1)));
    expect(m.roll.x).toBeGreaterThan(0.04);
    for (const s of parts(m).slice(1)) expect(s.x).toBe(0);
    m.simple = false;
    pos.set(200, 40, 0);
    Object.assign(k, { speed: 0, yaw: 2 });
    drive(m, k, 0.5, undefined, 1 / 60, pos);
    for (const s of parts(m)) expect(Math.abs(s.x)).toBeLessThan(1e-6);
  });

  it('figure réussie : le pilote se réjouit ; ratée : non', () => {
    for (const ok of [true, false]) {
      const m = new KartMotion(3);
      const k = state({ speed: 20 });
      const pos = drive(m, k, 0.2);
      Object.assign(k, { grounded: false, trickActive: true });
      drive(m, k, 0.4, undefined, 1 / 60, pos);
      if (ok) {
        k.trickActive = false;
        drive(m, k, 0.1, undefined, 1 / 60, pos);
      }
      Object.assign(k, { grounded: true, trickActive: false });
      drive(m, k, 0.4, undefined, 1 / 60, pos);
      expect(m.cheering).toBe(ok);
    }
  });
});

describe('pose des modèles', () => {
  it('38 pilotes et karts de l’Atelier : caisse au-dessus de la route, roues posées, pilote sur son siège', () => {
    const customs = registerCustomDrivers(Array.from({ length: 5 }, (_, i) => ({ ...randomCustomDriver(rnd, `perso-1000000${i}`), chassis: i })));
    const v = new THREE.Vector3();
    for (const c of new Set([...CHARACTERS, ...customs])) {
      const m = new KartModel(c);
      const body = m.bodyParts[0];
      const pos = body.geometry.getAttribute('position');
      const lowest = (): number => {
        m.root.updateMatrixWorld(true);
        let y = Infinity;
        for (let i = 0; i < pos.count; i++) y = Math.min(y, v.fromBufferAttribute(pos, i).applyMatrix4(body.matrixWorld).y);
        return y;
      };
      m.update(state(), new THREE.Vector3(), 0, 1 / 60);
      const rest = lowest();
      const wheel = m.wheelParts[0].getWorldPosition(new THREE.Vector3()).y;
      for (const [roll, pitch] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [0, 1], [0, -1]]) {
        m.motion.roll.x = roll * T.MOTION_ROLL_LIMIT;
        m.motion.pitch.x = pitch > 0 ? T.MOTION_PITCH_DOWN_LIMIT : -T.MOTION_PITCH_UP_LIMIT;
        m.motion.heave.x = -T.MOTION_HEAVE_DOWN_LIMIT;
        m.update(state(), new THREE.Vector3(), 0, 0);
        expect(lowest(), c.id).toBeGreaterThan(Math.min(rest, T.MOTION_CLEARANCE) - 0.02);
        expect(m.wheelParts[0].getWorldPosition(v).y, c.id).toBeCloseTo(wheel, 6);
        expect(m.root.getObjectByName('driver')!.position.y).toBeGreaterThanOrEqual(SEAT.y);
      }
      m.dispose();
    }
  });
});

describe('kart conduit ailleurs (en ligne)', () => {
  it('volant, roues, drift et pente déduits de la position reçue', () => {
    const k = Object.assign(Object.create(Kart.prototype), {
      yaw: 0, prevYaw: 0, speed: 20, steer: 0, driftVisualYaw: 0, wheelSpin: 0, trickTime: 0, trickActive: false, grounded: true, drift: 'none', driftDir: -1,
      position: new THREE.Vector3(), prevPosition: new THREE.Vector3(), visualUp: new THREE.Vector3(0, 1, 0),
    }) as Kart;
    for (let i = 0; i < 60; i++) {
      k.prevYaw = k.yaw;
      k.yaw += T.TURN_RATE_HIGH / 2 / 120;
      k.prevPosition.copy(k.position);
      k.position.add(new THREE.Vector3(Math.sin(k.yaw), 0.2, Math.cos(k.yaw)).multiplyScalar(k.speed / 120));
      k.stepRemoteVisual(1 / 120);
    }
    expect(k.steer).toBeCloseTo(-0.5, 1);
    expect(k.wheelSpin).not.toBe(0);
    expect(k.visualUp.z).toBeLessThan(-0.12); // montée : nez en haut
    k.drift = 'drifting';
    for (let i = 0; i < 60; i++) k.stepRemoteVisual(1 / 120);
    expect(k.driftVisualYaw).toBeCloseTo(T.DRIFT_VISUAL_ANGLE, 1);
  });
});
