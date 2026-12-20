/**
 * Marseille — relief et sol : colline de la Bonne Mère (rocher calcaire + garrigue), butte du Panier,
 * ville basse plate (quais, Canebière), Vieux-Port, passe, Vallon des Auffes et mer (fond sous l'eau
 * opaque). Le sol épouse la piste : chaussée calée sous la route, remblai (aval) et déblai (amont)
 * bornés ; sous les ponts (viaduc des Auffes, passe), le sol reste au fond de l'eau.
 *
 * Maillage : une grille (10 m) + des « accotements » qui suivent la piste et l'escalier du raccourci
 * (échantillons latéraux serrés près des murs) ; les cellules de grille trop proches sont retirées.
 * 1 maillage de sol (matériau terrain du builder) + 1 maillage d'eau.
 */
import * as THREE from 'three';
import { GeometryBatch, type TrackSpline } from '../../TrackBuilder';
import { MRS, inBox, step } from './kit';
import { AUFFES, CHANNEL, CITY_Y, MARSEILLE, PORT, SEABED_Y, SEA_Y, coastX } from './layout';

/** Couloir (escalier du Panier) : axe rectiligne, sol interpolé. */
export interface StairBand {
  x0: number;
  x1: number;
  z: number;
  y0: number;
  y1: number;
  half: number;
}

export interface MarseilleTerrain {
  ground: THREE.BufferGeometry;
  water: THREE.BufferGeometry;
  /** Hauteur du sol visuel (piste, relief, fond marin) — pour poser le décor. */
  heightAt(x: number, z: number): number;
  /** Relief « nu » (sans ajustement à la piste). */
  baseAt(x: number, z: number): number;
  /** Vrai si (x, z) est dans l'eau (port, passe, crique, mer). */
  isWater(x: number, z: number): boolean;
  triangles: number;
}

const GRID = { x0: -500, x1: 250, z0: -340, z1: 390, step: 10 } as const;
const VERGE = [0.5, 2, 4, 7, 11, 16] as const;
const FILL_SLOPE = 0.85;
const CUT_SLOPE = 1.1;

function gauss(x: number, z: number, cx: number, cz: number, s: number): number {
  const d2 = (x - cx) ** 2 + (z - cz) ** 2;
  return Math.exp(-d2 / (2 * s * s));
}

function distToRect(b: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number): number {
  const dx = Math.max(b.x0 - x, 0, x - b.x1);
  const dz = Math.max(b.z0 - z, 0, z - b.z1);
  return Math.hypot(dx, dz);
}

export function isWaterXZ(x: number, z: number): boolean {
  if (x < coastX(z) && !inBox(MARSEILLE.j4, x, z)) return true;
  return inBox(PORT, x, z) || inBox(CHANNEL, x, z) || inBox(AUFFES, x, z);
}

/** Relief nu : collines, ville, mer. */
export function baseHeight(x: number, z: number): number {
  if (inBox(MARSEILLE.j4, x, z)) return MARSEILLE.j4.y;
  if (isWaterXZ(x, z)) return SEABED_Y;
  const g = MARSEILLE.garde;
  const rockPeak = (g.y + 1) * gauss(x, z, g.x, g.z, 34);
  const broad = 22 * gauss(x, z, -150, 250, 140);
  const panier = 15 * gauss(x, z, -195, -238, 80);
  const portFade = step(22, 120, Math.min(distToRect(PORT, x, z), distToRect(CHANNEL, x, z) + 10));
  // bords de la grille : retour au niveau de la ville
  const edge =
    step(GRID.x1, GRID.x1 - 60, x) * step(GRID.z0, GRID.z0 + 60, z) * step(GRID.z1, GRID.z1 - 70, z);
  const hills = Math.max(rockPeak, broad * portFade, panier * portFade) * edge;
  // la côte : petite falaise blanche
  const shore = step(0, 10, x - coastX(z));
  return CITY_Y + hills * (0.35 + 0.65 * shore) + (shore < 1 ? -1.2 * (1 - shore) : 0);
}

export function buildMarseilleTerrain(
  spline: TrackSpline,
  bridges: ReadonlyArray<readonly [number, number]>,
  stairs: StairBand,
): MarseilleTerrain {
  const W = spline.wallHalfWidth;
  const L = spline.length;
  const tmp = new THREE.Vector3();
  const inBridge = (s: number): boolean => bridges.some(([a, b]) => s >= a && s <= b);

  const stairFloor = (x: number): number => {
    const f = Math.min(1, Math.max(0, (x - stairs.x0) / (stairs.x1 - stairs.x0)));
    return stairs.y0 + (stairs.y1 - stairs.y0) * f;
  };

  const heightAt = (x: number, z: number): number => {
    const base = baseHeight(x, z);
    const pr = spline.project(tmp.set(x, 0, z));
    const s = pr.t * L;
    const d = Math.abs(pr.lateral);
    const lat = Math.max(-W, Math.min(W, pr.lateral));
    const ty = spline.surfaceY(s, lat);
    const bridge = inBridge(s);
    let h: number;
    if (d <= W + 0.6) {
      h = bridge ? Math.min(base, ty - 3) : ty - 0.2;
    } else {
      const k = d - W - 0.6;
      const fill = bridge ? -Infinity : ty - 0.2 - FILL_SLOPE * k;
      const cut = ty + 0.3 + CUT_SLOPE * k;
      h = Math.min(Math.max(base, fill), cut);
    }
    // Escalier du Panier : rue encaissée au niveau du couloir
    if (x > stairs.x0 - 4 && x < stairs.x1 + 4 && d > W + 0.6) {
      const v = Math.abs(z - stairs.z);
      const fy = stairFloor(x) - 0.12;
      if (v <= stairs.half + 1.5) h = fy;
      else if (v < stairs.half + 9) {
        const f = (v - stairs.half - 1.5) / 7.5;
        h = Math.min(h, fy + (h - fy) * f + 0.4 * f);
        h = Math.max(h, fy);
      }
    }
    return h;
  };

  // ------------------------------------------------------------------ Couleurs
  const C = (hex: number): THREE.Color => new THREE.Color(hex);
  const cols = {
    seabed: C(0x2f6f86),
    sand: C(MRS.sand),
    rock: C(MRS.rock),
    rockShade: C(MRS.rockShade),
    quay: C(MRS.quay),
    pave: C(MRS.pavement),
    garrigue: C(MRS.garrigue),
    olive: C(MRS.olive),
    oliveDark: C(MRS.oliveDark),
    stair: C(0xe7dcc4),
  };
  const urban = (x: number, z: number): boolean =>
    (z < -112 && x > -345 && x < 30) || (x > -20 && z < 30) || inBox({ x0: -190, x1: 40, z0: 20, z1: 75 }, x, z);
  const colorFor = (cx: number, cy: number, cz: number, ny: number): THREE.Color => {
    if (cy < SEA_Y - 0.25) return cy < SEA_Y - 2 ? cols.seabed : cols.sand;
    const hash = Math.abs(Math.sin(cx * 12.9898 + cz * 78.233) * 43758.5453) % 1;
    if (ny < 0.72) return hash < 0.5 ? cols.rock : cols.rockShade;
    if (Math.abs(cz - stairs.z) < stairs.half + 1.6 && cx > stairs.x0 && cx < stairs.x1) return cols.stair;
    if (cy < SEA_Y + 1.2 && cx < coastX(cz) + 14) return cols.sand;
    if (urban(cx, cz) || cy < 1.0) return hash < 0.5 ? cols.pave : cols.quay;
    if (ny < 0.86) return hash < 0.6 ? cols.rock : cols.garrigue;
    return hash < 0.34 ? cols.olive : hash < 0.6 ? cols.oliveDark : cols.garrigue;
  };

  const batch = new GeometryBatch();
  const up = new THREE.Vector3(0, 1, 0);
  const _n = new THREE.Vector3();
  const _e1 = new THREE.Vector3();
  const _e2 = new THREE.Vector3();
  let tris = 0;
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): void => {
    _e1.subVectors(b, a);
    _e2.subVectors(c, a);
    _n.crossVectors(_e1, _e2).normalize();
    const ny = Math.abs(_n.y);
    const col = colorFor((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3, ny);
    batch.tri(a, b, c, col, up);
    tris++;
  };
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3): void => {
    tri(a, b, c);
    tri(a, c, d);
  };

  // ------------------------------------------------------------------ Accotements de la piste
  {
    const ds = 4;
    const nS = Math.ceil(L / ds);
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    const rows: THREE.Vector3[][] = [];
    const lats = [...VERGE.map((o) => -(W + o)).reverse(), ...VERGE.map((o) => W + o)];
    for (let i = 0; i <= nS; i++) {
      const s = ((i * L) / nS) % L;
      spline.frameAt(s, p, t, r);
      rows.push(
        lats.map((lat) => {
          const x = p.x + r.x * lat;
          const z = p.z + r.z * lat;
          return new THREE.Vector3(x, heightAt(x, z), z);
        }),
      );
    }
    const half = VERGE.length;
    for (let i = 0; i < nS; i++) {
      const A = rows[i];
      const B = rows[i + 1];
      for (let k = 0; k < lats.length - 1; k++) {
        if (k === half - 1) continue; // la route (builder)
        quad(A[k], B[k], B[k + 1], A[k + 1]);
      }
    }
  }

  // ------------------------------------------------------------------ Bande de l'escalier
  const stairLats = [-16, -11, -7.5, -stairs.half - 1.5, -stairs.half, 0, stairs.half, stairs.half + 1.5, 7.5, 11, 16];
  {
    const nX = Math.ceil((stairs.x1 - stairs.x0) / 3);
    const rows: THREE.Vector3[][] = [];
    for (let i = 0; i <= nX; i++) {
      const x = stairs.x0 + ((stairs.x1 - stairs.x0) * i) / nX;
      rows.push(stairLats.map((v) => new THREE.Vector3(x, heightAt(x, stairs.z + v), stairs.z + v)));
    }
    for (let i = 0; i < nX; i++) {
      for (let k = 0; k < stairLats.length - 1; k++) {
        const a = rows[i][k];
        const b = rows[i + 1][k];
        const c = rows[i + 1][k + 1];
        const d = rows[i][k + 1];
        // pas de sol sur la chaussée principale (aux deux bouches)
        const mid = (a.x + c.x) / 2;
        const midZ = (a.z + c.z) / 2;
        if (Math.abs(spline.lateralOf(mid, midZ)) < W + 0.6) continue;
        quad(a, b, c, d);
      }
    }
  }

  // ------------------------------------------------------------------ Grille
  {
    const st = GRID.step;
    const nx = Math.round((GRID.x1 - GRID.x0) / st);
    const nz = Math.round((GRID.z1 - GRID.z0) / st);
    const H = new Float32Array((nx + 1) * (nz + 1));
    const near = new Uint8Array((nx + 1) * (nz + 1));
    const reach = st * Math.SQRT2;
    for (let j = 0; j <= nz; j++) {
      for (let i = 0; i <= nx; i++) {
        const x = GRID.x0 + i * st;
        const z = GRID.z0 + j * st;
        const idx = j * (nx + 1) + i;
        H[idx] = heightAt(x, z);
        const d = Math.abs(spline.lateralOf(x, z));
        const inStairs = x > stairs.x0 - 2 && x < stairs.x1 + 2 && Math.abs(z - stairs.z) < 16 - reach;
        near[idx] = d < W + VERGE[VERGE.length - 1] - reach || inStairs ? 1 : 0;
      }
    }
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const ids = [j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i];
        if (ids.some((q) => near[q])) continue;
        const x0 = GRID.x0 + i * st;
        const z0 = GRID.z0 + j * st;
        v[0].set(x0, H[ids[0]], z0);
        v[1].set(x0 + st, H[ids[1]], z0);
        v[2].set(x0 + st, H[ids[2]], z0 + st);
        v[3].set(x0, H[ids[3]], z0 + st);
        // tout sous l'eau : inutile (fond invisible)
        if (H[ids[0]] < SEA_Y - 1 && H[ids[1]] < SEA_Y - 1 && H[ids[2]] < SEA_Y - 1 && H[ids[3]] < SEA_Y - 1) continue;
        quad(v[0], v[1], v[2], v[3]);
      }
    }
  }

  // ------------------------------------------------------------------ Ville lointaine (plat)
  {
    const y = CITY_Y;
    const ring = (x0: number, x1: number, z0: number, z1: number): void => {
      quad(new THREE.Vector3(x0, y, z0), new THREE.Vector3(x1, y, z0), new THREE.Vector3(x1, y, z1), new THREE.Vector3(x0, y, z1));
    };
    ring(GRID.x1, 1300, -1300, 1300);
    for (let z = -1300; z < GRID.z0; z += 160) ring(Math.max(coastX(Math.min(GRID.z0, z + 160)), coastX(z)) - 2, GRID.x1, z, Math.min(GRID.z0, z + 160));
    for (let z = GRID.z1; z < 1300; z += 100) ring(Math.max(coastX(z), coastX(z + 100)) + 4, GRID.x1, z, z + 100);
  }

  // ------------------------------------------------------------------ Eau (mer + port), couleurs selon la côte
  const water = new GeometryBatch();
  {
    const st = 60;
    const x0 = -1500;
    const x1 = 300;
    const z0 = -1320;
    const z1 = 1320;
    const lagoon = C(MRS.lagoon);
    const sea = C(MRS.sea);
    const deep = C(MRS.seaDeep);
    const port = C(0x2a8fa6);
    const c = new THREE.Color();
    for (let z = z0; z < z1; z += st) {
      for (let x = x0; x < x1; x += st) {
        const cx = x + st / 2;
        const cz = z + st / 2;
        const dc = coastX(cz) - cx;
        if (dc < -30 && !inBox(PORT, cx, cz, 40) && !inBox(CHANNEL, cx, cz, 40) && !inBox(AUFFES, cx, cz, 40)) {
          // sous la terre : seules les cases proches de la côte ou des bassins sont utiles
          if (dc < -90) continue;
        }
        if (inBox(PORT, cx, cz, 30)) c.copy(port);
        else if (dc < 70) c.copy(lagoon);
        else if (dc < 260) c.copy(sea);
        else c.copy(deep);
        water.quad(
          new THREE.Vector3(x, SEA_Y, z),
          new THREE.Vector3(x + st, SEA_Y, z),
          new THREE.Vector3(x + st, SEA_Y, z + st),
          new THREE.Vector3(x, SEA_Y, z + st),
          c,
          up,
        );
      }
    }
  }

  return {
    ground: batch.build(),
    water: water.build(),
    heightAt,
    baseAt: baseHeight,
    isWater: isWaterXZ,
    triangles: tris,
  };
}
