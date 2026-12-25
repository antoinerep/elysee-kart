import { describe, expect, it } from 'vitest';
import {
  GYRO_DEADZONE_DEG,
  GYRO_EXPO,
  GYRO_MAX_DEG,
  GYRO_SENS_DEFAULT,
  GYRO_SENS_STEPS,
  JOYSTICK_DEADZONE,
  JOYSTICK_EXPO,
  JOYSTICK_RADIUS,
  STEER_EXPO_MAX,
  STEER_EXPO_MIN,
  STEER_SENS_DEFAULT,
  STEER_SENS_STEPS,
  TOUCH_STEER_RETURN_RATE,
  TOUCH_STEER_RISE_RATE,
} from '../../src/mobile/config';
import { joystickToSteer, slewSteer, steerExpo, tiltToSteer } from '../../src/mobile/touchMath';
import { DRIFT_STEER_THRESHOLD } from '../../src/physics/tuning';
import { nextSens, snapSens } from '../../src/mobile/TouchControls';

const R = JOYSTICK_RADIUS;
const DZ = JOYSTICK_DEADZONE;
const expoAt = (sens: number): number => steerExpo(JOYSTICK_EXPO, sens, STEER_EXPO_MIN, STEER_EXPO_MAX);
const stick = (dx: number, sens = STEER_SENS_DEFAULT): number => joystickToSteer(dx, R, DZ, expoAt(sens));

describe('direction tactile : valeurs', () => {
  it('zone morte ≈ 12 %, courbe x^2,3–2,7 par défaut, plus douce que les anciennes (1,35 puis 1,7)', () => {
    expect(DZ).toBeGreaterThanOrEqual(0.1);
    expect(DZ).toBeLessThanOrEqual(0.14);
    expect(expoAt(STEER_SENS_DEFAULT)).toBeGreaterThanOrEqual(2.3);
    expect(expoAt(STEER_SENS_DEFAULT)).toBeLessThanOrEqual(2.7);
    expect(expoAt(STEER_SENS_DEFAULT)).toBeGreaterThan(1.7);
    // L’ancien réglage reste accessible, au plus vif de l’échelle.
    expect(expoAt(1.5)).toBeCloseTo(1.7, 1);
    expect(STEER_SENS_STEPS[0]).toBe(0.5);
    expect(STEER_SENS_STEPS[STEER_SENS_STEPS.length - 1]).toBe(1.5);
  });
  it('gyroscope : braquage max vers 30–35°', () => {
    expect(GYRO_MAX_DEG / GYRO_SENS_DEFAULT).toBeGreaterThanOrEqual(30);
    expect(GYRO_MAX_DEG / GYRO_SENS_DEFAULT).toBeLessThanOrEqual(35);
    expect(GYRO_SENS_STEPS).toContain(GYRO_SENS_DEFAULT);
  });
});

describe('direction tactile : courbe', () => {
  it('zone morte : 0 jusqu’à 12 % du rayon, quelle que soit la sensibilité', () => {
    for (const s of STEER_SENS_STEPS) {
      expect(stick(0, s)).toBe(0);
      expect(stick(R * DZ, s)).toBe(0);
      expect(stick(-R * DZ * 0.9, s)).toBe(0);
      expect(Math.abs(stick(R * DZ + 0.5, s))).toBeLessThan(0.02); // continu en sortie de zone morte
    }
  });
  it('monotone, symétrique, plein braquage seulement en fin de course', () => {
    for (const s of STEER_SENS_STEPS) {
      let prev = 0;
      for (let dx = 0; dx <= R * 1.5; dx += 2) {
        const v = stick(dx, s);
        expect(v).toBeGreaterThanOrEqual(prev);
        expect(stick(-dx, s)).toBeCloseTo(-v, 10);
        if (dx < R * 0.95) expect(v).toBeLessThan(1);
        prev = v;
      }
      expect(stick(R, s)).toBe(1);
      expect(stick(-R * 3, s)).toBe(-1);
    }
  });
  it('petit mouvement = petit braquage ; braquage fort seulement près du bord', () => {
    expect(stick(R * 0.25)).toBeLessThan(0.02);
    expect(stick(R * 0.5)).toBeGreaterThan(0.08); // pas de grande zone morte de fait
    expect(stick(R * 0.5)).toBeLessThan(0.15);
    expect(stick(R * 0.75)).toBeLessThan(0.5);
    expect(stick(R * 0.9)).toBeLessThan(0.8);
  });
  it('au moins deux fois moins de braquage qu’avant (expo 1,7) jusqu’à mi-course', () => {
    for (let dx = R * DZ + 1; dx <= R * 0.5; dx += 2) expect(stick(dx)).toBeLessThan(0.52 * joystickToSteer(dx, R, DZ, 1.7));
  });
  it('le drift se déclenche avant le bord, à toutes les sensibilités (|steer| > DRIFT_STEER_THRESHOLD)', () => {
    for (const s of STEER_SENS_STEPS) expect(stick(R * 0.8, s)).toBeGreaterThan(DRIFT_STEER_THRESHOLD);
    expect(stick(R * 0.68)).toBeGreaterThan(DRIFT_STEER_THRESHOLD);
  });
  it('la sensibilité ordonne la réponse : plus forte ⇒ plus de braquage au même déplacement', () => {
    const dx = R * 0.5;
    for (let i = 1; i < STEER_SENS_STEPS.length; i++) {
      expect(stick(dx, STEER_SENS_STEPS[i])).toBeGreaterThan(stick(dx, STEER_SENS_STEPS[i - 1]));
    }
  });
  it('exposant borné', () => {
    expect(steerExpo(1.7, 10, 1, 3)).toBe(1);
    expect(steerExpo(1.7, 0.1, 1, 3)).toBe(3);
    expect(steerExpo(1.7, 0, 1, 3)).toBe(3);
  });
});

describe('direction tactile : montée limitée', () => {
  const dt = 1 / 60;
  it('0 → plein braquage progressif (pas de saut), atteint exactement la cible', () => {
    let s = 0;
    s = slewSteer(s, 1, dt, TOUCH_STEER_RISE_RATE, TOUCH_STEER_RETURN_RATE);
    expect(s).toBeCloseTo(TOUCH_STEER_RISE_RATE * dt, 10);
    let t = dt;
    while (s < 1 && t < 5) {
      const n = slewSteer(s, 1, dt, TOUCH_STEER_RISE_RATE, TOUCH_STEER_RETURN_RATE);
      expect(n - s).toBeLessThanOrEqual(TOUCH_STEER_RISE_RATE * dt + 1e-12);
      s = n;
      t += dt;
    }
    expect(s).toBe(1);
    expect(t).toBeGreaterThan(0.2); // pas instantané
    expect(t).toBeLessThan(0.5); // mais réactif
  });
  it('retour au centre plus rapide que la montée, sans dépasser 0', () => {
    let s = 1;
    let t = 0;
    while (s !== 0 && t < 5) {
      s = slewSteer(s, 0, dt, TOUCH_STEER_RISE_RATE, TOUCH_STEER_RETURN_RATE);
      expect(s).toBeGreaterThanOrEqual(0);
      t += dt;
    }
    expect(s).toBe(0);
    expect(t).toBeLessThan(1 / TOUCH_STEER_RISE_RATE);
  });
  it('contre-braquage : retour rapide jusqu’à 0 puis montée limitée de l’autre côté', () => {
    let s = slewSteer(0.05, -1, dt, TOUCH_STEER_RISE_RATE, TOUCH_STEER_RETURN_RATE);
    expect(s).toBe(0);
    s = slewSteer(s, -1, dt, TOUCH_STEER_RISE_RATE, TOUCH_STEER_RETURN_RATE);
    expect(s).toBeCloseTo(-TOUCH_STEER_RISE_RATE * dt, 10);
  });
  it('drift : ouvrir/serrer finement (petites variations suivies sans palier)', () => {
    const a = slewSteer(0.6, 0.9, dt, TOUCH_STEER_RISE_RATE, TOUCH_STEER_RETURN_RATE);
    expect(a).toBeCloseTo(0.6 + TOUCH_STEER_RISE_RATE * dt, 10);
    expect(slewSteer(0.6, 0.55, dt, TOUCH_STEER_RISE_RATE, TOUCH_STEER_RETURN_RATE)).toBeCloseTo(0.55, 10);
    // la courbe donne ~1 % de braquage par pixel autour de la mi-course : dosage fin
    const d = stick(R * 0.6 + 1) - stick(R * 0.6);
    expect(d).toBeGreaterThan(0);
    expect(d).toBeLessThan(0.02);
  });
});

describe('gyroscope : courbe', () => {
  it('doux au centre : au plus 22 % de braquage à mi-inclinaison', () => {
    const v = tiltToSteer(GYRO_MAX_DEG / 2, GYRO_MAX_DEG, GYRO_DEADZONE_DEG, GYRO_EXPO);
    expect(v).toBeGreaterThan(0.15);
    expect(v).toBeLessThan(0.22);
  });

  it('zone morte, monotone, plein braquage à l’angle max, plus doux au centre que linéaire', () => {
    expect(tiltToSteer(GYRO_DEADZONE_DEG, GYRO_MAX_DEG, GYRO_DEADZONE_DEG, GYRO_EXPO)).toBe(0);
    expect(tiltToSteer(GYRO_MAX_DEG, GYRO_MAX_DEG, GYRO_DEADZONE_DEG, GYRO_EXPO)).toBe(1);
    expect(tiltToSteer(-90, GYRO_MAX_DEG, GYRO_DEADZONE_DEG, GYRO_EXPO)).toBe(-1);
    let prev = 0;
    for (let a = 0; a <= 45; a += 0.5) {
      const v = tiltToSteer(a, GYRO_MAX_DEG, GYRO_DEADZONE_DEG, GYRO_EXPO);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
    expect(tiltToSteer(10, GYRO_MAX_DEG, GYRO_DEADZONE_DEG, GYRO_EXPO)).toBeLessThan(tiltToSteer(10, GYRO_MAX_DEG, GYRO_DEADZONE_DEG));
  });
});

describe('préférences de sensibilité', () => {
  it('valeurs sauvegardées ramenées sur un pas, défaut si invalides ; cycle des pas', () => {
    expect(snapSens(0.8, STEER_SENS_STEPS, 1)).toBe(0.75);
    expect(snapSens('x', STEER_SENS_STEPS, 1)).toBe(1);
    expect(snapSens(Number.NaN, STEER_SENS_STEPS, 1)).toBe(1);
    expect(snapSens(9, STEER_SENS_STEPS, 1)).toBe(1.5);
    expect(nextSens(1, STEER_SENS_STEPS)).toBe(1.25);
    expect(nextSens(1.5, STEER_SENS_STEPS)).toBe(0.5);
  });
});
