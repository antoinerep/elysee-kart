/**
 * Rome — raccourci du Forum de Trajan (Piazza Venezia).
 *
 * Couloir de terre de 8 m qui quitte la Via dei Fori Imperiali par une brèche dans le mur intérieur,
 * fait le tour serré (R 15) de la colonne Trajane au lieu du ½ tour R 35 de la place, puis rejoint les
 * ruelles. Implémenté comme la traboule de Lyon, mais sur une polyligne courbe :
 *  - `captures` : le point est dans le couloir (|v| ≤ demi-largeur − 0,5) et a quitté la chaussée
 *    (latéral principal > R), ou au-delà du mur principal près des bords du couloir ;
 *  - `project` renvoie un repère local (tangente du couloir, latéral décalé pour que la butée du Kart
 *    tombe sur les murets du couloir) et un t interpolé entre les points où le couloir quitte et
 *    rejoint la chaussée (t continu, portes de checkpoint franchies dans l'ordre).
 * Requêtes sans allocation.
 */
import * as THREE from 'three';
import type { TrackSpline } from '../../TrackBuilder';
import { GEO, Kit, ROME } from './kit';

/** Demi-largeur physique du couloir (m) : le kart (rayon 0,9) circule sur |v| ≤ 3,1. */
export const FORUM_CUT_HALF_WIDTH = 4;
/** Rayon du tour de la colonne Trajane (axe du couloir, m). */
export const FORUM_CUT_RADIUS = 15;
/** Tambour de colonne tombé à l'apex, côté intérieur (risque : force la trajectoire large). */
export const FORUM_CUT_DRUM = { phi: 180, v: 2.1, radius: 0.8 } as const;

export class ForumCut {
  /** Polyligne dense (≈ 1 m), y = 0. */
  readonly pts: THREE.Vector3[];
  /** Abscisse cumulée de chaque point. */
  readonly cum: Float64Array;
  readonly len: number;
  readonly halfWidth = FORUM_CUT_HALF_WIDTH;
  /** Abscisses du couloir où il quitte / rejoint la chaussée (latéral principal = R). */
  readonly uIn: number;
  readonly uOut: number;
  readonly tIn: number;
  readonly tOut: number;
  /** Abscisses où le couloir franchit le mur principal (brèches). */
  readonly uWallIn: number;
  readonly uWallOut: number;
  /** Repère de chaque segment (tangente unitaire). */
  private readonly dx: Float64Array;
  private readonly dz: Float64Array;
  private readonly minX: number;
  private readonly maxX: number;
  private readonly minZ: number;
  private readonly maxZ: number;
  /** Résultats de `locate`. */
  u = 0;
  v = 0;
  tx = 1;
  tz = 0;

  constructor(
    readonly spline: TrackSpline,
    control: THREE.Vector3[],
  ) {
    const curve = new THREE.CatmullRomCurve3(control, false, 'centripetal');
    const n = Math.max(8, Math.round(curve.getLength()));
    this.pts = curve.getSpacedPoints(n).map((p) => p.setY(0));
    const m = this.pts.length;
    this.cum = new Float64Array(m);
    this.dx = new Float64Array(m);
    this.dz = new Float64Array(m);
    for (let i = 1; i < m; i++) {
      const a = this.pts[i - 1];
      const b = this.pts[i];
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1e-6;
      this.cum[i] = this.cum[i - 1] + l;
      this.dx[i - 1] = (b.x - a.x) / l;
      this.dz[i - 1] = (b.z - a.z) / l;
    }
    this.dx[m - 1] = this.dx[m - 2];
    this.dz[m - 1] = this.dz[m - 2];
    this.len = this.cum[m - 1];
    const R = spline.roadHalfWidth;
    const W = spline.wallHalfWidth;
    const lat = this.pts.map((p) => spline.lateralOf(p.x, p.z));
    const first = (pred: (l: number) => boolean): number => {
      for (let i = 0; i < m; i++) if (pred(lat[i])) return i;
      return 0;
    };
    const last = (pred: (l: number) => boolean): number => {
      for (let i = m - 1; i >= 0; i--) if (pred(lat[i])) return i;
      return m - 1;
    };
    const iIn = first((l) => l > R);
    const iOut = last((l) => l > R);
    this.uIn = this.cum[iIn];
    this.uOut = this.cum[iOut];
    this.uWallIn = this.cum[first((l) => l > W)];
    this.uWallOut = this.cum[last((l) => l > W)];
    const tmp = new THREE.Vector3();
    this.tIn = spline.project(tmp.copy(this.pts[iIn])).t;
    this.tOut = spline.project(tmp.copy(this.pts[iOut])).t;
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (const p of this.pts) {
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      z0 = Math.min(z0, p.z);
      z1 = Math.max(z1, p.z);
    }
    const pad = this.halfWidth + 4;
    this.minX = x0 - pad;
    this.maxX = x1 + pad;
    this.minZ = z0 - pad;
    this.maxZ = z1 + pad;
  }

  /** Point du couloir à l'abscisse u et au latéral v (+ à droite du sens de parcours). */
  pointAt(u: number, v: number, out = new THREE.Vector3()): THREE.Vector3 {
    const i = this.indexAt(u);
    const f = (u - this.cum[i]) / Math.max(1e-6, this.cum[i + 1] - this.cum[i]);
    const a = this.pts[i];
    const b = this.pts[i + 1];
    out.set(a.x + (b.x - a.x) * f, 0, a.z + (b.z - a.z) * f);
    return out.set(out.x - this.dz[i] * v, 0, out.z + this.dx[i] * v);
  }

  /** Tangente unitaire à l'abscisse u. */
  tangentAt(u: number, out = new THREE.Vector3()): THREE.Vector3 {
    const i = this.indexAt(u);
    return out.set(this.dx[i], 0, this.dz[i]);
  }

  private indexAt(u: number): number {
    const m = this.pts.length;
    let lo = 0;
    let hi = m - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.cum[mid] <= u) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  /** Coordonnées locales (u, v) du point le plus proche du couloir ; false si loin. */
  locate(x: number, z: number): boolean {
    if (x < this.minX || x > this.maxX || z < this.minZ || z > this.maxZ) return false;
    const pts = this.pts;
    let best = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const ex = this.dx[i];
      const ez = this.dz[i];
      const sl = this.cum[i + 1] - this.cum[i];
      let f = (x - a.x) * ex + (z - a.z) * ez;
      f = f < 0 ? 0 : f > sl ? sl : f;
      const px = a.x + ex * f - x;
      const pz = a.z + ez * f - z;
      const d = px * px + pz * pz;
      if (d < best) {
        best = d;
        this.u = this.cum[i] + f;
        // droite = (−tz, tx) (convention de TrackSpline)
        this.v = (x - a.x) * -ez + (z - a.z) * ex;
        this.tx = ex;
        this.tz = ez;
      }
    }
    return best < (this.halfWidth + 4) ** 2;
  }

  /** Voir l'en-tête. `mainLat` : latéral signé sur la piste principale (intérieur = +). */
  captures(x: number, z: number, mainLat: number, roadHalf: number, wallLimit: number): boolean {
    if (mainLat <= roadHalf) return false;
    if (!this.locate(x, z)) return false;
    if (this.u <= 0.01 || this.u >= this.len - 0.01) return false;
    const av = Math.abs(this.v);
    const inner = this.halfWidth - 0.5;
    if (av <= inner) return true;
    if (av <= this.halfWidth + 3) return mainLat > wallLimit + (av - inner);
    return false;
  }

  /** t interpolé (continu) à l'abscisse u. */
  tAt(u: number): number {
    const k = Math.min(1, Math.max(0, (u - this.uIn) / Math.max(1e-6, this.uOut - this.uIn)));
    let d = this.tOut - this.tIn;
    if (d < 0) d += 1;
    const t = this.tIn + d * k;
    return t >= 1 ? t - 1 : t;
  }
}

/**
 * Points de contrôle du couloir : depuis la Via (latéral `latIn`), le long d'un arc de rayon
 * FORUM_CUT_RADIUS autour de la colonne (angles en degrés, atan2(z − cz, x − cx)), vers les ruelles.
 */
export function forumCutControl(
  center: { x: number; z: number },
  before: THREE.Vector3[],
  after: THREE.Vector3[],
  phi0 = 110,
  phi1 = 250,
): THREE.Vector3[] {
  const ring: THREE.Vector3[] = [];
  for (let a = phi0; a <= phi1 + 1e-6; a += 20) {
    const r = (a * Math.PI) / 180;
    ring.push(new THREE.Vector3(center.x + Math.cos(r) * FORUM_CUT_RADIUS, 0, center.z + Math.sin(r) * FORUM_CUT_RADIUS));
  }
  return [...before, ...ring, ...after];
}

/**
 * Décor du couloir (fusionné dans les batches existants : 0 draw call de plus) :
 *  - sol de terre battue (bandes à deux tons) hors chaussée ;
 *  - murets de ruines en travertin (hauteurs irrégulières) le long des bords hors du couloir principal ;
 *  - tambour de colonne tombé à l'apex ;
 *  - indice thématique : colonne brisée + tambours épars + barrière de fouilles à l'entrée (`net` : couleur du filet).
 */
export function buildForumCutDecor(cut: ForumCut, kit: Kit, ground: { quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: THREE.Color, facing?: THREE.Vector3): void }, net = 0xff7a1a): void {
  const sp = cut.spline;
  const R = sp.roadHalfWidth;
  const W = sp.wallHalfWidth;
  const hw = cut.halfWidth;
  const up = new THREE.Vector3(0, 1, 0);
  const c1 = new THREE.Color(0xa9794a);
  const c2 = new THREE.Color(0x9a6c40);
  const id = new THREE.Matrix4();
  // Sol
  let k = 0;
  for (let u = 0; u < cut.len - 1e-3; u += 2, k++) {
    const ub = Math.min(cut.len, u + 2);
    const mid = cut.pointAt((u + ub) / 2, 0);
    if (sp.lateralOf(mid.x, mid.z) < R - 0.5) continue;
    const w = hw + 0.4;
    const a = cut.pointAt(u, -w);
    const b = cut.pointAt(ub, -w);
    const c = cut.pointAt(ub, w);
    const d = cut.pointAt(u, w);
    for (const p of [a, b, c, d]) p.y = 0.05;
    ground.quad(a, b, c, d, k % 3 === 0 ? c2 : c1, up);
  }
  // Murets de ruines
  const tan = new THREE.Vector3();
  let j = 0;
  for (let u = 1; u < cut.len - 1; u += 2.2, j++) {
    for (const side of [-1, 1]) {
      const p = cut.pointAt(u, side * (hw + 0.45));
      if (sp.lateralOf(p.x, p.z) < W + 0.8) continue;
      cut.tangentAt(u, tan);
      const yaw = Math.atan2(tan.x, tan.z);
      const h = 0.7 + (((j * 7 + (side > 0 ? 3 : 0)) % 5) / 5) * 1.1;
      const col = (j + (side > 0 ? 1 : 0)) % 4 === 0 ? ROME.travertineDark : ROME.travertine;
      kit.put(id, GEO.box, p.x, h / 2, p.z, 0.9, h, 2.3, col, yaw);
      if (j % 3 === 0) kit.put(id, GEO.box, p.x, h + 0.12, p.z, 1.1, 0.24, 1.2, ROME.marbleShade, yaw + 0.2);
    }
  }
  // Tambour tombé à l'apex (obstacle physique déclaré par rome.ts)
  const drum = forumCutDrumPosition(cut);
  kit.put(id, GEO.cyl16, drum.x, 0.6, drum.z, FORUM_CUT_DRUM.radius, 1.2, FORUM_CUT_DRUM.radius, ROME.marble);
  kit.put(id, GEO.cyl16, drum.x, 1.25, drum.z, FORUM_CUT_DRUM.radius * 0.92, 0.1, FORUM_CUT_DRUM.radius * 0.92, ROME.marbleShade);

  // Indice thématique à l'entrée : colonne brisée (fût dressé au sommet en biseau) + tambours épars
  const e = cut.pointAt(cut.uWallIn, 0);
  cut.tangentAt(cut.uWallIn, tan);
  const right = new THREE.Vector3(-tan.z, 0, tan.x);
  const base = e.clone().addScaledVector(tan, -6).addScaledVector(right, -(hw + 2.6));
  if (sp.lateralOf(base.x, base.z) < W + 1.2) base.addScaledVector(right, W + 1.2 - sp.lateralOf(base.x, base.z));
  kit.column(id, base.x, 0, base.z, 0.75, 4.2, ROME.marble, ROME.travertine);
  kit.put(id, GEO.box, base.x, 4.3, base.z, 1.4, 0.5, 1.2, ROME.marbleShade, 0.4, 0.35, 0.2); // cassure
  const lying = base.clone().addScaledVector(tan, 3.2).addScaledVector(right, -1.2);
  kit.put(id, GEO.cyl16, lying.x, 0.7, lying.z, 0.7, 3.4, 0.7, ROME.marble, Math.atan2(tan.x, tan.z) + 0.5, Math.PI / 2, 0);
  const capital = base.clone().addScaledVector(tan, -2).addScaledVector(right, -1.6);
  kit.put(id, GEO.box, capital.x, 0.45, capital.z, 1.9, 0.9, 1.9, ROME.travertine, 0.7);
  // Barrière de fouilles (piquets + filet orange) le long de la brèche, côté amont
  for (let q = 0; q < 4; q++) {
    const p = base.clone().addScaledVector(tan, -3 - q * 1.6).addScaledVector(right, 1.2);
    kit.put(id, GEO.box, p.x, 0.55, p.z, 0.1, 1.1, 0.1, 0x6b4a2e);
    if (q < 3) {
      const n = p.clone().addScaledVector(tan, -0.8);
      kit.put(id, GEO.box, n.x, 0.7, n.z, 0.04, 0.6, 1.5, net, Math.atan2(tan.x, tan.z));
    }
  }
}

/** Position du tambour tombé (apex, côté intérieur). */
export function forumCutDrumPosition(cut: ForumCut): THREE.Vector3 {
  // apex = point du couloir le plus éloigné des deux bouches (milieu de l'arc)
  return cut.pointAt((cut.uWallIn + cut.uWallOut) / 2, FORUM_CUT_DRUM.v);
}

/**
 * Ouvre le mur bas du TrackBuilder (maillage `structures`) là où le couloir le traverse
 * (latéral principal brut, sans l'enveloppe de `project`). Renvoie le nombre de triangles retirés.
 */
export function carveForumCutWalls(cut: ForumCut, structures: THREE.Mesh | undefined): number {
  if (!structures) return 0;
  const geo = structures.geometry;
  if (geo.index) return 0;
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const W = cut.spline.wallHalfWidth;
  let n = 0;
  for (let i = 0; i + 2 < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const lat = cut.spline.lateralOf(cx, cz);
    if (lat < W - 0.4 || lat > W + 0.9) continue;
    if (!cut.locate(cx, cz) || Math.abs(cut.v) > cut.halfWidth + 0.2) continue;
    for (let k = 1; k < 3; k++) pos.setXYZ(i + k, pos.getX(i), pos.getY(i), pos.getZ(i));
    n++;
  }
  if (n > 0) pos.needsUpdate = true;
  return n;
}
