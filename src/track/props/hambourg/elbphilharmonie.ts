/**
 * Elbphilharmonie — monument héros du circuit de Hambourg (exigence du product owner).
 *
 * Silhouette (DESIGN §7.3, RESEARCH §3.2) : socle d'entrepôt (Kaispeicher A) en brique
 * rouge-brun à petites fenêtres, bande sombre de la « Plaza », volume de verre bleuté
 * facetté dont l'arête supérieure suit un **toit blanc ondulé en vagues** (pics aux deux
 * extrémités, le plus haut côté est), le tout sur la pointe de la HafenCity, dans l'eau.
 *
 * Repère local : x = longueur (ouest → est), z = largeur, y = haut, origine au pied du socle.
 * Échelle ≈ 1/2 du réel (lisible à côté d'une route de 18 m sans écraser la grille).
 * Budget : LOD 0 ≈ 1,9 k triangles (+ contour inverted hull), LOD 1 ≈ 150 triangles.
 */
import * as THREE from 'three';
import { GeometryBatch, createToonMaterial } from '../../TrackBuilder';
import { triCountOf } from './kit';

export const ELBPHI_COLORS = {
  brick: 0x8e2f23,
  brickDark: 0x6a2219,
  window: 0x2a1d1a,
  plaza: 0x2b3440,
  glass: [0x9cc3da, 0x86b2cf, 0xb4d4e6, 0x7aa6c4],
  glassFrame: 0xdfe9f0,
  roof: 0xf4f6f8,
} as const;

/** Empreinte trapézoïdale (pointe étroite à l'ouest, comme le Kaispeicher sur la pointe de HafenCity). */
const C0 = new THREE.Vector2(-32, -6.5);
const C1 = new THREE.Vector2(32, -12);
const C2 = new THREE.Vector2(32, 12);
const C3 = new THREE.Vector2(-32, 6.5);

export const ELBPHI_PLINTH_H = 14;
const PLAZA_H = 2;
const GLASS_Y0 = ELBPHI_PLINTH_H + PLAZA_H;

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

const bump = (u: number, c: number, w: number): number => Math.exp(-(((u - c) / w) ** 2));

/** Hauteur du toit en vagues : 4 crêtes, la plus haute à l'est ; creux en selle au milieu (v). */
export function elbphiRoofHeight(u: number, v: number): number {
  const along =
    30 + 6 * bump(u, 0.04, 0.09) + 3.5 * bump(u, 0.3, 0.1) + 6 * bump(u, 0.58, 0.11) + 13 * bump(u, 0.97, 0.12) - 2 * bump(u, 0.44, 0.08);
  const saddle = 2.2 * Math.sin(Math.PI * v);
  return along - saddle;
}

function buildHigh(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const C = (h: number): THREE.Color => new THREE.Color(h);
  const up = new THREE.Vector3(0, 1, 0);
  const v3 = (p: THREE.Vector2, y: number): THREE.Vector3 => new THREE.Vector3(p.x, y, p.y);
  const outward = (p: THREE.Vector2, q: THREE.Vector2): THREE.Vector3 => {
    // Normale extérieure d'une arête (contour parcouru dans le sens trigonométrique vu de dessus ⇒ on teste le centre)
    const n = new THREE.Vector3(q.y - p.y, 0, -(q.x - p.x)).normalize();
    const mid = new THREE.Vector3((p.x + q.x) / 2, 0, (p.y + q.y) / 2);
    if (n.dot(mid) < 0) n.multiplyScalar(-1);
    return n;
  };
  const NU = 24;
  const NV = 6;
  // Contour fermé : (u,v) le long du bord.
  const ring: Array<[number, number]> = [];
  for (let i = 0; i < NU; i++) ring.push([i / NU, 0]);
  for (let j = 0; j < NV; j++) ring.push([1, j / NV]);
  for (let i = NU; i > 0; i--) ring.push([i / NU, 1]);
  for (let j = NV; j > 0; j--) ring.push([0, j / NV]);

  // --- Socle de brique : 5 rangées de fenêtres sur chaque face (petits quads sombres en léger relief)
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
    for (let row = 0; row < 5; row++) {
      const y0 = 1.6 + row * 2.4;
      const y1 = y0 + 1.1;
      const off = n.clone().multiplyScalar(0.06);
      const qa = new THREE.Vector2().lerpVectors(pa, pb, 0.3);
      const qb = new THREE.Vector2().lerpVectors(pa, pb, 0.7);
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

  // --- Verrière : facettes en 4 rangées, teintes bleutées alternées + quelques « loggias » blanches
  const glass = ELBPHI_COLORS.glass.map(C);
  const cFrame = C(ELBPHI_COLORS.glassFrame);
  const ROWS = 4;
  for (let k = 0; k < ring.length; k++) {
    const [ua, va] = ring[k];
    const [ub, vb] = ring[(k + 1) % ring.length];
    const pa = foot(ua, va);
    const pb = foot(ub, vb);
    const ha = elbphiRoofHeight(ua, va);
    const hb = elbphiRoofHeight(ub, vb);
    const n = outward(pa, pb);
    for (let r = 0; r < ROWS; r++) {
      const fa0 = GLASS_Y0 + ((ha - GLASS_Y0) * r) / ROWS;
      const fa1 = GLASS_Y0 + ((ha - GLASS_Y0) * (r + 1)) / ROWS;
      const fb0 = GLASS_Y0 + ((hb - GLASS_Y0) * r) / ROWS;
      const fb1 = GLASS_Y0 + ((hb - GLASS_Y0) * (r + 1)) / ROWS;
      const loggia = (k * 7 + r * 3) % 11 === 0;
      const col = loggia ? cFrame : glass[(k + r * 2) % glass.length];
      b.quad(v3(pa, fa0), v3(pb, fb0), v3(pb, fb1), v3(pa, fa1), col, n);
    }
    // Liseré blanc sous le toit
    const off = n.clone().multiplyScalar(0.08);
    b.quad(v3(pa, ha - 0.7).add(off), v3(pb, hb - 0.7).add(off), v3(pb, hb).add(off), v3(pa, ha).add(off), cFrame, n);
  }

  // --- Toit ondulé (grille NU × NV)
  const cRoof = C(ELBPHI_COLORS.roof);
  const R = (u: number, v: number): THREE.Vector3 => v3(foot(u, v), elbphiRoofHeight(u, v));
  for (let i = 0; i < NU; i++) {
    for (let j = 0; j < NV; j++) {
      const u0 = i / NU;
      const u1 = (i + 1) / NU;
      const w0 = j / NV;
      const w1 = (j + 1) / NV;
      b.quad(R(u0, w0), R(u1, w0), R(u1, w1), R(u0, w1), cRoof, up);
    }
  }
  return b.build();
}

function buildLow(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const C = (h: number): THREE.Color => new THREE.Color(h);
  const up = new THREE.Vector3(0, 1, 0);
  const v3 = (p: THREE.Vector2, y: number): THREE.Vector3 => new THREE.Vector3(p.x, y, p.y);
  const N = 6;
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
    const n = new THREE.Vector3(pb.y - pa.y, 0, -(pb.x - pa.x));
    const mid = new THREE.Vector3((pa.x + pb.x) / 2, 0, (pa.y + pb.y) / 2);
    if (n.dot(mid) < 0) n.multiplyScalar(-1);
    b.quad(v3(pa, 0), v3(pb, 0), v3(pb, GLASS_Y0), v3(pa, GLASS_Y0), C(ELBPHI_COLORS.brick), n);
    b.quad(
      v3(pa, GLASS_Y0),
      v3(pb, GLASS_Y0),
      v3(pb, elbphiRoofHeight(ub, vb)),
      v3(pa, elbphiRoofHeight(ua, va)),
      C(ELBPHI_COLORS.glass[0]),
      n,
    );
  }
  const R = (u: number, v: number): THREE.Vector3 => v3(foot(u, v), elbphiRoofHeight(u, v));
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < 2; j++) {
      b.quad(R(i / N, j / 2), R((i + 1) / N, j / 2), R((i + 1) / N, (j + 1) / 2), R(i / N, (j + 1) / 2), C(ELBPHI_COLORS.roof), up);
    }
  }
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
  const low = buildLow();
  const hiGroup = new THREE.Group();
  const hiMesh = new THREE.Mesh(high, material);
  hiMesh.name = 'elbphi-high';
  hiMesh.castShadow = true;
  hiMesh.receiveShadow = true;
  // Contour : coque inversée légèrement agrandie (DESIGN §8 : outline sur les monuments héros).
  const outline = new THREE.Mesh(high, new THREE.MeshBasicMaterial({ color: 0x111418, side: THREE.BackSide }));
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
  return { object: lod, trianglesHigh: triCountOf(high) * 2 };
}

/** Matériau à utiliser si l'appelant n'en fournit pas (tests). */
export function createElbphiMaterial(): THREE.MeshToonMaterial {
  return createToonMaterial({ vertexColors: true });
}
