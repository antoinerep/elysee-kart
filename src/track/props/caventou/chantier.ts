/**
 * Caventou : chantier de la voie fermée. Sur les 430 m où la piste roule dans l'axe des rails, un geste toutes les deux
 * secondes environ : chicane, choix gauche ou droite autour d'un wagon plat, deux tremplins, seconde chicane, tremplin.
 * Obstacles fixes au choc amorti (`SoftObstacle`), dans un seul maillage à part : retirés en Conjugaison.
 * `s` : distance depuis le départ (m) ; `lat` : écart à l'axe (m), positif à droite (côté du train).
 */
import * as THREE from 'three';
import type { SoftObstacle, TrackData } from '../../../core/types';
import * as T from '../../../physics/tuning';
import type { BuiltTrack } from '../../TrackBuilder';
import { Mass, UP } from './kit';
import { GAUGE, LENGTH } from './layout';

/** Obstacles en quinconce : `side` est le côté fermé, du milieu de la chaussée au bord. */
const BLOCKS = [
  { kind: 'ballast', s: 1262, side: 1 },
  { kind: 'traverses', s: 1291, side: -1 },
  { kind: 'ballast', s: 1320, side: 1 },
  { kind: 'ballast', s: 1532, side: -1 },
  { kind: 'traverses', s: 1562, side: 1 },
] as const;
/** Wagon plat à l'arrêt sur les rails : à gauche la voie large, à droite un passage étroit et ce qui le paie. */
export const WAGON = { s0: 1374, s1: 1391, half: 1.3, free: -3.5 } as const;
/** Écart (m) entre l'axe et la pointe d'un obstacle : la ligne droite au milieu frôle, elle ne passe pas. */
const TIP = 0.4;
/** Passage visé par les bots au droit d'un obstacle : écart à l'axe (m), du côté ouvert. */
const FREE_LAT = 2;
/** Pile en biais : recul (m) par mètre vers le bord ; un kart qui la touche glisse vers le passage au lieu de s'y coincer. */
const SLANT = 0.54;
/** Pile qui resserre la voie de droite, à hauteur de l'arrière du wagon. */
const PINCH = { s: 1387, lat: 5.95 } as const;

const at = (s: number): number => s / LENGTH;
/** Du deuxième tremplin à la seconde chicane, 70 m sont libres : la Fusée y rend la main (`rocketMayEnd`). */
export const SITE_RAMPS = [
  { t: at(1424), lateral: -2, halfWidth: 2.2, length: 5, height: 0.8, launchUp: 6.5 },
  { t: at(1462), lateral: 2, halfWidth: 2.2, length: 5, height: 0.8, launchUp: 6.5 },
  { t: at(1590), lateral: 0, halfWidth: 2.4, length: 5, height: 0.8, launchUp: 5.5 },
];
/** Turbos étroits : à la pointe d'un obstacle de chaque chicane, et au bout de la voie de droite. */
export const SITE_PADS = [
  { t: at(1287), lateral: 1.4, length: 6, halfWidth: 1.3 },
  { t: at(1392), lateral: 3.1, length: 8, halfWidth: 1.4 },
  { t: at(1558), lateral: -1.4, length: 6, halfWidth: 1.3 },
];
/** Pièces de la voie de droite, à hauteur de roue. */
export const SITE_COINS = [0, 1, 2, 3, 4].map((k) => ({ t: at(1372 + k * 2.6), lateral: 3.1, height: T.COIN_HEIGHT }));
/** Boîte seule au bout de la voie de droite. */
const BOX = { s: 1408, lat: 3.1 } as const;

interface SiteObstacle {
  position: THREE.Vector3;
  radius: number;
  soft: SoftObstacle;
  freeLat?: number;
}
const FAR = 1e5;

const STONE = [0x9a9182, 0xb0a593, 0x857c6e];
const WOOD = [0x6b5644, 0x7c654f, 0x5b4a3c];
const RED = 0xd1392f;
const WHITE = 0xf6f4ee;
const YELLOW = 0xf2b52b;
const DARK = 0x33363b;

/** Pose le chantier : maillage, obstacles, boîte de la voie de droite, retrait en Conjugaison. */
export function buildSite(track: BuiltTrack & Pick<TrackData, 'movingObstacles' | 'setRoadHazards'>, material: THREE.Material): THREE.Mesh {
  const m = new Mass();
  const [o, tan, right] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const P = (s: number, lat: number, y: number): THREE.Vector3 => {
    track.spline.frameAt(s, o, tan, right);
    return o.clone().addScaledVector(right, lat).setY(y);
  };
  const obstacles: SiteObstacle[] = [];
  /** Cylindre de collision ; `free` : côté vers lequel le kart glisse. */
  const solid = (s: number, lat: number, radius: number, free: number, freeLat?: number): void => {
    const position = P(s, lat, 0);
    obstacles.push({ position, radius, soft: { vx: 0, vz: 0, sx: right.x * free, sz: right.z * free }, ...(freeLat === undefined ? {} : { freeLat }) });
  };
  /** Biais en cours : les bords avancent vers les karts. */
  let slant = 0;
  /** Pavé aligné sur la piste, sans dessous. */
  const block = (s0: number, s1: number, l0: number, l1: number, y0: number, y1: number, c: number, top = c): void => {
    const q = (s: number, l: number, y: number): THREE.Vector3 => P(s - slant * Math.abs(l), l, y);
    const back = P(s0 - 5, 0, 0).sub(P(s0, 0, 0));
    const side = P(s0, 1, 0).sub(P(s0, 0, 0));
    m.poly([q(s0, l0, y1), q(s1, l0, y1), q(s1, l1, y1), q(s0, l1, y1)], top, UP);
    m.poly([q(s0, l0, y0), q(s0, l1, y0), q(s0, l1, y1), q(s0, l0, y1)], c, back);
    m.poly([q(s1, l0, y0), q(s1, l1, y0), q(s1, l1, y1), q(s1, l0, y1)], c, back.clone().negate());
    m.poly([q(s0, l0, y0), q(s1, l0, y0), q(s1, l0, y1), q(s0, l0, y1)], c, side.clone().negate());
    m.poly([q(s0, l1, y0), q(s1, l1, y0), q(s1, l1, y1), q(s0, l1, y1)], c, side);
  };
  /** Panneau à chevrons rouges et blancs, face aux karts ; ils pointent vers `dir`. */
  const chevrons = (s: number, l0: number, l1: number, y: number, dir: number): void => {
    block(s, s + 0.12, l0, l1, y, y + 1, WHITE);
    const back = P(s - 5, 0, 0).sub(P(s, 0, 0));
    const F = (l: number, h: number): THREE.Vector3 => P(s - 0.03 - slant * Math.abs(l), l, h);
    const n = Math.max(2, Math.round((l1 - l0) / 0.95));
    const w = (l1 - l0) / n;
    for (let k = 0; k < n; k++) {
      const a = dir > 0 ? l0 + k * w : l1 - k * w;
      const [x0, x1, tip] = [a + dir * 0.05, a + dir * (0.05 + w * 0.45), dir * w * 0.45];
      for (const [ya, yb] of [[y + 0.06, y + 0.5], [y + 0.94, y + 0.5]] as const)
        m.poly([F(x0, ya), F(x1, ya), F(x1 + tip, yb), F(x0 + tip, yb)], RED, back);
    }
    for (const l of [l0 + 0.25, l1 - 0.25]) block(s + 0.02, s + 0.14, l - 0.06, l + 0.06, 0, y, DARK);
  };
  /** Flèche jaune au sol, oblique, qui part vers le passage. */
  const arrow = (s: number, from: number, to: number): void => {
    const y = 0.055;
    const d = Math.sign(to - from);
    const e = to - d * 1.1;
    m.poly([P(s, from - 0.28, y), P(s, from + 0.28, y), P(s + 5, e + 0.28, y), P(s + 5, e - 0.28, y)], YELLOW, UP);
    m.poly([P(s + 4.4, e - 0.95, y), P(s + 5.2, e + 0.95, y), P(s + 7.2, to, y)], YELLOW, UP);
  };
  /** Tas de ballast : cône bosselé à trois couronnes. */
  const heap = (s: number, lat: number, r: number): void => {
    const N = 13;
    const ring = (k: number, j: number): THREE.Vector3 => {
      const a = (j / N) * Math.PI * 2;
      const q = r * [1, 0.66, 0.28][k] * (k ? 1 + 0.09 * Math.sin(j * 2.7 + k + s) : 1);
      const l = lat + q * Math.cos(a);
      return P(s + q * Math.sin(a), Math.sign(l) * Math.min(Math.abs(l), 6.8), [0, 1, 1.8][k] + (k ? 0.1 * Math.sin(j * 1.9 + s) : 0));
    };
    const c = P(s, lat, 0);
    for (let k = 0; k < 2; k++)
      for (let j = 0; j < N; j++) {
        const [a, b, d, e] = [ring(k, j), ring(k, j + 1), ring(k + 1, j + 1), ring(k + 1, j)];
        const out = a.clone().add(b).multiplyScalar(0.5).sub(c).setY(1);
        m.poly([a, b, d], STONE[(j + k) % 3], out);
        m.poly([a, d, e], STONE[(j * 2 + k) % 3], out);
      }
    for (let j = 0; j < N; j++) m.poly([ring(2, j), ring(2, j + 1), P(s, lat, 2.05)], STONE[j % 3], UP);
  };
  /** Pile de traverses : lits croisés, bouts décalés. */
  const pile = (s0: number, s1: number, l0: number, l1: number, layers: number): void => {
    for (let k = 0; k < layers; k++) {
      const n = 4;
      for (let j = 0; j < n; j++) {
        const [a, b] = [j / n + 0.03, (j + 0.92) / n];
        const y = 0.02 + k * 0.32;
        const c = WOOD[(j + k) % 3];
        if (k % 2) block(s0 + 0.1, s1 - 0.1, l0 + (l1 - l0) * a, l0 + (l1 - l0) * b, y, y + 0.3, c, WOOD[1]);
        else block(s0 + (s1 - s0) * a, s0 + (s1 - s0) * b, l0, l1, y, y + 0.3, c, WOOD[1]);
      }
    }
  };

  for (const { kind, s, side } of BLOCKS) {
    const free = -side * FREE_LAT;
    if (kind === 'ballast') {
      const r = T.RAIL_HEAP_RADIUS;
      heap(s, side * (r + TIP), r);
      solid(s, side * (r + TIP), r, -side, free);
      chevrons(s - 4.1, side > 0 ? 1.6 : -5, side > 0 ? 5 : -1.6, 0.5, -side);
    } else {
      const r = T.RAIL_STACK_RADIUS;
      slant = SLANT;
      pile(s - 0.5, s + 1.9, side > 0 ? TIP : -6.75, side > 0 ? 6.75 : -TIP, 4);
      chevrons(s - 0.8, side > 0 ? 0.6 : -4.2, side > 0 ? 4.2 : -0.6, 0.5, -side);
      slant = 0;
      for (let k = 0; k < 4; k++) solid(s + 0.7 - SLANT * (r + TIP + k * 1.4), side * (r + TIP + k * 1.4), r, -side, free);
    }
    arrow(s - 15, side * 1.6, -side * 2.4);
  }

  // --- wagon plat chargé de traverses, sur ses roues ; heurtoir et flèches des deux côtés
  const { s0, s1, half } = WAGON;
  block(s0 + 0.8, s1 - 0.1, -half + 0.05, half - 0.05, 0.62, 0.9, 0x3f7a86, 0x8a7154);
  for (const s of [s0 + 2.6, s0 + 4.6, s1 - 4.2, s1 - 2.2])
    for (const d of [-1, 1]) {
      const wheel = Array.from({ length: 10 }, (_, k) => P(s + 0.42 * Math.cos((k * Math.PI) / 5), d * (GAUGE + 0.12), 0.45 + 0.42 * Math.sin((k * Math.PI) / 5)));
      m.poly(wheel, DARK, P(s, d, 0).sub(P(s, 0, 0)));
    }
  for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) block(s0 + 2 + k * 4.7, s0 + 6.2 + k * 4.7, -1.05 + j * 0.74, -0.43 + j * 0.74, 0.92, 1.24 + 0.3 * ((k + j) % 2), WOOD[(k + j) % 3], WOOD[1]);
  for (const l of [-1.15, 1.03]) for (const s of [s0 + 1, s1 - 0.4]) block(s, s + 0.12, l, l + 0.12, 0.9, 1.9, YELLOW);
  chevrons(s0, 0.05, half, 0.55, 1);
  chevrons(s0, -half, -0.05, 0.55, -1);
  arrow(s0 - 13, 0.7, 3.3);
  arrow(s0 - 13, -0.7, -3.3);
  const n = Math.ceil((s1 - s0 - 2 * half) / 2);
  for (let k = 0; k <= n; k++) solid(s0 + half + (k * (s1 - s0 - 2 * half)) / n, 0, half, k % 2 ? 1 : -1, WAGON.free);
  // resserrement de droite
  pile(PINCH.s - 0.95, PINCH.s + 0.95, PINCH.lat - T.RAIL_PINCH_RADIUS, PINCH.lat + 0.85, 4);
  chevrons(PINCH.s - 1.3, PINCH.lat - T.RAIL_PINCH_RADIUS, PINCH.lat + 0.85, 0.45, -1);
  solid(PINCH.s, PINCH.lat, T.RAIL_PINCH_RADIUS, -1);

  track.itemBoxes?.push(P(BOX.s, BOX.lat, 1));

  const mesh = new THREE.Mesh(m.build(), material);
  mesh.name = 'caventou:chantier:obstacles';
  mesh.castShadow = mesh.receiveShadow = true;
  const spots = obstacles.map((q) => q.position.clone());
  track.movingObstacles = obstacles;
  track.setRoadHazards = (on) => {
    mesh.visible = on;
    obstacles.forEach((q, i) => (on ? q.position.copy(spots[i]) : q.position.set(FAR, 0, FAR)));
  };
  return mesh;
}
