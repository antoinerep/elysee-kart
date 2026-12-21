/**
 * Berlin — le « Kiez » (Friedrichshain/Kreuzberg) face à l'East Side Gallery : le petit centre du circuit.
 *
 * Côté sud de la ligne droite z = 200 (cap est), en coordonnées monde :
 *  - trottoir berlinois (« Berliner Gehweg ») : bande de dalles de granit entre deux bandes de mosaïque ;
 *  - front bâti continu d'Altbauten (corniches alignées à 19 m), une dent creuse (« Baulücke ») ouverte sur
 *    la cour intérieure (Hinterhof : arbre, poubelles colorées, vélos, Hinterhaus) avec un Biergarten et un
 *    grand pignon aveugle peint (motif géométrique générique) ;
 *  - rez-de-chaussée vivants : Späti (caisses, banc), café à terrasse (store rayé, guéridons, parasols),
 *    Imbiss (broche, mange-debout), fleuriste ; colonnes Morris berlinoises (Litfaßsäulen), lanternes à gaz
 *    vert sombre, arbres d'alignement, arceaux à vélos.
 * Aucune enseigne lisible, aucune marque. Les immeubles/arbres/vélos sont renvoyés pour instanciation.
 */
import * as THREE from 'three';
import type { GeometryBatch } from '../../TrackBuilder';
import { ALTBAU, ALTBAU_TINTS } from './buildings';
import { BER, PropKit, placeY } from './kit';

export interface Placed {
  x: number;
  z: number;
  yaw: number;
  /** Échelle (x = largeur de façade, y = hauteur). */
  sx: number;
  sy: number;
  tint: number;
}

export interface KiezResult {
  altbauA: Placed[];
  altbauB: Placed[];
  trees: Array<{ x: number; z: number; s: number }>;
  bikes: Array<{ x: number; z: number; yaw: number }>;
  /** Lanternes (x, z) : instanciées avec celles du reste du circuit. */
  lamps: Array<{ x: number; z: number; yaw: number }>;
  /** Emprise (monde) réservée au Kiez : le placement aléatoire du bâti l'évite. */
  zone: { x0: number; x1: number; z0: number; z1: number };
  /** Dent creuse (Baulücke) : x0..x1. */
  gap: [number, number];
}

export const KIEZ = { x0: 24, x1: 238, roadZ: 200, gap: [116, 132] as [number, number] } as const;

const UP = new THREE.Vector3(0, 1, 0);

export function buildKiez(k: PropKit, ground: GeometryBatch, wallHalf: number, groundY: number, rand: () => number): KiezResult {
  const zCurb = KIEZ.roadZ + wallHalf + 0.3;
  const zFront = zCurb + 9.2; // nu des façades
  const { x0, x1 } = KIEZ;
  const [g0, g1] = KIEZ.gap;
  const top = -0.04;
  const C = (h: number): THREE.Color => new THREE.Color(h);
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  const flat = (ax: number, az: number, bx: number, bz: number, y: number, c: number): void =>
    ground.quad(V(ax, y, az), V(bx, y, az), V(bx, y, bz), V(ax, y, bz), C(c), UP);

  // ------------------------------------------------------------------ trottoir (dalle) + Gehweg
  k.box((x0 + x1) / 2, groundY - 0.2, (zCurb + zFront) / 2 + 0.3, x1 - x0, top - groundY + 0.2, zFront - zCurb + 0.6, 0xa9a59c);
  flat(x0, zCurb, x1, zCurb + 2.3, top + 0.02, 0x8c8982); // mosaïque côté bordure (arbres, lanternes)
  flat(x0, zCurb + 2.3, x1, zCurb + 5.9, top + 0.02, 0xc9c6be); // dalles de granit
  flat(x0, zCurb + 5.9, x1, zFront, top + 0.02, 0x9d998f); // mosaïque côté façades
  for (let x = x0 + 1.5; x < x1; x += 1.5) flat(x - 0.04, zCurb + 2.3, x + 0.04, zCurb + 5.9, top + 0.03, 0xa7a49c); // joints

  // ------------------------------------------------------------------ front bâti continu + dent creuse
  const altbauA: Placed[] = [];
  const altbauB: Placed[] = [];
  const zc = zFront + ALTBAU.d / 2;
  const fronts: Array<{ a: number; b: number; kind: 'A' | 'B' }> = [];
  const row = (from: number, to: number): void => {
    let x = from;
    while (to - x > 12) {
      let w = 17 + rand() * 6;
      if (to - x - w < 12) w = to - x; // dernier immeuble : complète la rangée
      fronts.push({ a: x, b: x + w, kind: rand() < 0.55 ? 'A' : 'B' });
      x += w;
    }
  };
  row(x0, g0);
  row(g1, x1);
  const tintAt = (i: number): number => ALTBAU_TINTS[(i * 5 + 3) % ALTBAU_TINTS.length];
  fronts.forEach((f, i) => {
    const p: Placed = { x: (f.a + f.b) / 2, z: zc, yaw: Math.PI, sx: (f.b - f.a) / ALTBAU.w, sy: 0.97 + rand() * 0.06, tint: tintAt(i) };
    (f.kind === 'A' ? altbauA : altbauB).push(p);
  });
  // Hinterhäuser (fond des cours) et ailes latérales encadrant la cour vue par la dent creuse
  const zBack = zFront + ALTBAU.d + 11 + ALTBAU.d / 2;
  for (let x = x0 + 12; x < x1 - 8; x += 21) altbauB.push({ x, z: zBack, yaw: Math.PI, sx: 1.0, sy: 0.9, tint: tintAt(Math.round(x)) });
  for (const x of [g0 - 3.5, g1 + 3.5]) {
    altbauB.push({ x, z: zFront + ALTBAU.d + 5.5, yaw: x < (g0 + g1) / 2 ? Math.PI / 2 : -Math.PI / 2, sx: 0.55, sy: 0.9, tint: 0xd9d5cc });
  }

  // ------------------------------------------------------------------ Baulücke : Biergarten, pignon peint, Hinterhof
  {
    const courtD = ALTBAU.d + 11;
    k.box((g0 + g1) / 2, groundY - 0.2, zFront + courtD / 2, g1 - g0 + 0.4, top - groundY + 0.2, courtD, 0xa9a59c); // sol de la cour au niveau du trottoir
    flat(g0, zFront, g1, zFront + 9, top + 0.02, 0xc4ae84); // gravier / sable du Biergarten
    flat(g0, zFront + 9, g1, zFront + courtD, top + 0.02, 0x8f8c86); // pavés de la cour
    // pignon aveugle peint sur le flanc ouest de l'immeuble est (vu par les karts qui roulent vers l'est)
    const xw = g1 - 0.05;
    const nW = new THREE.Vector3(-1, 0, 0);
    const wall = (za: number, zb: number, ya: number, yb: number, c: number): void => k.quad(V(xw, ya, za), V(xw, ya, zb), V(xw, yb, zb), V(xw, yb, za), c, nW);
    const tri = (a: [number, number], b: [number, number], c: [number, number], col: number): void =>
      k.batch.tri(V(xw - 0.02, a[1], a[0]), V(xw - 0.02, b[1], b[0]), V(xw - 0.02, c[1], c[0]), C(col), nW);
    const za = zFront + 0.6;
    const zb = zFront + ALTBAU.d - 0.6;
    wall(za, zb, 1, 17.5, 0x2f6f9e); // fond bleu
    wall(za, zb, 1, 5.5, 0x3a8f5c); // bande verte
    const zm = (za + zb) / 2;
    for (let i = 0; i < 10; i++) {
      // soleil (disque à 10 secteurs)
      const a0 = (i / 10) * Math.PI * 2;
      const a1 = ((i + 1) / 10) * Math.PI * 2;
      tri([zm, 12.5], [zm + Math.cos(a0) * 3.6, 12.5 + Math.sin(a0) * 3.6], [zm + Math.cos(a1) * 3.6, 12.5 + Math.sin(a1) * 3.6], 0xf2c200);
    }
    tri([za, 5.5], [zm - 1, 10], [zm + 1.5, 5.5], 0xf4a261); // collines
    tri([zm - 1, 5.5], [zm + 3, 9], [zb, 5.5], 0xe76f51);
    for (let i = 0; i < 4; i++) wall(za + 1 + i * 3.2, za + 2.4 + i * 3.2, 15.2, 16.5, [0xff8fab, 0xf7f7f7, 0xffd166, 0x8ab17d][i]);
    // Biergarten : tables et bancs de brasserie, guirlande de fanions (sans texte)
    for (let i = 0; i < 3; i++) {
      const x = g0 + 3 + i * 5;
      const z = zFront + 4.5;
      k.box(x, top + 0.68, z, 0.9, 0.08, 2.6, 0x9a6a3e); // plateau
      for (const dz of [-1.0, 1.0]) k.box(x, top, z + dz, 0.7, 0.68, 0.08, 0x6b4a2e); // pieds
      for (const dx of [-0.9, 0.9]) k.box(x + dx, top + 0.4, z, 0.3, 0.06, 2.6, 0x8a5a36); // bancs
      for (const dx of [-0.9, 0.9]) k.box(x + dx, top, z, 0.24, 0.4, 0.3, 0x6b4a2e);
    }
    const flags = [BER.red, BER.yellow, 0x2a9d8f, BER.white, 0x6a4c93];
    for (let i = 0; i < 9; i++) {
      const x = g0 + 1 + i * 1.75;
      const y = 4.6 - Math.sin((i / 8) * Math.PI) * 0.9;
      k.batch.tri(V(x, y, zFront + 1), V(x + 1.4, y, zFront + 1), V(x + 0.7, y - 0.7, zFront + 1), C(flags[i % flags.length]), new THREE.Vector3(0, 0, -1));
    }
    k.beam(V(g0, 4.6, zFront + 0.99), V(g1, 4.6, zFront + 0.99), 0.04, 0x30343a);
    // Hinterhof : poubelles (couvercles bleu / jaune / brun / gris), vélos, arbre
    const lids = [0x2b5d9a, 0xf2c200, 0x7a4a2a, 0x5b5f66, 0x2b5d9a];
    lids.forEach((c, i) => {
      const x = g0 + 2 + i * 1.3;
      const z = zFront + ALTBAU.d + 9;
      k.box(x, top, z, 1.1, 1.2, 1.1, 0x4a4e55);
      k.box(x, top + 1.2, z, 1.2, 0.14, 1.2, c);
    });
  }

  // ------------------------------------------------------------------ rez-de-chaussée : boutiques
  const shopAt = (i: number): { a: number; b: number } | null => fronts[i] ?? null;
  const zf = zFront - 0.05;
  const nRoad = new THREE.Vector3(0, 0, -1);
  const band = (xa: number, xb: number, ya: number, yb: number, c: number): void => k.quad(V(xa, ya, zf), V(xb, ya, zf), V(xb, yb, zf), V(xa, yb, zf), c, nRoad);
  const props = (fi: number, kind: 'spati' | 'cafe' | 'imbiss' | 'fleurs'): void => {
    const f = shopAt(fi);
    if (!f) return;
    const xm = (f.a + f.b) / 2;
    const xs = xm - 6.6; // vitrine ouest de l'immeuble (cf. buildings.ts)
    const m = placeY(xs, top, zf, Math.PI); // +z local = vers la route
    if (kind === 'spati') {
      band(xs - 2.6, xs + 2.6, 3.3, 4.1, 0xffd23f); // bandeau (vierge)
      for (let i = 0; i < 6; i++) k.box(-1.8 + (i % 3) * 0.62, Math.floor(i / 3) * 0.32, 0.6, 0.58, 0.32, 0.42, i % 2 === 0 ? 0x2f7d4a : 0xd9822b, 0, m);
      k.box(1.4, 0, 0.7, 1.8, 0.45, 0.45, 0x7a5a3a, 0, m); // banc
      k.box(1.4, 0.45, 0.5, 1.8, 0.5, 0.08, 0x7a5a3a, 0, m);
      k.box(2.9, 0, 0.5, 0.6, 1.1, 0.5, 0xc8102e, 0, m); // glacière
    } else if (kind === 'cafe') {
      // store rayé (Markise) + terrasse
      for (let i = 0; i < 8; i++) k.prim('box', -2.8 + i * 0.8, 3.35, 1.0, 0.8, 0.06, 2.2, i % 2 === 0 ? 0x2f6f5a : 0xf2f0ea, 0, m, 0.32);
      for (let t = 0; t < 4; t++) {
        const tx = 1.8 - t * 2.6;
        const tz = 2.1 + (t % 2) * 0.9;
        k.cyl(tx, 0, tz, 0.05, 0.75, 0x30343a, m, 6);
        k.cyl(tx, 0.75, tz, 0.42, 0.05, 0xe9e5da, m, 8);
        for (const dx of [-0.65, 0.65]) {
          k.box(tx + dx, 0, tz, 0.42, 0.45, 0.42, 0x8a5a36, 0, m);
          k.box(tx + dx * 1.25, 0.45, tz, 0.06, 0.45, 0.42, 0x8a5a36, 0, m);
        }
      }
      for (const px of [-2.1, -4.7]) {
        k.cyl(px, 0, 2.4, 0.05, 2.4, 0xd8d4cc, m, 6);
        k.cone(px, 2.0, 2.4, 1.6, 0.7, px > -3 ? 0xe9c46a : 0xe63946, m);
        k.cyl(px, 0, 2.4, 0.3, 0.12, 0x5b5f66, m, 6);
      }
    } else if (kind === 'imbiss') {
      band(xs - 2.4, xs + 2.4, 3.2, 4.0, 0xc8102e);
      k.box(0, 0, 0.35, 4.2, 1.05, 0.7, 0xd9d3c4, 0, m); // comptoir
      k.cone(-1, 1.05, 0.2, 0.35, 1.3, 0xa4542e, m); // broche
      k.cyl(-1, 1.05, 0.2, 0.04, 1.6, 0x9aa1a6, m, 6);
      for (const x of [3.3, 5.0]) {
        k.cyl(x, 0, 1.9, 0.06, 1.1, 0x4a4f55, m, 6);
        k.cyl(x, 1.1, 1.9, 0.38, 0.05, 0xe6e2d8, m, 8);
      }
    } else {
      band(xs - 2.4, xs + 2.4, 3.2, 3.8, 0x2f7d4a);
      const fl = [0xe63946, 0xffd166, 0xff8fab, 0xf7f7f7, 0x9b5de5, 0xf4a261];
      for (let i = 0; i < 8; i++) {
        const x = -2.2 + (i % 4) * 1.1;
        const z = 0.5 + Math.floor(i / 4) * 0.8;
        k.cyl(x, 0, z, 0.28, 0.5, 0x6b6f76, m, 6);
        k.dome(x, 0.5, z, 0.42, 0.45, fl[i % fl.length], m);
      }
    }
  };
  // les 4 commerces sur les façades les plus visibles (des deux côtés de la dent creuse)
  const firstEast = fronts.findIndex((f) => f.a >= g1 - 1e-6);
  props(Math.max(0, firstEast - 2), 'fleurs');
  props(Math.max(0, firstEast - 1), 'spati');
  props(firstEast, 'cafe');
  props(firstEast + 2, 'imbiss');
  props(1, 'cafe');

  // ------------------------------------------------------------------ mobilier : Litfaßsäulen, arceaux
  const litfass = (x: number, z: number): void => {
    const m = placeY(x, top, z, 0);
    k.cyl(0, 0, 0, 0.75, 0.3, 0x2c4a3a, m);
    const posters = [0xf7f7f7, 0x4cc9f0, 0xf4a261, 0xff8fab, 0xe9c46a, 0x8ab17d];
    for (let i = 0; i < 4; i++) k.cyl(0, 0.3 + i * 0.71, 0, 0.7, 0.71, posters[(i * 2 + Math.round(x)) % posters.length], m, 8);
    k.cyl(0, 3.15, 0, 0.85, 0.2, 0x2c4a3a, m);
    k.dome(0, 3.35, 0, 0.8, 0.55, 0x2c4a3a, m);
    k.cone(0, 3.85, 0, 0.12, 0.5, 0x2c4a3a, m);
  };
  litfass(x0 + 30, zCurb + 1.2);
  litfass(g1 + 26, zCurb + 1.2);

  const trees: KiezResult['trees'] = [];
  const lamps: KiezResult['lamps'] = [];
  const bikes: KiezResult['bikes'] = [];
  for (let x = x0 + 6; x < x1 - 4; x += 16) {
    trees.push({ x, z: zCurb + 1.25, s: 0.9 + rand() * 0.2 });
    lamps.push({ x: x + 8, z: zCurb + 0.6, yaw: Math.PI });
  }
  // arceaux à vélos (Kreuzberger Bügel) + vélos garés perpendiculairement à la rue
  for (const xr of [x0 + 20, g0 - 6, g1 + 12, x1 - 30]) {
    for (let i = 0; i < 4; i++) {
      const x = xr + i * 1.1;
      k.beam(V(x, top, zCurb + 3.2), V(x, top + 0.8, zCurb + 3.2), 0.07, 0x7d848b);
      k.beam(V(x, top + 0.8, zCurb + 3.2), V(x, top + 0.8, zCurb + 4.2), 0.07, 0x7d848b);
      k.beam(V(x, top + 0.8, zCurb + 4.2), V(x, top, zCurb + 4.2), 0.07, 0x7d848b);
      if (rand() < 0.8) bikes.push({ x: x + 0.2, z: zCurb + 3.7, yaw: (rand() - 0.5) * 0.25 });
    }
  }
  // Hinterhof : vélos contre le mur du fond
  for (let i = 0; i < 4; i++) bikes.push({ x: g0 + 9 + i * 0.9, z: zFront + ALTBAU.d + 8.5, yaw: 0.1 * i });
  trees.push({ x: (g0 + g1) / 2 + 2, z: zFront + ALTBAU.d + 4, s: 1.25 });

  return {
    altbauA,
    altbauB,
    trees,
    bikes,
    lamps,
    zone: { x0: x0 - 6, x1: x1 + 6, z0: zCurb - 1, z1: zBack + ALTBAU.d / 2 + 4 },
    gap: [g0, g1],
  };
}

/** Lanterne à gaz berlinoise (mât vert sombre, lanterne à 4 pans, chapeau) — géométrie d'instance. */
export function gasLamp(): THREE.BufferGeometry {
  const k = new PropKit();
  const G = 0x24483a;
  k.cyl(0, 0, 0, 0.16, 0.6, G, undefined, 6);
  k.cyl(0, 0.6, 0, 0.08, 3.6, G, undefined, 6);
  k.box(0, 4.15, 0, 0.5, 0.08, 0.5, G);
  k.prim('cone4', 0, 4.55, 0, 0.32, 0.75, 0.32, 0xfff1c4, Math.PI / 4, undefined, Math.PI);
  k.prim('cone4', 0, 5.05, 0, 0.42, 0.35, 0.42, G, Math.PI / 4);
  k.cone(0, 5.2, 0, 0.06, 0.35, G);
  return k.build();
}
