/**
 * Marseille — relief et sol : colline de la Bonne Mère (rocher calcaire + garrigue), crête habitée au sud, butte du
 * Panier, ville basse plate (quais, Canebière), Vieux-Port, passe, Vallon des Auffes et mer (fond sous l'eau
 * opaque). Le sol épouse la piste : chaussée calée sous la route, terrasse plate le long des murs (`shelf` : la place
 * d'une rangée de maisons), puis remblai (aval) et déblai (amont) bornés ; sous les ponts (viaduc des Auffes,
 * passe), le sol reste au fond de l'eau.
 *
 * Maillage : une grille (10 m) + des « accotements » qui suivent la piste et l'escalier du raccourci
 * (échantillons latéraux serrés près des murs) ; les cellules de grille trop proches sont retirées.
 * 1 maillage de sol (matériau terrain du builder) + 1 maillage d'eau.
 */
import * as THREE from 'three';
import type { TrackSpline } from '../../TrackBuilder';
import { DirectBatch } from '../londres/kit';
import type { GroundKind } from '../common/groundDetail';
import { MRS, inBox, step } from './kit';
import { AUFFES, CHANNEL, CITY_Y, MARSEILLE, PORT, SEABED_Y, SEA_Y, coastX } from './layout';
import type { Steps } from '../../../core/steps';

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
  /** Vrai si (x, z) est dans l'eau (port, passe, crique, mer). */
  isWater(x: number, z: number): boolean;
  triangles: number;
}

const GRID = { x0: -480, x1: 250, z0: -340, z1: 460, step: 10 } as const;
const VERGE = [0.45, 1.7, 6, 11, 16.5, 22] as const;
const FILL_SLOPE = 0.85;
const CUT_SLOPE = 1.1;
/** Largeur (m) de la terrasse plate le long des murs, là où passe une rangée de maisons. */
export const SHELF = 15;

/** Couleurs de sol, associées à un motif par `groundKind`. */
export const SOL = {
  pierre: 0xe0d1b0, pave: 0xc2ab88, bitume: 0x8d867c, garrigue: 0xa3a662, olive: 0x8d9c52, jardin: 0x86a350, ruelle: 0xd2c09c, sable: 0xe9d6a6,
} as const;
const KINDS = new Map<number, GroundKind>([
  [SOL.pierre, 'slab'], [SOL.pave, 'sett'], [SOL.bitume, 'asphalt'], [SOL.garrigue, 'grass'], [SOL.olive, 'grass'], [SOL.jardin, 'grass'], [SOL.ruelle, 'sett'], [SOL.sable, 'grass'],
]);
export const groundKind = (hex: number): GroundKind => KINDS.get(hex) ?? 'none';

/** Repère de piste du point le plus proche : abscisse et latéral signé (m). */
export interface TrackLoc {
  s: number;
  lat: number;
}

/**
 * Projection sur la piste pour les milliers de questions de la construction du décor : mêmes segments que
 * `TrackSpline.project`, mais on n'examine que les tronçons dont le cercle englobant peut être plus proche.
 * Objet retourné réutilisé.
 */
export function trackLocator(sp: TrackSpline): (x: number, z: number) => TrackLoc {
  const n = sp.n;
  const CH = 40;
  const m = Math.ceil(n / CH);
  const C = new Float64Array(m * 3);
  for (let c = 0; c < m; c++) {
    const mid = Math.min(n - 1, c * CH + CH / 2);
    let r = 0;
    for (let i = c * CH; i < Math.min(n, c * CH + CH); i++) r = Math.max(r, Math.hypot(sp.px[i] - sp.px[mid], sp.pz[i] - sp.pz[mid]));
    C.set([sp.px[mid], sp.pz[mid], r], c * 3);
  }
  const out: TrackLoc = { s: 0, lat: 0 };
  let last = 0;
  return (x, z) => {
    let best = Infinity;
    let reach = Infinity;
    let at = 0;
    const first = last;
    for (let k = 0; k < m; k++) {
      const c = (first + k) % m;
      const lim = reach + C[c * 3 + 2];
      if ((C[c * 3] - x) ** 2 + (C[c * 3 + 1] - z) ** 2 >= lim * lim) continue;
      for (let i = c * CH, e = Math.min(n, i + CH); i < e; i++) {
        const d = (sp.px[i] - x) ** 2 + (sp.pz[i] - z) ** 2;
        if (d < best) {
          best = d;
          at = i;
          last = c;
        }
      }
      reach = Math.sqrt(best);
    }
    let D = Infinity;
    for (const a of [(at + n - 1) % n, at]) {
      const b = (a + 1) % n;
      const ex = sp.px[b] - sp.px[a];
      const ez = sp.pz[b] - sp.pz[a];
      const l2 = ex * ex + ez * ez || 1e-9;
      const f = Math.min(1, Math.max(0, ((x - sp.px[a]) * ex + (z - sp.pz[a]) * ez) / l2));
      const qx = x - sp.px[a] - ex * f;
      const qz = z - sp.pz[a] - ez * f;
      const d = qx * qx + qz * qz;
      if (d >= D) continue;
      D = d;
      out.s = ((a + f) / n) * sp.length;
      out.lat = (Math.sign(-qx * ez + qz * ex) || 1) * Math.sqrt(d);
    }
    return out;
  };
}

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
  // crête habitée au sud : les rangées de villas montent derrière la route
  const crest = 33 * gauss(x, z, -90, 352, 58) + 27 * gauss(x, z, -215, 338, 46);
  const portFade = step(22, 120, Math.min(distToRect(PORT, x, z), distToRect(CHANNEL, x, z) + 10));
  // bords de la grille : retour au niveau de la ville
  const edge =
    step(GRID.x1, GRID.x1 - 60, x) * step(GRID.z0, GRID.z0 + 60, z) * step(GRID.z1, GRID.z1 - 70, z);
  const hills = Math.max(rockPeak, broad * portFade, panier * portFade, crest) * edge;
  // la côte : petite falaise blanche
  const shore = step(0, 10, x - coastX(z));
  return CITY_Y + hills * (0.35 + 0.65 * shore) + (shore < 1 ? -1.2 * (1 - shore) : 0);
}

export function* buildMarseilleTerrain(
  spline: TrackSpline,
  bridges: ReadonlyArray<readonly [number, number]>,
  stairs: StairBand,
): Steps<MarseilleTerrain> {
  const W = spline.wallHalfWidth;
  const L = spline.length;
  const locate = trackLocator(spline);
  const sAt = (x: number, z: number): number => locate(x, z).s;
  /** Bas-côtés sans terrasse : [s0, s1, côté, largeur] (épingles, rocher, mer, zone de vol). */
  const narrow: ReadonlyArray<readonly [number, number, 1 | -1, number]> = [
    [sAt(0, -76), sAt(-172, 38), 1, 2], // bord du Vieux-Port
    [sAt(-202, 108), sAt(-202, 176), -1, 2.5], // entre les branches de la montée
    [sAt(-166, 176), sAt(-166, 126), -1, 2.5],
    [sAt(-166, 176), sAt(-166, 126), 1, 2.5],
    [sAt(-130, 126), sAt(-130, 184), 1, 2.5],
    [sAt(-130, 152), sAt(-130, 226), -1, 4], // rocher de la Bonne Mère
    [sAt(-262, 256), sAt(-342, -134), -1, 2.5], // mer
    [sAt(-360, 146), sAt(-360, -66), 1, 2.5], // zone de vol, passe
  ];
  const shelfAt = (s: number, side: number): number => {
    let w: number = SHELF;
    for (const [a, b, sd, v] of narrow) {
      if (sd !== side) continue;
      const d = s < a ? a - s : s > b ? s - b : 0;
      w = Math.min(w, v + (SHELF - v) * step(0, 9, d));
    }
    return w;
  };
  const inBridge = (s: number): boolean => bridges.some(([a, b]) => s >= a && s <= b);

  const stairFloor = (x: number): number => {
    const f = Math.min(1, Math.max(0, (x - stairs.x0) / (stairs.x1 - stairs.x0)));
    return stairs.y0 + (stairs.y1 - stairs.y0) * f;
  };

  const heightAt = (x: number, z: number): number => {
    const base = baseHeight(x, z);
    const pr = locate(x, z);
    const s = pr.s;
    const d = Math.abs(pr.lat);
    const ty = spline.surfaceY(s, Math.max(-W, Math.min(W, pr.lat)));
    const bridge = inBridge(s);
    let h: number;
    if (d <= W + 0.6) {
      h = bridge ? Math.min(base, ty - 3) : ty - 0.2;
    } else {
      const k = Math.max(0, d - W - 0.6 - shelfAt(s, Math.sign(pr.lat)));
      const fill = bridge ? -Infinity : ty - 0.2 - FILL_SLOPE * k;
      const cut = ty - 0.12 + CUT_SLOPE * k;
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
    rock: C(MRS.rock),
    rockShade: C(0xd2c8b2),
    stair: C(SOL.pierre),
    ...(Object.fromEntries(Object.entries(SOL).map(([k, v]) => [k, C(v)])) as Record<keyof typeof SOL, THREE.Color>),
  };
  const garde = MARSEILLE.garde;
  /** Taches douces de 15 à 30 m : garrigue, herbe sèche, jardins. */
  const patch = (x: number, z: number): number => Math.sin(x * 0.11 + 1.7 * Math.sin(z * 0.07)) + Math.sin(z * 0.13 + 1.3 * Math.sin(x * 0.05));
  const colorFor = (cx: number, cy: number, cz: number, ny: number): THREE.Color => {
    if (cy < SEA_Y - 0.25) return cy < SEA_Y - 2 ? cols.seabed : cols.sable;
    const q = patch(cx, cz);
    if (Math.abs(cz - stairs.z) < stairs.half + 1.6 && cx > stairs.x0 && cx < stairs.x1) return cols.stair;
    const k = Math.abs(locate(cx, cz).lat) - W;
    if (k < 1.7) return cols.pierre;
    const wild = Math.hypot(cx - garde.x, cz - garde.z) < 46 || (cx < coastX(cz) + 26 && cz > -10);
    if (ny < (wild ? 0.8 : 0.66)) return q > 0 ? cols.rock : cols.rockShade;
    if (cy < SEA_Y + 1.6 && cx < coastX(cz) + 14) return cols.sable;
    if (wild) return q > 0.5 ? cols.rock : q > -0.6 ? cols.garrigue : cols.olive;
    if (cz > 400) return q > 0 ? cols.garrigue : cols.olive;
    if (cz < -112) return k < 11 ? cols.pave : cols.ruelle; // Panier
    if (cz < 72 || cy < 1.4) return cx > 14 && k > 15 ? cols.bitume : cols.pierre; // ville basse
    if (k < SHELF && k > 6) return cols.ruelle;
    return q > 0.9 ? cols.jardin : q > -0.2 ? cols.garrigue : cols.olive;
  };

  const batch = new DirectBatch();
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

  // ------------------------------------------------------------------ Sous-couche sombre de la chaussée
  {
    // cache les joints (≤ 1 cm) laissés par la soudure des bandes
    const n = Math.round(L / 3);
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const rr = new THREE.Vector3();
    const dark = C(0x4a443e);
    const at = (i: number, side: number): THREE.Vector3 => {
      const s = ((i % n) * L) / n;
      const lat = side * (W + 0.2);
      spline.frameAt(s, p, t, rr);
      return new THREE.Vector3(p.x + rr.x * lat, spline.baseY(s) - 0.08, p.z + rr.z * lat);
    };
    yield;
    for (let i = 0; i < n; i++) batch.quad(at(i, -1), at(i + 1, -1), at(i + 1, 1), at(i, 1), dark, up);
  }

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
          let x = p.x + r.x * lat;
          let z = p.z + r.z * lat;
          // entre deux portions voisines : la bande s'arrête juste après la ligne médiane
          const over = Math.abs(lat) - Math.abs(locate(x, z).lat);
          if (over > 1) {
            const l = lat - Math.sign(lat) * Math.max(0, over / 2 - 0.4);
            x = p.x + r.x * l;
            z = p.z + r.z * l;
          }
          return new THREE.Vector3(x, heightAt(x, z), z);
        }),
      );
    }
    yield;
    const half = VERGE.length;
    for (let i = 0; i < nS; i++) {
      const A = rows[i];
      const B = rows[i + 1];
      for (let k = 0; k < lats.length - 1; k++) {
        if (k === half - 1) continue; // la route (builder)
        // bande repliée au-delà de la ligne médiane : rien à dessiner
        if (Math.hypot(A[k].x - A[k + 1].x, A[k].z - A[k + 1].z) < 0.3 && Math.hypot(B[k].x - B[k + 1].x, B[k].z - B[k + 1].z) < 0.3) continue;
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
        if (Math.abs(locate(mid, midZ).lat) < W + 0.6) continue;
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
    yield;
    const reach = st * Math.SQRT2;
    for (let j = 0; j <= nz; j++) {
      for (let i = 0; i <= nx; i++) {
        const x = GRID.x0 + i * st;
        const z = GRID.z0 + j * st;
        const idx = j * (nx + 1) + i;
        H[idx] = heightAt(x, z);
        const d = Math.abs(locate(x, z).lat);
        const inStairs = x > stairs.x0 - 2 && x < stairs.x1 + 2 && Math.abs(z - stairs.z) < 16 - reach;
        near[idx] = d < W + VERGE[VERGE.length - 1] - reach || inStairs ? 1 : 0;
      }
    }
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    /** Pavé de n × n mailles : un seul quad s'il est plat (à 3 cm près), sinon redécoupé. */
    const patchAt = (i: number, j: number, n: number): void => {
      if (i >= nx || j >= nz) return;
      const e = i + n;
      const f = j + n;
      let whole = e <= nx && f <= nz;
      if (whole && n > 1) {
        const h00 = H[j * (nx + 1) + i];
        const dx = (H[j * (nx + 1) + e] - h00) / n;
        const dz = (H[f * (nx + 1) + i] - h00) / n;
        for (let b = j; b <= f && whole; b++) for (let a = i; a <= e && whole; a++) whole = !near[b * (nx + 1) + a] && Math.abs(H[b * (nx + 1) + a] - h00 - dx * (a - i) - dz * (b - j)) < 0.03;
      }
      if (!whole) {
        if (n === 1) return;
        const m = n / 2;
        patchAt(i, j, m);
        patchAt(i + m, j, m);
        patchAt(i, j + m, m);
        patchAt(i + m, j + m, m);
        return;
      }
      const ids = [j * (nx + 1) + i, j * (nx + 1) + e, f * (nx + 1) + e, f * (nx + 1) + i];
      if (ids.some((q) => near[q])) return;
      // tout sous l'eau : inutile (fond invisible)
      if (ids.every((q) => H[q] < SEA_Y - 1)) return;
      const [x0, x1, z0, z1] = [GRID.x0 + i * st, GRID.x0 + e * st, GRID.z0 + j * st, GRID.z0 + f * st];
      v[0].set(x0, H[ids[0]], z0);
      v[1].set(x1, H[ids[1]], z0);
      v[2].set(x1, H[ids[2]], z1);
      v[3].set(x0, H[ids[3]], z1);
      quad(v[0], v[1], v[2], v[3]);
    };
    yield;
    for (let j = 0; j < nz; j += 8) for (let i = 0; i < nx; i += 8) patchAt(i, j, 8);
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

  // ------------------------------------------------------------------ Eau (mer + port) : dégradé du lagon au large
  const water = new THREE.BufferGeometry();
  {
    const pos: number[] = [];
    const col: number[] = [];
    const stops: ReadonlyArray<readonly [number, THREE.Color]> = [[0, C(0x5fd3cc)], [22, C(MRS.lagoon)], [90, C(0x2498c4)], [260, C(MRS.sea)], [620, C(MRS.seaDeep)]];
    const port = [C(0x2a8fa6), C(0x3a9fb0), C(0x237f9a)];
    const c = new THREE.Color();
    const shade = (x: number, z: number): THREE.Color => {
      if (x > -188 && inBox(PORT, x, z, 40)) return port[Math.floor(Math.abs(Math.sin(x * 12.9 + z * 78.2)) * 43.7) % 3];
      const d = Math.max(0, coastX(z) - x) + 7 * Math.sin(x * 0.031 + z * 0.047);
      let i = 0;
      while (i + 2 < stops.length && d > stops[i + 1][0]) i++;
      const [d0, c0] = stops[i];
      const [d1, c1] = stops[i + 1];
      return c.copy(c0).lerp(c1, Math.min(1, Math.max(0, (d - d0) / (d1 - d0))));
    };
    const vert = (x: number, z: number, k: THREE.Color): void => {
      pos.push(x, SEA_Y, z);
      col.push(k.r, k.g, k.b);
    };
    const cell = (x0: number, z0: number, sx: number, sz: number): void => {
      for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]] as const) vert(x0 + a * sx, z0 + b * sz, shade(x0 + a * sx, z0 + b * sz));
    };
    // sous la terre : seules les cases proches de la côte ou des bassins sont utiles
    for (let z = -1320; z < 1320; z += 40)
      for (let x = -1500, sx = 160; x < -330; x += sx) {
        sx = x < -860 ? 160 : x < -500 ? 60 : 20;
        if (coastX(z + 20) - x > -60) cell(x, z, sx, 40);
      }
    for (let x = PORT.x0 - 1; x < PORT.x1; x += 12.9) for (let z = PORT.z0 - 1; z < PORT.z1; z += 12.5) cell(x, z, 12.9, 12.5);
    for (let x = -336; x < CHANNEL.x1; x += 15.2) for (let z = CHANNEL.z0 - 1; z < CHANNEL.z1; z += 14) cell(x, z, 15.2, 14);
    for (let z = AUFFES.z0 - 1; z < AUFFES.z1; z += 14) cell(-341, z, 9, 14);
    // éclats de soleil et écume au pied des rochers
    const foam = C(0xeafaf6);
    const flake = (x: number, z: number, w: number, l: number): void => {
      vert(x - w, z, foam);
      vert(x + (l % 1) - 0.5, z + l, foam);
      vert(x + w, z, foam);
    };
    for (let k = 0; k < 420; k++) {
      const h1 = Math.abs(Math.sin(k * 12.9898) * 43758.5453) % 1;
      const h2 = Math.abs(Math.sin(k * 78.233) * 12543.123) % 1;
      const n0 = pos.length;
      if (k < 90) flake(PORT.x0 + 4 + h1 * 158, PORT.z0 + 4 + h2 * 86, 0.22, 3 + h1 * 5);
      else {
        const z = -420 + h1 * 900;
        const d = k % 3 ? 14 + h2 * h2 * 330 : 1 + h2 * 5;
        flake(coastX(z) - d, z, k % 3 ? 0.35 + d * 0.004 : 0.9, 5 + h2 * 13);
      }
      for (let i = n0 + 1; i < pos.length; i += 3) pos[i] = SEA_Y + 0.04;
    }
    const nor = new Float32Array(pos.length);
    for (let i = 1; i < nor.length; i += 3) nor[i] = 1;
    water.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    water.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    water.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  }

  return {
    ground: batch.build(),
    water,
    heightAt,
    isWater: isWaterXZ,
    triangles: tris,
  };
}
