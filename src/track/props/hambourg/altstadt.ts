/**
 * Hambourg — « petit centre » le long de la ligne droite de départ (retour product owner v2).
 *
 * Côté ville de la ligne droite (l'Elbe / HafenCity est de l'autre côté) :
 *  - une rangée de **maisons de marchands** façon Deichstraße / Cremon : étroites, hautes, pignon
 *    sur rue, trois familles de pignons (pointu avec **poutre de levage** — le treuil des marchands,
 *    comme à la Speicherstadt —, baroque « Schweifgiebel » à épaulements arrondis, toit sur rue avec
 *    lucarne-pignon « Zwerchhaus »), façades brique / enduit blanc / crème / gris-vert, quelques
 *    colombages, toits ardoise, tuile ou cuivre vert-de-gris. Pas de pignons à redans (réservés à Lille).
 *  - une trouée sur le **Rathausmarkt** : place pavée, lampadaires, et au fond le **Rathaus** (grès,
 *    toit de cuivre vert, pavillons d'angle, beffroi central à flèche de cuivre étagée) ;
 *  - à l'est de la place, les **Alsterarkaden** (arcades blanches).
 *
 * Tout est fusionné dans le `PropKit` du décor statique (0 draw call ajouté). Repères **directs**
 * (`placeY`) : aucune face inversée. Aucun texte ni marque.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { PropKit, placeY, type Rect } from './kit';

const C = {
  facades: [0x9a3a2a, 0xefebe3, 0x7a2c22, 0xe4d3a8, 0xb8c6c0, 0xa8462f, 0xdcd5c6, 0x8c3324],
  roofs: [0x4b4f5a, 0x5fa38f, 0x9b3d2b, 0x5a4038, 0x4b4f5a],
  doors: [0x2e5a3e, 0x7a2a22, 0x23374f, 0x2e5a3e],
  window: 0x2b3038,
  frameLight: 0xf1ede4,
  frameDark: 0x35503f,
  timber: 0x4a3326,
  stone: 0xc8b48c,
  stoneDark: 0xa38e68,
  plinth: 0x7d756b,
  copper: 0x5fa38f,
  copperDark: 0x4a8574,
  paving: 0xa59d90,
  pavingDark: 0x8f877b,
  white: 0xf0ede6,
  gold: 0xd9b54a,
  lamp: 0x2b2f33,
} as const;

export interface AltstadtInput {
  track: BuiltTrack;
  kit: PropKit;
  rand: () => number;
}

export interface AltstadtResult {
  houses: number;
  rathaus: THREE.Vector3;
  /** Emprises (XZ) à laisser libres par les blocs urbains et les arbres génériques. */
  zones: Rect[];
  /** Emplacements d'arbres (tilleuls) autour de la place. */
  treeSpots: Array<[number, number, number]>;
  /** Empreintes des bâtiments (centre, largeur x local, profondeur z local, rotation) — tests : hors piste. */
  footprints: Array<{ kind: string; x: number; z: number; w: number; d: number; ry: number }>;
}

/** Abscisses monde (x) de la trouée du Rathausmarkt sur la ligne droite. */
const SQUARE_X0 = 16;
const SQUARE_X1 = 62;
const RATHAUS = { x: 39, z: 72, width: 62, depth: 20, eave: 19 };

export function buildAltstadt(inp: AltstadtInput): AltstadtResult {
  const { track, kit, rand } = inp;
  const spline = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;
  const G = spline.groundY;
  const fp = new THREE.Vector3();
  const ft = new THREE.Vector3();
  const fr = new THREE.Vector3();
  const sAt = (x: number, z: number): number => spline.project(fp.set(x, 0, z)).t * L;
  // Côté ville = latéral du point (40, 30) (nord de la ligne droite).
  const side = Math.sign(spline.lateralOf(40, 30)) || 1;

  /** Empreinte (coins + centre) à |latéral| ≥ W + 1,5 de toute portion de piste (virage de la Speicherstadt). */
  const clearOf = (x: number, z: number, w: number, d: number, ry: number): boolean => {
    const c = Math.cos(ry);
    const sn = Math.sin(ry);
    for (const [a, b] of [
      [0, 0],
      [-w / 2, -d / 2],
      [w / 2, -d / 2],
      [w / 2, d / 2],
      [-w / 2, d / 2],
    ]) {
      if (Math.abs(spline.lateralOf(x + a * c + b * sn, z - a * sn + b * c)) < W + 1.5) return false;
    }
    return true;
  };

  // ------------------------------------------------------------------ Rangée de maisons de marchands
  const DEPTH = 11;
  const lat = side * (W + 3 + DEPTH / 2);
  let houses = 0;
  const footprints: AltstadtResult['footprints'] = [];
  const sEnd = sAt(84, 0);
  let s = sAt(-66, 0) - L; // ≈ −66 m (fin de la Reeperbahn), on repasse la ligne (s = 0)
  let k = 0;
  while (s < sEnd) {
    const w = 6.2 + rand() * 2.6;
    const sc = ((s + w / 2) % L + L) % L;
    spline.frameAt(sc, fp, ft, fr);
    const x = fp.x + fr.x * lat;
    const z = fp.z + fr.z * lat;
    s += w + 0.15;
    if (x > SQUARE_X0 - 2 && x < SQUARE_X1 + 2) continue; // trouée du Rathausmarkt
    const sg = lat >= 0 ? -1 : 1;
    const ry = Math.atan2(fr.x * sg, fr.z * sg);
    if (!clearOf(x, z, w, DEPTH, ry)) continue;
    const m = placeY(x, G, z, ry);
    const h = 12.5 + Math.floor(rand() * 4) * 1.6 - G; // gouttière, depuis le sol
    merchantHouse(kit, m, w, DEPTH, h, k++, rand);
    footprints.push({ kind: 'house', x, z, w, d: DEPTH, ry });
    houses++;
  }

  // ------------------------------------------------------------------ Rathausmarkt (place pavée suivant le talus)
  // La ligne droite suit z ≈ 0 et la ville est au nord (z > 0) : bord avant de la rangée ≈ W + 3.
  const zr0 = Math.abs(lat) - DEPTH / 2;
  const rz = RATHAUS.z;
  const zr1 = rz - RATHAUS.depth / 2 - 0.5;
  {
    const up = new THREE.Vector3(0, 1, 0);
    const P = (x: number, zz: number): THREE.Vector3 => new THREE.Vector3(x, spline.terrainHeight(x, zz) + 0.04, zz);
    const nX = 6;
    const zs = [zr0, zr0 + (zr1 - zr0) * 0.35, zr0 + (zr1 - zr0) * 0.7, zr1];
    for (let i = 0; i < nX; i++) {
      const x0 = SQUARE_X0 + ((SQUARE_X1 - SQUARE_X0) * i) / nX;
      const x1 = SQUARE_X0 + ((SQUARE_X1 - SQUARE_X0) * (i + 1)) / nX;
      for (let j = 0; j < zs.length - 1; j++) {
        kit.quad(P(x0, zs[j]), P(x1, zs[j]), P(x1, zs[j + 1]), P(x0, zs[j + 1]), (i + j) % 2 === 0 ? C.paving : C.pavingDark, up);
      }
    }
    // Lampadaires à lanterne (fûts sombres)
    for (const lx of [SQUARE_X0 + 4, SQUARE_X1 - 4]) {
      for (const f of [0.3, 0.75]) {
        const lz = zr0 + (zr1 - zr0) * f;
        const y = spline.terrainHeight(lx, lz);
        kit.cyl(lx, y, lz, 0.14, 4.6, C.lamp, undefined, 6);
        kit.box(lx, y + 4.6, lz, 0.6, 0.8, 0.6, 0xf4e7b0);
        kit.cone(lx, y + 5.4, lz, 0.5, 0.5, C.lamp, undefined, true, Math.PI / 4);
      }
    }
    // Fontaine centrale (vasque de grès)
    const fx = (SQUARE_X0 + SQUARE_X1) / 2;
    const fz = zr0 + (zr1 - zr0) * 0.55;
    const fy = spline.terrainHeight(fx, fz);
    kit.cyl(fx, fy, fz, 3.2, 0.7, C.stoneDark);
    kit.cyl(fx, fy + 0.7, fz, 2.7, 0.05, 0x5c8fb0);
    kit.cyl(fx, fy, fz, 0.5, 2.6, C.stone, undefined, 6);
    kit.cone(fx, fy + 2.6, fz, 0.9, 1.4, C.copper);
  }

  // ------------------------------------------------------------------ Rathaus
  const rathaus = new THREE.Vector3(RATHAUS.x, G, rz);
  {
    // +Z local tourné vers la ligne droite (sud, −Z monde) : ry = π.
    const m = placeY(RATHAUS.x, G, rz, Math.PI);
    rathausBuilding(kit, m, RATHAUS.width, RATHAUS.depth, RATHAUS.eave - G);
    footprints.push({ kind: 'rathaus', x: RATHAUS.x, z: rz, w: RATHAUS.width, d: RATHAUS.depth + 5, ry: Math.PI });
  }

  // ------------------------------------------------------------------ Alsterarkaden (côté est de la place)
  {
    const ax = SQUARE_X1 + 5;
    const az = zr0 + 27;
    const len = 26;
    // +Z local vers l'ouest (la place) : ry = −π/2
    const m = placeY(ax, G, az, -Math.PI / 2);
    arcade(kit, m, len, 9, 11 - G);
    footprints.push({ kind: 'arkaden', x: ax, z: az, w: len, d: 9, ry: -Math.PI / 2 });
  }

  const zones: Rect[] = [
    { x0: -80, x1: 98, z0: zr0 - 2, z1: zr0 + DEPTH + 10 },
    { x0: RATHAUS.x - RATHAUS.width / 2 - 10, x1: SQUARE_X1 + 14, z0: zr0 - 2, z1: rz + RATHAUS.depth / 2 + 8 },
  ];
  const treeSpots: Array<[number, number, number]> = [];
  for (let i = 0; i < 4; i++) treeSpots.push([SQUARE_X0 + 2 + i * 1.2, zr0 + (zr1 - zr0) * (0.2 + i * 0.2), 0.9]);
  return { houses, rathaus, zones, treeSpots, footprints };
}

/**
 * Maison de marchand (repère direct `m`, base au sol, +Z local vers la piste, x le long de la rue).
 * `h` = hauteur de gouttière depuis le sol local.
 */
function merchantHouse(kit: PropKit, m: THREE.Matrix4, w: number, d: number, h: number, k: number, rand: () => number): void {
  const facade = C.facades[(k * 5 + Math.floor(rand() * 3)) % C.facades.length];
  const roof = C.roofs[Math.floor(rand() * C.roofs.length)];
  const light = facade === 0xefebe3 || facade === 0xe4d3a8 || facade === 0xdcd5c6 || facade === 0xb8c6c0;
  const frame = light ? C.frameDark : C.frameLight;
  const kind = k % 3 === 1 ? 1 : rand() < 0.3 ? 2 : 0;
  const zf = d / 2;
  kit.box(0, 0, 0, w, h, d, facade, 0, m);
  kit.box(0, 0, 0, w + 0.1, 2.0, d + 0.1, C.plinth, 0, m); // soubassement (rattrape le talus)
  // Colombages sur certaines façades claires (pans de bois sombres)
  const timber = light && kind === 0 && rand() < 0.55;
  const groundTop = 2.0 + 3.4;
  if (timber) {
    for (let y = groundTop; y < h - 0.5; y += 3.1) kit.face(0, y - 0.15, zf + 0.03, w, 0.3, C.timber, 0, m);
    kit.face(0, h - 0.3, zf + 0.03, w, 0.3, C.timber, 0, m);
    for (const px of [-w / 2 + 0.15, w / 2 - 0.15, 0]) kit.face(px, groundTop, zf + 0.03, 0.28, h - groundTop, C.timber, 0, m);
  }
  // Rez-de-chaussée : vitrine, porte, bandeau de pierre
  kit.face(-w * 0.14, 2.3, zf + 0.03, w * 0.55, 2.4, C.window, 0, m);
  kit.face(w / 2 - 1.2, 2.0, zf + 0.03, 1.1, 2.5, C.doors[k % C.doors.length], 0, m);
  kit.face(0, groundTop - 0.3, zf + 0.04, w, 0.35, C.stoneDark, 0, m);
  // Étages : fenêtres hautes à encadrement
  const cols = Math.max(2, Math.floor((w - 1) / 2.1));
  for (let y = groundTop + 0.6; y + 1.7 < h - 0.4; y += 3.1) {
    for (let c = 0; c < cols; c++) {
      const x = -w / 2 + (w * (c + 0.5)) / cols;
      kit.face(x, y - 0.12, zf + 0.06, 1.25, 1.95, frame, 0, m);
      kit.face(x, y, zf + 0.09, 0.95, 1.7, C.window, 0, m);
    }
  }
  const rh = Math.min(7.5, w * 0.95);
  if (kind === 2) {
    // Toit sur rue (gouttière face à la piste) + lucarne-pignon centrale (Zwerchhaus)
    kit.gable(m, 0, h, 0, d + 0.6, rh * 0.75, w + 0.3, roof, Math.PI / 2);
    const dw = w * 0.5;
    kit.box(0, h, zf - 0.9, dw, rh * 0.45, 1.8, facade, 0, m);
    kit.gable(m, 0, h + rh * 0.45, zf - 0.9, dw + 0.5, 1.6, 2.2, roof);
    kit.gable(m, 0, h + rh * 0.45, zf + 0.06, dw - 0.2, 1.4, 0.1, facade);
    kit.face(0, h + 0.5, zf + 0.04, 1.0, 1.4, C.window, 0, m);
    return;
  }
  // Pignon sur rue : toit à deux pans perpendiculaire à la rue
  kit.gable(m, 0, h, 0, w + 0.5, rh, d + 0.6, roof);
  if (kind === 0) {
    // Pignon pointu en façade + poutre de levage (treuil) sous un petit auvent
    kit.gable(m, 0, h, zf + 0.33, w - 0.2, rh - 0.25, 0.1, facade);
    kit.face(0, h + rh * 0.18, zf + 0.4, 0.9, 1.3, C.window, 0, m);
    kit.box(0, h + rh * 0.58, zf + 0.55, 0.3, 0.3, 1.3, C.timber, 0, m);
    kit.gable(m, 0, h + rh * 0.58 + 0.3, zf + 0.75, 0.9, 0.45, 1.0, roof);
  } else {
    // Pignon baroque : corps central surélevé, épaulements arrondis, fronton triangulaire
    const cw = w * 0.56;
    const ch = rh * 0.72;
    kit.box(0, h, zf - 0.05, cw, ch, 0.8, facade, 0, m);
    for (const sx of [-1, 1]) kit.prim('cyl8', sx * (cw / 2 + 0.05), h, zf - 0.05, 0.95, 0.8, 0.95, facade, 0, m, Math.PI / 2);
    kit.gable(m, 0, h + ch, zf - 0.05, cw + 0.5, 1.5, 0.9, light ? C.stoneDark : C.white);
    kit.face(0, h + 0.6, zf + 0.37, 0.9, 1.5, C.window, 0, m);
    kit.box(0, h - 0.25, zf + 0.15, w + 0.2, 0.35, 0.5, light ? C.stoneDark : C.white, 0, m); // corniche
  }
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

/** Alsterarkaden : bâtiment blanc à arcades au rez-de-chaussée (repère direct, +Z local vers la place). */
function arcade(kit: PropKit, m: THREE.Matrix4, len: number, d: number, h: number): void {
  const zf = d / 2;
  kit.box(0, 0, 0, len, h, d, C.white, 0, m);
  kit.box(0, h, 0, len + 0.4, 0.5, d + 0.4, C.stoneDark, 0, m);
  kit.gable(m, 0, h + 0.5, 0, d + 0.6, 4.5, len + 0.4, 0x4b4f5a, Math.PI / 2);
  const n = Math.max(4, Math.floor(len / 3.6));
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + (len * (i + 0.5)) / n;
    kit.face(x, 1.5, zf + 0.04, 2.4, 2.9, C.window, 0, m); // arche
    kit.prim('circle', x, 4.4, zf + 0.05, 1.2, 1.2, 1, C.window, 0, m);
    for (const y of [6.8, 9.6]) {
      kit.face(x, y, zf + 0.04, 1.1, 1.8, C.frameDark, 0, m);
      kit.face(x, y + 0.1, zf + 0.07, 0.8, 1.6, C.window, 0, m);
    }
  }
}
