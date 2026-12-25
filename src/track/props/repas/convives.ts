/**
 * Repas présidentiel — les convives : bustes géants caricaturés, assis autour de la table en U (décor non
 * jouable). Même style « grosse tête » que les pilotes : la tête vient de `render/characters/head.ts`
 * (crâne déformé + cheveux + visage peint par `paintFace`) ; le buste est propre au banquet (épaules, bras
 * posés sur la nappe, col et cravate).
 *
 * Convives (traits publics, caricature bon enfant, aucun drapeau ni symbole) :
 *  - l'hôte (modèle de Macron existant : `DRIVER_SPECS.macron` + `FACE_SPECS.macron`) en bout de table, lève
 *    sa flûte de temps en temps ;
 *  - Donald Trump : mèche blonde, teint orangé, cravate rouge interminable qui traîne sur la nappe, pouce levé ;
 *  - Vladimir Poutine : regard froid, fait glisser son verre d'eau vers son voisin… puis le reprend ;
 *  - Kim Jong-un : coupe caractéristique, costume Mao sombre, applaudit ;
 *  - Olaf Scholz : crâne dégarni, sourire en coin, costume sombre, lève sa grosse chope (« Prost ! ») ;
 *  - Xi Jinping, Giorgia Meloni, Javier Milei : convives secondaires (tête qui suit la course).
 *
 * Tous tournent lentement la tête vers le kart de tête (lu dans l'état de debug `__game.racers`, rang 1),
 * à défaut vers la caméra, à défaut droit devant.
 *
 * Rendu : **un seul draw call** — un `SkinnedMesh` (un os par tête, par bras animé, par verre glissé),
 * vertex colors + un atlas des visages (une case par convive + une case blanche pour le reste du corps).
 * L'atlas est copié dans une `DataTexture` (pas de canvas : le miroir générique ne doit pas l'inverser).
 * Zéro allocation dans `update` / `onBeforeRender`.
 *
 * Variante « Le dessert » (`buildConvives(true)`) : les mêmes convives, traités exactement de la même façon — serviette au cou,
 * moustache de crème, cuillère prête, un regard gourmand vers la pièce montée de temps en temps ; la flûte devient une cuillère de
 * crème, la chope une coupe glacée, le verre d'eau une crème renversée. Ni remarque ni portion différente selon la personne.
 */
import * as THREE from 'three';
import { PartBuilder, characterGradient } from '../../../render/characters/builder';
import type { DriverSpec } from '../../../render/characters/driver';
import { buildDriverHead, facePoint, headPoint } from '../../../render/characters/head';
import { FACE_EXPRESSIONS, FACE_FRAME, faceSpecFor, paintFace, type FaceCtx, type FaceSpec, type HeadShape } from '../../../render/characters/faces';
import { DRIVER_SPECS } from '../../../render/characters/drivers';
import { REP } from './kit';
import { SWEET } from './dessertDishes';
import { CAKE_SITE } from './dessertSite';
import { REPAS } from './layout';

/** Échelle des bustes (unités de pilote → mètres de jeu). */
export const CONVIVE_SCALE = 34;
/** Recul du buste derrière le bord de la table (m). */
const SEAT_BACK = 4.8;
/** Pivot du cou (unités pilote, au-dessus de la nappe). */
const NECK = 0.55;
/** Débattement de la tête (rad) et vitesse de suivi (1/s). */
const HEAD_YAW_MAX = 1.1;
const HEAD_PITCH_MAX = 0.32;
const HEAD_FOLLOW = 1.4;

const WHITE = 0xf6f6f6;
const DARK = 0x1a1a1f;

type Anim = 'host' | 'thumb' | 'slide' | 'clap' | 'prost' | 'none';

interface ConviveDef {
  id: string;
  name: string;
  /** Position du siège (x, z, monde) et cap (rad, direction regardée). */
  x: number;
  z: number;
  yaw: number;
  face: FaceSpec;
  spec: DriverSpec;
  suit: number;
  shirt: number;
  collar: 'tie' | 'mao' | 'blouse';
  tie?: number;
  /** Carrure. */
  build?: number;
  anim: Anim;
  /** Accessoires du buste (repère buste, unités pilote) — os du buste. */
  extra?: (b: PartBuilder) => void;
}

const S = (w: number, h: number, d: number, jaw: number, chin: number, cheek: number, crown: number): HeadShape => ({ w, h, d, jaw, chin, cheek, crown });
const NOSE = { w: 1, l: 1, p: 1 };

const TRUMP_SHAPE = S(1.08, 1.0, 1.0, 0.95, 0.98, 0.08, 0.95);
const KIM_SHAPE = S(1.16, 0.97, 1.05, 1.02, 0.94, 0.12, 1.0);
const MILEI_SHAPE = S(0.98, 1.05, 0.98, 0.85, 1.04, 0.06, 0.95);

/** Mèche blonde balayée vers l'avant (repère tête). */
function trumpSwoop(b: PartBuilder): void {
  const c = 0xf2cf6a;
  const p = headPoint(TRUMP_SHAPE, 0.05, 0.78, 0.55, new THREE.Vector3(), 0.1);
  b.add(new THREE.SphereGeometry(0.16, 9, 6), c, p.x, p.y, p.z + 0.02, -0.5, 0, -0.35, 1.9, 0.5, 1.1);
  const q = headPoint(TRUMP_SHAPE, 0.55, 0.65, 0.35, new THREE.Vector3(), 0.08);
  b.add(new THREE.SphereGeometry(0.12, 8, 5), c, q.x, q.y, q.z, -0.3, 0.4, -0.2, 1.3, 0.55, 1.2);
  const r = headPoint(TRUMP_SHAPE, -0.5, 0.62, 0.2, new THREE.Vector3(), 0.08);
  b.add(new THREE.SphereGeometry(0.12, 8, 5), c, r.x, r.y, r.z, 0, -0.3, 0.2, 1.2, 0.6, 1.3);
}

/** Dessus de crâne noir et plat, côtés rasés (repère tête). */
function kimTop(b: PartBuilder): void {
  const p = headPoint(KIM_SHAPE, 0, 0.93, 0.15, new THREE.Vector3(), 0.04);
  b.add(new THREE.SphereGeometry(0.2, 10, 6), 0x15151a, p.x, p.y - 0.01, p.z, -0.15, 0, 0, 1.75, 0.55, 1.85);
  const f = headPoint(KIM_SHAPE, 0, 0.78, 0.6, new THREE.Vector3(), 0.06);
  b.add(new THREE.SphereGeometry(0.13, 8, 5), 0x15151a, f.x, f.y, f.z, -0.6, 0, 0, 2.2, 0.45, 0.9);
}

/** Crinière en bataille et favoris (repère tête). */
function mileiMane(b: PartBuilder): void {
  const c = 0x5a3a24;
  const v = new THREE.Vector3();
  const tufts: Array<[number, number, number, number]> = [
    [-0.75, 0.55, 0.1, 0.17],
    [0.75, 0.55, 0.1, 0.17],
    [-0.4, 0.88, -0.2, 0.16],
    [0.4, 0.88, -0.2, 0.16],
    [0, 0.8, -0.6, 0.18],
    [-0.85, 0.1, -0.35, 0.15],
    [0.85, 0.1, -0.35, 0.15],
    [0, 0.97, 0.2, 0.15],
  ];
  for (const [x, y, z, r] of tufts) {
    headPoint(MILEI_SHAPE, x, y, z, v, 0.12);
    b.add(new THREE.SphereGeometry(r, 7, 5), c, v.x, v.y, v.z, x * 0.6, z, y * 0.3, 1.1, 0.9, 1.1);
  }
  for (const sx of [-1, 1]) {
    headPoint(MILEI_SHAPE, sx * 0.97, -0.15, 0.25, v, 0.03);
    b.add(new THREE.SphereGeometry(0.06, 6, 4), c, v.x, v.y, v.z, 0, 0, 0, 0.6, 2.4, 1.2); // favoris
  }
}

const E = REPAS.tableHalf + SEAT_BACK;
const N = REPAS.baseZ0 - SEAT_BACK;
const FACE_E = -Math.PI / 2; // côté est : regarde vers −x
const FACE_W = Math.PI / 2;

export const CONVIVES: ReadonlyArray<ConviveDef> = [
  {
    id: 'macron',
    name: 'L\u2019hôte',
    x: 0,
    z: N,
    yaw: 0,
    face: faceSpecFor('macron'),
    spec: DRIVER_SPECS.macron,
    suit: 0x1c2a48,
    shirt: WHITE,
    collar: 'tie',
    tie: DRIVER_SPECS.macron.tie,
    anim: 'host',
  },
  {
    id: 'trump',
    name: 'Donald Trump',
    x: E,
    z: -60,
    yaw: FACE_E,
    face: {
      skin: 0xf2a864, shape: TRUMP_SHAPE,
      eyeColor: 0x5e7f9a, eyeSize: 0.82, eyeGap: 0.33, eyeShape: 'hooded',
      browColor: 0xe2c27a, browThick: 0.04, browTilt: 0.02, browFrown: 0.35,
      mouth: 'orator', mouthW: 0.85, lip: 0xc97a5e, nose: { w: 1.05, l: 1, p: 1 }, ears: 1.0,
      lines: { forehead: 0.4, bags: 0.4 }, blush: 0.12,
    },
    spec: { hair: 0xf2cf6a, hairStyle: 'swept', shirt: WHITE, collar: 'tie', tie: 0xd0202c, headAccessory: trumpSwoop },
    suit: 0x1d2a4a,
    shirt: WHITE,
    collar: 'tie',
    tie: 0xd0202c,
    build: 1.15,
    anim: 'thumb',
    extra: (b) => {
      // La cravate interminable : descend du col, passe le bord de la table et traîne sur la nappe.
      b.box(0xd0202c, 0.07, 0.4, 0.02, 0, 0.2, 0.145);
      b.box(0xd0202c, 0.07, 0.02, 0.62, 0, 0.012, 0.42);
      b.add(new THREE.ConeGeometry(0.05, 0.08, 4), 0xd0202c, 0, 0.012, 0.76, Math.PI / 2, Math.PI / 4, 0, 1, 1, 0.3);
    },
  },
  {
    id: 'putin',
    name: 'Vladimir Poutine',
    x: E,
    z: 60,
    yaw: FACE_E,
    face: {
      skin: 0xf1d0b8, shape: S(0.95, 1.02, 0.97, 0.78, 1.0, 0.1, 0.92),
      eyeColor: 0x6d8fb0, eyeSize: 0.88, eyeGap: 0.32, eyeShape: 'hooded',
      browColor: 0xb89a78, browThick: 0.025, browTilt: -0.02, browFrown: 0.3,
      mouth: 'firm', mouthW: 0.82, lip: 0xb8706a, nose: NOSE, ears: 0.95,
      lines: { bags: 0.3, forehead: 0.2 }, blush: 0.05,
    },
    spec: { hair: 0xb39a7a, hairStyle: 'receding', shirt: WHITE, collar: 'tie', tie: 0x5a1a2a },
    suit: 0x2a2c33,
    shirt: WHITE,
    collar: 'tie',
    tie: 0x5a1a2a,
    build: 0.92,
    anim: 'slide',
  },
  {
    id: 'kim',
    name: 'Kim Jong-un',
    x: -E,
    z: 60,
    yaw: FACE_W,
    face: {
      skin: 0xf2d2b0, shape: KIM_SHAPE,
      eyeColor: 0x2a1a10, eyeSize: 0.88, eyeGap: 0.34, eyeShape: 'smiling',
      browColor: 0x15151a, browThick: 0.045, browTilt: 0.04, browFrown: 0,
      mouth: 'smile', mouthW: 0.95, lip: 0xc0706a, nose: { w: 1.1, l: 0.9, p: 0.9 }, ears: 1.05,
      lines: { smile: 0.3 }, blush: 0.22,
    },
    spec: { hair: 0x15151a, hairStyle: 'shaved', shirt: 0x2b2b30, collar: 'mao', headAccessory: kimTop },
    suit: 0x2b2b30,
    shirt: 0x2b2b30,
    collar: 'mao',
    build: 1.2,
    anim: 'clap',
  },
  {
    id: 'scholz',
    name: 'Olaf Scholz',
    x: -E,
    z: -60,
    yaw: FACE_W, // en face de Trump
    face: {
      skin: 0xf3cfb4, shape: S(1.0, 1.0, 0.98, 0.9, 1.0, 0.06, 0.92),
      eyeColor: 0x5a6f80, eyeSize: 0.9, eyeGap: 0.33, eyeShape: 'smiling',
      browColor: 0x8a8378, browThick: 0.026, browTilt: 0.03, browFrown: 0,
      mouth: 'smirk', mouthW: 0.9, lip: 0xbf7a70, nose: NOSE, ears: 1.05,
      lines: { crow: 0.45, smile: 0.25 }, blush: 0.14,
    },
    spec: { hair: 0xa8a29a, hairStyle: 'receding', shirt: WHITE, collar: 'tie', tie: 0x5c6f86 },
    suit: 0x2b2f38,
    shirt: WHITE,
    collar: 'tie',
    tie: 0x5c6f86,
    anim: 'prost',
  },
  {
    id: 'xi',
    name: 'Xi Jinping',
    x: E,
    z: 170,
    yaw: FACE_E,
    face: {
      skin: 0xf1d2b3, shape: S(1.08, 1.0, 1.0, 0.95, 0.98, 0.1, 0.95),
      eyeColor: 0x2a1a10, eyeSize: 0.85, eyeGap: 0.34, eyeShape: 'almond',
      browColor: 0x1a1a1a, browThick: 0.035, browTilt: 0.05, browFrown: 0,
      mouth: 'smile', mouthW: 0.9, lip: 0xc0786c, nose: NOSE, ears: 1.0,
      lines: { smile: 0.2 }, blush: 0.12,
    },
    spec: { hair: 0x1a1a1a, hairStyle: 'sweptFlat', shirt: WHITE, collar: 'tie', tie: 0xb02a2a },
    suit: 0x23262e,
    shirt: WHITE,
    collar: 'tie',
    tie: 0xb02a2a,
    build: 1.05,
    anim: 'none',
  },
  {
    id: 'meloni',
    name: 'Giorgia Meloni',
    x: 72,
    z: N,
    yaw: 0,
    face: {
      skin: 0xf2cfb2, shape: S(0.95, 1.0, 0.97, 0.82, 1.0, 0.07, 0.95),
      eyeColor: 0x5a86a8, eyeSize: 1.08, eyeGap: 0.34, eyeShape: 'almond',
      browColor: 0x8a6a40, browThick: 0.03, browTilt: 0.08, browFrown: 0,
      mouth: 'grin', mouthW: 1.0, lip: 0xc8636a, nose: { w: 0.95, l: 0.95, p: 1 }, ears: 0.9,
      lines: { smile: 0.4 }, blush: 0.2,
    },
    spec: { hair: 0xe2c27a, hairStyle: 'long', shirt: WHITE, collar: 'blouse' },
    suit: 0x1f2f4f,
    shirt: WHITE,
    collar: 'blouse',
    build: 0.9,
    anim: 'none',
  },
  {
    id: 'milei',
    name: 'Javier Milei',
    x: -E,
    z: 170,
    yaw: FACE_W,
    face: {
      skin: 0xf0c9a8, shape: MILEI_SHAPE,
      eyeColor: 0x4a3020, eyeSize: 0.95, eyeGap: 0.33, eyeShape: 'round',
      browColor: 0x3a2618, browThick: 0.045, browTilt: 0.1, browFrown: 0.4,
      mouth: 'orator', mouthW: 0.95, lip: 0xb8625c, nose: { w: 1, l: 1.08, p: 1.05 }, ears: 1.0,
      lines: { forehead: 0.3 }, blush: 0.1,
    },
    spec: { hair: 0x5a3a24, hairStyle: 'tousled', shirt: WHITE, collar: 'tie', tie: 0x2c2c2c, headAccessory: mileiMane },
    suit: 0x262626,
    shirt: WHITE,
    collar: 'tie',
    tie: 0x2c2c2c,
    anim: 'none',
  },
];

// ───────────────────────────── Construction ─────────────────────────────

/** Buste (repère buste : origine au bord de la nappe sous le convive, +Z vers la table, unités pilote). */
function buildBust(b: PartBuilder, d: ConviveDef, skin: number): void {
  const w = d.build ?? 1;
  // Torse + épaules
  b.add(new THREE.CapsuleGeometry(0.23, 0.2, 3, 10), d.suit, 0, 0.16, -0.06, 0, 0, 0, 1.15 * w, 1, 0.8);
  for (const sx of [-1, 1]) b.sphere(d.suit, 0.12, sx * 0.25 * w, 0.4, -0.06, 1, 0.8, 1, 8, 5);
  // Col / tenue
  switch (d.collar) {
    case 'tie':
      b.add(new THREE.ConeGeometry(0.1, 0.26, 3), d.shirt, 0, 0.42, 0.115, Math.PI, 0, 0, 1, 1, 0.3);
      b.box(d.tie ?? DARK, 0.05, 0.24, 0.02, 0, 0.34, 0.135);
      for (const sx of [-1, 1]) b.box(d.suit, 0.05, 0.26, 0.02, sx * 0.075, 0.38, 0.12, 0, 0, sx * 0.35); // revers
      break;
    case 'mao':
      b.cyl(d.suit, 0.1, 0.12, 0.08, 8, 0, 0.5, -0.02);
      for (let i = 0; i < 4; i++) b.sphere(DARK, 0.018, 0, 0.44 - i * 0.09, 0.135, 1, 1, 1, 4, 3);
      for (const sx of [-1, 1]) b.box(DARK, 0.09, 0.02, 0.02, sx * 0.13, 0.3, 0.125); // poches
      break;
    case 'blouse':
      b.cyl(d.shirt, 0.1, 0.12, 0.06, 8, 0, 0.5, -0.02);
      b.add(new THREE.ConeGeometry(0.1, 0.2, 3), d.shirt, 0, 0.43, 0.11, Math.PI, 0, 0, 1, 1, 0.3);
      break;
  }
  // Cou
  b.cyl(skin, 0.075, 0.085, 0.12, 6, 0, NECK - 0.03, -0.04);
}

/** Bras posé sur la table (repère buste), côté sx (−1 gauche du convive, +1 droite). */
function restingArm(b: PartBuilder, d: ConviveDef, sx: number, skin: number): void {
  const w = d.build ?? 1;
  b.limb(d.suit, 0.07, sx * 0.27 * w, 0.38, -0.05, sx * 0.31, 0.06, 0.22, 6);
  b.limb(d.suit, 0.065, sx * 0.31, 0.06, 0.22, sx * 0.16, 0.05, 0.44, 6);
  b.sphere(WHITE, 0.055, sx * 0.17, 0.05, 0.43, 1, 1, 1, 6, 4); // manchette
  b.sphere(skin, 0.068, sx * 0.14, 0.05, 0.5, 1.1, 0.7, 1.2, 7, 5);
}

/** Bras levé tenant un objet (repère buste ; os à l'épaule). L'objet est posé par `held`. */
function raisedArm(b: PartBuilder, d: ConviveDef, sx: number, skin: number, held: (b: PartBuilder, hx: number, hy: number, hz: number) => void): void {
  const w = d.build ?? 1;
  const sh: [number, number, number] = [sx * 0.27 * w, 0.38, -0.05];
  const el: [number, number, number] = [sx * 0.34, 0.12, 0.2];
  const ha: [number, number, number] = [sx * 0.26, 0.28, 0.38];
  b.limb(d.suit, 0.07, sh[0], sh[1], sh[2], el[0], el[1], el[2], 6);
  b.limb(d.suit, 0.065, el[0], el[1], el[2], ha[0], ha[1], ha[2], 6);
  b.sphere(skin, 0.07, ha[0], ha[1], ha[2] + 0.03, 1, 1, 1, 7, 5);
  held(b, ha[0], ha[1], ha[2] + 0.03);
}

/** Pouce levé (Trump). */
function thumbUp(b: PartBuilder, hx: number, hy: number, hz: number, skin: number): void {
  b.add(new THREE.CapsuleGeometry(0.022, 0.07, 2, 6), skin, hx, hy + 0.1, hz + 0.01, 0, 0, 0);
}

/** Flûte de champagne tenue (hôte). */
function heldFlute(b: PartBuilder, hx: number, hy: number, hz: number): void {
  b.cyl(REP.glass, 0.035, 0.04, 0.005, 8, hx, hy - 0.08, hz);
  b.cyl(REP.glass, 0.006, 0.006, 0.08, 5, hx, hy - 0.04, hz);
  b.cyl(REP.glass, 0.034, 0.014, 0.16, 8, hx, hy + 0.08, hz);
  b.cyl(REP.champagne, 0.028, 0.012, 0.11, 8, hx, hy + 0.06, hz);
}

/** Grosse chope de bière débordante de mousse (Olaf), sans marque. */
function heldMug(b: PartBuilder, hx: number, hy: number, hz: number, sx: number): void {
  const cx = hx - sx * 0.02;
  const cz = hz + 0.04;
  b.cyl(REP.glass, 0.085, 0.08, 0.24, 10, cx, hy + 0.08, cz); // verre épais
  b.cyl(0xe8a52c, 0.074, 0.07, 0.2, 10, cx, hy + 0.07, cz); // bière dorée
  // Mousse débordante
  b.cyl(0xfffaf0, 0.09, 0.09, 0.04, 10, cx, hy + 0.21, cz);
  b.sphere(0xfffaf0, 0.09, cx, hy + 0.235, cz, 1, 0.55, 1, 9, 5);
  for (const [dx, dz, dy] of [
    [0.08, 0.02, -0.03],
    [-0.06, 0.06, -0.05],
    [0.02, -0.08, -0.02],
  ] as const) {
    b.sphere(0xfffaf0, 0.032, cx + dx, hy + 0.2 + dy, cz + dz, 0.9, 1.4, 0.9, 6, 4);
  }
  // Anse
  b.add(new THREE.TorusGeometry(0.06, 0.016, 4, 8, Math.PI), REP.glass, cx + sx * 0.085, hy + 0.08, cz, 0, 0, -sx * Math.PI / 2);
}

// ── Le dessert : mêmes accessoires pour tous ──

/** Grande serviette nouée autour du cou (repère buste). */
function bib(b: PartBuilder): void {
  b.box(SWEET.pink, 0.3, 0.14, 0.02, 0, 0.42, 0.155, -0.1);
  b.add(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 14), SWEET.pink, 0, 0.35, 0.162, Math.PI / 2 - 0.1);
  b.box(SWEET.cream, 0.25, 0.13, 0.02, 0, 0.42, 0.162, -0.1);
  b.add(new THREE.CylinderGeometry(0.125, 0.125, 0.02, 14), SWEET.cream, 0, 0.35, 0.169, Math.PI / 2 - 0.1);
  b.add(new THREE.ConeGeometry(0.045, 0.075, 6), SWEET.berry, 0, 0.345, 0.182, Math.PI - 0.1, 0, 0, 1, 1, 0.3); // fraise brodée
  b.box(SWEET.leaf, 0.05, 0.016, 0.012, 0, 0.386, 0.184);
  b.add(new THREE.CylinderGeometry(0.115, 0.135, 0.07, 10, 1, true), SWEET.cream, 0, 0.5, -0.02);
  for (const s of [-1, 1]) b.add(new THREE.ConeGeometry(0.05, 0.17, 4), SWEET.cream, s * 0.14, 0.55, -0.12, 0, 0, -s * 0.95, 1, 1, 0.45); // nœud
}

/** Cuillère tenue droite, crème dans le cuilleron. */
function spoon(b: PartBuilder, x: number, y: number, z: number, cream: boolean): void {
  b.cyl(REP.silver, 0.012, 0.016, 0.26, 6, x, y + 0.13, z);
  b.sphere(REP.silver, 0.055, x, y + 0.3, z, 0.85, 1.25, 0.4, 8, 5);
  if (cream) b.sphere(SWEET.cream, 0.05, x, y + 0.33, z + 0.015, 1, 1.1, 0.8, 7, 5);
}

/** Moustache de crème, posée sur la lèvre (repère tête). */
function creamMoustache(b: PartBuilder, shape: HeadShape): void {
  const v = new THREE.Vector3();
  for (const s of [-1, 1]) {
    facePoint(shape, s * 0.1, -0.3, v, 0.03);
    b.add(new THREE.SphereGeometry(0.042, 8, 5), SWEET.cream, v.x, v.y, v.z, 0, 0, -s * 0.2, 1.35, 0.8, 0.8);
    facePoint(shape, s * 0.24, -0.27, v, 0.02);
    b.add(new THREE.SphereGeometry(0.03, 7, 4), SWEET.cream, v.x, v.y, v.z, 0, 0, s * 0.5, 1.4, 0.8, 0.8);
  }
}

/** Coupe glacée levée (à la place de la chope). */
function heldSundae(b: PartBuilder, hx: number, hy: number, hz: number): void {
  b.cyl(REP.glass, 0.07, 0.03, 0.12, 10, hx, hy + 0.1, hz + 0.03);
  for (const [dx, c] of [[-0.035, SWEET.pinkPale], [0.035, SWEET.pistachio]] as const) b.sphere(c, 0.05, hx + dx, hy + 0.19, hz + 0.03);
  b.sphere(SWEET.cream, 0.045, hx, hy + 0.25, hz + 0.03);
  b.sphere(SWEET.berry, 0.02, hx, hy + 0.3, hz + 0.03, 1, 1, 1, 6, 4);
}

/** Crème renversée au caramel : elle glisse vers le voisin, puis revient. */
function flan(b: PartBuilder): void {
  b.cyl(REP.porcelain, 0.1, 0.085, 0.015, 12, 0, 0.008, 0);
  b.cyl(SWEET.custard, 0.055, 0.075, 0.09, 12, 0, 0.06, 0);
  b.cyl(SWEET.caramel, 0.057, 0.06, 0.02, 12, 0, 0.112, 0);
}

/** Verre d'eau (Poutine) — os propre : il glisse. Repère buste. */
function waterGlass(b: PartBuilder): void {
  b.cyl(REP.glass, 0.055, 0.045, 0.16, 8, 0, 0.08, 0);
  b.cyl(REP.water, 0.048, 0.04, 0.11, 8, 0, 0.06, 0);
}

/** Chaise à haut dossier derrière le convive (repère buste). */
function chair(b: PartBuilder): void {
  b.box(REP.chairGold, 0.66, 1.1, 0.06, 0, 0.15, -0.36);
  b.box(REP.chairRed, 0.54, 0.92, 0.065, 0, 0.17, -0.355);
  b.sphere(REP.chairGold, 0.05, -0.33, 0.72, -0.36, 1, 1, 1, 6, 4);
  b.sphere(REP.chairGold, 0.05, 0.33, 0.72, -0.36, 1, 1, 1, 6, 4);
  b.add(new THREE.ConeGeometry(0.08, 0.1, 6), REP.chairGold, 0, 0.75, -0.36);
}

// ───────────────────────────── Atlas des visages ─────────────────────────────

const CELL = FACE_FRAME;
const NCELL = CONVIVES.length + 1; // + case blanche

/** Atlas peint (navigateur) copié dans une DataTexture ; repli : 1 pixel blanc (Node). */
function buildAtlas(): { texture: THREE.Texture; painted: boolean } {
  const canvas = typeof document !== 'undefined' && typeof document.createElement === 'function' ? document.createElement('canvas') : null;
  const ctx = canvas?.getContext('2d') ?? null;
  if (canvas && ctx) {
    canvas.width = CELL * NCELL;
    canvas.height = CELL;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    CONVIVES.forEach((c, i) => paintFace(ctx as unknown as FaceCtx, c.face, 'neutral', i * CELL, CELL));
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    // DataTexture : la ligne 0 est en bas (v = 0) → on retourne les lignes du canvas.
    const W = canvas.width;
    const H = canvas.height;
    const data = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) data.set(img.data.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    t.name = 'repas-faces';
    return { texture: t, painted: true };
  }
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true;
  return { texture: t, painted: false };
}

// ───────────────────────────── Os et animation ─────────────────────────────

interface BoneRig {
  bone: THREE.Bone;
  kind: 'head' | 'arm' | 'armL' | 'armR' | 'glass';
  conv: number;
  rest: THREE.Vector3;
}

export interface Convives {
  mesh: THREE.SkinnedMesh;
  /** Noms des convives (ordre de `CONVIVES`). */
  names: string[];
  /** Lacet courant de chaque tête (rad, relatif au cap du buste). */
  headYaw: Float32Array;
  /** Cible courante du regard (repère du décor). */
  target: THREE.Vector3;
  triangles: number;
  update(dt: number, time: number): void;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _qa = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _t = new THREE.Vector3();

/** Ajoute à `geo` (position/normal/color[/uv]) les attributs uv, skinIndex, skinWeight. */
function finalize(geo: THREE.BufferGeometry, bone: number, uvU: number, uvV: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.getAttribute('position').count;
  if (!g.getAttribute('uv')) {
    const uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      uv[i * 2] = uvU;
      uv[i * 2 + 1] = uvV;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  if (!g.getAttribute('color')) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  const si = new Uint16Array(n * 4);
  const sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    si[i * 4] = bone;
    sw[i * 4] = 1;
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return g;
}

/**
 * Construit les convives (1 SkinnedMesh). Au rendu (`onBeforeRender`), la cible du regard est le kart de tête
 * (`__game.racers`, rang 1) ou, à défaut, la caméra ; `update` fait pivoter les os (têtes, bras, verre).
 */
export function buildConvives(dessert = false): Convives {
  const k = CONVIVE_SCALE;
  const atlas = buildAtlas();
  const whiteU = (NCELL - 0.5) / NCELL;
  const parts: THREE.BufferGeometry[] = [];
  const bones: THREE.Bone[] = [];
  const rigs: BoneRig[] = [];
  const root = new THREE.Bone();
  root.name = 'convives-root';
  bones.push(root);
  const addBone = (conv: number, kind: BoneRig['kind'], x: number, y: number, z: number): number => {
    const b = new THREE.Bone();
    b.name = `${CONVIVES[conv].id}-${kind}`;
    b.position.set(x, y, z);
    root.add(b);
    bones.push(b);
    rigs.push({ bone: b, kind, conv, rest: new THREE.Vector3(x, y, z) });
    return bones.length - 1;
  };
  let triangles = 0;
  const push = (g: THREE.BufferGeometry, m: THREE.Matrix4, bone: number, u = whiteU, v = 0.5): void => {
    g.applyMatrix4(m);
    const f = finalize(g, bone, u, v);
    triangles += f.getAttribute('position').count / 3;
    parts.push(f);
  };

  CONVIVES.forEach((c, ci) => {
    const skin = c.face.skin;
    _q.setFromAxisAngle(_t.set(0, 1, 0), c.yaw);
    const bust = new THREE.Matrix4().compose(_p.set(c.x, 0, c.z), _q, _s.set(k, k, k));
    const local = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(bust);

    // Buste + chaise (os racine : immobile)
    const body = new PartBuilder();
    buildBust(body, c, skin);
    chair(body);
    c.extra?.(body);
    if (dessert) {
      bib(body);
      if (c.anim !== 'clap') spoon(body, -0.14, 0.06, 0.52, false);
    }
    const animArms = c.anim === 'thumb' || c.anim === 'prost' || c.anim === 'host';
    if (c.anim === 'clap') {
      // bras : partie haute fixe, avant-bras sur des os aux coudes
      const w = c.build ?? 1;
      for (const sx of [-1, 1]) body.limb(c.suit, 0.07, sx * 0.27 * w, 0.38, -0.05, sx * 0.31, 0.06, 0.22, 6);
    } else {
      restingArm(body, c, -1, skin);
      if (!animArms) restingArm(body, c, 1, skin);
    }
    push(body.build(), bust, 0);

    // Tête (crâne/cheveux en vertex colors + visage dans la case de l'atlas)
    const hg = buildDriverHead(c.spec, c.face);
    const neck = new THREE.Matrix4().makeTranslation(0, NECK, -0.04);
    const headM = new THREE.Matrix4().multiplyMatrices(bust, neck);
    const pivot = local(0, NECK, -0.04);
    const hb = addBone(ci, 'head', pivot.x, pivot.y, pivot.z);
    push(hg.head, headM, hb);
    if (dessert) {
      const cream = new PartBuilder();
      creamMoustache(cream, c.face.shape);
      push(cream.build(), headM, hb);
    }
    {
      const face = hg.face.index ? hg.face.toNonIndexed() : hg.face;
      const uv = face.getAttribute('uv') as THREE.BufferAttribute;
      const nF = FACE_EXPRESSIONS.length;
      for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * nF + ci) / NCELL);
      if (!atlas.painted) {
        const col = new THREE.Color(skin);
        const arr = new Float32Array(uv.count * 3);
        for (let i = 0; i < uv.count; i++) arr.set([col.r, col.g, col.b], i * 3);
        face.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      }
      push(face, headM, hb);
    }

    // Parties animées
    const w = c.build ?? 1;
    if (animArms) {
      const sh = local(0.27 * w, 0.38, -0.05);
      const ab = addBone(ci, 'arm', sh.x, sh.y, sh.z);
      const arm = new PartBuilder();
      raisedArm(arm, c, 1, skin, (b, hx, hy, hz) => {
        if (c.anim === 'thumb') thumbUp(b, hx, hy, hz, skin);
        else if (dessert && c.anim === 'prost') heldSundae(b, hx, hy, hz);
        else if (dessert) spoon(b, hx, hy, hz, true);
        else if (c.anim === 'prost') heldMug(b, hx, hy, hz, 1);
        else heldFlute(b, hx, hy, hz);
      });
      push(arm.build(), bust, ab);
    }
    if (c.anim === 'clap') {
      for (const sx of [-1, 1]) {
        const el = local(sx * 0.31, 0.06, 0.22);
        const ab = addBone(ci, sx < 0 ? 'armL' : 'armR', el.x, el.y, el.z);
        const fa = new PartBuilder();
        fa.limb(c.suit, 0.065, sx * 0.31, 0.06, 0.22, sx * 0.12, 0.1, 0.44, 6);
        fa.sphere(WHITE, 0.055, sx * 0.13, 0.1, 0.43, 1, 1, 1, 6, 4);
        fa.sphere(skin, 0.07, sx * 0.09, 0.11, 0.49, 0.6, 1.2, 1.1, 7, 5);
        if (dessert && sx > 0) spoon(fa, 0.1, 0.12, 0.51, false);
        push(fa.build(), bust, ab);
      }
    }
    if (c.anim === 'slide') {
      const gp = local(0.32, 0, 0.62);
      const gb = addBone(ci, 'glass', gp.x, gp.y, gp.z);
      const gl = new PartBuilder();
      if (dessert) flan(gl);
      else waterGlass(gl);
      _m.compose(gp, _q, _s.set(k, k, k));
      push(gl.build(), _m, gb);
    }
  });

  // Fusion (attributs identiques) → une géométrie skinnée
  const geo = mergeSkinned(parts);
  const mat = new THREE.MeshToonMaterial({ map: atlas.texture, vertexColors: true, gradientMap: characterGradient() });
  mat.name = 'repas-convives';
  const mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.name = 'repasConvives';
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.bankAware = true;
  mesh.add(root);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));

  // ── Regard : kart de tête (debug `__game.racers`), sinon caméra, sinon droit devant ──
  const target = new THREE.Vector3(0, 0, 0);
  let hasTarget = false;
  type Racer = { rank: number; kart: { position: THREE.Vector3 } };
  const g = globalThis as unknown as { __game?: { racers?: ReadonlyArray<Racer> } };
  mesh.onBeforeRender = (_r, _scene, camera) => {
    let src: THREE.Vector3 | null = null;
    let racers: ReadonlyArray<Racer> | undefined;
    try {
      racers = g.__game?.racers;
    } catch {
      racers = undefined;
    }
    if (racers) {
      for (let i = 0; i < racers.length; i++) {
        if (racers[i].rank === 1) {
          src = racers[i].kart.position;
          break;
        }
      }
    }
    _t.copy(src ?? camera.position);
    mesh.worldToLocal(_t);
    target.copy(_t);
    hasTarget = true;
  };

  const headYaw = new Float32Array(CONVIVES.length);
  const headPitch = new Float32Array(CONVIVES.length);
  const unYaw = CONVIVES.map((c) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -c.yaw));
  const lat = CONVIVES.map((c) => new THREE.Vector3(Math.cos(c.yaw), 0, -Math.sin(c.yaw)));
  /** R = Ry(ψ + yaw) · Rx(pitch) · Ry(−ψ) : rotation monde d'un os autour de son pivot. */
  const setRot = (bone: THREE.Bone, ci: number, yaw: number, pitch: number): void => {
    _e.set(pitch, CONVIVES[ci].yaw + yaw, 0, 'YXZ');
    _qa.setFromEuler(_e);
    bone.quaternion.multiplyQuaternions(_qa, unYaw[ci]);
  };
  const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

  const update = (dt: number, time: number): void => {
    // au dessert, `dt` négatif = saut dans le temps de course : la pose est prise d'un coup
    const f = dt < 0 ? 1 : Math.min(1, dt * HEAD_FOLLOW);
    for (let r = 0; r < rigs.length; r++) {
      const rig = rigs[r];
      const ci = rig.conv;
      const c = CONVIVES[ci];
      const ph = ci * 1.7;
      switch (rig.kind) {
        case 'head': {
          let dy = 0;
          let dp = 0.05 * Math.sin(time * 0.9 + ph);
          // au dessert : un regard gourmand vers la pièce montée, 2,6 s toutes les 11 s, chacun son tour
          const craving = dessert && (time + ci * 1.4) % 11 < 2.6;
          if (hasTarget || craving) {
            const dx = (craving ? CAKE_SITE.x : target.x) - rig.rest.x;
            const dz = (craving ? CAKE_SITE.z : target.z) - rig.rest.z;
            dy = wrap(Math.atan2(dx, dz) - c.yaw);
            dy = Math.max(-HEAD_YAW_MAX, Math.min(HEAD_YAW_MAX, dy));
            const dist = Math.hypot(dx, dz);
            dp += craving ? -0.12 : Math.max(-0.1, Math.min(HEAD_PITCH_MAX, Math.atan2(rig.rest.y - target.y, dist) * 0.6));
          } else {
            dy = 0.5 * Math.sin(time * 0.25 + ph);
          }
          headYaw[ci] += (dy - headYaw[ci]) * f;
          headPitch[ci] += (dp - headPitch[ci]) * f;
          const tilt = c.anim === 'clap' ? 0.04 * Math.sin(time * 7) : 0;
          setRot(rig.bone, ci, headYaw[ci] + tilt, headPitch[ci]);
          break;
        }
        case 'arm': {
          // Geste périodique : lever (0 → 1 → 0) toutes les ~6 s, décalé par convive.
          const cyc = (time + ph * 2) % 6.5;
          const up = cyc < 2.4 ? Math.sin((cyc / 2.4) * Math.PI) : 0;
          const lift = c.anim === 'prost' ? 0.95 : c.anim === 'thumb' ? 0.7 : 0.55;
          const wob = c.anim === 'prost' ? 0.12 * up * Math.sin(time * 9) : 0;
          setRot(rig.bone, ci, wob, -lift * up);
          break;
        }
        case 'armL':
        case 'armR': {
          const s = rig.kind === 'armL' ? 1 : -1;
          const clap = 0.5 + 0.5 * Math.sin(time * 11);
          setRot(rig.bone, ci, s * -0.35 * clap, -0.35);
          break;
        }
        case 'glass': {
          // glisse vers le voisin (côté −latéral), marque une pause, revient
          const cyc = (time * 0.18 + 0.3) % 1;
          const u = cyc < 0.4 ? cyc / 0.4 : cyc < 0.6 ? 1 : cyc < 0.85 ? 1 - (cyc - 0.6) / 0.25 : 0;
          const e = u * u * (3 - 2 * u);
          rig.bone.position.copy(rig.rest).addScaledVector(lat[ci], -e * 0.55 * CONVIVE_SCALE);
          break;
        }
      }
    }
  };
  update(0, 0);

  return { mesh, names: CONVIVES.map((c) => c.name), headYaw, target, triangles, update };
}

/** Fusionne des géométries non indexées aux attributs identiques. */
function mergeSkinned(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const names = ['position', 'normal', 'color', 'uv', 'skinIndex', 'skinWeight'] as const;
  let total = 0;
  for (const p of parts) total += p.getAttribute('position').count;
  const out = new THREE.BufferGeometry();
  for (const name of names) {
    const first = parts[0].getAttribute(name) as THREE.BufferAttribute;
    const size = first.itemSize;
    const arr = name === 'skinIndex' ? new Uint16Array(total * size) : new Float32Array(total * size);
    let o = 0;
    for (const p of parts) {
      const a = p.getAttribute(name) as THREE.BufferAttribute;
      arr.set(a.array as ArrayLike<number>, o);
      o += a.count * size;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  for (const p of parts) p.dispose();
  out.computeBoundingSphere();
  out.computeBoundingBox();
  return out;
}
