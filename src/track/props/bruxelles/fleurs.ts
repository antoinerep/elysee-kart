/**
 * Bruxelles, variante « Tapis de fleurs » (DESIGN §7.0.0 duodecies), d'après la tradition d'août sur la Grand-Place :
 * tapis géant des deux côtés de la chaussée et à plat sur les pavés, façades fleuries et balcons pleins, géants d'osier,
 * fanfare, porteurs et jardiniers, petite fontaine costumée en abeille, Atomium en boules de fleurs.
 *
 * Purement visuel : tracé, sol, boîtes et raccourci sont ceux de Bruxelles. Personne à moins de `KEEP_OUT` m du mur de
 * piste, trajet, bras et outil compris ; `person()` refuse toute autre place (tests/unit/track-bruxelles-fleurs.test.ts).
 * Motif, géants et costumes sont inventés ; ni marque, ni enseigne, ni bière, ni drapeau dans la variante.
 */
import * as THREE from 'three';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import { createToonMaterial, mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { PropKit } from '../londres/kit';
import { cullBeyond } from '../common/sectors';
import { FestaConfetti, releaseAt } from '../venise/carnavalFx';
import { BODY_RADIUS, figure, type Pose } from '../marseille/sardineChars';
import {
  balloon, basket, buildBees, buildGagFlower, buildGiants, buildTools, FleursFigures, FleursWater, GAG, GIANT_RADIUS, pouring, POUR, roseAt, TOOL_REACH, wateringCan,
  type Bee, type Giant, type Spray, type Walker,
} from './fleursFigures';
import { Bloom, BLOOM, BLOOMS, buildCarpet, CARPET, carpetY, flowerBall, flowerMaterial, garland, LEAF, pompon, type FleursClock } from './fleursMotif';
import { placeY } from './kit';
import { BXL } from './layout';
import { friterie, gaufres } from './street';
import { rect, type BxlVille } from './ville';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const PI = Math.PI;
/** Marge (m) entre le mur de piste et ce qui bouge. */
export const KEEP_OUT = 1;
/** Hauteur minimale (m) des guirlandes au-dessus de la chaussée. */
export const OVER_ROAD = 8.2;
/** Promenade derrière le tapis : bords et hauteur (m). */
export const WALK = { x0: 29.9, x1: 38.6, y: CARPET.y1 } as const;
const G = -0.1;
const STONE = 0xe2d6bd;

export type Lot = 'est' | 'ouest' | 'balcons' | 'fanfare' | 'coins' | 'centre' | 'parc' | 'gag';
export interface Can {
  x: number;
  y: number;
  z: number;
  yaw: number;
  tone: number;
  offset: number;
}
/** La fleur sans cesse replantée, au bord du tapis côté est. */
export const GAG_AT = { x: 16.1, z: -23, reach: 5 } as const;

export interface FleursStage {
  lots: Map<Lot, Walker[]>;
  /** Places refusées car trop près des karts : doit rester à zéro. */
  refused: number;
  /** Point le plus bas (m au-dessus de la chaussée) de chaque guirlande qui la traverse. */
  garlands: number[];
  giants: Giant[];
  bees: Bee[];
  cans: Can[];
  sprays: Spray[];
  /** Montgolfières : centre et rayon. */
  balloons: Array<{ x: number; y: number; z: number; r: number; colors: readonly number[] }>;
  bloom: Bloom;
}

export interface FleursInfo extends FleursStage {
  figures: number;
  carpet: THREE.Mesh;
  canMesh: THREE.InstancedMesh;
  water: FleursWater;
  petals: FestaConfetti;
  gag: THREE.Mesh;
  gardener: THREE.InstancedMesh;
  /** Temps (s) écoulé depuis que la fleur du jardinier a été décoiffée. */
  tau: { value: number };
}

/** Décor fixe, versé dans celui de la ville (`k`), et places du spectacle. */
export function stageFleurs(k: PropKit, ville: BxlVille, wallHalfWidth: number, atomiumBalls: { centers: readonly THREE.Vector3[]; radius: number }): FleursStage {
  const rand = mulberry32(1971);
  const W = wallHalfWidth;
  const bloom = new Bloom();
  const st: FleursStage = { lots: new Map(), refused: 0, garlands: [], giants: [], bees: [], cans: [], sprays: [], balloons: [], bloom };
  const person = (lot: Lot, x: number, z: number, y: number, yaw: number, pose: Pose, look: Partial<Walker> = {}): void => {
    const w: Walker = { ...figure(rand, x, y, z, yaw, pose), range: 0, speed: 1, ...look };
    const reach = Math.max(BODY_RADIUS, w.tool ? TOOL_REACH[w.tool] * w.scale : 0);
    for (const s of [-1, 0, 1]) {
      if (ville.dist(x + Math.sin(yaw) * w.range * s, z + Math.cos(yaw) * w.range * s) >= W + KEEP_OUT + reach) continue;
      st.refused++;
      return;
    }
    const list = st.lots.get(lot);
    if (list) list.push(w);
    else st.lots.set(lot, [w]);
  };
  const joy = (): Pose => {
    const r = rand();
    return r < 0.4 ? 'cheer' : r < 0.65 ? 'wave' : r < 0.8 ? 'point' : 'idle';
  };
  const PARTY = [BLOOM.fuchsia, BLOOM.white, BLOOM.yellow, BLOOM.sky, BLOOM.orange, BLOOM.violet, BLOOM.pink];
  const tone = (): number => PARTY[Math.floor(rand() * PARTY.length)];
  const gardener = { cloth: 0x3f8f5a, pants: 0x2f6a8a, hat: 0xf0d48a, brim: 1.45 } as const;

  // =============================================================== 1. Talus du tapis, haies et promenades
  const { z0, z1 } = CARPET;
  const len = z1 - z0;
  const mid = (z0 + z1) / 2;
  for (const s of [-1, 1]) {
    k.box(s * ((WALK.x0 + WALK.x1) / 2), G - 0.2, mid, WALK.x1 - WALK.x0, WALK.y - G + 0.2, len, STONE);
    for (const [z, f] of [[z0, -1], [z1, 1]] as const) k.quad(V(s * CARPET.x0, G, z), V(s * WALK.x0, G, z), V(s * WALK.x0, WALK.y, z), V(s * CARPET.x0, CARPET.y0, z), STONE, V(0, 0, f));
    // haie basse au pied du tapis, bacs fleuris en haut
    k.box(s * 13.95, G, mid, 0.5, 1, len, LEAF);
    bloom.add(0.3, (b) => {
      for (let i = 0; i < 28; i++) b.box(s * 13.95, 0.9, z0 + 1.5 + i * 3, 0.55, 0.22, 2.96, BLOOMS[i % 7]);
      for (let i = 0; i < 14; i++) b.box(s * 30.4, WALK.y, z0 + 3 + i * 6, 0.8, 0.55, 5.6, [BLOOM.pink, BLOOM.yellow, BLOOM.red, BLOOM.white][i % 4]);
      // rideau de fleurs aux deux bouts
      for (const z of [z0 - 0.12, z1 + 0.12]) for (let i = 0; i < 6; i++) b.box(s * (31.2 + i * 1.35), G, z, 1.3, 2.4 + (i % 2) * 0.9, 0.25, BLOOMS[(i * 2) % 7]);
    });
    ville.reserve(rect(s * 13.6, z0 - 0.4, s * (WALK.x1 + 0.4), z1 + 0.4));
  }

  // =============================================================== 2. Sur la promenade : public, porteurs, géants
  const heads = [2, 1, 3] as const;
  const robes = [[BLOOM.fuchsia, BLOOM.yellow], [0x2f9a8a, BLOOM.orange], [BLOOM.violet, BLOOM.white], [BLOOM.red, BLOOM.sky], [0x3f7fd0, BLOOM.pink]] as const;
  for (const s of [-1, 1]) {
    const lot: Lot = s > 0 ? 'est' : 'ouest';
    const face = -s * (PI / 2);
    for (let z = z0 + 2.4, i = 0; z < z1 - 1; z += 2.9, i++) person(lot, s * (31.5 + (i % 2) * 0.35), z, WALK.y, face + (rand() - 0.5) * 0.5, joy(), { cloth: tone() });
    // porteurs de fleurs, en procession sur toute la longueur
    for (let i = 0; i < 6; i++) person(lot, s * 33.5, mid, WALK.y, 0, 'hold', { cloth: BLOOM.white, pants: BLOOM.fuchsia, hat: BLOOM.yellow, brim: 1.25, range: 38, speed: 1.6, phase: (i + (s > 0 ? 0 : 0.5)) / 6, tool: 'bouquet' });
    // jardiniers débordés : ils font la navette au milieu du tapis
    for (const [z, x, phase] of [[mid - 21, 24.2, 0.1], [mid + 20, 27.4, 0.6]] as const) person(lot, s * x, z, carpetY(x) + 0.02, 0, 'push', { ...gardener, range: 13, speed: 2.6, phase, tool: 'brouette', scale: 1.12 });
    for (let i = 0; i < 5; i++) {
      const [a, b] = robes[(i + (s > 0 ? 0 : 2)) % 5];
      st.giants.push({ x: s * 36, y: WALK.y, z: z0 + 9 + i * 16.5, yaw: face, head: heads[(i + (s > 0 ? 0 : 1)) % 3], tone: a, trim: b, scale: 1.02 + ((i * 0.37) % 0.2) });
    }
  }

  // =============================================================== 3. Façades fleuries et balcons pleins
  const balcony = (m: THREE.Matrix4, w: number, y: number, depth: number, n: number, i: number): void => {
    k.box(0, y - 0.22, depth / 2, w, 0.22, depth, 0xf1e8d4, 0, m);
    bloom.add(0.26, (b) => {
      b.box(0, y, depth - 0.12, w, 0.62, 0.34, BLOOMS[i % 6], 0, m);
      for (let q = 0; q < Math.round(w / 1.1); q++) pompon(b, -w / 2 + 0.55 + q * 1.1, y - 0.02, depth + 0.05, 0.42, q % 2 ? LEAF : BLOOMS[(i + 2) % 6], m);
    });
    const p = new THREE.Vector3();
    const yaw = Math.atan2(m.elements[8], m.elements[10]);
    for (let q = 0; q < n; q++) {
      p.set(-w / 2 + ((q + 0.5) * w) / n + (rand() - 0.5) * 0.3, 0, depth * 0.45).applyMatrix4(m);
      person('balcons', p.x, p.z, m.elements[13] + y, yaw + (rand() - 0.5) * 0.7, joy(), { cloth: tone() });
    }
  };
  const square = ville.maisons.filter((h) => h.cell.startsWith('guilde') && h.z > BXL.square.z0 - 14 && h.z < BXL.square.z1 + 14 && Math.abs(h.x) < 62);
  square.forEach((h, i) => {
    const m = placeY(h.x + (Math.sin(h.rotY) * h.d) / 2, h.y, h.z + (Math.cos(h.rotY) * h.d) / 2, h.rotY);
    const Y = h.h / 14.5;
    balcony(m, h.w * 0.78, 7.75 * Y, 1.25, i % 3 ? 2 : 3, i);
    bloom.add(0.26, (b) => {
      for (const x of [-h.w * 0.26, h.w * 0.26]) {
        b.box(x, 11 * Y, 0.25, h.w * 0.34, 0.4, 0.5, BLOOMS[(i + 3) % 6], 0, m);
        pompon(b, x, 11 * Y - 0.1, 0.45, 0.45, LEAF, m);
      }
      // feston sous la corniche
      for (let q = 1; q < 8; q++) pompon(b, (q / 8 - 0.5) * h.w, h.h - 0.75 - 0.5 * Math.sin((q % 4) * (PI / 4)), 0.42, 0.33, q % 2 ? LEAF : BLOOMS[(i + q) % 6], m);
    });
  });
  // hôtel de ville et maison d'en face
  for (const [x, z, w, yaw, y, n] of [[-44, -25, 24, PI / 2, 8.7, 8], [-44, 14.5, 16, PI / 2, 8.7, 5], [44, -20.5, 13, -PI / 2, 9.9, 4], [44, -4, 13, -PI / 2, 9.9, 4]] as const) balcony(placeY(x, G, z, yaw), w, y, 1.6, n, Math.round(w));

  // =============================================================== 4. Guirlandes au-dessus de la chaussée, arrosoirs
  for (const z of [-46, -32, -14, 14, 30]) {
    const [a, b] = [V(-13.95, 11.2, z), V(13.95, 11.2, z)];
    for (const s of [-1, 1]) {
      k.box(s * 13.95, G, z, 0.24, 11.3, 0.24, 0xf6efe0);
      bloom.add(0.3, (q) => {
        flowerBall(q, s * 13.95, 11.6, z, 0.75, [BLOOMS[Math.abs(z) % 6], BLOOM.white], 8, 5);
        for (let i = 0; i < 6; i++) pompon(q, s * 13.95 + Math.sin(i * 1.3) * 0.25, 1.9 + i * 1.6, z + Math.cos(i * 1.3) * 0.25, 0.3, i % 2 ? LEAF : BLOOMS[(i + 1) % 6]);
      });
    }
    st.garlands.push(garland(bloom, a, b, 1.7));
  }
  for (const [i, z] of [-32, 14].entries())
    for (const s of [-1, 1]) {
      const y = 12.4;
      const x = s * 22.5;
      // câble du mât à la façade
      k.beam(V(s * 13.95, 11.2, z), V(x, y, z), 0.08, 0x6a5a48);
      k.beam(V(x, y, z), V(s * 43, 14.2, z), 0.08, 0x6a5a48);
      const yaw = i === (s > 0 ? 0 : 1) ? 0 : PI;
      const offset = i * 0.5 + (s > 0 ? 0 : 0.25);
      st.cans.push({ x, y: y - 0.3, z, yaw, tone: [BLOOM.sky, BLOOM.yellow, BLOOM.pink, 0x5fc48a][i * 2 + (s > 0 ? 1 : 0)], offset });
      const r = roseAt(yaw, 1);
      st.sprays.push({ from: V(x + r.x, y - 0.3 + r.y, z + r.z), vel: V(0, -0.5, Math.cos(yaw) * 1.6), spread: 0.75, life: 0.95, drops: 30, size: 0.13, colors: [0xbfe8fb, 0x8fd0f2, 0xffffff], mode: 1, offset });
    }
  for (const e of ville.garlands) {
    // les guirlandes de fanions du circuit normal deviennent des guirlandes de fleurs
    const [ax, az] = ville.at(e, -(W + 4));
    const [bx, bz] = ville.at(e, W + 4);
    const [ya, yb] = [ville.landY(ax, az), ville.landY(bx, bz)];
    st.garlands.push(garland(bloom, V(ax, ya + 10.9, az), V(bx, yb + 10.9, bz), 1.6) - Math.max(ya, yb) - 0.1);
  }

  // =============================================================== 5. Les quatre coins : fanfare, fleuristes, frites, gaufres
  {
    // estrade de la fanfare, face aux karts qui arrivent
    const [sx, sz] = [25, -55.6];
    const stage = 3;
    k.box(sx, G - 0.1, sz, 12, stage + 0.2, 7, STONE);
    bloom.add(0.3, (b) => {
      for (let i = 0; i < 8; i++) b.box(sx - 5.25 + i * 1.5, stage - 0.9, sz + 3.6, 1.46, 0.95, 0.3, BLOOMS[i % 7]);
      for (let i = 0; i < 4; i++) b.box(sx - 6.1, stage - 0.9, sz - 2.6 + i * 1.7, 0.3, 0.95, 1.66, BLOOMS[(i + 3) % 7]);
    });
    k.box(sx, stage, sz - 1.9, 11.6, 0.7, 2.8, STONE);
    const band = { cloth: BLOOM.fuchsia, pants: BLOOM.white, hat: BLOOM.yellow, brim: 0.72, scale: 1.12 } as const;
    for (let i = 0; i < 9; i++) person('fanfare', sx - 3.9 + (i % 5) * 1.95 + (i > 4 ? 0.95 : 0), sz + (i > 4 ? -1.4 : 0.8), stage + (i > 4 ? 0.7 : 0), -0.5, 'hold', { ...band, tool: i === 1 || i === 7 ? 'tambour' : 'cuivre', phase: (i % 3) * 0.05 });
    person('fanfare', sx - 1.5, sz + 5.4, stage, PI - 0.3, 'cheer', { ...band, cloth: BLOOM.white, pants: BLOOM.fuchsia, brim: 1.25, phase: 0 }); // chef de fanfare
    k.box(sx - 1.5, G, sz + 4.9, 1.6, stage - G, 2.6, STONE);
    ville.reserve(rect(sx - 6.6, sz - 4, sx + 6.6, sz + 6.4));
    // fleuristes : cagettes, seaux et arrosoir posé
    const [fx, fz] = [-23.5, -55.6];
    for (let i = 0; i < 9; i++) {
      const [x, z] = [fx - 4.4 + (i % 3) * 4.4 + (i > 5 ? 0.5 : 0), fz - 3 + Math.floor(i / 3) * 2.5];
      k.box(x, G, z, 3.4, 0.6 + (2 - Math.floor(i / 3)) * 0.65, 1.3, 0xb98a56);
      bloom.add(0.26, (b) => b.box(x, 0.5 + (2 - Math.floor(i / 3)) * 0.65, z, 3.2, 0.55, 1.15, BLOOMS[(i * 3) % 7]));
    }
    wateringCan(k, 0x5fc48a, placeY(fx - 2.4, 5.2, fz - 2.6, 0.9)); // arrosoir géant posé sur les cagettes
    ville.reserve(rect(fx - 6.6, fz - 4, fx + 6.4, fz + 3.6));
    for (const [x, pose] of [[fx - 5, 'wave'], [fx - 1.6, 'point'], [fx + 2.4, 'cheer']] as const) person('coins', x, fz + 3.4, G, 0.5, pose, gardener);
    person('coins', fx - 0.5, fz + 5, G, PI / 2, 'push', { ...gardener, range: 3.2, speed: 2.4, tool: 'brouette' });
    // sud : baraque à frites à droite, gaufres à gauche
    friterie(k, ville.skin, placeY(25, G, 41.6, -PI / 2 - 0.35), rand);
    gaufres(k, ville.skin, placeY(-20.5, G, 41, PI / 2 + 0.3));
    gaufres(k, ville.skin, placeY(-28.5, G, 43, PI / 2 + 0.3));
    for (const [x, z, r] of [[25, 41.6, 4.6], [-20.5, 41, 2.8], [-28.5, 43, 2.8]] as const) ville.reserveDisk(x, z, r);
    for (let i = 0; i < 5; i++) person('coins', 20.6 + (i % 2) * 0.3, 37.4 + i * 1.7, G, PI / 2 + 0.2, i % 3 ? 'idle' : 'wave', { cloth: tone() });
    for (let i = 0; i < 4; i++) person('coins', -17.4, 41.2 + i * 1.3, G, -PI / 2, i % 2 ? 'idle' : 'cheer', { cloth: tone() });
  }

  // =============================================================== 6. Le jardinier et sa fleur
  {
    const y = carpetY(GAG_AT.x);
    k.cyl(GAG_AT.x, y - 0.5, GAG_AT.z, 0.85, 1.05, 0xc8643c);
    k.cyl(GAG_AT.x, y + 0.45, GAG_AT.z, 0.98, 0.22, 0xdf7a4c);
    k.cyl(GAG_AT.x, y + 0.62, GAG_AT.z, 0.84, 0.08, 0x5a3a22);
    // caisse de plants d'avance
    k.box(GAG_AT.x + 1.6, carpetY(GAG_AT.x + 1.6) - 0.3, GAG_AT.z - 2.6, 1.6, 0.9, 1.3, 0xb98a56);
    bloom.add(0.24, (b) => {
      for (let i = 0; i < 6; i++) pompon(b, GAG_AT.x + 1.1 + (i % 3) * 0.5, carpetY(GAG_AT.x + 1.6) + 0.85, GAG_AT.z - 2.9 + Math.floor(i / 3) * 0.6, 0.3, i % 2 ? BLOOM.pink : BLOOM.fuchsia);
    });
    person('gag', GAG_AT.x + 0.4, GAG_AT.z - 2.1, carpetY(GAG_AT.x + 0.4) + 0.02, 0, 'proud', { ...gardener, cloth: BLOOM.white, pants: 0x3f8f5a, scale: 1.32, phase: 0 });
  }

  // =============================================================== 7. La petite fontaine, costumée en abeille jardinière
  {
    const [mx, mz] = [BXL.manneken[0], BXL.manneken[1] - 3];
    const rose = beeBoy(k, bloom, placeY(mx, G, mz, 0));
    st.sprays.push({ from: rose, vel: V(0, 1.4, 1.35), spread: 0.35, life: 1, drops: 34, size: 0.075, colors: [0xbfe8fb, 0x9fdcf6, 0xffffff], mode: 0 });
    for (const [x, z, pose] of [[-5.2, 3.6, 'point'], [-6.4, 2.2, 'cheer'], [5.2, 3.4, 'wave'], [6.5, 1.8, 'cheer'], [-7.6, 0.6, 'idle'], [7.6, 0.2, 'point']] as const) person('centre', mx + x, mz + z, G, Math.atan2(-x, -z), pose, { cloth: tone() });
    person('centre', mx + 4.2, mz + 5.2, G, -PI / 2 - 0.2, 'hold', { cloth: BLOOM.white, pants: BLOOM.fuchsia, hat: BLOOM.yellow, brim: 1.25, tool: 'bouquet' });
    person('centre', mx - 4.2, mz + 5.2, G, PI / 2 + 0.2, 'hold', { ...gardener, tool: 'bouquet' });
  }

  // =============================================================== 8. L'Atomium en fleurs et son parc
  const [ax, az] = BXL.atomium;
  const suits = [[BLOOM.pink, BLOOM.white, BLOOM.fuchsia], [BLOOM.yellow, BLOOM.orange], [BLOOM.violet, BLOOM.sky, BLOOM.white], [BLOOM.red, BLOOM.yellow], [BLOOM.white, BLOOM.pink]] as const;
  bloom.add(0.95, (b) => atomiumBalls.centers.forEach((c, i) => flowerBall(b, c.x, c.y, c.z, atomiumBalls.radius * 1.07, suits[i % 5], 18, 11)));
  // fleurs géantes au bord de la pelouse, face au grand tremplin
  for (let i = 0; i < 9; i++) {
    const a = PI + 0.25 + i * 0.32;
    const [x, z] = [ax + Math.cos(a) * 27, az + Math.sin(a) * 27];
    const h = 6 + ((i * 0.7) % 2.6);
    k.beam(V(x, G, z), V(x, h, z), 0.4, LEAF, true);
    k.prim('cone4', x + 0.9, h * 0.4, z, 0.45, 2.4, 0.3, 0x5fb04a, 0, undefined, 0, -0.9);
    bloom.add(0.34, (b) => {
      const m = placeY(x, h, z, PI + 0.1);
      for (let q = 0; q < 9; q++) b.prim('dome', Math.sin(q * 0.698) * 1.5, Math.cos(q * 0.698) * 1.5, 0, 0.62, 0.95, 0.35, BLOOMS[i % 6], 0, m, 0, -q * 0.698);
      b.prim('dome', 0, 0, 0, 1, 0.5, 1, i % 2 ? BLOOM.yellow : BLOOM.white, 0, m, PI / 2);
    });
    ville.reserveDisk(x, z, 1);
  }
  for (const [x, z, yaw] of [[ax - 28, az - 26, 0.6], [ax - 26, az - 28, 2.4], [ax + 22, az - 33, -2.6], [ax + 30, az - 33, 2.6]] as const) person('parc', x, z, G, yaw, joy(), { cloth: tone() });
  for (let i = 0; i < 12; i++) {
    const s = ville.track.spline.project(V(262, 0, 134)).t * ville.track.length + i * 4.2 - 26;
    const [x, z] = ville.at(s, -(W + 2.7 + (i % 2) * 0.9));
    person('parc', x, z, ville.landY(x, z), ville.facing(s, -1) + (rand() - 0.5) * 0.4, joy(), { cloth: tone() });
  }

  // =============================================================== 9. Abeilles, montgolfières, fontaines du dernier tour
  for (const [x, y, z, r, speed] of [
    [24, 10.5, -8, 5, 0.5], [-25, 9.5, -20, 5.5, -0.45], [-23, 11, 24, 4.5, 0.55], [25, 9, 30, 4, -0.6],
    [mx0(), 9.5, 118, 4, 0.6], [ax - 30, 9, az - 40, 6, -0.4], [ax + 14, 13, az - 44, 6, 0.4], [ax, 46, az - 24, 9, 0.3], [150, 11, -284, 6, 0.4], [226, 10, -96, 6, -0.4],
  ] as const) st.bees.push({ x, y, z, r, speed });
  for (const [i, [x, y, z, r]] of ([[-31, 27, -34, 5.6], [33, 31, -52, 6.2], [30, 24, 16, 4.8], [-34, 34, 30, 5.4], [112, 40, -150, 6], [150, 32, -278, 6], [232, 30, -96, 5.6], [316, 36, -20, 5.6], [246, 34, 196, 6], [356, 42, 196, 6.4], [120, 34, 112, 5.4]] as const).entries())
    st.balloons.push({ x, y, z, r, colors: suits[i % 5] });
  const paint = [[0xff8ac4, 0xffc0de], [0xffd84a, 0xfff0a8], [0x7ad0ff, 0xc8f0ff], [0xb48cff, 0xe0d0ff]] as const;
  for (const [i, [x, z, y, up]] of ([[17.1, -53.6, 0.6, 13.5], [-17.1, -53.6, 0.6, 13.5], [17.1, 37.4, 0.6, 13], [-17.1, 37.4, 0.6, 13], [ax - 20, az - 20, 0.4, 17], [ax + 20, az - 20, 0.4, 17]] as const).entries()) {
    k.cyl(x, G, z, 1.5, 0.7, 0xe8e0cc);
    k.cyl(x, G + 0.6, z, 1.25, 0.12, 0x8fd0ea);
    st.sprays.push({ from: V(x, y, z), vel: V(0, up, 0), spread: 0.85, life: (2 * up) / 9.8, drops: 72, size: 0.25, colors: [...paint[i % 4], 0xffffff], mode: 2 });
  }
  return st;
}
const mx0 = (): number => BXL.manneken[0] + 9;

/**
 * Le garçonnet de la fontaine en costume d'abeille intégral (capuche, combinaison rayée, ailes), un petit arrosoir à la
 * main au-dessus d'une vasque plantée. Repère : +z vers la rue. Renvoie la pomme de l'arrosoir (monde).
 */
function beeBoy(k: PropKit, bloom: Bloom, m: THREE.Matrix4): THREE.Vector3 {
  const S = 0xcfc3a8;
  const SS = 0xa99d84;
  const dark = 0x2b2230;
  k.box(0, 0, -3.2, 7, 6.5, 1.2, S, 0, m);
  k.prim('cyl8', 0, 6.5, -3.2, 3.5, 1.2, 3.5, S, 0, m, PI / 2);
  k.box(0, 1.2, -2.55, 4.6, 5, 0.1, 0x6f9ea6, 0, m);
  k.cyl(0, 0, 0.4, 3.2, 0.95, SS, m);
  k.cyl(0, 0.9, 0.4, 2.9, 0.12, 0x5a3a22, m);
  k.cyl(0, 0, -1.2, 0.95, 2.6, S, m);
  k.cyl(0, 2.6, -1.2, 1.25, 0.3, SS, m);
  bloom.add(0.24, (b) => {
    b.cyl(0, 0.98, 0.4, 2.75, 0.12, BLOOM.pink, m);
    for (let i = 0; i < 16; i++) pompon(b, Math.sin(i * 2.4) * (0.7 + (i % 4) * 0.55), 1.3 + (i % 3) * 0.14, 1.3 + Math.cos(i * 2.4) * (0.4 + (i % 4) * 0.3), 0.32, i % 4 === 3 ? LEAF : BLOOMS[i % 6], m);
    // couronne de fleurs sur la niche
    for (let i = 0; i <= 14; i++) pompon(b, Math.cos((i / 14) * PI) * 3.4, 6.5 + Math.sin((i / 14) * PI) * 3.4, -2.55, 0.42, i % 2 ? LEAF : BLOOMS[(i >> 1) % 6], m);
  });
  // l'enfant : 3 m, pour se voir de la rue
  const f = placeY(0, 2.9, -1.1, 0).premultiply(m);
  for (const s of [-1, 1]) {
    k.cyl(s * 0.3, 0, 0, 0.24, 0.75, dark, f);
    k.box(s * 0.3, 0, 0.12, 0.4, 0.2, 0.62, BLOOM.yellow, 0, f);
    k.prim('circle', s * 0.85, 1.75, -0.42, 0.62, 0.95, 1, 0xf2fbff, 0, f, 0, s * -0.5);
    k.prim('circle', s * 0.85, 1.75, -0.44, 0.62, 0.95, 1, 0xdff0fa, PI, f, 0, s * 0.5);
  }
  for (const [y, r, h, c] of [[0.6, 0.66, 0.3, BLOOM.yellow], [0.88, 0.74, 0.28, dark], [1.14, 0.74, 0.28, BLOOM.yellow], [1.4, 0.66, 0.26, dark], [1.64, 0.5, 0.24, BLOOM.yellow]] as const) k.cyl(0, y, 0, r, h, c, f);
  k.prim('dome', 0, 2.32, 0, 0.62, 0.66, 0.6, BLOOM.yellow, 0, f);
  k.prim('dome', 0, 2.32, 0, 0.62, 0.52, 0.6, BLOOM.yellow, 0, f, PI);
  k.prim('dome', 0, 2.3, 0.3, 0.46, 0.4, 0.46, 0xf0c8a4, 0, f, PI / 2);
  for (const s of [-1, 1]) {
    k.prim('circle', s * 0.17, 2.36, 0.69, 0.07, 0.1, 1, dark, 0, f);
    k.prim('circle', s * 0.27, 2.2, 0.66, 0.08, 0.06, 1, 0xff9a9a, s * 0.4, f);
    k.beam(V(s * 0.2, 2.9, 0).applyMatrix4(f), V(s * 0.42, 3.4, 0.1).applyMatrix4(f), 0.07, dark);
    pompon(k, s * 0.42, 3.45, 0.1, 0.16, BLOOM.yellow, f);
    k.beam(V(s * 0.52, 1.7, 0.05).applyMatrix4(f), V(s * 0.2, 1.5, 0.95).applyMatrix4(f), 0.24, BLOOM.yellow, true);
  }
  k.prim('box', 0, 2.1, 0.7, 0.2, 0.05, 0.04, 0x9a2f2f, 0, f);
  // arrosoir tenu à deux mains, penché
  const can = new THREE.Matrix4().makeRotationX(0.45).setPosition(0, 1.62, 1.05).scale(V(0.36, 0.36, 0.36)).premultiply(f);
  wateringCan(k, BLOOM.sky, can);
  return V(0, -1.45, 3.45).applyMatrix4(can);
}

/** Parties animées : tout suit l'horloge de course (`updateShow`), figé en pause et identique chez tous les joueurs. */
export function addFleurs(track: BuiltTrack, st: FleursStage): FleursInfo {
  const clock: FleursClock = { uT: { value: 0 }, uCalm: { value: 1 }, uFree: { value: 0 } };
  const { decor, spline } = track;
  const flowers = flowerMaterial(clock);
  const mesh = (g: THREE.BufferGeometry, mat: THREE.Material, name: string): THREE.Mesh => {
    const m = new THREE.Mesh(g, mat);
    m.name = `bruxelles:fleurs:${name}`;
    m.userData.bankAware = true;
    decor.add(m);
    return m;
  };
  const carpet = buildCarpet(track, clock);
  decor.add(carpet);
  mesh(st.bloom.build(), flowers, 'massifs').receiveShadow = true;
  const sky = new Bloom();
  st.balloons.forEach(({ x, y, z, r, colors }, i) => {
    const phase = (i * 0.29) % 1;
    sky.add(0.62, (k) => balloon(k, x, y, z, r, colors), phase, 1.3);
    sky.add(0, (k) => basket(k, x, y, z, r), phase, 1.3);
  });
  mesh(sky.build(), flowers, 'ballons');

  // --- Personnages : chaque lot est mélangé, pour être éclairci sans trou
  const figures = new FleursFigures(clock);
  let count = 0;
  let gardener: THREE.InstancedMesh | null = null;
  const all: Walker[] = [];
  for (const [lot, list] of st.lots) {
    const [still, moving] = [list.filter((p) => p.range === 0), list.filter((p) => p.range > 0)];
    const mixed = still.map((who, i) => ({ who, i: who.tool ? -1 : (i * 0.618034) % 1 })).sort((a, b) => a.i - b.i).map(({ who }) => who);
    const held = still.filter((p) => p.tool).length;
    if (mixed.length) {
      const m = figures.lot(`bruxelles:fleurs:foule:${lot}`, mixed, lot === 'gag' ? 1 : held, lot === 'balcons' || lot === 'parc' ? 1 : 0);
      if (lot === 'gag') gardener = m;
      decor.add(m);
    }
    if (moving.length) decor.add(figures.lot(`bruxelles:fleurs:foule:${lot}:marche`, moving, moving.length));
    all.push(...list);
    count += list.length;
  }
  if (!gardener) throw new Error('Bruxelles : le jardinier du gag n’a pas de place');
  gardener.name = 'bruxelles:fleurs:jardinier'; // la vedette du gag : jamais retirée
  // de loin, la place est cachée par la ville : rien de ce qui y danse n'est calculé
  const near = (o: THREE.Mesh): THREE.LOD => cullBeyond(o, 0, -8, 200);
  decor.add(...buildTools(clock, all).map((o) => (o.name.endsWith('bouquet') ? o : near(o))), near(buildGiants(clock, st.giants)), buildBees(clock, st.bees));

  // --- Arrosoirs, eau, pétales, fleur du jardinier
  const kit = new PropKit();
  wateringCan(kit, 0xffffff);
  const canMesh = new THREE.InstancedMesh(kit.build(), createToonMaterial({ vertexColors: true }), st.cans.length);
  canMesh.name = 'bruxelles:fleurs:arrosoirs';
  const tint = new THREE.Color();
  st.cans.forEach((c, i) => {
    canMesh.setColorAt(i, tint.setHex(c.tone));
    canMesh.setMatrixAt(i, placeY(c.x, c.y, c.z, c.yaw));
  });
  canMesh.computeBoundingSphere();
  canMesh.boundingSphere!.radius += 4;
  const water = new FleursWater(clock, st.sprays, mulberry32(8));
  const petals = new FestaConfetti('bruxelles:fleurs:petales', [BLOOM.pink, 0xffa8cc, BLOOM.fuchsia, BLOOM.white, BLOOM.yellow, BLOOM.orange], false);
  const tau = { value: 99 };
  const gag = buildGagFlower(clock, tau);
  gag.position.set(GAG_AT.x, carpetY(GAG_AT.x) + 0.68, GAG_AT.z);
  gag.rotation.y = -0.55; // face aux karts qui arrivent
  decor.add(near(canMesh), water.mesh, petals.mesh, near(gag));

  let calmAt = -1;
  let calm = 1;
  track.addUpdater((_dt, now) => {
    if (now < calmAt && now > calmAt - 2) return;
    calmAt = now + 1;
    calm = reducedMotionActive() ? 0.3 : 1;
  });

  const L = track.length;
  const floor = (p: THREE.Vector3): number => {
    if (Math.abs(p.x) > 13 || p.z < CARPET.z0 || p.z > CARPET.z1) return NaN;
    return spline.surfaceY(spline.project(p).t * L, p.x);
  };
  let hitAt = -99;
  track.updateCrowd = (time, karts, n) => {
    petals.kick(time, karts, n, floor);
    if (time < hitAt) hitAt = -99; // nouvelle course
    if (time - hitAt < GAG.bloom + 0.3) return;
    for (let i = 0; i < n && i < karts.length; i++) {
      const p = karts[i];
      if (Math.abs(p.x) > 14 || Math.abs(p.z - GAG_AT.z) > GAG_AT.reach) continue;
      hitAt = time;
      return;
    }
  };
  const anim = gardener.geometry.getAttribute('iAnim') as THREE.InstancedBufferAttribute;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  const at = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  track.updateShow = (raceTime, leadLaps, laps) => {
    if (raceTime < hitAt) hitAt = -99;
    const free = releaseAt(leadLaps, laps);
    clock.uT.value = raceTime;
    clock.uCalm.value = calm;
    clock.uFree.value = free;
    petals.tick(raceTime);
    petals.calm = calm < 1;
    petals.release = free * 0.75;
    tau.value = Math.min(99, raceTime - hitAt);
    // le jardinier : bras au ciel, puis il se penche et replante, puis il est très fier
    anim.array[0] = tau.value < GAG.pull ? 1 : tau.value < GAG.bloom ? 5 : 7;
    anim.needsUpdate = true;
    for (let i = 0; i < st.cans.length; i++) {
      const c = st.cans[i];
      const pour = pouring(raceTime, c.offset);
      e.set(POUR.tilt * pour + 0.04 * calm * Math.sin(raceTime * 1.3 + i), c.yaw, 0.05 * calm * Math.sin(raceTime * 0.9 + i * 2));
      canMesh.setMatrixAt(i, m.compose(at.set(c.x, c.y, c.z), q.setFromEuler(e), one));
    }
    canMesh.instanceMatrix.needsUpdate = true;
  };
  track.updateShow(0, 0, 3);
  return { ...st, figures: count, carpet, canMesh, water, petals, gag, gardener, tau };
}

export { GIANT_RADIUS };
