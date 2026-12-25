/**
 * Stadtpark : terrain et bordures allégés. TrackBuilder pose un quadrilatère tous les 67 cm par bande ; ici les voisins de
 * même couleur sont réunis tant que la corde reste à moins de 3 cm de la courbe (8 m au plus). La physique lit la spline,
 * jamais ces maillages. À appeler après la peinture et l'ouverture des bordures, avant `lightenMeshes`.
 */
import * as THREE from 'three';

const CHORD = 0.03;
const MAX_RUN = 12;
/** Segments du damier de départ (14 quadrilatères au lieu de 9) ; leur nombre dépend du pas de la spline. */
const CHECKER = { segs: 5, quads: 14 };
const STRIPS = 9;
const WALLS = 6;

/** Sommets a, b, c, d d'un quadrilatère de GeometryBatch : a et d au début du segment, b et c à la fin. */
interface Corners {
  a: number;
  b: number;
  c: number;
  d: number;
  flip: boolean;
}

/** `nSeg` : segments de la spline, un par rangée de bandes. */
export function thinTrack(root: THREE.Object3D, nSeg: number): void {
  const terrain = root.getObjectByName('terrain') as THREE.Mesh;
  const walls = root.getObjectByName('structures') as THREE.Mesh;
  const quads = terrain.geometry.getAttribute('position').count / 6;
  CHECKER.segs = (quads - 1 - nSeg * STRIPS) / (CHECKER.quads - STRIPS);
  const head = CHECKER.segs * CHECKER.quads;
  if (!Number.isInteger(CHECKER.segs) || walls.geometry.getAttribute('position').count < nSeg * WALLS * 6) return;
  const at = (j: number, k: number): number => head + (j - CHECKER.segs) * STRIPS + k;
  const breaks = chords(terrain.geometry, nSeg, at);
  const rest = (from: number, to: number): number[] => Array.from({ length: to - from }, (_, i) => from + i);
  thin(terrain, STRIPS, breaks, at, [...rest(0, head), quads - 1], []);
  const n = walls.geometry.getAttribute('position').count;
  thin(walls, WALLS, [0, ...breaks], (j, k) => j * WALLS + k, [], rest(nSeg * WALLS * 6, n));
}

function corners(p: THREE.BufferAttribute, q: number): Corners {
  const i = q * 6;
  const same = (x: number, y: number): boolean => p.getX(x) === p.getX(y) && p.getY(x) === p.getY(y) && p.getZ(x) === p.getZ(y);
  const flip = same(i + 1, i + 5) && !same(i + 2, i + 4);
  return flip ? { a: i, b: i + 2, c: i + 1, d: i + 4, flip } : { a: i, b: i + 1, c: i + 2, d: i + 5, flip };
}

/** Coupures communes à toutes les bandes : la corde suit les deux bords du talus et la hauteur. */
function chords(g: THREE.BufferGeometry, nSeg: number, at: (j: number, k: number) => number): number[] {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const edge = (j: number): [THREE.Vector3, THREE.Vector3, THREE.Vector3] => {
    const end = j === nSeg;
    const v = (k: number, far: boolean): THREE.Vector3 => {
      const c = corners(p, at(end ? j - 1 : j, k));
      return new THREE.Vector3().fromBufferAttribute(p, end ? (far ? c.c : c.b) : far ? c.d : c.a);
    };
    return [v(7, false), v(8, true), v(0, true)];
  };
  const rows = Array.from({ length: nSeg - CHECKER.segs + 1 }, (_, i) => edge(i + CHECKER.segs));
  const line = new THREE.Line3();
  const c = new THREE.Vector3();
  const fits = (s: number, e: number): boolean => {
    for (let k = 0; k < 3; k++) {
      line.set(rows[s][k], rows[e][k]);
      for (let i = s + 1; i < e; i++) if (line.closestPointToPoint(rows[i][k], true, c).distanceTo(rows[i][k]) > CHORD) return false;
    }
    return true;
  };
  const out = [0];
  for (let s = 0; s < rows.length - 1; ) {
    let e = s + 1;
    while (e + 1 < rows.length && e + 1 - s <= MAX_RUN && fits(s, e + 1)) e++;
    out.push(e);
    s = e;
  }
  return out.map((i) => i + CHECKER.segs);
}

function thin(mesh: THREE.Mesh, strips: number, breaks: readonly number[], at: (j: number, k: number) => number, keepQuads: readonly number[], keepVerts: readonly number[]): void {
  const g = mesh.geometry;
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const col = g.getAttribute('color');
  const skin = g.getAttribute('aSkin') as THREE.BufferAttribute | undefined;
  /** Sommets repris (indices d'origine) et positions rabattues sur la corde. */
  const idx: number[] = [];
  const xyz: number[] = [];
  const nor: number[] = [];
  const N = g.getAttribute('normal');
  const push = (i: number, v: THREE.Vector3, n: number): void => {
    idx.push(i);
    xyz.push(v.x, v.y, v.z);
    nor.push(N.getX(n), N.getY(n), N.getZ(n));
  };
  const raw = (i: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(p, i);
  for (const q of keepQuads) for (let i = q * 6; i < q * 6 + 6; i++) push(i, raw(i), i);
  for (const i of keepVerts) push(i, raw(i), i);
  const alike = (x: number, y: number): boolean => {
    for (let c = 0; c < 3; c++) if (Math.abs(col.getComponent(x, c) - col.getComponent(y, c)) > 0.012) return false;
    if (skin) for (let c = 0; c < 4; c++) if (skin.getComponent(x, c) !== skin.getComponent(y, c)) return false;
    return true;
  };
  const gone = (q: number): boolean => {
    const [a, b, c] = [raw(q * 6), raw(q * 6 + 1), raw(q * 6 + 2)];
    const [d, e, f] = [raw(q * 6 + 3), raw(q * 6 + 4), raw(q * 6 + 5)];
    return b.sub(a).cross(c.sub(a)).lengthSq() < 1e-9 || e.sub(d).cross(f.sub(d)).lengthSq() < 1e-9;
  };
  for (let k = 0; k < strips; k++)
    for (let b = 0; b + 1 < breaks.length; b++) {
      const [s, e] = [breaks[b], breaks[b + 1]];
      const first = corners(p, at(s, k));
      const last = corners(p, at(e - 1, k));
      const [A0, D0, B1, C1] = [raw(first.a), raw(first.d), raw(last.b), raw(last.c)];
      const whole = !gone(at(s, k)) && !gone(at(e - 1, k));
      /** Bord au segment j, ramené en plan sur la corde des deux coupures. */
      const snap = (j: number, i: number, from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3 => {
        const v = raw(i);
        if (!whole || j === s || j === e) return v;
        const [dx, dz] = [to.x - from.x, to.z - from.z];
        const f = ((v.x - from.x) * dx + (v.z - from.z) * dz) / (dx * dx + dz * dz || 1);
        return v.setX(from.x + dx * f).setZ(from.z + dz * f);
      };
      for (let j = s; j < e; ) {
        const q = at(j, k);
        if (gone(q)) {
          j++;
          continue;
        }
        let m = j + 1;
        const start = corners(p, q);
        const level = (to: number): boolean => {
          const z = corners(p, at(to - 1, k));
          for (let i = j + 1; i < to; i++) {
            const c = corners(p, at(i, k));
            const f = (i - j) / (to - j);
            if (Math.abs(p.getY(c.a) - (p.getY(start.a) * (1 - f) + p.getY(z.b) * f)) > 0.012 || Math.abs(p.getY(c.d) - (p.getY(start.d) * (1 - f) + p.getY(z.c) * f)) > 0.012) return false;
          }
          return true;
        };
        while (m < e && !gone(at(m, k)) && alike(q * 6, at(m, k) * 6) && level(m + 1)) m++;
        const end = corners(p, at(m - 1, k));
        const n = at((j + m - 1) >> 1, k) * 6;
        const [va, vd] = [snap(j, start.a, A0, B1), snap(j, start.d, D0, C1)];
        const [vb, vc] = [snap(m, end.b, A0, B1), snap(m, end.c, D0, C1)];
        const tri = (x: [number, THREE.Vector3], y: [number, THREE.Vector3], w: [number, THREE.Vector3]): void => {
          push(...x, n);
          push(...(start.flip ? w : y), n);
          push(...(start.flip ? y : w), n);
        };
        tri([start.a, va], [end.b, vb], [end.c, vc]);
        tri([start.a, va], [end.c, vc], [start.d, vd]);
        j = m;
      }
    }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  for (const name of Object.keys(g.attributes)) {
    if (name === 'position' || name === 'normal') continue;
    const src = g.getAttribute(name) as THREE.BufferAttribute;
    const to = new (src.array.constructor as new (n: number) => THREE.TypedArray)(idx.length * src.itemSize);
    idx.forEach((i, o) => {
      for (let c = 0; c < src.itemSize; c++) to[o * src.itemSize + c] = src.array[i * src.itemSize + c];
    });
    out.setAttribute(name, new THREE.BufferAttribute(to, src.itemSize, src.normalized));
  }
  g.dispose();
  mesh.geometry = out;
}
