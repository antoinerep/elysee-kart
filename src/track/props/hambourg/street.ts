/**
 * Hambourg — mobilier et vie du port : remorqueurs, cargos, voilier-musée, phare rayé, chariots, silos, grande roue, garde-corps
 * et bittes d'amarrage, bouées. Tout est générique et inventé, sans marque ni compagnie. Repère local : base y = 0 (ligne
 * d'eau pour les bateaux), avant vers +z. Le reste du mobilier vient de Berlin et de Londres.
 */
import * as THREE from 'three';
import { lowDome, type PropKit } from '../londres/kit';
import { ledge } from '../londres/street';

const PI = Math.PI;
const WHITE = 0xf7f6f0;
const INK = 0x22282e;
const GLASS = 0x34434f;

/** Remorqueur trapu : coque sombre, défenses, passerelle haute, cheminée rouge. ≈ 16 m. */
export function tug(k: PropKit, m: THREE.Matrix4, hull: number, stack: number): void {
  k.box(0, -0.6, -0.5, 5.4, 2.3, 13, hull, 0, m);
  k.prim('cone4', 0, 0.55, 7.4, 3.82, 3.4, 1.63, hull, PI / 4, m, PI / 2);
  k.box(0, 1.7, -0.5, 5.6, 0.35, 13.2, 0xd8503a, 0, m);
  k.box(0, 1.7, 1.6, 3.8, 2.4, 6.2, WHITE, 0, m);
  k.box(0, 4.1, 2.4, 3, 2, 3, 0xf2b84a, 0, m);
  k.box(0, 4.7, 2.4, 3.08, 0.9, 3.08, GLASS, 0, m);
  k.box(0, 6.1, 2.4, 3.4, 0.2, 3.4, WHITE, 0, m);
  k.cyl(0, 4.1, -0.4, 0.75, 2.8, stack, m, 6);
  k.cyl(0, 6.2, -0.4, 0.79, 0.5, INK, m, 6);
  k.box(0, 6.3, 2.4, 0.14, 3, 0.14, INK, 0, m);
  for (const s of [-1, 1]) for (const z of [-4.5, -1.5, 1.5, 4.5]) k.prim('cyl6', s * 2.8, 0.9, z, 0.6, 0.3, 0.6, INK, 0, m, 0, PI / 2);
  k.cyl(0, 1.9, -4.6, 0.5, 0.9, 0x5a6066, m, 6);
}

/** Cargo : coque bicolore, château à l'arrière (−z), conteneurs ou panneaux et mâts de charge. */
export function freighter(k: PropKit, m: THREE.Matrix4, len: number, beam: number, hull: number, cargo: ReadonlyArray<number> | null, rand: () => number): void {
  const D = 6.4; // franc-bord
  k.box(0, -1, 0, beam, 2.2, len, 0xa8382e, 0, m);
  k.box(0, 1.2, 0, beam, D - 1.2, len, hull, 0, m);
  k.box(0, D - 0.9, 0, beam + 0.1, 0.4, len + 0.1, WHITE, 0, m);
  for (const [y0, y1, c, out] of [[-1, 1.2, 0xa8382e, 0], [1.2, D, hull, 0], [D, D + 2, hull, 0]] as const) {
    // étrave : deux joues et le pont du gaillard
    const P = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
    const tip = (y: number): number => len / 2 + beam * 0.75 + y * 0.25 + out;
    for (const s of [-1, 1]) k.quad(P(s * beam / 2, y0, len / 2), P(0, y0, tip(y0)), P(0, y1, tip(y1)), P(s * beam / 2, y1, len / 2), c, new THREE.Vector3(s, 0, 0.6).transformDirection(m));
    if (y1 > D) {
      k.batch.tri(P(-beam / 2, y1, len / 2), P(beam / 2, y1, len / 2), P(0, y1, tip(y1)), new THREE.Color(0x7a8890), new THREE.Vector3(0, 1, 0));
      k.quad(P(-beam / 2, y0, len / 2), P(beam / 2, y0, len / 2), P(beam / 2, y1, len / 2), P(-beam / 2, y1, len / 2), WHITE, new THREE.Vector3(0, 0, -1).transformDirection(m));
    }
  }
  const zc = -len / 2 + 9;
  const floors = Math.max(3, Math.round(len / 26));
  for (let f = 0; f < floors; f++) {
    k.box(0, D + f * 2.8, zc, beam * 0.82, 2.7, 9 - f * 0.5, WHITE, 0, m);
    k.box(0, D + f * 2.8 + 1, zc, beam * 0.83, 0.8, 9.1 - f * 0.5, GLASS, 0, m);
  }
  const top = D + floors * 2.8;
  k.box(0, top, zc + 1, beam * 1.04, 2.2, 4, WHITE, 0, m);
  k.box(0, top + 0.8, zc + 1, beam * 1.05, 0.9, 4.1, GLASS, 0, m);
  k.box(0, top, zc - 3, beam * 0.24, 4.4, 3, 0x2f7f8f, 0, m);
  k.box(0, top + 3, zc - 3, beam * 0.25, 0.7, 3.1, 0xf2b84a, 0, m);
  k.box(0, top + 2.2, zc + 1, 0.3, 4, 0.3, INK, 0, m);
  if (cargo) {
    const cols = Math.max(2, Math.floor(beam / 5));
    for (let z = zc + 10; z < len / 2 - 5; z += 12.6)
      for (let i = 0; i < cols; i++) {
        const w = (beam - 0.8) / cols;
        const n = 2 + Math.floor(rand() * 3);
        for (let q = 0; q < n; q++) k.box(-beam / 2 + 0.4 + w * (i + 0.5), D + q * 2.6, z, w - 0.12, 2.55, 12, cargo[Math.floor(rand() * cargo.length)], 0, m);
      }
  } else {
    for (let z = zc + 11; z < len / 2 - 6; z += 14) {
      k.box(0, D, z, beam * 0.7, 1.4, 10, 0x4f7f6a, 0, m);
      k.box(0, D, z + 6.6, 0.8, 10, 0.8, 0xf2b84a, 0, m);
      for (const s of [-1, 1]) k.prim('box', 0, D + 7, z + 6.6 + s * 3, 0.35, 0.35, 7, 0xf2b84a, 0, m, s * -0.5);
    }
  }
}

/** Voilier-musée à trois mâts : coque verte à liseré, vergues, voiles carguées, pavois. ≈ 52 m. */
export function windjammer(k: PropKit, m: THREE.Matrix4): void {
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
  k.box(0, -0.8, 0, 8, 4.6, 44, 0x24594a, 0, m);
  k.prim('cone4', 0, 1.5, 26.4, 5.66, 9, 3.25, 0x24594a, PI / 4, m, PI / 2);
  k.box(0, 2.9, 0, 8.1, 0.5, 44.1, WHITE, 0, m);
  k.box(0, 3.8, -14, 5, 1.8, 9, WHITE, 0, m);
  k.box(0, 3.8, 6, 4.4, 1.4, 7, 0xb0763e, 0, m);
  k.beam(V(0, 4, 26), V(0, 9, 39), 0.5, 0xd8a868);
  const tones = [0xc8232c, 0xf6cf3a, 0x2f8a9a, WHITE];
  let prev = V(0, 9, 39);
  for (const [z, h] of [[14, 34], [0, 37], [-14, 32]] as const) {
    k.beam(V(0, 3.6, z), V(0, h, z), 0.55, 0xd8a868);
    for (const [f, w] of [[0.38, 9], [0.58, 7.4], [0.76, 5.6]]) {
      k.beam(V(-w, h * f, z + 0.4), V(w, h * f, z + 0.4), 0.32, 0x8a5a36);
      k.beam(V(-w * 0.94, h * f - 0.45, z + 0.5), V(w * 0.94, h * f - 0.45, z + 0.5), 0.75, 0xf6ecd4);
    }
    for (const s of [-1, 1]) k.beam(V(s * 4, 3.8, z - 3), V(0, h * 0.8, z), 0.1, INK);
    const tip = V(0, h, z);
    for (let i = 1; i < 9; i++) {
      const p = prev.clone().lerp(tip, i / 9);
      for (const s of [1, -1]) k.batch.tri(p.clone(), p.clone().add(V(0, 0, 1.1).sub(V(0, 0, 0))), p.clone().setY(p.y - 1.4), new THREE.Color(tones[i % 4]), new THREE.Vector3(s, 0, 0).transformDirection(m));
    }
    prev = tip;
  }
}

/** Phare rayé rouge et blanc, lanterne et galerie. ≈ 15 m. */
export function lighthouse(k: PropKit, m: THREE.Matrix4): void {
  k.cyl(0, 0, 0, 3.4, 1.2, 0x9a9184, m);
  for (let i = 0; i < 5; i++) {
    const r = 2.2 - i * 0.2;
    k.cyl(0, 1.2 + i * 2.1, 0, r, 2.1, i % 2 ? WHITE : 0xd22f36, m);
  }
  k.box(0, 1.2, 2.05, 1.1, 2, 0.5, 0x2f5f7a, 0, m);
  k.cyl(0, 11.7, 0, 2, 0.3, INK, m);
  k.cyl(0, 12, 0, 1.1, 1.7, 0xffe9a0, m, 6);
  for (let i = 0; i < 6; i++) k.box(Math.cos((i * PI) / 3) * 1.85, 12, Math.sin((i * PI) / 3) * 1.85, 0.1, 0.9, 0.1, WHITE, 0, m);
  k.cone(0, 13.7, 0, 1.5, 1.5, 0xd22f36, m);
}

/** Chariot élévateur, fourche levée avec une palette. */
export function forklift(k: PropKit, m: THREE.Matrix4, tone: number): void {
  k.box(0, 0.45, -0.3, 1.5, 0.9, 2.3, tone, 0, m);
  for (const x of [-0.65, 0.65]) for (const z of [-1.1, 0.6]) k.box(x, 1.3, z, 0.09, 1.3, 0.09, INK, 0, m);
  k.box(0, 2.6, -0.25, 1.6, 0.1, 1.9, INK, 0, m);
  for (const x of [-0.5, 0.5]) k.box(x, 0.2, 1.05, 0.12, 3, 0.12, INK, 0, m);
  k.box(0, 0.9, 1.75, 1.3, 0.12, 1.2, 0xc89a5a, 0, m);
  k.box(0, 1.02, 1.75, 1.15, 0.9, 1.05, 0xd8b070, 0, m);
  for (const s of [-1, 1]) for (const z of [-1, 0.7]) k.prim('cyl6', s * 0.72, 0.4, z, 0.4, 0.24, 0.4, INK, 0, m, 0, PI / 2);
}

/** Batterie de silos à grain et passerelle. */
export function silos(k: PropKit, m: THREE.Matrix4, n: number, r: number, h: number): void {
  for (let i = 0; i < n; i++) for (const z of [-r, r]) {
    const x = (i - (n - 1) / 2) * r * 2.05;
    k.cyl(x, 0, z, r, h, i % 2 ? 0xe6e2d6 : 0xd6d2c6, m);
    k.cone(x, h, z, r * 1.02, 1.6, 0x9aa6ac, m);
  }
  k.box(0, h + 1.2, 0, n * r * 2.1, 2.6, 2.6, 0x3f7fb8, 0, m);
  k.box((n * r * 2.1) / 2, 0, 0, 3.4, h + 6, 3.4, 0xb8563e, 0, m);
}

/** Grande roue de fête foraine : jante à 14 pans, nacelles colorées. Axe selon z. */
export function ferrisWheel(k: PropKit, m: THREE.Matrix4, neon: PropKit, r = 17): void {
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
  const cy = r + 4;
  const N = 14;
  const cols = [0xe8503a, 0xf6cf3a, 0x2f9ab0, 0xf7f3e6, 0x8a5ab0, 0x4fae6a, 0xf08ab0];
  for (const s of [-1, 1]) for (const x of [-7, 7]) k.beam(V(x, 0, s * 2.6), V(0, cy, s * 1.4), 0.6, WHITE);
  for (let i = 0; i < N; i++) {
    const [a, b] = [(i / N) * PI * 2, ((i + 1) / N) * PI * 2];
    const A = [Math.cos(a) * r, cy + Math.sin(a) * r];
    const B = [Math.cos(b) * r, cy + Math.sin(b) * r];
    for (const z of [-1.1, 1.1]) k.beam(V(A[0], A[1], z), V(B[0], B[1], z), 0.3, 0xd8343a);
    k.beam(V(0, cy, 0), V(A[0], A[1], 0), 0.16, WHITE);
    k.box(A[0], A[1] - 2.4, 0, 1.7, 1.5, 1.7, cols[i % 7], 0, m);
    k.prim('cone4', A[0], A[1] - 0.45, 0, 1.4, 0.8, 1.4, cols[(i + 3) % 7], PI / 4, m);
    neon.box(A[0], A[1] - 0.2, 0, 0.5, 0.5, 2.6, i % 2 ? 0xffe14d : 0xff7ab8, 0, m);
  }
  k.prim('cyl8', 0, cy, 0, 1.6, 3.4, 1.6, 0xf6cf3a, 0, m, PI / 2);
  k.box(0, 0, 0, 16, 1, 8, 0x2f7f8f, 0, m);
}

/** Garde-corps de quai entre deux points (deux lisses, potelets tous les 3 m). */
export function quayRail(k: PropKit, a: THREE.Vector3, b: THREE.Vector3): void {
  const l = a.distanceTo(b);
  const n = Math.max(1, Math.round(l / 3));
  const m = new THREE.Matrix4().makeRotationY(Math.atan2(b.x - a.x, b.z - a.z)).setPosition(a);
  for (const y of [0.55, 1.05]) ledge(k, m, -0.05, 0.05, y, y + 0.08, 0, l, WHITE);
  for (let i = 0; i <= n; i++) ledge(k, m, -0.06, 0.06, 0, 1.1, (l * i) / n - 0.06, (l * i) / n + 0.06, WHITE);
}

export function bollard(k: PropKit, m: THREE.Matrix4): void {
  k.cyl(0, 0, 0, 0.3, 0.7, INK, m, 6);
  k.box(0, 0.6, 0, 0.9, 0.24, 0.34, INK, 0, m);
}

/** Bouée de chenal. */
export function buoy(k: PropKit, m: THREE.Matrix4, tone: number): void {
  k.cyl(0, -0.4, 0, 1.2, 1, tone, m, 6);
  k.prim('cone4', 0, 2, 0, 0.8, 2.8, 0.8, tone, 0, m);
  lowDome(k, 0, 3.5, 0, 0.3, 0.3, 0xfff0b0, m, true);
}

/** Pile de caisses à poisson, glace et prises. */
export function fishCrates(k: PropKit, m: THREE.Matrix4, tone: number): void {
  for (const [x, z, n] of [[-0.8, 0, 3], [0.3, 0.1, 2], [1.3, -0.05, 1]]) {
    ledge(k, m, x - 0.48, x + 0.48, 0, n * 0.42, z - 0.36, z + 0.36, tone);
    ledge(k, m, x - 0.42, x + 0.42, n * 0.42, n * 0.42 + 0.07, z - 0.3, z + 0.3, 0xeaf4f8);
    for (const d of [-0.2, 0.12]) k.prim('cone4', x + d, n * 0.42 + 0.13, z, 0.13, 0.62, 0.09, 0x8fa9bc, 0, m, PI / 2);
  }
}

/** Phoque posé sur un ponton. */
export function seal(k: PropKit, m: THREE.Matrix4): void {
  lowDome(k, 0, 0.35, 0, 0.42, 0.36, 0x7a8088, m, true);
  k.prim('cone8', 0, 0.3, -0.7, 0.36, 1.3, 0.3, 0x7a8088, 0, m, -PI / 2);
  lowDome(k, 0, 0.75, 0.35, 0.26, 0.26, 0x868c94, m, true);
  k.box(0, 0.7, 0.6, 0.1, 0.08, 0.06, INK, 0, m);
}
