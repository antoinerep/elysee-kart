/** Sensation de turbo : force graduée, champ de vision, recul, lignes de vitesse, mouvements réduits, qualité. */
import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SpeedLines, boostLevel } from '../../src/fx/SpeedLines';
import { CameraRig } from '../../src/render/CameraRig';
import { GraphicsQuality, ONLINE_LEVELS } from '../../src/render/Quality';
import * as T from '../../src/physics/tuning';

const DT = 1 / 60;
afterEach(() => {
  CameraRig.calm = false;
});

/** Kart en ligne droite : `cruise` s sans turbo, puis turbo, puis retour. Vitesse suivant BOOST_ACCEL / OVERSPEED. */
function drive(duration: number, mult: number, cruise = 4, after = 4) {
  const vmax = 28;
  const kart = {
    speed: cruise > 0 ? vmax : 0, vmax, boostTime: 0, boostMult: 1, slipstreamActive: false, drifting: false, driftDir: 0, airborne: false, airTime: 0,
    gliding: false, wallHitCount: 0, landingCount: 0, trickFailCount: 0, hitCount: 0, bumpCount: 0,
  };
  const rig = new CameraRig(16 / 9);
  const pos = new THREE.Vector3();
  const fov: number[] = [];
  const lines: number[] = [];
  const dist: number[] = [];
  const step = (): void => {
    const target = kart.boostTime > 0 ? vmax * mult : vmax;
    kart.speed = kart.speed < target ? Math.min(target, kart.speed + T.BOOST_ACCEL * DT) : Math.max(target, kart.speed - 12 * DT);
    kart.boostTime = Math.max(0, kart.boostTime - DT);
    if (kart.boostTime === 0) kart.boostMult = 1;
    rig.update(DT, kart as never, pos, 0); // kart immobile à l'écran : la distance ne montre que le recul voulu
    fov.push(rig.camera.fov);
    lines.push(rig.lines);
    dist.push(rig.camera.position.distanceTo(pos));
  };
  for (let t = 0; t < cruise; t += DT) step();
  const start = fov.length;
  kart.boostTime = duration;
  kart.boostMult = mult;
  for (let t = 0; t < duration + after; t += DT) step();
  return { fov, lines, dist, start, end: start + Math.ceil(duration / DT) };
}

describe('sensation de turbo', () => {
  it('force : rien pour une pièce, puis croissante du mini-turbo bleu au violet', () => {
    const lv = [1, 2, 3].map((l) => boostLevel(1, T.MINITURBO_MULT[l]));
    expect(boostLevel(1, T.COIN_PICKUP_BOOST_MULT)).toBe(0);
    expect(boostLevel(0, 1.4)).toBe(0);
    expect(boostLevel(1, T.SLIPSTREAM_BOOST_MULT)).toBeLessThan(T.SPEEDLINES_MIN_LEVEL);
    expect(lv[1] - lv[0]).toBeGreaterThan(0.2);
    expect(lv[2] - lv[1]).toBeGreaterThan(0.2);
    expect(lv[2]).toBe(1);
    expect(boostLevel(1, 1.5)).toBe(1);
  });

  it('champ : gradué, jamais plus de 10° au-dessus de la croisière, ouverture vive et retour doux', () => {
    const peak = [1, 2, 3].map((l) => {
      const r = drive(T.MINITURBO_DURATION[l], T.MINITURBO_MULT[l]);
      const base = r.fov[r.start - 1];
      return Math.max(...r.fov) - base;
    });
    expect(peak[0]).toBeGreaterThan(2);
    expect(peak[1]).toBeGreaterThan(peak[0] + 0.8);
    expect(peak[2]).toBeGreaterThan(peak[1] + 0.8);
    expect(peak[2]).toBeLessThan(10);
    const v = drive(1.6, 1.4);
    const base = v.fov[v.start - 1];
    const half = base + (Math.max(...v.fov) - base) / 2;
    const up = v.fov.findIndex((f, i) => i >= v.start && f >= half) - v.start;
    const down = v.fov.findIndex((f, i) => i >= v.end && f <= half) - v.end;
    expect(up * DT).toBeLessThan(0.2);
    expect(down).toBeGreaterThan(up);
    expect(v.fov[v.fov.length - 1]).toBeCloseTo(base, 1);
  });

  it('départ turbo à l’arrêt et mini-turbo : moins de 10° en un quart de seconde', () => {
    for (const r of [drive(T.START_BOOST_DURATION, T.START_BOOST_MULT, 0), drive(1.6, 1.4), drive(2, 1.5, 0)]) {
      for (let i = 15; i < r.fov.length; i++) expect(Math.abs(r.fov[i] - r.fov[i - 15])).toBeLessThan(10);
    }
  });

  it('lignes : apparition sans saut, éteintes avec le turbo ; léger recul', () => {
    const r = drive(1.6, 1.4);
    expect(Math.max(...r.lines.slice(0, r.start))).toBe(0);
    expect(Math.max(...r.lines)).toBeGreaterThan(0.95);
    expect(Math.max(...r.lines.slice(r.end))).toBe(0);
    for (let i = 1; i < r.lines.length; i++) expect(Math.abs(r.lines[i] - r.lines[i - 1])).toBeLessThan(0.25);
    const back = Math.max(...r.dist) - r.dist[r.start - 1];
    expect(back).toBeGreaterThan(0.2);
    expect(back).toBeLessThanOrEqual(T.CAMERA_BOOST_EXTRA_DISTANCE + 0.01);
  });

  it('mouvements réduits : ni lignes ni recul, champ identique à l’ancien réglage', () => {
    CameraRig.calm = true;
    const r = drive(1.6, 1.4);
    expect(Math.max(...r.lines)).toBe(0);
    expect(Math.max(...r.dist) - r.dist[r.start - 1]).toBeLessThan(1e-6);
    // ancienne formule : un seul lissage (4 par s) vers 90° pendant le turbo
    let old = r.fov[r.start - 1];
    let speed = 28;
    for (let i = r.start; i < r.end - 1; i++) {
      speed = Math.min(28 * 1.4, speed + T.BOOST_ACCEL * DT);
      const goal = Math.min(90, 70 + 15 * Math.min(1, (speed / 28 - 0.3) / 0.95) + 6);
      old = goal + (old - goal) * Math.exp(-4 * DT);
      expect(Math.abs(r.fov[i] - old)).toBeLessThan(0.05);
    }
  });

  it('un appel d’affichage en turbo, aucun sinon', () => {
    const s = new SpeedLines();
    expect(s.mesh.visible).toBe(false);
    s.show(0.4, 1.7);
    expect(s.mesh.visible).toBe(true);
    s.show(0, 1.7);
    expect(s.mesh.visible).toBe(false);
    expect(T.SPEEDLINES_CLEAR).toBeGreaterThan(1 / 3);
    expect(T.SPEEDLINES_RATE).toBeLessThan(2);
  });

  it('coupées en qualité Basse, en économie de batterie et en mode Fluide', () => {
    const make = (preset: 'auto' | 'low'): GraphicsQuality =>
      new GraphicsQuality(
        {
          renderer: { setPixelRatio() {}, getPixelRatio: () => 1, shadowMap: { enabled: true, needsUpdate: false }, info: { programs: [] } } as never,
          scene: new THREE.Scene(),
          sun: new THREE.DirectionalLight(),
          particles: { densityScale: 1 },
          onLodScale: () => {},
        } as never,
        preset,
      );
    expect(make('low').speedLines).toBe(false);
    const q = make('auto');
    expect(q.speedLines).toBe(true);
    q.setEco(true, false);
    expect(q.speedLines).toBe(false);
    q.setEco(false, false);
    q.setOnline(true);
    expect(q.speedLines).toBe(true);
    q.dyn.reset(ONLINE_LEVELS.findIndex((l) => l.fluid));
    expect(q.speedLines).toBe(false);
  });
});
