/**
 * Arène « Plateau TV » du mode Bataille (exception de propriété validée par le lead : construite ici, pas dans src/track).
 *
 * Géométrie : la « ligne centrale » est une boucle de patrouille en rectangle arrondi (25 × 15 m de demi-côtés,
 * coins de 10 m) ; les murs sont son décalé extérieur à ARENA_WALL_OFFSET = 20 m → arène fermée ≈ 90 × 70 m.
 * Tout point intérieur est à moins de 15 m de la boucle : le mur « latéral » du Kart (|lateral| ≤ wallHalfWidth)
 * et les rebonds des projectiles (ItemSystem) tombent donc exactement sur le contour de l'arène.
 *
 * Contenu : sol brillant de plateau de débat, 2 pupitres géants (obstacles = `movingObstacles` statiques),
 * gradins vides stylisés (aucun public), 2 écrans géants (texture canvas des scores, cf. `screen`), 2 estrades
 * à pentes douces (« rampes »), un petit tremplin central (dos d'âne, décollage au sommet), 8 boîtes à objets.
 * ≈ 6 draw calls (+ 1 d'ombre). Zéro allocation dans `project` / `sampleGround`.
 */
import * as THREE from 'three';
import type { GroundHit, RampInfo, TrackData, TrackProjection } from '../core/types';
import { GeometryBatch, createToonMaterial } from '../track/TrackBuilder';
import * as B from './battleTuning';
import { t } from '../i18n';

export const ARENA_ID = 'battle-arena';

/** Écran géant : texture canvas partagée par les 2 écrans (null en Node). */
export interface ArenaScreen {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly texture: THREE.CanvasTexture;
}

export interface ArenaTrack extends TrackData {
  /** Écrans des scores (null sans DOM, ex. tests Node). */
  screen: ArenaScreen | null;
  /** Centres des pupitres (décor / IA). */
  lecterns: THREE.Vector3[];
}

const LOOP_SAMPLES = 240;
const GRID_CELL = 1;
const GRID_HALF_X = 50;
const GRID_HALF_Z = 40;
/** Tolérance « hors du monde » au-delà des murs (m). */
const OUTSIDE_MARGIN = 4;
/** Demi-largeur du replat de décollage au sommet du tremplin (m). */
const JUMP_CREST = 0.35;
/** Largeur des pentes latérales du tremplin (m). */
const JUMP_SIDE = 1.5;

/** Point du rectangle arrondi au paramètre d'abscisse s ∈ [0, L). Sens horaire vu du dessus (+Y). */
function loopPoint(s: number, out: THREE.Vector3): THREE.Vector3 {
  const hx = B.ARENA_LOOP_HALF_X;
  const hz = B.ARENA_LOOP_HALF_Z;
  const r = B.ARENA_LOOP_CORNER;
  const sx = 2 * (hx - r);
  const sz = 2 * (hz - r);
  const arc = (Math.PI / 2) * r;
  // Segments : bas (z = -hz, x croissant), coin, droite (x = +hx, z croissant), coin, haut, coin, gauche, coin.
  const segs = [sx, arc, sz, arc, sx, arc, sz, arc];
  let u = s;
  for (let i = 0; i < 8; i++) {
    if (u <= segs[i] || i === 7) {
      const f = Math.min(u, segs[i]);
      switch (i) {
        case 0:
          return out.set(-hx + r + f, 0, -hz);
        case 2:
          return out.set(hx, 0, -hz + r + f);
        case 4:
          return out.set(hx - r - f, 0, hz);
        case 6:
          return out.set(-hx, 0, hz - r - f);
        default: {
          // coins : centres (+,-), (+,+), (-,+), (-,-) ; angle de départ -90°, 0°, 90°, 180°
          const k = (i - 1) / 2;
          const cx = k === 0 || k === 1 ? hx - r : -hx + r;
          const cz = k === 1 || k === 2 ? hz - r : -hz + r;
          const a0 = -Math.PI / 2 + k * (Math.PI / 2);
          const a = a0 + f / r;
          return out.set(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r);
        }
      }
    }
    u -= segs[i];
  }
  return out;
}

function loopLength(): number {
  const r = B.ARENA_LOOP_CORNER;
  return 2 * 2 * (B.ARENA_LOOP_HALF_X - r) + 2 * 2 * (B.ARENA_LOOP_HALF_Z - r) + 2 * Math.PI * r;
}

/** Hauteur du sol (estrades + tremplin) et surface, sans allocation. Gradient écrit dans `grad` (x, z). */
function heightAt(x: number, z: number, grad: { gx: number; gz: number; ramp: boolean }): number {
  grad.gx = 0;
  grad.gz = 0;
  grad.ramp = false;
  // Estrades (troncs de pyramide)
  for (let s = -1; s <= 1; s += 2) {
    const dx = x - s * B.ARENA_DAIS_X;
    const adx = Math.abs(dx);
    const adz = Math.abs(z);
    const d = Math.max(adx, adz);
    const top = B.ARENA_DAIS_TOP_HALF;
    const slope = B.ARENA_DAIS_SLOPE;
    if (d >= top + slope) continue;
    if (d <= top) return B.ARENA_DAIS_HEIGHT;
    const k = B.ARENA_DAIS_HEIGHT / slope;
    if (adx >= adz) grad.gx = -k * Math.sign(dx);
    else grad.gz = -k * Math.sign(z);
    return B.ARENA_DAIS_HEIGHT * (1 - (d - top) / slope);
  }
  // Tremplin central : dos d'âne selon Z, pentes latérales selon X
  const hw = B.ARENA_JUMP_HALF_WIDTH;
  const L = B.ARENA_JUMP_LENGTH;
  const ax = Math.abs(x);
  const az = Math.abs(z);
  if (ax < hw && az < L) {
    const H = B.ARENA_JUMP_HEIGHT;
    const along = az <= JUMP_CREST ? 1 : 1 - (az - JUMP_CREST) / (L - JUMP_CREST);
    const side = (hw - ax) / JUMP_SIDE;
    if (side < along) {
      grad.gx = -(H / JUMP_SIDE) * Math.sign(x);
      return H * Math.max(0, side);
    }
    if (az > JUMP_CREST) {
      grad.gz = -(H / (L - JUMP_CREST)) * Math.sign(z);
      grad.ramp = true;
    }
    return H * along;
  }
  return 0;
}

class ArenaGeometry {
  readonly n = LOOP_SAMPLES;
  readonly length: number;
  readonly px = new Float64Array(LOOP_SAMPLES);
  readonly pz = new Float64Array(LOOP_SAMPLES);
  readonly tx = new Float64Array(LOOP_SAMPLES);
  readonly tz = new Float64Array(LOOP_SAMPLES);
  private readonly gw: number;
  private readonly gh: number;
  private readonly grid: Uint16Array;
  private readonly proj: TrackProjection = { t: 0, point: new THREE.Vector3(), tangent: new THREE.Vector3(0, 0, 1), lateral: 0 };
  private readonly hit: GroundHit = { height: 0, normal: new THREE.Vector3(0, 1, 0), surface: 'road' };
  private readonly grad = { gx: 0, gz: 0, ramp: false };
  readonly wallHalfWidth = B.ARENA_WALL_OFFSET;
  private segA = 0;
  private segF = 0;
  private lat = 0;

  constructor() {
    this.length = loopLength();
    const p = new THREE.Vector3();
    const ds = this.length / LOOP_SAMPLES;
    for (let i = 0; i < LOOP_SAMPLES; i++) {
      loopPoint(i * ds, p);
      this.px[i] = p.x;
      this.pz[i] = p.z;
    }
    for (let i = 0; i < LOOP_SAMPLES; i++) {
      const a = (i - 1 + LOOP_SAMPLES) % LOOP_SAMPLES;
      const b = (i + 1) % LOOP_SAMPLES;
      const x = this.px[b] - this.px[a];
      const z = this.pz[b] - this.pz[a];
      const l = Math.hypot(x, z) || 1;
      this.tx[i] = x / l;
      this.tz[i] = z / l;
    }
    this.gw = Math.round((2 * GRID_HALF_X) / GRID_CELL);
    this.gh = Math.round((2 * GRID_HALF_Z) / GRID_CELL);
    this.grid = new Uint16Array(this.gw * this.gh);
    for (let j = 0; j < this.gh; j++) {
      const z = -GRID_HALF_Z + (j + 0.5) * GRID_CELL;
      for (let i = 0; i < this.gw; i++) {
        const x = -GRID_HALF_X + (i + 0.5) * GRID_CELL;
        let best = 0;
        let bestD = Infinity;
        for (let k = 0; k < LOOP_SAMPLES; k++) {
          const dx = this.px[k] - x;
          const dz = this.pz[k] - z;
          const d = dx * dx + dz * dz;
          if (d < bestD) {
            bestD = d;
            best = k;
          }
        }
        this.grid[j * this.gw + i] = best;
      }
    }
  }

  private locate(x: number, z: number): void {
    const n = this.n;
    let ci = Math.floor((x + GRID_HALF_X) / GRID_CELL);
    let cj = Math.floor((z + GRID_HALF_Z) / GRID_CELL);
    ci = ci < 0 ? 0 : ci >= this.gw ? this.gw - 1 : ci;
    cj = cj < 0 ? 0 : cj >= this.gh ? this.gh - 1 : cj;
    const g = this.grid[cj * this.gw + ci];
    let best = g;
    let bestD = Infinity;
    for (let k = -4; k <= 4; k++) {
      const i = (g + k + n) % n;
      const dx = this.px[i] - x;
      const dz = this.pz[i] - z;
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    const prev = (best - 1 + n) % n;
    const next = (best + 1) % n;
    let segD = Infinity;
    for (let pass = 0; pass < 2; pass++) {
      const a = pass === 0 ? prev : best;
      const b = pass === 0 ? best : next;
      const ex = this.px[b] - this.px[a];
      const ez = this.pz[b] - this.pz[a];
      const len2 = ex * ex + ez * ez || 1e-9;
      let f = ((x - this.px[a]) * ex + (z - this.pz[a]) * ez) / len2;
      f = f < 0 ? 0 : f > 1 ? 1 : f;
      const qx = this.px[a] + ex * f - x;
      const qz = this.pz[a] + ez * f - z;
      const d = qx * qx + qz * qz;
      if (d < segD) {
        segD = d;
        this.segA = a;
        this.segF = f;
      }
    }
    const a = this.segA;
    const b = (a + 1) % n;
    const f = this.segF;
    const cx = this.px[a] + (this.px[b] - this.px[a]) * f;
    const cz = this.pz[a] + (this.pz[b] - this.pz[a]) * f;
    let tx = this.tx[a] + (this.tx[b] - this.tx[a]) * f;
    let tz = this.tz[a] + (this.tz[b] - this.tz[a]) * f;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    this.lat = (x - cx) * -tz + (z - cz) * tx;
  }

  project(p: THREE.Vector3): TrackProjection {
    this.locate(p.x, p.z);
    const n = this.n;
    const a = this.segA;
    const b = (a + 1) % n;
    const f = this.segF;
    const out = this.proj;
    out.t = ((a + f) / n) % 1;
    out.point.set(this.px[a] + (this.px[b] - this.px[a]) * f, 0, this.pz[a] + (this.pz[b] - this.pz[a]) * f);
    out.tangent.set(this.tx[a] + (this.tx[b] - this.tx[a]) * f, 0, this.tz[a] + (this.tz[b] - this.tz[a]) * f).normalize();
    out.lateral = this.lat;
    return out;
  }

  sampleGround(x: number, z: number): GroundHit | null {
    this.locate(x, z);
    if (Math.abs(this.lat) > this.wallHalfWidth + OUTSIDE_MARGIN) return null;
    const g = this.grad;
    const h = heightAt(x, z, g);
    const hit = this.hit;
    hit.height = h;
    hit.normal.set(-g.gx, 1, -g.gz).normalize();
    hit.surface = g.ramp ? 'ramp' : 'road';
    return hit;
  }

  /** Contour des murs (décalé extérieur de la boucle), `count` points, sens de la boucle. */
  wallContour(offset: number): THREE.Vector3[] {
    const out: THREE.Vector3[] = [];
    for (let i = 0; i < this.n; i++) {
      // droite = (-tz, tx) ; boucle horaire vue de dessus → l'extérieur est à gauche ou à droite selon le sens :
      // on choisit le côté qui s'éloigne de l'origine.
      const rx = -this.tz[i];
      const rz = this.tx[i];
      const sgn = rx * this.px[i] + rz * this.pz[i] >= 0 ? 1 : -1;
      out.push(new THREE.Vector3(this.px[i] + rx * sgn * offset, 0, this.pz[i] + rz * sgn * offset));
    }
    return out;
  }
}

// ─────────────────────────────────────────── Visuels ───────────────────────────────────────────

const C = (hex: number): THREE.Color => new THREE.Color(hex);
const UP = new THREE.Vector3(0, 1, 0);

function box(batch: GeometryBatch, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, rotY = 0): void {
  const m = new THREE.Matrix4().makeRotationY(rotY);
  m.setPosition(x, y, z);
  batch.add(new THREE.BoxGeometry(sx, sy, sz), m, color);
}

function cyl(batch: GeometryBatch, x: number, y: number, z: number, rt: number, rb: number, h: number, color: number, seg = 10, rotX = 0, rotZ = 0): void {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rotX, 0, rotZ));
  m.setPosition(x, y, z);
  batch.add(new THREE.CylinderGeometry(rt, rb, h, seg), m, color);
}

/** Sol brillant : éventail de couronnes concentriques (anneaux lumineux façon plateau de débat). */
function buildFloor(contour: THREE.Vector3[]): THREE.Mesh {
  // Bandes [début, fin, couleur] (rayon relatif) : larges bandes bleu nuit + liserés lumineux.
  const bands: [number, number, number][] = [
    [0, 0.18, 0x1d3384],
    [0.18, 0.2, 0xdbe6ff],
    [0.2, 0.42, 0x172a6e],
    [0.42, 0.45, 0x3fa9ff],
    [0.45, 0.62, 0x14245e],
    [0.62, 0.66, 0xdbe6ff],
    [0.66, 0.86, 0x101c4c],
    [0.86, 0.9, 0xffd23f],
    [0.9, 1, 0x0c1638],
  ];
  const pos: number[] = [];
  const col: number[] = [];
  const n = contour.length;
  const c0 = new THREE.Color();
  const c1 = new THREE.Color();
  for (const [a, b, color] of bands) {
    c1.setHex(color);
    c0.copy(c1);
    // reflet discret : bord intérieur des larges bandes un peu plus clair
    if (b - a > 0.05) c0.multiplyScalar(1.35);
    for (let i = 0; i < n; i++) {
      const p = contour[i];
      const q = contour[(i + 1) % n];
      const ax = p.x * a, az = p.z * a, bx = p.x * b, bz = p.z * b;
      const qax = q.x * a, qaz = q.z * a, qbx = q.x * b, qbz = q.z * b;
      // deux triangles (face vers +Y)
      pos.push(ax, 0, az, qbx, 0, qbz, bx, 0, bz, ax, 0, az, qax, 0, qaz, qbx, 0, qbz);
      for (const c of [c0, c1, c1, c0, c0, c1]) col.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  // orientation : vérifie le sens du premier triangle, inverse l'ordre si la normale pointe vers le bas
  g.computeVertexNormals();
  const ny = g.getAttribute('normal').getY(0);
  if (ny < 0) {
    const arr = g.getAttribute('position').array as Float32Array;
    for (let i = 0; i < arr.length; i += 9) {
      for (let k = 0; k < 3; k++) {
        const t = arr[i + 3 + k];
        arr[i + 3 + k] = arr[i + 6 + k];
        arr[i + 6 + k] = t;
      }
    }
    g.computeVertexNormals();
  }
  const mat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: 0x3a4a78 });
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'arena-floor';
  mesh.receiveShadow = true;
  return mesh;
}

/** Estrades + tremplin : surface triangulée sur une grille (suit exactement `heightAt`). */
function addRaisedGround(batch: GeometryBatch): void {
  const grad = { gx: 0, gz: 0, ramp: false };
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const d = new THREE.Vector3();
  const zone = (x0: number, z0: number, x1: number, z1: number, step: number, colorOf: (x: number, z: number) => number): void => {
    for (let x = x0; x < x1 - 1e-6; x += step) {
      for (let z = z0; z < z1 - 1e-6; z += step) {
        const xa = x, xb = Math.min(x1, x + step), za = z, zb = Math.min(z1, z + step);
        a.set(xa, heightAt(xa, za, grad) + 0.02, za);
        b.set(xb, heightAt(xb, za, grad) + 0.02, za);
        c.set(xb, heightAt(xb, zb, grad) + 0.02, zb);
        d.set(xa, heightAt(xa, zb, grad) + 0.02, zb);
        if (a.y + b.y + c.y + d.y < 0.1) continue;
        batch.quad(a, b, c, d, C(colorOf((xa + xb) / 2, (za + zb) / 2)), UP);
      }
    }
  };
  const ext = B.ARENA_DAIS_TOP_HALF + B.ARENA_DAIS_SLOPE;
  for (let s = -1; s <= 1; s += 2) {
    const cx = s * B.ARENA_DAIS_X;
    zone(cx - ext, -ext, cx + ext, ext, 0.5, (x, z) =>
      Math.max(Math.abs(x - cx), Math.abs(z)) <= B.ARENA_DAIS_TOP_HALF ? (s < 0 ? 0x2b4fa8 : 0xb8323a) : 0x39456b,
    );
  }
  zone(-B.ARENA_JUMP_HALF_WIDTH, -B.ARENA_JUMP_LENGTH, B.ARENA_JUMP_HALF_WIDTH, B.ARENA_JUMP_LENGTH, 0.25, (x, z) =>
    Math.abs(z) <= JUMP_CREST + 0.2 ? 0xffd23f : Math.abs(x) > B.ARENA_JUMP_HALF_WIDTH - JUMP_SIDE ? 0x6b7aa8 : Math.floor(Math.abs(z) * 1.5) % 2 ? 0xffffff : 0xff4b4b,
  );
}

/** Pupitre géant (face vers le centre) : socle, caisson évasé, plateau incliné, micro. */
function addLectern(batch: GeometryBatch, cx: number, face: number, body: number): void {
  const rot = face > 0 ? Math.PI / 2 : -Math.PI / 2; // +Z local du pupitre vers le centre
  box(batch, cx, 0.15, 0, 3.2, 0.3, 4.6, 0x20263f, 0);
  const m = new THREE.Matrix4().makeRotationY(rot);
  m.setPosition(cx, 1.45, 0);
  // caisson trapézoïdal (cylindre à 4 côtés évasé)
  const trunk = new THREE.CylinderGeometry(2.6, 2.0, 2.4, 4, 1);
  trunk.rotateY(Math.PI / 4);
  trunk.scale(1.15, 1, 0.65);
  batch.add(trunk, m, body);
  // bandeau clair en façade
  batch.add(new THREE.BoxGeometry(3.4, 0.35, 0.08), new THREE.Matrix4().makeRotationY(rot).setPosition(cx + face * 1.3, 1.9, 0), 0xffffff);
  batch.add(new THREE.BoxGeometry(3.4, 0.12, 0.09), new THREE.Matrix4().makeRotationY(rot).setPosition(cx + face * 1.31, 1.2, 0), 0xffd23f);
  // plateau incliné
  const top = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, rot, 0));
  top.multiply(new THREE.Matrix4().makeRotationX(-0.25));
  top.setPosition(cx, 2.75, 0);
  batch.add(new THREE.BoxGeometry(4.8, 0.18, 2.2), top, 0xe9e2cf);
  // micro (col de cygne)
  cyl(batch, cx + face * 0.5, 3.15, 0, 0.05, 0.05, 0.9, 0x222222, 6);
  cyl(batch, cx + face * 0.75, 3.65, 0, 0.12, 0.1, 0.3, 0x111111, 8, 0, face * 0.9);
}

function addStands(batch: GeometryBatch): void {
  // Gradins vides le long des grands côtés (aucun public) : 5 rangs, sièges alternés.
  const wallZ = B.ARENA_LOOP_HALF_Z + B.ARENA_WALL_OFFSET;
  const len = 2 * (B.ARENA_LOOP_HALF_X - B.ARENA_LOOP_CORNER) + 6;
  for (let side = -1; side <= 1; side += 2) {
    for (let row = 0; row < 5; row++) {
      const z = side * (wallZ + 1.8 + row * 1.4);
      const h = 0.7 + row * 0.75;
      box(batch, 0, h / 2, z, len, h, 1.4, row % 2 ? 0x2a3358 : 0x323d68);
      // rangée de sièges (bande colorée continue + dossiers)
      box(batch, 0, h + 0.22, z + side * 0.25, len - 1, 0.44, 0.5, row % 2 ? 0xb8323a : 0x2b4fa8);
    }
    // escaliers
    for (const x of [-len / 4, len / 4]) box(batch, x, 2.2, side * (wallZ + 4.6), 1.2, 0.2, 7.5, 0xdbe6ff);
  }
}

function addScreenFrames(batch: GeometryBatch, neon: GeometryBatch): void {
  const x = B.ARENA_LOOP_HALF_X + B.ARENA_WALL_OFFSET + 3;
  for (let s = -1; s <= 1; s += 2) {
    box(batch, s * (x + 0.4), 8.5, 0, 0.6, 9.4, 21.2, 0x15182a);
    for (const z of [-8, 8]) box(batch, s * (x + 0.9), 3, z, 0.8, 6, 0.8, 0x2a2f48);
    box(neon, s * (x - 0.05), 3.95, 0, 0.12, 0.18, 20.6, 0x3fa9ff);
    box(neon, s * (x - 0.05), 13.05, 0, 0.12, 0.18, 20.6, 0xff4b4b);
  }
}

function addTruss(batch: GeometryBatch, neon: GeometryBatch): void {
  // Portique d'éclairage suspendu + projecteurs
  const y = 15;
  const hx = 30;
  const hz = 20;
  box(batch, 0, y, -hz, 2 * hx, 0.5, 0.5, 0x3a3f55);
  box(batch, 0, y, hz, 2 * hx, 0.5, 0.5, 0x3a3f55);
  box(batch, -hx, y, 0, 0.5, 0.5, 2 * hz, 0x3a3f55);
  box(batch, hx, y, 0, 0.5, 0.5, 2 * hz, 0x3a3f55);
  for (let i = -2; i <= 2; i++) {
    for (const z of [-hz, hz]) {
      cyl(batch, i * 12, y - 0.6, z, 0.35, 0.5, 0.9, 0x111320, 8);
      cyl(neon, i * 12, y - 1.08, z, 0.42, 0.42, 0.06, i % 2 ? 0xfff3c4 : 0xc8e2ff, 8);
    }
  }
}

function addWalls(batch: GeometryBatch, neon: GeometryBatch, contour: THREE.Vector3[]): void {
  const n = contour.length;
  const h = 1.3;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const d = new THREE.Vector3();
  const inward = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const p = contour[i];
    const q = contour[(i + 1) % n];
    inward.set(-(p.x + q.x) / 2, 0, -(p.z + q.z) / 2).normalize();
    const col = C(Math.floor(i / 6) % 2 ? 0x1d2550 : 0x243066);
    a.set(p.x, 0, p.z);
    b.set(q.x, 0, q.z);
    c.set(q.x, h, q.z);
    d.set(p.x, h, p.z);
    batch.quad(a, b, c, d, col, inward);
    // dessus du mur
    const ox = -inward.x * 0.5;
    const oz = -inward.z * 0.5;
    a.set(p.x, h, p.z);
    b.set(q.x, h, q.z);
    c.set(q.x + ox, h, q.z + oz);
    d.set(p.x + ox, h, p.z + oz);
    batch.quad(a, b, c, d, C(0x0f1430), UP);
    // liseré LED
    a.set(p.x + inward.x * 0.02, h - 0.25, p.z + inward.z * 0.02);
    b.set(q.x + inward.x * 0.02, h - 0.25, q.z + inward.z * 0.02);
    c.set(q.x + inward.x * 0.02, h - 0.1, q.z + inward.z * 0.02);
    d.set(p.x + inward.x * 0.02, h - 0.1, p.z + inward.z * 0.02);
    neon.quad(a, b, c, d, C(i % 40 < 20 ? 0x3fa9ff : 0xffffff), inward);
  }
  // fond de décor (sol extérieur sombre sous les gradins)
  const R = 70;
  a.set(-R, -0.05, -R);
  b.set(R, -0.05, -R);
  c.set(R, -0.05, R);
  d.set(-R, -0.05, R);
  batch.quad(a, b, c, d, C(0x0a0d1c), UP);
}

function buildScreens(): { mesh: THREE.Mesh; screen: ArenaScreen } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 448;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const x = B.ARENA_LOOP_HALF_X + B.ARENA_WALL_OFFSET + 3;
  const w = 20;
  const h = 8.75;
  const geos: THREE.BufferGeometry[] = [];
  for (let s = -1; s <= 1; s += 2) {
    const g = new THREE.PlaneGeometry(w, h);
    g.rotateY(-s * Math.PI / 2); // face vers le centre
    g.translate(s * x, 8.5, 0);
    geos.push(g);
  }
  // fusion manuelle (2 plans) pour garder les UV
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let base = 0;
  for (const g of geos) {
    const p = g.getAttribute('position');
    const u = g.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      uv.push(u.getX(i), u.getY(i));
    }
    const ind = g.getIndex();
    if (ind) for (let i = 0; i < ind.count; i++) idx.push(ind.getX(i) + base);
    base += p.count;
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  mesh.name = 'arena-screens';
  return { mesh, screen: { canvas, ctx, texture } };
}

/** Écran d'attente (avant le branchement des scores). */
export function drawScreenIdle(s: ArenaScreen): void {
  const g = s.ctx;
  const W = s.canvas.width;
  const H = s.canvas.height;
  g.fillStyle = '#0b1440';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#ff4b4b';
  g.fillRect(0, 0, W, 64);
  g.fillStyle = '#ffffff';
  g.font = '900 44px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText(t('battle.show'), W / 2, 48);
  g.font = '800 64px system-ui, sans-serif';
  g.fillText(t('battle.live'), W / 2, H / 2 + 40);
  s.texture.needsUpdate = true;
}

/** Crée l'arène « Plateau TV ». Fonctionne en Node (sans écrans). */
export function createArena(): ArenaTrack {
  const geo = new ArenaGeometry();
  const root = new THREE.Group();
  root.name = 'arena-plateau-tv';
  const contour = geo.wallContour(B.ARENA_WALL_OFFSET);
  root.add(buildFloor(contour));

  const decor = new GeometryBatch();
  const neon = new GeometryBatch();
  const lect = new GeometryBatch();
  addRaisedGround(decor);
  addWalls(decor, neon, contour);
  addStands(decor);
  addScreenFrames(decor, neon);
  addTruss(decor, neon);
  addLectern(lect, -B.ARENA_LECTERN_X, 1, 0x2b4fa8);
  addLectern(lect, B.ARENA_LECTERN_X, -1, 0xb8323a);

  const toon = createToonMaterial({ vertexColors: true });
  const decorMesh = new THREE.Mesh(decor.build(), toon);
  decorMesh.name = 'arena-decor';
  decorMesh.receiveShadow = true;
  root.add(decorMesh);
  const lectMesh = new THREE.Mesh(lect.build(), toon);
  lectMesh.name = 'arena-lecterns';
  lectMesh.castShadow = true;
  lectMesh.receiveShadow = true;
  root.add(lectMesh);
  const neonMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const neonMesh = new THREE.Mesh(neon.build(), neonMat);
  neonMesh.name = 'arena-neon';
  root.add(neonMesh);
  const scr = buildScreens();
  if (scr) {
    root.add(scr.mesh);
    drawScreenIdle(scr.screen);
  }

  const centerline = new THREE.CatmullRomCurve3(
    Array.from({ length: geo.n }, (_, i) => new THREE.Vector3(geo.px[i], 0, geo.pz[i])),
    true,
    'centripetal',
  );

  // Grille : cercle, karts tournés vers le centre.
  const gridSlots: { position: THREE.Vector3; forward: THREE.Vector3 }[] = [];
  for (let i = 0; i < B.BATTLE_RACERS; i++) {
    const a = ((i + 0.5) / B.BATTLE_RACERS) * Math.PI * 2;
    const position = new THREE.Vector3(Math.cos(a) * B.ARENA_SPAWN_RADIUS, 0, Math.sin(a) * B.ARENA_SPAWN_RADIUS);
    const forward = new THREE.Vector3(-position.x, 0, -position.z).normalize();
    gridSlots.push({ position, forward });
  }

  const boxXZ: [number, number][] = [
    [-22, -16], [22, -16], [-22, 16], [22, 16], [0, -24], [0, 24], [-B.ARENA_DAIS_X, 0], [B.ARENA_DAIS_X, 0],
  ];
  const grad = { gx: 0, gz: 0, ramp: false };
  const itemBoxes = boxXZ.map(([x, z]) => new THREE.Vector3(x, heightAt(x, z, grad) + 1, z));

  const ramps: RampInfo[] = [
    { position: new THREE.Vector3(0, 0, -B.ARENA_JUMP_LENGTH), forward: new THREE.Vector3(0, 0, 1), launchUp: B.ARENA_JUMP_LAUNCH_UP },
    { position: new THREE.Vector3(0, 0, B.ARENA_JUMP_LENGTH), forward: new THREE.Vector3(0, 0, -1), launchUp: B.ARENA_JUMP_LAUNCH_UP },
  ];

  const lecterns = [new THREE.Vector3(-B.ARENA_LECTERN_X, 0, 0), new THREE.Vector3(B.ARENA_LECTERN_X, 0, 0)];
  const movingObstacles: { position: THREE.Vector3; radius: number }[] = [];
  for (const l of lecterns) {
    for (const s of [-1, 1]) movingObstacles.push({ position: new THREE.Vector3(l.x, 0, s * B.ARENA_LECTERN_HALF_SPAN), radius: B.ARENA_LECTERN_RADIUS });
  }

  let neonT = 0;
  const neonBase = neonMat.color.clone();
  const track: ArenaTrack = {
    name: 'Plateau TV — Le Grand Débat',
    root,
    centerline,
    roadHalfWidth: B.ARENA_WALL_OFFSET,
    wallHalfWidth: B.ARENA_WALL_OFFSET,
    length: geo.length,
    spawn: { position: gridSlots[0].position.clone(), forward: gridSlots[0].forward.clone() },
    ramps,
    sampleGround: (x, z) => geo.sampleGround(x, z),
    project: (p) => geo.project(p),
    environment: { skyColor: 0x070a1a, fogColor: 0x0a0f26, fogNear: 110, fogFar: 300 },
    itemBoxes,
    movingObstacles,
    // Aucune porte : le RaceManager n'utilise pas les checkpoints en bataille (règles dédiées).
    checkpoints: [0, 0.25, 0.5, 0.75],
    gridSlots,
    screen: scr ? scr.screen : null,
    lecterns,
    update(dt: number): void {
      neonT += dt;
      // pulsation douce des néons (couleur du matériau : aucune allocation)
      const k = 0.85 + 0.15 * Math.sin(neonT * 2.2);
      neonMat.color.setRGB(neonBase.r * k, neonBase.g * k, neonBase.b * k);
    },
  };
  return track;
}
