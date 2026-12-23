/**
 * Hambourg — « petit centre » au départ : **Rathausmarkt** (place dallée, fontaine, lanternes, mâts), le **Rathaus** au fond
 * (grès, toit de cuivre vert, pavillons d'angle, beffroi à flèche étagée) et les **Alsterarkaden** blanches à l'est.
 * Les maisons de marchands mitoyennes sont une rangée de `HambourgVille`. Tout est fusionné dans le décor fixe.
 */
import * as THREE from 'three';
import { gasLamp } from '../berlin/street';
import { bench } from '../londres/street';
import type { PropKit } from '../londres/kit';
import type { Skin } from '../bruxelles/skin';
import { placeY } from './kit';
import { LAND_DROP, MARKT, rect, type HambourgVille } from './ville';

const C = {
  window: 0x3b4b58,
  stone: 0xe2cb9c,
  stoneDark: 0xbfa274,
  copper: 0x6fb39c,
  copperDark: 0x559a84,
  white: 0xf8f5ec,
  gold: 0xe2b84a,
} as const;

export interface AltstadtResult {
  rathaus: THREE.Vector3;
  /** Empreintes des bâtiments (centre, largeur x local, profondeur z local, rotation) — tests : hors piste. */
  footprints: Array<{ kind: string; x: number; z: number; w: number; d: number; ry: number }>;
}

const RATHAUS = { x: 39, z: 72, width: 62, depth: 20, eave: 19 };
const ARKADEN = { x: MARKT.x1 + 5, z: 34, len: 34, depth: 9 };

export function buildAltstadt(ville: HambourgVille, kit: PropKit): AltstadtResult {
  const G = -LAND_DROP;
  const { x: rx, z: rz, width, depth } = RATHAUS;
  rathausBuilding(kit, placeY(rx, G, rz, Math.PI), width, depth, RATHAUS.eave);
  ville.reserve(rect(rx - width / 2 - 1, rz - depth / 2 - 3, rx + width / 2 + 1, rz + depth / 2 + 1));
  arcade(kit, ville.skin, placeY(ARKADEN.x, G, ARKADEN.z, -Math.PI / 2), ARKADEN.len, ARKADEN.depth, 11.4);
  ville.reserve(rect(ARKADEN.x - ARKADEN.depth / 2, ARKADEN.z - ARKADEN.len / 2, ARKADEN.x + ARKADEN.depth / 2, ARKADEN.z + ARKADEN.len / 2));

  // fontaine : vasque de grès, eau, colonne de cuivre
  const [fx, fz] = [39, 41];
  kit.cyl(fx, G, fz, 3.4, 0.7, C.stoneDark);
  kit.cyl(fx, G + 0.7, fz, 2.9, 0.05, 0x67b4d0);
  kit.cyl(fx, G, fz, 0.6, 2.6, C.stone, undefined, 6);
  kit.cyl(fx, G + 2.6, fz, 1.3, 0.3, C.stoneDark, undefined, 6);
  kit.cone(fx, G + 2.9, fz, 0.7, 2, C.copper);
  ville.reserveDisk(fx, fz, 3.8);
  ville.disc(fx, fz, 7, 0xb89a78, 0.03);
  for (const x of [21, 57]) for (const z of [26, 40, 54]) {
    gasLamp(kit, ville.put(x, z));
    bench(kit, ville.put(x + (x < 39 ? 2.4 : -2.4), z, x < 39 ? Math.PI / 2 : -Math.PI / 2));
    ville.reserveDisk(x, z, 0.8);
  }
  return {
    rathaus: new THREE.Vector3(rx, G, rz),
    footprints: [
      { kind: 'rathaus', x: rx, z: rz, w: width, d: depth + 5, ry: Math.PI },
      { kind: 'arkaden', x: ARKADEN.x, z: ARKADEN.z, w: ARKADEN.len, d: ARKADEN.depth, ry: -Math.PI / 2 },
    ],
  };
}

/** Rathaus (repère direct `m`, +Z local vers la place) : grès, toit de cuivre, pavillons, beffroi. */
function rathausBuilding(kit: PropKit, m: THREE.Matrix4, w: number, d: number, h: number): void {
  const zf = d / 2;
  kit.box(0, 0, 0, w, h, d, C.stone, 0, m);
  kit.box(0, 0, 0, w + 0.6, 4.2, d + 0.6, C.stoneDark, 0, m);
  kit.box(0, h, 0, w + 0.8, 0.8, d + 0.8, C.stoneDark, 0, m);
  kit.gable(m, 0, h + 0.8, 0, d + 0.8, 10, w + 0.8, C.copper, Math.PI / 2);
  // Lucarnes de cuivre sur le pan avant
  for (const x of [-22, -14, 14, 22]) {
    kit.box(x, h + 0.8, zf - 2.2, 2.4, 2.8, 2.2, C.copperDark, 0, m);
    kit.gable(m, x, h + 3.6, zf - 2.2, 2.9, 1.6, 2.6, C.copper);
  }
  // Fenêtres (3 niveaux) et pilastres
  for (const y of [5.4, 10.2, 15]) {
    for (let x = -w / 2 + 2.6; x < w / 2 - 2; x += 3.4) {
      if (Math.abs(x) < 7.5 || Math.abs(Math.abs(x) - (w / 2 - 4.5)) < 4.2) continue;
      kit.face(x, y - 0.15, zf + 0.04, 1.6, 2.9, C.stoneDark, 0, m);
      kit.face(x, y, zf + 0.07, 1.2, 2.5, C.window, 0, m);
    }
  }
  // Pavillons d'angle (plus hauts, en saillie) à toit pyramidal de cuivre
  for (const sx of [-1, 1]) {
    const px = sx * (w / 2 - 4.5);
    kit.box(px, 0, 1.2, 9, h + 3.5, d + 2.4, C.stone, 0, m);
    kit.box(px, h + 3.5, 1.2, 9.6, 0.7, d + 3, C.stoneDark, 0, m);
    kit.cone(px, h + 4.2, 1.2, 7.2, 8, C.copper, m, true, Math.PI / 4);
    kit.cone(px, h + 12.2, 1.2, 0.35, 3, C.gold, m, true);
    for (const y of [5.4, 10.2, 15, 19.5]) {
      for (const dx of [-2.2, 2.2]) {
        kit.face(px + dx, y, zf + 2.44, 1.3, 2.4, C.window, 0, m);
      }
    }
  }
  // Beffroi central en saillie : fût de grès, horloges, couronne de cuivre étagée, flèche
  const tz = zf - 1;
  const tw = 10;
  const th = 40;
  kit.box(0, 0, tz, tw, th, tw, C.stone, 0, m);
  kit.box(0, 0, tz, tw + 0.6, 4.6, tw + 0.6, C.stoneDark, 0, m);
  for (const dx of [-2.6, 0, 2.6]) {
    kit.face(dx, 0.4, tz + tw / 2 + 0.33, 1.9, 3.6, C.window, 0, m); // portails
    kit.prim('circle', dx, 4.0, tz + tw / 2 + 0.34, 0.95, 0.95, 1, C.window, 0, m);
  }
  for (const y of [9, 14, 19, 24, 29]) kit.face(0, y, tz + tw / 2 + 0.03, 1.4, 2.8, C.window, 0, m);
  for (const [dx, dz, ry] of [
    [0, tw / 2, 0],
    [tw / 2, 0, Math.PI / 2],
    [-tw / 2, 0, -Math.PI / 2],
  ] as const) {
    kit.prim('circle', dx * 1.01, th - 4, tz + dz * 1.01, 2.1, 2.1, 1, C.white, ry, m);
    kit.prim('circle', dx * 1.02, th - 4, tz + dz * 1.02, 1.7, 1.7, 1, 0x1f1f24, ry, m);
  }
  kit.box(0, th, tz, tw + 1, 0.9, tw + 1, C.stoneDark, 0, m);
  kit.box(0, th + 0.9, tz, tw - 1.6, 5, tw - 1.6, C.copper, 0, m);
  kit.cyl(0, th + 5.9, tz, 3.4, 3.2, C.copperDark, m);
  kit.dome(0, th + 9.1, tz, 3.6, 3, C.copper, m);
  kit.cyl(0, th + 11.6, tz, 1.4, 3.6, C.copperDark, m, 6);
  kit.dome(0, th + 15.2, tz, 1.7, 1.4, C.copper, m);
  kit.cone(0, th + 16.4, tz, 1.1, 12, C.copper, m);
  kit.prim('box', 0, th + 28.6, tz, 0.6, 0.6, 0.6, C.gold, Math.PI / 4, m);
}

/** Alsterarkaden : façades blanches à arcades marchandes, toit d'ardoise bleue (repère direct, +Z local vers la place). */
function arcade(kit: PropKit, skin: Skin, m: THREE.Matrix4, len: number, d: number, h: number): void {
  const n = Math.round(len / 12);
  const w = len / n;
  for (let i = 0; i < n; i++) skin.panel(m, -len / 2 + i * w, -len / 2 + (i + 1) * w, 0, h, d / 2, 'arkaden');
  for (const s of [-1, 1]) {
    const e = m.clone().multiply(placeY((s * len) / 2, 0, 0, (s * Math.PI) / 2));
    skin.panel(e, -d / 2, d / 2, 0, h, 0, 'arkaden', [0, 0, 0.67, 1]);
    // comble : lucarne sur le pignon
    skin.panel(e, -0.8, 0.8, h + 0.7, h + 3.2, 0.3, 'bogen');
  }
  kit.box(0, h, 0, len + 0.4, 0.4, d + 0.5, C.stoneDark, 0, m);
  kit.gable(m, 0, h + 0.4, 0, d + 0.6, 4.2, len + 0.4, 0x7a93a8, Math.PI / 2);
  for (const x of [-10, 0, 10]) {
    kit.box(x, h + 0.4, d / 2 - 1.5, 2, 2.2, 1.6, C.white, 0, m);
    kit.face(x, h + 0.8, d / 2 - 0.68, 1.2, 1.4, C.window, 0, m);
    kit.gable(m, x, h + 2.6, d / 2 - 1.5, 2.4, 1.1, 2, C.copper);
  }
}
