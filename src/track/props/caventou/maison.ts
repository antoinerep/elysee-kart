/**
 * Caventou : la maison à la fresque, côté sud de la rue Abélard, sa jumelle à menuiseries anthracite et le hangar de brique
 * jaune, relevés d'est en ouest (docs/lieux-3.md). Vues depuis la rue, les abscisses vont donc de gauche à droite.
 * Tout reste dessiné de loin (`keep`) : c'est le repère de la fin du tour. La fresque est dans l'atlas (fresque.ts).
 */
import * as THREE from 'three';
import type { Murals } from './fresque';
import { Face, PAL, UP } from './kit';
import { FACADE } from './layout';
import { STREET, type Town } from './town';

const A = STREET.abelard;
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Emprises sur la rue Abélard (abscisses, d'est en ouest) et place de la fresque dans la façade (m). */
export const MAISON = { u0: -24.4, w: 5.9, twin: 5.9, shed: 19, mural: { u: 2.62, y: 0.02, w: 3.26, h: 2.86 } } as const;

/** Façade d'une largeur `w` à partir de l'abscisse `u`, vers l'ouest. */
const facing = (t: Town, u: number, w: number): Face => Face.on(t.mass, A.at(u, FACADE), A.at(u - w, FACADE), A.at(u, 0));

const BRICK = 0x9a5140;
const RED = 0x7f3a2d;
const WHITE = 0xf1eee4;
const ROSE = 0xa9665a;
const CREAM = 0xe9e0c4;
const ANTHRACITE = 0x3a3f49;

export function buildMaison(t: Town): void {
  t.mass.keep(() => {
    mural(facing(t, MAISON.u0, MAISON.w), MAISON.w);
    twin(facing(t, MAISON.u0 - MAISON.w, MAISON.twin), MAISON.twin);
    shed(facing(t, MAISON.u0 - MAISON.w - MAISON.twin, MAISON.shed));
    front(t);
  });
}

export function paintMaison(t: Town, art: Murals): void {
  const f = facing(t, MAISON.u0, MAISON.w);
  const { u, y, w, h } = MAISON.mural;
  art.wall('maison', f.p(u + w / 2, y + h / 2, 0.13), f.n, w, h);
}

/** Arc surbaissé : bande de `r0` à `r1` au-dessus de la corde [u, u+w] à la hauteur `y`, flèche `s`. */
function arcBand(f: Face, u: number, w: number, y: number, s: number, h: number, z: number, color: number, skin: 'none' | 'brick' = 'none', over = 0): void {
  const N = 10;
  const at = (k: number, up: number): [number, number] => {
    const x = (k / N) * 2 - 1;
    return [u - over + ((w + 2 * over) * k) / N, y + s * (1 - x * x) + up];
  };
  for (let k = 0; k < N; k++) f.shape([at(k, 0), at(k + 1, 0), at(k + 1, h), at(k, h)], z, color, skin);
}

/** Baie à arc surbaissé remplie d'une couleur. */
function bay(f: Face, u: number, w: number, y0: number, y1: number, s: number, z: number, color: number): void {
  const N = 10;
  f.shape([[u, y0], [u + w, y0], ...Array.from({ length: N + 1 }, (_, k) => {
    const x = 1 - (k / N) * 2;
    return [u + ((x + 1) / 2) * w, y1 + s * (1 - x * x)] as const;
  })], z, color);
}

/** Murs, corniche rose-brun à corbeaux, comble à la Mansart entre deux murets, souche de cheminée. */
function coque(f: Face, w: number, H: number, brick: number, tiles: number, corbels: number): void {
  const D = 9;
  const T = H + 2.15;
  const m = f.mass;
  f.rect(0, w, 0, H, 0, brick, 'brick');
  for (const S of [f.side(0, -1), f.side(w, 1)]) S.rect(0, D, 0, H, 0, 0x8f4e3f, 'brick');
  m.poly([f.p(0, H, 0), f.p(w, H, 0), f.p(w, T, -0.75), f.p(0, T, -0.75)], tiles, f.n.clone().add(V(0, 0.3, 0)), 'tile');
  m.poly([f.p(0, T, -0.75), f.p(w, T, -0.75), f.p(w, T + 0.4, -D / 2), f.p(0, T + 0.4, -D / 2)], 0x6b3a32, UP, 'tile');
  m.poly([f.p(0, H, -D), f.p(w, H, -D), f.p(w, T + 0.4, -D / 2), f.p(0, T + 0.4, -D / 2)], tiles, f.n.clone().negate().add(UP), 'tile');
  // pignons du comble : ferment le vide entre le mur et la toiture
  for (const [u, d] of [[0, -1], [w, 1]] as const) m.poly([f.p(u, H, 0), f.p(u, T, -0.75), f.p(u, T + 0.4, -D / 2), f.p(u, H, -D)], 0x8f4e3f, f.t.clone().multiplyScalar(d), 'brick');
  f.block(-0.04, w + 0.04, H - 0.1, H + 0.26, 0, 0.55, ROSE, 'none', true);
  f.block(-0.04, w + 0.04, H + 0.26, H + 0.32, 0, 0.62, 0x7a4640, 'none', true);
  f.block(0, w, H - 0.34, H - 0.1, 0, 0.12, 0x7b4a3e);
  for (let k = 0; k < corbels; k++) f.block(0.35 + (k * (w - 0.8)) / (corbels - 1), 0.47 + (k * (w - 0.8)) / (corbels - 1), H - 0.36, H - 0.1, 0, 0.46, 0x6d3f36, 'none', true);
  f.block(w * 0.44, w * 0.44 + 0.9, T, T + 0.75, -2.3, -1.6, 0x8a7a68, 'none', true);
  for (const k of [0.08, 0.5]) f.block(w * 0.44 + k, w * 0.44 + k + 0.26, T + 0.75, T + 1.15, -2.1, -1.8, 0xb5603f, 'none', true);
}

/** Muret de séparation qui dépasse du comble. */
function upstand(f: Face, u: number, w: number, H: number, color: number, side = 0x6a6d72): void {
  const m = f.mass;
  const T = H + 2.4;
  const [a, b] = [u, u + w];
  m.poly([f.p(a, H + 0.3, 0.12), f.p(b, H + 0.3, 0.12), f.p(b, T, -0.5), f.p(a, T, -0.5)], color, f.n);
  m.poly([f.p(a, T, -0.5), f.p(b, T, -0.5), f.p(b, T + 0.2, -4), f.p(a, T + 0.2, -4)], 0x55565a, UP);
  for (const [x, d] of [[a, -1], [b, 1]] as const) m.poly([f.p(x, H, 0.12), f.p(x, T, -0.5), f.p(x, T + 0.2, -4), f.p(x, H, -4)], side, f.t.clone().multiplyScalar(d));
}

function mural(f: Face, w: number): void {
  const H = 7.35;
  coque(f, w, H, BRICK, 0x7d2f2a, 6);
  upstand(f, 0, 0.42, H, 0xe4e2dc);
  // bandeaux de brique blanche, coupés par les baies
  const bands: ReadonlyArray<readonly [number, ReadonlyArray<readonly [number, number]>]> = [
    [0.7, [[0, 0.9], [3.1, 4.2], [5.32, w]]], [0.95, [[0, 0.9], [3.1, 4.2], [5.32, w]]],
    [2.5, [[0, 1.08], [3.02, 4.2], [5.32, w]]], [2.74, [[0, 1.08], [3.02, 4.2], [5.32, w]]],
    [5.62, [[0, 1.2], [3.14, 4.18], [5.4, w]]], [5.88, [[0, 1.2], [3.14, 4.18], [5.4, w]]],
  ];
  for (const [y, list] of bands) for (const [a, b] of list) f.rect(a, b, y, y + 0.13, 0.025, WHITE, 'brick');
  // soubassement blanc, plus haut sous la fenêtre, grille d'aération
  f.block(0, 4.18, 0, 0.58, 0, 0.06, WHITE);
  f.block(5.34, w, 0, 0.58, 0, 0.06, WHITE);
  f.block(0.86, 3.14, 0.58, 0.9, 0, 0.06, WHITE);
  f.rect(1.55, 2.2, 0.1, 0.34, 0.075, 0x2b2622);
  for (let k = 0; k < 5; k++) f.rect(1.6 + k * 0.12, 1.63 + k * 0.12, 0.12, 0.32, 0.085, 0x6d6257);
  // grande fenêtre blanche à deux vantaux
  bay(f, 1.02, 2.04, 0.98, 3.0, 0.12, 0.03, 0x6b3024);
  f.rect(1.1, 2.98, 0.98, 3.0, 0.05, 0xfaf9f5);
  for (const a of [1.22, 2.12]) {
    f.rect(a, a + 0.74, 1.12, 2.88, 0.065, 0x24332f);
    f.shape([[a, 1.12], [a + 0.74, 1.12], [a + 0.74, 1.7], [a + 0.4, 1.95], [a, 1.6]], 0.07, 0x355243);
    f.shape([[a + 0.1, 2.88], [a + 0.4, 2.88], [a + 0.12, 2.2], [a, 2.2]], 0.07, 0x5f7a78);
  }
  f.block(0.88, 3.12, 0.88, 1.02, 0, 0.17, 0xf7f5ee);
  // arcs blancs à clé verticale
  const hood = (u: number, a: number): void => {
    arcBand(f, u, a, 3.02, 0.14, 0.24, 0.03, RED, 'brick', 0.04);
    arcBand(f, u, a, 3.24, 0.24, 0.13, 0.05, 0xf7f5ee, 'none', 0.18);
    f.block(u + a / 2 - 0.1, u + a / 2 + 0.1, 3.12, 3.98, 0, 0.09, 0xf7f5ee);
  };
  hood(1.02, 2.04);
  // porte blanche, imposte grillée : la fresque passe dessus
  bay(f, 4.2, 1.12, 0, 3.0, 0.12, 0.03, 0x6b3024);
  f.rect(4.26, 5.26, 0.06, 2.54, 0.07, 0xf3f1ea);
  f.rect(4.26, 5.26, 2.54, 3.03, 0.05, 0x3d3a35);
  f.rect(4.2, 5.32, 2.5, 2.6, 0.09, 0xfaf9f5);
  for (let k = 0; k < 8; k++) f.rect(4.3 + k * 0.13, 4.35 + k * 0.13, 2.6, 3.02, 0.08, 0xe9e7e0);
  for (const u of [4.18, 5.24]) f.rect(u, u + 0.1, 0, 2.98, 0.08, 0xfaf9f5);
  f.block(4.1, 5.42, 0, 0.09, 0, 0.32, 0xb9b2a5);
  f.block(4.36, 4.42, 1.05, 1.34, 0.13, 0.2, 0x202226, 'none', true);
  hood(4.2, 1.12);
  // étage : arcs surbaissés de brique, trois petites clés blanches, volets crème baissés, appuis clairs
  for (const [u, a] of [[1.2, 1.94], [4.2, 1.18]] as const) {
    bay(f, u - 0.03, a + 0.06, 4.35, 5.95, 0.17, 0.03, RED);
    bay(f, u + 0.05, a - 0.1, 4.35, 5.9, 0.16, 0.05, CREAM);
    for (let y = 4.55; y < 5.95; y += 0.2) f.rect(u + 0.05, u + a - 0.05, y, y + 0.022, 0.06, 0xc9bf9f);
    arcBand(f, u, a, 5.99, 0.17, 0.21, 0.035, RED, 'brick', 0.05);
    for (const d of [-0.2, -0.05, 0.1]) f.rect(u + a / 2 + d, u + a / 2 + d + 0.1, 6.22, 6.36, 0.05, WHITE);
    f.block(u - 0.18, u + a + 0.18, 4.2, 4.35, 0, 0.16, 0xf2ecd9);
    f.rect(u - 0.06, u + a + 0.06, 3.98, 4.08, 0.03, WHITE);
  }
  // câble, boîtier, descentes d'eau blanches
  f.rect(0, w, 4.13, 4.16, 0.025, 0x2b2622);
  f.block(3.52, 3.78, 3.55, 3.8, 0, 0.12, 0xf1eee4);
  for (const u of [0.02, w - 0.13]) f.block(u, u + 0.12, 0, H - 0.3, 0.03, 0.16, 0xe6e4de, 'none', true);
  // lucarne à volet clair
  f.block(1.62, 3.05, H + 0.3, H + 2.05, -1.2, -0.02, 0xefece4, 'none', true);
  f.rect(1.76, 2.91, H + 0.4, H + 1.9, 0, 0xc9c6b4);
  for (let y = H + 0.62; y < H + 1.8; y += 0.24) f.rect(1.76, 2.91, y, y + 0.02, 0.01, 0xaeab99);
  f.block(1.52, 3.15, H + 2.05, H + 2.17, -1.3, 0.1, 0xf7f5ee, 'none', true);
}

function twin(f: Face, w: number): void {
  const H = 7.05;
  coque(f, w, H, 0xa85a45, 0x97462f, 9);
  upstand(f, -0.18, 0.4, H + 0.15, 0x7d8085);
  upstand(f, w - 0.26, 0.26, H, 0x9a5140, 0x8f4e3f);
  f.block(0, 4.52, 0, 0.84, 0, 0.06, ANTHRACITE);
  f.block(5.5, w, 0, 0.84, 0, 0.06, ANTHRACITE);
  f.rect(1.5, 2.15, 0.12, 0.3, 0.075, 0x17181b);
  // grand arc de brique, tympan blanc, fenêtre à petits carreaux
  arcBand(f, 0.8, 1.96, 2.92, 0.36, 0.3, 0.04, RED, 'brick', 0.08);
  bay(f, 0.82, 1.92, 2.6, 2.9, 0.34, 0.03, 0xdedbd1);
  f.rect(0.82, 2.74, 0.92, 2.72, 0.05, ANTHRACITE);
  f.rect(1.42, 2.14, 1.06, 2.58, 0.065, 0xc3cfca);
  for (const u of [0.92, 2.26]) for (let k = 0; k < 4; k++) f.rect(u, u + 0.38, 1.06 + k * 0.39, 1.4 + k * 0.39, 0.065, 0xaebfc4);
  f.block(0.72, 2.84, 0.84, 0.97, 0, 0.17, ANTHRACITE);
  // porte sombre sous un arc
  arcBand(f, 4.52, 0.98, 2.62, 0.42, 0.28, 0.04, RED, 'brick', 0.08);
  bay(f, 4.52, 0.98, 0, 2.64, 0.4, 0.05, 0x3a2c28);
  f.rect(4.58, 5.44, 0.06, 2.4, 0.07, 0x1f2c2f);
  for (const u of [4.78, 5.0, 5.22]) f.rect(u, u + 0.02, 0.16, 2.3, 0.08, 0x3d4d50);
  f.rect(4.94, 5.04, 1.2, 1.3, 0.085, 0xd6d3c8);
  // étage : linteaux crème droits
  for (const [u, a, l0, l1, side] of [[0.86, 1.94, 0.55, 3.1, true], [4.12, 1.08, 3.86, 5.62, false]] as const) {
    f.rect(u, u + a, 4.22, 6.12, 0.04, ANTHRACITE);
    if (side) {
      for (const d of [0.08, 1.54]) for (let k = 0; k < 4; k++) f.rect(u + d, u + d + 0.32, 4.32 + k * 0.43, 4.7 + k * 0.43, 0.055, 0x7f8fa8);
      for (const d of [0.5, 1.02]) f.rect(u + d, u + d + 0.42, 4.32, 5.95, 0.055, 0xcfdbd8);
    } else for (const d of [0.1, 0.58]) f.rect(u + d, u + d + 0.4, 4.32, 5.95, 0.055, 0xb9c8cc);
    f.block(l0, l1, 6.12, 6.38, 0, 0.09, 0xe6e0c9);
    f.block(u - 0.12, u + a + 0.12, 4.06, 4.22, 0, 0.17, ANTHRACITE);
  }
  f.rect(0, w, 4, 4.03, 0.025, 0x2b2622);
  // lucarne à capuchon gris, petite fenêtre de toit
  f.block(1.08, 2.52, H + 0.3, H + 2, -1.2, 0, 0x6f737b, 'none', true);
  f.rect(1.24, 2.34, H + 0.34, H + 1.82, 0.02, 0xf1f0ea);
  f.block(0.96, 2.62, H + 2, H + 2.24, -1.3, 0.24, 0x4c4f57, 'none', true);
  f.mass.poly([f.p(3.7, H + 0.55, -0.08), f.p(4.4, H + 0.55, -0.08), f.p(4.4, H + 1.35, -0.36), f.p(3.7, H + 1.35, -0.36)], 0x55606b, f.n);
  f.mass.poly([f.p(3.8, H + 0.65, -0.06), f.p(4.3, H + 0.65, -0.06), f.p(4.3, H + 1.25, -0.27), f.p(3.8, H + 1.25, -0.27)], 0x8fa9ba, f.n);
}

/** Long hangar de brique jaune : pignon triangulaire, cadres saumon, aile plus basse. */
function shed(f: Face): void {
  const Y = 0xc49a5f;
  const S = 0xb87350;
  const [w, L, H, P, D] = [11.4, MAISON.shed, 4.9, 7.1, 20];
  const m = f.mass;
  f.shape([[0, 0], [w, 0], [w, H], [w / 2, P], [0, H]], 0, Y, 'brick');
  const gable = (u: number): number => H + (P - H) * (1 - Math.abs(u - w / 2) / (w / 2));
  // cadres saumon : montants, traverse, rampants
  for (const u of [0, w / 4 - 0.16, w / 2 - 0.16, (3 * w) / 4 - 0.16, w - 0.32]) f.shape([[u, 0], [u + 0.32, 0], [u + 0.32, gable(u + 0.32)], [u, gable(u)]], 0.03, S);
  f.rect(0, w, 3, 3.3, 0.035, S);
  for (const [a, b] of [[0, w / 2], [w, w / 2]] as const) {
    f.shape([[a, H - 0.34], [b, P - 0.34], [b, P + 0.06], [a, H + 0.06]], 0.04, S);
    m.poly([f.p(a, H, 0.25), f.p(b, P + 0.1, 0.25), f.p(b, P + 0.1, -D), f.p(a, H, -D)], 0x8d8f8c, UP, 'tile');
  }
  for (const [u, d] of [[0, -1], [w, 1]] as const) f.side(u, d).rect(0, D, 0, H, 0, 0xb98f58, 'brick');
  const g = f.at(w);
  const l = L - w;
  g.rect(0, l, 0, 4.2, -0.05, 0xba9058, 'brick');
  for (let k = 0; k <= 3; k++) g.rect((k * (l - 0.32)) / 3, (k * (l - 0.32)) / 3 + 0.32, 0, 4.2, -0.02, S);
  g.rect(0, l, 3, 3.3, -0.015, S);
  g.block(0, l, 4.2, 4.45, -D, 0.1, 0x8d8f8c, 'none', true);
  g.side(l, 1).rect(0, D, 0, 4.2, 0, 0xb98f58, 'brick');
}

/** Devant : haie de l'immeuble beige, arbuste dans sa fosse, panneau, places peintes. Rien devant les deux maisons. */
function front(t: Town): void {
  const m = t.mass;
  const h = Face.on(m, A.at(-14.8, 10.9), A.at(-23.9, 10.9), A.at(-18, 0));
  for (let k = 0; k < 4; k++) h.block(k * 2.3, k * 2.3 + 2.25, 0, 1.15 + 0.12 * Math.sin(k * 2.4), -1.1, 0, k % 2 ? 0x416b2e : 0x4a7634, 'rough', true);
  const [x, z] = A.at(-20.4, 8.9);
  t.flat([A.at(-21.8, 8.1), A.at(-19, 8.1), A.at(-19, 9.7), A.at(-21.8, 9.7)], 0.13, 0x6b5240, m);
  h.at(4.2, 2.8).block(-0.05, 2.85, 0, 0.16, -0.06, 0.06, PAL.kerb, 'none', true);
  for (const [dx, y, dz, r, c] of [[0, 1.3, 0, 0.95, 0x4f7a34], [0.5, 2, 0.3, 0.75, 0x5d8a38], [-0.5, 1.9, -0.2, 0.7, 0x537f34], [0.05, 2.7, 0.05, 0.6, 0x6d9440]] as const) t.bush(x + dx, y, z + dz, r, r * 0.85, r, c, 0);
  // stationnement interdit : disque bleu cerclé de rouge, barré
  const n = V(-A.d[0], 0, -A.d[1]);
  const [sx, sz] = A.at(-23.4, 9.7);
  m.tube(V(sx, 0, sz), V(sx, 2.75, sz), 0.045, PAL.grey, 5);
  const s = new Face(m, V(sx, 2.5, sz).addScaledVector(n, 0.07), V(-n.z, 0, n.x), n);
  const ring = (r: number, d: number, c: number): void => s.shape(Array.from({ length: 14 }, (_, k) => [r * Math.cos((k * Math.PI) / 7), r * Math.sin((k * Math.PI) / 7)] as const), d, c);
  ring(0.36, 0, 0xc8313a);
  ring(0.27, 0.01, 0x2f5fa8);
  s.shape([[-0.22, 0.14], [-0.14, 0.22], [0.22, -0.14], [0.14, -0.22]], 0.02, 0xc8313a);
  // places bleues le long du trottoir
  t.mark(A, -31, -25.4, 7.5, 9.2, 0x7fb0dc);
  t.mark(A, -36.8, -31.2, 7.5, 9.2, 0x7fb0dc);
  for (const u of [-31.1, -25.4, -36.9]) t.mark(A, u, u + 0.12, 7.5, 9.2);
  t.signs.ground('pmr', ...A.at(-28.2, 8.35), [A.d[0], A.d[1]], 1.4, 1.4);
}
