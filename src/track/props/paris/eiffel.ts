/**
 * Paris — Tour Eiffel (héros), low-poly fidèle : silhouette en « A » à profil courbe, 4 piliers évasés,
 * grandes arches décoratives sous le 1er étage, plateformes aux proportions réelles, fût effilé, campanile
 * et antenne. Le treillis est évoqué par une texture procédurale de croisillons (canvas, `alphaTest`) posée
 * sur les faces des piliers et du fût, plutôt que par des milliers de poutres.
 *
 * Échelle : hauteur totale 120 m (330 m réels, k ≈ 0,364) ; étages à 57,6 / 115,7 / 276 m réels
 * → 20,9 / 42,1 / 100,4 m. Base élargie (≈ 49 m au lieu de 45) pour laisser passer la piste (murs à ±15 m)
 * entre les piliers. Repère local : y = 0 au sol, la piste passe selon z.
 *
 * Rendu : 3 draw calls au plus près (structure pleine à vertex colors + contour + treillis texturé),
 * 2 au-delà de la distance de LOD. Brun « Tour Eiffel » en dégradé (plus sombre en bas, comme la peinture
 * réelle en 3 teintes).
 */
import * as THREE from 'three';
import { GeometryBatch, createToonMaterial } from '../../TrackBuilder';
import { PARIS, type ParisKit } from './kit';

/** Hauteurs (m, repère local) des repères de la tour. */
export const EIFFEL = {
  /** Hauteur totale (antenne comprise). */
  height: 120,
  floor1: 20.9,
  floor2: 42.1,
  floor3: 100.4,
  /** Sommet de la structure (lanterne, sous l'antenne). */
  lantern: 109,
  /** Demi-largeur de la base (coin extérieur des piliers). */
  baseHalf: 24.5,
} as const;

/** Profil (y, demi-largeur du coin extérieur) : courbe concave caractéristique. */
const PROFILE: ReadonlyArray<readonly [number, number]> = [
  [0, 24.5],
  [7, 19.9],
  [14, 16.0],
  [20.9, 12.9],
  [31, 9.6],
  [42.1, 7.1],
  [60, 5.0],
  [80, 3.7],
  [100.4, 2.7],
  [109, 2.3],
];

/** Demi-largeur du coin extérieur de la tour à la hauteur y (interpolation de Hermite). */
export function eiffelHalfWidth(y: number): number {
  const P = PROFILE;
  if (y <= P[0][0]) return P[0][1];
  const n = P.length;
  if (y >= P[n - 1][0]) return P[n - 1][1];
  let i = 0;
  while (y > P[i + 1][0]) i++;
  const slope = (k: number): number => {
    const a = Math.max(0, k - 1);
    const b = Math.min(n - 1, k + 1);
    return (P[b][1] - P[a][1]) / (P[b][0] - P[a][0]);
  };
  const [y0, h0] = P[i];
  const [y1, h1] = P[i + 1];
  const d = y1 - y0;
  const t = (y - y0) / d;
  const m0 = slope(i) * d;
  const m1 = slope(i + 1) * d;
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * h0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * h1 + (t3 - t2) * m1;
}

/** Côté de la section d'un pilier à la hauteur y (les 4 piliers se rejoignent au 2e étage). */
export function eiffelLegSide(y: number): number {
  if (y <= EIFFEL.floor1) return 8.5 + ((5.4 - 8.5) * y) / EIFFEL.floor1;
  const f = Math.min(1, (y - EIFFEL.floor1) / (EIFFEL.floor2 - EIFFEL.floor1));
  return 5.4 + (eiffelHalfWidth(EIFFEL.floor2) - 5.4) * f * f;
}

const _cTop = new THREE.Color();
const _c = new THREE.Color();

/** Brun « Tour Eiffel » en dégradé vertical (3 teintes réelles, plus sombre en bas). */
function eiffelColor(y: number, out: THREE.Color): THREE.Color {
  const f = Math.min(1, Math.max(0, y / EIFFEL.lantern));
  return out.setHex(PARIS.eiffelDark).lerp(_cTop.setHex(PARIS.eiffelLight), f);
}

// ---------------------------------------------------------------------------
// Treillis : géométrie à UV (faces des piliers, du fût, écoinçons des arches)
// ---------------------------------------------------------------------------

type UV = readonly [number, number];

/** Accumulateur de quads texturés (position, normale, uv, couleur), non indexé. */
class LatticeBuilder {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly uv: number[] = [];
  readonly col: number[] = [];
  private readonly n = new THREE.Vector3();
  private readonly e1 = new THREE.Vector3();
  private readonly e2 = new THREE.Vector3();

  /** Quad a-b-c-d (contour) et ses uv ; normale calculée (matériau double face). */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, ua: UV, ub: UV, uc: UV, ud: UV): void {
    this.n.crossVectors(this.e1.subVectors(b, a), this.e2.subVectors(d, a)).normalize();
    const vs = [a, b, c, a, c, d];
    const us = [ua, ub, uc, ua, uc, ud];
    for (let k = 0; k < 6; k++) {
      const v = vs[k];
      this.pos.push(v.x, v.y, v.z);
      this.nor.push(this.n.x, this.n.y, this.n.z);
      this.uv.push(us[k][0], us[k][1]);
      eiffelColor(v.y, _c);
      this.col.push(_c.r, _c.g, _c.b);
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

type Rect = [number, number, number, number];

/**
 * Tube à section rectangulaire [x0, x1] × [z0, z1] variable en y, faces texturées. La coordonnée v
 * intègre dy / largeur : les cellules du treillis restent à peu près carrées et rapetissent en montant,
 * comme sur la vraie tour.
 */
function latticeTube(lb: LatticeBuilder, levels: readonly number[], rect: (y: number) => Rect, cellsAcross: number): void {
  const vx: number[] = [0];
  const vz: number[] = [0];
  for (let i = 1; i < levels.length; i++) {
    const ya = levels[i - 1];
    const yb = levels[i];
    const steps = 6;
    let ix = 0;
    let iz = 0;
    for (let k = 0; k < steps; k++) {
      const [x0, x1, z0, z1] = rect(ya + ((k + 0.5) * (yb - ya)) / steps);
      ix += (yb - ya) / steps / Math.max(0.5, (x1 - x0) / cellsAcross);
      iz += (yb - ya) / steps / Math.max(0.5, (z1 - z0) / cellsAcross);
    }
    vx.push(vx[i - 1] + ix);
    vz.push(vz[i - 1] + iz);
  }
  const A = new THREE.Vector3();
  const B = new THREE.Vector3();
  const C = new THREE.Vector3();
  const D = new THREE.Vector3();
  const u = cellsAcross;
  for (let i = 1; i < levels.length; i++) {
    const ya = levels[i - 1];
    const yb = levels[i];
    const [ax0, ax1, az0, az1] = rect(ya);
    const [bx0, bx1, bz0, bz1] = rect(yb);
    for (const [za, zb] of [
      [az1, bz1],
      [az0, bz0],
    ] as const) {
      lb.quad(A.set(ax0, ya, za), B.set(ax1, ya, za), C.set(bx1, yb, zb), D.set(bx0, yb, zb), [0, vx[i - 1]], [u, vx[i - 1]], [u, vx[i]], [0, vx[i]]);
    }
    for (const [xa, xb] of [
      [ax1, bx1],
      [ax0, bx0],
    ] as const) {
      lb.quad(A.set(xa, ya, az0), B.set(xa, ya, az1), C.set(xb, yb, bz1), D.set(xb, yb, bz0), [0, vz[i - 1]], [u, vz[i - 1]], [u, vz[i]], [0, vz[i]]);
    }
  }
}

/** Points (x, y) de la grande arche d'une face (sous le 1er étage), de pied à pied. */
function archPoints(seg: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const yFoot = 4;
  const yTop = EIFFEL.floor1 - 2.2;
  const footX = eiffelHalfWidth(yFoot) - eiffelLegSide(yFoot) + 0.4;
  for (let i = 0; i <= seg; i++) {
    const a = Math.PI * (i / seg);
    pts.push([-footX * Math.cos(a), yFoot + (yTop - yFoot) * Math.pow(Math.sin(a), 0.8)]);
  }
  return pts;
}

/** Géométries de la tour : structure pleine (vertex colors) et treillis texturé (uv + vertex colors). */
export interface EiffelGeometry {
  solid: THREE.BufferGeometry;
  lattice: THREE.BufferGeometry;
  /** Sous-ensemble (arêtes extérieures, arches, plateformes) servant au contour « inverted hull ». */
  outline: THREE.BufferGeometry;
}

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

export function buildEiffelGeometry(kit: ParisKit): EiffelGeometry {
  const b = new GeometryBatch();
  const ol = new GeometryBatch();
  const lb = new LatticeBuilder();
  const I = new THREE.Matrix4();
  const { floor1: F1, floor2: F2, floor3: F3, lantern: TOP, height: H } = EIFFEL;
  const corners: ReadonlyArray<readonly [number, number]> = [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ];
  const legLevels = [0, 3.5, 7, 10.5, 14, 17.5, F1, 26, 31, 36.5, F2];
  const shaftLevels = [F2, 48, 55, 62, 70, 78, 86, 94, F3];
  const color = (y: number): number => eiffelColor(y, _c).getHex();
  const edge = (pa: THREE.Vector3, pb: THREE.Vector3, w: number, c: number, outline = false): void => {
    const dir = pb.clone().sub(pa).normalize().multiplyScalar(w * 0.4); // recouvrement des jointures
    kit.beam(b, I, pa.clone().sub(dir), pb.clone().add(dir), w, c);
    if (outline) kit.beam(ol, I, pa.clone().sub(dir), pb.clone().add(dir), w, c);
  };
  /** Boîte de plateforme : structure + contour. */
  const slab = (m: THREE.Matrix4, x: number, y: number, z: number, sx: number, sy: number, sz: number, c: number): void => {
    kit.put(b, m, kit.box, x, y, z, sx, sy, sz, c);
    kit.put(ol, m, kit.box, x, y, z, sx, sy, sz, c);
  };

  // --- 4 piliers : treillis sur les 4 faces + arêtes pleines (silhouette lisible de loin)
  for (const [sx, sz] of corners) {
    const rect = (y: number): Rect => {
      const h = eiffelHalfWidth(y);
      const s = eiffelLegSide(y);
      return [Math.min(sx * h, sx * (h - s)), Math.max(sx * h, sx * (h - s)), Math.min(sz * h, sz * (h - s)), Math.max(sz * h, sz * (h - s))];
    };
    latticeTube(lb, legLevels, rect, 1);
    for (const [ox, oz] of corners) {
      const outer = ox === sx && oz === sz;
      if (ox === -sx && oz === -sz) continue; // arête intérieure : cachée par le treillis
      for (let i = 1; i < legLevels.length; i++) {
        const ya = legLevels[i - 1];
        const yb = legLevels[i];
        const ra = rect(ya);
        const rb = rect(yb);
        const pa = V(ox > 0 ? ra[1] : ra[0], ya, oz > 0 ? ra[3] : ra[2]);
        const pb = V(ox > 0 ? rb[1] : rb[0], yb, oz > 0 ? rb[3] : rb[2]);
        edge(pa, pb, (outer ? 0.9 : 0.5) * (1 - ya / 100), color(ya), outer);
      }
    }
    // ceintures horizontales du caisson
    for (const y of [7, 14]) {
      const [x0, x1, z0, z1] = rect(y);
      const c = color(y);
      // côtés extérieurs du caisson seulement
      kit.put(b, I, kit.box, (x0 + x1) / 2, y, sz > 0 ? z1 : z0, x1 - x0, 0.4, 0.4, c);
      kit.put(b, I, kit.box, sx > 0 ? x1 : x0, y, (z0 + z1) / 2, 0.4, 0.4, z1 - z0, c);
    }
    // culée en pierre au pied du pilier
    const [x0, x1, z0, z1] = rect(0);
    kit.put(b, I, kit.box, (x0 + x1) / 2, 0.7, (z0 + z1) / 2, x1 - x0 + 1.6, 1.4, z1 - z0 + 1.6, PARIS.stoneShade);
  }

  // --- Grandes arches (4 faces) + écoinçons en treillis entre l'arche et le 1er étage
  const arch = archPoints(14);
  const yUnder = F1 - 1.3;
  for (let f = 0; f < 4; f++) {
    const m = new THREE.Matrix4().makeRotationY((f * Math.PI) / 2);
    const P = (x: number, y: number): THREE.Vector3 => V(x, y, eiffelHalfWidth(y) - 0.9).applyMatrix4(m);
    for (let i = 1; i < arch.length; i++) {
      const [xa, ya] = arch[i - 1];
      const [xb, yb] = arch[i];
      edge(P(xa, ya), P(xb, yb), 0.95, PARIS.eiffelLight, true);
      if (Math.max(ya, yb) < yUnder - 0.2) {
        const cell = 2.4;
        lb.quad(P(xa, ya), P(xb, yb), P(xb, yUnder), P(xa, yUnder), [xa / cell, ya / cell], [xb / cell, yb / cell], [xb / cell, yUnder / cell], [xa / cell, yUnder / cell]);
      }
    }
  }

  // --- 1er étage : plateforme en anneau (vide central), frise claire, garde-corps, pavillons vitrés
  {
    const half = eiffelHalfWidth(F1) + 1.4;
    const hole = 5.5;
    const t = 2.6;
    const ring = half - hole / 2;
    for (let f = 0; f < 4; f++) {
      const m = new THREE.Matrix4().makeRotationY((f * Math.PI) / 2);
      slab(m, (hole / 2 + half) / 2, F1, (half - hole / 2) / 2, ring, t, half + hole / 2, PARIS.eiffelDark); // anneau (moulinet)
      slab(m, half + 0.1, F1 - 0.2, 0, 0.35, 1.2, half * 2 + 0.7, PARIS.eiffelLight); // frise
      kit.put(b, m, kit.box, half - 0.2, F1 + t / 2 + 0.6, 0, 0.18, 1.2, half * 2, color(F1 + 2)); // garde-corps
      kit.put(b, m, kit.box, half - 3.4, F1 + t / 2 + 1.1, 0, 3.0, 2.2, half * 1.05, 0x9fb8c2); // pavillon
      kit.put(b, m, kit.box, half - 3.4, F1 + t / 2 + 2.35, 0, 3.4, 0.3, half * 1.1, color(F1 + 3));
    }
  }

  // --- 2e étage
  {
    const half = eiffelHalfWidth(F2) + 1.0;
    slab(I, 0, F2, 0, half * 2, 1.8, half * 2, PARIS.eiffelDark);
    kit.put(b, I, kit.box, 0, F2 - 0.3, 0, half * 2 + 0.6, 0.7, half * 2 + 0.6, PARIS.eiffelLight);
    for (let f = 0; f < 4; f++) {
      const m = new THREE.Matrix4().makeRotationY((f * Math.PI) / 2);
      kit.put(b, m, kit.box, half - 0.15, F2 + 1.4, 0, 0.15, 1.0, half * 2, color(F2));
    }
    kit.put(b, I, kit.box, 0, F2 + 2.2, 0, 6.5, 2.6, 6.5, 0x9fb8c2);
  }

  // --- Fût (2e → 3e étage) : treillis + 4 arêtes + plateforme intermédiaire
  {
    latticeTube(lb, shaftLevels, (y) => {
      const h = eiffelHalfWidth(y);
      return [-h, h, -h, h];
    }, 1);
    for (const [ox, oz] of corners) {
      for (let i = 1; i < shaftLevels.length; i++) {
        const ya = shaftLevels[i - 1];
        const yb = shaftLevels[i];
        const ha = eiffelHalfWidth(ya);
        const hb = eiffelHalfWidth(yb);
        edge(V(ox * ha, ya, oz * ha), V(ox * hb, yb, oz * hb), 0.8 - (0.4 * (ya - F2)) / (F3 - F2), color(ya), true);
      }
    }
    const yi = 72;
    const hi = eiffelHalfWidth(yi) + 0.5;
    kit.put(b, I, kit.box, 0, yi, 0, hi * 2, 0.6, hi * 2, color(yi));
  }

  // --- 3e étage, campanile, antenne
  {
    const half = eiffelHalfWidth(F3) + 0.7;
    slab(I, 0, F3, 0, half * 2 + 0.6, 0.8, half * 2 + 0.6, PARIS.eiffelDark);
    slab(I, 0, F3 + 1.4, 0, half * 2, 2.2, half * 2, 0xc9d6d8); // galerie vitrée
    kit.put(b, I, kit.box, 0, F3 + 2.7, 0, half * 2 + 0.4, 0.4, half * 2 + 0.4, color(F3));
    const y0 = F3 + 2.9;
    const y1 = TOP - 1.2;
    latticeTube(lb, [y0, F3 + 5, y1], (y) => {
      const h = 2.4 - (1.3 * (y - y0)) / (y1 - y0);
      return [-h, h, -h, h];
    }, 1);
    for (const [ox, oz] of corners) edge(V(ox * 2.4, y0, oz * 2.4), V(ox * 1.1, y1, oz * 1.1), 0.4, color(TOP));
    kit.put(b, I, kit.box, 0, TOP - 0.9, 0, 2.8, 0.6, 2.8, color(TOP)); // lanterne
    kit.put(b, I, kit.cyl, 0, TOP + 0.2, 0, 1.1, 1.8, 1.1, 0xd9c9a0);
    kit.put(b, I, kit.dome, 0, TOP + 1.1, 0, 1.2, 0.9, 1.2, color(TOP));
    kit.put(b, I, kit.cyl, 0, TOP + 3.2, 0, 0.45, 3.4, 0.45, 0xe8e4dc); // antennes étagées
    kit.put(b, I, kit.cyl, 0, (TOP + 4.9 + H) / 2, 0, 0.2, H - TOP - 4.9, 0.2, 0xe8e4dc);
    kit.put(b, I, kit.cyl, 0, H - 0.6, 0, 0.24, 1.2, 0.24, PARIS.red);
  }

  return { solid: b.build(), lattice: lb.build(), outline: ol.build() };
}

// ---------------------------------------------------------------------------
// Texture de croisillons, mipmaps faits main : l'épaisseur des traits est conservée en s'éloignant
// (sinon le treillis disparaît sous l'alphaTest et la tour devient « fantôme » à distance).
// ---------------------------------------------------------------------------

function drawLattice(g: CanvasRenderingContext2D, N: number): void {
  g.clearRect(0, 0, N, N);
  g.fillStyle = '#ffffff';
  if (N <= 4) {
    g.fillRect(0, 0, N, N); // très loin : panneau plein (silhouette sombre, comme la vraie tour à contre-jour)
    return;
  }
  const lw = (f: number): number => Math.max(1.2, f * N);
  g.strokeStyle = '#ffffff';
  if (N >= 32) {
    // maille fine en losanges
    g.lineWidth = lw(0.02);
    const k = 6;
    g.beginPath();
    for (let i = -k; i <= 2 * k; i++) {
      const o = (i * N) / k;
      g.moveTo(o, 0);
      g.lineTo(o + N, N);
      g.moveTo(o, N);
      g.lineTo(o + N, 0);
    }
    g.stroke();
  }
  // croix de Saint-André
  g.lineWidth = lw(0.07);
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(N, N);
  g.moveTo(N, 0);
  g.lineTo(0, N);
  g.stroke();
  // cadre (montants et traverses), à cheval sur les bords pour se raccorder d'une cellule à l'autre
  g.lineWidth = lw(0.16);
  g.strokeRect(0, 0, N, N);
}

let latticeTex: THREE.Texture | null = null;

/** Texture de croisillons (null hors navigateur : tests Node). Partagée, créée une fois. */
export function eiffelLatticeTexture(): THREE.Texture | null {
  if (latticeTex) return latticeTex;
  if (typeof document === 'undefined') return null;
  const levels: HTMLCanvasElement[] = [];
  for (let N = 128; N >= 1; N >>= 1) {
    const cv = document.createElement('canvas');
    cv.width = N;
    cv.height = N;
    const g = cv.getContext('2d');
    if (!g) return null;
    drawLattice(g, N);
    levels.push(cv);
  }
  const tex = new THREE.CanvasTexture(levels[0]);
  tex.mipmaps = levels;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  latticeTex = tex;
  return tex;
}

/** Matériau du treillis : toon, vertex colors (dégradé brun), découpe alphaTest, double face. */
export function eiffelLatticeMaterial(): THREE.MeshToonMaterial {
  const map = eiffelLatticeTexture();
  const m = createToonMaterial({ vertexColors: true, side: THREE.DoubleSide });
  if (map) {
    m.map = map;
    m.alphaTest = 0.5;
  }
  m.name = 'eiffelLattice';
  return m;
}
