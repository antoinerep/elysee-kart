/**
 * Hafengeburtstag — la flotte en fête : grands voiliers à trois ou quatre mâts sous grand pavois, vieux gréements à voiles
 * brunes, bateaux de promenade. Tout est inventé, sans nom ni pavillon national. Repère local : flottaison y = 0,
 * étrave vers +z. Tout est versé dans le décor fixe : aucun draw call de plus.
 */
import * as THREE from 'three';
import type { PropKit } from '../londres/kit';
import { ledge } from '../londres/street';

const WHITE = 0xf7f6f0;
const INK = 0x22282e;
const SPAR = 0xd8a868;
const DECK = 0xc79a62;
/** Pavillons de signaux : couleurs franches, motifs simples. */
export const FLAGS = [0xd8232c, 0xf6cf3a, 0x2467b0, 0xffffff, 0x2f9a5a, 0xf08a24] as const;

type P3 = readonly [number, number, number];

/** Quad à deux faces dans le repère `m`. */
function sheet(k: PropKit, m: THREE.Matrix4, q: readonly [P3, P3, P3, P3], color: number): void {
  const [a, b, c, d] = q.map((p) => new THREE.Vector3(...p).applyMatrix4(m));
  const n = b.clone().sub(a).cross(c.clone().sub(a));
  k.quad(a, b, c, d, color, n);
  k.quad(a, b, c, d, color, n.clone().negate());
}

/** Guirlande de pavillons entre deux points du repère `m`, avec un peu de mou. `size` : hauteur d'un pavillon. */
export function dressLine(k: PropKit, m: THREE.Matrix4, a: P3, b: P3, size: number, sag: number, from = 0, triangles = false): number {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const n = Math.max(2, Math.floor(len / (size * 1.45)));
  const at = (f: number): THREE.Vector3 => A.clone().lerp(B, f).setY(a[1] + (b[1] - a[1]) * f - Math.sin(f * Math.PI) * sag);
  for (let i = 0; i < n; i++) {
    const p = at((i + 0.12) / n);
    const q = at((i + 0.88) / n);
    const c = FLAGS[(from + i) % FLAGS.length];
    if (triangles) {
      const [u, v] = [p.clone().applyMatrix4(m), q.clone().applyMatrix4(m)];
      const w = p.clone().add(q).multiplyScalar(0.5).setY((p.y + q.y) / 2 - size).applyMatrix4(m);
      const nn = v.clone().sub(u).cross(w.clone().sub(u));
      k.batch.tri(u, v, w, new THREE.Color(c), nn);
      k.batch.tri(u, v, w, new THREE.Color(c), nn.clone().negate());
    } else sheet(k, m, [[p.x, p.y - size, p.z], [q.x, q.y - size, q.z], [q.x, q.y, q.z], [p.x, p.y, p.z]], c);
  }
  return n;
}

/** Coque effilée : muraille en bandes de couleur, pont, tableau. `rows` : [hauteur, largeur relative]. */
function hull(k: PropKit, m: THREE.Matrix4, len: number, beam: number, rows: ReadonlyArray<readonly [number, number]>, colors: ReadonlyArray<number>, sheer: number): (z: number) => number {
  const N = 7;
  const half = (u: number): number => (beam / 2) * (u < 0.62 ? 0.72 + 0.28 * Math.sin((Math.min(1, u / 0.45) * Math.PI) / 2) : Math.sqrt(Math.max(0, 1 - ((u - 0.62) / 0.38) ** 2)));
  const lift = (u: number): number => sheer * (2 * u - 0.85) ** 2;
  const P = (s: number, r: number, i: number): THREE.Vector3 => {
    const u = i / N;
    const last = i === N;
    return new THREE.Vector3(s * half(u) * rows[r][1], rows[r][0] + (r ? lift(u) * (r / (rows.length - 1)) : 0), -len / 2 + len * u + (last ? r * 0.7 : 0)).applyMatrix4(m);
  };
  for (let i = 0; i < N; i++) for (const s of [-1, 1]) {
    const out = new THREE.Vector3(s, 0, 0.2).transformDirection(m);
    for (let r = 0; r + 1 < rows.length; r++) k.quad(P(s, r, i), P(s, r, i + 1), P(s, r + 1, i + 1), P(s, r + 1, i), colors[r], out);
  }
  const top = rows.length - 1;
  for (let i = 0; i < N; i++) k.quad(P(-1, top, i), P(1, top, i), P(1, top, i + 1), P(-1, top, i + 1), DECK, new THREE.Vector3(0, 1, 0));
  for (let r = 0; r < top; r++) k.quad(P(-1, r, 0), P(1, r, 0), P(1, r + 1, 0), P(-1, r + 1, 0), colors[r], new THREE.Vector3(0, 0, -1).transformDirection(m));
  return (z) => rows[top][0] + lift(z / len + 0.5);
}

export interface TallShip {
  len: number;
  masts: 3 | 4;
  /** Hauteur du grand mât (m). */
  height: number;
  hull: number;
  /** Bande sous le liston. */
  band: number;
  /** Voiles établies (sinon carguées sur les vergues). */
  sails: boolean;
}

/** Grand voilier carré sous grand pavois. ≈ 500 triangles. */
export function tallShip(k: PropKit, m: THREE.Matrix4, o: TallShip): void {
  const { len, masts, height: H } = o;
  const beam = len * 0.15;
  const deck = hull(k, m, len, beam, [[-0.8, 0.86], [0.6, 0.95], [2.7, 1], [3.5, 1.02]], [0xa83a30, o.hull, o.band], len * 0.03);
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
  k.box(0, deck(-len * 0.36), -len * 0.36, beam * 0.6, 2, len * 0.14, WHITE, 0, m);
  k.box(0, deck(0), len * 0.04, beam * 0.5, 1.5, len * 0.12, 0xb0763e, 0, m);
  for (const s of [-1, 1]) for (const z of [-0.18, 0.2]) k.box(s * beam * 0.36, deck(len * z) + 0.5, len * z, 1, 0.9, 3.6, WHITE, 0, m);
  // beaupré
  const tip: P3 = [0, deck(len / 2) + len * 0.1, len * 0.68];
  k.beam(V(0, deck(len / 2) - 0.3, len * 0.46), V(...tip), 0.5, SPAR);
  const zs = Array.from({ length: masts }, (_, i) => len * (0.3 - (0.62 * i) / (masts - 1)));
  const hs = zs.map((_, i) => H * (i === masts - 1 ? 0.8 : i === 0 ? 0.93 : 1));
  zs.forEach((z, i) => {
    const h = hs[i];
    const y0 = deck(z);
    k.beam(V(0, y0, z), V(0, h, z), 0.62, SPAR);
    const square = i < masts - 1 || masts === 3;
    const w0 = beam * 1.05;
    if (square) {
      const levels = [0.24, 0.45, 0.63, 0.79, 0.91];
      for (let j = 0; j < levels.length; j++) {
        const y = h * levels[j];
        const w = w0 * (1 - j * 0.15);
        if (j < 4 || o.sails) k.beam(V(-w, y, z + 0.45), V(w, y, z + 0.45), 0.3, 0x8a5a36);
        if (!o.sails) {
          if (j < 4) k.beam(V(-w * 0.92, y + 0.42, z + 0.5), V(w * 0.92, y + 0.42, z + 0.5), 0.72, 0xf6ecd4);
        } else if (j > 0) {
          // voile bombée vers l'avant : deux laizes
          const yb = h * levels[j - 1] + 0.5;
          const wb = w0 * (1 - (j - 1) * 0.15) * 0.93;
          const my = (y + yb) / 2 - 0.2;
          const belly = z + 0.6 + (y - yb) * 0.3;
          const tone = (i + j) % 2 ? 0xfff8e6 : 0xf3e8cf;
          sheet(k, m, [[-w * 0.93, y - 0.2, z + 0.6], [w * 0.93, y - 0.2, z + 0.6], [(w + wb) * 0.47, my, belly], [-(w + wb) * 0.47, my, belly]], tone);
          sheet(k, m, [[-(w + wb) * 0.47, my, belly], [(w + wb) * 0.47, my, belly], [wb, yb, z + 0.7], [-wb, yb, z + 0.7]], tone);
        }
      }
    } else {
      // mât d'artimon : brigantine
      k.beam(V(0, y0 + 3, z), V(0, y0 + 3.4, z - len * 0.16), 0.3, SPAR);
      k.beam(V(0, h * 0.56, z), V(0, h * 0.72, z - len * 0.12), 0.26, SPAR);
      sheet(k, m, [[0, y0 + 3.3, z - 0.3], [0, y0 + 3.7, z - len * 0.155], [0, h * 0.71, z - len * 0.115], [0, h * 0.56, z - 0.3]], 0xf6ecd4);
    }
    // haubans
    for (const s of [-1, 1]) for (const dz of [-2.4, 0.4]) k.beam(V(s * beam * 0.46, y0 + 0.4, z + dz), V(0, h * 0.62, z), 0.1, INK);
  });
  // focs
  const fore: P3 = [0, hs[0] * 0.72, zs[0] + 0.4];
  if (o.sails) for (const f of [1, 0.62]) sheet(k, m, [[0, tip[1] - (1 - f) * 3, zs[0] + (tip[2] - zs[0]) * f], [0, deck(zs[0]) + 3.4, zs[0] + (tip[2] - zs[0]) * f * 0.3], [0, fore[1] * (0.55 + 0.45 * f), zs[0] + 1], [0, fore[1] * (0.55 + 0.45 * f), zs[0] + 1]], 0xfff8e6);
  // grand pavois : de l'étrave à la poupe par la pomme des mâts
  const pts: P3[] = [tip, ...zs.map((z, i): P3 => [0, hs[i], z]), [0, deck(-len / 2) + 1.5, -len / 2]];
  let c = 0;
  for (let i = 0; i + 1 < pts.length; i++) c += dressLine(k, m, pts[i], pts[i + 1], 1.5, i > 0 && i < pts.length - 2 ? 2.2 : 1, c);
  // guidons de tête de mât
  zs.forEach((z, i) => sheet(k, m, [[0, hs[i] - 0.1, z], [0, hs[i] + 0.5, z - 3.6], [0, hs[i] + 0.9, z - 3.6], [0, hs[i] + 1.5, z]], FLAGS[i % 3]));
}

/** Vieux gréement (Ewer) : coque ronde, deux voiles brunes ou crème, petit pavois. ≈ 15 m. */
export function ewer(k: PropKit, m: THREE.Matrix4, tone: number, sail: number): void {
  const deck = hull(k, m, 15, 4.6, [[-0.5, 0.85], [1.2, 1], [1.6, 1.03]], [tone, WHITE], 0.7);
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
  k.box(0, deck(-4), -4.2, 2.6, 1.3, 3, 0xb0763e, 0, m);
  k.beam(V(0, 1, 1.6), V(0, 15.5, 1.2), 0.32, SPAR);
  k.beam(V(0, 2, 7), V(0, 3.4, 11), 0.24, SPAR);
  k.beam(V(0, 3.2, 1.3), V(0, 3.4, -7.4), 0.22, SPAR);
  k.beam(V(0, 10.4, 1.2), V(0, 14.4, -4.6), 0.2, SPAR);
  sheet(k, m, [[0.1, 3.4, 1], [0.7, 3.6, -7.2], [0.5, 14.1, -4.4], [0.1, 10.3, 1]], sail);
  sheet(k, m, [[0, 3.3, 10.4], [0.5, 2.9, 2.3], [0, 12.6, 1.5], [0, 12.6, 1.5]], sail);
  const n = dressLine(k, m, [0, 3.4, 11], [0, 15.5, 1.2], 0.9, 0.4, 1);
  dressLine(k, m, [0, 15.5, 1.2], [0, 2.4, -7.4], 0.9, 0.5, n + 1);
}

/** Bateau de promenade à deux ponts, vitré, pont-soleil plein de monde. ≈ 26 m. */
export function tourBoat(k: PropKit, m: THREE.Matrix4, tone: number, rand: () => number): void {
  hull(k, m, 26, 6.4, [[-0.6, 0.9], [1.1, 1], [1.7, 1.03]], [tone, WHITE], 0.5);
  ledge(k, m, -2.7, 2.7, 1.5, 4, -11.5, 6.5, WHITE);
  k.quad(...([[-2.7, 1.5, -11.5], [2.7, 1.5, -11.5], [2.7, 4, -11.5], [-2.7, 4, -11.5]] as const).map((p) => new THREE.Vector3(...p).applyMatrix4(m)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3], WHITE, new THREE.Vector3(0, 0, -1).transformDirection(m));
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.face(s * 2.73, 2.2, -10 + i * 2.9, 2.2, 1.2, i % 2 ? 0xffe3a0 : 0x5a7f92, (s * Math.PI) / 2, m);
  k.box(0, 4, 4.2, 3.2, 2, 3, WHITE, 0, m);
  k.box(0, 4.7, 4.2, 3.26, 0.9, 3.06, 0x34434f, 0, m);
  // passagers et leurs couleurs
  for (let i = 0; i < 12; i++) {
    const [x, z] = [(i % 2 ? 1 : -1) * (1.1 + rand() * 1.1), -10.5 + i + rand() * 0.6];
    ledge(k, m, x - 0.24, x + 0.24, 4, 5.1, z - 0.18, z + 0.18, [0xf6cf3a, 0xd8343a, 0x2f6db3, 0xf1ede4, 0x2f9a5a][i % 5]);
    ledge(k, m, x - 0.15, x + 0.15, 5.1, 5.5, z - 0.15, z + 0.15, i % 3 ? 0xf0c8a4 : 0xa86f4a);
  }
  k.beam(new THREE.Vector3(0, 6, 4.2).applyMatrix4(m), new THREE.Vector3(0, 11, 4.2).applyMatrix4(m), 0.18, WHITE);
  const n = dressLine(k, m, [0, 2.4, 13.4], [0, 11, 4.2], 0.8, 0.3);
  dressLine(k, m, [0, 11, 4.2], [0, 3, -12.8], 0.8, 0.6, n);
}
