/**
 * Lyon — sol de la ville : quartiers plats (pavés clairs) découpés par le Rhône et la Saône (quais hauts,
 * bas-ports, eau), collines de Fourvière et de la Croix-Rousse (grilles de hauteurs qui épousent la
 * piste : remblai côté aval, déblai côté amont, crête au-dessus du tunnel), place Bellecour, et les
 * calques posés sur la route (flaques, sol de la traboule).
 */
import * as THREE from 'three';
import { GeometryBatch, mulberry32, type TrackSpline } from '../../TrackBuilder';
import type { GroundKind } from '../common/groundDetail';
import { PAL } from './kit';
import {
  BELLECOUR,
  CITY_Y,
  LOW_QUAI_WIDTH,
  LOW_QUAI_Y,
  PUDDLES,
  RIVERS,
  TUNNEL,
  WATER_Y,
  WORLD_HALF,
} from './layout';
import type { Traboule } from './surfaces';

const UP = new THREE.Vector3(0, 1, 0);

function smooth01(t: number): number {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
}

/** smoothstep entre e0 (→0) et e1 (→1), e0 > e1 accepté. */
function step(e0: number, e1: number, x: number): number {
  return smooth01((x - e0) / (e1 - e0));
}

/** Quad horizontal (x0..x1, z0..z1) à la hauteur y. */
function flatRect(batch: GeometryBatch, x0: number, x1: number, z0: number, z1: number, y: number, color: number): void {
  const c = new THREE.Color(color);
  batch.quad(
    new THREE.Vector3(x0, y, z0),
    new THREE.Vector3(x1, y, z0),
    new THREE.Vector3(x1, y, z1),
    new THREE.Vector3(x0, y, z1),
    c,
    UP,
  );
}

/** Mur vertical nord-sud à l'abscisse x, de y0 à y1, face orientée vers `facingX` (±1). */
function wallNS(batch: GeometryBatch, x: number, y0: number, y1: number, facingX: number, color: number): void {
  const c = new THREE.Color(color);
  const h = WORLD_HALF;
  batch.quad(
    new THREE.Vector3(x, y0, -h),
    new THREE.Vector3(x, y0, h),
    new THREE.Vector3(x, y1, h),
    new THREE.Vector3(x, y1, -h),
    c,
    new THREE.Vector3(facingX, 0, 0),
  );
}

export interface HeightField {
  /** Hauteur du relief (collines) en (x, z), ou CITY_Y en plaine. Pour poser le décor. */
  heightAt(x: number, z: number): number;
}

interface HillSpec {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  step: number;
  height: (x: number, z: number) => number;
  colors: number[];
  /** Case à laisser ouverte (bouche de tunnel) : le relief n'y est pas dessiné. */
  open?: (x: number, z: number) => boolean;
}

/** Interaction relief ↔ piste : chaussée calée sous la route, remblai (aval) et déblai (amont) bornés. */
function fitToTrack(spline: TrackSpline, x: number, z: number, base: number, tmp: THREE.Vector3): number {
  const pr = spline.project(tmp.set(x, 0, z));
  const d = Math.abs(pr.lateral);
  const W = spline.wallHalfWidth;
  const s = pr.t * spline.length;
  // Sous la chaussée : hauteur relevée (dévers) au latéral du point, marge élargie par le dévers (la grille
  // de 5 m coupe le pli du bord intérieur) ; au-delà des murs : niveau d'origine (le dévers s'arrête aux murs).
  if (d <= W + 0.6) {
    const tb = Math.abs(spline.bankTanAt(s));
    return spline.surfaceY(s, Math.max(-W, Math.min(W, pr.lateral))) - 0.15 - 1.5 * tb;
  }
  const ty = spline.baseY(s);
  const k = d - W - 0.6;
  const fill = ty - 0.15 - 0.6 * k;
  const cut = ty + 0.3 + 1.0 * k;
  return Math.min(Math.max(base, fill), cut);
}

const BURIED = -0.3;
/** Verts des pentes, proches l'un de l'autre : pas de damier. */
const HILL_GREENS = [0x7a9f52, 0x74994e, 0x80a556] as const;

function buildHill(batch: GeometryBatch, spec: HillSpec, rand: () => number): Float32Array {
  const nx = Math.ceil((spec.x1 - spec.x0) / spec.step);
  const nz = Math.ceil((spec.z1 - spec.z0) / spec.step);
  const H = new Float32Array((nx + 1) * (nz + 1));
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const idx = j * (nx + 1) + i;
      if (i === 0 || j === 0 || i === nx || j === nz) {
        H[idx] = BURIED;
        continue;
      }
      const x = spec.x0 + i * spec.step;
      const z = spec.z0 + j * spec.step;
      const h = spec.height(x, z);
      H[idx] = h < 0.12 ? BURIED : h;
    }
  }
  const c = new THREE.Color();
  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();
  const vd = new THREE.Vector3();
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const h00 = H[j * (nx + 1) + i];
      const h10 = H[j * (nx + 1) + i + 1];
      const h01 = H[(j + 1) * (nx + 1) + i];
      const h11 = H[(j + 1) * (nx + 1) + i + 1];
      if (h00 <= BURIED && h10 <= BURIED && h01 <= BURIED && h11 <= BURIED) continue;
      const x = spec.x0 + i * spec.step;
      const z = spec.z0 + j * spec.step;
      if (spec.open?.(x + spec.step / 2, z + spec.step / 2)) continue;
      const avg = (h00 + h10 + h01 + h11) / 4;
      const col = avg < 1.2 ? PAL.ground : spec.colors[Math.floor(rand() * spec.colors.length)];
      c.setHex(col);
      va.set(x, h00, z);
      vb.set(x + spec.step, h10, z);
      vc.set(x + spec.step, h11, z + spec.step);
      vd.set(x, h01, z + spec.step);
      batch.quad(va, vb, vc, vd, c, UP);
    }
  }
  return H;
}

/** Échantillonne une grille de hauteurs (bilinéaire). */
function sampleGrid(spec: HillSpec, H: Float32Array, x: number, z: number): number | null {
  if (x <= spec.x0 || x >= spec.x1 || z <= spec.z0 || z >= spec.z1) return null;
  const nx = Math.ceil((spec.x1 - spec.x0) / spec.step);
  const fx = (x - spec.x0) / spec.step;
  const fz = (z - spec.z0) / spec.step;
  const i = Math.floor(fx);
  const j = Math.floor(fz);
  const u = fx - i;
  const w = fz - j;
  const h = (ii: number, jj: number): number => H[jj * (nx + 1) + ii];
  return (
    h(i, j) * (1 - u) * (1 - w) + h(i + 1, j) * u * (1 - w) + h(i, j + 1) * (1 - u) * w + h(i + 1, j + 1) * u * w
  );
}

/** Couleurs de sol, associées à un motif (dalles, pavés, herbe ou sable). */
const KINDS = new Map<number, GroundKind>([
  [PAL.ground, 'slab'], [PAL.quaiLow, 'sett'], [PAL.bellecour, 'grass'], ...HILL_GREENS.map((h) => [h, 'grass'] as const),
]);
export const groundKind = (hex: number): GroundKind => KINDS.get(hex) ?? 'none';

export interface TerrainResult extends HeightField {
  ground: THREE.BufferGeometry;
  water: THREE.BufferGeometry;
  overlays: THREE.BufferGeometry;
}

export function buildLyonTerrain(spline: TrackSpline, trab: Traboule): TerrainResult {
  const rand = mulberry32(6901);
  const ground = new GeometryBatch();
  const tmp = new THREE.Vector3();
  const L = spline.length;
  const W = spline.wallHalfWidth;
  const h = WORLD_HALF;

  // --- Quartiers plats (rive droite de la Saône, Presqu'île, rive gauche du Rhône)
  const banks = RIVERS.map((r) => ({ west: r.x - r.halfWidth, east: r.x + r.halfWidth, r }));
  const cuts = [-h, ...banks.flatMap((b) => [b.west, b.east]), h];
  for (let k = 0; k + 1 < cuts.length; k += 2) flatRect(ground, cuts[k], cuts[k + 1], -h, h, CITY_Y, PAL.ground);

  // --- Quais hauts, bas-ports, quais bas
  for (const b of banks) {
    wallNS(ground, b.west, LOW_QUAI_Y, CITY_Y, 1, PAL.quai);
    wallNS(ground, b.east, LOW_QUAI_Y, CITY_Y, -1, PAL.quai);
    flatRect(ground, b.west, b.west + LOW_QUAI_WIDTH, -h, h, LOW_QUAI_Y, PAL.quaiLow);
    flatRect(ground, b.east - LOW_QUAI_WIDTH, b.east, -h, h, LOW_QUAI_Y, PAL.quaiLow);
    wallNS(ground, b.west + LOW_QUAI_WIDTH, WATER_Y - 0.4, LOW_QUAI_Y, 1, PAL.quai);
    wallNS(ground, b.east - LOW_QUAI_WIDTH, WATER_Y - 0.4, LOW_QUAI_Y, -1, PAL.quai);
  }

  // --- Place Bellecour (sable rose/ocre-rouge)
  flatRect(ground, BELLECOUR.x0, BELLECOUR.x1, BELLECOUR.z0, BELLECOUR.z1, CITY_Y + 0.025, PAL.bellecour);

  // --- Colline de Fourvière : monte vers le nord et l'ouest, retombe vers la Saône.
  const fourviere: HillSpec = {
    x0: -345,
    x1: -95,
    z0: -275,
    z1: 45,
    step: 4,
    colors: [HILL_GREENS[0], HILL_GREENS[1], HILL_GREENS[0], HILL_GREENS[2]],
    height: (x, z) => {
      const base =
        Math.min(24, Math.max(0, (20 - z) * 0.17)) * step(-97, -165, x) * step(-345, -292, x) * step(-275, -222, z);
      return fitToTrack(spline, x, z, base, tmp);
    },
  };
  const fourH = buildHill(ground, fourviere, rand);

  // --- Colline de la Croix-Rousse : plateau elliptique + crête couvrant le tunnel.
  const croix: HillSpec = {
    x0: -25,
    x1: 138,
    z0: -250,
    z1: -32,
    step: 5,
    colors: [HILL_GREENS[0], HILL_GREENS[2]],
    // La grille passe du niveau de la rue à la crête (11,5 m) en une seule case : sans cette ouverture, ce pan de talus
    // bouchait l'entrée du tunnel. Le portail de pierre (± 29 m, haut de 15 m) couvre le bord du trou.
    open: (x, z) => {
      const pr = spline.project(tmp.set(x, 0, z));
      const s = pr.t * L;
      return Math.abs(pr.lateral) < W + 4.5 && ((s > TUNNEL.s0 - 7 && s < TUNNEL.s0 + 4) || (s > TUNNEL.s1 - 4 && s < TUNNEL.s1 + 7));
    },
    height: (x, z) => {
      const r = Math.hypot((x - 68) / 72, (z + 138) / 92);
      const base = 22 * smooth01((1 - r) / 0.45);
      const pr = spline.project(tmp.set(x, 0, z));
      const s = pr.t * L;
      const d = Math.abs(pr.lateral);
      if (s >= TUNNEL.s0 && s <= TUNNEL.s1) {
        const ridge = d <= W + 3 ? 11.5 : 11.5 - 0.7 * (d - W - 3);
        return Math.max(base, ridge);
      }
      return fitToTrack(spline, x, z, base, tmp);
    },
  };
  const croixH = buildHill(ground, croix, rand);

  // --- Eau (Rhône, Saône)
  const water = new GeometryBatch();
  for (const b of banks) flatRect(water, b.west, b.east, -h, h, WATER_Y, b.r.color);

  // --- Calques sur la route : flaques, sol de la traboule, allées de Bellecour
  const ov = new GeometryBatch();
  const cA = new THREE.Color(PAL.cobbleA);
  const cB = new THREE.Color(PAL.cobbleB);
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const corner = (s: number, lat: number, dy: number, out: THREE.Vector3): THREE.Vector3 => {
    spline.frameAt(s, p, t, r);
    return out.set(p.x + r.x * lat, p.y + dy, p.z + r.z * lat);
  };
  const q0 = new THREE.Vector3();
  const q1 = new THREE.Vector3();
  const q2 = new THREE.Vector3();
  const q3 = new THREE.Vector3();
  for (const pd of PUDDLES) {
    const n = 14;
    for (const [scale, dy, col] of [
      [1, 0.05, PAL.puddle],
      [0.45, 0.056, PAL.puddleLight],
    ] as const) {
      const cc = new THREE.Color(col);
      const centre = corner(pd.s, pd.lat, dy, new THREE.Vector3());
      for (let k = 0; k < n; k++) {
        const a0 = (k / n) * Math.PI * 2;
        const a1 = ((k + 1) / n) * Math.PI * 2;
        corner(pd.s + Math.cos(a0) * pd.a * scale, pd.lat + Math.sin(a0) * pd.b * scale, dy, q0);
        corner(pd.s + Math.cos(a1) * pd.a * scale, pd.lat + Math.sin(a1) * pd.b * scale, dy, q1);
        ov.tri(centre, q0, q1, cc, UP);
      }
    }
  }
  {
    const hw = trab.halfWidth;
    const cols = 6;
    const du = 1.1;
    for (let u = 0, j = 0; u < trab.len; u += du, j++) {
      const u1 = Math.min(trab.len, u + du);
      for (let c = 0; c < cols; c++) {
        const va = -hw + (2 * hw * c) / cols;
        const vb = va + (2 * hw) / cols;
        const cx = trab.a.x + trab.dir.x * (u + du / 2) + trab.right.x * (va + vb) * 0.5;
        const cz = trab.a.z + trab.dir.z * (u + du / 2) + trab.right.z * (va + vb) * 0.5;
        if (spline.lateralOf(cx, cz) <= spline.roadHalfWidth + 0.3) continue;
        const P = (uu: number, vv: number, out: THREE.Vector3): THREE.Vector3 =>
          out.set(
            trab.a.x + trab.dir.x * uu + trab.right.x * vv,
            trab.floorY(uu) + 0.045,
            trab.a.z + trab.dir.z * uu + trab.right.z * vv,
          );
        ov.quad(P(u, va, q0), P(u1, va, q1), P(u1, vb, q2), P(u, vb, q3), (c + j) % 2 === 0 ? cA : cB, UP);
      }
    }
  }
  {
    const B = BELLECOUR;
    const y = CITY_Y + 0.04;
    const band = 2.2;
    flatRect(ov, B.x0 + 2, B.x1 - 2, B.z0 + 2, B.z0 + 2 + band, y, PAL.bellecourPath);
    flatRect(ov, B.x0 + 2, B.x1 - 2, B.z1 - 2 - band, B.z1 - 2, y, PAL.bellecourPath);
    flatRect(ov, B.x0 + 2, B.x0 + 2 + band, B.z0 + 2, B.z1 - 2, y, PAL.bellecourPath);
    flatRect(ov, B.x1 - 2 - band, B.x1 - 2, B.z0 + 2, B.z1 - 2, y, PAL.bellecourPath);
  }

  const heightAt = (x: number, z: number): number => {
    const a = sampleGrid(fourviere, fourH, x, z);
    if (a !== null && a > CITY_Y) return a;
    const b = sampleGrid(croix, croixH, x, z);
    if (b !== null && b > CITY_Y) return b;
    return CITY_Y;
  };

  return { ground: ground.build(), water: water.build(), overlays: ov.build(), heightAt };
}
