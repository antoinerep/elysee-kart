/**
 * Les Marches du pouvoir — les trois balanciers dorés du palais. Position = fonction pure du temps de course
 * (`stepObstacles`) : même rythme à chaque tour et pour tous. Une boule passe d'un bord à l'autre ; pendant ce temps l'autre
 * côté est libre. Toucher la boule pousse dans le sens de son mouvement, donc vers le bord.
 * Hors du groupe `decor` : le mode Fluide ne retire jamais un danger.
 */
import * as THREE from 'three';
import type { SoftObstacle } from '../../../core/types';
import { GeometryBatch, type BuiltTrack } from '../../TrackBuilder';
import { PENDULUM, PENDULUMS, type MarchesLayout } from './layout';
import { MA } from './road';

export interface Pendulums {
  obstacles: { position: THREE.Vector3; radius: number; soft: SoftObstacle }[];
  step(raceTime: number): void;
}

/** Écart latéral (m, + à droite) du balancier `i` au temps `t`. */
export function pendulumLateral(i: number, t: number): number {
  const p = PENDULUMS[i];
  return PENDULUM.reach * Math.sin(2 * Math.PI * (t / p.period + p.phase));
}

export function buildPendulums(track: BuiltTrack, lay: MarchesLayout): Pendulums {
  const { reach, radius, length, pivot } = PENDULUM;
  const spline = track.spline;
  const C = (hex: number): THREE.Color => new THREE.Color(hex);
  const [gold, navy, white] = [C(MA.gold), C(MA.navy), C(MA.white)];
  const up = new THREE.Vector3(0, 1, 0);
  const frames = PENDULUMS.map((q) => {
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    const s = lay.sAt(q.at);
    spline.frameAt(s, p, t, r);
    return { s, p, t, r, turn: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, up, r.clone().cross(up))) };
  });

  // Portiques fixes et bandes au sol.
  const fixed = new GeometryBatch();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  for (const f of frames) {
    const w = reach + radius + 1.4;
    const put = (lat: number, y: number, sx: number, sy: number, sz: number, c: THREE.Color): void => {
      fixed.add(box, m.compose(f.p.clone().addScaledVector(f.r, lat).setY(f.p.y + y), f.turn, new THREE.Vector3(sx, sy, sz)), c);
    };
    for (const sg of [-1, 1]) {
      for (let k = 0; k < 7; k++) put(sg * w, -1 + 2.1 * k, 0.8, 2.1, 0.8, k % 2 ? white : navy);
      const inner = lay.half(f.s);
      put(sg * (inner + (w - inner) / 2), -0.9, w - inner + 0.8, 0.5, 0.8, navy);
    }
    put(0, pivot + 0.4, 2 * w + 1.6, 0.9, 1.1, navy);
    put(0, pivot + 1, 2 * w + 2, 0.3, 1.4, gold);
    // Couloir balayé : damier clair et foncé, une rangée avant, une après.
    for (const d of [-3.4, -2.6, 1.8, 2.6]) {
      const h = lay.half(f.s) - 0.6;
      const cols = 8;
      for (let k = 0; k < cols; k++) {
        const at = (ds: number, lat: number): THREE.Vector3 => {
          spline.frameAt(f.s + ds, p, t, r);
          return p.clone().addScaledVector(r, lat).setY(p.y + 0.06);
        };
        const a = -h + (2 * h * k) / cols;
        const b = a + (2 * h) / cols;
        fixed.quad(at(d, a), at(d + 0.8, a), at(d + 0.8, b), at(d, b), (k + (d === -2.6 || d === 2.6 ? 1 : 0)) % 2 ? gold : navy, up);
      }
    }
  }
  const gates = new THREE.Mesh(fixed.build(), track.materials.structure);
  gates.name = 'marches:portiques';
  gates.castShadow = true;

  // Tige et disque, suspendus à l'origine.
  const swing = new GeometryBatch();
  swing.add(box, m.compose(new THREE.Vector3(0, -length / 2, 0), new THREE.Quaternion(), new THREE.Vector3(0.28, length, 0.28)), navy);
  const face = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
  const disc = new THREE.CylinderGeometry(1, 1, 1, 20);
  for (const [rad, thick, c] of [[radius, 0.9, navy], [radius - 0.2, 1.1, gold], [0.5, 1.2, white]] as const)
    swing.add(disc, m.compose(new THREE.Vector3(0, -length, 0), face, new THREE.Vector3(rad, thick, rad)), c);
  const arms = new THREE.InstancedMesh(swing.build(), track.materials.structure, frames.length);
  arms.name = 'marches:balanciers';
  arms.castShadow = true;
  arms.frustumCulled = false;
  // Ombre ronde, à l'aplomb du disque : elle dit où il va passer.
  const shade = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x0b1024, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    frames.length,
  );
  shade.name = 'marches:ombres';
  shade.frustumCulled = false;
  track.root.add(gates, arms, shade);
  box.dispose();
  disc.dispose();

  const obstacles = frames.map((f) => ({ position: f.p.clone(), radius, soft: { vx: 0, vz: 0, sx: f.r.x, sz: f.r.z } }));
  const tilt = new THREE.Quaternion();
  const back = new THREE.Vector3(0, 0, 1);
  const flat = new THREE.Vector3(radius * 1.15, 1, radius * 1.15);
  const one = new THREE.Vector3(1, 1, 1);
  const none = new THREE.Quaternion();
  const step = (raceTime: number): void => {
    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      const q = PENDULUMS[i];
      const w = (2 * Math.PI) / q.period;
      const lat = pendulumLateral(i, raceTime);
      const v = reach * w * Math.cos(w * raceTime + 2 * Math.PI * q.phase);
      const a = Math.asin(lat / length);
      const o = obstacles[i];
      o.position.copy(f.p).addScaledVector(f.r, lat);
      o.position.y += length * (1 - Math.cos(a));
      const sg = v >= 0 ? 1 : -1;
      o.soft.vx = f.r.x * v;
      o.soft.vz = f.r.z * v;
      o.soft.sx = f.r.x * sg;
      o.soft.sz = f.r.z * sg;
      tilt.setFromAxisAngle(back, a).premultiply(f.turn);
      arms.setMatrixAt(i, m.compose(p.copy(f.p).setY(f.p.y + pivot), tilt, one));
      // Au-delà du bord, plus de sol : l'ombre s'arrête au bord.
      const edge = lay.half(f.s) - radius * 0.6;
      p.copy(f.p).addScaledVector(f.r, Math.max(-edge, Math.min(edge, lat)));
      p.y += 0.09;
      shade.setMatrixAt(i, m.compose(p, none, flat));
    }
    arms.instanceMatrix.needsUpdate = true;
    shade.instanceMatrix.needsUpdate = true;
  };
  step(0);
  return { obstacles, step };
}
