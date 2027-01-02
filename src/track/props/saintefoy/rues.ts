/**
 * Sainte-Foy-lès-Lyon : clôtures propriété par propriété (murets, haies, grilles, buis, boudins de mousse du terrain…),
 * rues voisines prolongées derrière leurs barrières, poteaux et fils, passages piétons, bitume rapiécé, arbres et bois.
 */
import * as THREE from 'three';
import type { Steps } from '../../../core/steps';
import type { BuiltTrack } from '../../TrackBuilder';
import { Face, UP, type Mass, type Skin } from '../caventou/kit';
import { HOUSE_AT } from './depart';
import { CARS, GARDEN } from './domaine';
import { plan, real, ROAD_HALF_WIDTH, WALL_HALF_WIDTH, type P2 } from './layout';
import { inside, toPath, type Bourg } from './bourg';
import { C } from './maisons';
import { buildCarrefours, corps, dansRue, ouvertures, TROTTOIR } from './carrefours';
import { lieu, maison, mur, panneau, plante, portail as portailReleve, pose, poteaux, reste, surLigne, type Pose } from './facades';
import { POOLS, STREETS } from './plan';
import { MAISONS, MURS, PANNEAUX, PLANTES, PORTAILS, POTEAUX } from './releve';

export type Style =
  | 'vert' | 'haie' | 'rouille' | 'pierre' | 'gris' | 'ocre' | 'blanc' | 'palissade' | 'rondins' | 'buis' | 'prairie' | 'muret' | 'mousse' | 'laurier' | 'butee' | 'potelets' | 'beton' | 'bord' | 'galets' | 'lierre' | 'soutien' | 'rien';

const dark = (c: number, k: number): number => new THREE.Color(c).multiplyScalar(k).getHex();
const HEDGE = [0x4c7437, 0x5b803d, 0x436a35, 0x6c8a45, 0x7d7a43];

/** Élément continu d'un pan : face, dessus et dos, sans les bouts (le pan voisin les cache). */
function slab(f: Face, e: number, y0: number, y1: number, w0: number, w1: number, c: number, skin: Skin = 'none'): void {
  const { mass: m, n } = f;
  m.poly([f.p(0, y0, w1), f.p(e, y0, w1), f.p(e, y1, w1), f.p(0, y1, w1)], c, n, skin);
  m.poly([f.p(0, y1, w0), f.p(e, y1, w0), f.p(e, y1, w1), f.p(0, y1, w1)], c, UP, skin);
  if (y1 > 1) m.poly([f.p(0, y0, w0), f.p(e, y0, w0), f.p(e, y1, w0), f.p(0, y1, w0)], c, n.clone().negate(), skin);
}

/** Un pan de clôture de longueur `l` sur la face `f` (tournée vers la piste) ; `k` : numéro du pan, `seed` : propriété. */
export function pan(f: Face, l: number, style: Style, k: number, seed: number): void {
  const e = l + 0.03;
  const rough = (Math.sin(k * 12.9 + seed * 4.1) + 1) / 2;
  const hedge = (y0: number, y1: number, w0: number, w1: number, c = HEDGE[seed % 5]): void => slab(f, e, y0, y1 + rough * 0.16, w0, w1, k % 3 ? c : dark(c, 0.92), 'rough');
  const tiles = (y: number, c: number = C.tile3): void => {
    f.mass.poly([f.p(0, y, 0.2), f.p(e, y, 0.2), f.p(e, y + 0.26, -0.17), f.p(0, y + 0.26, -0.17)], c, UP, 'tile');
    f.mass.poly([f.p(0, y, -0.54), f.p(e, y, -0.54), f.p(e, y + 0.26, -0.17), f.p(0, y + 0.26, -0.17)], c, UP, 'tile');
  };
  switch (style) {
    case 'vert':
      slab(f, e, 0, 0.55, -0.25, 0, [0xe9e5da, 0xcfc8b8][seed % 2], 'rough');
      for (const y of [0.78, 1.05]) slab(f, e, y, y + 0.06, -0.12, -0.06, C.green);
      f.block(0, 0.08, 0.5, 1.15, -0.14, -0.04, C.green);
      hedge(0.3, 1.25, -1.1, -0.35);
      break;
    case 'haie':
      hedge(0, 1.45 + (seed % 3) * 0.15, -1, 0);
      break;
    case 'rouille':
      slab(f, e, 0, 0.5, -0.28, 0, 0xb9ae99, 'rough');
      for (const y of [0.72, 0.98]) slab(f, e, y, y + 0.05, -0.16, -0.1, C.rust);
      if (k % 2) f.block(0, 0.3, 0, 1.2, -0.3, 0.02, 0xc7bda9, 'rough');
      hedge(0.3, 1.1 + (k % 2) * 0.35, -1.2, -0.4, k % 3 === 1 ? 0x8a6a45 : HEDGE[(seed + k) % 5]);
      break;
    case 'pierre':
      slab(f, e, 0, 1.5, -0.4, 0, 0xc2b294, 'rubble');
      slab(f, e, 1.5, 1.62, -0.46, 0.06, 0xd6cbb4);
      break;
    case 'gris':
      slab(f, e, 0, 1.75, -0.3, 0, k % 2 ? 0xa8a59c : 0x9d9a91, 'rough');
      if (rough > 0.45) slab(f, e, 1.05 + rough * 0.4, 2, -0.5, 0.1, C.ivy, 'rough');
      break;
    case 'ocre':
      slab(f, e, 0, 2, -0.35, 0, 0xd2a868, 'rough');
      tiles(1.97, C.tile2);
      if (rough > 0.72) slab(f, e, 1.2, 2.2, -0.3, 0.12, C.ivy, 'rough');
      break;
    case 'muret':
      slab(f, e, 0, 0.72, -0.35, 0, k % 2 ? 0xc9b894 : 0xbfae8a, 'rubble');
      slab(f, e, 0.72, 0.84, -0.4, 0.05, 0xdcd2ba);
      break;
    case 'mousse':
      // boudins de protection : rien n'arrête le regard
      slab(f, e, 0, 0.62, -0.35, 0, k % 2 ? 0xf1f1ec : 0x6fb23a);
      break;
    case 'laurier':
      slab(f, e, 0, 2.1 + rough * 0.15, -1.3, 0, k % 2 ? 0x3f6a2c : 0x476f30, 'rough');
      for (const u of [0.25, 0.7]) f.shape([[l * u - 0.5, 0.5 + rough], [l * u + 0.4, 0.4 + rough * 0.8], [l * u + 0.2, 1.1 + rough * 0.7]], 0.05, 0x4f7c36, 'rough');
      break;
    case 'blanc':
      slab(f, e, 0, 1.9, -0.25, 0, 0xefece3, 'rough');
      slab(f, e, 1.9, 2, -0.3, 0.05, 0xd8d4c8);
      break;
    case 'palissade':
      for (let u = 0; u < l - 0.05; u += l / 6) f.block(u, u + l / 6, 0, 2.05, -0.06, Math.round((u / l) * 6) % 2 ? 0.05 : 0, Math.round((u / l) * 6) % 2 ? 0xf3f3f0 : 0xdcdddb);
      f.rect(0, e, 1.5, 1.74, 0.07, k % 2 ? 0xd1392f : 0xf4f1e8);
      new Face(f.mass, f.p(0, 0, -0.08), f.t, f.n.clone().negate()).rect(0, e, 0, 2.05, 0, 0xcfd0ce);
      break;
    case 'rondins':
      for (const y of [0.38, 0.8]) f.mass.tube(f.p(0, y, -0.1), f.p(e, y, -0.1), 0.085, 0x8a6a48, 3);
      f.mass.tube(f.p(0, 0, -0.1), f.p(0, 1, -0.1), 0.1, 0x76583b, 4);
      break;
    case 'prairie':
      f.mass.tube(f.p(0, 0, -0.1), f.p(0, 0.85, -0.1), 0.07, 0x76583b, 4);
      slab(f, e, 0.6, 0.72, -0.14, -0.08, 0x9a7a55);
      f.mass.poly([f.p(0, 0.02, 0.25), f.p(e, 0.02, 0.25), f.p(e, 0.3, -0.2), f.p(0, 0.3, -0.2)], 0x7d9c49, UP, 'rough');
      break;
    case 'buis':
      slab(f, e, 0, 0.62, -0.7, 0, k % 2 ? 0x4d7a38 : 0x467033, 'rough');
      if (k % 4 === 0) f.mass.add(new THREE.IcosahedronGeometry(0.5, 1), new THREE.Matrix4().setPosition(f.p(0.2, 0.85, -0.35)), 0x3f6b33);
      break;
    case 'butee':
      slab(f, e, 0, 0.24, -0.3, 0, k % 2 ? 0xe9e7df : 0xb9b6ad);
      break;
    case 'potelets':
      slab(f, e, 0, 0.16, -0.3, 0, 0xc9c3b4);
      f.mass.tube(f.p(0, 0, -0.15), f.p(0, 0.95, -0.15), 0.05, 0x49545c, 4);
      f.mass.tube(f.p(0, 0.9, -0.15), f.p(e, 0.9, -0.15), 0.035, 0x49545c, 4);
      f.mass.tube(f.p(0, 0.5, -0.15), f.p(e, 0.5, -0.15), 0.025, 0x49545c, 3);
      break;
    case 'beton':
      slab(f, e, 0, 1.85, -0.22, 0, k % 2 ? 0xa7a49d : 0x989590, 'rough');
      f.block(0, 0.16, 0, 2, -0.26, 0.06, 0x8b8883);
      if (rough > 0.5) slab(f, e, 1.3, 2.15, -0.6, 0.12, rough > 0.75 ? 0x56803c : C.ivy, 'rough');
      break;
    case 'bord':
      slab(f, e, 0, 0.22, -0.2, 0, 0xd9d6cc);
      if (rough > 0.4) f.mass.poly([f.p(0.2, 0.2, -0.3), f.p(l * 0.7, 0.2, -0.3), f.p(l * 0.5, 0.55, -0.35)], 0x6f9440, f.n);
      break;
    case 'galets':
      slab(f, e, 0, 2.25, -0.35, 0, k % 5 === 3 ? 0xe2d3b6 : 0xd9bf98, k % 5 === 3 ? 'rough' : 'rubble');
      tiles(2.22);
      break;
    case 'lierre': {
      // talus : deux pans en relief, son dessus, et le flanc qui ferme le ressaut en montant
      const g = (i: number): number => 2.5 + 0.35 * Math.sin(i * 12.9);
      const [h0, h1] = [g(k), g(k + 1)];
      const c = [0x3f6b35, 0x4b7a3a, 0x365d2f][k % 3];
      f.mass.poly([f.p(0, 0, 0.1), f.p(0, h0 * 0.5, -0.45), f.p(0, h0, -1.65), f.p(0, h0 - 0.7, -4), f.p(0, -0.5, -4)], dark(c, 0.9), f.p(0, 0, 0).sub(f.p(1, 0, 0)), 'rough');
      f.mass.poly([f.p(0, 0, 0.1), f.p(e, 0, 0.1), f.p(e, h1 * 0.5, -0.45), f.p(0, h0 * 0.5, -0.45)], c, f.n, 'rough');
      f.mass.poly([f.p(0, h0 * 0.5, -0.45), f.p(e, h1 * 0.5, -0.45), f.p(e, h1, -1.65), f.p(0, h0, -1.65)], dark(c, 1.15), f.n.clone().add(UP), 'rough');
      f.mass.poly([f.p(0, h0, -1.65), f.p(e, h1, -1.65), f.p(e, h1 - 0.7, -4), f.p(0, h0 - 0.7, -4)], 0x7a6a45, UP, 'rough');
      break;
    }
    case 'soutien':
      slab(f, e, 0, 2.5, -0.5, 0, k % 2 ? 0x9a958a : 0x8d897f, 'rough');
      slab(f, e, 1.7 - rough * 0.9, 2.75, -0.9, 0.14, k % 2 ? C.ivy : 0x4b7a3a, 'rough');
      break;
    case 'rien':
  }
}

/** Portail ou portillon entre deux piliers. */
function portail(f: Face, l: number, seed: number): void {
  const c = [0x3b4650, 0x2c6b4b, 0xf0eee6, 0x23282c, 0x8a5a3a, 0x7d8f96][seed % 6];
  const p = [0xe9dcc0, 0xc8bda8, 0xf0ece2][seed % 3];
  for (const u of [0, l - 0.4]) {
    f.block(u, u + 0.4, 0, 1.6, -0.4, 0.05, p, 'rough', true);
    f.block(u - 0.06, u + 0.46, 1.6, 1.72, -0.46, 0.1, dark(p, 0.94), 'none', true);
  }
  if (seed % 2) {
    f.block(0.42, l - 0.42, 0.1, 1.45, -0.2, -0.14, c, 'none', true);
    f.rect(l / 2 - 0.03, l / 2 + 0.03, 0.1, 1.45, -0.12, dark(c, 0.7));
  } else {
    for (let u = 0.5; u < l - 0.5; u += 0.2) f.bar(u, 1.4, c, 0.12);
    for (const y of [0.15, 1.3]) f.block(0.42, l - 0.42, y, y + 0.07, -0.05, 0.03, c);
  }
}

/** Bois du nord-ouest (il descend derrière le parking rose et le pignon nord) et parking rose. */
export const WOOD: readonly P2[] = [plan(-73, 138), plan(-60, 158), plan(-105, 190), plan(-165, 160), plan(-175, 60), plan(-150, -45), plan(-112, -60), plan(-73, -28)];
const ROSE: readonly P2[] = [plan(70, 105), plan(-62, 105), plan(-62, 156), plan(20, 172), plan(66, 154)];

/** Longueur visée d'un pan (m). */
const PAN = 3.7;

interface Stretch {
  side: 1 | -1;
  from: number;
  to: number;
  styles: readonly Style[];
  /** Longueur moyenne d'une propriété (m). */
  lot?: number;
  gates?: boolean;
}

/** Clôture le long d'une ligne quelconque (hors piste), tournée vers `toward`. */
export function murLibre(t: Bourg, pts: readonly P2[], style: Style, toward: P2, step = 3, both = false): void {
  let k = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(l / step));
    for (let j = 0; j < n; j++, k++) {
      const p: P2 = [a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n];
      const q: P2 = [a[0] + ((b[0] - a[0]) * (j + 1)) / n, a[1] + ((b[1] - a[1]) * (j + 1)) / n];
      if (t.toTrack((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) < WALL_HALF_WIDTH + 1) continue;
      if (t.horsVoies(...p) < 0.4 || t.horsVoies(...q) < 0.4) continue;
      if (t.built.some((o) => inside(p[0], p[1], o.poly) || inside(q[0], q[1], o.poly))) continue;
      const y = Math.min(t.ground(...p), t.ground(...q)) - 0.08;
      const f = t.face(p, q, toward, y);
      pan(f, l / n, style, k, 3);
      if (both) pan(new Face(t.mass, f.p(l / n, 0, -0.5), f.t.clone().negate(), f.n.clone().negate()), l / n, style, k, 3);
    }
  }
}

/** Bande peinte sur la chaussée, entre deux écarts à l'axe. */
export function marque(t: Bourg, s0: number, s1: number, l0: number, l1: number, color: number, dy = 0.03, m: Mass = t.paint): void {
  const n = Math.max(1, Math.round((s1 - s0) / 2.4));
  for (let i = 0; i < n; i++) {
    const [a, b] = [s0 + ((s1 - s0) * i) / n, s0 + ((s1 - s0) * (i + 1)) / n];
    m.poly([t.atY(a, l0, dy), t.atY(b, l0, dy), t.atY(b, l1, dy), t.atY(a, l1, dy)], color, UP, 'rough');
  }
}
function zebra(t: Bourg, s: number): void {
  for (let l = -4.9; l < 4.9; l += 1.15) marque(t, s, s + 2.6, l, l + 0.58, 0xf0efe9);
}

/** Vélo peint et sa flèche, au sol (deux roues, cadre, pointe). */
function velo(t: Bourg, s: number, lat: number): void {
  const c = 0xe9e8e2;
  const P = (a: number, b: number): THREE.Vector3 => t.atY(s + a, lat + b, 0.035);
  for (const a of [-0.62, 0.62]) for (let i = 0; i < 8; i++) {
    const [p, q] = [i * 0.7854, (i + 1) * 0.7854];
    t.paint.poly([P(a + 0.45 * Math.cos(p), 0.45 * Math.sin(p)), P(a + 0.45 * Math.cos(q), 0.45 * Math.sin(q)), P(a + 0.33 * Math.cos(q), 0.33 * Math.sin(q)), P(a + 0.33 * Math.cos(p), 0.33 * Math.sin(p))], c, UP, 'rough');
  }
  marque(t, s - 0.6, s + 0.6, lat - 0.06, lat + 0.06, c, 0.035);
  marque(t, s + 2, s + 4, lat - 0.15, lat + 0.15, c, 0.035);
  t.paint.poly([P(4, -0.5), P(4, 0.5), P(5.2, 0)], c, UP, 'rough');
}

/** Retire les murs bas du constructeur de piste : les clôtures les remplacent. */
export function retireMurs(track: BuiltTrack): void {
  const mesh = track.root.getObjectByName('structures') as THREE.Mesh;
  const old = mesh.geometry as THREE.BufferGeometry;
  const g = old.index ? old.toNonIndexed() : old;
  const pos = g.getAttribute('position');
  const keep: number[] = [];
  for (let i = 0; i + 2 < pos.count; i += 3) {
    let edge = true;
    for (let k = 0; k < 3 && edge; k++) edge = Math.abs(track.spline.lateralOf(pos.getX(i + k), pos.getZ(i + k))) > WALL_HALF_WIDTH - 0.1;
    if (!edge) keep.push(i, i + 1, i + 2);
  }
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    const n = a.itemSize;
    const arr = new Float32Array(keep.length * n);
    keep.forEach((v, i) => {
      for (let k = 0; k < n; k++) arr[i * n + k] = a.getComponent(v, k);
    });
    out.setAttribute(name, new THREE.BufferAttribute(arr, n));
  }
  mesh.geometry = out;
}

/** Repeint la chaussée et ses bords selon le lieu, dans le maillage du terrain. */
export function repeint(track: BuiltTrack, tones: readonly (readonly [from: number, road: number, edge: number])[]): void {
  const mesh = track.root.getObjectByName('terrain') as THREE.Mesh;
  const pos = mesh.geometry.getAttribute('position');
  const col = mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
  const c = new THREE.Color();
  const { spline } = track;
  for (let i = 0; i + 2 < pos.count; i += 3) {
    let [l0, l1, s0, s1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let k = 0; k < 3; k++) {
      const lat = spline.lateralOf(pos.getX(i + k), pos.getZ(i + k));
      l0 = Math.min(l0, lat);
      l1 = Math.max(l1, lat);
      s0 = Math.min(s0, spline.lastS);
      s1 = Math.max(s1, spline.lastS);
    }
    const lat = Math.abs(l0 + l1) / 2;
    // bordure : rabattue au niveau de la chaussée et de l'accotement (pas de jour de part et d'autre)
    if (lat < ROAD_HALF_WIDTH && lat > ROAD_HALF_WIDTH - 1.1)
      for (let k = 0; k < 3; k++) pos.setY(i + k, pos.getY(i + k) - (Math.abs(spline.lateralOf(pos.getX(i + k), pos.getZ(i + k))) > ROAD_HALF_WIDTH - 0.6 ? 0.05 : 0.03));
    if (lat > WALL_HALF_WIDTH + 1.5) continue;
    const s = s1 - s0 > 50 ? 0 : (s0 + s1) / 2;
    let tone = tones[0];
    for (const q of tones) if (s >= q[0]) tone = q;
    c.set(lat < ROAD_HALF_WIDTH - 0.05 ? tone[1] : tone[2]);
    const n = 1 + Math.sin(Math.floor(s / 7) * 3.7) * 0.025;
    for (let k = 0; k < 3; k++) col.setXYZ(i + k, c.r * n, c.g * n, c.b * n);
  }

}

/** Maisons, murs, portails, poteaux, panneaux et arbres du relevé. */
export function* buildReleve(t: Bourg, o: Pose): Steps<void> {
  for (const [i, q] of MAISONS.entries()) {
    maison(t, q, o);
    if (i % 12 === 11) yield;
  }
  for (const [i, q] of MURS.entries()) {
    mur(t, q, o);
    if (i % 12 === 11) yield;
  }
  for (const q of PORTAILS) if (!dansRue(t, q.c, lieu(q.m))) portailReleve(t, q);
  yield;
  for (const q of PLANTES) plante(t, q);
  for (const q of PANNEAUX) panneau(t, q);
  poteaux(t, POTEAUX);
  yield;
}
export const poseReleve = (t: Bourg): Pose => pose(t, PORTAILS.filter((p) => !dansRue(t, p.c, lieu(p.m))));

export function* buildRues(t: Bourg, o: Pose): Steps<void> {
  const len = t.spline.length;
  const S = (e: number, n: number): number => t.sr(e, n);
  const coin = S(-264, -199);
  const jardins = t.s(plan(68, 117));
  const nord = t.s(plan(-64, 117));
  const chevet = t.s(plan(-64, -46));
  const stade = t.s(plan(2, -58));
  const touche = t.s(plan(83, -213));
  const ecole = S(-6, 59);
  const [entre, sort] = [t.s(plan(23.1, -98.4)), t.s(plan(70.5, -189))];
  const carrefour = S(-162.3, 200.5);
  const chantier = S(-84, 250.5);
  const entree = S(-37, 280);
  const ruelle = S(50, 155);
  const angle = S(112, 86);
  const fonds = S(61.8, 41.7);
  const at0 = t.s(HOUSE_AT);
  const house = at0 > len / 2 ? at0 - len : at0;
  const list: Stretch[] = [
    // rue pavillonnaire : à droite (après la maison du départ), puis à gauche
    { side: 1, from: house + 16.6, to: 92, styles: ['haie', 'vert'], lot: 24, gates: true },
    { side: 1, from: 92, to: 190, styles: ['vert', 'haie', 'rouille'], lot: 25, gates: true },
    { side: 1, from: 190, to: coin - 12, styles: ['rouille', 'pierre', 'haie', 'vert'], lot: 24, gates: true },
    { side: -1, from: 0, to: 60, styles: ['vert', 'haie'], lot: 27, gates: true },
    { side: -1, from: 60, to: 190, styles: ['potelets', 'pierre', 'haie'], lot: 22, gates: true },
    { side: -1, from: 190, to: coin - 8, styles: ['pierre', 'gris', 'vert', 'haie'], lot: 23, gates: true },
    // coin : mur gris moussu, portail noir ; allée du domaine dans l'herbe
    { side: -1, from: coin - 8, to: coin + 26, styles: ['gris'], lot: 40, gates: true },
    { side: 1, from: coin - 12, to: coin + 26, styles: ['haie', 'vert'], lot: 20, gates: true },
    { side: -1, from: coin + 26, to: jardins - 10, styles: ['prairie'] },
    { side: 1, from: coin + 26, to: jardins - 10, styles: ['prairie'] },
    // parking rose à gauche, muret des jardins à droite ; puis le bois et le pignon nord
    { side: -1, from: jardins - 10, to: nord - 24, styles: ['bord'] },
    { side: 1, from: jardins - 10, to: nord - 16, styles: ['muret'] },
    { side: -1, from: nord - 24, to: chevet - 26, styles: ['rondins'] },
    { side: 1, from: nord - 16, to: nord + 62, styles: ['buis'] },
    { side: 1, from: nord + 62, to: stade + 6, styles: ['bord'] },
    { side: -1, from: chevet - 26, to: stade - 8, styles: ['pierre', 'haie'], lot: 26 },
    { side: -1, from: stade - 8, to: entre - 3, styles: ['ocre'] },
    { side: 1, from: stade + 6, to: entre - 3, styles: ['ocre'] },
    // terrain de sport, puis allée de l'école
    { side: -1, from: entre - 3, to: sort + 4, styles: ['mousse'] },
    { side: 1, from: entre - 3, to: sort + 4, styles: ['mousse'] },
    { side: -1, from: sort + 4, to: touche + 6, styles: ['buis'] },
    { side: -1, from: touche + 6, to: ecole - 15, styles: ['bord'] },
    { side: -1, from: ecole - 15, to: ecole + 11, styles: ['bord'] },
    { side: 1, from: sort + 4, to: ecole - 12, styles: ['laurier'] },
    { side: 1, from: ecole - 12, to: ecole + 12, styles: ['pierre'] },
    // rue droite : ce que le relevé ne couvre pas
    { side: -1, from: ecole + 11, to: carrefour - 10, styles: ['blanc', 'haie', 'pierre'], lot: 20 },
    { side: 1, from: ecole + 12, to: carrefour - 8, styles: ['bord'] },
    // grande rue
    { side: -1, from: carrefour - 10, to: carrefour + 46, styles: ['potelets'] },
    { side: 1, from: carrefour - 8, to: chantier + 4, styles: ['potelets'] },
    { side: -1, from: carrefour + 46, to: entree - 22, styles: ['blanc', 'haie', 'blanc'], lot: 24 },
    { side: 1, from: chantier + 4, to: entree - 14, styles: ['potelets'] },
    { side: -1, from: entree - 22, to: entree + 20, styles: ['potelets'] },
    { side: 1, from: entree - 14, to: entree + 22, styles: ['haie'] },
    // parking puis ruelle
    { side: -1, from: entree + 20, to: ruelle - 4, styles: ['butee'] },
    { side: 1, from: entree + 22, to: ruelle - 4, styles: ['butee'] },
    { side: -1, from: ruelle - 4, to: angle - 16, styles: ['bord'] },
    { side: 1, from: ruelle - 4, to: angle - 20, styles: ['beton'] },
    // retour
    { side: -1, from: angle - 16, to: angle + 20, styles: ['bord'] },
    { side: 1, from: angle - 20, to: angle + 24, styles: ['gris'] },
    { side: -1, from: angle + 20, to: fonds + 8, styles: ['blanc', 'ocre', 'pierre'], lot: 22, gates: true },
    { side: 1, from: angle + 24, to: fonds - 6, styles: ['pierre', 'vert', 'blanc'], lot: 22, gates: true },
    { side: 1, from: fonds - 6, to: len + house - 19.2, styles: ['vert'], lot: 30 },
    { side: -1, from: fonds + 8, to: len, styles: ['vert', 'rouille'], lot: 30, gates: true },
  ];
  const near = (s: readonly [number, number][]): [number, number][] => s.flatMap(([a, b]): [number, number][] => [[a, b], [a + len, b + len], [a - len, b - len]]);
  const mouths = { '1': near(ouvertures(t, 1)), '-1': near(ouvertures(t, -1)) };
  const gates = PORTAILS.filter((p) => !dansRue(t, p.c, lieu(p.m))).map((p) => [p.c, lieu(p.m) - p.w / 2, lieu(p.m) + p.w / 2] as const);
  let n = 0;
  for (const q of list) {
    const count = Math.max(1, Math.round((q.to - q.from) / PAN));
    const step = (q.to - q.from) / count;
    const lot = Math.max(1, Math.round((q.lot ?? 1e4) / PAN));
    for (let k = 0; k < count; k++) {
      const s = q.from + k * step;
      const [a, b] = [t.at(s, q.side * 7.1), t.at(s + step, q.side * 7.1)];
      const mid: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if ([a, b, mid].some((p) => t.horsVoies(...p) < 0.9)) continue;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const y = Math.min(t.y(s), t.y(s + step)) - 0.06;
      const f = t.face(a, b, t.at(s + step / 2, 0), y);
      // ouverture d'une rue : ses séparateurs la ferment (`carrefours.ts`) ; la clôture s'arrête juste avant
      const parts = reste(s, s + step, mouths[q.side]);
      // tronçon relevé : ses murs et ses portails sont déjà posés
      if (surLigne(o, q.side, s + step / 2)) continue;
      if (parts.length !== 1 || parts[0][1] - parts[0][0] < step - 0.01) {
        const style = q.styles[Math.floor(k / lot) % q.styles.length];
        for (const [p, r] of parts) {
          const [u, v] = [t.at(p, q.side * 7.1), t.at(r, q.side * 7.1)];
          pan(t.face(u, v, t.at((p + r) / 2, 0), y), Math.hypot(u[0] - v[0], u[1] - v[1]), style, k, n + Math.floor(k / lot));
        }
        continue;
      }
      // maison au ras du trottoir : c'est son mur qui borde la rue
      const ring = t.built.some((o) => Math.hypot(o.x - mid[0], o.z - mid[1]) < o.r + 2.6 && toPath(mid[0], mid[1], [...o.poly, o.poly[0]]) < 2.3);
      if (ring && q.styles[0] !== 'potelets' && q.styles[0] !== 'bord' && q.styles[0] !== 'palissade') {
        pan(f, l, 'bord', k, 0);
        continue;
      }
      const id = n + Math.floor(k / lot);
      const style = q.styles[Math.floor(k / lot) % q.styles.length];
      if (q.gates && lot > 2 && k % lot === Math.min(lot - 2, 2 + (id % 4)) && style !== 'potelets') portail(f, l, id);
      else pan(f, l, style, k, id);
    }
    n += Math.ceil(count / lot);
    yield;
  }

  // ---- rues voisines : chaussée, trottoirs, voitures garées
  for (const [i, st] of STREETS.entries()) {
    if (st.pts.every(([x, z]) => t.toTrack(x, z) > 130)) continue; // noyée dans la brume
    const pale = st.half < 3;
    const axe = corps(t, st);
    if (!pale && st.pts.some(([x, z]) => t.toTrack(x, z) < 45)) t.band(axe, -st.half - TROTTOIR, st.half + TROTTOIR, 0.06, 0xaaa396);
    t.band(axe, -st.half, st.half, 0.1, pale ? 0xa9a294 : 0x686a6e);
    if (!pale)
      for (let j = 0; j + 1 < st.pts.length; j++) {
        const [a, b] = [st.pts[j], st.pts[j + 1]];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let u = 5 + t.rand() * 7; u < l - 3; u += 8 + t.rand() * 16) {
          const s = t.rand() < 0.5 ? -1 : 1;
          const [dx, dz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
          const [x, z] = [a[0] + dx * u - dz * s * (st.half - 0.6), a[1] + dz * u + dx * s * (st.half - 0.6)];
          const r = t.toTrack(x, z);
          if (r <= 19 || r >= 60 || toPath(x, z, t.lane) <= 7) continue;
          const color = CARS[Math.floor(t.rand() * CARS.length)]; // tirage gardé : le reste du décor en dépend
          if (r < 44 && t.horsBois(x, z) > 2.5) t.cars.push({ x, z, yaw: Math.atan2(dx * s, dz * s), color });
        }
      }
    if (i % 8 === 7) yield;
  }

  yield;
  yield* buildCarrefours(t, (p) => t.horsVoies(...p) > 0.7, (c) => gates.filter((g) => g[0] === c).map(([, p, r]) => [p, r] as const));
  yield;

  // ---- bitume rapiécé, passages piétons, axe de la grande rue, flèches de la ruelle
  for (let s = 14; s < coin - 20; s += 17 + t.rand() * 19) {
    const l = -4.6 + t.rand() * 6.5;
    marque(t, s, s + 4 + t.rand() * 9, l, l + 1 + t.rand() * 1.6, [0x4f5257, 0x75777a, 0x595c61][Math.floor(t.rand() * 3)], 0.022);
  }
  for (let s = fonds + 22; s < len - 14; s += 24) marque(t, s, s + 6, -3 + t.rand() * 4, 2.4, 0x56595e, 0.022);
  for (const s of [fonds - 10, fonds + 9, carrefour - 20, carrefour + 30, chantier + 12, lieu(612) - 3, lieu(1315.4), lieu(1394.5)]) zebra(t, s);
  // livraisons : zigzag jaune
  for (let k = 0; k < 9; k++) marque(t, lieu(938) + k * 1.1, lieu(938) + k * 1.1 + 0.16, 3.9, 5.3, 0xe8b93a);
  for (const l of [3.9, 5.2]) marque(t, lieu(938), lieu(938) + 9, l, l + 0.12, 0xe8b93a);
  for (let s = carrefour + 36; s < entree - 24; s += 6) if (Math.abs(s - chantier - 13) > 4) marque(t, s, s + 2.8, -0.08, 0.08, 0xf0efe9);
  // rue droite : liseré vert et zigzag jaune devant l'école, bandes cyclables, damier du ralentisseur
  for (let s = lieu(612); s < lieu(658); s += 2.6) marque(t, s, s + 1.5, -5.5, -5.3, 0x3fc07a);
  for (let k = 0; k < 10; k++) for (const [a, b] of [[3.7, 4.5], [4.5, 5.3]] as const) marque(t, lieu(622) + k * 1.6 + (a < 4 ? 0 : 0.8), lieu(622) + k * 1.6 + (a < 4 ? 0.2 : 1), a, b, 0xe8b93a);
  for (const l of [3.6, 5.3]) marque(t, lieu(622), lieu(622) + 16, l, l + 0.13, 0xe8b93a);
  for (let s = lieu(664); s < lieu(784); s += 5) marque(t, s, s + 2.2, 3.55, 3.7, 0xf0efe9);
  for (const m of [668, 724, 762]) velo(t, lieu(m), -4);
  for (const q of [lieu(710) - 5, lieu(710) + 3]) for (let i = 0; i < 2; i++) for (let k = 0; k < 5; k++) marque(t, q + i, q + i + 1, -5 + k * 2 + i, -4 + k * 2 + i, 0xf3f2ec);
  yield;

  // ---- lampadaires
  for (const [s, side] of [[coin + 44, 1], [jardins - 12, -1], [carrefour + 58, -1], [chantier + 34, -1], [entree + 40, -1], [ruelle - 20, 1]] as const) {
    const [x, z] = t.at(s, side * 8.2);
    if (t.free(x, z, 0.8)) t.lamps.push({ x, z, yaw: t.yaw(s) + (side > 0 ? -Math.PI / 2 : Math.PI / 2) });
  }
  yield;

  // ---- piscines : margelle claire et eau
  for (const [x, z, w, d, a] of POOLS) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const q = (g: number): P2[] => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]) => [x + i * (w / 2 + g) * c - j * (d / 2 + g) * s, z + i * (w / 2 + g) * s + j * (d / 2 + g) * c] as const);
    t.drape(q(1), 0.1, 0xe3dccb);
    t.drape(q(0), 0.14, 0x3fb3d6);
  }
}

/** Arbres : bois serré à l'ouest, jardins des maisons, alignements. Zones au plan réel. */
export function* buildArbres(t: Bourg): Steps<void> {
  const wood = WOOD;
  let n = 0;
  for (let i = 0; i < 3200 && t.bare.length < 128; i++) {
    const [x, z] = [-540 + t.rand() * 270, -150 + t.rand() * 250];
    if (!inside(x, z, wood) || (t.toTrack(x, z) > 48 && t.horsBois(x, z) > 30)) continue; // le fond du bois ne se voit pas
    const near = t.toTrack(x, z) < 26;
    if (!t.free(x, z, 1.2) || t.bare.some((o) => Math.hypot(o.x - x, o.z - z) < (near ? 3.4 : 5.2))) continue;
    t.bare.push({ x, z, yaw: t.rand() * 6.28, s: 0.85 + t.rand() * 0.5, sy: 0.95 + t.rand() * 0.55, y: t.ground(x, z) - 0.2 });
    if (++n % 40 === 0) yield;
  }
  // sous-bois : lierre, rochers, troncs couchés
  for (let i = 0; i < 240; i++) {
    const [x, z] = [-480 + t.rand() * 190, -80 + t.rand() * 170];
    const d = t.toTrack(x, z);
    if (!inside(x, z, wood) || d > 22 || !t.free(x, z, 1.4)) continue;
    const y = t.ground(x, z);
    if (i % 4 === 0) t.bush(x, y + 0.2, z, 0.9, 0.7, 0.8, 0x8f8a80);
    else if (i % 9 === 1) t.mass.tube(new THREE.Vector3(x, y + 0.3, z), new THREE.Vector3(x + 3.4 * Math.cos(i), t.ground(x + 3.4 * Math.cos(i), z + 3.4 * Math.sin(i)) + 0.3, z + 3.4 * Math.sin(i)), 0.3, 0x6f5740, 6);
    else t.bush(x, y + 0.15, z, 1.5, 0.6, 1.3, i % 3 ? 0x3f6b35 : 0x547d3c);
  }
  yield;
  // jardins : feuillus, conifères, arbres en fleurs, arbres nus ; jamais devant la maison du départ
  const len = t.spline.length;
  const house = t.s(HOUSE_AT);
  const gardens = GARDEN;
  const pelouse = [plan(-3, -94), plan(74, -94), plan(74, -292), plan(-3, -221)];
  const parking = [real(-45, 262), real(-20, 294), real(78, 187), real(45, 158), real(5, 190)];
  const TINT = [0xffffff, 0xe6f0c8, 0xf3e2b8, 0xffd2dc, 0xd5e6b4];
  let k = 0;
  for (let i = 0; i < 5200 && t.trees.length < 165; i++) {
    const s = t.rand() * len;
    const side = t.rand() < 0.5 ? -1 : 1;
    const lat = 9.4 + t.rand() ** 1.5 * 62;
    const [x, z] = t.at(s, side * lat);
    if (inside(x, z, wood) || inside(x, z, gardens) || inside(x, z, parking) || inside(x, z, pelouse) || inside(x, z, ROSE)) continue;
    const toStart = (s - house + len * 1.5) % len - len / 2;
    if (side > 0 && toStart > -95 && toStart < 20 && lat < 24) continue;
    if (lat < 27 && (s < lieu(336) || s > lieu(1288) || (s > lieu(610) && s < lieu(1040)))) continue; // jardins relevés un à un
    if (Math.hypot(x - HOUSE_AT[0], z - HOUSE_AT[1]) < 16) continue;
    if (t.toTrack(x, z) < 9.2 || !t.free(x, z, 1.5)) continue;
    const all = [t.trees, t.bare, t.cypress, t.cedars];
    if (all.some((l) => l.some((o) => Math.hypot(o.x - x, o.z - z) < 5.5))) continue;
    const q = { x, z, yaw: t.rand() * 6.28, s: 0.6 + t.rand() * 0.5, y: t.ground(x, z) - 0.15 };
    if (++k % 9 === 2 && t.cypress.length < 26) t.cypress.push(q);
    else if (k % 13 === 5 && t.cedars.length < 14 && t.toTrack(x, z) > 13) t.cedars.push({ ...q, s: 0.9 + t.rand() * 0.4 });
    else if (k % 7 === 4) t.bare.push({ ...q, s: 0.7 });
    else t.trees.push({ ...q, sy: q.s * (0.85 + t.rand() * 0.4), color: TINT[Math.floor(t.rand() * TINT.length)] });
    if (k % 60 === 0) yield;
  }
}
