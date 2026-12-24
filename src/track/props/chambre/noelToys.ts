/**
 * La Chambre, Nuit de Noël — modèles : sapin, cadeaux, sucre d'orge, petit train, chaussettes, bonhomme de neige en
 * peluche, Père Noël en jouet, goûter du bureau. Formes génériques, aucune marque ni personnage existant.
 */
import * as THREE from 'three';
import { CH, PropKit, V, addGeo, placeY } from './kit';
import { disc } from './room';
import { ball } from './toys';

type M4 = THREE.Matrix4;

export const NO = {
  red: 0xe02c3a, redDark: 0xab1c2b, green: 0x1f8a4c, greenDark: 0x14613a, greenLight: 0x35a862, gold: 0xffc83a, cream: 0xfff3dc, white: 0xffffff,
  blue: 0x3f7fe8, pink: 0xf58fb4, purple: 0x9a5fe0, biscuit: 0xd99a55, biscuitDark: 0x7a4a26, coal: 0x24283a, orange: 0xff8a2a, rail: 0xc3cbe0,
} as const;

/** Sapin : hauteur des étages et rayon au bord. */
export const TREE = { base: 9, top: 84, r0: 23, r1: 5, tiers: 7, tips: 9 } as const;

interface Tier {
  y: number;
  h: number;
  r: number;
  turn: number;
}

export function treeTiers(): Tier[] {
  const step = (TREE.top - TREE.base) / (TREE.tiers + 0.7);
  return Array.from({ length: TREE.tiers }, (_, i) => ({ y: TREE.base + i * step, h: step * 1.7, r: TREE.r0 + ((TREE.r1 - TREE.r0) * i) / (TREE.tiers - 1), turn: i * 0.37 }));
}

/** Rayon du feuillage à l'étage `t`, angle `a`, fraction `f` (0 : bord, 1 : pointe). */
export function treeRadius(t: Tier, a: number, f: number): number {
  const u = (((a - t.turn) / (Math.PI * 2)) * TREE.tips * 2) % 2;
  const k = Math.abs(((u + 2) % 2) - 1); // 1 à la pointe d'une branche, 0 au creux
  return t.r * (0.8 + 0.2 * k) * (1 - f);
}

/** Sapin en pot, pointe à `TREE.top`. L'étoile et les boules sont posées par l'appelant. */
export function tree(kit: PropKit, x: number, z: number): void {
  disc(kit, x, -0.13, z, 19, 19, NO.white, 28);
  disc(kit, x, -0.09, z, 17.6, 17.6, NO.red, 28);
  addGeo(kit, new THREE.CylinderGeometry(6.4, 4.8, 7.4, 12), NO.red, [x, 3.6, z]);
  addGeo(kit, new THREE.CylinderGeometry(6.9, 6.7, 1.6, 12), NO.gold, [x, 7, z]);
  kit.cyl(x, 6, z, 2.1, 6, CH.deskDark);
  const tones = [NO.green, NO.greenDark, NO.greenLight, NO.green].map((c) => new THREE.Color(c));
  const dark = new THREE.Color(0x0f4a30);
  const n = TREE.tips * 2;
  treeTiers().forEach((t, i) => {
    const rim = (k: number): THREE.Vector3 => {
      const a = t.turn + ((k + 1) / n) * Math.PI * 2;
      const tip = k % 2 === 0;
      return V(x + Math.cos(a) * t.r * (tip ? 1 : 0.8), t.y - (tip ? 1.5 : 0) * (0.4 + t.r / 30), z + Math.sin(a) * t.r * (tip ? 1 : 0.8));
    };
    const apex = V(x, t.y + t.h, z);
    const under = V(x, t.y + t.h * 0.22, z);
    for (let k = 0; k < n; k++) {
      const [a, b] = [rim(k), rim(k + 1)];
      const out = V((a.x + b.x) / 2 - x, t.r * 0.4, (a.z + b.z) / 2 - z);
      kit.batch.tri(a, b, apex, tones[(k + i) % tones.length], out);
      kit.batch.tri(a, b, under, dark, V(0, -1, 0));
    }
  });
}

/** Étoile à cinq branches en relief, face vers le cap `yaw`. */
export function star(kit: PropKit, x: number, y: number, z: number, r: number, yaw: number): void {
  const m = placeY(x, y, z, yaw);
  const P = (a: number, d: number, w: number): THREE.Vector3 => V(Math.sin(a) * d, Math.cos(a) * d, w).applyMatrix4(m);
  const tones = [new THREE.Color(0xffe07a), new THREE.Color(0xffc02e)];
  for (let i = 0; i < 10; i++) {
    const [a, b] = [(i * Math.PI) / 5, ((i + 1) * Math.PI) / 5];
    const [ra, rb] = i % 2 ? [r * 0.44, r] : [r, r * 0.44];
    for (const s of [-1, 1]) kit.batch.tri(P(a, ra, 0), P(b, rb, 0), P(0, 0, s * r * 0.26), tones[i % 2], V(Math.sin(yaw) * s, 0, Math.cos(yaw) * s));
  }
}

/** Papier d'un cadeau de côté 1, base à y = 0 : boîte et couvercle. */
export function giftPaper(kit: PropKit, c: number, m?: M4): void {
  kit.box(0, 0, 0, 1, 0.78, 1, c, 0, m);
  kit.box(0, 0.7, 0, 1.08, 0.2, 1.08, c, 0, m);
}

/** Ruban du même cadeau : croisillon et nœud à deux boucles. */
export function giftRibbon(kit: PropKit, c: number, m?: M4): void {
  kit.box(0, 0, 0, 0.2, 0.92, 1.12, c, 0, m);
  kit.box(0, 0, 0, 1.12, 0.92, 0.2, c, 0, m);
  for (const s of [-1, 1]) kit.prim('cone4', s * 0.21, 1.03, 0, 0.17, 0.36, 0.13, c, 0, m, 0, s * 1.15);
  kit.box(0, 0.9, 0, 0.16, 0.18, 0.18, c, 0, m);
}

export const CANE = { height: 12.6, hook: 1.7, tube: 0.52 } as const;
/** Sucre d'orge, base à l'origine, crosse vers le +X local ; l'accroche est à (2 × `hook`, `height` − `hook` − 0,8). */
export function caneGeometry(): THREE.BufferGeometry {
  const kit = new PropKit();
  const { height, hook, tube } = CANE;
  const shaft = height - hook;
  const n = 5;
  const cols = [NO.red, NO.white];
  // rayures en biais : un cran de décalage par face
  const P = (i: number, k: number): THREE.Vector3 => {
    const a = (k / 5) * Math.PI * 2;
    return V(Math.cos(a) * tube, Math.min(shaft, Math.max(0, ((i + (k * 2) / 5) / n) * shaft)), Math.sin(a) * tube);
  };
  for (let i = -2; i < n; i++)
    for (let k = 0; k < 5; k++) {
      const [a, b, c, d] = [P(i, k), P(i, k + 1), P(i + 1, k + 1), P(i + 1, k)];
      if (Math.max(c.y, d.y) - Math.min(a.y, b.y) < 0.05) continue;
      const ang = ((k + 0.5) / 5) * Math.PI * 2;
      kit.quad(a, b, c, d, cols[(i + 2) % 2], V(Math.cos(ang), 0, Math.sin(ang)));
    }
  const Q = (i: number, k: number): THREE.Vector3 => {
    const t = Math.PI - (i / 5) * Math.PI * 1.12;
    const a = (k / 4) * Math.PI * 2;
    const r = hook + Math.cos(a) * tube;
    return V(hook + Math.cos(t) * r, shaft + Math.sin(t) * r, Math.sin(a) * tube);
  };
  for (let i = 0; i < 5; i++)
    for (let k = 0; k < 4; k++) {
      const t = Math.PI - ((i + 0.5) / 5) * Math.PI * 1.12;
      const a = ((k + 0.5) / 4) * Math.PI * 2;
      kit.quad(Q(i, k), Q(i, k + 1), Q(i + 1, k + 1), Q(i + 1, k), cols[i % 2], V(Math.cos(t) * Math.cos(a), Math.sin(t) * Math.cos(a), Math.sin(a)));
    }
  return kit.build();
}

/** Voie ronde du petit train : centre (x, z), rayon. */
export function railway(kit: PropKit, x: number, z: number, R: number): void {
  const y = -0.2;
  const n = 32;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    kit.box(x + Math.cos(a) * R, y, z + Math.sin(a) * R, 6.6, 0.4, 1.5, CH.deskDark, -a);
  }
  const m = 44;
  for (const r of [R - 1.9, R + 1.9])
    for (let i = 0; i < m; i++) {
      const [a, b] = [(i / m) * Math.PI * 2, ((i + 1) / m) * Math.PI * 2];
      const P = (t: number, rr: number, h: number): THREE.Vector3 => V(x + Math.cos(t) * rr, h, z + Math.sin(t) * rr);
      kit.quad(P(a, r - 0.25, 0.62), P(b, r - 0.25, 0.62), P(b, r + 0.25, 0.62), P(a, r + 0.25, 0.62), NO.rail, V(0, 1, 0));
      for (const s of [-1, 1]) kit.quad(P(a, r + s * 0.25, 0.1), P(b, r + s * 0.25, 0.1), P(b, r + s * 0.25, 0.62), P(a, r + s * 0.25, 0.62), 0x8791b0, V(Math.cos(a) * s, 0, Math.sin(a) * s));
    }
}

/** Demi-largeur, longueur et hauteur d'une voiture du train ; écart entre deux voitures (m). */
export const TRAIN = { half: 2.7, length: 9, height: 9.5, gap: 10.8, cars: 5 } as const;

/** Train jouet entier, couché sur un cercle de rayon `R` centré à l'origine : tourner le maillage le fait avancer. */
export function trainGeometry(R: number): THREE.BufferGeometry {
  const kit = new PropKit();
  const wheel = (m: M4, z: number, r: number): void => {
    for (const s of [-1, 1]) {
      addGeo(kit, new THREE.CylinderGeometry(r, r, 0.6, 8), NO.coal, [s * 2.2, 0.62 + r, z], [0, 0, Math.PI / 2], [1, 1, 1], m);
      kit.box(s * 2.55, 0.62 + r - r * 0.35, z, 0.1, r * 0.7, r * 0.7, NO.gold, 0, m);
    }
  };
  for (let i = 0; i < TRAIN.cars; i++) {
    // la marche va vers les angles décroissants : la voiture i est derrière
    const m = new THREE.Matrix4().makeRotationY((i * TRAIN.gap) / R).multiply(new THREE.Matrix4().makeTranslation(R, 0, 0));
    if (i === 0) {
      kit.box(0, 1.9, 0, 4.4, 1, 9, NO.coal, 0, m);
      addGeo(kit, new THREE.CylinderGeometry(1.75, 1.75, 5.6, 12), NO.green, [0, 4.5, 1.5], [Math.PI / 2, 0, 0], [1, 1, 1], m);
      addGeo(kit, new THREE.CylinderGeometry(1.9, 1.9, 0.6, 12), NO.gold, [0, 4.5, 4.2], [Math.PI / 2, 0, 0], [1, 1, 1], m);
      kit.box(0, 2.8, -2.8, 4.6, 4.6, 3.2, NO.red, 0, m);
      kit.box(0, 7.4, -2.8, 5.4, 0.7, 4.2, NO.gold, 0, m);
      for (const s of [-1, 1]) kit.box(s * 2.32, 5, -2.8, 0.1, 1.7, 1.9, 0xffe9a0, 0, m);
      kit.cyl(0, 6, 3, 0.6, 2, NO.coal, m);
      addGeo(kit, new THREE.CylinderGeometry(1.15, 0.6, 1, 8), NO.red, [0, 8.4, 3], [0, 0, 0], [1, 1, 1], m);
      kit.dome(0, 6, 0.6, 0.9, 1, NO.gold, m);
      ball(kit, m, 0, 4.9, 4.7, 0.6, 0.6, 0.35, 0xfff2b0, [0, 0, 0], 8);
      kit.prim('box', 0, 1.6, 4.9, 4, 1.4, 0.5, NO.red, 0, m, -0.45);
      for (const z of [-2.8, 0.2, 2.9]) wheel(m, z, z < 0 ? 1.4 : 1.1);
    } else {
      const c = [NO.red, NO.gold, NO.blue, NO.green][i - 1];
      kit.box(0, 1.9, 0, 5, 0.8, 8.6, NO.coal, 0, m);
      kit.box(0, 2.6, 0, 5, 2.1, 8.4, c, 0, m);
      kit.box(0, 4.6, 0, 5.3, 0.45, 8.7, NO.cream, 0, m);
      for (const z of [-2.6, 2.6]) wheel(m, z, 1.1);
      if (i % 2) {
        for (const [x, z, s, a, p, r] of [[-0.6, 2, 3, 0.3, NO.white, NO.red], [0.6, -2, 3.3, -0.2, NO.purple, NO.gold]] as const) {
          const g = m.clone().multiply(placeY(x, 5, z, a)).scale(V(s, s, s));
          giftPaper(kit, p, g);
          giftRibbon(kit, r, g);
        }
      } else for (let k = 0; k < 5; k++) ball(kit, m, (k % 2) * 1.8 - 0.9, 5.4, -3 + k * 1.5, 1.25, 1.25, 1.25, [NO.red, NO.gold, NO.pink, NO.white, NO.green][k], [0, 0, 0], 8);
      kit.box(0, 2.2, 4.9, 0.6, 0.5, 2, NO.coal, 0, m);
    }
  }
  return kit.build();
}

/** Chaussette pendue, haut à y = 0 (repère `m`, face vers le +Z local), hauteur 1. */
export function stocking(kit: PropKit, m: M4, c: number, trim: number): void {
  const s = new THREE.Shape();
  s.moveTo(-0.19, 0);
  s.lineTo(0.19, 0);
  s.lineTo(0.19, -0.58);
  s.quadraticCurveTo(0.3, -0.7, 0.5, -0.74);
  s.quadraticCurveTo(0.62, -0.98, 0.36, -1);
  s.lineTo(-0.06, -1);
  s.quadraticCurveTo(-0.24, -0.95, -0.2, -0.7);
  addGeo(kit, new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false, curveSegments: 3 }), c, [0, 0, -0.08], [0, 0, 0], [1, 1, 1], m);
  kit.box(0, -0.15, 0, 0.48, 0.2, 0.26, NO.white, 0, m);
  kit.box(0, -0.46, 0, 0.4, 0.08, 0.18, trim, 0, m);
  kit.prim('box', 0.42, -0.87, 0, 0.2, 0.24, 0.19, trim, 0, m, 0, -0.2);
  kit.box(-0.15, 0, 0, 0.05, 0.12, 0.05, NO.gold, 0, m);
}

/** Bonhomme de neige en peluche, hauteur 13 m environ, face au +Z local. */
export function snowman(kit: PropKit, m: M4): void {
  ball(kit, m, 0, 3.2, 0, 4.2, 3.5, 4, 0xf6faff, [0, 0, 0], 10);
  ball(kit, m, 0, 8.1, 0, 3, 2.7, 2.8, 0xffffff, [0, 0, 0], 10);
  for (const s of [-1, 1]) {
    ball(kit, m, s * 1, 8.7, 2.45, 0.34, 0.42, 0.25, NO.coal, [0, 0, 0], 6);
    ball(kit, m, s * 1.7, 7.7, 2.15, 0.5, 0.36, 0.25, NO.pink, [0, 0, 0], 6);
    ball(kit, m, s * 4, 4.6, 1, 1, 2, 1, 0xffffff, [-0.4, 0, s * 0.7], 7);
    ball(kit, m, s * 4.9, 3.2, 1.8, 1, 0.9, 1, NO.red, [0, 0, 0], 7);
  }
  addGeo(kit, new THREE.ConeGeometry(0.5, 2, 6), NO.orange, [0, 8.1, 3.5], [Math.PI / 2, 0, 0], [1, 1, 1], m);
  for (const [x, y] of [[-0.7, 7.1], [0, 6.85], [0.7, 7.1]] as const) ball(kit, m, x, y, 2.6, 0.2, 0.2, 0.2, NO.coal, [0, 0, 0], 5);
  for (const y of [4.6, 3.1]) ball(kit, m, 0, y, 3.75, 0.42, 0.42, 0.3, NO.green, [0, 0, 0], 6);
  addGeo(kit, new THREE.TorusGeometry(2.35, 0.65, 5, 11), NO.red, [0, 6, 0], [Math.PI / 2, 0, 0], [1, 1, 0.8], m);
  kit.prim('box', 1.5, 4.7, 2.9, 1.2, 2.6, 0.4, NO.red, 0, m, -0.25, 0.15);
  kit.prim('box', 1.68, 3.6, 3.2, 1.25, 0.6, 0.45, NO.white, 0, m, -0.25, 0.15);
  kit.cyl(0, 10.1, 0, 2.7, 0.45, NO.coal, m);
  kit.cyl(0, 10.4, 0, 1.8, 2.5, NO.coal, m);
  kit.cyl(0, 10.5, 0, 1.9, 0.7, NO.red, m);
}

/** Père Noël en jouet de bois, hauteur 13 m environ, face au +Z local ; sa hotte à côté. */
export function santa(kit: PropKit, m: M4): void {
  for (const s of [-1, 1]) {
    kit.box(s * 1.4, 0, 0.4, 2.2, 1.6, 3.2, NO.coal, 0, m);
    ball(kit, m, s * 3.4, 5.2, 0.6, 1.1, 2.3, 1.2, NO.red, [-0.3, 0, s * 0.45], 8);
    ball(kit, m, s * 4.2, 3.4, 1.3, 0.95, 0.95, 0.95, NO.white, [0, 0, 0], 7);
    ball(kit, m, s * 0.75, 9, 1.95, 0.26, 0.34, 0.2, NO.coal, [0, 0, 0], 6);
    ball(kit, m, s * 0.75, 7.9, 2.2, 0.95, 0.42, 0.5, NO.white, [0, 0, s * -0.25], 7);
  }
  addGeo(kit, new THREE.CylinderGeometry(2.4, 3.5, 5.6, 12), NO.red, [0, 4.3, 0], [0, 0, 0], [1, 1, 0.9], m);
  addGeo(kit, new THREE.CylinderGeometry(3.7, 3.7, 0.9, 12), NO.white, [0, 1.8, 0], [0, 0, 0], [1, 1, 0.9], m);
  addGeo(kit, new THREE.CylinderGeometry(3.05, 3.15, 0.9, 12), NO.coal, [0, 4.1, 0], [0, 0, 0], [1, 1, 0.92], m);
  kit.box(0, 3.6, 2.85, 1.4, 1, 0.3, NO.gold, 0, m);
  ball(kit, m, 0, 8.6, 0, 2.2, 2.1, 2.05, 0xf6c7a4, [0, 0, 0], 9);
  ball(kit, m, 0, 6.8, 1.2, 1.95, 1.9, 1.3, NO.white, [0, 0, 0], 9);
  ball(kit, m, 0, 8.4, 2.2, 0.42, 0.4, 0.4, 0xe8836b, [0, 0, 0], 6);
  addGeo(kit, new THREE.CylinderGeometry(2.4, 2.4, 0.9, 12), NO.white, [0, 10, 0], [0, 0, 0], [1, 1, 1], m);
  addGeo(kit, new THREE.ConeGeometry(2.1, 4, 10), NO.red, [0.5, 12.1, 0], [0, 0, -0.25], [1, 1, 1], m);
  ball(kit, m, 1.1, 14.1, 0, 0.75, 0.75, 0.75, NO.white, [0, 0, 0], 7);
  ball(kit, m, -6.6, 2.8, -0.6, 2.6, 3.1, 2.4, NO.biscuit, [0, 0, 0], 9);
  ball(kit, m, -6.6, 6, -0.6, 1.5, 1, 1.4, NO.biscuit, [0, 0, 0], 7);
  kit.cyl(-6.6, 5, -0.6, 1.3, 0.5, NO.gold, m);
}

/** Verre de lait et assiette de biscuits, posés à la hauteur `y`. */
export function snack(kit: PropKit, glass: PropKit, y: number, milk: readonly [number, number], plate: readonly [number, number]): void {
  const [mx, mz] = milk;
  addGeo(kit, new THREE.CylinderGeometry(3.7, 3.2, 9.4, 14), 0xfffaf0, [mx, y + 5.1, mz]);
  addGeo(glass, new THREE.CylinderGeometry(4.3, 3.6, 14, 14, 1, true), 0xd8ecff, [mx, y + 7, mz]);
  addGeo(glass, new THREE.CylinderGeometry(4.45, 4.45, 0.5, 14, 1, true), 0xffffff, [mx, y + 13.8, mz]);
  kit.prim('cyl6', mx + 1.2, y + 10.6, mz, 0.42, 13, 0.42, NO.red, 0, undefined, 0, -0.2); // paille
  const [px, pz] = plate;
  addGeo(kit, new THREE.CylinderGeometry(8.2, 5.4, 1.1, 18), NO.white, [px, y + 0.6, pz]);
  addGeo(kit, new THREE.CylinderGeometry(6.4, 6.4, 0.2, 18), 0xcfe0f7, [px, y + 1.12, pz]);
  const cookie = (x: number, h: number, z: number, tx: number): void => {
    const m = placeY(px + x, y + h, pz + z, x * 2 + z).multiply(new THREE.Matrix4().makeRotationX(tx));
    addGeo(kit, new THREE.CylinderGeometry(2.7, 2.9, 0.95, 9), NO.biscuit, [0, 0.5, 0], [0, 0, 0], [1, 1, 1], m);
    for (let i = 0; i < 5; i++) kit.box(Math.cos(i * 2.4) * (0.5 + i * 0.36), 0.85, Math.sin(i * 2.4) * (0.5 + i * 0.36), 0.62, 0.35, 0.62, NO.biscuitDark, i, m);
  };
  cookie(-2.9, 1.2, -1.6, 0);
  cookie(2.8, 1.2, -1.9, 0);
  cookie(0.2, 1.2, 3, 0);
  cookie(0, 2.2, 0, 0.12);
  // biscuit en bonhomme, debout contre la pile
  const g = placeY(px + 1.6, y + 2.4, pz + 2.6, 0.5).multiply(new THREE.Matrix4().makeRotationX(-0.35));
  addGeo(kit, new THREE.CylinderGeometry(1.5, 1.5, 0.7, 10), NO.biscuit, [0, 6.2, 0], [Math.PI / 2, 0, 0], [1, 1, 1], g);
  kit.box(0, 1.6, 0, 2.2, 3.6, 0.7, NO.biscuit, 0, g);
  for (const s of [-1, 1]) {
    kit.prim('box', s * 1.7, 4.3, 0, 2.2, 1, 0.7, NO.biscuit, 0, g, 0, s * 0.3);
    kit.prim('box', s * 0.75, 0.9, 0, 1, 2.2, 0.7, NO.biscuit, 0, g, 0, s * 0.2);
    kit.box(s * 0.5, 6.3, 0.4, 0.3, 0.36, 0.15, NO.white, 0, g);
  }
  kit.box(0, 5.5, 0.4, 0.9, 0.2, 0.15, NO.white, 0, g);
  for (const h of [2.4, 3.6]) kit.box(0, h, 0.4, 0.4, 0.4, 0.15, NO.red, 0, g);
}
