/**
 * Silhouette allégée d'une pièce de kart, réservée à la passe d'ombres. Les karts ne reçoivent pas d'ombre : seule compte
 * la forme projetée, sur une carte de 3,6 cm par texel. Bloc par bloc (caisse, bras, mât, chevelure…) :
 * - bloc convexe : enveloppe réduite, à moins de `TOLERANCE` de l'original ;
 * - petit bloc creux (volant, étoile) : rempli ;
 * - grand bloc creux ou ouvert (anneau, chevelure…) : sommets voisins regroupés, ou gardé tel quel s'il est trop fin ;
 * - bloc minuscule, ou noyé dans un plus gros (yeux, décors posés sur la caisse, moyeux) : retiré.
 * Construction seulement (une fois par géométrie, gardée tant que celle-ci vit) : les allocations y sont acceptables.
 */
import * as THREE from 'three';

/** Écart maximal d'une enveloppe réduite à son original (m), et part de l'épaisseur du bloc à ne pas dépasser. */
const TOLERANCE = 0.034;
const THIN_SHARE = 0.32;
/** Précision de l'enveloppe qui sert à juger un bloc (m), et part de sa plus petite dimension à ne pas dépasser. */
const EXACT = 0.012;
const EXACT_SHARE = 0.05;
/** Un bloc qui dépasse d'un plus gros de moins que cela (m) est retiré. */
const BURIED = 0.035;
/** Un bloc plus petit que cela dans toutes ses dimensions (m) est retiré. */
const TINY = 0.085;
/** Un bloc creux plus petit que cela (m) est rempli : le trou d'un volant se perd dans l'ombre de la caisse. */
const FILLED = 0.42;
/** Pas de regroupement des sommets d'un bloc creux (m). */
const CELL = 0.08;
/** Part de sa surface qu'un bloc doit garder après ce regroupement ; sinon il reste tel quel. */
const KEPT_AREA = 0.8;
/** Volume d'un bloc rapporté à celui de son enveloppe, à partir duquel il est convexe. */
const CONVEX = 0.93;

type Tri = [number, number, number];

/** Face d'une enveloppe : sommets, normale unitaire sortante, distance à l'origine ; point qui en dépasse le plus, et de combien. */
interface Face {
  t: Tri;
  n: THREE.Vector3;
  d: number;
  far: number;
  out: number;
}

const _e = new THREE.Vector3();
const _f = new THREE.Vector3();

/** Arête orientée de `i` vers `j`. */
const edge = (i: number, j: number): number => i * 65536 + j;

function face(p: readonly THREE.Vector3[], a: number, b: number, c: number): Face {
  const n = new THREE.Vector3().subVectors(p[b], p[a]).cross(_e.subVectors(p[c], p[a])).normalize();
  const d = n.dot(p[a]);
  let far = a;
  let out = 0;
  for (let i = 0; i < p.length; i++) {
    const s = n.dot(p[i]) - d;
    if (s > out) [far, out] = [i, s];
  }
  return { t: [a, b, c], n, d, far, out };
}

/**
 * Enveloppe convexe de `p`, arrêtée dès que tous les points sont à moins de `tol` ; null si les points sont dans un plan.
 * `rough` : la même, telle qu'elle était à `TOLERANCE` près.
 */
function hull(p: readonly THREE.Vector3[], tol: number): { faces: Face[]; rough: Face[] } | null {
  const far = (score: (v: THREE.Vector3) => number): number => {
    let best = 0;
    for (let i = 1; i < p.length; i++) if (score(p[i]) > score(p[best])) best = i;
    return best;
  };
  const a = far((v) => v.x + v.y * 0.31 + v.z * 0.17);
  const b = far((v) => v.distanceToSquared(p[a]));
  const ab = new THREE.Vector3().subVectors(p[b], p[a]);
  const c = far((v) => _e.subVectors(v, p[a]).cross(ab).lengthSq());
  const base = face(p, a, b, c);
  const d = far((v) => Math.abs(base.n.dot(v) - base.d));
  const h = base.n.dot(p[d]) - base.d;
  if (!(Math.abs(h) > 1e-4)) return null;
  const [q, r] = h > 0 ? [c, b] : [b, c];
  let faces = [face(p, a, q, r), face(p, a, r, d), face(p, r, q, d), face(p, q, a, d)];
  let rough: Face[] | null = null;
  for (let guard = 0; guard < p.length; guard++) {
    const top = faces.reduce((a, f) => (f.out > a.out ? f : a));
    if (!rough && top.out <= TOLERANCE) rough = faces;
    if (top.out <= tol) break;
    const out = top.far;
    // Les faces que voit ce point laissent place à un cône tendu sur leur bord.
    const edges = new Map<number, [number, number]>();
    const kept: Face[] = [];
    for (const f of faces) {
      if (f.n.dot(p[out]) - f.d <= 1e-7) {
        kept.push(f);
        continue;
      }
      for (let k = 0; k < 3; k++) {
        const [i, j] = [f.t[k], f.t[(k + 1) % 3]];
        if (!edges.delete(edge(j, i))) edges.set(edge(i, j), [i, j]);
      }
    }
    for (const [i, j] of edges.values()) kept.push(face(p, i, j, out));
    faces = kept;
  }
  return { faces, rough: rough ?? faces };
}

const volume = (p: readonly THREE.Vector3[], tris: readonly Tri[]): number => tris.reduce((v, [a, b, c]) => v + _e.crossVectors(p[b], p[c]).dot(p[a]) / 6, 0);

const surface = (p: readonly THREE.Vector3[], tris: readonly Tri[]): number => tris.reduce((v, [a, b, c]) => v + _e.subVectors(p[b], p[a]).cross(_f.subVectors(p[c], p[a])).length() / 2, 0);

/** Blocs d'un seul tenant : listes de triangles. */
function blocks(index: ArrayLike<number>, vertices: number): Tri[][] {
  const up = Array.from({ length: vertices }, (_, i) => i);
  const find = (i: number): number => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  for (let i = 0; i < index.length; i += 3) {
    up[find(index[i + 1])] = find(index[i]);
    up[find(index[i + 2])] = find(index[i]);
  }
  const out = new Map<number, Tri[]>();
  for (let i = 0; i < index.length; i += 3) {
    const k = find(index[i]);
    const t: Tri = [index[i], index[i + 1], index[i + 2]];
    if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
    const l = out.get(k);
    if (l) l.push(t);
    else out.set(k, [t]);
  }
  return [...out.values()];
}

/** Bloc sans bord libre : chaque arête est parcourue dans les deux sens. */
function closed(tris: readonly Tri[]): boolean {
  const open = new Set<number>();
  for (const t of tris)
    for (let k = 0; k < 3; k++) {
      const [i, j] = [t[k], t[(k + 1) % 3]];
      if (!open.delete(edge(j, i))) open.add(edge(i, j));
    }
  return open.size === 0;
}

/** Sommets regroupés par case ; chacun prend la place du premier de sa case, le plus éloigné du centre. */
function cluster(p: readonly THREE.Vector3[], tris: readonly Tri[]): Tri[] {
  const used = [...new Set(tris.flat())];
  const c = used.reduce((s, i) => s.add(p[i]), new THREE.Vector3()).divideScalar(used.length);
  used.sort((i, j) => p[j].distanceToSquared(c) - p[i].distanceToSquared(c));
  const cells: number[] = [];
  const to = new Map<number, number>();
  for (const i of used) {
    let rep = cells.find((j) => p[j].distanceToSquared(p[i]) < CELL * CELL);
    if (rep === undefined) cells.push((rep = i));
    to.set(i, rep);
  }
  const seen = new Set<string>();
  const out: Tri[] = [];
  for (const t of tris) {
    const [a, b, d] = t.map((i) => to.get(i) as number);
    if (a === b || b === d || a === d) continue;
    const key = a < b && a < d ? `${a},${b},${d}` : b < d ? `${b},${d},${a}` : `${d},${a},${b}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push([a, b, d]);
  }
  return out;
}

interface Block {
  tris: Tri[];
  points: THREE.Vector3[];
  /** Enveloppe du bloc, s'il est plein : ce qui s'y trouve ne change pas l'ombre. */
  solid: Face[] | null;
  size: number;
}

function simplify(p: readonly THREE.Vector3[], tris: Tri[]): Block | null {
  const ids = [...new Set(tris.flat())];
  const points = ids.map((i) => p[i]);
  const size = new THREE.Box3().setFromPoints(points).getSize(new THREE.Vector3());
  if (Math.max(size.x, size.y, size.z) < TINY) return null;
  const shell = hull(points, Math.min(EXACT, Math.min(size.x, size.y, size.z) * EXACT_SHARE));
  const block: Block = { tris, points, solid: null, size: size.length() };
  if (!shell) return block;
  const full = shell.faces;
  const vol = volume(points, full.map((f) => f.t));
  const shut = closed(tris);
  const area = surface(points, full.map((f) => f.t));
  const thickness = (4 * vol) / area;
  // Coque ouverte mais trapue (crâne, calotte de cheveux) : le visage, qui ne projette rien, ferme son ouverture.
  const cap = !shut && thickness > 0.2 && points.every((v) => full.some((f) => f.d - f.n.dot(v) < TOLERANCE));
  const small = Math.max(size.x, size.y, size.z) < FILLED;
  if (cap || small || (shut && volume(p, tris) > CONVEX * vol)) {
    const tol = thickness * THIN_SHARE;
    const light = tol >= TOLERANCE ? shell.rough : (hull(points, tol)?.faces ?? full);
    block.solid = full;
    if (light.length < tris.length) block.tris = light.map((f) => f.t.map((i) => ids[i]) as Tri);
  } else if (thickness > CELL) {
    // Bande étroite (liseré, monture) : ses deux bords se rejoindraient et elle disparaîtrait.
    const light = cluster(p, tris);
    if (surface(p, light) > KEPT_AREA * surface(p, tris)) block.tris = light;
  }
  return block;
}

const shapes = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();

/**
 * Silhouette de `g` pour la passe d'ombres : mêmes attributs, bien moins de triangles. `hides` : pièce fixée à `g`, décalée
 * de `offset` dans son repère ; ce qu'elle cache est retiré aussi (jambes du pilote dans la caisse).
 */
export function shadowShape(g: THREE.BufferGeometry, hides?: THREE.BufferGeometry, offset?: THREE.Vector3): THREE.BufferGeometry {
  const hit = shapes.get(g);
  if (hit) return hit;
  const [p, parts] = read(g);
  const kept: Block[] = [];
  const around = hides ? read(hides)[1].flatMap((b) => (b.solid ? [b.solid.map((f) => ({ ...f, d: f.d + (offset ? f.n.dot(offset) : 0) }))] : [])) : [];
  for (const b of parts) {
    const inside = (solid: readonly Face[] | null): boolean => solid !== null && solid.every((f) => b.points.every((v) => f.n.dot(v) - f.d < BURIED));
    if (!around.some(inside) && !kept.some((k) => inside(k.solid))) kept.push(b);
  }
  const index: number[] = [];
  const xyz: number[] = [];
  const to = new Map<number, number>();
  for (const b of kept)
    for (const i of b.tris.flat()) {
      let k = to.get(i);
      if (k === undefined) {
        to.set(i, (k = to.size));
        xyz.push(p[i].x, p[i].y, p[i].z);
      }
      index.push(k);
    }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  // Le lot exige les mêmes attributs partout ; la passe d'ombres ne les lit pas.
  for (const [name, a] of Object.entries(g.attributes)) if (name !== 'position') out.setAttribute(name, new THREE.BufferAttribute(new Float32Array(to.size * a.itemSize), a.itemSize));
  out.setIndex(index);
  shapes.set(g, out);
  return out;
}

/** Dernière pièce lue : la caisse sert deux fois de suite, pour elle-même puis pour le corps du pilote. */
let last: { g: THREE.BufferGeometry; read: [THREE.Vector3[], Block[]] } | null = null;

/** Sommets soudés et blocs de `g`, du plus gros au plus petit. */
function read(g: THREE.BufferGeometry): [THREE.Vector3[], Block[]] {
  if (last?.g === g) return last.read;
  // Soudure par position seule, au dixième de millimètre : arêtes vives et changements de couleur ne coupent pas un bloc.
  const pos = g.getAttribute('position');
  const cell = (v: number): number => Math.round(v * 1e4) + 32768;
  const seen = new Map<number, number>();
  const p: THREE.Vector3[] = [];
  const index: number[] = [];
  const n = g.index ? g.index.count : pos.count;
  for (let i = 0; i < n; i++) {
    const k = g.index ? g.index.getX(i) : i;
    const key = (cell(pos.getX(k)) * 65536 + cell(pos.getY(k))) * 65536 + cell(pos.getZ(k));
    let at = seen.get(key);
    if (at === undefined) {
      seen.set(key, (at = p.length));
      p.push(new THREE.Vector3().fromBufferAttribute(pos, k));
    }
    index.push(at);
  }
  const parts = blocks(index, p.length)
    .map((t) => simplify(p, t))
    .filter((b) => b !== null)
    .sort((a, b) => b.size - a.size);
  last = { g, read: [p, parts] };
  return last.read;
}
