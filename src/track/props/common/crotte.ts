/**
 * La crotte géante, clin d'œil signature (demande du PO) : une par circuit, à un endroit propre à chaque lieu. Une seule
 * spirale qui s'affine, deux gros yeux, un sourire et des mouches. Décor seulement : hors de portée des karts, aucune
 * collision. Ni lieu de culte, ni lieu de mémoire, ni personnage, ni drapeau (`DESIGN.md`, « Crotte géante signature »).
 *
 * `addCrotte` : un maillage à couleurs de sommets, prêt à poser. `crotteShapes` : les formes, pour les villes qui les
 * fondent dans leur propre maillage (Lyon, Caventou) ; `markCrotte` signale alors sa place.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createToonMaterial } from '../../TrackBuilder';
import { compactMesh } from './compact';

/** Nom de l'objet posé dans le circuit (tests, captures). */
export const CROTTE_NAME = 'crotte';

/** Rayon au sol pour une hauteur de 1. */
export const CROTTE_RADIUS = 0.57;

const BROWN = 0x7a4a26;
const LIGHT = 0x9a6436;
const TURNS = 3.3;

/** Support posé sous la crotte, selon le lieu. */
export type CrotteBase = 'rocher' | 'radeau' | 'pot' | 'plat' | 'socle' | 'colonne';

export interface CrotteSpot {
  x: number;
  /** Dessous du support s'il y en a un, sinon de la crotte. */
  y: number;
  z: number;
  /** Point regardé (x, z) : d'où arrivent les karts. */
  face: readonly [x: number, z: number];
  /** Hauteur de la spirale (m). */
  size: number;
  base?: CrotteBase;
  /** Hauteur du support (m). */
  baseHeight?: number;
  /** Version à moitié moins de triangles, ou « mini » (≈ 220 : seulement les faces visibles), pour les cartes au plafond. */
  light?: boolean | 'mini';
  /** Lumière propre, en gris (circuits de nuit). */
  glow?: number;
}

/** Boudin en spirale conique, unité = hauteur 1, base en y = 0, pointe rabattue sur le côté. `outer` : sans les faces cachées (6 côtés). */
function coil(steps: number, sides: number, outer = false): THREE.BufferGeometry {
  const ring = (k: number): THREE.Vector3[] => {
    const u = k / steps;
    const a = u * TURNS * Math.PI * 2 + 2.2;
    const tube = (k === 0 ? 0.02 : 0.185) * (1 - u) ** 0.62 + 0.004;
    const far = 0.36 * (1 - u) ** 0.9 + 0.05 * u * u;
    const y = 0.17 + 0.8 * u ** 1.05;
    const out: THREE.Vector3[] = [];
    for (let i = 0; i < sides; i++) {
      const b = (i / sides) * Math.PI * 2;
      const r = far + Math.cos(b) * tube * 1.12;
      out.push(new THREE.Vector3(Math.cos(a) * r, Math.max(0, y + Math.sin(b) * tube), Math.sin(a) * r));
    }
    return out;
  };
  const pos: number[] = [];
  const push = (...v: THREE.Vector3[]): void => v.forEach((p) => pos.push(p.x, p.y, p.z));
  let prev = ring(0);
  for (let k = 1; k <= steps; k++) {
    const next = ring(k);
    for (let i = 0; i < sides; i++) {
      if (outer && (i === 2 || i === 3 || (i === 4 && k < steps * 0.65))) continue; // vers l'axe, ou posé sur la spire du dessous
      const j = (i + 1) % sides;
      push(prev[i], prev[j], next[i], prev[j], next[j], next[i]);
    }
    prev = next;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

const FLIES = [[-0.5, 0.85, 0.2], [0.46, 0.98, 0.1], [0.62, 0.6, 0.3], [-0.24, 1.14, 0], [-0.66, 0.5, 0.25]] as const;

/** Repère de la crotte : base en (x, y, z), visage tourné vers `face`. */
export function crotteMatrix(x: number, y: number, z: number, face: readonly [number, number]): THREE.Matrix4 {
  return new THREE.Matrix4().makeRotationY(Math.atan2(face[0] - x, face[1] - z)).setPosition(x, y, z);
}

/** Donne à `add` chaque forme, sa place et sa couleur. Les géométries sont libérées au retour. */
export function crotteShapes(add: (geo: THREE.BufferGeometry, m: THREE.Matrix4, color: number) => void, root: THREE.Matrix4, S: number, light: boolean | 'mini' = false): void {
  const m = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const roll = new THREE.Euler();
  const put = (g: THREE.BufferGeometry, px: number, py: number, pz: number, sx: number, sy: number, sz: number, color: number, rz = 0): void =>
    add(g, m.compose(at.set(px, py, pz), turn.setFromEuler(roll.set(0, 0, rz)), size.set(sx, sy, sz)).premultiply(root), color);
  if (light === 'mini') {
    miniShapes(put, S);
    return;
  }
  const spiral = light ? coil(38, 6) : coil(60, 9);
  const cone = new THREE.ConeGeometry(1, 1, light ? 6 : 8);
  const ball = new THREE.IcosahedronGeometry(1, 1);
  const fly = new THREE.IcosahedronGeometry(1, 0);
  const box = new THREE.BoxGeometry(1, 1, 1);
  put(spiral, 0, 0, 0, S, S, S, BROWN);
  // comble le milieu, sous les spires
  put(cone, 0, S * 0.36, 0, S * 0.36, S * 0.72, S * 0.36, LIGHT);
  for (const side of [-1, 1]) {
    put(ball, side * S * 0.15, S * 0.5, S * 0.36, S * 0.11, S * 0.14, S * 0.08, 0xffffff);
    put(light ? fly : ball, side * S * 0.135, S * 0.49, S * 0.425, S * 0.05, S * 0.065, S * 0.035, 0x1c1d22);
  }
  // sourire
  for (let i = -3; i <= 3; i++) {
    const a = (i / 3) * 1.05;
    put(box, Math.sin(a) * S * 0.2, S * (0.33 - Math.cos(a) * 0.11), S * 0.55, S * 0.085, S * 0.045, S * 0.05, 0xfff4e0, a);
  }
  // mouches
  const f = S / 18;
  for (const [fx, fy, fz] of light ? FLIES.slice(0, 3) : FLIES) {
    put(fly, fx * S, fy * S, fz * S, 0.42 * f, 0.34 * f, 0.5 * f, 0x23242a);
    for (const w of [-1, 1]) put(box, fx * S + w * 0.5 * f, fy * S + 0.38 * f, fz * S, 0.7 * f, 0.08 * f, 0.4 * f, 0xdfe9f2, w * 0.5);
  }
  for (const g of [spiral, cone, ball, fly, box]) g.dispose();
}

/** Même silhouette en ≈ 220 triangles : dehors des spires, dômes pour les yeux, dents plates, trois mouches sans ailes. */
function miniShapes(put: (g: THREE.BufferGeometry, px: number, py: number, pz: number, sx: number, sy: number, sz: number, color: number, rz?: number) => void, S: number): void {
  const dome = (sides: number): THREE.BufferGeometry => new THREE.ConeGeometry(1, 1, sides, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);
  const spiral = coil(21, 6, true);
  const cone = new THREE.ConeGeometry(1, 1, 6, 1, true);
  const [eye, pupil, tooth, fly] = [dome(8), dome(6), new THREE.PlaneGeometry(1, 1), new THREE.OctahedronGeometry(1, 0)];
  put(spiral, 0, 0, 0, S, S, S, BROWN);
  put(cone, 0, S * 0.36, 0, S * 0.54, S * 0.72, S * 0.54, BROWN); // large : bouche aussi le départ de la spirale
  for (const side of [-1, 1]) {
    put(eye, side * S * 0.15, S * 0.5, S * 0.3, S * 0.12, S * 0.15, S * 0.14, 0xffffff);
    put(pupil, side * S * 0.135, S * 0.49, S * 0.41, S * 0.055, S * 0.07, S * 0.05, 0x1c1d22);
  }
  for (let i = -3; i <= 3; i++) {
    const a = (i / 3) * 1.05;
    put(tooth, Math.sin(a) * S * 0.2, S * (0.33 - Math.cos(a) * 0.11), S * 0.58, S * 0.085, S * 0.045, 1, 0xfff4e0, a);
  }
  for (const [fx, fy, fz] of FLIES.slice(0, 3)) put(fly, fx * S, fy * S, fz * S, S * 0.03, S * 0.022, S * 0.03, 0x23242a);
  for (const g of [spiral, cone, eye, pupil, tooth, fly]) g.dispose();
}

/** Support de hauteur `h`, dessus en y = 0, assez large pour une crotte de hauteur `S`. */
function baseShapes(base: CrotteBase, h: number, S: number, add: (geo: THREE.BufferGeometry, m: THREE.Matrix4, color: number) => void, root: THREE.Matrix4): void {
  const R = S * CROTTE_RADIUS;
  const m = new THREE.Matrix4();
  const put = (g: THREE.BufferGeometry, x: number, y: number, z: number, color: number): void => {
    add(g, m.makeTranslation(x, y, z).premultiply(root), color);
    g.dispose();
  };
  /** Tronc de cône : rayon haut, rayon bas, hauteur, dessous en `y`. */
  const drum = (top: number, bottom: number, height: number, y: number, color: number, sides = 10): void => put(new THREE.CylinderGeometry(top, bottom, height, sides), 0, y + height / 2, 0, color);
  if (base === 'rocher') {
    drum(R * 1.12, R * 1.5, h, -h, 0xd9cfb8, 9);
    drum(R * 1.45, R * 1.75, h * 0.35, -h, 0xc4b89e, 7);
  } else if (base === 'radeau') {
    for (let i = -3; i <= 3; i++) put(new THREE.BoxGeometry(R * 0.31, h, R * (i % 2 ? 2.5 : 2.3)), i * R * 0.34, -h / 2, 0, i % 2 ? 0xa9794a : 0x8f6238);
    for (const x of [-1, 1]) for (const z of [-1, 1]) put(new THREE.CylinderGeometry(S * 0.05, S * 0.05, S * 0.34, 6), x * R * 1.02, S * 0.06, z * R * 1.02, 0xd23b36);
  } else if (base === 'pot') {
    drum(R * 1.12, R * 0.86, h, -h, 0x5fb8e8, 14);
    drum(R * 1.26, R * 1.26, h * 0.16, -h * 0.16, 0xffffff, 14);
    put(new THREE.BoxGeometry(R * 0.5, h * 0.5, R * 0.22), R * 1.35, -h * 0.5, 0, 0xffffff);
  } else if (base === 'plat') {
    drum(R * 1.5, R * 1.1, h, -h, 0xd7dde2, 16);
    drum(R * 1.16, R * 1.16, h * 0.1, -h * 0.02, 0xf4f7f9, 16);
  } else if (base === 'socle') {
    put(new THREE.BoxGeometry(R * 2.1, h * 0.8, R * 2.1), 0, -h * 0.5, 0, 0xf1ede2);
    for (const y of [-h * 0.05, -h * 0.95]) put(new THREE.BoxGeometry(R * 2.35, h * 0.1, R * 2.35), 0, y, 0, 0xd8b45a);
  } else {
    drum(R * 0.72, R * 0.8, h, -h, 0xe9e0cb, 12);
    drum(R * 1.3, R * 0.75, S * 0.22, -S * 0.3, 0xf5eedd, 12);
    drum(R * 1.36, R * 1.36, S * 0.08, -S * 0.08, 0xd8b45a, 12);
  }
}

/** Pose un repère sans maillage là où la ville a fondu la crotte dans son décor. */
export function markCrotte(root: THREE.Object3D, x: number, y: number, z: number, size: number): THREE.Object3D {
  const o = new THREE.Object3D();
  o.name = CROTTE_NAME;
  o.position.set(x, y, z);
  o.userData.size = size;
  root.add(o);
  return o;
}

/** Pose la crotte du circuit : un seul maillage, compacté, sans ombre portée (un appel de dessin). */
export function addCrotte(root: THREE.Object3D, spot: CrotteSpot): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  const c = new THREE.Color();
  const add = (geo: THREE.BufferGeometry, m: THREE.Matrix4, color: number): void => {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m);
    g.deleteAttribute('uv');
    c.set(color);
    const n = g.getAttribute('position').count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g);
  };
  const h = spot.base ? (spot.baseHeight ?? 2) : 0;
  const local = crotteMatrix(0, 0, 0, [spot.face[0] - spot.x, spot.face[1] - spot.z]);
  crotteShapes(add, local, spot.size, spot.light);
  if (spot.base) baseShapes(spot.base, h, spot.size, add, local);
  const geo = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  // un peu de lumière propre, à la couleur de chaque forme : lisible de nuit, dans la brume et en salle
  const mat = createToonMaterial({ vertexColors: true, emissive: new THREE.Color(spot.glow ?? 0x585858) });
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;');
  };
  const mesh = new THREE.Mesh(geo, mat);
  compactMesh(mesh);
  mesh.name = CROTTE_NAME;
  mesh.position.set(spot.x, spot.y + h, spot.z);
  mesh.userData.size = spot.size;
  root.add(mesh);
  return mesh;
}
