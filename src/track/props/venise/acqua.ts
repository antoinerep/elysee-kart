/**
 * Venise, mode « Acqua alta » (DESIGN §7.0.0 octodecies) : ciel argenté d'après la pluie, eau et passerelles des tronçons
 * inondés (`acquaFlood.ts`), place sous l'eau, et cinq gags : serveur imperturbable, orchestre sur chaises hautes, gondoles
 * garées en double file, chats sur leur propre passerelle, pigeons sur bouées canard. Les habitants ont chaussé leurs bottes.
 *
 * Le décor fixe est versé dans les lots de la ville ; maillages en plus : eau, passerelles, musiciens, chats, pigeons.
 * Aucun reflet calculé : l'eau prend la teinte du ciel quand on la regarde de biais.
 */
import * as THREE from 'three';
import type { TrackEnvironment } from '../../../core/types';
import { mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { createClock, FigureKit, randomLook, type FigureSpec, type Pose } from '../paris/manifFigures';
import { FLOOD_ZONES, boardEnd, boardMiddle, boardStart, boardTop } from './acquaFlood';
import { PropKit, VEN, placeY } from './kit';
import { waterDist } from './layout';
import { gondola } from './street';
import type { VeniseVille } from './ville';
import { WADERS } from './wadersPalette';
import type { WaterTone } from './water';
import type { Steps } from '../../../core/steps';

/** Après la pluie : lumière douce, sans ombre dure. */
export const ACQUA_ENVIRONMENT: TrackEnvironment = {
  skyColor: 0xc6d0d9, fogColor: 0xc9d3da, fogNear: 150, fogFar: 700,
  light: { sunColor: 0xf6f3ea, sunIntensity: 1.75, hemiSky: 0xd6e4ee, hemiGround: 0xa9a59c, hemiIntensity: 1.35 },
};
/** Lagune et rues : vert-bleu sourd, crêtes blanches, ciel argenté de biais. */
export const ACQUA_WATER: WaterTone = { deep: 0x356a7c, water: 0x4f8c9c, glint: 0xf2f8fb, sky: 0xb4cad6 };
/** Chaussée sous l'eau, bandes claires de l'entrée. */
export const ACQUA_ROAD = { wet: 0x6f8890, band: 0xf7f4ea } as const;

export interface AcquaInfo {
  planks: number;
  cats: number;
  pigeons: number;
  musicians: number;
  /** Surface d'eau posée sur la place (m²), hors chaussée. */
  piazza: number;
}

/** Tables du café retirées : place des gondoles garées, du serveur et de l'orchestre. */
export const ACQUA_CLEAR = (x: number, z: number): boolean => (z > 0 ? x > -10 && x < 18 : x > 35 && x < 50);

const PI = Math.PI;
const PLANK = [0xe6b06a, 0xd69c56] as const;
const TRESTLE = 0x7c5532;
const EDGE = 0xfff4d6;
const START = 0xff8a26;
/** Niveau de l'eau sur la place (le terre-plein est à −0,04 m). */
const PIAZZA_Y = 0.07;
/** Orchestre, face à la grille. */
const STAGE = { x: 89, z: -11.5 } as const;
/** Chats : ligne (m) le long du mur gauche des calli, latéral. */
const CATS = { s0: 618, s1: 652, lat: -13.5, y: 1.75, count: 6, speed: 1.3 } as const;

/** Nappe des tronçons inondés et de la place (positions, UV monde). */
export function floodGeometry(track: BuiltTrack): { geometry: THREE.BufferGeometry; piazza: number } {
  const sp = track.spline;
  const W = track.wallHalfWidth + 0.3;
  const pos: number[] = [];
  const [p, t, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const row = (s: number, y: number): readonly [number[], number[]] => {
    sp.frameAt(s, p, t, r);
    return [[p.x - r.x * W, y, p.z - r.z * W], [p.x + r.x * W, y, p.z + r.z * W]];
  };
  for (const z of FLOOD_ZONES) {
    // le rivage passe sous la route : pas de bord de nappe en l'air
    const SHORE = 3;
    const n = Math.ceil((z.s1 - z.s0) / 2);
    const step = (z.s1 - z.s0) / n;
    const height = (s: number): number => {
      if (z.level < 0) return z.level;
      return z.level - (z.level + 0.03) * Math.max(0, 1 - (Math.min(s - z.s0, z.s1 - s) + 0.6) / SHORE);
    };
    let a = row(z.s0 - 0.6, height(z.s0 - 0.6));
    for (let i = 0; i <= n + 1; i++) {
      const s = i > n ? z.s1 + 0.6 : z.s0 + i * step;
      const b = row(s, height(s));
      // normale vers le haut : gauche, droite, puis retour
      for (const v of [a[0], b[1], b[0], a[0], a[1], b[1]]) pos.push(...v);
      a = b;
    }
  }
  // place et Piazzetta, de part et d'autre de la chaussée : les coins trop près du mur glissent le long de lui
  const edge = track.wallHalfWidth + 0.42;
  const CELL = 4.5;
  let piazza = 0;
  const q = new THREE.Vector3();
  for (const [x0, z0, x1, z1] of [[-50, -24, 103, 24], [70, 24, 101, 93]] as const)
    for (let x = x0; x < x1; x += CELL)
      for (let z = z0; z < z1; z += CELL) {
        const [X1, Z1] = [Math.min(x + CELL, x1), Math.min(z + CELL, z1)];
        const c = [[x, z], [X1, z], [X1, Z1], [x, Z1]].map(([cx, cz]) => {
          const lat = sp.lateralOf(cx, cz);
          return { cx, cz, lat, out: Math.abs(lat) >= edge };
        });
        if (!c.some((v) => v.out) || c.some((v) => waterDist(v.cx, v.cz) < 0)) continue;
        const side = Math.sign(c.find((v) => v.out)!.lat);
        const P = c.map((v) => {
          if (v.out) return [v.cx, PIAZZA_Y, v.cz];
          sp.frameAt(sp.project(q.set(v.cx, 0, v.cz)).t * sp.length, p, t, r);
          return [p.x + r.x * side * edge, PIAZZA_Y, p.z + r.z * side * edge];
        });
        for (const i of [0, 3, 2, 0, 2, 1]) pos.push(...P[i]);
        piazza += (X1 - x) * (Z1 - z);
      }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const n = pos.length / 3;
  const uv = new Float32Array(n * 2);
  const nor = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    uv[i * 2] = pos[i * 3];
    uv[i * 2 + 1] = pos[i * 3 + 2];
    nor[i * 3 + 1] = 1;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return { geometry: g, piazza };
}
/** Planches d'une zone : lattes à deux teintes, rives claires, bouts orange, tréteaux visibles sur le côté. */
function boardwalk(k: PropKit, track: BuiltTrack, zone: (typeof FLOOD_ZONES)[number]): number {
  const sp = track.spline;
  const UP = new THREE.Vector3(0, 1, 0);
  const [p, t, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const side = new THREE.Vector3();
  let planks = 0;
  for (const b of zone.boards) {
    const [s0, s1] = [boardStart(b), boardEnd(b)];
    const n = Math.round((s1 - s0) / 1.5);
    const half = b.half + 0.2;
    /** Point de la passerelle : abscisse, écart au milieu, hauteur sous le dessus. */
    const P = (s: number, d: number, drop = 0): THREE.Vector3 => {
      sp.frameAt(s, p, t, r);
      const c = boardMiddle(b, s) + d;
      const road = sp.surfaceY(s, c);
      const y = Math.max(road - 0.02, boardTop(zone, b, s, road) + 0.03 - drop);
      return new THREE.Vector3(p.x + r.x * c, y, p.z + r.z * c);
    };
    for (let i = 0; i < n; i++) {
      const [a, e] = [s0 + ((s1 - s0) * i) / n, s0 + ((s1 - s0) * (i + 0.94)) / n];
      const next = s0 + ((s1 - s0) * (i + 1)) / n;
      const lip = i < 3 || i >= n - 3;
      const tone = lip ? (i % 2 === (i < 3 ? 0 : n % 2 ? 0 : 1) ? START : EDGE) : PLANK[i % 2];
      const w = half - 0.22;
      k.quad(P(a, -w), P(e, -w), P(e, w), P(a, w), tone, UP);
      for (const g of [-1, 1]) {
        k.quad(P(a, g * w), P(next, g * w), P(next, g * half), P(a, g * half), lip ? tone : EDGE, UP);
        sp.frameAt(a, p, t, r);
        side.copy(r).multiplyScalar(g);
        k.quad(P(a, g * half), P(next, g * half), P(next, g * half, 0.5), P(a, g * half, 0.5), i % 3 ? TRESTLE : PLANK[1], side);
      }
      planks++;
    }
  }
  return planks;
}

/** Panneau rond bleu à vagues blanches et flèche orange vers les planches, de chaque côté, avant l'eau. */
function warning(k: PropKit, m: THREE.Matrix4, toward: number): void {
  k.box(0, 0, -0.08, 0.16, 4.6, 0.1, 0xf4f4f0, 0, m);
  k.prim('circle', 0, 3.9, 0.02, 1.12, 1.12, 1, 0xffffff, 0, m);
  k.prim('circle', 0, 3.9, 0.05, 0.98, 0.98, 1, 0x1f6fb8, 0, m);
  for (const y of [3.45, 3.95]) for (let i = 0; i < 4; i++) k.prim('plane', -0.54 + i * 0.36, y + (i % 2 ? 0.1 : 0), 0.09, 0.42, 0.15, 1, 0xffffff, 0, m);
  k.box(0, 1.95, 0, 1.7, 0.62, 0.06, START, 0, m);
  k.face(-toward * 0.2, 2.18, 0.05, 0.8, 0.17, 0xffffff, 0, m);
  k.prim('cone4', toward * 0.42, 2.26, 0.05, 0.3, 0.5, 0.06, 0xffffff, 0, m, 0);
}

const tableTop = (k: PropKit, m: THREE.Matrix4): void => {
  k.cyl(0, 0, 0, 0.07, 0.95, 0x3a3f46, m, 6);
  k.cyl(0, 0.95, 0, 0.72, 0.07, 0xfdfaf2, m, 8);
};

/** Serveur en gilet, nœud papillon et bottes jaunes, café fumant à bout de bras ; un client en bottes roses attend, journal ouvert. */
function waiter(k: PropKit, m: THREE.Matrix4): void {
  for (const x of [-0.17, 0.17]) {
    k.box(x, 0, 0, 0.27, 0.78, 0.34, WADERS[0], 0, m);
    k.box(x, 0.02, 0.2, 0.25, 0.2, 0.26, WADERS[0], 0, m);
    k.box(x, 0.78, 0, 0.24, 0.24, 0.27, 0x20222a, 0, m);
  }
  k.box(0, 1, 0, 0.62, 0.78, 0.36, 0xffffff, 0, m);
  k.box(0, 1.02, 0.01, 0.64, 0.62, 0.38, 0x20222a, 0, m);
  k.box(0, 1.3, 0.19, 0.2, 0.46, 0.04, 0xffffff, 0, m);
  k.box(0, 1.66, 0.21, 0.24, 0.1, 0.06, 0xc8102e, 0, m);
  k.box(0, 1.8, 0, 0.4, 0.46, 0.38, 0xeebd94, 0, m);
  k.box(0, 2.2, -0.03, 0.44, 0.15, 0.42, 0x2b1d14, 0, m);
  for (const x of [-0.1, 0.1]) k.box(x, 2.04, 0.19, 0.06, 0.07, 0.03, 0x1b1b1f, 0, m);
  k.box(0, 1.91, 0.2, 0.26, 0.06, 0.04, 0x2b1d14, 0, m); // moustache
  // bras levé et plateau ; l'autre bras derrière le dos, serviette pliée
  const F = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
  k.beam(F(0.34, 1.65, 0), F(0.72, 1.95, 0.12), 0.17, 0xffffff);
  k.beam(F(0.72, 1.95, 0.12), F(0.74, 2.5, 0.16), 0.15, 0xffffff);
  k.beam(F(-0.36, 1.65, 0), F(-0.4, 1.15, 0.18), 0.17, 0xffffff);
  k.box(-0.42, 0.85, 0.24, 0.34, 0.42, 0.08, 0xffffff, 0, m);
  k.cyl(0.74, 2.56, 0.18, 0.56, 0.06, 0xd6dce2, m, 8);
  k.cyl(0.66, 2.62, 0.18, 0.17, 0.24, 0xffffff, m, 8);
  k.cyl(0.66, 2.84, 0.18, 0.14, 0.03, 0x4a2a18, m, 8);
  k.cyl(1.02, 2.62, 0.22, 0.12, 0.18, 0xffffff, m, 6);
  for (const [i, y] of [3.0, 3.25, 3.5].entries()) k.prim('box', 0.66 + (i % 2 ? 0.09 : -0.05), y, 0.18, 0.09, 0.2, 0.05, 0xffffff, 0, m, 0);
  // table et client
  const c = new THREE.Matrix4().multiplyMatrices(m, placeY(2.35, 0, 0.35, -0.7));
  tableTop(k, new THREE.Matrix4().multiplyMatrices(m, placeY(1.55, 0, 0.75, 0)));
  k.box(0, 0, 0, 0.6, 0.62, 0.55, 0x7c5532, 0, c);
  k.box(0, 0.6, -0.28, 0.6, 0.85, 0.08, 0x7c5532, 0, c);
  k.box(0, 0.66, 0, 0.56, 0.75, 0.34, 0x2f8f7a, 0, c);
  k.box(0, 1.42, 0, 0.36, 0.42, 0.34, 0xd9a37a, 0, c);
  k.cyl(0, 1.8, 0, 0.42, 0.06, 0xf2d27a, c, 8);
  k.cyl(0, 1.84, 0, 0.24, 0.16, 0xf2d27a, c, 6);
  for (const x of [-0.15, 0.15]) {
    k.box(x, 0.56, 0.42, 0.22, 0.2, 0.6, WADERS[3], 0, c);
    k.box(x, 0, 0.68, 0.24, 0.7, 0.26, WADERS[3], 0, c);
  }
  for (const g of [-1, 1]) k.box(g * 0.27, 0.95, 0.56, 0.52, 0.66, 0.03, 0xf6f2e6, g * 0.3, c);
}

/** Deux gondoles côte à côte sur la place : la seconde en double file, sabot jaune, papillon sous le fer ; panneau de stationnement. */
function doubleParked(k: PropKit, m: THREE.Matrix4): void {
  const big = (x: number, z: number, turn: number): THREE.Matrix4 =>
    new THREE.Matrix4().multiplyMatrices(m, placeY(x, 0.12, z, turn)).scale(new THREE.Vector3(1.3, 1.3, 1.05));
  gondola(k, big(0, 0, 0), false);
  const g = big(2.9, 1.2, 0.05);
  gondola(k, g, false);
  // sabot
  k.box(0.72, 0.1, 2.5, 0.2, 0.75, 1.1, 0xffc400, 0, g);
  k.prim('circle', 0.85, 0.52, 2.5, 0.42, 0.36, 1, 0xd23b36, PI / 2, g);
  // contravention
  k.box(0, 1.28, 4.45, 0.62, 0.5, 0.05, 0xffffff, 0, g);
  k.box(0, 1.62, 4.49, 0.62, 0.12, 0.05, 0xd23b36, 0, g);
  // panneau P et sa plaque « gondoles »
  k.cyl(1.35, 0, 7, 0.09, 4.3, 0xe4e6e8, m, 6);
  k.box(1.35, 3.1, 7.08, 1.5, 1.5, 0.08, 0x1f63b8, 0, m);
  k.box(1.05, 3.35, 7.14, 0.2, 1, 0.04, 0xffffff, 0, m);
  for (const y of [4.17, 3.75]) k.box(1.35, y, 7.14, 0.6, 0.18, 0.04, 0xffffff, 0, m);
  k.box(1.63, 3.8, 7.14, 0.18, 0.5, 0.04, 0xffffff, 0, m);
}

/** Chat rayé, 1,2 m, tête et queue hautes. */
function catGeometry(): THREE.BufferGeometry {
  const b = new PropKit();
  b.box(0, 0.34, 0, 0.34, 0.36, 0.86, 0xffffff);
  for (const z of [-0.2, 0.06, 0.32]) b.box(0, 0.36, z - 0.06, 0.36, 0.36, 0.08, 0x9a9a9a);
  for (const x of [-0.11, 0.11]) for (const z of [-0.32, 0.32]) b.box(x, 0, z, 0.1, 0.36, 0.12, 0xffffff);
  b.box(0, 0.6, 0.52, 0.56, 0.46, 0.36, 0xffffff);
  for (const x of [-0.14, 0.14]) {
    b.prim('cone4', x * 1.35, 1.17, 0.52, 0.12, 0.24, 0.09, 0xffffff);
    b.face(x, 0.8, 0.705, 0.17, 0.17, 0xf6f8c8);
    b.face(x, 0.8, 0.712, 0.07, 0.17, 0x16181c);
  }
  b.face(0, 0.71, 0.71, 0.11, 0.07, 0xff8fa8);
  b.box(0, 0.6, -0.46, 0.09, 0.66, 0.09, 0xffffff);
  b.box(0, 1.2, -0.42, 0.09, 0.09, 0.2, 0x9a9a9a);
  return b.build();
}

/** Pigeon digne sur bouée canard jaune. */
function duckGeometry(): THREE.BufferGeometry {
  const b = new PropKit();
  b.cyl(0, 0, 0, 0.52, 0.26, 0xffcf1f);
  b.box(0, 0.2, 0.46, 0.22, 0.34, 0.2, 0xffcf1f);
  b.box(0, 0.46, 0.5, 0.3, 0.26, 0.3, 0xffcf1f);
  b.box(0, 0.5, 0.7, 0.18, 0.08, 0.16, 0xff7a1f);
  for (const x of [-0.155, 0.155]) b.box(x, 0.58, 0.55, 0.02, 0.07, 0.07, 0x16181c);
  b.prim('box', 0, 0.38, -0.08, 0.3, 0.3, 0.52, VEN.pigeon, 0, undefined, -0.3);
  b.box(0, 0.56, 0.1, 0.2, 0.24, 0.2, 0x5f7f8c);
  b.box(0, 0.64, 0.23, 0.06, 0.05, 0.1, 0xe0a040);
  // taille du canal, en vrais mètres
  return b.build().scale(2.9, 2.9, 2.9);
}

export interface AcquaDecorInput {
  track: BuiltTrack;
  /** Lots de la ville : gros décor, petit relief. */
  k: PropKit;
  fine: PropKit;
  ville: VeniseVille;
  waterY: number;
  material: THREE.Material;
  piazza: number;
}

export function* dressAcqua(o: AcquaDecorInput): Steps<{ info: AcquaInfo; update(time: number): void }> {
  const { track, k, fine, ville } = o;
  const sp = track.spline;
  const W = track.wallHalfWidth;
  const rand = mulberry32(26);
  const [_p, _t, _r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

  // --- Passerelles : un maillage par tronçon, non dessiné hors du champ
  let planks = 0;
  for (const z of FLOOD_ZONES) {
    const kit = new PropKit();
    planks += boardwalk(kit, track, z);
    const mesh = new THREE.Mesh(kit.build(), track.materials.structure);
    mesh.name = `venise:acqua:passerelle:${z.id}`;
    mesh.userData.bankAware = true;
    mesh.receiveShadow = true;
    track.decor.add(mesh);
    yield;
    for (const side of [-1, 1] as const) {
      const s = z.s0 - 9;
      const m = ville.frame(s, side * (W + 0.95));
      sp.frameAt(s, _p, _t, _r);
      m.makeRotationY(Math.atan2(-_t.x, -_t.z)).setPosition(_p.x + _r.x * side * (W + 0.95), Math.min(0, _p.y), _p.z + _r.z * side * (W + 0.95));
      // vu de face, la droite de la route est à −x : la flèche montre la route
      warning(fine, m, side);
    }
  }

  // --- Serveur imperturbable, au bout de la ligne droite de départ
  waiter(k, placeY(42, 0, -16, 0.6 - PI / 2).scale(new THREE.Vector3(2.4, 2.4, 2.4)));
  // --- Gondoles en double file, face à la grille
  doubleParked(k, placeY(6, 0.35, 15.2, -PI / 2 - 0.12));

  // --- Orchestre de terrasse sur chaises hautes d'arbitre
  const clock = createClock();
  const list: FigureSpec[] = [];
  {
    const m = placeY(STAGE.x, 0, STAGE.z, -PI / 2);
    const H = 2.7;
    const S = 1.45;
    const VIOLIN = 0xa4561f;
    const v = new THREE.Vector3();
    const chair = (x: number, z: number, tone: number, h: number): void => {
      const f = new THREE.Matrix4().multiplyMatrices(m, placeY(x, 0, z, 0));
      const F = (a: number, y: number, c: number): THREE.Vector3 => new THREE.Vector3(a, y, c).applyMatrix4(f);
      for (const a of [-1, 1]) for (const c of [-1, 1]) k.beam(F(a * 0.95, 0, c * 0.85), F(a * 0.5, h, c * 0.45), 0.14, 0xf4efe2);
      for (let i = 1; i < 5; i++) k.box(0, (h * i) / 5, 0.85 - (0.4 * i) / 5, 1.5 - i * 0.12, 0.1, 0.1, 0xf4efe2, 0, f);
      k.box(0, h - 0.12, 0, 1.4, 0.14, 1.3, tone, 0, f);
      k.box(0, h, -0.62, 1.4, 1.5, 0.1, tone, 0, f);
    };
    const seat = (x: number, z: number, yaw: number, h: number, pose: Pose, cloth: number, boots: number): THREE.Matrix4 => {
      chair(x, z, cloth, h);
      v.set(x, h, z).applyMatrix4(m);
      list.push({ pose, look: { ...randomLook(rand), cloth: 0x20222a, pants: boots, scale: S }, x: v.x, y: v.y, z: v.z, yaw: yaw - PI / 2, phase: rand() * 0.15 });
      return new THREE.Matrix4().multiplyMatrices(m, placeY(x, h, z, yaw)).scale(v.set(S, S, S));
    };
    for (const [x, z, yaw, h, boots] of [[-5, 0.6, 0.35, H, WADERS[0]], [-2.5, 0, 0.15, H + 0.7, WADERS[1]]] as const) {
      const f = seat(x, z, yaw, h, 'violin', 0xc8302c, boots);
      fine.box(0.18, 1.44, 0.3, 0.2, 0.08, 0.42, VIOLIN, 0.12, f);
      fine.box(0.2, 1.46, 0.62, 0.05, 0.05, 0.34, 0x3a2216, 0.12, f);
    }
    {
      const f = seat(0.2, 0.3, -0.05, H + 0.2, 'cello', 0x2f8f7a, WADERS[2]);
      fine.box(0.06, 0.25, 0.48, 0.52, 0.8, 0.2, VIOLIN, 0, f);
      fine.box(0.06, 1.05, 0.46, 0.07, 0.62, 0.07, 0x3a2216, 0, f);
      const g = seat(2.9, 0.2, -0.3, H + 0.9, 'wind', 0xd8a02e, WADERS[3]);
      fine.box(-0.24, 1.47, 0.27, 0.72, 0.05, 0.05, 0xe8dcc0, 0, g);
    }
    // le gondolier verbalisé, bras au ciel
    list.push({ pose: 'cheer', look: { ...randomLook(rand), cloth: 0xf4f6fa, pants: 0x1e2230, hair: 0xe8c878, scale: 2 }, x: -5.5, y: 0, z: 14.6, yaw: PI - 0.5, phase: 0 });
    const band = new FigureKit(clock).build('venise:acqua:orchestre', list, 'stick');
    band.mesh.userData.bankAware = true;
    band.mesh.frustumCulled = false;
    track.decor.add(band.mesh);
    track.orchestra = { name: 'L\u2019Orchestre des Grandes Chaises', position: new THREE.Vector3(STAGE.x, H + 1.6, STAGE.z), facing: new THREE.Vector3(-1, 0, 0), radius: 14, playsTheme: true };
  }
  yield;

  // --- Chats : leur passerelle à eux, sur le muret des calli, d'une chatière à l'autre
  {
    const n = 14;
    const [p0, p1, r0] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const UP = new THREE.Vector3(0, 1, 0);
    const pt = (out: THREE.Vector3, s: number, lat: number, y: number): THREE.Vector3 => {
      sp.frameAt(s, _p, _t, _r);
      return out.set(_p.x + _r.x * lat, y, _p.z + _r.z * lat);
    };
    for (let i = 0; i < n; i++) {
      const [a, b] = [CATS.s0 + ((CATS.s1 - CATS.s0) * i) / n, CATS.s0 + ((CATS.s1 - CATS.s0) * (i + 0.93)) / n];
      const q = (s: number, d: number, y: number): THREE.Vector3 => pt(new THREE.Vector3(), s, CATS.lat + d * 1.3, y);
      k.quad(q(a, -0.42, CATS.y), q(b, -0.42, CATS.y), q(b, 0.42, CATS.y), q(a, 0.42, CATS.y), PLANK[i % 2], UP);
      sp.frameAt(a, _p, _t, r0);
      k.quad(q(a, 0.42, CATS.y - 0.16), q(b, 0.42, CATS.y - 0.16), q(b, 0.42, CATS.y), q(a, 0.42, CATS.y), EDGE, r0.clone());
      if (i % 2) k.beam(pt(p0, a, CATS.lat, 0), pt(p1, a, CATS.lat, CATS.y - 0.05), 0.12, TRESTLE);
    }
    for (const [s, turn] of [[CATS.s0 - 0.7, 0], [CATS.s1 + 0.7, PI]] as const) {
      sp.frameAt(s, _p, _t, _r);
      const m = placeY(_p.x + _r.x * CATS.lat, 0, _p.z + _r.z * CATS.lat, Math.atan2(_t.x, _t.z) + turn);
      k.box(0, 0, -0.9, 2.5, CATS.y + 2.3, 1.8, 0x3f8fa8, 0, m);
      k.gable(m, 0, CATS.y + 2.3, -0.9, 2.8, 1, 2.2, 0x8a4030, PI / 2);
      k.prim('circle', 0, CATS.y + 1.05, 0.02, 0.95, 1.05, 1, 0x2a1c18, 0, m);
    }
  }
  const catMesh = new THREE.InstancedMesh(catGeometry(), o.material, CATS.count);
  catMesh.name = 'venise:acqua:chats';
  const FUR = [0xff9a3c, 0xf4f1ea, 0x8a91a4, 0xffd08a, 0x5c5c6c, 0xc98a5a, 0xdfe3e8] as const;
  const tint = new THREE.Color();
  for (let i = 0; i < CATS.count; i++) catMesh.setColorAt(i, tint.setHex(FUR[i % FUR.length]));

  // --- Pigeons sur bouées canard : Grand Canal le long de la fondamenta ouest, et sur la place
  const ducks: Array<{ x: number; z: number; y: number; yaw: number; size: number }> = [];
  for (let i = 0; i < 7; i++) {
    const [x, z] = ville.at(1472 + i * 10, -(W + 4.2 + (i % 3) * 1.7));
    if (waterDist(x, z) < -0.8) ducks.push({ x, z, y: o.waterY, yaw: 0.6 + i * 0.5, size: 1 });
  }
  for (const [x, z] of [[-40, -14.6], [-33, -15.4], [-22, -14.4], [6, -14.8], [16, -15.6], [25, -14.5], [26, 14.6], [33, 15.6], [99, 34], [98.6, 58], [99.4, 66]] as const)
    if (ville.dist(x, z) > W + 1.4) ducks.push({ x, z, y: 0.05, yaw: x * 1.7, size: 0.65 });
  const duckMesh = new THREE.InstancedMesh(duckGeometry(), o.material, ducks.length);
  duckMesh.name = 'venise:acqua:pigeons';

  for (const m of [catMesh, duckMesh]) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.userData.bankAware = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    track.decor.add(m);
  }

  const [pos, scale] = [new THREE.Vector3(), new THREE.Vector3()];
  const [quat, euler, mat] = [new THREE.Quaternion(), new THREE.Euler(0, 0, 0, 'YXZ'), new THREE.Matrix4()];
  const [cp, ct, cr] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const run = CATS.s1 - CATS.s0;
  const update = (time: number): void => {
    clock.uT.value = time;
    for (let i = 0; i < CATS.count; i++) {
      // à contresens des karts : on voit leur tête
      const u = (1 - (((time * CATS.speed) / run + i / CATS.count) % 1)) * run;
      sp.frameAt(CATS.s0 + u, cp, ct, cr);
      const step = time * 7 + i * 2;
      pos.set(cp.x + cr.x * CATS.lat, CATS.y + 0.02 + Math.abs(Math.sin(step)) * 0.07, cp.z + cr.z * CATS.lat);
      quat.setFromEuler(euler.set(Math.sin(step) * 0.05, Math.atan2(-ct.x, -ct.z), Math.sin(step * 0.5) * 0.05));
      // sort et rentre par la chatière
      const k0 = 2.1 * Math.min(1, Math.max(0.01, Math.min(u, run - u) / 1.2));
      catMesh.setMatrixAt(i, mat.compose(pos, quat, scale.set(k0, k0, k0)));
    }
    catMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < ducks.length; i++) {
      const d = ducks[i];
      pos.set(d.x + Math.sin(time * 0.31 + i) * 0.4, d.y + Math.sin(time * 1.6 + i * 1.3) * 0.05, d.z + Math.cos(time * 0.27 + i * 2) * 0.4);
      quat.setFromEuler(euler.set(Math.sin(time * 1.4 + i) * 0.07, d.yaw + Math.sin(time * 0.35 + i) * 0.5, Math.cos(time * 1.2 + i) * 0.08));
      duckMesh.setMatrixAt(i, mat.compose(pos, quat, scale.set(d.size, d.size, d.size)));
    }
    duckMesh.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { info: { planks, cats: CATS.count, pigeons: ducks.length, musicians: 4, piazza: o.piazza }, update };
}
