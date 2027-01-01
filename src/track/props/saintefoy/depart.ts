/**
 * Sainte-Foy-lès-Lyon : la maison crème du départ et son jardin. Étage à volets gris-bleu, balcon blanc à balustres galbés
 * qui tourne l'angle, toit de tuiles orange à larges débords, muret crème à panneaux anthracite, portail gris, platane
 * taillé et cyprès. Le muret est un peu plus bas qu'en vrai : depuis la grille de départ on voit toute la façade.
 */
import * as THREE from 'three';
import { Face } from '../caventou/kit';
import { real, type P2 } from './layout';
import type { Bourg } from './bourg';
import { balcon, C, cheminee, fenetre, toit } from './maisons';

/** Façade sur rue, de gauche à droite vue de la chaussée. */
const LEFT = real(-6.6, 3.2);
const RIGHT = real(1.6, 9.1);
export const HOUSE = { w: Math.hypot(RIGHT[0] - LEFT[0], RIGHT[1] - LEFT[1]), depth: 13.6, floor: 3.05, eaves: 6.15 } as const;
/** Point de la façade : `u` depuis son bord gauche, `out` vers la rue. */
export const onFacade = (u: number, out = 0): P2 => {
  const [ex, ez] = [(RIGHT[0] - LEFT[0]) / HOUSE.w, (RIGHT[1] - LEFT[1]) / HOUSE.w];
  return [LEFT[0] + ex * u - ez * out, LEFT[1] + ez * u + ex * out];
};
export const HOUSE_AT = onFacade(HOUSE.w / 2);

const WALL = 0xf7e7bd;
const BLUE = 0x6c8291;
const PANEL = 0x3a4651;

export function buildDepart(t: Bourg): void {
  const m = t.mass;
  const { w, depth: d, floor, eaves: H } = HOUSE;
  const y0 = t.ground(HOUSE_AT[0], HOUSE_AT[1]) - 0.1;
  const f = t.face(onFacade(0), onFacade(w), onFacade(w / 2, 5), y0);
  t.claim([[0, 2.2], [w, 2.2], [w, -d], [-2, -d], [-2, 2.2]].map(([u, v]) => onFacade(u, v)));
  m.keep(() => {
    const [L, R] = [f.side(0, -1), f.side(w, 1)];
    f.rect(0, w, 0, H, 0, WALL, 'rough');
    L.rect(0, d, 0, H, 0, 0xeedba9, 'rough');
    R.rect(0, d, 0, H, 0, 0xeedba9, 'rough');
    new Face(m, f.p(0, 0, -d), f.t, f.n.clone().negate()).rect(0, w, 0, H, 0, 0xe6d4a4, 'rough');
    f.rect(0, w, 0, 0.5, 0.03, 0xd8c8a0);
    const top = toit(f, w, d, H, 'hip', C.tile, 0.95, 0.34);
    cheminee(f, w * 0.5, d * 0.5, top - 0.9, top + 1);
    // étage : porte-fenêtre à volet roulant, deux fenêtres à volets
    f.rect(1.0, 3.2, floor + 0.1, floor + 2.3, 0.03, C.white);
    f.rect(1.12, 3.08, floor + 0.1, floor + 1.2, 0.05, C.glass);
    f.rect(1.12, 3.08, floor + 1.2, floor + 2.2, 0.06, 0xe4e2da);
    for (let k = 1; k < 5; k++) f.rect(1.12, 3.08, floor + 1.2 + k * 0.2, floor + 1.22 + k * 0.2, 0.07, 0xbab8b0);
    fenetre(f, 5.3, floor + 0.75, 1.15, 1.5, BLUE);
    fenetre(f, 8.6, floor + 0.75, 1.15, 1.5, BLUE);
    // rez-de-chaussée : porte sous le balcon, fenêtres, garage
    f.rect(1.3, 2.4, 0.15, 2.35, 0.05, PANEL);
    f.rect(1.55, 2.15, 1.4, 2.1, 0.07, C.glass);
    fenetre(f, 5.3, 0.95, 1.15, 1.3, BLUE);
    fenetre(f, 8.6, 0.95, 1.15, 1.3, BLUE);
    for (const s of [L, R]) for (const u of [3, 8.4]) fenetre(s, u, floor + 0.75, 1.1, 1.4, BLUE);
    // balcon d'angle
    balcon(f, -1.35, 4.1, floor, 1.35, C.white, true);
    const g = L.at(0);
    balcon(g, 0, 4.6, floor, 1.35, C.white, true);
    // chéneau
    f.block(-0.95, w + 0.95, H - 0.02, H + 0.12, 0.9, 1.02, 0xd9d4c6, 'none', true);
  });

  // ---- clôture : muret crème, panneaux anthracite, piliers, portillon et portail (à gauche vu de la rue)
  const s0 = t.s(HOUSE_AT);
  const len = t.spline.length;
  const at = (s: number): P2 => t.at((s + len) % len, 7.15);
  const seg = (a: number, b: number, build: (q: Face, l: number) => void): void => {
    const [p, r] = [at(a), at(b)];
    const q = t.face(p, r, t.at((a + len) % len, 0), t.y((a + len) % len) - 0.05);
    m.keep(() => build(q, Math.hypot(r[0] - p[0], r[1] - p[1])));
  };
  for (let s = s0 - 19; s < s0 + 8.9; s += 3.1)
    seg(s, s + 3.1, (q, l) => {
      q.block(0, l + 0.02, 0, 0.62, -0.24, 0, WALL, 'rough', true);
      q.block(0, l + 0.02, 0.62, 0.7, -0.27, 0.03, 0xfaf0d2, 'none', true);
      q.block(0.08, l - 0.04, 0.72, 1.2, -0.15, -0.09, PANEL, 'none', true);
      for (const y of [0.88, 1.04]) q.rect(0.08, l - 0.04, y, y + 0.02, -0.08, 0x2c353e);
      q.block(l - 0.06, l + 0.04, 0.68, 1.26, -0.17, -0.07, 0x2c353e, 'none', true);
    });
  const pillar = (s: number): void =>
    seg(s - 0.35, s + 0.35, (q, l) => {
      q.block(0, l, 0, 1.55, -0.5, 0.05, WALL, 'rough', true);
      q.block(-0.07, l + 0.07, 1.55, 1.68, -0.57, 0.12, 0xfaf0d2, 'none', true);
    });
  const leaf = (a: number, b: number, n: number): void =>
    seg(a, b, (q, l) => {
      for (let k = 0; k < n; k++) q.block((l * k) / n + 0.03, (l * (k + 1)) / n - 0.03, 0.1, 1.42, -0.2, -0.12, PANEL, 'none', true);
      for (let y = 0.35; y < 1.4; y += 0.27) q.rect(0.05, l - 0.05, y, y + 0.025, -0.11, 0x2c353e);
    });
  const g = s0 + 9.4;
  pillar(g);
  leaf(g + 0.35, g + 1.6, 1);
  pillar(g + 1.95);
  leaf(g + 2.3, g + 6.3, 2);
  pillar(g + 6.65);
  seg(g - 0.75, g - 0.4, (q) => q.block(0, 0.3, 0.85, 1.2, 0, 0.2, 0x2c353e)); // boîte aux lettres

  // ---- jardin : pelouse, allée, buis en boule, platane taillé, cyprès
  const yard = ([[-19, 7.3], [16, 7.3], [16, 27], [-19, 27]] as const).map(([a, lat]) => t.at((s0 + a + len) % len, lat));
  t.drape(yard, 0.05, 0x7f9f52);
  t.drape(([[9.9, 7], [15.6, 7], [15.6, 20], [9.9, 20]] as const).map(([a, lat]) => t.at((s0 + a + len) % len, lat)), 0.08, 0xd9cdb2);
  const ball = (a: number, lat: number, r: number, c: number): void => {
    const [x, z] = t.at((s0 + a + len) % len, lat);
    t.bush(x, t.ground(x, z) + r * 0.7, z, r, r * 0.9, r, c, 1);
  };
  ball(-1.5, 11.6, 0.75, C.leaf);
  ball(1.6, 11.8, 0.6, C.leaf3);
  ball(-4.2, 11.4, 0.7, C.leaf2);
  ball(7.6, 11.2, 0.8, C.leaf2);
  // platane taillé nu : tronc court, moignons, rameaux en éventail (à droite de la façade)
  const [px, pz] = t.at((s0 - 11 + len) % len, 12.6);
  platane(t, px, t.ground(px, pz), pz, 1);
  const [cx, cz] = t.at((s0 - 17 + len) % len, 17.5);
  t.cypress.push({ x: cx, z: cz, s: 1.25 });
}

/** Platane taillé en tête de chat, nu. */
export function platane(t: Bourg, x: number, y: number, z: number, k: number): void {
  const V = (a: number, b: number, c: number): THREE.Vector3 => new THREE.Vector3(x + a * k, y + b * k, z + c * k);
  const bark = 0x9c8768;
  t.mass.tube(V(0, -0.2, 0), V(0, 2.1, 0), 0.3 * k, bark, 6, 0.26 * k);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.283 + x;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    t.mass.tube(V(0, 2, 0), V(c * 1.5, 3, s * 1.5), 0.15 * k, bark, 4, 0.12 * k);
    for (let j = 0; j < 4; j++) {
      const b = a + (j - 1.5) * 0.42;
      t.mass.tube(V(c * 1.5, 2.95, s * 1.5), V(c * 1.5 + Math.cos(b) * 1.2, 4.3 + (j % 2) * 0.5, s * 1.5 + Math.sin(b) * 1.2), 0.05 * k, 0x7d6b52, 3, 0.025 * k);
    }
  }
}
