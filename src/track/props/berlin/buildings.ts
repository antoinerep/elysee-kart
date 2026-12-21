/**
 * Berlin — bâti instancié (géométries unitaires en mètres, façade sur rue = +z local, base y = 0,
 * centrée en x et z). Les instances sont teintées (`instanceColor` × vertex colors) : les parties
 * blanches prennent la couleur d'enduit, les fenêtres/toits sombres restent sombres.
 *
 *  - `altbauA` : immeuble « Gründerzeit » (≈ 1890) : socle à refends, corniche, oriel (Erker) central,
 *    balcons, toit mansardé gris ardoise à lucarnes, cheminées de brique. Façade 20 × 14 m, corniche 19 m.
 *  - `altbauB` : variante à toit plat et attique, porche cocher (Durchfahrt) vers la cour, balcons.
 *  - `plattenbau` : barre préfabriquée RDA (11 niveaux, 48 m) : rubans de fenêtres, joints de panneaux,
 *    colonnes de loggias colorées, pignons à motif, édicule d'ascenseur.
 *  - `berlinTree` : tilleul / marronnier low-poly (2 icosaèdres) ; `berlinBike` : vélo à roues légères.
 *
 * Toutes les dimensions sont celles de l'immeuble « type » ; la largeur de façade varie par instance.
 */
import * as THREE from 'three';
import { BER, PropKit } from './kit';

export const ALTBAU = { w: 20, d: 14, eaves: 19, ridge: 23 } as const;
export const PLATTE = { w: 48, d: 12, h: 31 } as const;

/** Enduits d'Altbau (crème, sable, gris clair, gris « Est » non ravalé, rosé pâle, gris-bleu). */
export const ALTBAU_TINTS = [0xeee4cc, 0xe6d3a8, 0xd9d5cc, 0xc7c3b8, 0xead6c6, 0xc3cbcd, 0xa9a79f, 0xf3ecdc, 0xdcc9a6] as const;
/** Panneaux de béton lavé des Plattenbauten. */
export const PLATTE_TINTS = [0xdcd6c8, 0xd0d4d4, 0xe2dbc2, 0xc8ccc5] as const;

const WIN = 0x2f3a46; // vitrage sombre
const WIN_LIT = 0x51606e;
const SHOP = 0x86a4b2; // vitrine
const SLATE = 0x5a5f66; // ardoise / zinc
const BRICK = 0x9a5a46;

/** Panneau plat (2 triangles) face +z (ry = 0) ou orienté par ry. */
function pane(k: PropKit, x: number, y: number, z: number, w: number, h: number, c: number, ry = 0): void {
  k.prim('plane', x, y + h / 2, z, w, h, 1, c, ry);
}

/** Fenêtres de façade : colonnes `xs`, étages `ys` (bas de fenêtre), face z (+1 = rue, −1 = cour). */
function windows(k: PropKit, xs: readonly number[], ys: readonly number[], z: number, w: number, h: number, side: 1 | -1, c = WIN): void {
  const ry = side > 0 ? 0 : Math.PI;
  for (const y of ys) for (const x of xs) pane(k, x, y, z + side * 0.03, w, h, c, ry);
}

/** Toit mansardé : brisis raide (4 pans) + terrasson plat. Base au niveau `y`. */
function mansard(k: PropKit, w: number, d: number, y: number, h: number, inset: number, color: number): void {
  const hw = w / 2;
  const hd = d / 2;
  const iw = hw - inset;
  const id = hd - inset;
  const c = new THREE.Color(color);
  const P = (x: number, yy: number, z: number): THREE.Vector3 => new THREE.Vector3(x, yy, z);
  const t = y + h;
  k.quad(P(-hw, y, hd), P(hw, y, hd), P(iw, t, id), P(-iw, t, id), c, new THREE.Vector3(0, inset, h));
  k.quad(P(-hw, y, -hd), P(hw, y, -hd), P(iw, t, -id), P(-iw, t, -id), c, new THREE.Vector3(0, inset, -h));
  k.quad(P(hw, y, -hd), P(hw, y, hd), P(iw, t, id), P(iw, t, -id), c, new THREE.Vector3(h, inset, 0));
  k.quad(P(-hw, y, -hd), P(-hw, y, hd), P(-iw, t, id), P(-iw, t, -id), c, new THREE.Vector3(-h, inset, 0));
  k.quad(P(-iw, t, -id), P(iw, t, -id), P(iw, t, id), P(-iw, t, id), new THREE.Color(0x6d7278), new THREE.Vector3(0, 1, 0));
}

/** Immeuble Gründerzeit à oriel et toit mansardé. */
export function altbauA(): THREE.BufferGeometry {
  const k = new PropKit();
  const { w, d, eaves } = ALTBAU;
  const zf = d / 2;
  k.box(0, 0, 0, w, eaves, d, 0xffffff);
  k.box(0, 0, 0, w + 0.24, 4.3, d + 0.24, 0xc9c1b2); // socle à refends (RDC + entresol)
  k.box(0, 4.3, 0, w + 0.5, 0.35, d + 0.5, 0xf6f1e6); // bandeau
  k.box(0, eaves - 0.7, 0, w + 0.9, 0.7, d + 0.9, 0xf6f1e6); // corniche
  // Oriel (Erker) central sur 4 niveaux, coiffé d'un petit toit
  k.box(0, 5.0, zf + 0.65, 5.2, 12.4, 1.3, 0xf3eee2);
  k.box(0, 17.4, zf + 0.65, 5.6, 0.4, 1.7, SLATE);
  const ys = [5.6, 8.9, 12.2, 15.3];
  windows(k, [-1.25, 1.25], ys, zf + 1.3, 1.25, 2.1, 1);
  windows(k, [-8.2, -5.2, 5.2, 8.2], ys, zf, 1.35, 2.2, 1);
  // frontons au-dessus des fenêtres de l'étage noble
  for (const x of [-8.2, -5.2, 5.2, 8.2]) pane(k, x, 8.0, zf + 0.05, 1.9, 0.38, 0xfbf8f0);
  // balcons (2e étage) en fer forgé sombre
  for (const x of [-6.7, 6.7]) {
    k.box(x, 11.7, zf + 0.6, 4.6, 0.22, 1.2, 0xd8d2c4);
    pane(k, x, 11.92, zf + 1.2, 4.6, 0.95, 0x2d3034);
  }
  // RDC : deux vitrines + porte d'entrée
  pane(k, -6.6, 0.5, zf + 0.15, 4.6, 2.7, SHOP);
  pane(k, 6.6, 0.5, zf + 0.15, 4.6, 2.7, SHOP);
  pane(k, 0, 0.1, zf + 0.15, 1.6, 2.9, 0x4a3426);
  // façade sur cour (+ côté opposé) : rubans
  windows(k, [-5, 5], ys, -zf, 6.5, 2.0, -1, WIN_LIT);
  // Toit mansardé, 3 lucarnes, 2 souches de cheminée
  mansard(k, w + 0.6, d + 0.6, eaves, ALTBAU.ridge - eaves, 1.7, SLATE);
  for (const x of [-5, 5]) {
    k.box(x, eaves + 0.3, zf - 0.5, 1.5, 1.9, 1.2, 0xf1ece0);
    pane(k, x, eaves + 0.6, zf + 0.12, 0.9, 1.2, WIN);
  }
  for (const x of [-4.5, 5.5]) k.box(x, ALTBAU.ridge - 0.4, -1.5, 1.2, 2.2, 0.8, BRICK);
  return k.build();
}

/** Immeuble à toit plat et attique, porche cocher vers la cour, colonnes de balcons. */
export function altbauB(): THREE.BufferGeometry {
  const k = new PropKit();
  const { w, d, eaves } = ALTBAU;
  const zf = d / 2;
  const h = eaves + 1.6;
  k.box(0, 0, 0, w, h, d, 0xffffff);
  k.box(0, 0, 0, w + 0.24, 4.0, d + 0.24, 0xbdb6a8);
  k.box(0, 4.0, 0, w + 0.4, 0.3, d + 0.4, 0xf4efe4);
  k.box(0, eaves - 0.4, 0, w + 0.7, 0.5, d + 0.7, 0xf4efe4); // corniche, attique au-dessus
  k.box(0, h, 0, w + 0.3, 0.45, d + 0.3, 0x8d8a84); // couvertine
  const ys = [5.0, 8.3, 11.6, 14.9];
  windows(k, [-8, -4.8, -1.6, 1.6, 4.8, 8], ys, zf, 1.3, 2.2, 1);
  windows(k, [-6.5, -3.2, 0, 3.2, 6.5], [eaves + 0.25], zf + 0.04, 1.1, 0.9, 1); // attique
  // balcons empilés (colonnes extérieures)
  for (const x of [-6.4, 6.4]) {
    for (const y of [7.9, 11.2]) {
      k.box(x, y, zf + 0.55, 4.0, 0.2, 1.1, 0xd4cec0);
      pane(k, x, y + 0.2, zf + 1.11, 4.0, 0.85, 0x2d3034);
    }
  }
  // porche cocher (Durchfahrt) : voûte sombre + arc clair
  pane(k, 0, 0, zf + 0.15, 3.4, 2.9, 0x23272c);
  k.prim('plane', 0, 3.05, zf + 0.16, 3.4, 0.5, 1, 0x23272c);
  pane(k, 0, 3.3, zf + 0.17, 4.2, 0.45, 0xf4efe4);
  pane(k, -6.8, 0.5, zf + 0.15, 4.4, 2.6, SHOP);
  pane(k, 6.8, 0.5, zf + 0.15, 4.4, 2.6, SHOP);
  windows(k, [-5, 5], ys, -zf, 6.5, 2.0, -1, WIN_LIT);
  for (const x of [-7, 5.5]) k.box(x, h, 2.5, 1.0, 1.8, 0.8, BRICK);
  return k.build();
}

/** Barre préfabriquée (Plattenbau) RDA. */
export function plattenbau(): THREE.BufferGeometry {
  const k = new PropKit();
  const { w, d, h } = PLATTE;
  const zf = d / 2;
  k.box(0, 0, 0, w, h, d, 0xffffff);
  k.box(0, 0, 0, w + 0.2, 2.6, d + 0.2, 0x8f8c86); // socle sombre
  k.box(0, h, 0, w + 0.25, 0.5, d + 0.25, 0x9a978f);
  // rubans de fenêtres (rue et cour) + joints verticaux des panneaux
  for (let i = 0; i < 10; i++) {
    const y = 3.6 + i * 2.75;
    pane(k, 0, y, zf + 0.03, w - 1.5, 1.35, WIN);
    pane(k, 0, y, -zf - 0.03, w - 1.5, 1.35, WIN_LIT, Math.PI);
  }
  for (let x = -w / 2 + 6; x < w / 2 - 1; x += 6) pane(k, x, 2.6, zf + 0.05, 0.16, h - 2.6, 0xe9e6df);
  // colonnes de loggias aux allèges colorées (pastels « Platte »)
  const loggia = [0xe08a4a, 0x5aa3a0, 0xe3c14d, 0xb46a8c];
  [-17, -5.5, 5.5, 17].forEach((x, i) => {
    k.box(x, 3.2, zf + 0.7, 3.6, h - 4.2, 1.4, 0xdedad0);
    for (let j = 0; j < 10; j++) pane(k, x, 3.4 + j * 2.75, zf + 1.42, 3.6, 1.0, loggia[i % loggia.length]);
  });
  // pignons à motif géométrique (sans œuvre réelle)
  for (const sx of [-1, 1]) {
    const ry = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    const x = sx * (w / 2 + 0.03);
    k.prim('plane', x, h * 0.62, 0, d * 0.8, h * 0.45, 1, 0xe07a3e, ry);
    k.prim('plane', x + sx * 0.02, h * 0.62, 0, d * 0.45, h * 0.3, 1, 0x3d7ea6, ry);
  }
  k.box(-8, h + 0.5, 0, 6, 3, 5, 0xc9c5bc); // édicule d'ascenseur
  return k.build();
}

/** Tilleul / marronnier : tronc ouvert + 2 houppiers icosaédriques (50 triangles). */
export function berlinTree(): THREE.BufferGeometry {
  const k = new PropKit();
  k.prim('trunk', 0, 1.7, 0, 0.24, 3.4, 0.24, BER.trunk);
  k.prim('ico', 0, 4.6, 0, 2.3, 2.6, 2.3, 0x67994a, 0.3);
  k.prim('ico', 0.5, 6.2, 0.3, 1.5, 1.6, 1.5, 0x7aab55, 1.1);
  return k.build();
}

/** Vélo (cadre blanc → teinte d'instance, roues noires légères). */
export function berlinBike(): THREE.BufferGeometry {
  const k = new PropKit();
  for (const z of [-0.52, 0.52]) k.prim('ring', 0, 0.34, z, 0.34, 0.34, 0.9, BER.black, Math.PI / 2);
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  k.beam(V(0, 0.34, -0.52), V(0, 0.72, 0.05), 0.05, 0xffffff);
  k.beam(V(0, 0.34, 0.52), V(0, 0.85, 0.38), 0.05, 0xffffff);
  k.beam(V(0, 0.72, 0.05), V(0, 0.82, 0.4), 0.05, 0xffffff);
  k.beam(V(0, 0.34, -0.52), V(0, 0.34, 0), 0.04, 0xffffff);
  k.box(0, 0.78, -0.2, 0.12, 0.06, 0.28, BER.black);
  k.box(0, 0.92, 0.42, 0.5, 0.04, 0.04, BER.black);
  return k.build();
}
