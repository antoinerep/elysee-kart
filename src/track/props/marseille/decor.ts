/**
 * Marseille — décor complet de la « Corniche de la Bonne Mère » : monuments, rangées de maisons quartier par quartier,
 * Vieux-Port, ponts, corniche, raccourci, places et passants. Les outils (rangées, arbres, foule) sont dans `ville.ts`.
 *
 * Rien ne dépasse la chaussée sous le vol plané, rien ne monte côté mer, l'intérieur des virages reste bas.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { BuiltTrack } from '../../TrackBuilder';
import { mulberry32 } from '../../TrackBuilder';
import { addPigeons } from '../common/crowd';
import { dropUndersides } from '../common/groundDetail';
import { cullBeyond } from '../common/sectors';
import { PropKit } from '../londres/kit';
import { bench as parkBench, ledge } from '../londres/street';
import { lamp, linen, planter } from '../rome/street';
import { FLIGHT_POINTUS, flightSigns } from './flight';
import {
  buildGulls,
  cypressGeometry,
  palmGeometry,
  planeTreeGeometry,
  pointuGeometry,
  sailboatGeometry,
  umbrellaPineGeometry,
} from './instances';
import { MRS, marseilleMaterial, placeY, triCountOf, whiteVertexColors } from './kit';
import { AUFFES, CHANNEL, CITY_Y, MARSEILLE, PORT, SEA_Y, coastX } from './layout';
import { calanques, chateauIf, fortSaintJean, frioul, laMajor, mucem, notreDameDeLaGarde, ombriere, reformes, saintNicolas } from './monuments';
import { cleared, stageSardine, type SardineStage } from './sardine';
import type { MarseilleTerrain, StairBand } from './terrain';
import { COLLINE, PANIER_ST, PORT_ST, QUAIS, TOITS, VILLAS, VILLE, type TownStyle } from './town';
import { MarseilleVille, rect } from './ville';
import type { Steps } from '../../../core/steps';

export interface MarseilleDecorInput {
  track: BuiltTrack;
  terrain: MarseilleTerrain;
  /** Ponts : plages d'abscisse [s0, s1] (viaduc des Auffes, pont de la passe). */
  auffes: [number, number];
  passe: [number, number];
  /** Abscisse (m) du pied du tremplin de vol plané. */
  flightRampS: number;
  stairs: StairBand;
  /** Variante « La sardine a bouché le port ». */
  sardine?: boolean;
}

export interface MarseilleDecor {
  meshes: THREE.Object3D[];
  /** Décor fixe à fusionner avec les murs de piste (même matériau). */
  statics: THREE.Mesh;
  ville: MarseilleVille;
  /** Places du spectacle, variante « sardine » seulement. */
  sardine?: SardineStage;
  ferry: THREE.Mesh;
  /** Trajet du ferry-boat (traversée nord-sud du Vieux-Port). */
  ferryPath: { x: number; zMin: number; zMax: number };
  stats: { staticTriangles: number; houses: number; trees: number; boats: number; people: number };
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _c = new THREE.Color();

interface Inst {
  x: number;
  y: number;
  z: number;
  yaw: number;
  sx: number;
  sy: number;
  sz: number;
  color?: number;
}

function instanced(name: string, geo: THREE.BufferGeometry, mat: THREE.Material, list: Inst[], shadow: boolean): THREE.InstancedMesh {
  whiteVertexColors(geo);
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  mesh.name = name;
  list.forEach((it, i) => {
    _e.set(0, it.yaw, 0);
    _q.setFromEuler(_e);
    _m.compose(_p.set(it.x, it.y, it.z), _q, _s.set(it.sx, it.sy, it.sz));
    mesh.setMatrixAt(i, _m);
    mesh.setColorAt(i, _c.setHex(it.color ?? 0xffffff));
  });
  mesh.count = list.length;
  mesh.castShadow = shadow;
  mesh.receiveShadow = shadow;
  mesh.computeBoundingSphere();
  return mesh;
}

/**
 * Exemplaires d'un modèle (lacet + échelle uniforme) fondus en un seul maillage à verser dans le décor fixe : pas de draw
 * call de plus, et le tri par secteur écarte ceux qui sont hors champ.
 */
function fused(geo: THREE.BufferGeometry, list: ReadonlyArray<{ x: number; y: number; z: number; yaw: number; s: number; color?: number }>): THREE.BufferGeometry {
  const src = geo.index ? geo.toNonIndexed() : geo;
  const [P, N, C] = ['position', 'normal', 'color'].map((k) => src.getAttribute(k).array as Float32Array);
  const n = P.length;
  const [p, q, c] = [0, 1, 2].map(() => new Float32Array(n * list.length));
  let o = 0;
  for (const it of list) {
    const co = Math.cos(it.yaw);
    const si = Math.sin(it.yaw);
    _c.setHex(it.color ?? 0xffffff);
    for (let i = 0; i < n; i += 3, o += 3) {
      p[o] = it.x + (P[i] * co + P[i + 2] * si) * it.s;
      p[o + 1] = it.y + P[i + 1] * it.s;
      p[o + 2] = it.z + (P[i + 2] * co - P[i] * si) * it.s;
      q[o] = N[i] * co + N[i + 2] * si;
      q[o + 1] = N[i + 1];
      q[o + 2] = N[i + 2] * co - N[i] * si;
      c[o] = C[i] * _c.r;
      c[o + 1] = C[i + 1] * _c.g;
      c[o + 2] = C[i + 2] * _c.b;
    }
  }
  const out = new THREE.BufferGeometry();
  for (const [k, a] of [['position', p], ['normal', q], ['color', c]] as const) out.setAttribute(k, new THREE.BufferAttribute(a, 3));
  return out;
}

const HULLS = [0x2f7fc0, 0xd8402e, 0x2f9a6a, 0xf2c230, 0x2a4f8a, 0xe8e3d6, 0x37a7b8];
const BLOOMS = [0xd8343a, 0xe0489a, 0xf08a3a, 0xf6e27a];

export function* buildMarseilleDecor(input: MarseilleDecorInput): Steps<MarseilleDecor> {
  const { track, terrain, stairs } = input;
  const spline = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;
  const rand = mulberry32(1660);
  const k = new PropKit();
  const gold = new PropKit();
  yield;
  const ville = new MarseilleVille(track, terrain, stairs, k, input.flightRampS, rand);
  yield;
  const { skin } = ville;
  const hAt = (x: number, z: number): number => terrain.heightAt(x, z);
  const sAt = (x: number, z: number): number => ville.sAt(x, z);
  const trackDist = (x: number, z: number): number => ville.dist(x, z);
  const frame = (s: number): { p: THREE.Vector3; t: THREE.Vector3; r: THREE.Vector3 } => {
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    spline.frameAt(((s % L) + L) % L, p, t, r);
    return { p, t, r };
  };
  const inS = (s: number, r: [number, number]): boolean => s >= r[0] && s <= r[1];
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length) % arr.length];
  const groundMin = (x: number, z: number, r: number): number =>
    Math.min(hAt(x, z), hAt(x + r, z + r), hAt(x - r, z + r), hAt(x + r, z - r), hAt(x - r, z - r));
  const g = MARSEILLE.garde;
  const cb = MARSEILLE.canebiere;
  const mj = MARSEILLE.major;

  // ------------------------------------------------------------------ Emprises des monuments et des places
  ville.reserveDisk(g.x, g.z, 33);
  ville.reserve(rect(mj.x - 34, mj.z - 15, mj.x + 33, mj.z + 15));
  ville.keepOpen(rect(-365, -198, -300, -152)); // parvis de la Major
  ville.reserve(rect(MARSEILLE.reformes.x - 32, MARSEILLE.reformes.z - 14, 330, MARSEILLE.reformes.z + 14));
  ville.reserveDisk(MARSEILLE.saintNicolas.x, MARSEILLE.saintNicolas.z, 32);
  ville.reserve(rect(MARSEILLE.fort.x0 - 1, MARSEILLE.fort.z0 - 1, MARSEILLE.fort.x1 + 1, MARSEILLE.fort.z1 + 1));
  ville.reserve(rect(-198, -270, -162, -234)); // Vieille Charité
  ville.keepOpen(rect(-22, -98, 14, -34)); // ombrière
  ville.keepOpen(rect(14, cb.z - cb.half, cb.x1 + 30, cb.z + cb.half)); // Canebière
  ville.keepOpen(rect(-186, 52, -137, 92)); // boulodrome
  ville.keepOpen(rect(-300, -168, -281, -150)); // savonnerie
  ville.keepOpen(rect(-73, -166, -55, -150)); // four à navettes
  ville.keepOpen(rect(-266, -84, -186, -58)); // esplanade du fort

  // ------------------------------------------------------------------ Monuments
  notreDameDeLaGarde(k, skin, gold, g.y);
  const f0 = MARSEILLE.fort;
  const fortY = Math.max(CITY_Y, hAt((f0.x0 + f0.x1) / 2, (f0.z0 + f0.z1) / 2));
  const fortTop = fortSaintJean(k, fortY);
  // moellons ocre sur les remparts et la tour du roi René
  for (const [a, b] of [[[f0.x0, f0.z1], [f0.x1, f0.z1]], [[f0.x1, f0.z1], [f0.x1, f0.z0]], [[f0.x1, f0.z0], [f0.x0, f0.z0]], [[f0.x0, f0.z0], [f0.x0, f0.z1]]] as const) {
    const n = 0.06;
    const ox = Math.sign(a[0] - (f0.x0 + f0.x1) / 2) * (a[0] === b[0] ? n : 0);
    const oz = Math.sign(a[1] - (f0.z0 + f0.z1) / 2) * (a[1] === b[1] ? n : 0);
    for (let r = 0; r < 3; r++) ville.wall([a[0] + ox, a[1] + oz], [b[0] + ox, b[1] + oz], fortY - 3.5 + r * 4.16, fortY - 3.5 + (r + 1) * 4.16, 'rempart', 8);
  }
  {
    const [x, z] = [f0.x0 + 9, f0.z1 - 8];
    for (const [a, b] of [[[-6, 6], [6, 6]], [[6, 6], [6, -6]], [[6, -6], [-6, -6]], [[-6, -6], [-6, 6]]] as const) {
      const e = 1.012;
      for (let r = 0; r < 4; r++) ville.wall([x + a[0] * e, z + a[1] * e], [x + b[0] * e, z + b[1] * e], fortY + 8 + r * 4, fortY + 12 + r * 4, 'rempart', 6);
    }
    for (const yy of [13, 18]) k.box(x - 6.05, fortY + yy, z, 0.12, 2.2, 0.9, MRS.window);
  }
  mucem(k, fortTop + 1);
  laMajor(k, skin, hAt(mj.x, mj.z) + 0.1);
  ombriere(k, 0);
  reformes(k, CITY_Y);
  chateauIf(k);
  frioul(k);
  saintNicolas(k, hAt(MARSEILLE.saintNicolas.x, MARSEILLE.saintNicolas.z));
  calanques(k, coastX);
  // Vieille Charité (galeries à arcades, chapelle à coupole ovale au cœur du Panier)
  {
    const [cx, cz] = [-180, -252];
    const y = groundMin(cx, cz, 18) - 0.2;
    ville.blocks.block(rect(cx - 17, cz - 18, cx + 17, cz - 12), y, 11, { facades: ['loggias'], bay: 11, roof: 'flat', roofCell: 'tuiles', roofColors: [0xd9a68a], roofHeight: 0, tints: [0xffe2d2], chimneys: 0 });
    ville.blocks.block(rect(cx - 17, cz + 12, cx + 17, cz + 18), y, 11, { facades: ['loggias'], bay: 11, roof: 'flat', roofCell: 'tuiles', roofColors: [0xd9a68a], roofHeight: 0, tints: [0xffe2d2], chimneys: 0 });
    for (const dx of [-15, 15]) k.box(cx + dx, y - 3, cz, 4, 14, 24, 0xe6b89a);
    k.prim('cyl8', cx, y + 5.5, cz, 6.5, 17, 5, 0xecc8ad);
    k.prim('dome', cx, y + 14, cz, 6.5, 5.5, 5, 0xd9a68a);
  }

  // ------------------------------------------------------------------ Ruelles en escalier, avant les rangées
  const sLoop = sAt(-222, -170);
  ville.alley(sAt(-262, -140), -1, 1.7, 17);
  ville.alley(sAt(-178, -196), -1, 1.7, 17);
  ville.alley(sAt(-92, -140), -1, 1.7, 17);
  ville.alley(sAt(-202, 134), 1, 2, 17);
  ville.alley(sAt(-205, 256), -1, 3, 18);
  yield;

  // ------------------------------------------------------------------ Rangées le long de la piste
  // Quai des Belges et Rive-Neuve : immeubles hauts derrière les terrasses
  ville.roadRow(sAt(-24, -138), L + 4, -1, 7, QUAIS);
  ville.roadRow(38, sAt(-134, 38), -1, 8, QUAIS);
  // Le Panier : deux côtés, boucle comprise
  const s0 = sAt(-296, -140);
  ville.roadRow(s0, sAt(-26, -138), -1, 1.7, PANIER_ST);
  ville.roadRow(s0 - 6, sAt(-30, -138), 1, 1.7, PANIER_ST);
  // Escaliers du raccourci : maisons serrées des deux côtés
  const st = stairs.half + 1.5;
  const low: TownStyle = { ...PANIER_ST, h: [8.6, 10.8], depth: 8.5 };
  ville.lineRow([stairs.x0 + 8, stairs.z - st], [stairs.x1 - 8, stairs.z - st], -1, low, { dress: true });
  ville.lineRow([stairs.x0 + 8, stairs.z + st], [stairs.x1 - 8, stairs.z + st], 1, low, { dress: true });
  // Montée de la Bonne Mère : maisons côté ouest, puis tout le tour de l'épingle
  const mont: TownStyle = { ...PANIER_ST, facades: ['jauneFleur', 'roseLinge', 'cremeBleu', 'bleuCigale', 'soleil', 'blancVert', 'terreNavette', 'lavande', 'ocreSavon'], h: [8.4, 10.8] };
  ville.roadRow(sAt(-202, 72), sAt(-172, 189), 1, 2, mont);
  ville.roadRow(sAt(-202, 92), sAt(-202, 112), -1, 2, mont);
  ville.roadRow(sAt(-130, 128), sAt(-130, 156), -1, 2.2, mont);
  // Haut de la colline et descente vers la mer : villas et jardins
  ville.roadRow(sAt(-140, 249), sAt(-268, 256), -1, 3, { ...VILLAS, garden: 0.16 });
  ville.roadRow(sAt(-190, 256), sAt(-350, 228), 1, 3, VILLAS);
  ville.roadRow(sAt(-357, 212), sAt(-360, 150), 1, 3.5, VILLAS);
  yield;
  // Quai du Port : façades de pierre dorée face au bassin
  ville.lineRow([-262, -86], [-22, -86], -1, PORT_ST, { dress: true });
  // Canebière : deux rangées jusqu'aux Réformés
  ville.lineRow([31, cb.z - cb.half - 0.5], [306, cb.z - cb.half - 0.5], -1, QUAIS);
  ville.lineRow([31, cb.z + cb.half + 0.5], [306, cb.z + cb.half + 0.5], 1, QUAIS);
  // Fonds du boulodrome
  ville.lineRow([-136, 60], [-136, 92], -1, mont, { dress: true });
  ville.lineRow([-186, 93], [-138, 93], 1, mont, { dress: true, maxTop: 15.5 });

  // ------------------------------------------------------------------ Collines et quartiers étagés
  ville.terraces('x', 1, -262, -127, -22, -97.5, 3.4, TOITS);
  ville.terraces('x', 1, -206, -186, -154, -152, 1.5, TOITS);
  yield;
  ville.terraces('x', 1, -346, -336, 60, -153, 3.6, TOITS);
  yield;
  ville.terraces('x', 1, 34, -200, 120, -46, 5, VILLE);
  ville.terraces('x', -1, 34, 10, 120, 60, 5, VILLE);
  ville.terraces('x', -1, -218, 70, -122, 104, 3, COLLINE, { maxTop: 15.5 });
  ville.terraces('x', -1, -118, 72, 80, 164, 4, COLLINE);
  ville.terraces('x', -1, -40, 168, 80, 300, 5, COLLINE);
  ville.terraces('x', -1, -186, 209, -150, 240, 5, { ...VILLAS, garden: 0.2 });
  yield;
  ville.terraces('x', -1, -372, 285, 60, 372, 3.6, COLLINE);
  ville.terraces('z', -1, -328, 44, -214, 240, 5, { ...COLLINE, garden: 0.22 });

  // ------------------------------------------------------------------ Vieux-Port : quais, pontons, bateaux
  const quaySlab = (x0: number, x1: number, z0: number, z1: number): void => {
    const xm = (x0 + x1) / 2;
    const zm = (z0 + z1) / 2;
    const y = Math.max(CITY_Y + 0.05, Math.min(hAt(xm, zm), 1.2));
    k.box(xm, SEA_Y - 1.5, zm, x1 - x0, y - SEA_Y + 1.5, z1 - z0, MRS.quay);
    k.box(xm, y, zm, x1 - x0 + 0.02, 0.12, z1 - z0 + 0.1, MRS.limestone);
  };
  // pourtour du bassin
  for (let x = PORT.x0; x < PORT.x1; x += 12) {
    quaySlab(x, Math.min(PORT.x1, x + 12), PORT.z0 - 9, PORT.z0);
    quaySlab(x, Math.min(PORT.x1, x + 12), PORT.z1, PORT.z1 + 3.2);
  }
  for (let z = PORT.z0; z < PORT.z1; z += 12) quaySlab(PORT.x1, PORT.x1 + (z > 8 ? 2.6 : 6.8), z, Math.min(PORT.z1, z + 12)); // plus étroit à la corde du virage
  // rives de la passe (jusqu'au pied de la Corniche)
  for (let x = -335; x < CHANNEL.x1; x += 12) {
    quaySlab(x, x + 12, CHANNEL.z0 - 6, CHANNEL.z0);
    quaySlab(x, x + 12, CHANNEL.z1, CHANNEL.z1 + 6);
  }
  for (const [a, b] of [[[PORT.x0, PORT.z0], [PORT.x1, PORT.z0]], [[PORT.x1, PORT.z0], [PORT.x1, PORT.z1]], [[PORT.x1, PORT.z1], [PORT.x0, PORT.z1]], [[CHANNEL.x1, CHANNEL.z1], [-335, CHANNEL.z1]], [[-335, CHANNEL.z0], [CHANNEL.x1, CHANNEL.z0]]] as const) {
    // parements face à l'eau
    const dx = Math.sign(b[0] - a[0]) * 0.06;
    const dz = Math.sign(b[1] - a[1]) * 0.06;
    ville.wall([a[0] - dz, a[1] + dx], [b[0] - dz, b[1] + dx], SEA_Y - 0.6, CITY_Y + 0.1, 'quai', 8);
  }
  // pontons + bateaux (la voie du ferry, x ≈ −108, reste libre)
  const boats: Inst[] = [];
  const pointus: Inst[] = [];
  const ferryX = -108;
  const pontoon = (x: number, z0: number, z1: number): void => {
    k.box(x, SEA_Y - 0.4, (z0 + z1) / 2, 2.2, 0.9, Math.abs(z1 - z0), 0x9b8466);
    const dir = Math.sign(z1 - z0);
    for (let z = z0 + dir * 5; dir > 0 ? z < z1 - 2 : z > z1 + 2; z += dir * 4.4) {
      for (const side of [-1, 1]) {
        if (rand() < 0.12) continue;
        const bx = x + side * 5.4;
        if (Math.abs(bx - ferryX) < 9) continue;
        boats.push({ x: bx, y: SEA_Y, z, yaw: side > 0 ? Math.PI / 2 : -Math.PI / 2, sx: 0.85 + rand() * 0.3, sy: 0.8 + rand() * 0.45, sz: 0.85 + rand() * 0.3 });
      }
    }
  };
  for (const x of [-172, -150, -128, -86, -64, -42]) pontoon(x, PORT.z1, PORT.z1 - 34);
  for (const x of [-166, -140, -80, -54, -30]) pontoon(x, PORT.z0, PORT.z0 + 28);
  // pointus le long du quai des Belges (devant les poissonniers) et dans le Vallon des Auffes
  const pointu = (x: number, z: number, yaw: number, color = pick(HULLS)): void => void pointus.push({ x, y: SEA_Y, z, yaw, sx: 1, sy: 1, sz: 1, color });
  for (let z = PORT.z0 + 7; z < PORT.z1 - 5; z += 4.6) if (rand() > 0.12) pointu(PORT.x1 - 4, z, Math.PI / 2 + (rand() - 0.5) * 0.2);
  yield;
  for (let i = 0; i < 9; i++) {
    const x = AUFFES.x1 - 4 - (i % 3) * 4.5;
    const z = AUFFES.z0 + 5 + Math.floor(i / 3) * 9.5;
    if (trackDist(x, z) >= W + 1) pointu(x, z, Math.PI / 2 + (rand() - 0.5) * 0.4);
  }
  for (let x = -326; x < -262; x += 9) for (const z of [CHANNEL.z0 + 2.4, CHANNEL.z1 - 2.4]) if (rand() < 0.75) pointu(x, z, Math.PI / 2 + (rand() - 0.5) * 0.1);
  FLIGHT_POINTUS.forEach(([x, z, yaw], i) => pointu(x, z, yaw, HULLS[i % HULLS.length]));

  // ------------------------------------------------------------------ Ponts : viaduc des Auffes, pont de la passe
  const bridge = (range: [number, number], arches: number, stone: boolean): void => {
    const [s0, s1] = range;
    const n = Math.ceil((s1 - s0) / 3);
    for (let i = 0; i < n; i++) {
      const sa = s0 + ((s1 - s0) * i) / n;
      const sb = s0 + ((s1 - s0) * (i + 1)) / n;
      const fa = frame(sa);
      const fb = frame(sb);
      const ya = spline.surfaceY(sa, 0);
      const yb = spline.surfaceY(sb, 0);
      const mid = fa.p.clone().lerp(fb.p, 0.5);
      const yaw = Math.atan2(fb.p.x - fa.p.x, fb.p.z - fa.p.z);
      const len = fa.p.distanceTo(fb.p) + 0.05;
      const ym = (ya + yb) / 2;
      // tablier (sous la chaussée) + corniches latérales
      k.prim('box', mid.x, ym - 1.0, mid.z, 2 * (W + 0.6), 1.9, len, stone ? MRS.limestone : 0xe9eef1, yaw);
      k.prim('box', mid.x, ym - 2.2, mid.z, 2 * (W - 1.5), 0.6, len, stone ? MRS.limestoneShade : MRS.navy, yaw);
    }
    // piles / arches
    for (let a = 0; a <= arches; a++) {
      const s = s0 + 4 + ((s1 - s0 - 8) * a) / arches;
      const f = frame(s);
      const y = spline.surfaceY(s, 0);
      const yaw = Math.atan2(f.t.x, f.t.z);
      if (stone) {
        k.prim('box', f.p.x, (y - 2 + SEA_Y - 3) / 2, f.p.z, 2 * W, y - SEA_Y + 1, 3, MRS.limestoneShade, yaw);
        if (a < arches) {
          const sm = s + (s1 - s0 - 8) / arches / 2;
          const fm = frame(sm);
          const ym = spline.surfaceY(sm, 0);
          const span = (s1 - s0 - 8) / arches;
          // voûte (demi-cylindre couché, en travers de la route)
          k.prim('cyl8', fm.p.x, ym - 2.2 - span * 0.5, fm.p.z, span * 0.5, 2 * W - 0.6, span * 0.5, MRS.limestone, yaw, undefined, 0, Math.PI / 2);
        }
      } else {
        for (const sd of [-1, 1]) {
          k.prim('cyl8', f.p.x + f.r.x * sd * (W - 3), (y - 2.5 + SEA_Y - 3) / 2, f.p.z + f.r.z * sd * (W - 3), 1.1, y - SEA_Y + 0.5, 1.1, 0xdfe5e8, yaw);
        }
      }
    }
  };
  bridge(input.auffes, 5, true);
  bridge(input.passe, 2, false);

  // ------------------------------------------------------------------ Vallon des Auffes : cabanons, sous le niveau de la route
  let cabane: (x: number, z: number, yaw: number) => void;
  {
    const cols = [0xf2c98e, 0xf0b9a2, 0xf8f1e2, 0x9cc7d8, 0xf5d47c, 0xffffff];
    let i = 0;
    const cabanon = (x: number, z: number, yaw: number): void => {
      const y = groundMin(x, z, 2.4) - 0.1;
      const c = cols[i++ % cols.length];
      const m = placeY(x, y, z, yaw);
      k.box(0, -2, 0, 5.8, 6.2, 5.2, c, 0, m);
      skin.panel(m, -2.9, 2.9, 0, 4.2, 2.64, 'cabanon', undefined, c);
      k.gable(m, 0, 4.2, 0, 5.7, 1.3, 6.2, MRS.terracotta, Math.PI / 2);
      ville.solid.markDisk(x, z, 3.6);
    };
    cabane = cabanon;
    for (let x = AUFFES.x1 + 5; x < AUFFES.x1 + 24; x += 6.1) { // hors du couloir de vol (28 m), même pour un kart qui tombe

      cabanon(x, AUFFES.z0 - 4.6, 0);
      cabanon(x, AUFFES.z1 + 4.6, Math.PI);
    }
    for (let z = AUFFES.z0 + 4; z < AUFFES.z1; z += 6.1) cabanon(AUFFES.x1 + 9.2, z, -Math.PI / 2);
    k.box(AUFFES.x1 + 3, SEA_Y - 1, (AUFFES.z0 + AUFFES.z1) / 2, 6, 1.9, AUFFES.z1 - AUFFES.z0, MRS.quay);
    const m = placeY(AUFFES.x1 + 6.4, SEA_Y + 0.9, (AUFFES.z0 + AUFFES.z1) / 2, -Math.PI / 2);
    for (const x of [-4.4, 4.4]) k.box(x, 0, 0, 0.14, 4.4, 0.14, MRS.steel, 0, m);
    ville.sign(m, 0, 2.9, 0.1, 9, 1.5, 'ensAuffes');
    // filets et casiers
    for (let z = AUFFES.z0 + 6; z < AUFFES.z1 - 3; z += 7) {
      k.box(AUFFES.x1 + 2, SEA_Y + 0.9, z, 1.2, 0.7, 1.2, 0x4f97b8, 0.4);
      k.cone(AUFFES.x1 + 3.6, SEA_Y + 0.9, z + 2, 0.9, 0.6, 0xd8743a);
    }
  }
  flightSigns(k, gold, spline, input.flightRampS, hAt);

  // ------------------------------------------------------------------ Corniche : le « plus long banc du monde »
  {
    const sN = sAt(-360, 20);
    const sS = sAt(-360, 180);
    for (let s = sS; s < sN; s += 6) {
      if (inS(s, input.auffes) || inS(s + 6, input.auffes)) continue;
      const fa = frame(s);
      const fb = frame(s + 6);
      const side = -1; // côté mer (ouest = gauche en remontant vers le nord)
      for (const [off, y0, y1, th, col] of [
        [W + 1.5, -2.6, -0.45, 0.9, MRS.white],
        [W + 2.0, -0.45, 0.35, 0.15, MRS.white],
      ] as const) {
        const ax = fa.p.x + fa.r.x * side * off;
        const az = fa.p.z + fa.r.z * side * off;
        const bx = fb.p.x + fb.r.x * side * off;
        const bz = fb.p.z + fb.r.z * side * off;
        const ym = (spline.surfaceY(s, -W) + spline.surfaceY(s + 6, -W)) / 2;
        const yaw = Math.atan2(bx - ax, bz - az);
        const len = Math.hypot(bx - ax, bz - az) + 0.05;
        k.prim('box', (ax + bx) / 2, ym + (y0 + y1) / 2, (az + bz) / 2, th, y1 - y0, len, col, yaw);
      }
    }
  }


  // ------------------------------------------------------------------ Escalier du Panier (raccourci)
  {
    const n = Math.floor((stairs.x1 - stairs.x0) / 1.5);
    const y = (x: number): number => stairs.y0 + ((stairs.y1 - stairs.y0) * (x - stairs.x0)) / (stairs.x1 - stairs.x0);
    for (let i = 0; i < n; i++) {
      const x = stairs.x0 + i * 1.5 + 0.75;
      if (trackDist(x, stairs.z) < W + 0.6) continue;
      // nez de marche (bande sombre) — les marches « descendent » vers l'est
      k.prim('box', x + 0.55, y(x) - 0.02, stairs.z, 0.35, 0.18, 2 * stairs.half - 0.4, i % 2 ? 0xc9b896 : 0xbfae8c);
    }
    for (let x = stairs.x0 + 6; x < stairs.x1 - 4; x += 4) {
      for (const sd of [-1, 1]) if (trackDist(x, stairs.z + sd * (stairs.half + 0.4)) > W + 2.6) k.box(x, y(x) - 0.4, stairs.z + sd * (stairs.half + 0.4), 4.05, 1.2, 0.5, 0xd8c4a0);
    }
    // pots fleuris sur les murets, linge entre les façades
    for (let x = stairs.x0 + 18, i = 0; x < stairs.x1 - 14; x += 8, i++) {
      const sd = i % 2 ? 1 : -1;
      k.box(x, y(x) + 0.8, stairs.z + sd * (stairs.half + 0.4), 0.42, 0.4, 0.42, 0xb5623e);
      k.dome(x, y(x) + 1.15, stairs.z + sd * (stairs.half + 0.4), 0.42, 0.5, BLOOMS[i % 4]);
    }
    for (let x = stairs.x0 + 16; x < stairs.x1 - 10; x += 14) linen(k, placeY(x, y(x), stairs.z, Math.PI / 2), -st - 0.2, st + 0.2, 7.6, 0.02, rand);
  }
  // Linge au-dessus de la route dans la boucle du Panier : plus haut que toute caméra
  for (let s = sLoop + 6; s < sLoop + 128; s += 24) {
    const f = frame(s);
    linen(k, placeY(f.p.x, spline.surfaceY(s, 0), f.p.z, Math.atan2(f.t.x, f.t.z)), -W - 2, W + 2, 9.4, 0.02, rand);
  }

  // ------------------------------------------------------------------ Quai des Belges : marché aux poissons, terrasses
  {
    for (let z = -31, i = 0; z < 17; z += 6, i++) {
      const x = -15.3;
      const y = CITY_Y + 0.15;
      const m = placeY(x, y, z, Math.PI / 2);
      ledge(k, m, -2, 2, 0, 0.8, -0.6, 0.6, [0x3a77a8, 0xe9b25e, 0x5f8f8a][i % 3]);
      ledge(k, m, -1.9, 1.9, 0.8, 0.95, -0.55, 0.55, 0xbfe3f0); // glace
      for (let j = 0; j < 7; j++) k.prim('box', -1.6 + j * 0.53, 1.02, (j % 2) * 0.3 - 0.15, 0.2, 0.13, 0.8, [MRS.sardine, 0xe8704a, 0xd9e4e8][j % 3], 0.25, m);
      for (const px of [-2, 2]) k.box(px, 0, -0.5, 0.07, 2.7, 0.07, MRS.steel, 0, m);
      const tone = [MRS.azure, 0xd8402e, 0x3f7a52][i % 3];
      for (let q = 0; q < 6; q++) k.prim('box', -1.9 + q * 0.76, 2.75, 0.2, 0.76, 0.06, 2, q % 2 ? 0xfaf6ea : tone, 0, m, 0.2);
      k.box(1.4, 0, -1.4, 0.8, 0.5, 0.6, 0xf4f6f6, 0, m);
      ville.crowds.port.add(x - 1.3, y, z, Math.PI / 2, 'idle', { cloth: 0xf4f0e4, pants: 0x2a4f8a });
      if (i % 2 === 0) ville.crowds.port.add(x + 1.5, y, z + 0.9, -Math.PI / 2, 'idle');
    }
    const m = placeY(-14.2, CITY_Y, -34.4, Math.PI);
    for (const x of [-2.6, 2.6]) k.box(x, 0, 0, 0.12, 3.6, 0.12, MRS.steel, 0, m);
    ville.sign(m, 0, 2.7, 0.08, 5.4, 0.95, 'ensPoisson');
  }
  // terrasses : tables, parasols, verres jaunes et carafe (l'apéritif anisé, sans marque)
  const table = (x: number, z: number, parasol: number, zone: 'port' | 'corniche' | 'panier' = 'port'): void => {
    const y = hAt(x, z) + 0.02;
    const m = placeY(x, y, z, rand() * 0.6);
    k.box(0, 0.7, 0, 0.95, 0.07, 0.95, MRS.white, 0, m);
    k.box(0, 0, 0, 0.1, 0.7, 0.1, MRS.black, 0, m);
    for (const s of [-1, 1]) {
      ledge(k, m, s * 0.95 - 0.22, s * 0.95 + 0.22, 0, 0.45, -0.22, 0.22, 0x3a77a8);
      ledge(k, m, s * 1.16 - 0.04, s * 1.16 + 0.04, 0.45, 0.95, -0.22, 0.22, 0x3a77a8);
    }
    for (const [a, b] of [[-0.2, 0.1], [0.18, -0.12]] as const) k.box(a, 0.77, b, 0.12, 0.2, 0.12, input.sardine ? 0x9fe0a8 : MRS.pastis, 0, m); // sirop de menthe pour la sardine
    k.box(0, 0, 0, 0.07, 2.5, 0.07, MRS.white, 0, m);
    k.prim('cone8', 0, 2.75, 0, 1.75, 0.6, 1.75, parasol, 0, m);
    if (rand() < 0.75) ville.crowds[zone].add(x + (rand() < 0.5 ? 1.5 : -1.5), y, z + 0.6, rand() * 6.28, 'idle');
  };
  for (let z = 4; z < 24; z += 4.4) table(15.2, z, z % 9 < 4.5 ? MRS.white : MRS.red);
  for (let x = -128; x < -36; x += 5.2) if (Math.abs(x + 90) > 7) table(x, 53.4, x % 11 < -5.5 ? MRS.azure : 0xf2c94c);
  // Gag : la bouillabaisse géante (chaudron, queues de poissons)
  {
    const [bx, bz] = [-90, 53.6];
    const by = hAt(bx, bz);
    k.cyl(bx, by, bz, 2.2, 2.2, MRS.black);
    k.cyl(bx, by + 2.1, bz, 2.0, 0.12, 0xe07a2e);
    for (let j = 0; j < 5; j++) {
      const a = j * 1.3;
      k.prim('cone4', bx + Math.cos(a) * 1.1, by + 2.7, bz + Math.sin(a) * 1.1, 0.35, 0.9, 0.12, j % 2 ? MRS.red : MRS.sardine, a, undefined, 0, 0.4);
    }
    k.cone(bx - 2.6, by, bz, 0.5, 1.1, 0xf28c28);
    ville.solid.markDisk(bx, bz, 3);
    for (const [dx, dz] of [[3.2, 0.4], [3.5, -0.9], [-3.6, 0.8]] as const) ville.person('port', bx + dx, bz + dz, Math.atan2(-dx, -dz), 'cheer');
  }

  // ------------------------------------------------------------------ Boulodrome : partie de pétanque sous les platanes
  {
    const [px, pz] = [-163, 66];
    const y = hAt(px, pz) + 0.06;
    k.box(px, y - 0.6, pz, 21, 0.66, 13, MRS.sand);
    for (const sd of [-1, 1]) {
      k.box(px, y - 0.1, pz + sd * 6.6, 21.4, 0.34, 0.3, 0x9b7a50);
      k.box(px + sd * 10.6, y - 0.1, pz, 0.3, 0.34, 13.4, 0x9b7a50);
    }
    k.box(px, y, pz, 20.6, 0.03, 0.14, 0x9b7a50);
    for (const [dx, dz] of [[4.2, -3], [5.1, -3.9], [4.6, -2.2], [3.1, -2.8], [-3, 3.2], [-3.8, 2.5], [-2.4, 2.4]] as const) k.prim('dome', px + dx, y + 0.05, pz + dz, 0.24, 0.26, 0.24, 0x9aa3ab);
    for (const [dx, dz] of [[4.7, -3.1], [-3.1, 2.7]] as const) k.prim('dome', px + dx, y + 0.05, pz + dz, 0.12, 0.13, 0.12, 0xd9a43a);
    const men: ReadonlyArray<readonly [number, number, number, number]> = [[-6, -3, 1.6, 0x2f8fd0], [-6.8, -1.9, 1.6, 0xf7f4ec], [6.8, -3.5, -1.6, 0xe63946], [6.6, -2.2, -1.7, 0xf2c94c], [5, 3.2, -1.6, 0x5f7a3c], [5.8, 2, -1.7, 0xf7f4ec], [-5.4, 3.4, 1.6, 0x7f94c4]];
    for (const [dx, dz, yaw, cloth] of men) ville.crowds.port.add(px + dx, y, pz + dz, yaw, cloth === 0x2f8fd0 ? 'cheer' : 'idle', { cloth, hair: 0x2a2a2e });
    const m = placeY(px - 7, y, pz + 7.6, Math.PI + 0.25);
    for (const x of [-3, 3]) k.box(x, 0, 0, 0.14, 3.8, 0.14, 0x7a5236, 0, m);
    ville.sign(m, 0, 2.8, 0.09, 6.4, 1.1, 'ensPetanque');
    for (const x of [-10, 0, 9]) parkBench(k, placeY(px + x, y, pz + 9.5, Math.PI));
    ville.solid.markPolygon(rect(px - 10.5, pz - 6.5, px + 10.5, pz + 6.5));
    for (const [x, z] of [[-177, 57.5], [-149, 57], [-150, 77.5], [-163, 79], [-176, 78], [-146, 68]] as const) ville.tree('planes', x, z, 0.95 + rand() * 0.2, 1.6);
    ville.walkers('port', [[-180, 82], [-142, 83]], 7, 2.4);
  }

  // ------------------------------------------------------------------ Belvédère de la deuxième épingle : guinguette, réverbères
  {
    const [sa, sb] = [sAt(-166, 134), sAt(-132, 122)];
    for (let i = 0; i < 5; i++) {
      const [x, z] = ville.at(sa + ((sb - sa) * (i + 0.5)) / 5, -(W + 5));
      if (!ville.solid.at(x, z)) table(x, z, [MRS.azure, MRS.white, 0xf2c94c][i % 3], 'corniche');
    }
    for (let i = 0; i < 4; i++) lamp(k, ville.frame(sa + ((sb - sa) * (i + 0.02)) / 3, -(W + 2.6)));
  }

  // ------------------------------------------------------------------ Panier : savonnerie, four à navettes
  {
    const [sx, sz] = [-291, -157];
    const y = hAt(sx, sz);
    let n = 0;
    for (let lvl = 0; lvl < 4; lvl++) for (let i = 0; i < 4 - lvl; i++) k.box(sx - 3 + i * 1.75 + lvl * 0.87, y + lvl * 1.5, sz, 1.6, 1.5, 1.6, n++ % 2 ? MRS.soap : MRS.soapCream, (lvl % 2) * 0.12);
    for (const [dx, dy, dz, r] of [[-4, 4.4, 1, 0.5], [2.6, 5, 0.6, 0.7], [1.4, 6.6, -0.4, 0.42], [-1.6, 7, 0.8, 0.55]] as const) k.prim('dome', sx + dx, y + dy, sz + dz, r, r, r, 0xe4f4f6);
    const m = placeY(sx, y, sz - 3.4, 0);
    for (const x of [-4.6, 4.6]) k.box(x, 0, 0, 0.16, 5.6, 0.16, 0x5f7a3c, 0, m);
    ville.sign(m, 0, 4.3, 0.1, 9.6, 1.6, 'ensSavon');
    ville.solid.markPolygon(rect(sx - 5, sz - 4, sx + 5, sz + 1.4));
    // four : biscuits en forme de barque
    const [nx, nz] = [-64, -158];
    const ny = hAt(nx, nz);
    const f = placeY(nx, ny, nz, 0);
    k.box(0, 0, -2, 7, 3.2, 3, 0xe9d2a8, 0, f);
    k.prim('cyl8', 0, 1.1, -0.4, 1, 0.3, 1, 0x4a3020, 0, f, Math.PI / 2);
    k.prim('cyl8', 0, 1, -0.3, 0.7, 0.3, 0.6, 0xf28c28, 0, f, Math.PI / 2);
    ville.sign(f, 0, 2.15, -0.45, 6, 0.95, 'ensNavette');
    for (let i = 0; i < 3; i++) {
      const yy = 3.55 + i * 0.75;
      k.prim('box', -1.4 + i * 1.4, yy, -2, 1.0, 0.7, 2.6, 0xd6924a, 0.2 * i, f);
      for (const s of [-1, 1]) k.prim('cone4', -1.4 + i * 1.4, yy, -2 + s * 1.7, 0.5, 0.9, 0.36, 0xd6924a, 0, f, (s * Math.PI) / 2);
    }
    ville.solid.markPolygon(rect(nx - 4, nz - 4, nx + 4, nz));
    for (const [x, z] of [[-60.4, -155], [-62, -154.4], [-67.4, -155.2], [-289, -153.6], [-293, -153.4]] as const) ville.person('panier', x, z, Math.PI + (rand() - 0.5), 'idle');
  }
  // Gag : la sardine qui a bouché le port (posée en travers de la passe) ; la variante en a une vraie, bien plus grande
  if (!input.sardine) {
    const fx = -236;
    const fz = (CHANNEL.z0 + CHANNEL.z1) / 2;
    const segs = [4.6, 6.6, 7.4, 7.0, 5.8, 4.0, 2.4];
    for (let i = 0; i < segs.length; i++) {
      const z = fz - 15 + i * 4.6;
      const r = segs[i];
      k.prim('cyl8', fx, SEA_Y + r * 0.55, z, r * 0.55, 4.8, r, MRS.sardine, 0, undefined, Math.PI / 2);
      k.prim('cyl8', fx, SEA_Y + r * 0.2, z, r * 0.5, 4.85, r * 0.75, MRS.sardineBelly, 0, undefined, Math.PI / 2);
      k.prim('cyl8', fx, SEA_Y + r * 0.62, z, r * 0.42, 4.9, r * 0.9, 0x3f78a8, 0, undefined, Math.PI / 2);
    }
    k.prim('cone4', fx, SEA_Y + 3.2, fz + 19.5, 0.6, 7, 7.5, 0x3f78a8, Math.PI / 4, undefined, Math.PI / 2);
    for (const sd of [-1, 1]) {
      k.prim('dome', fx + sd * 2.45, SEA_Y + 3.2, fz - 13.4, 1.1, 0.35, 1.1, MRS.white, 0, undefined, 0, -sd * Math.PI / 2);
      k.prim('dome', fx + sd * 2.7, SEA_Y + 3.2, fz - 13.4, 0.55, 0.25, 0.55, MRS.black, 0, undefined, 0, -sd * Math.PI / 2);
    }
  }

  // ------------------------------------------------------------------ Mobilier des quais, Canebière
  for (let x = -176; x < -30; x += 21) {
    lamp(k, placeY(x, CITY_Y + 0.15, PORT.z1 + 1.6, 0));
    lamp(k, placeY(x + 8, CITY_Y + 0.1, PORT.z0 - 6.5, 0));
  }
  for (let x = -180; x < -24; x += 12) for (const z of [PORT.z0 - 1, PORT.z1 + 0.8]) k.cyl(x, CITY_Y + 0.15, z, 0.24, 0.55, 0x2c3034, undefined, 6); // bittes
  {
    const yC = CITY_Y + 0.04;
    const mid = (cb.x0 + cb.x1) / 2 + 12;
    k.box(mid, yC - 0.3, cb.z, cb.x1 - cb.x0 + 16, 0.34, 2 * cb.half - 12, 0x7d766c);
    for (let x = cb.x0 + 12; x < 200; x += 6) k.box(x, yC + 0.01, cb.z, 3, 0.04, 0.25, 0xf2f0ea);
    for (const [x, dz] of [[62, 4], [150, -4]] as const) {
      k.box(x, yC + 0.2, cb.z + dz, 26, 3, 2.6, 0xf4f1e8);
      k.box(x, yC + 1.4, cb.z + dz, 26.1, 1.1, 2.66, 0x3b4854);
      k.box(x, yC + 0.2, cb.z + dz, 26.1, 0.7, 2.66, 0x2f8fd0);
      k.box(x, yC + 3.2, cb.z + dz, 25, 0.3, 2.3, 0xd7dde2);
    }
  }
  for (let x = cb.x0 + 6; x < 230; x += 11) for (const sd of [-1, 1]) ville.tree('planes', x, cb.z + sd * (cb.half - 3), 0.95 + rand() * 0.15, 1.4);

  // ------------------------------------------------------------------ Murs peints de la montée, banderole
  /** Mur de soutènement le long de la piste, de s0 à s1, côté `side`. */
  const retaining = (s0w: number, s1w: number, side: 1 | -1, off: number, h: number, cell: string, bay: number): void => {
    const n = Math.max(1, Math.round((s1w - s0w) / bay));
    for (let i = 0; i < n; i++) {
      const sa = s0w + ((s1w - s0w) * i) / n;
      const sb = s0w + ((s1w - s0w) * (i + 1)) / n;
      const a = ville.at(sa, side * (W + off));
      const b = ville.at(sb, side * (W + off));
      const y = (spline.baseY(sa) + spline.baseY(sb)) / 2 - 0.4;
      const [l, r] = side < 0 ? [a, b] : [b, a];
      ville.wall(l, r, y, y + h, cell);
      const mx = (a[0] + b[0]) / 2;
      const mz = (a[1] + b[1]) / 2;
      k.box(mx, y + h, mz, 0.8, 0.3, Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.1, MRS.limestone, Math.atan2(b[0] - a[0], b[1] - a[1]));
    }
  };
  retaining(sAt(-202, 114), sAt(-202, 162), -1, 2.3, 4.4, 'fresqueLongue', 24);
  retaining(sAt(-130, 158), sAt(-130, 172), -1, 3.2, 4, 'calcaire', 7);
  retaining(sAt(-130, 194), sAt(-133, 236), -1, 3.2, 4, 'calcaire', 7);
  {
    const yaw = -2.3;
    const [x, z] = [-130 + W + 8.6, 183];
    const m = placeY(x, hAt(x, z) + 1.8, z, yaw);
    for (const sd of [-1, 1]) k.box(sd * 11.2, -5, -0.12, 0.26, 8.4, 0.26, MRS.steel, 0, m);
    k.box(0, 0.2, -0.1, 22, 2.75, 0.08, MRS.white, 0, m);
    ville.sign(m, 0, 0.2, 0.02, 22, 2.75, 'banderole');
  }

  // ------------------------------------------------------------------ Arbres
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2;
    const r = 34 + rand() * 11;
    ville.tree('pines', g.x + Math.cos(a) * r, g.z + Math.sin(a) * r, 0.7 + rand() * 0.4, 3.5);
  }
  for (let s = sAt(-196, 184); s < sAt(-130, 180); s += 9) ville.tree('pines', ...ville.at(s, (s % 2 < 1 ? 1 : -1) * (W + 6.5)), 0.62 + rand() * 0.2, 5);
  // cyprès au bord de la branche haute, au-dessus de la fresque
  for (let z = 124, i = 0; z < 160; z += 7, i++) ville.trees.cypresses.push({ x: -180.4, y: hAt(-180.4, z) - 0.3, z, s: 0.55 + (i % 3) * 0.1, yaw: i });
  ville.grove('pines', -186, 104, -110, 124, 5, 6);
  ville.grove('pines', -326, 40, -214, 240, 34, 5);
  ville.grove('pines', -350, 272, 40, 400, 34, 5);
  ville.grove('pines', -330, 8, -278, 60, 12, 4);
  ville.grove('pines', -110, 100, 60, 280, 24, 6);
  ville.grove('cypresses', -326, 60, -214, 236, 18, 5);
  ville.grove('cypresses', -300, 280, 20, 380, 26, 5);
  ville.grove('palms', -344, -58, -322, -96, 5, 3);
  for (const [x, z] of [[-352, -186], [-340, -182], [-328, -180], [-316, -178], [-304, -176], [-306, -192]] as const) ville.tree('palms', x, z, 1 + rand() * 0.2);
  for (let x = -258; x < -190; x += 11) ville.tree('planes', x, -72, 0.95 + rand() * 0.2);
  for (let z = -136; z < -66; z += 12) ville.tree('palms', -451 + (z % 24 ? 0 : 3), z, 1);
  for (const z of [-126, -112, -78, -66]) ville.tree('palms', -392, z, 0.95);

  // ------------------------------------------------------------------ Passants
  ville.fans('port', L - 70, L - 4, -1, 26, 2);
  ville.fans('port', 40, 78, -1, 14);
  ville.fans('port', 96, 214, -1, 26);
  ville.walkers('port', ville.kerb(L - 60, L - 2, -(W + 4)), 12, 1.6);
  ville.walkers('port', [[-180, -80], [-26, -80]], 26, 2.4);
  ville.walkers('port', [[-262, -76], [-192, -70]], 12, 5);
  ville.walkers('port', [[24, cb.z - 12.5], [110, cb.z - 12.5]], 14, 1.5);
  ville.walkers('port', [[24, cb.z + 12.5], [110, cb.z + 12.5]], 14, 1.5);
  ville.fans('corniche', sAt(-262, 256), sAt(-360, 176), -1, 30);
  ville.fans('corniche', sAt(-360, 48), sAt(-360, 4), -1, 14);
  ville.walkers('corniche', ville.kerb(sAt(-360, -62), sAt(-352, -130), -(W + 4)), 10, 1.6);
  for (let z = AUFFES.z0 + 3; z < AUFFES.z1 - 2; z += 4) ville.crowds.corniche.add(AUFFES.x1 + 4.4 - rand() * 2, SEA_Y + 0.9, z, -Math.PI / 2 + (rand() - 0.5), rand() < 0.4 ? 'cheer' : 'idle');
  ville.fans('corniche', sAt(-196, 184), sAt(-170, 184), 1, 8);
  ville.fans('corniche', sAt(-166, 134), sAt(-132, 122), -1, 20, 2); // belvédère de la 2e épingle
  for (let i = 0; i < 16; i++) {
    const a = 2.2 + rand() * 2.4;
    ville.crowds.corniche.add(-425 + (rand() - 0.5) * 60, MARSEILLE.j4.y + 0.06, i % 2 ? -66 - rand() * 6 : -124 - rand() * 12, a, rand() < 0.4 ? 'walk' : 'idle', { range: 3 });
  }
  ville.fans('panier', s0 - 24, s0 - 2, -1, 9);
  yield;
  for (const [a, b, n] of [[s0, sLoop, 16], [sLoop, sLoop + 130, 26], [sLoop + 130, sAt(-50, -140), 16]] as const) {
    ville.fans('panier', a, b, -1, n);
    ville.fans('panier', a, b, 1, Math.round(n * 0.7));
  }
  ville.walkers('panier', [[-352, -168], [-302, -164]], 16, 5);
  for (let i = 0; i < 9; i++) {
    const x = stairs.x0 + 22 + i * 10;
    const sd = i % 2 ? 1 : -1;
    const y = stairs.y0 + ((stairs.y1 - stairs.y0) * (x - stairs.x0)) / (stairs.x1 - stairs.x0);
    if (trackDist(x, stairs.z + sd * (stairs.half + 1)) > W + 1) ville.crowds.panier.add(x, y, stairs.z + sd * (stairs.half + 1), sd > 0 ? Math.PI : 0, 'cheer');
  }
  // jardinières le long des façades, pigeons du quai
  for (let s = s0 + 6, i = 0; s < sAt(-60, -140); s += 13, i++) {
    const side = i % 2 ? 1 : -1;
    const [x, z] = ville.at(s, side * (W + 1.15));
    if (!ville.solid.at(x, z)) planter(k, placeY(x, hAt(x, z), z, 0), 0, 0, BLOOMS[i % 4]);
  }
  for (const [x, z] of [[15, -28], [-60, -80], [-140, -79], [-168, 82], [-326, -166]] as const) addPigeons(k.batch, rand, x, hAt(x, z), z, 7, 2);

  // ------------------------------------------------------------------ Ferry-boat (animé)
  const ferryGeo = (() => {
    const fk = new PropKit();
    fk.box(0, -0.6, 0, 6, 1.4, 12, MRS.white);
    fk.box(0, 0.8, 0, 6.1, 0.35, 12.1, 0x3a77a8);
    fk.box(0, 1.15, 0, 4.2, 2.2, 6, MRS.white);
    fk.box(0, 3.35, 0, 4.6, 0.25, 6.6, 0x3a77a8);
    for (const z of [-2.3, -0.8, 0.8, 2.3]) for (const sd of [-1, 1]) fk.box(sd * 2.11, 2, z, 0.04, 0.9, 1, MRS.window);
    fk.cyl(0, 3.6, 0, 0.3, 1.8, MRS.red);
    return fk.build();
  })();
  const ferry = new THREE.Mesh(ferryGeo, marseilleMaterial());
  ferry.name = 'marseille:ferry';
  ferry.castShadow = true;
  ferry.position.set(ferryX, SEA_Y + 0.4, PORT.z1 - 19.5);
  yield;

  // ------------------------------------------------------------------ Variante « La sardine a bouché le port »
  let sardine: SardineStage | undefined;
  if (input.sardine) {
    sardine = stageSardine(k, ville, [terrain.ground, (track.root.getObjectByName('terrain') as THREE.Mesh).geometry], W, cabane);
    yield;
    boats.splice(0, boats.length, ...boats.filter((b) => !cleared(b.x, b.z)));
    for (const b of sardine.pointus) pointu(b.x, b.z, b.yaw, b.color);
  }

  // ------------------------------------------------------------------ Assemblage
  const propsGeo = k.build();
  yield;
  dropUndersides(propsGeo, () => CITY_Y, 0.4);
  yield;
  const { trees } = ville;
  const all = mergeGeometries([
    propsGeo,
    fused(planeTreeGeometry(), trees.planes),
    fused(umbrellaPineGeometry(), trees.pines),
    fused(palmGeometry(), trees.palms),
    fused(cypressGeometry(), trees.cypresses),
    fused(pointuGeometry(), pointus.map((b) => ({ ...b, s: b.sx }))),
  ]);
  if (!all) throw new Error('Marseille : décor fixe impossible à fusionner');
  const statics = new THREE.Mesh(all, marseilleMaterial());
  statics.name = 'marseille:static';
  const goldMat = marseilleMaterial({ emissive: new THREE.Color(0xb07a10), emissiveIntensity: 0.55 });
  const goldMesh = new THREE.Mesh(gold.build(), goldMat);
  goldMesh.name = 'marseille:gold';
  goldMesh.castShadow = false; // dorures et anneaux du portique : une passe d’ombre de moins

  const mat = marseilleMaterial();
  const meshes: THREE.Object3D[] = [
    ville.buildTown(),
    goldMesh,
    ferry,
    instanced('marseille:sailboats', sailboatGeometry(), mat, boats, false),
  ];
  yield;

  let people = 0;
  for (const [zone, x, z] of [['port', -70, 0], ['corniche', -340, 80], ['panier', -190, -160]] as const) {
    people += ville.crowds[zone].count;
    const c = ville.crowds[zone].build(`passants:${zone}`);
    meshes.push(cullBeyond(c.mesh, x, z, 250));
    track.addUpdater((_dt, time) => c.update(time));
  }
  // Mouettes : au-dessus du port, du large et de la Major, loin du couloir de vol
  const gulls = buildGulls([[-100, 24, -26, 26], [-55, 19, -30, 17], [-425, 30, 60, 26], [-440, 25, 190, 24], [-405, 34, -190, 24], [-300, 27, -35, 18]], 5, rand);
  meshes.push(gulls.mesh);
  track.addUpdater((_dt, time) => gulls.update(time));
  yield;
  const sky = ville.skyline();
  yield;
  if (sky) meshes.push(sky);

  return {
    meshes,
    statics,
    ville,
    sardine,
    ferry,
    ferryPath: { x: ferryX, zMin: PORT.z0 + 9, zMax: PORT.z1 - 19.5 }, // au sud, le talus du quai sort de l'eau dès z ≈ 10
    stats: {
      staticTriangles: triCountOf(statics.geometry),
      houses: ville.maisons.length + ville.blocks.count,
      trees: trees.pines.length + trees.planes.length + trees.palms.length + trees.cypresses.length,
      boats: boats.length + pointus.length,
      people,
    },
  };
}
