/**
 * Monistrol — relief (heightfield low-poly facetté) qui remplace le sol plat de TrackBuilder.
 *
 * Terrain naturel : plateau vellave (PLATEAU_Y ± collines douces), butte du bourg et du château,
 * échancrure au nord de la Marmite (le château se voit depuis les gorges), montagnes au loin.
 * Le long de la piste : replat à la cote de la chaussée (−0.3 m) sur `terrace` m au-delà du mur,
 * puis talus (bourg, prés) ou falaise de granit (gorges, `slope` court) jusqu'au terrain naturel.
 * Le ruisseau et le lit du raccourci sont creusés dans le relief.
 *
 * Grille tensorielle (pas fin près du tracé, pas croissant au loin → pas de T-jonction), triangles
 * non indexés à normales plates, couleur par triangle (pente → granit, zone → mousse / pré / jardin).
 * 1 draw call (matériau `terrain`).
 */
import * as THREE from 'three';
import type { TrackSpline } from '../../TrackBuilder';
import {
  CHATEAU_NOTCH,
  MONISTROL_ZONES,
  PLATEAU_Y,
  TERRAIN_PROFILE,
  TOWN_HILL,
  WALL_HALF_WIDTH,
  inRange,
} from './layout';
import { STREAM_SHORTCUT } from './stream';
import { PAL, type DecorCtx, type StreamInfo } from './shared';
import type { Steps } from '../../../core/steps';

/** Pas de la grille fine (m) et marge autour du tracé. */
const FINE = 7;
const FINE_MARGIN = 95;
/** Demi-étendue du relief autour du centre du circuit (m). */
const FAR = 950;
/** Le relief passe sous la chaussée de cette valeur (m). */
const UNDER_ROAD = 0.3;

type Profile = { terrace: number; slope: number };
const P_TOWN = TERRAIN_PROFILE.town;
const P_WOODS = TERRAIN_PROFILE.woods;
const P_GORGE = TERRAIN_PROFILE.gorge;
const P_CLIMB = TERRAIN_PROFILE.climb;
/** Nœuds (t, profil) interpolés linéairement (transitions ≈ 45 m). */
const KNOTS: ReadonlyArray<readonly [number, Profile]> = [
  [0, P_TOWN],
  [0.185, P_TOWN],
  [0.215, P_WOODS],
  [0.285, P_WOODS],
  [0.315, P_GORGE],
  [0.62, P_GORGE],
  [0.65, P_CLIMB],
  [0.825, P_CLIMB],
  [0.855, P_TOWN],
  [1, P_TOWN],
];

const _prof = { terrace: 0, slope: 0 };
function profileAt(t: number): Profile {
  for (let i = 0; i < KNOTS.length - 1; i++) {
    const [ta, a] = KNOTS[i];
    const [tb, b] = KNOTS[i + 1];
    if (t >= ta && t <= tb) {
      const k = tb > ta ? (t - ta) / (tb - ta) : 0;
      _prof.terrace = a.terrace + (b.terrace - a.terrace) * k;
      _prof.slope = a.slope + (b.slope - a.slope) * k;
      return _prof;
    }
  }
  _prof.terrace = P_TOWN.terrace;
  _prof.slope = P_TOWN.slope;
  return _prof;
}

function smooth01(x: number): number {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
}

/** Terrain naturel (sans la piste). */
export function naturalHeight(x: number, z: number, cx: number, cz: number): number {
  let h = PLATEAU_Y + 2.2 * Math.sin(x * 0.019 + 1.3) * Math.cos(z * 0.016) + 1.4 * Math.sin((x + z) * 0.027);
  const dh2 = (x - TOWN_HILL.x) ** 2 + (z - TOWN_HILL.z) ** 2;
  h += TOWN_HILL.height * Math.exp(-dh2 / (TOWN_HILL.radius * TOWN_HILL.radius));
  const dn2 = (x - CHATEAU_NOTCH.x) ** 2 + (z - CHATEAU_NOTCH.z) ** 2;
  h -= CHATEAU_NOTCH.depth * Math.exp(-dn2 / (CHATEAU_NOTCH.radius * CHATEAU_NOTCH.radius));
  // Monts du Velay au loin
  const dc = Math.hypot(x - cx, z - cz);
  const far = smooth01((dc - 480) / 380);
  if (far > 0) h += far * (18 + 10 * Math.sin(Math.atan2(z - cz, x - cx) * 5 + 0.7) + 6 * Math.sin(dc * 0.011));
  return h;
}

/** Polyligne avec boîte englobante (creusement du ruisseau / du lit). */
interface Carve {
  pts: THREE.Vector3[];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Demi-largeur du fond plat (m). */
  flat: number;
  /** Pente des berges (m/m). */
  bank: number;
  /** Fond sous la cote de l'axe (m). */
  dy: number;
}

function makeCarve(pts: THREE.Vector3[], flat: number, bank: number, dy: number): Carve {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  return { pts, minX, maxX, minZ, maxZ, flat, bank, dy };
}

/** Plafond imposé par un creusement en (x, z) (Infinity si loin). */
function carveCap(c: Carve, x: number, z: number, reach: number): number {
  if (x < c.minX - reach || x > c.maxX + reach || z < c.minZ - reach || z > c.maxZ + reach) return Infinity;
  let best = Infinity;
  let by = 0;
  const p = c.pts;
  for (let i = 0; i + 1 < p.length; i++) {
    const ax = p[i].x;
    const az = p[i].z;
    const ex = p[i + 1].x - ax;
    const ez = p[i + 1].z - az;
    const l2 = ex * ex + ez * ez || 1e-9;
    let f = ((x - ax) * ex + (z - az) * ez) / l2;
    f = f < 0 ? 0 : f > 1 ? 1 : f;
    const qx = ax + ex * f - x;
    const qz = az + ez * f - z;
    const d = qx * qx + qz * qz;
    if (d < best) {
      best = d;
      by = p[i].y + (p[i + 1].y - p[i].y) * f;
    }
  }
  const d = Math.sqrt(best);
  if (d > reach) return Infinity;
  return by - c.dy + Math.max(0, d - c.flat) * c.bank;
}

export interface TerrainFn {
  (x: number, z: number): number;
}

/** Fonction de hauteur du relief (décor + maillage). */
export function createTerrainHeight(spline: TrackSpline, stream: StreamInfo, shortcutPath: THREE.Vector3[]): TerrainFn {
  const W = WALL_HALF_WIDTH;
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < spline.n; i++) {
    cx += spline.px[i];
    cz += spline.pz[i];
  }
  cx /= spline.n;
  cz /= spline.n;
  const carves: Carve[] = stream.parts.map((p) => makeCarve(p.pts, 3.6, 2.5, 0.3));
  // Lit du raccourci : fond plat large (la grille de 7 m ne doit jamais couvrir le lit), parois raides.
  carves.push(makeCarve(shortcutPath, STREAM_SHORTCUT.halfWidth + 3.2, 2.2, 0.12));
  const tmp = new THREE.Vector3();
  return (x: number, z: number): number => {
    const pr = spline.project(tmp.set(x, 0, z));
    const d = Math.abs(pr.lateral);
    // Sous la chaussée : hauteur relevée (dévers) au latéral du point, marge élargie par le dévers (pli du bord
    // intérieur entre deux nœuds de grille) ; au-delà des murs : niveau d'origine (le dévers s'arrête aux murs).
    const sp = pr.t * spline.length;
    const h =
      d <= W
        ? spline.surfaceY(sp, pr.lateral) - UNDER_ROAD - 1.5 * Math.abs(spline.bankTanAt(sp))
        : spline.baseY(sp) - UNDER_ROAD;
    const prof = profileAt(pr.t);
    let y: number;
    const edge = W + prof.terrace;
    if (d <= edge) y = h;
    else {
      const k = smooth01((d - edge) / prof.slope);
      y = h + (naturalHeight(x, z, cx, cz) - h) * k;
    }
    for (const c of carves) {
      const cap = carveCap(c, x, z, 30);
      if (cap < y) y = cap;
    }
    return y;
  };
}

/** Construit le maillage du relief (ajouté à `track.decor`). */
export function* addTerrain(ctx: DecorCtx): Steps<THREE.Mesh> {
  const { spline, track, L } = ctx;
  const W = WALL_HALF_WIDTH;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < spline.n; i++) {
    minX = Math.min(minX, spline.px[i]);
    maxX = Math.max(maxX, spline.px[i]);
    minZ = Math.min(minZ, spline.pz[i]);
    maxZ = Math.max(maxZ, spline.pz[i]);
    cx += spline.px[i];
    cz += spline.pz[i];
  }
  cx /= spline.n;
  cz /= spline.n;
  const axis = (lo: number, hi: number, c: number): number[] => {
    const a0 = lo - FINE_MARGIN;
    const a1 = hi + FINE_MARGIN;
    const n = Math.ceil((a1 - a0) / FINE);
    const out: number[] = [];
    for (let i = 0; i <= n; i++) out.push(a0 + i * FINE);
    // pas croissant vers l'extérieur
    let step = FINE;
    let v = a0;
    while (v > c - FAR) {
      step = Math.min(120, step * 1.45);
      v -= step;
      out.unshift(v);
    }
    step = FINE;
    v = out[out.length - 1];
    while (v < c + FAR) {
      step = Math.min(120, step * 1.45);
      v += step;
      out.push(v);
    }
    return out;
  };
  const xs = axis(minX, maxX, cx);
  const zs = axis(minZ, maxZ, cz);
  const nx = xs.length;
  const nz = zs.length;
  const H = new Float32Array(nx * nz);
  const D = new Float32Array(nx * nz); // |latéral|
  const Z = new Uint8Array(nx * nz); // zone : 0 plateau, 1 gorge, 2 bourg, 3 bois, 4 prés
  const tmp = new THREE.Vector3();
  yield;
  for (let j = 0; j < nz; j++) {
    if (j % 16 === 15) yield;
    for (let i = 0; i < nx; i++) {
      const x = xs[i];
      const z = zs[j];
      const k = j * nx + i;
      H[k] = ctx.height(x, z);
      const pr = spline.project(tmp.set(x, 0, z));
      const d = Math.abs(pr.lateral);
      D[k] = d;
      if (d > 70) Z[k] = 0;
      else if (inRange(pr.t, MONISTROL_ZONES.gorge)) Z[k] = 1;
      else if (inRange(pr.t, MONISTROL_ZONES.woods)) Z[k] = 3;
      else if (inRange(pr.t, MONISTROL_ZONES.climb)) Z[k] = 4;
      else Z[k] = 2;
    }
  }

  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  const pal = {
    meadow: new THREE.Color(PAL.meadow),
    meadowDark: new THREE.Color(PAL.meadowDark),
    hay: new THREE.Color(0xb9b25a),
    field: new THREE.Color(0x86b85a),
    moss: new THREE.Color(PAL.moss),
    mossDark: new THREE.Color(0x4a6a32),
    garden: new THREE.Color(0x8fa25a),
    woods: new THREE.Color(0x4c6a34),
    wet: new THREE.Color(0x5a5a48),
    // granit des falaises : gris-bleu à beige, plus froid que la pierre du bourg
    granite: new THREE.Color(0x8e8a8c),
    graniteLight: new THREE.Color(0xa7a09a),
    graniteDark: new THREE.Color(0x6c6a72),
    graniteBlue: new THREE.Color(0x7d8089),
    far: new THREE.Color(0x6b9a5a),
  };
  const hash = (a: number, b: number): number => {
    const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return h - Math.floor(h);
  };
  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const n = new THREE.Vector3();
  const tri = (ka: number, kb: number, kc: number, ia: number, ja: number, ib: number, jb: number, ic: number, jc: number): void => {
    // Sous la chaussée et les murs : inutile.
    if (D[ka] < W - 1 && D[kb] < W - 1 && D[kc] < W - 1) return;
    va.set(xs[ia], H[ka], zs[ja]);
    vb.set(xs[ib], H[kb], zs[jb]);
    vc.set(xs[ic], H[kc], zs[jc]);
    e1.subVectors(vb, va);
    e2.subVectors(vc, va);
    n.crossVectors(e1, e2);
    if (n.y < 0) {
      n.negate();
      pos.push(va.x, va.y, va.z, vc.x, vc.y, vc.z, vb.x, vb.y, vb.z);
    } else pos.push(va.x, va.y, va.z, vb.x, vb.y, vb.z, vc.x, vc.y, vc.z);
    n.normalize();
    const mx = (va.x + vb.x + vc.x) / 3;
    const mz = (va.z + vb.z + vc.z) / 3;
    const r = hash(Math.floor(mx / 5), Math.floor(mz / 5));
    const zone = Math.max(Z[ka], Z[kb], Z[kc]);
    const dMin = Math.min(D[ka], D[kb], D[kc]);
    if (n.y < 0.62) {
      // falaise / talus raide : granit
      c.copy(r < 0.35 ? pal.granite : r < 0.6 ? pal.graniteDark : r < 0.85 ? pal.graniteBlue : pal.graniteLight);
    } else if (n.y < 0.8) {
      c.copy(zone === 1 ? (r < 0.5 ? pal.graniteLight : pal.mossDark) : r < 0.4 ? pal.graniteLight : pal.meadowDark);
    } else if (dMin > 70) {
      const patch = Math.sin(mx * 0.021 + 0.4) * Math.cos(mz * 0.017 - 1.1) + 0.35 * Math.sin(mx * 0.06 - mz * 0.05);
      c.copy(patch > 0.75 ? pal.hay : patch > 0.35 ? pal.field : patch < -0.6 ? pal.meadowDark : pal.meadow);
      if (Math.hypot(mx - cx, mz - cz) > 600) c.lerp(pal.far, 0.6);
    } else if (zone === 1) c.copy(r < 0.3 ? pal.wet : r < 0.65 ? pal.moss : pal.mossDark);
    else if (zone === 2) c.copy(r < 0.5 ? pal.garden : pal.meadow);
    else if (zone === 3) c.copy(r < 0.5 ? pal.woods : pal.mossDark);
    else c.copy(r < 0.7 ? pal.meadow : pal.meadowDark);
    for (let q = 0; q < 3; q++) {
      nor.push(n.x, n.y, n.z);
      col.push(c.r, c.g, c.b);
    }
  };
  yield;
  for (let j = 0; j + 1 < nz; j++) {
    if (j % 32 === 31) yield;
    for (let i = 0; i + 1 < nx; i++) {
      const k00 = j * nx + i;
      const k10 = k00 + 1;
      const k01 = k00 + nx;
      const k11 = k01 + 1;
      // diagonale alternée (facettes moins régulières)
      if ((i + j) % 2 === 0) {
        tri(k00, k10, k11, i, j, i + 1, j, i + 1, j + 1);
        tri(k00, k11, k01, i, j, i + 1, j + 1, i, j + 1);
      } else {
        tri(k00, k10, k01, i, j, i + 1, j, i, j + 1);
        tri(k10, k11, k01, i + 1, j, i + 1, j + 1, i, j + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, track.materials.terrain);
  mesh.name = 'relief';
  mesh.userData.bankAware = true; // relief calé sur la chaussée relevée (createTerrainHeight)
  mesh.receiveShadow = true;
  track.decor.add(mesh);
  void L;
  return mesh;
}
