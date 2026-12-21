/**
 * Elbphilharmonie — monument héros du circuit de Hambourg (exigence du product owner).
 *
 * Silhouette (DESIGN §7.3, RESEARCH §3.2) : socle d'entrepôt (Kaispeicher A) en brique
 * rouge-brun à petites fenêtres en grille, bande sombre en retrait de la « Plaza », volume de verre
 * bleuté facetté (rangées de panneaux, lignes d'étage blanches, loggias en « fer à cheval » plus
 * sombres) dont l'arête supérieure suit un **toit blanc en vagues** : quatre crêtes pointues en
 * forme de tente (la plus haute côté est, la deuxième à la pointe ouest), creux en selle au milieu.
 *
 * Repère local : x = longueur (ouest → est), z = largeur, y = haut, origine au pied du socle.
 * Échelle locale ≈ 1/2 du réel ; l'appelant agrandit l'objet (`scale`) pour qu'il domine l'horizon.
 * Proportions (réel ≈ 37 m de brique / 110 m au sommet) : socle 14 / crête 48 ⇒ ≈ 0,3.
 * Budget : LOD 0 ≈ 3,1 k triangles + contour ≈ 0,8 k (coque simplifiée), LOD 1 ≈ 150 triangles.
 */
import * as THREE from 'three';
import { GeometryBatch, createToonMaterial } from '../../TrackBuilder';
import { triCountOf } from './kit';

export const ELBPHI_COLORS = {
  brick: 0x8e2f23,
  brickDark: 0x6a2219,
  window: 0x2a1d1a,
  plaza: 0x26303b,
  glass: [0xa9cde2, 0x93bcd6, 0xc3deec, 0x86afc9],
  loggia: 0x46677f,
  glassFrame: 0xe6eef3,
  roof: 0xf6f8fa,
} as const;

/** Empreinte trapézoïdale (pointe étroite à l'ouest, comme le Kaispeicher sur la pointe de HafenCity). */
const C0 = new THREE.Vector2(-32, -6.5);
const C1 = new THREE.Vector2(32, -12);
const C2 = new THREE.Vector2(32, 12);
const C3 = new THREE.Vector2(-32, 6.5);

export const ELBPHI_PLINTH_H = 14;
const PLAZA_H = 2;
const GLASS_Y0 = ELBPHI_PLINTH_H + PLAZA_H;
/** Découpage du contour : NU segments sur les grandes faces (crêtes calées sur la grille), NV sur les pignons. */
const NU = 32;
const NV = 6;

/** Point de l'empreinte (bilinéaire), u ∈ [0,1] ouest→est, v ∈ [0,1] sud→nord. */
function foot(u: number, v: number, inset = 0): THREE.Vector2 {
  const a = new THREE.Vector2().lerpVectors(C0, C1, u);
  const b = new THREE.Vector2().lerpVectors(C3, C2, u);
  const p = new THREE.Vector2().lerpVectors(a, b, v);
  if (inset !== 0) {
    const cx = (a.x + b.x) / 2;
    const cz = (a.y + b.y) / 2;
    const dx = p.x - cx;
    const dz = p.y - cz;
    const d = Math.hypot(dx, dz) || 1;
    p.x -= (dx / d) * inset;
    p.y -= (dz / d) * inset;
  }
  return p;
}

/** Crête « en tente » : pointe nette au sommet, flancs concaves (comme les vagues du toit réel). */
const tent = (u: number, c: number, w: number): number => {
  const k = 1 - Math.abs(u - c) / w;
  return k > 0 ? k ** 1.7 : 0;
};

/**
 * Hauteur du toit en vagues : 4 crêtes calées sur la grille (u = k/NU), la plus haute à l'est,
 * la deuxième à la pointe ouest ; creux en selle au milieu (v).
 */
export function elbphiRoofHeight(u: number, v: number): number {
  const along = 30 + 8 * tent(u, 1 / NU, 0.14) + 4.5 * tent(u, 10 / NU, 0.12) + 7 * tent(u, 19 / NU, 0.12) + 14 * tent(u, 31 / NU, 0.15);
  // La selle s'efface sur les crêtes (pointes nettes même au milieu de la largeur).
  const saddle = 2.4 * Math.sin(Math.PI * v) * (1 - Math.min(1, (along - 30) / 10));
  return along - saddle;
}

/** Contour fermé (u, v) le long du bord, sens trigonométrique vu de dessus. */
function contour(nu: number, nv: number): Array<[number, number]> {
  const ring: Array<[number, number]> = [];
  for (let i = 0; i < nu; i++) ring.push([i / nu, 0]);
  for (let j = 0; j < nv; j++) ring.push([1, j / nv]);
  for (let i = nu; i > 0; i--) ring.push([i / nu, 1]);
  for (let j = nv; j > 0; j--) ring.push([0, j / nv]);
  return ring;
}

const v3 = (p: THREE.Vector2, y: number): THREE.Vector3 => new THREE.Vector3(p.x, y, p.y);
/** Normale extérieure horizontale de l'arête p→q (orientée à l'opposé du centre). */
function outward(p: THREE.Vector2, q: THREE.Vector2): THREE.Vector3 {
  const n = new THREE.Vector3(q.y - p.y, 0, -(q.x - p.x)).normalize();
  const mid = new THREE.Vector3((p.x + q.x) / 2, 0, (p.y + q.y) / 2);
  if (n.dot(mid) < 0) n.multiplyScalar(-1);
  return n;
}

/** Toit ondulé (grille nu × nv) dans `b`. */
function roofGrid(b: GeometryBatch, nu: number, nv: number, color: THREE.Color): void {
  const up = new THREE.Vector3(0, 1, 0);
  const R = (u: number, v: number): THREE.Vector3 => v3(foot(u, v), elbphiRoofHeight(u, v));
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const u0 = i / nu;
      const u1 = (i + 1) / nu;
      const w0 = j / nv;
      const w1 = (j + 1) / nv;
      b.quad(R(u0, w0), R(u1, w0), R(u1, w1), R(u0, w1), color, up);
    }
  }
}

function buildHigh(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const C = (h: number): THREE.Color => new THREE.Color(h);
  const up = new THREE.Vector3(0, 1, 0);
  const ring = contour(NU, NV);

  // --- Socle de brique (Kaispeicher A) : grille de petites fenêtres (6 rangées, 1 par segment)
  const cBrick = C(ELBPHI_COLORS.brick);
  const cBrickDark = C(ELBPHI_COLORS.brickDark);
  const cWin = C(ELBPHI_COLORS.window);
  for (let k = 0; k < ring.length; k++) {
    const [ua, va] = ring[k];
    const [ub, vb] = ring[(k + 1) % ring.length];
    const pa = foot(ua, va);
    const pb = foot(ub, vb);
    const n = outward(pa, pb);
    b.quad(v3(pa, 0), v3(pb, 0), v3(pb, ELBPHI_PLINTH_H), v3(pa, ELBPHI_PLINTH_H), k % 2 === 0 ? cBrick : cBrickDark, n);
    const off = n.clone().multiplyScalar(0.06);
    const qa = new THREE.Vector2().lerpVectors(pa, pb, 0.28);
    const qb = new THREE.Vector2().lerpVectors(pa, pb, 0.72);
    for (let row = 0; row < 6; row++) {
      const y0 = 1.3 + row * 2.05;
      const y1 = y0 + 0.95;
      b.quad(v3(qa, y0).add(off), v3(qb, y0).add(off), v3(qb, y1).add(off), v3(qa, y1).add(off), cWin, n);
    }
  }
  // Toit du socle (visible sous la Plaza en retrait)
  for (let i = 0; i < 4; i++) {
    const a0 = foot(i / 4, 0);
    const a1 = foot((i + 1) / 4, 0);
    const b1 = foot((i + 1) / 4, 1);
    const b0 = foot(i / 4, 1);
    b.quad(v3(a0, ELBPHI_PLINTH_H), v3(a1, ELBPHI_PLINTH_H), v3(b1, ELBPHI_PLINTH_H), v3(b0, ELBPHI_PLINTH_H), cBrickDark, up);
  }

  // --- Plaza : bande sombre en retrait
  const cPlaza = C(ELBPHI_COLORS.plaza);
  for (let k = 0; k < ring.length; k++) {
    const [ua, va] = ring[k];
    const [ub, vb] = ring[(k + 1) % ring.length];
    const pa = foot(ua, va, 0.8);
    const pb = foot(ub, vb, 0.8);
    b.quad(v3(pa, ELBPHI_PLINTH_H), v3(pb, ELBPHI_PLINTH_H), v3(pb, GLASS_Y0), v3(pa, GLASS_Y0), cPlaza, outward(pa, pb));
  }

  // --- Verrière : 5 rangées de panneaux bleutés, loggias plus sombres, lignes d'étage blanches
  const glass = ELBPHI_COLORS.glass.map(C);
  const cFrame = C(ELBPHI_COLORS.glassFrame);
  const cLoggia = C(ELBPHI_COLORS.loggia);
  const ROWS = 5;
  for (let k = 0; k < ring.length; k++) {
    const [ua, va] = ring[k];
    const [ub, vb] = ring[(k + 1) % ring.length];
    const pa = foot(ua, va);
    const pb = foot(ub, vb);
    const ha = elbphiRoofHeight(ua, va);
    const hb = elbphiRoofHeight(ub, vb);
    const n = outward(pa, pb);
    const off = n.clone().multiplyScalar(0.08);
    for (let r = 0; r < ROWS; r++) {
      const fa0 = GLASS_Y0 + ((ha - GLASS_Y0) * r) / ROWS;
      const fa1 = GLASS_Y0 + ((ha - GLASS_Y0) * (r + 1)) / ROWS;
      const fb0 = GLASS_Y0 + ((hb - GLASS_Y0) * r) / ROWS;
      const fb1 = GLASS_Y0 + ((hb - GLASS_Y0) * (r + 1)) / ROWS;
      const loggia = r < ROWS - 1 && (k * 7 + r * 5) % 13 === 0;
      b.quad(v3(pa, fa0), v3(pb, fb0), v3(pb, fb1), v3(pa, fa1), loggia ? cLoggia : glass[(k + r * 3) % glass.length], n);
      if (loggia) {
        // Arc blanc en « fer à cheval » au-dessus de la loggia
        const qa = new THREE.Vector2().lerpVectors(pa, pb, 0.1);
        const qb = new THREE.Vector2().lerpVectors(pa, pb, 0.9);
        const ya = fa1 - 0.45;
        const yb = fb1 - 0.45;
        b.quad(v3(qa, ya).add(off), v3(qb, yb).add(off), v3(qb, yb + 0.35).add(off), v3(qa, ya + 0.35).add(off), cFrame, n);
      }
      if (r > 0) {
        // Ligne d'étage (bandeau blanc fin, en léger relief)
        b.quad(v3(pa, fa0 - 0.12).add(off), v3(pb, fb0 - 0.12).add(off), v3(pb, fb0 + 0.12).add(off), v3(pa, fa0 + 0.12).add(off), cFrame, n);
      }
    }
    // Liseré blanc sous le toit
    b.quad(v3(pa, ha - 0.8).add(off), v3(pb, hb - 0.8).add(off), v3(pb, hb).add(off), v3(pa, ha).add(off), cFrame, n);
  }

  // --- Toit ondulé blanc
  roofGrid(b, NU, NV, C(ELBPHI_COLORS.roof));
  return b.build();
}

/** Coque simplifiée (murs + toit, sans détails) pour le contour « inverted hull ». */
function buildShell(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const c = new THREE.Color(0xffffff);
  const ring = contour(NU, 2);
  for (let k = 0; k < ring.length; k++) {
    const [ua, va] = ring[k];
    const [ub, vb] = ring[(k + 1) % ring.length];
    const pa = foot(ua, va);
    const pb = foot(ub, vb);
    b.quad(v3(pa, 0), v3(pb, 0), v3(pb, elbphiRoofHeight(ub, vb)), v3(pa, elbphiRoofHeight(ua, va)), c, outward(pa, pb));
  }
  roofGrid(b, NU, 3, c);
  return b.build();
}

function buildLow(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const C = (h: number): THREE.Color => new THREE.Color(h);
  const N = 8;
  const ring: Array<[number, number]> = [];
  for (let i = 0; i < N; i++) ring.push([i / N, 0]);
  ring.push([1, 0.5]);
  for (let i = N; i > 0; i--) ring.push([i / N, 1]);
  ring.push([0, 0.5]);
  for (let k = 0; k < ring.length; k++) {
    const [ua, va] = ring[k];
    const [ub, vb] = ring[(k + 1) % ring.length];
    const pa = foot(ua, va);
    const pb = foot(ub, vb);
    const n = outward(pa, pb);
    b.quad(v3(pa, 0), v3(pb, 0), v3(pb, GLASS_Y0), v3(pa, GLASS_Y0), C(ELBPHI_COLORS.brick), n);
    b.quad(v3(pa, GLASS_Y0), v3(pb, GLASS_Y0), v3(pb, elbphiRoofHeight(ub, vb)), v3(pa, elbphiRoofHeight(ua, va)), C(ELBPHI_COLORS.glass[0]), n);
  }
  roofGrid(b, N, 2, C(ELBPHI_COLORS.roof));
  return b.build();
}

export interface ElbphiBuild {
  object: THREE.LOD;
  /** Triangles du niveau détaillé (contour compris). */
  trianglesHigh: number;
}

/**
 * Construit l'Elbphilharmonie (LOD 2 niveaux, contour inverted hull sur le niveau détaillé).
 * `material` : matériau toon à vertex colors partagé (structure).
 */
export function buildElbphilharmonie(material: THREE.Material, lodDistance = 260): ElbphiBuild {
  const high = buildHigh();
  const shell = buildShell();
  const low = buildLow();
  const hiGroup = new THREE.Group();
  const hiMesh = new THREE.Mesh(high, material);
  hiMesh.name = 'elbphi-high';
  hiMesh.castShadow = true;
  hiMesh.receiveShadow = true;
  // Contour : coque inversée légèrement agrandie (DESIGN §8 : outline sur les monuments héros).
  const outline = new THREE.Mesh(shell, new THREE.MeshBasicMaterial({ color: 0x111418, side: THREE.BackSide }));
  outline.name = 'elbphi-outline';
  outline.scale.set(1.012, 1.008, 1.03);
  outline.position.y = -0.1;
  hiGroup.add(hiMesh, outline);
  const loMesh = new THREE.Mesh(low, material);
  loMesh.name = 'elbphi-low';
  const lod = new THREE.LOD();
  lod.name = 'elbphilharmonie';
  lod.addLevel(hiGroup, 0);
  lod.addLevel(loMesh, lodDistance);
  return { object: lod, trianglesHigh: triCountOf(high) + triCountOf(shell) };
}

/** Matériau à utiliser si l'appelant n'en fournit pas (tests). */
export function createElbphiMaterial(): THREE.MeshToonMaterial {
  return createToonMaterial({ vertexColors: true });
}
