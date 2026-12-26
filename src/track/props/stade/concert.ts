/**
 * Soir de concert — ce qui remplace le match : la scène posée sur la demi-pelouse (elle monte avec elle), le groupe « Les
 * Amendements » et Huit-Gants, les murs d'enceintes, les lumières. Tout se lit sur le temps de course, au tempo
 * CONCERT_BPM : une couleur par seconde en fondu, un battement discret (moins de 15 %), jamais d'éclat plein écran.
 * « Mouvements réduits » : ni battement, ni balancement ample, une couleur toutes les quatre secondes.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CONCERT_BPM } from '../../../physics/tuning';
import { BASS_SITES, type Bass } from './bass';
import type { Site } from './bowl';
import { SCREENS, screenAtlas } from './concertArt';
import { C, frame, Part, person, PropKit, ST, V, type Mats } from './kit';
import { LID, PIT_Y, ROAD_HALF_WIDTH } from './layout';
import type { Signs } from './signs';

/** Couleurs du concert, dans l'ordre où elles se succèdent. */
export const TONES = [0xff5fb5, 0x4fd8ff, 0xffc93f, 0x7df0c0] as const;
const BEAT = 60 / CONCERT_BPM;

/** Horloge des lumières, partagée par la scène et le public. */
export interface Lights {
  /** Rang de la couleur (partie entière) et fondu vers la suivante (partie décimale). */
  readonly tone: { value: number };
  readonly beats: { value: number };
  /** 1 sur le temps, puis décroît ; 0 en « mouvements réduits ». */
  readonly pulse: { value: number };
  readonly sway: { value: number };
}
export const createLights = (): Lights => ({ tone: { value: 0 }, beats: { value: 0 }, pulse: { value: 0 }, sway: { value: 1 } });
/** Rang de couleur à l'instant `time` : un fondu de 0,35 s toutes les deux noires, ou de 2 s toutes les huit. */
export function toneAt(time: number, calm: boolean): number {
  const [hold, fade] = calm ? [BEAT * 8, 2] : [BEAT * 2, 0.35];
  const k = Math.floor(time / hold);
  const u = Math.min(1, (time - k * hold) / fade);
  return (k % 4) + u * u * (3 - 2 * u);
}
export function setLights(l: Lights, time: number, calm: boolean): void {
  l.tone.value = toneAt(time, calm);
  l.beats.value = time / BEAT;
  l.pulse.value = calm ? 0 : Math.exp(-3 * ((time / BEAT) % 1));
  l.sway.value = calm ? 0.3 : 1;
}
const glsl = (hex: number): string => {
  const c = C(hex);
  return `vec3( ${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)} )`;
};
/** Couleur d'une lampe : rang `slot` (0..3) décalé par l'horloge. */
export const TONE_GLSL = `
uniform float uTone;
vec3 ekPick( float i ) { i = mod( i, 4.0 ); return i < 0.5 ? ${glsl(TONES[0])} : i < 1.5 ? ${glsl(TONES[1])} : i < 2.5 ? ${glsl(TONES[2])} : ${glsl(TONES[3])}; }
vec3 ekTone( float slot ) { float b = floor( uTone ); return mix( ekPick( slot + b ), ekPick( slot + b + 1.0 ), uTone - b ); }`;

/** Lampes : la couleur de sommet porte le rang (rouge) et l'éclat (vert). */
function ledMaterial(l: Lights): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTone = l.tone;
    sh.uniforms.uPulse = l.pulse;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uPulse;${TONE_GLSL}`)
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = ekTone( floor( color.r * 4.0 + 0.1 ) ) * color.g * ( 0.87 + 0.13 * uPulse );');
  };
  mat.customProgramCacheKey = () => 'ek-stade-lampes';
  return mat;
}
/** Couleur de sommet d'une lampe de rang `slot`. */
const led = (slot: number, k = 1): number => new THREE.Color().setRGB((slot % 4) / 4, k, 0).getHex();

/** Pièces articulées : chaque morceau tourne autour de son pivot, sur les temps du morceau. */
class Rig {
  private readonly parts: THREE.BufferGeometry[] = [];
  /** `rx`, `rz` : amplitudes (rad) ; `bob` : saut (m) sur chaque temps ; `phase` en temps. */
  add(kit: PropKit, pivot: THREE.Vector3, rx = 0, rz = 0, bob = 0, phase = 0): void {
    const g = kit.batch.build();
    const n = g.getAttribute('position').count;
    const [a, b] = [new Float32Array(n * 3), new Float32Array(n * 4)];
    for (let i = 0; i < n; i++) {
      a.set([pivot.x, pivot.y, pivot.z], i * 3);
      b.set([rx, rz, bob, phase], i * 4);
    }
    g.setAttribute('aPivot', new THREE.BufferAttribute(a, 3));
    g.setAttribute('aMove', new THREE.BufferAttribute(b, 4));
    this.parts.push(g);
  }
  build(mat: THREE.Material): THREE.Mesh {
    const mesh = new THREE.Mesh(mergeGeometries(this.parts, false) as THREE.BufferGeometry, mat);
    mesh.name = 'stade:groupe';
    mesh.userData.bankAware = true;
    return mesh;
  }
}
function rigMaterial(base: THREE.MeshToonMaterial, l: Lights): THREE.MeshToonMaterial {
  const mat = base.clone();
  mat.color.set(0xffffff); // sous les projecteurs, quand la salle est tamisée
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBeats = l.beats;
    sh.uniforms.uSway = l.sway;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uBeats;\nuniform float uSway;\nattribute vec3 aPivot;\nattribute vec4 aMove;\nmat3 ekRot() {\n  float w = sin( 3.14159 * ( uBeats + aMove.w ) ) * uSway;\n  float a = aMove.x * w, b = aMove.y * w;\n  float ca = cos( a ), sa = sin( a ), cb = cos( b ), sb = sin( b );\n  return mat3( cb, sb, 0.0, -sb, cb, 0.0, 0.0, 0.0, 1.0 ) * mat3( 1.0, 0.0, 0.0, 0.0, ca, sa, 0.0, -sa, ca );\n}')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = ekRot() * normal;')
      .replace('#include <begin_vertex>', 'vec3 transformed = aPivot + ekRot() * ( position - aPivot );\ntransformed.y += aMove.z * uSway * abs( sin( 1.5708 * ( uBeats + aMove.w ) ) );');
  };
  mat.customProgramCacheKey = () => 'ek-stade-groupe';
  return mat;
}

// ── Repère de la demi-pelouse : origine en son milieu, dessus à y = 0
const HZ = (LID.z1 - LID.z0) / 2;
/** Plateau : large de 56 m, au bord sud, tourné vers la pelouse et le départ. */
const DECK = { x0: -28, x1: 28, z0: HZ - 27, z1: HZ - 2.5, y: 2.4 } as const;
/** Scène ronde de Huit-Gants, au bout de la passerelle, côté coursive. */
export const ISLE = { x: -2, z: -33, r: 9.5, y: 1.8 } as const;
const SCREEN = { y: 20.2, w: 38, h: 19, z: HZ - 26 } as const;
/** Écrans relais, pendus au toit : l'un face à la montée, l'autre face à la coursive (x, y, z, cap, largeur). */
const RELAYS = [[84, 37, -152, 0.12, 28], [-68, 33, -142, Math.PI / 2 + 0.06, 32]] as const;
const M = 3.1; // taille des musiciens

interface Look {
  readonly suit: number;
  readonly tie: number;
  readonly skin: number;
  readonly glass: number;
}
/** Corps en costume à paillettes, cravate, lunettes ; `m` : pieds. */
function musician(k: PropKit, m: THREE.Matrix4, l: Look): void {
  person(k, m, { shirt: l.suit, pants: l.suit, skin: l.skin });
  k.box(0, 1.1, 0.27, 0.3, 0.7, 0.04, ST.white, 0, m);
  k.box(0, 1.05, 0.3, 0.13, 0.66, 0.05, l.tie, 0, m);
  for (const s of [-1, 1]) {
    k.box(s * 0.15, 2.03, 0.33, 0.25, 0.2, 0.09, l.glass, 0, m);
    k.box(s * 0.36, 1.62, 0, 0.36, 0.16, 0.6, l.tie, 0, m);
  }
  // paillettes : carreaux clairs, en quinconce
  for (let i = 0; i < 8; i++) k.box((i % 2 ? 1 : -1) * (0.26 + (i % 3) * 0.08), 0.92 + (i >> 1) * 0.17, 0.28, 0.09, 0.09, 0.03, i % 3 ? ST.white : ST.yellow, 0.4, m);
  for (let i = 0; i < 6; i++) k.box((i % 2 ? 1 : -1) * 0.2, 0.2 + (i >> 1) * 0.22, 0.16, 0.08, 0.08, 0.03, ST.white, 0.4, m);
}
/** Bras : de l'épaule à la main, dans le repère du musicien. */
function arm(k: PropKit, m: THREE.Matrix4, s: number, to: readonly [number, number, number], suit: number, skin: number): void {
  const p = (x: number, y: number, z: number): THREE.Vector3 => V(x, y, z).applyMatrix4(m);
  const mid = p((s * 0.62 + to[0]) / 2 + s * 0.12, (1.62 + to[1]) / 2 - 0.08, to[2] / 2);
  k.beam(p(s * 0.5, 1.62, 0), mid, 0.27 * M, suit);
  k.beam(mid, p(...to), 0.23 * M, suit);
  k.prim('box', to[0], to[1], to[2], 0.24, 0.24, 0.24, skin, 0, m);
}

/** Quatre musiciens, de la gauche (ouest) à la droite. */
function band(rig: Rig): void {
  const y = DECK.y;
  const at = (x: number, z: number, ry = 0, up = 0): THREE.Matrix4 => frame(x, y + up, z, ry, M);
  const w = (m: THREE.Matrix4, x: number, yy: number, z: number): THREE.Vector3 => V(x, yy, z).applyMatrix4(m);

  // 1. Gilda, guitare-pupitre : un pupitre d'orateur en guise de caisse, micro compris
  {
    const l: Look = { suit: ST.violet, tie: ST.fry, skin: 0xf0c49a, glass: 0x4fd8ff };
    const m = at(-7, HZ - 7.5, 0.12);
    const k = new PropKit();
    musician(k, m, l);
    for (let i = 0; i < 7; i++) k.prim('dome', -0.36 + i * 0.12, 2.3 + 0.12 * Math.sin((i / 6) * Math.PI), -0.04, 0.2, 0.26, 0.26, 0xff5fb5, 0, m);
    arm(k, m, 1, [0.95, 1.45, 0.62], l.suit, l.skin);
    k.box(0, 0.86, 0.52, 0.95, 0.8, 0.34, ST.wood, 0, m);
    k.box(0, 1.6, 0.56, 1.15, 0.12, 0.5, 0xc98a4e, 0, m);
    k.box(0, 1.0, 0.71, 0.5, 0.42, 0.05, ST.fry, 0, m);
    k.beam(w(m, 0.4, 1.35, 0.6), w(m, 1.75, 1.72, 0.6), 0.16 * M, ST.wood);
    k.box(1.8, 1.62, 0.6, 0.34, 0.24, 0.12, ST.red, 0, m);
    k.beam(w(m, -0.2, 1.7, 0.55), w(m, -0.12, 2, 0.62), 0.05 * M, ST.black);
    k.prim('dome', -0.11, 1.96, 0.66, 0.11, 0.14, 0.11, ST.steelDark, 0, m);
    rig.add(k, w(m, 0, 0, 0), 0, 0.07, 0.5, 0);
    const a = new PropKit();
    arm(a, m, -1, [-0.12, 1.2, 0.78], l.suit, l.skin);
    rig.add(a, w(m, -0.5, 1.62, 0), 0.32, 0.07, 0.5, 0);
  }
  // 2. Basile, basse-urne : une urne transparente à cordes, un bulletin dépasse
  {
    const l: Look = { suit: 0x18a3b8, tie: ST.red, skin: 0x8a5a3a, glass: ST.fry };
    const m = at(8.5, HZ - 8, -0.15);
    const k = new PropKit();
    musician(k, m, l);
    k.prim('dome', 0, 2.22, -0.02, 0.5, 0.42, 0.46, ST.black, 0, m);
    arm(k, m, 1, [0.92, 1.72, 0.62], l.suit, l.skin);
    k.box(0, 0.72, 0.56, 1.1, 0.86, 0.5, 0xbfe9ff, 0, m);
    for (const s of [-1, 1]) k.box(s * 0.55, 0.7, 0.56, 0.09, 0.9, 0.56, ST.white, 0, m);
    k.box(0, 1.56, 0.56, 1.2, 0.1, 0.6, ST.black, 0, m);
    k.box(-0.2, 1.62, 0.56, 0.34, 0.3, 0.04, ST.white, 0.2, m);
    for (let i = 0; i < 5; i++) k.box(-0.3 + i * 0.14, 0.76 + (i % 2) * 0.1, 0.83, 0.2, 0.14, 0.03, [ST.pink, ST.fry, ST.mint][i % 3], 0, m);
    k.beam(w(m, 0.4, 1.4, 0.62), w(m, 1.5, 2.3, 0.62), 0.15 * M, ST.black);
    k.box(1.55, 2.24, 0.62, 0.3, 0.3, 0.12, ST.fry, 0, m);
    rig.add(k, w(m, 0, 0, 0), 0, -0.08, 0.35, 1);
    const a = new PropKit();
    arm(a, m, -1, [-0.1, 1.2, 0.9], l.suit, l.skin);
    rig.add(a, w(m, -0.5, 1.62, 0), 0.25, -0.08, 0.35, 0.5);
  }
  // 3. Timéa, batterie de tampons encreurs : trois tampons géants qui tombent sur leurs encriers
  {
    const l: Look = { suit: ST.red, tie: ST.mint, skin: 0xd9a37a, glass: ST.mint };
    const [x, z] = [0.5, HZ - 17.5];
    const m = at(x, z, 0, 2.2);
    const base = new PropKit();
    base.box(x, y, z, 17, 2.2, 7, ST.violetDark);
    const k = new PropKit();
    musician(k, m, l);
    k.prim('dome', 0, 2.25, 0, 0.4, 0.3, 0.4, ST.orange, 0, m);
    for (const s of [-1, 1]) k.prim('dome', s * 0.44, 2, -0.02, 0.18, 0.45, 0.24, ST.orange, 0, m);
    rig.add(k, w(m, 0, 0, 0), 0, 0.05, 0.4, 0.5);
    [-6.2, -2.4, 3.4, 7.2].forEach((dx, i) => {
      const c = [ST.fry, 0x4fd8ff, ST.pink, ST.mint][i];
      const [px, pz] = [x + dx, z + (i % 3 ? 4.6 : 2.6)];
      base.box(px, y + 2.2, pz, 3.3, 0.9, 2.8, ST.black);
      base.box(px, y + 3.1, pz, 2.9, 0.25, 2.4, c);
      const s = new PropKit();
      s.box(px, y + 3.5, pz, 2.6, 0.5, 2.1, c);
      s.box(px, y + 4, pz, 2.6, 0.5, 2.1, ST.wood);
      s.cyl(px, y + 4.5, pz, 0.42, 1.2, ST.wood);
      s.prim('dome', px, y + 5.8, pz, 0.85, 0.8, 0.85, ST.red);
      s.prim('dome', px, y + 5.8, pz, 0.85, 0.5, 0.85, ST.red, 0, undefined, Math.PI);
      rig.add(s, V(px, y + 3, pz), 0, 0, 1.6, i % 2);
    });
    rig.add(base, V(x, y, z));
    for (const s of [-1, 1]) {
      const a = new PropKit();
      arm(a, m, s, [s * 1.05, 1.2, 0.85], l.suit, l.skin);
      rig.add(a, w(m, s * 0.5, 1.62, 0), 0.45, 0, 0.4, s > 0 ? 0 : 1);
    }
  }
  // 4. Anonyme, clavier-isoloir : on ne voit qu'une tête et deux mains au-dessus du rideau
  {
    const l: Look = { suit: 0x3c4a86, tie: ST.pink, skin: 0xf6d7bb, glass: 0xff5fb5 };
    const m = at(-19, HZ - 12, 0.3);
    const booth = new PropKit();
    for (const s of [-1, 1]) booth.box(s * 1.15, 0, -0.1, 0.12, 2.7, 1.5, ST.steel, 0, m);
    booth.box(0, 2.7, -0.1, 2.5, 0.14, 1.6, ST.steel, 0, m);
    booth.box(0, 0, -0.8, 2.3, 2.7, 0.1, 0x8f9ac8, 0, m);
    for (let i = 0; i < 8; i++) booth.box(-0.98 + i * 0.28, 0.1, 0.62 + (i % 2) * 0.07, 0.28, 1.15, 0.08, i % 2 ? ST.orange : ST.orangeDark, 0, m);
    booth.box(0, 1.25, 0.72, 2.3, 0.12, 0.5, ST.white, 0, m);
    for (let i = 0; i < 9; i++) booth.box(-0.92 + i * 0.23, 1.37, 0.66, 0.1, 0.06, 0.3, ST.black, 0, m);
    rig.add(booth, w(m, 0, 0, 0));
    const k = new PropKit();
    musician(k, m, l);
    for (let i = 0; i < 5; i++) k.box(-0.24 + i * 0.12, 2.32, 0, 0.1, 0.3 + (i % 2) * 0.12, 0.2, ST.mint, 0, m);
    for (const s of [-1, 1]) arm(k, m, s, [s * 0.5, 1.5, 0.72], l.suit, l.skin);
    rig.add(k, w(m, 0, 0.2, 0), 0, 0.1, 0.45, 0.5);
  }
  // un pupitre de choriste vide, au nom de « l'absent » : une plante verte tient la note
  {
    const m = at(19, HZ - 11.5, -0.25);
    const k = new PropKit();
    k.cyl(0, 0, 0, 0.5, 0.7, ST.orange, m);
    for (let i = 0; i < 9; i++) k.beam(w(m, 0, 0.7, 0), w(m, Math.cos(i * 2.4) * 0.75, 1.7 + (i % 3) * 0.35, Math.sin(i * 2.4) * 0.6), 0.2 * M, i % 2 ? 0x3f9d6a : 0x57c07f, true);
    k.box(0, 1.45, 0.42, 0.75, 0.2, 0.12, ST.black, 0, m);
    k.box(0, 0.2, 0.5, 0.18, 0.5, 0.06, ST.red, 0, m);
    rig.add(k, w(m, 0, 0, 0), 0, 0.14, 0, 0);
    const mic = new PropKit();
    mic.cyl(0, 0, 0.95, 0.06, 1.8, ST.steel, m, 6);
    mic.prim('dome', 0, 1.8, 0.95, 0.15, 0.2, 0.15, ST.black, 0, m);
    rig.add(mic, w(m, 0, 0, 0));
  }
}

/** Huit-Gants, invitée : un instrument par tentacule, sur la scène ronde. Tournée vers la coursive et la montée. */
function octopus(rig: Rig): void {
  const S = 1.75;
  const m = frame(ISLE.x, ISLE.y, ISLE.z, Math.PI - 0.25, S);
  const [skin, dark] = [0xff7a9c, 0xd9547c];
  const k = new PropKit();
  k.prim('dome', 0, 3.1, 0, 2, 2.5, 1.8, skin, 0, m);
  k.prim('dome', 0, 3.15, 0, 2, 1.3, 1.8, skin, 0, m, Math.PI);
  for (const s of [-1, 1]) {
    k.prim('dome', s * 0.75, 3.7, 1.35, 0.6, 0.7, 0.4, ST.white, 0, m);
    k.prim('dome', s * 0.75, 3.72, 1.35, 0.6, 0.6, 0.4, ST.white, 0, m, Math.PI);
    k.box(s * 0.68, 3.55, 1.72, 0.3, 0.45, 0.12, ST.black, 0, m);
    k.box(s * 0.28, 2.35, 1.55, 0.5, 0.36, 0.2, ST.fry, 0, m);
  }
  k.box(0, 2.95, 1.68, 0.9, 0.16, 0.12, ST.black, 0, m);
  k.cyl(0, 5.35, 0, 1.0, 1.5, ST.black, m);
  k.cyl(0, 5.3, 0, 1.7, 0.18, ST.black, m);
  k.cyl(0, 5.5, 0, 1.04, 0.35, 0xff5fb5, m);
  rig.add(k, V(0, 0, 0).applyMatrix4(m), 0, 0.05, 0.5, 0);
  for (let i = 0; i < 8; i++) {
    const s = i < 4 ? -1 : 1;
    const e = (i % 4) / 3;
    const a = new PropKit();
    const p = (x: number, y: number, z: number): THREE.Vector3 => V(x, y, z).applyMatrix4(m);
    const [ex, ey] = [s * (2.6 + e * 0.5), 1.1 + e * 2.7];
    const [hx, hy] = [s * (3.6 + Math.sin(e * 3) * 1.1), 0.6 + e * 5.2];
    a.beam(p(s * 0.9, 2.2 + e * 0.8, 0.2), p(ex, ey, 0.5), 0.62 * S, i % 2 ? skin : dark, true);
    a.beam(p(ex, ey, 0.5), p(hx, hy, 0.8), 0.5 * S, i % 2 ? skin : dark, true);
    // gant de gardienne, puis l'instrument
    a.prim('box', hx, hy + 0.1, 0.8, 0.8, 0.8, 0.6, TONES[i % 4], 0, m);
    const [ix, iy, iz] = [hx + s * 0.75, hy + 0.35, 1.1];
    if (i % 8 === 0) for (const d of [0, 0.55]) a.prim('cyl8', ix, iy - 0.4 + d * 0.8, iz, 1, 0.12, 1, ST.fry, 0, m, 0.2); // cymbales
    if (i % 8 === 1) {
      a.box(ix, iy - 0.3, iz, 0.9, 1, 0.8, ST.red, 0, m); // accordéon
      a.box(ix - s * 0.75, iy - 0.3, iz, 0.6, 0.9, 0.7, ST.white, 0, m);
    }
    if (i % 8 === 2) a.prim('cone8', ix, iy + 0.5, iz, 0.65, 1.7, 0.65, ST.fry, 0, m, Math.PI * 0.85); // cornet
    if (i % 8 === 3) for (const f of [0, Math.PI]) a.prim('dome', ix, iy, iz, 0.5, 0.65, 0.5, ST.orange, 0, m, f); // maraca
    if (i % 8 === 4) {
      a.prim('cyl8', ix, iy, iz, 0.95, 0.7, 0.95, 0x4fd8ff, 0, m); // tambour
      a.prim('cyl8', ix, iy + 0.38, iz, 0.98, 0.08, 0.98, ST.white, 0, m);
    }
    if (i % 8 === 5) a.prim('torus', ix, iy, iz, 0.8, 0.8, 1.8, ST.fry, 0, m); // tambourin
    if (i % 8 === 6) {
      a.box(ix, iy - 0.4, iz, 0.55, 0.9, 0.4, ST.steel, 0, m); // cloche
      a.box(ix, iy - 0.6, iz, 0.8, 0.22, 0.6, ST.fry, 0, m);
    }
    if (i % 8 === 7) for (const [q, r] of [[0, 0], [2.1, 0], [4.2, 0]] as const) a.beam(p(ix + 0.75 * Math.cos(q), iy + 0.75 * Math.sin(q), iz), p(ix + 0.75 * Math.cos(q + 2.1), iy + 0.75 * Math.sin(q + 2.1), iz + r), 0.14 * S, ST.steel); // triangle
    rig.add(a, p(s * 0.9, 2.4 + e * 0.8, 0.2), 0, s * 0.13, 0.5, i * 0.5);
  }
}

/** Mur d'enceintes : caissons empilés ; les membranes mobiles (`stade:membranes`) sont posées devant. */
function stack(p: Part, m: THREE.Matrix4, w: number, rows: number, cones: THREE.Matrix4[] | null): void {
  for (let i = 0; i < rows; i++) {
    const y = i * 3.5;
    p.solid.box(0, y, 0, w, 3.4, 3, i % 2 ? 0x2b2e48 : 0x23263c, 0, m);
    p.solid.box(0, y, 1.5, w, 0.18, 0.1, ST.steelDark, 0, m);
    const n = Math.round(w / 3.5);
    for (let k = 0; k < n; k++) {
      const x = (k - (n - 1) / 2) * 3.5;
      if (cones) {
        p.solid.prim('cyl8', x, y + 1.75, 1.5, 1.5, 0.16, 1.5, ST.steel, 0, m, Math.PI / 2);
        cones.push(m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y + 1.75, 1.6)));
      } else {
        p.solid.prim('cyl8', x, y + 1.75, 1.6, 1.2, 0.16, 1.2, 0x494e74, 0, m, Math.PI / 2);
        p.solid.prim('cyl8', x, y + 1.75, 1.72, 0.45, 0.16, 0.45, ST.pink, 0, m, Math.PI / 2);
      }
    }
  }
}
function coneGeo(): THREE.BufferGeometry {
  const k = new PropKit();
  k.prim('cyl8', 0, 0, 0.05, 1.25, 0.14, 1.25, 0x5a6090, 0, undefined, Math.PI / 2);
  k.prim('cyl8', 0, 0, 0.18, 0.62, 0.22, 0.62, 0xff5fb5, 0, undefined, Math.PI / 2);
  return k.batch.build();
}

/** Au sol de la pelouse : murs d'enceintes des vagues, roadies, caisses. Rend les membranes, par vague. */
export function concertGround(p: Part, signs: Signs, site: Site): THREE.Matrix4[][] {
  const cones: THREE.Matrix4[][] = BASS_SITES.map(() => []);
  for (const [x, y, z, ry, w] of RELAYS) {
    const m = frame(x, y, z, ry);
    p.solid.box(0, -w / 4 - 0.7, -0.6, w + 1.6, w / 2 + 1.4, 1, 0x34384f, 0, m);
    for (const s of [-1, 1]) {
      p.solid.box(s * w * 0.38, w / 4, -0.6, 0.6, 47 - y - w / 4, 0.6, ST.steel, 0, m);
      stack(p, m.clone().multiply(frame(s * (w / 2 + 2.6), -5.2, -1.6)), 3.6, 3, null);
      p.solid.box(s * (w / 2 + 2.6), 5.3, -1.6, 0.5, 41.7 - y, 0.5, ST.steel, 0, m);
    }
  }
  // 0 : au milieu du premier virage, quatre faces
  const [ax, az] = BASS_SITES[0].at;
  p.solid.box(ax, -0.1, az, 6.6, 0.9, 6.6, ST.violetDark);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    stack(p, frame(ax + Math.sin(a) * 1.5, 0.8, az + Math.cos(a) * 1.5, a), 3.6, 3, cones[0]);
  }
  p.glow.box(ax, 11.4, az, 6, 0.5, 6, ST.pink);
  p.solid.prim('dome', ax, 11.9, az, 2, 1.6, 2, ST.fry);
  // 2 : au bord de la coursive, sur la tribune
  const [cx, cz] = BASS_SITES[2].at;
  p.solid.box(cx, 9.5, cz, 13, 4.2, 4.4, ST.violetDark);
  stack(p, frame(cx, 13.7, cz, Math.PI), 10.5, 2, cones[2]);
  // 3 : à l'est du slalom
  const [wx, wz] = BASS_SITES[3].at;
  p.solid.box(wx, -0.1, wz, 5, 0.9, 12, ST.violetDark);
  stack(p, frame(wx, 0.8, wz, -Math.PI / 2), 10.5, 3, cones[3]);
  signs.add('sifflets', wx - 1.75, 12.8, wz, -Math.PI / 2, 10.5);
  p.solid.box(wx - 1.2, 11.4, wz, 0.9, 2.9, 11, ST.black);
  // 1 : la sono de la boîte, déjà en place (props/stade/pitch.ts)
  for (const [x, z, ry] of [[14, -59, Math.PI], [30, -59, Math.PI], [13, -49, 0.5], [31, -49, -0.5]] as const) cones[1].push(frame(x, PIT_Y + 1.68 + 1.2, z, ry, 0.88).multiply(new THREE.Matrix4().makeTranslation(0, 0, 1.55)));

  // roadies au repos et caisses, le long de la pelouse
  const roadie = (x: number, z: number, ry: number, s = 1.5): THREE.Matrix4 => {
    const m = frame(x, -0.05, z, ry, s);
    person(p.solid, m, { shirt: ST.black, pants: 0x3c4a86, hat: ST.fry, skin: z % 2 > 1 ? 0x8a5a3a : 0xd9a37a });
    p.solid.box(0, 1.2, 0.29, 0.5, 0.3, 0.04, ST.mint, 0, m);
    return m;
  };
  const crate = (x: number, y: number, z: number, w: number, h: number, c: number): void => {
    p.solid.box(x, y, z, w, h, 2.6, c);
    for (const e of [0, h - 0.2]) p.solid.box(x, y + e, z, w + 0.15, 0.2, 2.75, ST.steel);
  };
  for (const [z, c] of [[26, ST.violetDark], [58, 0x0f6f84]] as const) {
    if (Math.abs(site.road(60, z).lat) < ROAD_HALF_WIDTH + 6) continue;
    crate(60, 0, z, 5, 2.6, c);
    crate(60.6, 2.6, z, 3.4, 2, ST.red);
    crate(60, 0, z + 4, 4, 2.2, ST.steelDark);
    const m = roadie(56, z + 1, -Math.PI / 2, 2.2);
    p.solid.beam(V(0.6, 1.5, 0.2).applyMatrix4(m), V(1.1, 0.8, 0.6).applyMatrix4(m), 0.4, ST.black);
  }
  signs.add('bancs', 58.3, 6, 26, -Math.PI / 2, 9);
  // enrouleur de câble géant et son roadie, à la place du but
  const reel = frame(27, 0, 43, 0.5);
  for (const s of [-1, 1]) p.solid.prim('cyl8', s * 1.7, 3.2, 0, 3.2, 0.4, 3.2, ST.wood, 0, reel, 0, Math.PI / 2);
  p.solid.prim('cyl8', 0, 3.2, 0, 2.3, 3.1, 2.3, ST.red, 0, reel, 0, Math.PI / 2);
  roadie(31.5, 46, -0.6, 2.2);
  roadie(21.5, 46.5, 0.7, 2.2);
  return cones;
}

/** Scène, écran, passerelle et scène ronde, sur la demi-pelouse. */
function deck(p: Part, l: Part): void {
  const { x0, x1, z0, z1, y } = DECK;
  const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  p.solid.box(mx, 0, mz, x1 - x0, y, z1 - z0, 0x2b2550);
  p.solid.box(mx, y - 0.25, mz, x1 - x0 + 0.6, 0.27, z1 - z0 + 0.6, 0x4a3f8c);
  // nez de scène : damier de lampes, visible depuis la pelouse
  for (let i = 0; i < 28; i++) l.solid.box(x0 + 1 + i * 2, 0.35, z1 + 0.35, 1.7, 1.5, 0.3, led(i));
  for (let i = 0; i < 12; i++) for (const s of [x0 - 0.3, x1 + 0.3]) l.solid.box(s, 0.35, z0 + 1 + i * 2, 0.3, 1.5, 1.7, led(i));
  // sol en grandes dalles
  for (let i = 0; i < 14; i++) for (let k = 0; k < 6; k++) if ((i + k) % 2) p.solid.box(x0 + 2 + i * 4, y, z0 + 2 + k * 4, 3.8, 0.05, 3.8, 0x6a5ac0);
  // écran à deux faces : cadre épais
  const { y: sy, w, h, z } = SCREEN;
  p.solid.box(0, sy - h / 2 - 0.8, z, w + 2.4, 0.8, 1.6, ST.steelDark);
  p.solid.box(0, sy + h / 2, z, w + 2.4, 0.8, 1.6, ST.steelDark);
  p.solid.box(0, sy - h / 2, z, w, h, 0.5, ST.black);
  // rideau sombre sous l'écran : les musiciens s'y découpent
  for (let i = 0; i < 19; i++) p.solid.box(-18 + i * 2, y, z + (i % 2) * 0.25, 2, sy - h / 2 - y - 0.8, 0.5, i % 2 ? 0x2a2257 : 0x221b48);
  for (const s of [-1, 1]) {
    p.solid.box(s * (w / 2 + 0.6), y, z, 1.2, sy + h / 2 - y, 1.6, ST.steelDark);
    for (let i = 0; i < 13; i++) for (const f of [-1, 1]) l.solid.box(s * (w / 2 + 0.6), y + 1 + i * 2, z + f * 0.85, 0.8, 1.6, 0.15, led(i));
    // tours et pont de projecteurs
    for (const zz of [z0 + 1, z1 - 1]) p.solid.box(s * 29.4, 0, zz, 1.2, 31.5, 1.2, ST.steel);
    p.solid.box(s * 29.4, 30.5, mz, 1.4, 1.4, z1 - z0, ST.steel);
    stack(p, frame(s * 25.6, y, z1 - 2.4, -s * 0.12), 3.6, 4, null);
    stack(p, frame(s * 24.6, y, z0 + 1.2, Math.PI + s * 0.12), 3.6, 4, null);
  }
  for (const zz of [z0 + 1, z1 - 1]) {
    p.solid.box(0, 31, zz, 60, 1.3, 1.3, ST.steel);
    for (let i = 0; i < 13; i++) {
      p.solid.box(-27 + i * 4.5, 29.6, zz, 1.5, 1.5, 1.5, ST.black);
      l.solid.prim('dome', -27 + i * 4.5, 29.6, zz, 0.95, 0.7, 0.95, led(i), 0, undefined, Math.PI);
    }
  }
  // passerelle lumineuse jusqu'à la scène ronde
  const [ra, rb] = [ISLE.z + ISLE.r - 1, z0];
  p.solid.box(ISLE.x, 0, (ra + rb) / 2, 5.6, ISLE.y, rb - ra, 0x2b2550);
  for (let i = 0; ra + 1 + i * 2 < rb; i++) {
    l.solid.box(ISLE.x, ISLE.y, ra + 1 + i * 2, 4.2, 0.12, 1.5, led(i >> 1, 0.85));
    for (const s of [-1, 1]) l.solid.box(ISLE.x + s * 2.9, 0.5, ra + 1 + i * 2, 0.25, 0.8, 1.7, led(i));
  }
  p.solid.cyl(ISLE.x, 0, ISLE.z, ISLE.r, ISLE.y, 0x2b2550);
  p.solid.cyl(ISLE.x, ISLE.y, ISLE.z, ISLE.r - 1.2, 0.08, 0x6a5ac0);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    l.solid.box(ISLE.x + Math.cos(a) * (ISLE.r + 0.05), 0.35, ISLE.z + Math.sin(a) * (ISLE.r + 0.05), 0.3, 1.1, 2, led(i), -a);
  }
  // dalles lumineuses en rayons autour de la scène ronde
  for (let r = 0; r < 3; r++)
    for (let i = 0; i < 14 + r * 4; i++) {
      const a = (i / (14 + r * 4)) * Math.PI * 2 + r * 0.2;
      const d = ISLE.r + 3.4 + r * 4.4;
      const [x, zz] = [ISLE.x + Math.cos(a) * d, ISLE.z + Math.sin(a) * d];
      if (Math.abs(x - ISLE.x) < 4.4 && zz > ISLE.z) continue;
      if (zz < -HZ + 1.6) continue;
      l.solid.box(x, 0.06, zz, 2.6, 0.08, 1.7, led(i + r, 0.75), -a);
    }
  // caisses et un roadie qui déroule son câble
  for (const [x, zz, c] of [[27, -12, ST.red], [31, -16, ST.violetDark], [-34, 2, 0x0f6f84], [-31, -4, ST.fry]] as const) {
    p.solid.box(x, 0, zz, 4, 2.6, 3, c, 0.2);
    p.solid.box(x, 2.5, zz, 4.2, 0.25, 3.2, ST.steel, 0.2);
  }
  const m = frame(24, 0, -22, Math.PI, 2.2);
  person(p.solid, m, { shirt: ST.black, pants: 0x3c4a86, hat: ST.fry });
  for (let i = 0; i < 9; i++) p.solid.beam(V(24 - i * 2.2, 0.2, -24 - Math.sin(i) * 1.6), V(21.8 - i * 2.2, 0.2, -24 - Math.sin(i + 1) * 1.6), 0.3, ST.fry);
}

/** Écrans (x, y, z, cap, largeur) dans un même maillage ; tous montrent la même image de l'atlas. */
function screens(mat: THREE.Material, name: string, list: ReadonlyArray<readonly [number, number, number, number, number]>): THREE.Mesh {
  const [pos, uv]: [number[], number[]] = [[], []];
  const put = (x: number, y: number, z: number, ry: number, w: number): void => {
    const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), V(1, 1, 1));
    const h = w / 2;
    const q = [V(-w / 2, -h / 2, 0), V(w / 2, -h / 2, 0), V(w / 2, h / 2, 0), V(-w / 2, h / 2, 0)].map((c) => c.applyMatrix4(m));
    const v0 = 1 - 2 / SCREENS;
    const t = [[0.002, v0 + 0.002], [0.498, v0 + 0.002], [0.498, 0.998], [0.002, 0.998]];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(q[k].x, q[k].y, q[k].z);
      uv.push(t[k][0], t[k][1]);
    }
  };
  for (const q of list) put(...q);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = name;
  mesh.userData.bankAware = true;
  return mesh;
}

/** Image de l'écran à l'instant `time` : une toutes les huit noires. */
export const screenAt = (time: number): number => Math.floor(Math.max(0, time) / (BEAT * 8)) % SCREENS;

/** Boule à facettes qui roule à la place du ballon : même rayon. */
export function facetBall(r: number): THREE.BufferGeometry {
  const k = new PropKit();
  const [rows, cols] = [9, 16];
  const at = (i: number, j: number): THREE.Vector3 => {
    const [e, a] = [(j / rows) * Math.PI - Math.PI / 2, (i / cols) * Math.PI * 2];
    return V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).multiplyScalar(r);
  };
  const tones = [0xffffff, 0xcfe6ff, 0x8fb4ff, 0xffffff, 0xff9ad0, 0xb9c4e8, 0xfff0b0].map(C);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      const n = V(0, 0, 0).add(q[0]).add(q[1]).add(q[2]).add(q[3]).normalize();
      const c = tones[(i * 3 + j * 5 + ((i * j) % 3)) % tones.length];
      if (j < rows - 1) k.batch.tri(q[0], q[2], q[3], c, n);
      if (j > 0) k.batch.tri(q[0], q[1], q[2], c, n);
    }
  return k.batch.build();
}
/** Caisse à roulettes qui a perdu son roadie : même gabarit que la tondeuse-robot. */
export function rollingCase(): THREE.BufferGeometry {
  const k = new PropKit();
  k.box(0, 0.45, 0, 2.3, 1.9, 2.9, ST.violet);
  for (const y of [0.45, 1.3, 2.2]) k.box(0, y, 0, 2.45, 0.18, 3.05, ST.steel);
  for (const x of [-1, 1]) for (const z of [-1.2, 1.2]) k.prim('cyl8', x * 0.95, 0.3, z, 0.36, 0.3, 0.36, ST.black, 0, undefined, 0, Math.PI / 2);
  for (const s of [-1, 1]) {
    k.box(s * 0.5, 1.5, 1.5, 0.5, 0.5, 0.1, ST.white);
    k.box(s * 0.5, 1.6, 1.56, 0.2, 0.26, 0.1, ST.black);
  }
  k.box(0, 1.02, 1.5, 0.8, 0.16, 0.1, ST.fry);
  k.cyl(0, 2.35, -0.6, 0.07, 1.3, ST.steel, undefined, 6);
  k.box(0.45, 3.2, -0.6, 0.9, 0.6, 0.08, ST.mint);
  return k.batch.build();
}

/** Ce que le concert ajoute au spectacle (`installShow`). */
export interface Concert {
  /** Posés sur la demi-pelouse, dans son repère. */
  readonly onLid: THREE.Object3D[];
  readonly fixed: THREE.Object3D[];
  readonly lights: Lights;
  update(time: number, calm: boolean): void;
}
export function createConcert(mats: Mats, lights: Lights, bass: Bass, cones: readonly THREE.Matrix4[][]): Concert {
  const [solid, lamps] = [new Part('scene', 'pelouse'), new Part('lampes')];
  deck(solid, lamps);
  const rig = new Rig();
  band(rig);
  octopus(rig);
  const map = screenAtlas();
  const screenMat = new THREE.MeshBasicMaterial(map ? { map, fog: false } : { color: 0xff5fb5 });
  const lampMesh = new THREE.Mesh(lamps.solid.batch.build(), ledMaterial(lights));
  lampMesh.name = 'stade:lampes';
  lampMesh.userData.bankAware = true;
  const list = cones.flatMap((c, i) => c.map((m) => ({ m, i })));
  const membranes = new THREE.InstancedMesh(coneGeo(), mats.toon, list.length);
  membranes.name = 'stade:membranes';
  membranes.userData.bankAware = true;
  membranes.frustumCulled = false;
  const [m4, s4] = [new THREE.Matrix4(), new THREE.Matrix4()];
  let frameShown = -1;
  return {
    onLid: [...solid.build(mats), lampMesh, rig.build(rigMaterial(mats.toon, lights)), screens(screenMat, 'stade:ecrans', [[0, SCREEN.y, SCREEN.z + 0.35, 0, SCREEN.w], [0, SCREEN.y, SCREEN.z - 0.35, Math.PI, SCREEN.w]])],
    fixed: [membranes, bass.mesh, screens(screenMat, 'stade:relais', RELAYS)],
    lights,
    update: (time, calm) => {
      setLights(lights, time, calm);
      bass.draw();
      for (let k = 0; k < list.length; k++) {
        const push = bass.push(list[k].i);
        const s = 1 + 0.12 * push;
        membranes.setMatrixAt(k, m4.copy(list[k].m).multiply(s4.makeScale(s, s, 1 + 3.2 * push)));
      }
      membranes.instanceMatrix.needsUpdate = true;
      const f = screenAt(time);
      if (f !== frameShown && map) map.offset.set((f % 2) * 0.5, -Math.floor(f / 2) / (SCREENS / 2));
      frameShown = f;
    },
  };
}
