/**
 * Paris en grève — le cortège sur la chaussée : il avance lentement, s'ouvre en deux haies devant chaque kart et
 * se referme derrière lui. Purement visuel : aucune collision, rien n'est ajouté à la physique ni au réseau.
 *
 * Tout est une fonction pure de (temps de course, positions des karts) : aucun état, aucun tirage à l'exécution.
 * Deux joueurs en ligne, qui partagent le temps de course et les karts, voient donc le même cortège.
 *
 * Garantie d'écart : `edges()` donne, à une abscisse s, le bord intérieur des deux haies. Pour tout kart tel que
 * `−behindFull ≤ s − sKart ≤ aheadFull`, ce bord est à au moins `clear` m du centre du kart et à au moins
 * `minHalf` m de l'axe : le passage fait 8,8 m au moins, et suit les karts qui roulent sur le bas-côté.
 */
import * as THREE from 'three';
import type { TrackSpline } from '../../TrackBuilder';
import type { TrackData } from '../../../core/types';
import type { FigureSet } from './manifFigures';

export const MARCH = {
  /** Demi-largeur (m) toujours libre quand un kart arrive. */
  minHalf: 4.4,
  /** Écart latéral (m) garanti entre le centre d'un kart et la personne la plus proche. */
  clear: 2.6,
  /** Distance (m) devant le kart où la haie commence à s'ouvrir, puis est entièrement ouverte. */
  aheadStart: 50,
  aheadFull: 15,
  /** Distance (m) derrière le kart où elle commence à se refermer, puis est refermée. */
  behindFull: 7,
  behindEnd: 30,
  /** Une haie ouverte se tasse : part gardée de la profondeur du demi-cortège. */
  squeeze: 0.42,
  /** Vitesse d'avance (m/s), à contresens des karts pour qu'on lise la banderole. */
  speed: 0.4,
} as const;

/** Karts suivis au plus (8 en course). */
const MAX_KARTS = 16;

const smooth = (a: number, b: number, x: number): number => {
  const u = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a);
  return u * u * (3 - 2 * u);
};

/** Ouverture (0..1) à `ds` m devant (> 0) ou derrière (< 0) un kart. */
export function openWeight(ds: number): number {
  return ds >= 0 ? 1 - smooth(MARCH.aheadFull, MARCH.aheadStart, ds) : 1 - smooth(MARCH.behindFull, MARCH.behindEnd, -ds);
}

export interface HedgeEdges {
  /** Bords intérieurs (m, ≥ 0) des haies de gauche et de droite. */
  left: number;
  right: number;
  /** Ouverture la plus forte (0..1). */
  open: number;
}

/** Les karts vus depuis la piste : abscisse, latéral, poids. */
export class KartField {
  readonly s = new Float64Array(MAX_KARTS);
  readonly lat = new Float64Array(MAX_KARTS);
  readonly on = new Float64Array(MAX_KARTS);
  n = 0;
  constructor(
    private readonly length: number,
    private readonly wallHalfWidth: number,
  ) {}

  update(track: Pick<TrackData, 'project'>, karts: readonly THREE.Vector3[], count: number): void {
    this.n = Math.min(count, karts.length, MAX_KARTS);
    for (let i = 0; i < this.n; i++) {
      const pr = track.project(karts[i]);
      this.s[i] = pr.t * this.length;
      this.lat[i] = pr.lateral;
      // un kart dans un raccourci (hors des murs) n'ouvre pas la foule de la route voisine
      this.on[i] = 1 - smooth(this.wallHalfWidth + 1, this.wallHalfWidth + 6, Math.abs(pr.lateral));
    }
  }

  /** Un kart est-il assez près du tronçon [s0, s1] pour y ouvrir la haie ? */
  touches(s0: number, s1: number): boolean {
    const L = this.length;
    const mid = (s0 + s1) / 2;
    const half = (s1 - s0) / 2;
    for (let i = 0; i < this.n; i++) {
      let ds = mid - this.s[i];
      if (ds > L / 2) ds -= L;
      else if (ds < -L / 2) ds += L;
      if (this.on[i] > 0 && ds < MARCH.aheadStart + half && ds > -MARCH.behindEnd - half) return true;
    }
    return false;
  }

  /** Bords des haies à l'abscisse `s`. `min` : demi-passage minimal (0 pour ceux qui se tiennent déjà au bord). */
  edges(s: number, out: HedgeEdges, min: number = MARCH.minHalf): HedgeEdges {
    out.left = out.right = out.open = 0;
    const L = this.length;
    for (let i = 0; i < this.n; i++) {
      let ds = s - this.s[i];
      if (ds > L / 2) ds -= L;
      else if (ds < -L / 2) ds += L;
      if (ds > MARCH.aheadStart || ds < -MARCH.behindEnd) continue;
      const w = openWeight(ds) * this.on[i];
      if (w <= 0) continue;
      const r = w * Math.max(min, this.lat[i] + MARCH.clear);
      const l = w * Math.max(min, MARCH.clear - this.lat[i]);
      if (r > out.right) out.right = r;
      if (l > out.left) out.left = l;
      if (w > out.open) out.open = w;
    }
    return out;
  }
}

/** Pas (s) d'avance d'un groupe qu'aucun kart n'approche : 4 cm, invisible à plus de 50 m, et 10 fois moins de calcul. */
const IDLE_STEP = 0.1;

/** Un manifestant (ou une moitié de banderole) dans son groupe. */
export interface MarchSlot {
  /** Recul (m) derrière la tête du groupe. */
  back: number;
  /** Côté de la haie (+1 droite, −1 gauche) et distance (m) au bord intérieur, cortège fermé. */
  side: 1 | -1;
  depth: number;
  /** Bloc rigide (banderole et ses porteurs) : la distance au bord ne se tasse pas. */
  rigid?: boolean;
  /** Décalage de cap (rad). */
  turn: number;
  /** Rotation (0..1) vers la chaussée quand la haie est ouverte. */
  face: number;
  scale: number;
  /** Avance (m) devant la position (pancarte tenue à bout de bras). */
  lead: number;
}

export interface MarchGroup {
  /** Abscisse (m) de la tête au départ et trajet (m) parcouru avant de s'arrêter pour danser. */
  s0: number;
  travel: number;
  people: MarchSlot[];
  panels: MarchSlot[];
  figures: FigureSet;
  /** Pancartes de TOUS les groupes (un seul maillage) et rang de chacune de celles de ce groupe. */
  texts: THREE.InstancedMesh;
  textAt: Uint16Array;
  /** Longueur du groupe (m). */
  length: number;
  /** Dernier pas d'attente écrit (−1 : un kart était là). */
  idle?: number;
}

/** Personnes qui se tiennent au bord de la route (CRS) : elles ne reculent que devant un kart. */
export interface EdgePost {
  s: number;
  lat: number;
  scale: number;
}
export interface EdgeRow {
  posts: EdgePost[];
  figures: FigureSet;
  /** Déjà en place, aucun kart autour. */
  settled?: boolean;
}

/** Abscisse de la tête d'un groupe au temps de course `t`. */
export function headAt(g: Pick<MarchGroup, 's0' | 'travel'>, t: number): number {
  return g.s0 - Math.min(g.travel, Math.max(0, t) * MARCH.speed);
}

/** Latéral d'un manifestant, la haie étant décrite par `e`. */
export function slotLateral(p: Pick<MarchSlot, 'side' | 'depth' | 'rigid'>, e: HedgeEdges): number {
  const edge = p.side > 0 ? e.right : e.left;
  return p.side * (edge + (p.rigid ? p.depth : p.depth * (1 - (1 - MARCH.squeeze) * e.open)));
}

/** Latéral d'une personne postée au bord de la route. */
export function postLateral(lat: number, e: HedgeEdges): number {
  return lat > 0 ? Math.max(lat, e.right) : Math.min(lat, -e.left);
}

const _p = new THREE.Vector3();
const _t = new THREE.Vector3();
const _r = new THREE.Vector3();
const _e: HedgeEdges = { left: 0, right: 0, open: 0 };

/** Écrit la matrice d'une instance debout (cap `yaw`, échelle uniforme) sans objet intermédiaire. */
function writeUpright(a: Float32Array, i: number, x: number, y: number, z: number, yaw: number, s: number): void {
  const o = i * 16;
  const c = Math.cos(yaw) * s;
  const d = Math.sin(yaw) * s;
  a[o] = c;
  a[o + 2] = -d;
  a[o + 5] = s;
  a[o + 8] = d;
  a[o + 10] = c;
  a[o + 12] = x;
  a[o + 13] = y;
  a[o + 14] = z;
}

/** Rayon (m) du groupe autour de son milieu : rangs serrés, ou haies ouvertes jusqu'aux murets. */
export const GROUP_RADIUS = { closed: 18, open: 25 } as const;

export class March {
  readonly groups: MarchGroup[] = [];
  readonly rows: EdgeRow[] = [];
  readonly field: KartField;
  constructor(
    private readonly track: Pick<TrackData, 'project' | 'length'>,
    private readonly spline: TrackSpline,
  ) {
    this.field = new KartField(track.length, spline.wallHalfWidth);
  }

  /** Place tout le monde. Aucune allocation. */
  update(raceTime: number, karts: readonly THREE.Vector3[], count = karts.length): void {
    this.field.update(this.track, karts, count);
    for (let g = 0; g < this.groups.length; g++) {
      const gr = this.groups[g];
      let head = headAt(gr, raceTime);
      if (this.field.touches(head - 1, head + gr.length + 1)) gr.idle = -1;
      else {
        const step = Math.floor(Math.max(0, raceTime) / IDLE_STEP);
        if (gr.idle === step) continue;
        gr.idle = step;
        head = headAt(gr, step * IDLE_STEP);
      }
      this.place(gr.people, gr.figures.mesh, head, gr.figures.open, null);
      this.place(gr.panels, gr.texts, head, null, gr.textAt);
      this.spline.frameAt(head + gr.length / 2, _p, _t, _r);
      const ball = gr.figures.mesh.boundingSphere;
      if (ball) {
        ball.center.copy(_p);
        ball.radius = gr.idle === -1 ? GROUP_RADIUS.open : GROUP_RADIUS.closed;
      }
    }
    for (let k = 0; k < this.rows.length; k++) {
      const row = this.rows[k];
      const near = this.field.touches(row.posts[0].s, row.posts[row.posts.length - 1].s);
      if (!near && row.settled) continue;
      row.settled = !near;
      const a = row.figures.mesh.instanceMatrix.array as Float32Array;
      for (let i = 0; i < row.posts.length; i++) {
        const q = row.posts[i];
        this.field.edges(q.s, _e, 0);
        const lat = postLateral(q.lat, _e);
        this.spline.frameAt(q.s, _p, _t, _r);
        const side = lat > 0 ? -1 : 1;
        writeUpright(a, i, _p.x + _r.x * lat, this.groundY(q.s, lat), _p.z + _r.z * lat, Math.atan2(_r.x * side, _r.z * side), q.scale);
      }
      row.figures.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private groundY(s: number, lat: number): number {
    const W = this.spline.wallHalfWidth;
    return this.spline.surfaceY(s, lat > W ? W : lat < -W ? -W : lat) + 0.02;
  }

  private place(slots: readonly MarchSlot[], mesh: THREE.InstancedMesh, head: number, open: THREE.InstancedBufferAttribute | null, at: Uint16Array | null): void {
    const a = mesh.instanceMatrix.array as Float32Array;
    const o = open ? (open.array as Float32Array) : null;
    for (let i = 0; i < slots.length; i++) {
      const p = slots[i];
      const s = head + p.back;
      this.field.edges(s, _e);
      const lat = slotLateral(p, _e);
      this.spline.frameAt(s, _p, _t, _r);
      // face aux karts (−tangente), puis on se tourne vers la chaussée à mesure que la haie s'ouvre
      const away = Math.atan2(-_t.x, -_t.z);
      const yaw = away + p.turn - p.side * p.face * _e.open;
      writeUpright(a, at ? at[i] : i, _p.x + _r.x * lat - _t.x * p.lead, this.groundY(s, lat), _p.z + _r.z * lat - _t.z * p.lead, yaw, p.scale);
      if (o) o[i] = _e.open;
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (open) open.needsUpdate = true;
  }
}
