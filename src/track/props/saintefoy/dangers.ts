/**
 * Sainte-Foy-lès-Lyon : ce qui bouge ou gêne sur la chaussée. Caddies en balade sur le parking, pastèques échappées des
 * étals, bacs roulants de la rue pavillonnaire. Positions : fonctions pures du temps de course (`stepObstacles`). Choc
 * amorti, glissade vers le côté libre. Hors du groupe `decor` (le mode Fluide ne retire jamais un danger) ; absents en
 * Conjugaison. Le jet du bassin est ici aussi, pour sa seule animation.
 */
import * as THREE from 'three';
import type { SoftObstacle, TrackData } from '../../../core/types';
import type { BuiltTrack } from '../../TrackBuilder';
import { Mass } from '../caventou/kit';
import type { Bourg } from './bourg';
import { BASIN } from './domaine';

const FAR = 1e5;
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

interface Danger {
  position: THREE.Vector3;
  radius: number;
  soft: SoftObstacle;
  freeLat?: number;
}

/** Caddie, face à +Z : panier à claire-voie, poignée rouge, quatre roues. */
function caddie(): THREE.BufferGeometry {
  const m = new Mass();
  const wire = 0xc3c9ce;
  const ring = (y: number, w: number, a: number, b: number): THREE.Vector3[] => [V(-w, y, a), V(w, y, a), V(w * 0.85, y, b), V(-w * 0.85, y, b)];
  const [lo, hi] = [ring(0.55, 0.32, -0.5, 0.55), ring(1.12, 0.42, -0.62, 0.72)];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    m.tube(hi[i], hi[j], 0.045, wire, 4);
    m.tube(lo[i], lo[j], 0.035, wire, 3);
    m.tube(lo[i], hi[i], 0.035, wire, 3);
    for (const f of [0.25, 0.5, 0.75]) m.tube(lo[i].clone().lerp(lo[j], f), hi[i].clone().lerp(hi[j], f), 0.022, 0x9aa3aa, 3);
    m.tube(lo[i].clone().lerp(hi[i], 0.5), lo[j].clone().lerp(hi[j], 0.5), 0.022, 0x9aa3aa, 3);
    const w = V(i % 3 ? 0.3 : -0.3, 0.12, i < 2 ? -0.45 : 0.5);
    m.tube(w.clone().add(V(-0.05, 0, 0)), w.clone().add(V(0.05, 0, 0)), 0.12, 0x2b2e33, 7);
    m.tube(w, lo[i], 0.03, 0x8b9298, 3);
  }
  m.tube(V(-0.45, 1.25, -0.78), V(0.45, 1.25, -0.78), 0.06, 0xd1392f, 5);
  for (const x of [-0.42, 0.42]) m.tube(V(x, 1.12, -0.62), V(x, 1.25, -0.78), 0.03, 0x8b9298, 3);
  // commissions
  m.add(new THREE.BoxGeometry(0.34, 0.36, 0.4), new THREE.Matrix4().setPosition(0.12, 0.86, 0.1), 0xd9b27a);
  m.add(new THREE.IcosahedronGeometry(0.2, 0), new THREE.Matrix4().setPosition(-0.16, 0.86, -0.2), 0x6fa33c);
  return m.build();
}

/** Pastèque rayée, rayon 0,62 m (caricature). */
function pasteque(): THREE.BufferGeometry {
  const m = new Mass();
  const n = 12;
  const p = (i: number, j: number): THREE.Vector3 => {
    const [a, b] = [(i / n) * Math.PI * 2, (j / 6) * Math.PI];
    return V(0.72 * Math.cos(b), 0.62 * Math.sin(b) * Math.cos(a), 0.62 * Math.sin(b) * Math.sin(a));
  };
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 6; j++) {
      const q = [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)].filter((v, k, l) => !l.slice(0, k).some((w) => w.distanceTo(v) < 1e-4));
      m.poly(q, i % 2 ? 0x2f6b2c : 0x8fc15a, q.reduce((s, v) => s.add(v), V(0, 0, 0)));
    }
  return m.build();
}

/** Bac roulant, face à +Z. */
function bac(m: Mass, x: number, y: number, z: number, yaw: number, lid: number): void {
  const at = (u: number, h: number, v: number): THREE.Matrix4 => new THREE.Matrix4().makeRotationY(yaw).setPosition(x + u * Math.cos(yaw) + v * Math.sin(yaw), y + h, z - u * Math.sin(yaw) + v * Math.cos(yaw));
  m.add(new THREE.BoxGeometry(0.66, 1, 0.7), at(0, 0.6, 0), 0x4b5358);
  m.add(new THREE.BoxGeometry(0.74, 0.14, 0.84), at(0, 1.16, 0.02), lid);
  m.add(new THREE.BoxGeometry(0.6, 0.06, 0.08), at(0, 1.1, -0.46), 0x2b2e33);
  for (const u of [-0.3, 0.3]) m.add(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 7).rotateZ(Math.PI / 2), at(u, 0.13, -0.3), 0x23262b);
}

/** Bacs sortis sur la chaussée : abscisse (m), écart à l'axe, passage libre. */
export const BACS = [
  { s: 84, lat: 4.1, free: -2 },
  { s: 176, lat: -4.1, free: 2 },
  { s: 262, lat: 4.1, free: -2 },
] as const;
/** Une pastèque traverse en `cross` secondes, toutes les `period` secondes, de gauche à droite. */
const MELON = { period: 7.5, cross: 3.4, reach: 6.3, radius: 0.72 } as const;
/** Va-et-vient des caddies, du bord au bord (m), autour d'un écart moyen. */
const CART = { reach: 3.9, radius: 0.95 } as const;

export function buildDangers(t: Bourg, track: BuiltTrack & Pick<TrackData, 'movingObstacles' | 'setRoadHazards' | 'stepObstacles'>, material: THREE.Material): THREE.Object3D[] {
  const parking = t.sr(-37, 280);
  const ruelle = t.sr(50, 155);
  const primeur = t.sr(-160, 202);
  const carts = [
    { s: parking + 34, period: 11, phase: 0 },
    { s: parking + 72, period: 9, phase: 0.35 },
    { s: ruelle - 22, period: 10, phase: 0.7 },
  ];
  const melons = [{ s: primeur + 12, phase: 0 }, { s: primeur + 23, phase: 0.36 }, { s: primeur + 41, phase: 0.7 }];

  const obstacles: Danger[] = [];
  const add = (radius: number, freeLat?: number): Danger => {
    const o: Danger = { position: V(FAR, 0, FAR), radius, soft: { vx: 0, vz: 0, sx: 0, sz: 0 }, ...(freeLat === undefined ? {} : { freeLat }) };
    obstacles.push(o);
    return o;
  };
  // repères précalculés : rien à allouer dans la boucle
  const place = (s: number) => {
    const [o, r] = [t.atY(s, 0, 0), t.atY(s, 1, 0)];
    return { o, rx: r.x - o.x, rz: r.z - o.z, yaw: t.yaw(s) };
  };
  const C = carts.map((c) => ({ ...c, ...place(c.s), d: add(CART.radius) }));
  const M = melons.map((c) => ({ ...c, ...place(c.s), d: add(MELON.radius) }));

  const still = new Mass();
  const fixed = BACS.map((b, k) => {
    const d = add(1.15, b.free);
    const p = t.atY(b.s, b.lat, 0);
    const side = Math.sign(b.free);
    const q = place(b.s);
    d.soft.sx = q.rx * side;
    d.soft.sz = q.rz * side;
    for (let i = 0; i < 3; i++) {
      const w = t.atY(b.s + (i - 1) * 0.55, b.lat - side * (i - 1) * 0.78, 0);
      bac(still, w.x, w.y, w.z, q.yaw - side * 1.2 + i * 0.3, [0xf2c53d, 0x3f7f4a, 0x4b5358][(i + k) % 3]);
    }
    return { d, p };
  });
  const bins = new THREE.Mesh(still.build(), material);
  bins.name = 'dangers:bacs';
  const cartMesh = new THREE.InstancedMesh(caddie(), material, C.length * 2);
  cartMesh.name = 'dangers:caddies';
  const melonMesh = new THREE.InstancedMesh(pasteque(), material, M.length);
  melonMesh.name = 'dangers:pasteques';
  for (const m of [bins, cartMesh, melonMesh]) m.castShadow = true;
  const sphere = (l: readonly { o: THREE.Vector3 }[]): THREE.Sphere => {
    const s = new THREE.Box3().setFromPoints(l.map((c) => c.o)).getBoundingSphere(new THREE.Sphere());
    s.radius += 12;
    return s;
  };
  cartMesh.boundingSphere = sphere(C);
  melonMesh.boundingSphere = sphere(M);

  const mat = new THREE.Matrix4();
  const pos = V(0, 0, 0);
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const one = V(1, 1, 1);
  let on = true;

  const step = (time: number): void => {
    for (let i = 0; i < C.length; i++) {
      const c = C[i];
      const w = (2 * Math.PI) / c.period;
      const a = w * time + c.phase * 2 * Math.PI;
      const lat = CART.reach * Math.sin(a);
      const v = CART.reach * w * Math.cos(a);
      const dir = v >= 0 ? 1 : -1;
      const { position, soft } = c.d;
      position.set(on ? c.o.x + c.rx * lat : FAR, c.o.y, on ? c.o.z + c.rz * lat : FAR);
      soft.vx = c.rx * v;
      soft.vz = c.rz * v;
      // côté libre : celui que le caddie laisse derrière lui
      soft.sx = -c.rx * dir;
      soft.sz = -c.rz * dir;
      // demi-tour en douceur aux deux bouts
      const turn = Math.atan2(c.rx, c.rz) + (Math.PI / 2) * (1 - Math.max(-1, Math.min(1, (v / (CART.reach * w)) * 4)));
      quat.setFromEuler(euler.set(0, turn, Math.sin(time * 9 + i) * 0.03));
      for (let k = 0; k < 2; k++) {
        // deux caddies emboîtés
        pos.set(c.o.x + c.rx * lat + Math.sin(turn) * (k ? -0.28 : 0.28), c.o.y + 0.02, c.o.z + c.rz * lat + Math.cos(turn) * (k ? -0.28 : 0.28));
        cartMesh.setMatrixAt(i * 2 + k, mat.compose(pos, quat, one));
      }
    }
    cartMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < M.length; i++) {
      const c = M[i];
      const u = (((time / MELON.period + c.phase) % 1) + 1) % 1;
      const f = (u * MELON.period) / MELON.cross;
      const out = f <= 1;
      const lat = -MELON.reach + 2 * MELON.reach * Math.min(1, f);
      const v = out ? (2 * MELON.reach) / MELON.cross : 0;
      const { position, soft } = c.d;
      position.set(on && out ? c.o.x + c.rx * lat : FAR, c.o.y, on && out ? c.o.z + c.rz * lat : FAR);
      soft.vx = c.rx * v;
      soft.vz = c.rz * v;
      soft.sx = -c.rx;
      soft.sz = -c.rz;
      const hop = out ? Math.abs(Math.sin(f * Math.PI * 4)) * 0.35 * (1 - f) : -3;
      pos.set(c.o.x + c.rx * lat, c.o.y + 0.62 + hop, c.o.z + c.rz * lat);
      quat.setFromEuler(euler.set((lat + MELON.reach) / 0.62, Math.atan2(c.rx, c.rz), 0));
      melonMesh.setMatrixAt(i, mat.compose(pos, quat, one));
    }
    melonMesh.instanceMatrix.needsUpdate = true;
  };
  const hazards = (show: boolean): void => {
    on = show;
    for (const m of [bins, cartMesh, melonMesh]) m.visible = show;
    for (const { d, p } of fixed) d.position.set(show ? p.x : FAR, p.y, show ? p.z : FAR);
    step(0);
  };
  hazards(true);
  track.movingObstacles = obstacles;
  track.stepObstacles = step;
  track.setRoadHazards = hazards;
  track.root.add(bins, cartMesh, melonMesh);

  // jet du bassin : gerbe de filets d'eau qui respire
  const jet = new Mass();
  for (let k = 0; k < 9; k++) {
    const a = (k / 8) * Math.PI * 2;
    const r = k === 8 ? 0 : 1;
    let prev = V(0, 0, 0);
    for (let i = 1; i <= 4; i++) {
      const f = i / 4;
      const next = k === 8 ? V(0, 3.4 * f, 0) : V(Math.cos(a) * r * 2.3 * f, 7.6 * f * (1 - f) + 0.2 * f, Math.sin(a) * r * 2.3 * f);
      jet.tube(prev, next, 0.1, i % 2 ? 0xe6f6fb : 0xc2e8f3, 4, 0.08);
      prev = next;
    }
  }
  const water = new THREE.Mesh(jet.build(), material);
  water.name = 'saintefoy:jet';
  water.position.set(BASIN.at[0], t.ground(BASIN.at[0], BASIN.at[1]) + 1.45, BASIN.at[1]);
  track.decor.add(water);
  track.addUpdater((_dt, time) => {
    water.scale.y = 0.9 + 0.1 * Math.sin(time * 2.1) + 0.03 * Math.sin(time * 13);
  });
  return [bins, cartMesh, melonMesh];
}
