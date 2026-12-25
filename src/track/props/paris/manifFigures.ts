/**
 * Paris en grève — figurants de la manifestation : une silhouette low-poly commune (manifestants, CRS, musiciens),
 * animée entièrement dans le vertex shader. Personnages génériques, visages dessinés (deux yeux, un sourire).
 *
 * Chaque groupe de figurants est un `InstancedMesh` ; seules les matrices (et `iOpen`, le salut au passage d'un
 * kart) changent à l'exécution. Convention : la figure regarde son +Z local, les pieds sont à y = 0.
 *
 * Niveaux de détail (`new FigureKit(clock, true)`, Paris) : les trois silhouettes (158, 60 et 30 triangles) se suivent
 * dans les mêmes tampons ; `drawByDistance` choisit la plage dessinée juste avant chaque rendu, donc pour chaque
 * caméra (écran partagé compris), sans draw call ni allocation de plus. Les ombres utilisent la silhouette moyenne.
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';

/** Gestes (valeur lue par le shader). */
export const POSE = {
  idle: 0,
  cheer: 1,
  fist: 2,
  sign: 3,
  banner: 4,
  violin: 5,
  conductor: 6,
  wind: 7,
  snack: 8,
  beat: 9,
  cello: 10,
  timpani: 11,
  shield: 12,
} as const;
export type Pose = keyof typeof POSE;

/** Équipement ajouté à la silhouette : casque + bouclier (CRS), chapeau + écharpe + cocarde (conscrit), casquette + lunettes d'aviateur + foulard (oldtimer ; la casquette prend la teinte des cheveux) ou objet tenu en main droite (archet, baguette, sandwich). */
export type Gear = 'none' | 'crs' | 'stick' | 'conscrit' | 'oldtimer';

export interface FigureLook {
  cloth: number;
  pants: number;
  hair: number;
  skin: number;
  /** Taille (1 = 1,75 m). */
  scale: number;
}

const CLOTH = [0xd7263d, 0xf28c1e, 0xffd21f, 0x2f9e58, 0x2f6db3, 0x8a4fb0, 0xf1ede4, 0xe85d8a, 0x24a3a0, 0x3c4a63];
const PANTS = [0x2c3440, 0x4a5a78, 0x6b5a48, 0x23262b, 0x8a8071];
const HAIR = [0x2b1d14, 0x5a3b22, 0xc79a54, 0x9a9a9a, 0x141414, 0x9c3b2c, 0xd7263d, 0x2f6db3];
const SKIN = [0xf0c8a4, 0xd9a37a, 0xa86f4a, 0x7a4b32, 0xf6d7bb];

const pick = (a: readonly number[], rand: () => number): number => a[Math.floor(rand() * a.length) % a.length];

export function randomLook(rand: () => number): FigureLook {
  return { cloth: pick(CLOTH, rand), pants: pick(PANTS, rand), hair: pick(HAIR, rand), skin: pick(SKIN, rand), scale: 0.95 + rand() * 0.14 };
}

/** Canaux de couleur. Au-delà de 3, la couleur vient de la géométrie (`color`). */
const SKIN_C = 0;
const CLOTH_C = 1;
const PANTS_C = 2;
const HAIR_C = 3;
const OWN = 4;

type V3 = [number, number, number];

export const SHOULDER_Y = 1.36;
export const ARM_LEN = 0.62;

/** Plage de sommets [début, nombre] d'un niveau de détail. */
type Range = readonly [number, number];

/** Silhouette commune. `aPart` : canal de couleur ; bras (±1) ; pied (±1) ; objet tenu (1). `lod` : ajoute les silhouettes simplifiées. */
function figureGeometry(gear: Gear, lod: boolean): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const part: number[] = [];
  const c = new THREE.Color(1, 1, 1);
  let P: [number, number, number, number] = [CLOTH_C, 0, 0, 0];
  const a3 = new THREE.Vector3();
  const b3 = new THREE.Vector3();
  const quad = (p0: V3, p1: V3, p2: V3, p3: V3 | null): void => {
    a3.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    b3.set(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]);
    a3.cross(b3).normalize();
    for (const v of p3 ? [p0, p1, p2, p0, p2, p3] : [p0, p1, p2]) {
      pos.push(...v);
      nor.push(a3.x, a3.y, a3.z);
      col.push(c.r, c.g, c.b);
      part.push(...P);
    }
  };
  /** Anneaux superposés (n côtés) : [y, rayon x, rayon z, décalage z]. */
  const rings = (cx: number, n: number, rows: ReadonlyArray<readonly [number, number, number, number]>, top: boolean, a0 = Math.PI / n): void => {
    const at = (k: number, r: readonly [number, number, number, number]): V3 => {
      const a = a0 + (k * Math.PI * 2) / n;
      return [cx + Math.sin(a) * r[1], r[0], Math.cos(a) * r[2] + r[3]];
    };
    for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < n; k++) quad(at(k, rows[i]), at(k + 1, rows[i]), at(k + 1, rows[i + 1]), at(k, rows[i + 1]));
    if (top) {
      const r = rows[rows.length - 1];
      for (let k = 1; k + 1 < n; k++) quad(at(0, r), at(k, r), at(k + 1, r), null);
    }
  };
  const paint = (hex: number): void => void c.setHex(hex);

  // jambes et chaussures
  for (const s of [-1, 1]) {
    P = [PANTS_C, 0, s, 0];
    rings(s * 0.11, 4, [[0.1, 0.1, 0.11, 0], [0.84, 0.14, 0.15, 0]], false);
    paint(0x1c1c20);
    P = [OWN, 0, s, 0];
    rings(s * 0.11, 4, [[0, 0.12, 0.2, 0.05], [0.12, 0.1, 0.14, 0.02]], true);
    c.setRGB(1, 1, 1);
  }
  // buste
  P = [CLOTH_C, 0, 0, 0];
  rings(0, 6, [[0.78, 0.24, 0.17, 0], [1.2, 0.29, 0.19, 0], [1.46, 0.2, 0.14, 0]], true);
  // tête, visage, cheveux
  P = [SKIN_C, 0, 0, 0];
  rings(0, 6, [[1.43, 0.11, 0.11, 0], [1.56, 0.185, 0.18, 0.01], [1.74, 0.18, 0.175, 0]], false);
  P = [OWN, 0, 0, 0];
  paint(0x1b1b1f);
  for (const s of [-1, 1]) quad([s * 0.07 - 0.025, 1.6, 0.172], [s * 0.07 + 0.025, 1.6, 0.172], [s * 0.07 + 0.025, 1.68, 0.172], [s * 0.07 - 0.025, 1.68, 0.172]);
  paint(0x8c2f2f);
  quad([-0.03, 1.5, 0.17], [0.03, 1.5, 0.17], [0.07, 1.545, 0.176], [-0.07, 1.545, 0.176]);
  if (gear === 'oldtimer') {
    // nuque, casquette plate à visière, lunettes relevées, foulard noué
    paint(0x3a2518);
    rings(0, 5, [[1.56, 0.17, 0.15, -0.05], [1.76, 0.2, 0.19, -0.02]], false);
    c.setRGB(1, 1, 1);
    P = [HAIR_C, 0, 0, 0];
    rings(0, 6, [[1.74, 0.23, 0.22, -0.01], [1.82, 0.28, 0.28, -0.01], [1.9, 0.17, 0.17, -0.03]], true);
    quad([-0.17, 1.745, 0.17], [0.17, 1.745, 0.17], [0.13, 1.725, 0.36], [-0.13, 1.725, 0.36]);
    quad([-0.13, 1.725, 0.36], [0.13, 1.725, 0.36], [0.17, 1.785, 0.19], [-0.17, 1.785, 0.19]);
    P = [OWN, 0, 0, 0];
    for (const x of [-0.085, 0.085]) {
      paint(0xc9a24a);
      quad([x - 0.08, 1.75, 0.285], [x + 0.08, 1.75, 0.285], [x + 0.08, 1.87, 0.275], [x - 0.08, 1.87, 0.275]);
      paint(0xbfe3ee);
      quad([x - 0.055, 1.77, 0.292], [x + 0.055, 1.77, 0.292], [x + 0.055, 1.85, 0.285], [x - 0.055, 1.85, 0.285]);
    }
    paint(0xfdf3da);
    rings(0, 5, [[1.4, 0.2, 0.18, 0], [1.5, 0.16, 0.16, 0.01]], false);
    quad([0.02, 1.12, 0.2], [0.14, 1.1, 0.2], [0.13, 1.44, 0.17], [0.03, 1.44, 0.17]);
  } else if (gear !== 'crs') {
    c.setRGB(1, 1, 1);
    P = [HAIR_C, 0, 0, 0];
    rings(0, 6, [[1.6, 0.2, 0.17, -0.05], [1.74, 0.215, 0.2, -0.015], [1.86, 0.13, 0.13, -0.02]], true);
  } else {
    // casque rond, visière relevée (le visage se voit)
    paint(0x26314f);
    rings(0, 8, [[1.54, 0.22, 0.19, -0.06], [1.76, 0.25, 0.25, -0.01], [1.92, 0.2, 0.2, -0.01], [1.98, 0.09, 0.09, -0.01]], true);
    paint(0xbfe0ee);
    quad([-0.2, 1.77, 0.25], [0.2, 1.77, 0.25], [0.17, 1.9, 0.33], [-0.17, 1.9, 0.33]);
    quad([0.2, 1.77, 0.245], [-0.2, 1.77, 0.245], [-0.17, 1.9, 0.325], [0.17, 1.9, 0.325]);
  }
  if (gear === 'conscrit') {
    // canotier à ruban de la couleur de la classe, écharpe en travers, cocarde dorée
    paint(0xf7ecca);
    P = [OWN, 0, 0, 0];
    rings(0, 8, [[1.79, 0.35, 0.35, -0.01], [1.83, 0.34, 0.34, -0.01]], true);
    rings(0, 6, [[1.93, 0.205, 0.205, -0.01], [2.03, 0.2, 0.2, -0.01]], true);
    c.setRGB(1, 1, 1);
    P = [CLOTH_C, 0, 0, 0];
    rings(0, 6, [[1.83, 0.21, 0.21, -0.01], [1.93, 0.21, 0.21, -0.01]], false);
    P = [OWN, 0, 0, 0];
    paint(0xfffaf0);
    quad([-0.24, 0.86, 0.2], [-0.12, 0.8, 0.2], [0.24, 1.36, 0.2], [0.13, 1.44, 0.2]);
    quad([-0.12, 0.8, -0.2], [-0.24, 0.86, -0.2], [0.13, 1.44, -0.2], [0.24, 1.36, -0.2]);
    paint(0xffc928);
    quad([0.02, 1.22, 0.215], [0.13, 1.12, 0.215], [0.24, 1.22, 0.215], [0.13, 1.33, 0.215]);
  }
  // bras (posés le long du corps ; le shader les fait tourner autour de l'épaule) et mains
  for (const s of [-1, 1]) {
    c.setRGB(1, 1, 1);
    P = [CLOTH_C, s, 0, 0];
    rings(s * 0.27, 4, [[SHOULDER_Y - 0.5, 0.075, 0.075, 0], [SHOULDER_Y + 0.05, 0.1, 0.1, 0]], true);
    P = [SKIN_C, s, 0, 0];
    rings(s * 0.27, 4, [[SHOULDER_Y - ARM_LEN, 0.07, 0.07, 0], [SHOULDER_Y - 0.5, 0.08, 0.08, 0]], false);
  }
  if (gear === 'crs') {
    // bouclier posé devant, arrondi, bord bleu : translucide « de dessin animé », donc simplement bleu pâle
    P = [OWN, 0, 0, 0];
    const X = [-0.36, -0.14, 0.14, 0.36];
    const Z = [0.4, 0.5, 0.5, 0.4];
    for (const [y0, y1, hex] of [[0.12, 0.24, 0x26314f], [0.24, 1.04, 0xa9d4e6], [1.04, 1.16, 0x26314f]] as const) {
      paint(hex);
      for (let i = 0; i < 3; i++) {
        quad([X[i], y0, Z[i]], [X[i + 1], y0, Z[i + 1]], [X[i + 1], y1, Z[i + 1]], [X[i], y1, Z[i]]);
        quad([X[i + 1], y0, Z[i + 1] - 0.02], [X[i], y0, Z[i] - 0.02], [X[i], y1, Z[i] - 0.02], [X[i + 1], y1, Z[i + 1] - 0.02]);
      }
    }
    // sandwich : seulement pour la pose `snack`
    P = [OWN, -1, 0, 2];
    const hy = SHOULDER_Y - ARM_LEN;
    paint(0xd9a355);
    rings(-0.27, 4, [[hy - 0.2, 0.07, 0.07, 0.03], [hy + 0.2, 0.07, 0.07, 0.03]], true);
    paint(0x5fae3f);
    rings(-0.27, 4, [[hy - 0.17, 0.085, 0.03, 0.03], [hy + 0.17, 0.085, 0.03, 0.03]], false);
  }
  if (gear === 'stick') {
    // baguette / archet / mailloche : prisme unitaire, placé à la main droite par le shader (x = 0..1 le long)
    P = [OWN, -1, 0, 1];
    paint(0xfff4d6);
    const w = 0.022;
    const R: V3[] = [[0, w, w], [0, -w, w], [0, -w, -w], [0, w, -w]];
    for (let k = 0; k < 4; k++) {
      const p = R[k];
      const q = R[(k + 1) % 4];
      quad([0, p[1], p[2]], [0, q[1], q[2]], [1, q[1], q[2]], [1, p[1], p[2]]);
    }
  }
  const ranges: Range[] = [[0, pos.length / 3]];
  if (lod) {
    const close = (): void => {
      const [s, n] = ranges[ranges.length - 1];
      ranges.push([s + n, pos.length / 3 - s - n]);
    };
    const helmet = gear === 'crs';
    const hairY = helmet ? 1.96 : 1.86;
    /** Casque ou cheveux, une seule bague. */
    const hair = (): void => {
      if (gear === 'conscrit') {
        // le canotier cache les cheveux
        paint(0xf7ecca);
        P = [OWN, 0, 0, 0];
        rings(0, 4, [[1.76, 0.4, 0.4, -0.01], [2.02, 0.22, 0.22, -0.01]], true);
        c.setRGB(1, 1, 1);
        return;
      }
      if (gear === 'oldtimer') {
        paint(0xfdf3da);
        P = [OWN, 0, 0, 0];
        rings(0, 3, [[1.36, 0.27, 0.25, 0], [1.5, 0.2, 0.2, 0]], false);
        c.setRGB(1, 1, 1);
        P = [HAIR_C, 0, 0, 0];
        rings(0, 4, [[1.72, 0.3, 0.34, 0.03], [1.9, 0.22, 0.22, -0.02]], true);
        return;
      }
      if (helmet) paint(0x26314f);
      else c.setRGB(1, 1, 1);
      P = [helmet ? OWN : HAIR_C, 0, 0, 0];
      rings(0, 4, helmet ? [[1.62, 0.29, 0.28, -0.04], [hairY, 0.2, 0.2, -0.01]] : [[1.62, 0.26, 0.23, -0.05], [hairY, 0.18, 0.18, -0.02]], true);
      c.setRGB(1, 1, 1);
    };
    const shield = (): void => {
      if (!helmet) return;
      P = [OWN, 0, 0, 0];
      paint(0xa9d4e6);
      quad([-0.36, 0.12, 0.45], [0.36, 0.12, 0.45], [0.36, 1.16, 0.45], [-0.36, 1.16, 0.45]);
      quad([0.36, 0.12, 0.43], [-0.36, 0.12, 0.43], [-0.36, 1.16, 0.43], [0.36, 1.16, 0.43]);
      c.setRGB(1, 1, 1);
    };
    // moyen : deux jambes, deux bras, mêmes couleurs et mêmes gestes
    for (const s of [-1, 1]) {
      P = [PANTS_C, 0, s, 0];
      rings(s * 0.11, 3, [[0, 0.12, 0.15, 0.02], [0.84, 0.16, 0.17, 0]], false);
    }
    P = [CLOTH_C, 0, 0, 0];
    rings(0, 4, [[0.78, 0.31, 0.21, 0], [1.2, 0.38, 0.24, 0], [1.46, 0.25, 0.17, 0]], true);
    P = [SKIN_C, 0, 0, 0];
    rings(0, 4, [[1.43, 0.17, 0.17, 0.01], [1.74, 0.23, 0.23, 0.01]], false);
    hair();
    for (const s of [-1, 1]) {
      P = [CLOTH_C, s, 0, 0];
      rings(s * 0.27, 3, [[SHOULDER_Y - ARM_LEN, 0.085, 0.085, 0], [SHOULDER_Y + 0.05, 0.12, 0.12, 0]], false);
    }
    shield();
    if (gear === 'stick') {
      P = [OWN, -1, 0, 1];
      paint(0xfff4d6);
      quad([0, 0.03, 0], [0, -0.03, 0], [1, -0.03, 0], [1, 0.03, 0]);
      quad([0, -0.03, 0], [0, 0.03, 0], [1, 0.03, 0], [1, -0.03, 0]);
      c.setRGB(1, 1, 1);
    }
    close();
    // lointain : quelques pixels de haut
    P = [PANTS_C, 0, 0, 0];
    rings(0, 3, [[0, 0.22, 0.16, 0], [0.84, 0.28, 0.2, 0]], false);
    P = [CLOTH_C, 0, 0, 0];
    rings(0, 4, [[0.8, 0.36, 0.22, 0], [1.46, 0.3, 0.18, 0]], false);
    P = [SKIN_C, 0, 0, 0];
    rings(0, 3, [[1.43, 0.2, 0.19, 0.02], [1.74, 0.25, 0.24, 0.02]], false);
    hair();
    for (const s of [-1, 1]) {
      P = [CLOTH_C, s, 0, 0];
      const x = s * 0.27;
      quad([x - 0.1, SHOULDER_Y, 0], [x, SHOULDER_Y - ARM_LEN, 0], [x + 0.1, SHOULDER_Y, 0], null);
    }
    shield();
    close();
  }
  const g = new THREE.BufferGeometry();
  g.userData.ranges = ranges;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 4));
  return g;
}

/** Horloge partagée par tous les figurants : `uT` (s) et `uCalm` (1 = normal, < 1 = mouvements réduits). */
export interface ManifClock {
  uT: { value: number };
  uCalm: { value: number };
}

export function createClock(): ManifClock {
  return { uT: { value: 0 }, uCalm: { value: 1 } };
}

const FIGURE_HEAD = /* glsl */ `
uniform float uT;
uniform float uCalm;
attribute vec4 aPart;
attribute vec3 iCloth;
attribute vec3 iPants;
attribute vec3 iHair;
attribute vec3 iSkin;
attribute vec3 iAnim; // pose, phase, cadence de marche
attribute float iOpen;
vec3 ekArm( vec3 p, float pitch, float inward, float side ) {
  float c = cos( pitch ), s = sin( pitch );
  p = vec3( p.x, p.y * c + p.z * s, - p.y * s + p.z * c );
  float a = - side * inward;
  c = cos( a ); s = sin( a );
  // vers l'intérieur : rotation autour de Y une fois le bras levé
  return vec3( p.x * c + p.z * s, p.y, - p.x * s + p.z * c );
}
`;

const FIGURE_BODY = /* glsl */ `
#include <begin_vertex>
{
  float pose = iAnim.x;
  float t = uT + iAnim.y * 6.2831;
  float beat = uT * 6.2831; // la musique : 1 battement par seconde, commun à tout l'orchestre
  float walk = iAnim.z * ( 1.0 - iOpen );
  float step = sin( t * 5.0 );
  transformed.z += aPart.z * 0.17 * step * walk;
  transformed.y += max( 0.0, aPart.z * cos( t * 5.0 ) ) * 0.08 * walk;
  float side = aPart.y;
  if ( side != 0.0 ) {
    float pitch = 0.12, inward = 0.0;
    bool isR = side < 0.0; // la figure regarde +Z : sa droite est −X
    if ( pose < 0.5 ) { pitch = 0.1 + side * step * 0.4 * walk; }
    else if ( pose < 1.5 ) { pitch = 2.55 + 0.35 * sin( t * 5.0 ) * uCalm; }
    else if ( pose < 2.5 ) { pitch = isR ? 2.4 + 0.4 * sin( t * 5.0 ) * uCalm : 0.1 - step * 0.4 * walk; }
    else if ( pose < 3.5 ) { pitch = 2.05; inward = 0.5; }
    else if ( pose < 4.5 ) { pitch = 1.15; }
    else if ( pose < 5.5 ) { pitch = isR ? 1.5 : 1.6; inward = isR ? 0.15 + 0.3 * sin( beat ) * uCalm : 0.2; }
    else if ( pose < 6.5 ) { pitch = 1.75 + 0.5 * sin( beat * 2.0 ) * uCalm; inward = - 0.45 + 0.45 * cos( beat ) * uCalm; }
    else if ( pose < 7.5 ) { pitch = 1.65; inward = 0.42; }
    else if ( pose < 8.5 ) { pitch = isR ? 1.95 + 0.25 * smoothstep( - 0.2, 0.6, sin( t * 1.4 ) ) : 0.85; inward = isR ? 0.42 : 0.3; }
    else if ( pose < 9.5 ) { pitch = isR ? 1.0 + 0.3 * abs( sin( beat ) ) * uCalm : 0.85; inward = 0.25; }
    else if ( pose < 10.5 ) { pitch = isR ? 0.95 : 2.0; inward = isR ? 0.1 + 0.35 * sin( beat ) * uCalm : 0.45; }
    else if ( pose < 11.5 ) { pitch = 1.05 + 0.3 * side * sin( beat * 2.0 ) * uCalm; inward = 0.1; }
    else { pitch = 0.85; inward = 0.3; }
    // au passage d'un kart, les mains libres se lèvent
    if ( pose < 2.5 ) pitch = mix( pitch, 2.6 + 0.3 * sin( t * 9.0 ) * uCalm, iOpen );
    vec3 sh = vec3( side * 0.27, 1.36, 0.0 );
    if ( aPart.w > 0.5 && aPart.w < 1.5 ) {
      // objet tenu : baguette et mailloche dans l'axe du bras, archet en travers
      vec3 hand = sh + ekArm( vec3( 0.0, - 0.6, 0.0 ), pitch, inward, side );
      float u = transformed.x;
      vec3 dir; float len = 0.55;
      if ( pose > 4.5 && pose < 5.5 ) { dir = normalize( vec3( 0.8, 0.25, - 0.35 ) ); len = 0.75; hand -= dir * 0.1; }
      else if ( pose > 9.5 && pose < 10.5 ) { dir = normalize( vec3( 1.0, 0.05, 0.12 ) ); len = 0.8; }
      else if ( pose > 5.5 && pose < 6.5 ) dir = normalize( ekArm( vec3( 0.0, - 1.0, 0.0 ), pitch + 0.35, inward * 0.5, side ) );
      else if ( pose > 10.5 ) dir = normalize( ekArm( vec3( 0.0, - 1.0, 0.0 ), pitch * 0.75, inward, side ) );
      else { dir = vec3( 0.0 ); len = 0.0; }
      transformed = hand + dir * u * len + ( len > 0.0 ? vec3( 0.0, transformed.y, transformed.z ) : vec3( 0.0 ) );
    } else {
      if ( aPart.w > 1.5 && ( pose < 7.5 || pose > 8.5 ) ) transformed = sh;
      transformed = sh + ekArm( transformed - sh, pitch, inward, side );
    }
  }
  if ( pose > 4.5 && pose < 7.5 || pose > 9.5 && pose < 11.5 ) {
    transformed.x += sin( beat * 0.5 ) * 0.05 * transformed.y * uCalm; // l'orchestre se balance ensemble
  } else {
    transformed.x += sin( t * 2.0 ) * 0.03 * transformed.y * uCalm;
    if ( pose < 3.5 ) transformed.y += abs( sin( t * 4.5 ) ) * uCalm * ( pose > 0.5 && pose < 1.5 ? 0.12 : 0.13 * iOpen );
    if ( pose > 8.5 && pose < 9.5 ) transformed.y += abs( sin( beat ) ) * 0.05 * uCalm;
  }
}
`;

function figureMaterial(clock: ManifClock): THREE.MeshToonMaterial {
  const mat = createToonMaterial({ vertexColors: true });
  mat.name = 'manif';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = clock.uT;
    sh.uniforms.uCalm = clock.uCalm;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${FIGURE_HEAD}`)
      .replace(
        '#include <color_vertex>',
        '#include <color_vertex>\nif ( aPart.x < 3.5 ) vColor.rgb = aPart.x < 0.5 ? iSkin : aPart.x < 1.5 ? iCloth : aPart.x < 2.5 ? iPants : iHair;',
      )
      .replace('#include <begin_vertex>', FIGURE_BODY);
  };
  mat.customProgramCacheKey = () => 'ek-manif';
  return mat;
}

/** Distance (m) au-delà de laquelle un lot de la manifestation n'est plus dessiné : haute qualité, basse qualité. */
export const MANIF_VIEW = { high: 230, low: 130 } as const;
/** Même chose pour les petits groupes derrière les murets (trottoirs, CRS) : moins de 8 pixels de haut au-delà. */
export const STILL_VIEW = 160;

/**
 * Distance (m) entre la caméra et le bord du lot où l'on passe à la silhouette moyenne, puis à la lointaine : haute
 * qualité, basse qualité. À 36 m, un manifestant fait environ 35 pixels de haut sur un écran 720p.
 */
export const MANIF_LOD = { high: [36, 85], low: [16, 50] } as const;

/**
 * Allège un lot selon la caméra : rien au loin, `few` instances en qualité basse (ombres coupées), silhouette
 * simplifiée à distance si la géométrie en a (`half` : demi-longueur du lot, m).
 */
export function drawByDistance(mesh: THREE.InstancedMesh, few: number, half = 0, view: number = MANIF_VIEW.high): void {
  const n = mesh.count;
  const g = mesh.geometry;
  const ranges = (g.userData.ranges as readonly Range[] | undefined) ?? [];
  const lod = ranges.length === 3;
  mesh.onBeforeRender = (renderer, _scene, camera) => {
    const high = renderer.shadowMap.enabled;
    const c = mesh.boundingSphere!.center;
    const e = camera.matrixWorld.elements;
    const w = mesh.matrixWorld.elements; // miroir : x symétrisé
    const dx = e[12] - c.x * w[0];
    const dz = e[14] - c.z;
    const reach = (high ? view : Math.min(view, MANIF_VIEW.low)) + mesh.boundingSphere!.radius;
    const d2 = dx * dx + dz * dz;
    mesh.count = d2 > reach * reach ? 0 : high ? n : few;
    if (!lod) return;
    const steps = high ? MANIF_LOD.high : MANIF_LOD.low;
    const r = ranges[d2 < (half + steps[0]) ** 2 ? 0 : d2 < (half + steps[1]) ** 2 ? 1 : 2];
    g.drawRange.start = r[0];
    g.drawRange.count = r[1];
  };
  mesh.onBeforeShadow = () => {
    mesh.count = n;
    if (!lod) return;
    g.drawRange.start = ranges[1][0];
    g.drawRange.count = ranges[1][1];
  };
}

export interface FigureSpec {
  pose: Pose;
  look: FigureLook;
  /** Cadence de marche (0 = sur place). */
  walk?: number;
  /** Position et cap de départ (monde). */
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Décalage d'animation 0..1 (partagé avec la pancarte tenue). */
  phase: number;
}

export interface FigureSet {
  mesh: THREE.InstancedMesh;
  /** Salut au passage (0..1), à écrire puis `needsUpdate`. */
  open: THREE.InstancedBufferAttribute;
}

/** Fabrique des lots de figurants : géométries et matériau partagés entre les lots. */
export class FigureKit {
  private readonly geos = new Map<Gear, THREE.BufferGeometry>();
  private readonly mat: THREE.MeshToonMaterial;
  constructor(
    readonly clock: ManifClock,
    /** Silhouettes simplifiées à distance. */
    private readonly lod = false,
  ) {
    this.mat = figureMaterial(clock);
  }

  /** Un `InstancedMesh`. `lowCount` : nombre dessiné en qualité basse (ombres coupées), les premiers de la liste. `reach` : demi-longueur (m) d'un lot mobile ; `view` : portée (m). */
  build(name: string, list: readonly FigureSpec[], gear: Gear = 'none', lowCount = Infinity, dynamic = false, reach?: number, view?: number): FigureSet {
    let base = this.geos.get(gear);
    if (!base) this.geos.set(gear, (base = figureGeometry(gear, this.lod)));
    const g = new THREE.BufferGeometry();
    for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.getAttribute(k));
    g.userData.ranges = base.userData.ranges;
    if (this.lod) g.setDrawRange(0, (base.userData.ranges as readonly Range[])[0][1]);
    const n = list.length;
    const buf = { iCloth: new Float32Array(n * 3), iPants: new Float32Array(n * 3), iHair: new Float32Array(n * 3), iSkin: new Float32Array(n * 3) };
    const anim = new Float32Array(n * 3);
    const mesh = new THREE.InstancedMesh(g, this.mat, n);
    mesh.name = name;
    const c = new THREE.Color();
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    list.forEach((f, i) => {
      const s = f.look.scale;
      m.compose(new THREE.Vector3(f.x, f.y, f.z), q.setFromAxisAngle(up, f.yaw), new THREE.Vector3(s, s, s));
      mesh.setMatrixAt(i, m);
      c.setHex(f.look.cloth).toArray(buf.iCloth, i * 3);
      c.setHex(f.look.pants).toArray(buf.iPants, i * 3);
      c.setHex(f.look.hair).toArray(buf.iHair, i * 3);
      c.setHex(f.look.skin).toArray(buf.iSkin, i * 3);
      anim[i * 3] = POSE[f.pose];
      anim[i * 3 + 1] = f.phase;
      anim[i * 3 + 2] = f.walk ?? 0;
    });
    for (const [k, a] of Object.entries(buf)) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, 3));
    g.setAttribute('iAnim', new THREE.InstancedBufferAttribute(anim, 3));
    const open = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    g.setAttribute('iOpen', open);
    if (dynamic) {
      open.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    mesh.computeBoundingSphere();
    const half = mesh.boundingSphere?.radius ?? 0;
    if (mesh.boundingSphere) mesh.boundingSphere.radius += 2;
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    drawByDistance(mesh, Math.min(n, lowCount), reach ?? half, view);
    return { mesh, open };
  }
}
