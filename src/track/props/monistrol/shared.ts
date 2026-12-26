/**
 * Monistrol-sur-Loire — utilitaires de décor partagés (palette, placement, primitives).
 * Tout le décor statique est fusionné dans un seul GeometryBatch (`ctx.props`) → 1 draw call.
 */
import * as THREE from 'three';
import type { BuiltTrack, GeometryBatch, TrackSpline } from '../../TrackBuilder';

/** Palette limitée (DESIGN.md §7.4 + research-cities-2 §1). */
export const PAL = {
  stone: 0xcbb89d, // pierre beige du bourg / château
  stoneDark: 0xa8957b,
  ochre: 0xd9a95f, // crépis ocre
  ochreLight: 0xe8cfa0,
  tile: 0xb4522f, // tuiles
  tileDark: 0x8f3f25,
  granite: 0x9a8c88, // granit gris-rose
  graniteLight: 0xb9a7a0,
  graniteDark: 0x6e625f,
  basalt: 0x3b3a3c,
  meadow: 0x6fa34a,
  meadowDark: 0x4f7f35,
  forest: 0x2f5f34,
  forestLight: 0x3f7a3c,
  trunk: 0x6b4a2e,
  dirt: 0x8a6a45,
  dirtLight: 0xa3825a,
  dirtDark: 0x6e5235,
  moss: 0x5d7d3a,
  water: 0x4fa3a5,
  waterDeep: 0x2f7f86,
  foam: 0xf4fbff,
  shutterA: 0x3f7f8f,
  shutterB: 0x6e8f3a,
  shutterC: 0x9b3b32,
  window: 0x2b2f3a,
  hay: 0xd8b85a,
  lauze: 0x5d5f66, // toits de lauze (schiste gris-bleu)
  lauzeLight: 0x74767e,
  sett: 0xa89c8a, // pavés de granit gris-beige
  mist: 0xe6f0f2,
} as const;

/** Contexte passé aux générateurs de décor. */
export interface DecorCtx {
  track: BuiltTrack;
  spline: TrackSpline;
  L: number;
  /** Batch du décor statique (matériau `structure`). */
  props: GeometryBatch;
  rand: () => number;
  /** Cylindres solides statiques (portes du château, rochers du raccourci). */
  obstacles: { position: THREE.Vector3; radius: number }[];
  /** Zones (cercles) où il ne faut pas semer de décor aléatoire. */
  keepOut: { x: number; z: number; r: number }[];
  lay: MonistrolLayout;
  /** Arbres posés par les modules (instanciés à la fin par countryside.ts). */
  trees: TreeSpot[];
  /** Hauteur du terrain visuel (heightfield du relief, cf. terrain.ts) — pour poser le décor. */
  height: (x: number, z: number) => number;
  /** Ruisseau du Bilhard (polylignes de l'axe, hors piste), cf. stream.ts. */
  stream: StreamInfo;
  /** Fête des conscrits : recul supplémentaire (m) des façades, place dégagée. Absent : circuit normal. */
  fete?: { setback: number };
  /** Burle : hiver ; les vaches sont à l'étable, et les cheminées des maisons sont relevées ici. */
  hiver?: { chimneys: THREE.Vector3[] };
}

/** Ruisseau : tronçons (axe, demi-largeur, cote de l'eau) ; le lit du raccourci est dessiné à part. */
export interface StreamInfo {
  parts: { pts: THREE.Vector3[]; half: number[] }[];
  /** Latéral (signé) du ruisseau le long de la piste à l'abscisse s (hors raccourci). */
  lateralAt: (s: number) => number;
}

export interface TreeSpot {
  x: number;
  y: number;
  z: number;
  scale: number;
  kind: 'pine' | 'broadleaf';
}

/** Positions résolues sur la spline (abscisses s en m). */
export interface MonistrolLayout {
  L: number;
  /** Abscisses (milieu) des deux ponts de pierre en dos-d'âne (le ruisseau passe dessous). */
  bridgeS: number[];
  /** Côté intérieur du méandre (signe du latéral). */
  shortcutSide: number;
  shortcutS0: number;
  shortcutS1: number;
  marmiteS: number;
  marmite: THREE.Vector3;
  rampS: number[];
  padS: number[];
  /** Gorges : abscisses de début / fin. */
  gorgeS0: number;
  gorgeS1: number;
  chateauS: number;
}

/** Primitives unitaires partagées (créées une fois au chargement du module, jamais rendues directement). */
export const PRIM = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
  cyl12: new THREE.CylinderGeometry(1, 1, 1, 12),
  cone4: new THREE.ConeGeometry(1, 1, 4),
  cone8: new THREE.ConeGeometry(1, 1, 8),
  circle12: new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2),
  halfCyl: new THREE.CylinderGeometry(1, 1, 1, 8, 1, false, 0, Math.PI),
  halfCone: new THREE.ConeGeometry(1, 1, 8, 1, false, 0, Math.PI),
};

const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Ajoute une primitive dans le repère `parent` (position locale, échelle, rotations). */
export function put(
  batch: GeometryBatch,
  parent: THREE.Matrix4,
  geo: THREE.BufferGeometry,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  color: number,
  rotY = 0,
  rotX = 0,
  rotZ = 0,
): void {
  _e.set(rotX, rotY, rotZ);
  _q.setFromEuler(_e);
  _m2.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
  _m.multiplyMatrices(parent, _m2);
  batch.add(geo, _m, color);
}

/** Prisme de toit (section triangulaire dans XY, extrudé selon z), base à y = 0 du repère `m`. */
export function addGable(batch: GeometryBatch, m: THREE.Matrix4, w: number, h: number, d: number, color: number): void {
  const c = new THREE.Color(color);
  const P = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
  const D = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).transformDirection(m);
  const hw = w / 2;
  const hd = d / 2;
  batch.tri(P(-hw, 0, hd), P(hw, 0, hd), P(0, h, hd), c, D(0, 0, 1));
  batch.tri(P(-hw, 0, -hd), P(hw, 0, -hd), P(0, h, -hd), c, D(0, 0, -1));
  batch.quad(P(-hw, 0, -hd), P(-hw, 0, hd), P(0, h, hd), P(0, h, -hd), c, D(-h, hw, 0));
  batch.quad(P(hw, 0, -hd), P(hw, 0, hd), P(0, h, hd), P(0, h, -hd), c, D(h, hw, 0));
}

/**
 * Repère local au bord de la piste : origine au point (s, lat) posé sur le terrain (ou à `y`),
 * x = tangente (sens de la course), z = direction « vers la route » si `faceRoad`, sinon `right`.
 */
export function roadsideFrame(
  ctx: DecorCtx,
  s: number,
  lat: number,
  out: THREE.Matrix4,
  y?: number,
): THREE.Matrix4 {
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  ctx.spline.frameAt(s, p, t, r);
  const x = p.x + r.x * lat;
  const z = p.z + r.z * lat;
  const yy = y ?? ctx.height(x, z);
  // z local pointe vers la route (façade), x local = up × z
  const zAx = r.clone().multiplyScalar(lat >= 0 ? -1 : 1);
  const xAx = new THREE.Vector3().crossVectors(UP, zAx);
  out.makeBasis(xAx, UP, zAx).setPosition(x, yy, z);
  return out;
}

/** Repère aligné sur la piste à l'abscisse s : x = right, y = up, z = tangente ; origine sur la ligne centrale. */
export function trackFrame(ctx: DecorCtx, s: number, out: THREE.Matrix4): THREE.Matrix4 {
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  ctx.spline.frameAt(s, p, t, r);
  out.makeBasis(r, UP, t).setPosition(p);
  return out;
}

/** Point monde à (s, lat) sur la piste ; y = terrain sous le point. */
export function worldAt(ctx: DecorCtx, s: number, lat: number, out = new THREE.Vector3()): THREE.Vector3 {
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  ctx.spline.frameAt(s, p, t, r);
  out.set(p.x + r.x * lat, 0, p.z + r.z * lat);
  out.y = ctx.height(out.x, out.z);
  return out;
}

export function isKeptOut(ctx: DecorCtx, x: number, z: number, margin = 0): boolean {
  for (const k of ctx.keepOut) {
    const r = k.r + margin;
    if ((k.x - x) ** 2 + (k.z - z) ** 2 < r * r) return true;
  }
  return false;
}

/** Accumulateur de géométrie avec UV (plans d'eau animés : cascades). */
export class UvBatch {
  private readonly pos: number[] = [];
  private readonly uv: number[] = [];
  private readonly col: number[] = [];

  /** Quad a-b-c-d (contour), UV fournis par sommet ; orienté vers `facing`. */
  quad(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    uvs: [number, number, number, number, number, number, number, number],
    facing: THREE.Vector3,
    color: THREE.Color,
  ): void {
    const ab = new THREE.Vector3().subVectors(b, a);
    const ac = new THREE.Vector3().subVectors(c, a);
    const n = new THREE.Vector3().crossVectors(ab, ac);
    const pts = [a, b, c, d];
    const order = n.dot(facing) >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const i of order) {
      this.pos.push(pts[i].x, pts[i].y, pts[i].z);
      this.uv.push(uvs[i * 2], uvs[i * 2 + 1]);
      this.col.push(color.r, color.g, color.b);
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    return g;
  }
}
