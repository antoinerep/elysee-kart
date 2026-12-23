/**
 * Rome v2 — « petit centre » : une piazza du Trastevere (d'après la Piazza di Santa Maria in Trastevere),
 * nichée à l'intérieur du virage alley4 (les ruelles pavées), visible par-dessus le muret en tournant.
 *
 *  - dallage de sampietrini en anneaux concentriques autour de la fontaine ;
 *  - fontaine octogonale sur emmarchements, deux vasques superposées, eau turquoise ;
 *  - basilique romane : portique à 5 arcs + balustrade à statues, frise dorée (mosaïque suggérée par
 *    une bande or), fronton ; campanile de BRIQUE à baies géminées et petite flèche pyramidale ;
 *  - palazzi ocre/rose qui ferment la place (renvoyés, posés par l'appelant), terrasses de café à parasols.
 * Aucun texte ni logo. Tout est fusionné dans les batches fournis (props, eau, sol).
 */
import * as THREE from 'three';
import type { GeometryBatch } from '../../TrackBuilder';
import { GEO, Kit, ROME, placeY, waterDisc } from './kit';

/** Immeuble qui ferme la place (posé par l'appelant, façades sur toutes les faces). */
export interface PalazzoSpec {
  x: number;
  z: number;
  rotY: number;
  w: number;
  h: number;
  d: number;
}

export interface PiazzaInput {
  /** Centre de la fontaine (monde). */
  x: number;
  z: number;
  /** Rotation Y du repère local : +z local = côté de la piste (sud). */
  rotY: number;
  /** Le point (x, z) est-il hors de la piste avec la marge donnée ? */
  isFree: (x: number, z: number, margin: number) => boolean;
  terrainY: (x: number, z: number) => number;
}

export interface PiazzaResult {
  /** Disques d'exclusion (monde) pour le bâti / la végétation génériques. */
  exclusions: Array<{ x: number; z: number; r: number }>;
  /** Pins parasols à ajouter à l'InstancedMesh des pins. */
  pines: Array<{ x: number; z: number; scale: number }>;
  /** Palazzi qui ferment la place (posés par `RomeVille.casa`). */
  palazzi: PalazzoSpec[];
  stats: { pavingCells: number };
}

/** Empreinte (monde) réservée par la piazza, à déclarer AVANT le placement des immeubles génériques. */
export function piazzaExclusions(inp: Pick<PiazzaInput, 'x' | 'z' | 'rotY'>): Array<{ x: number; z: number; r: number }> {
  const m = placeY(inp.x, 0, inp.z, inp.rotY);
  const L = (x: number, z: number, r: number): { x: number; z: number; r: number } => {
    const v = new THREE.Vector3(x, 0, z).applyMatrix4(m);
    return { x: v.x, z: v.z, r };
  };
  return [L(0, 2, 24), L(0, -28, 14), L(-13, -22, 6), L(-25, 0, 12), L(24, 6, 10)];
}

const C = {
  paveA: 0x7d7266,
  paveB: 0x8a7e70,
  paveC: 0x6f655a,
  trav: ROME.travertine,
  travDark: ROME.travertineDark,
  marble: ROME.marble,
  gold: 0xd9a63a,
  brick: 0xa4553a,
  brickDark: 0x8a4530,
  dark: 0x2e2620,
  roof: ROME.terracotta,
  umbrella: 0xf3ead3,
  umbrella2: 0x2f6b3a,
  table: 0xe9e4da,
  chair: 0x6b4a32,
} as const;

export function buildTrastevere(kit: Kit, water: GeometryBatch, ground: GeometryBatch, inp: PiazzaInput): PiazzaResult {
  const m = placeY(inp.x, 0, inp.z, inp.rotY);
  const W = (x: number, z: number): THREE.Vector3 => new THREE.Vector3(x, 0, z).applyMatrix4(m);
  const up = new THREE.Vector3(0, 1, 0);

  // ---------------------------------------------------------------- Dallage (anneaux concentriques)
  let pavingCells = 0;
  const cell = 3;
  const tones = [new THREE.Color(C.paveA), new THREE.Color(C.paveB), new THREE.Color(C.paveC)];
  for (let x = -24; x < 24; x += cell) {
    for (let z = -21; z < 21; z += cell) {
      const corners = [W(x, z), W(x + cell, z), W(x + cell, z + cell), W(x, z + cell)];
      if (!corners.every((c) => inp.isFree(c.x, c.z, 0.4))) continue;
      for (const c of corners) c.y = inp.terrainY(c.x, c.z) + 0.04;
      const r = Math.hypot(x + cell / 2, z + cell / 2);
      const ring = Math.floor(r / 3.2);
      ground.quad(corners[0], corners[1], corners[2], corners[3], tones[r < 8.5 ? 1 : ring % 2 === 0 ? 0 : 2], up);
      pavingCells++;
    }
  }

  // ---------------------------------------------------------------- Fontaine octogonale
  kit.put(m, GEO.cyl8, 0, 0.12, 0, 7.4, 0.24, 7.4, C.travDark, Math.PI / 8);
  kit.put(m, GEO.cyl8, 0, 0.36, 0, 6.6, 0.24, 6.6, C.trav, Math.PI / 8);
  const top = new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 0.48, 0));
  kit.basin(top, 0, 0, 5.4, ROME.travertine, 8);
  waterDisc(water, top, 0, 0.62, 0, 5.2, ROME.turquoise, 8);
  kit.put(top, GEO.cyl8, 0, 1.6, 0, 0.55, 3.2, 0.55, C.trav);
  kit.put(top, GEO.cone8, 0, 2.7, 0, 2.3, 0.9, 2.3, C.marble, 0, Math.PI); // vasque basse (évasée)
  kit.put(top, GEO.cyl8, 0, 3.17, 0, 2.15, 0.06, 2.15, 0x9fe3e6); // eau de la vasque
  kit.put(top, GEO.cyl8, 0, 3.8, 0, 0.32, 1.4, 0.32, C.trav);
  kit.put(top, GEO.cone8, 0, 4.55, 0, 1.2, 0.6, 1.2, C.marble, 0, Math.PI); // vasque haute
  kit.put(top, GEO.ico, 0, 5.1, 0, 0.35, 0.45, 0.35, C.marble);
  // nappes d'eau qui débordent (4 rideaux clairs)
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    kit.put(top, GEO.box, Math.cos(a) * 2.2, 2.0, Math.sin(a) * 2.2, 0.08, 2.2, 0.9, 0xbfeef0, -a);
  }

  // ---------------------------------------------------------------- Basilique (façade vers +z local)
  const zf = -17; // plan de la façade
  // nef + bas-côtés
  kit.block(m, 0, 0, zf - 13.5, 18, 17, 25, C.travDark);
  kit.block(m, 0, 0, zf - 13, 24, 9, 24, 0xd8c39a);
  const nave = new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 17, zf - 13.5));
  kit.gable(nave, 18.6, 4.2, 25.4, C.roof);
  for (const sx of [-1, 1]) {
    // toits en appentis des bas-côtés
    kit.put(m, GEO.box, sx * 10.5, 9.4, zf - 13, 3.6, 0.5, 24.4, C.roof, 0, 0, sx * -0.35);
  }
  // portique : 5 arcs, balustrade, 4 statues
  kit.block(m, 0, 0, zf + 2.5, 22, 7.6, 5, C.trav);
  kit.block(m, 0, 7.6, zf + 2.5, 22.4, 0.7, 5.4, ROME.marble);
  const porch = new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 0, zf + 5.03));
  for (let k = -2; k <= 2; k++) kit.archDecal(porch, k * 4.2, 0, 2.6, 3.6, new THREE.Color(C.dark), 3);
  for (const sx of [-7.5, -2.5, 2.5, 7.5]) kit.statue(m, sx, 8.3, zf + 3.6, 2.6, ROME.marble);
  // façade haute : frise dorée (mosaïque), 3 fenêtres, fronton
  kit.block(m, 0, 7.6, zf - 0.8, 17, 10.4, 1.6, 0xeadcc0);
  const facade = new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 0, zf + 0.03));
  kit.put(m, GEO.box, 0, 14.2, zf + 0.05, 15, 2.6, 0.12, C.gold);
  for (const k of [-1, 0, 1]) kit.archDecal(facade, k * 4, 9.6, 1.4, 2, new THREE.Color(C.dark), 3);
  kit.pediment(m, 18, zf + 0.2, 18.4, 4.4, 1.4, 0xeadcc0);
  kit.put(m, GEO.box, 0, 19.6, zf - 0.2, 3, 1.4, 0.12, C.gold);

  // ---------------------------------------------------------------- Campanile roman (brique)
  {
    const cx = -14;
    const cz = zf - 5;
    const s = 6;
    kit.block(m, cx, 0, cz, s, 27, s, C.brick);
    for (let k = 1; k <= 5; k++) kit.block(m, cx, k * 4.6, cz, s + 0.5, 0.35, s + 0.5, C.trav);
    // baies géminées (bifore) sur les 3 niveaux hauts, 4 faces
    for (let face = 0; face < 4; face++) {
      const fm = new THREE.Matrix4().multiplyMatrices(m, placeY(cx, 0, cz, (face * Math.PI) / 2));
      const fz = new THREE.Matrix4().multiplyMatrices(fm, new THREE.Matrix4().makeTranslation(0, 0, s / 2 + 0.03));
      for (let lv = 0; lv < 3; lv++) {
        const y = 14.4 + lv * 4.6;
        for (const dx of [-1.1, 1.1]) kit.archDecal(fz, dx, y, 1.3, 1.6, new THREE.Color(C.dark), 2);
      }
      // petit cadran rond (sans chiffres) sur la face vers la place
      if (face === 0) kit.put(fm, GEO.cyl8, 0, 11, s / 2 + 0.06, 1.1, 0.12, 1.1, 0xf6f3ea, 0, Math.PI / 2);
    }
    kit.block(m, cx, 27, cz, s + 0.7, 0.5, s + 0.7, C.trav);
    kit.put(m, GEO.cone4, cx, 29.4, cz, s * 0.62, 4.4, s * 0.62, C.brickDark, Math.PI / 4);
    kit.put(m, GEO.ico, cx, 31.8, cz, 0.35, 0.35, 0.35, 0xd9b04a);
  }

  // ---------------------------------------------------------------- Palazzi qui ferment la place
  const palazzi: PalazzoSpec[] = [];
  const tryPalazzo = (lx: number, lz: number, w: number, d: number, h: number, rotLocal: number): void => {
    const rotY = inp.rotY + rotLocal;
    const q = new THREE.Quaternion().setFromAxisAngle(up, rotY);
    const ax = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    const az = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const c = W(lx, lz);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]] as const) {
      if (!inp.isFree(c.x + ax.x * u * w * 0.5 + az.x * v * d * 0.5, c.z + ax.z * u * w * 0.5 + az.z * v * d * 0.5, 0.8)) return;
    }
    palazzi.push({ x: c.x, z: c.z, rotY, w, h, d });
  };
  // ouest (x local +) : façade vers la fontaine (−x local) ; est (x local −) : façade vers +x local
  tryPalazzo(27, -2, 13, 9, 15, Math.PI / 2);
  tryPalazzo(27, -16, 11, 9, 17, Math.PI / 2);
  tryPalazzo(-27, 4, 14, 9, 16, Math.PI / 2);

  // ---------------------------------------------------------------- Terrasses de café (parasols)
  const cafe = (lx: number, lz: number, rows: number, color: number): void => {
    for (let i = 0; i < rows; i++) {
      for (const dx of [-1.3, 1.3]) {
        const x = lx + dx;
        const z = lz + i * 3.2;
        const c = W(x, z);
        if (!inp.isFree(c.x, c.z, 1.5)) continue;
        kit.put(m, GEO.cyl8, x, 0.75, z, 0.45, 0.05, 0.45, C.table);
        kit.put(m, GEO.box, x, 0.37, z, 0.08, 0.74, 0.08, C.dark);
        kit.block(m, x - 0.7, 0, z, 0.42, 0.45, 0.42, C.chair);
        kit.block(m, x + 0.7, 0, z, 0.42, 0.45, 0.42, C.chair);
      }
      if (i % 2 === 0) {
        kit.put(m, GEO.box, lx, 1.3, lz + i * 3.2 + 1.6, 0.07, 2.6, 0.07, C.dark);
        kit.put(m, GEO.cone4, lx, 2.85, lz + i * 3.2 + 1.6, 2.6, 0.7, 2.6, color, Math.PI / 4);
      }
    }
  };
  cafe(-18.5, -10, 4, C.umbrella);
  cafe(18, -9, 3, C.umbrella2);

  // ---------------------------------------------------------------- Pins parasols près de la basilique
  const pines: PiazzaResult['pines'] = [];
  for (const [lx, lz, sc] of [
    [17, -24, 1.05],
    [-22, -28, 0.95],
  ] as const) {
    const c = W(lx, lz);
    if (inp.isFree(c.x, c.z, 3)) pines.push({ x: c.x, z: c.z, scale: sc });
  }

  return { exclusions: piazzaExclusions(inp), pines, palazzi, stats: { pavingCells } };
}
