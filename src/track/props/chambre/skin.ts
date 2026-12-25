/**
 * La Chambre — habillage de la piste générée par `TrackBuilder` : couleurs par zone (tapis-circuit, règle,
 * sous-main, couette, parquet bordé de ruban adhésif, étagère), murs et vide du vol découpés.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { CH, TOYS, filterSteps, recolorTriangles } from './kit';
import { BED, DESK, FLY_FOOT_X, FLY_Z, FOLD_RAMPS, MATTRESS_RAMP } from './layout';
import type { Steps } from '../../../core/steps';

type Zone = 'tapis' | 'regle' | 'bureau' | 'lit' | 'couette' | 'parquet' | 'etagere';

const C = (hex: number): THREE.Color => new THREE.Color(hex);
const k = {
  road: C(CH.rugRoad), dash: C(CH.quiltWhite), white: C(CH.white), red: C(CH.red), rug: C(CH.rug), rugDark: C(CH.rugDark),
  ruler: C(CH.ruler), rulerDark: C(CH.rulerDark), ink: C(CH.ink),
  mat: C(CH.mat), matLight: C(CH.matLight), desk: C(CH.desk), cream: C(CH.rugCream), orange: C(CH.orange), light: C(CH.light),
  qRed: C(CH.quiltRed), qPink: C(CH.quiltPink), qWhite: C(CH.quiltWhite), blue: C(CH.blue), duvet: C(CH.duvet),
  pA: C(CH.parquetA), pB: C(CH.parquetB), pC: C(CH.parquetC), pRoad: C(0xc98a43), pRoadB: C(0xbf7f39),
  shelf: C(CH.shelf), shelfDark: C(CH.shelfDark), shelfLight: C(CH.shelfLight),
  gold: C(CH.gold), goldPale: C(0xffe39a), goldDark: C(CH.goldDark), page: C(CH.page),
};
const toys = TOYS.map(C);

/** Zones de la piste (abscisses de début, m) dans l'ordre du tour ; la dernière boucle sur la première. */
export function* skinTrack(track: BuiltTrack, lamp: readonly [number, number], rows: number): Steps<void> {
  const spline = track.spline;
  const L = track.length;
  const p = new THREE.Vector3();
  const sOf = (x: number, z: number): number => spline.project(p.set(x, 0, z)).t * L;
  const starts: ReadonlyArray<readonly [number, Zone]> = [
    [0, 'tapis'],
    [sOf(-150, 45), 'regle'],
    [sOf(-150, -75), 'bureau'],
    [sOf(18, FLY_Z), 'lit'],
    [sOf(160, -72), 'couette'],
    [sOf(160, 26), 'parquet'],
    [sOf(-7, -60), 'etagere'],
    [sOf(-71, -60), 'parquet'],
    [sOf(-94, -47), 'tapis'],
  ];
  const zoneAt = (s: number): Zone => {
    let z: Zone = 'tapis';
    for (const [s0, name] of starts) if (s >= s0) z = name;
    return z;
  };
  const sFoot = sOf(FLY_FOOT_X, FLY_Z);
  const inVoid = (x: number, z: number): boolean => x > DESK.x1 && x < BED.x0 && z < DESK.z1;

  const terrain = track.root.getObjectByName('terrain') as THREE.Mesh;
  const structures = track.root.getObjectByName('structures') as THREE.Mesh;
  // Sol plat du builder : remplacé par le parquet du décor ; rien au-dessus du vide ; pas de talus sous la règle.
  yield* filterSteps(terrain.geometry, (x, _y, z, area) => {
    if (area > 2000 || inVoid(x, z)) return false;
    return !((x < -161.55 || (x > -138.45 && x < -137.9)) && z < 44 && z > -75);
  });
  yield* filterSteps(structures.geometry, (x, _y, z) => !inVoid(x, z));

  // Abscisse ramenée au milieu de sa rangée de maille : les deux triangles d'une même case ont la même couleur.
  const row = L / rows;
  const rowS = (x: number, z: number): number => (Math.floor(sOf(x, z) / row) + 0.5) * row;
  const sRuler = sOf(-150, 45);
  yield;

  recolorTriangles(terrain.geometry, (x, _y, z) => {
    const s = rowS(x, z);
    const lat = spline.lateralOf(x, z);
    const a = Math.abs(lat);
    const zone = zoneAt(s);
    if (s < 3.2 && a < 6.8) return null; // damier
    const seg = Math.floor(s / 2);
    if (a > 11.4) return zone === 'couette' || zone === 'lit' ? (seg % 4 < 2 ? k.qRed : k.qWhite) : zone === 'etagere' ? k.shelfDark : zone === 'regle' ? k.rulerDark : k.pB;
    switch (zone) {
      case 'tapis':
        if (a < 0.15) return Math.floor(s / 3) % 2 === 0 ? k.dash : k.road;
        if (a < 6.8) return k.road;
        if (a < 8) return seg % 2 === 0 ? k.red : k.white;
        return k.rug;
      case 'regle': {
        // Graduations : un trait par mètre au bord, un grand trait tous les 5 m en travers
        const u = s - sRuler;
        if (a < 6.8) return ((u % 10) + 10) % 10 < 0.8 ? k.ink : k.ruler;
        if (a < 8) return Math.floor(u / 0.75) % 2 === 0 ? k.ink : k.ruler;
        return k.ruler;
      }
      case 'bureau':
        if (a < 8 && Math.hypot(x - lamp[0], z - lamp[1]) < 13) return a > 6.8 ? k.white : k.light;
        if (a < 6.8) return Math.floor(s / 5) % 2 === 0 ? k.mat : k.matLight;
        if (a < 8) return seg % 2 === 0 ? k.orange : k.cream;
        return k.desk;
      case 'lit':
      case 'couette': {
        if (a >= 6.8 && a < 8) return seg % 2 === 0 ? k.blue : k.white;
        if (a >= 8) return zone === 'lit' ? k.duvet : k.qRed;
        const q = Math.floor(s / 4) % 4;
        return q === 3 ? k.qWhite : (q + (lat > 0.35 ? 1 : 0)) % 2 === 0 ? k.qRed : k.qPink;
      }
      case 'parquet':
        if (a < 6.8) return Math.floor(s / 6 + (lat > 0.35 ? 0.5 : 0)) % 2 === 0 ? k.pRoad : k.pRoadB;
        if (a < 8) return seg % 2 === 0 ? k.blue : k.white; // ruban adhésif
        return k.pC;
      default:
        if (a < 6.8) return Math.floor(s / 5) % 2 === 0 ? k.shelf : k.shelfLight;
        if (a < 8) return seg % 2 === 0 ? k.orange : k.cream;
        return k.shelfDark;
    }
  });
  yield;

  // Tremplins et murs
  const ramps = track.resolvedRamps.map((r) => ({ s0: r.s0 - 0.1, s1: r.s0 + r.length + 0.1, bed: [MATTRESS_RAMP, ...FOLD_RAMPS].some((c) => Math.abs(sOf(c[0], c[1]) - r.s0) < 2), fly: Math.abs(r.s0 - sFoot) < 2 }));
  recolorTriangles(structures.geometry, (x, _y, z) => {
    const s = sOf(x, z);
    const a = Math.abs(spline.lateralOf(x, z));
    if (a < 8.2) {
      const r = ramps.find((q) => s >= q.s0 && s <= q.s1);
      if (!r) return null;
      const n = Math.floor(((s - r.s0) / (r.s1 - r.s0)) * 6) % 2;
      if (a > 7.9) return r.fly ? k.goldDark : k.blue;
      return r.fly ? (n ? k.gold : k.goldPale) : r.bed ? (n ? k.blue : k.white) : n ? k.page : k.red;
    }
    const zone = zoneAt(s);
    const n = Math.floor(s / 4);
    if (zone === 'regle') return n % 2 ? k.rulerDark : k.ruler;
    if (zone === 'lit' || zone === 'couette') return n % 2 ? k.blue : k.white;
    return toys[n % toys.length]; // crayons et cubes couchés bout à bout
  });
  yield;
}
