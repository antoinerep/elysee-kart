/**
 * Lille — « Pavés du Nord » (Milestone 3, DESIGN.md §7.5), ≈ 1 530 m.
 *
 * Repère : X = est, −Z = nord. Sens de la course depuis t = 0 (ligne de départ, Grand-Place) :
 *  - Grand-Place : ligne droite de départ (cap est), demi-tour à gauche (R 40 m) autour de la
 *    colonne de la Déesse ; Opéra et Chambre de commerce à l'extérieur du virage ;
 *  - Vieille Bourse : la piste traverse sa cour à arcades (deux passages couverts de 8 m) ;
 *    pad avant l'entrée, rangée de boîtes dans la cour ;
 *  - Vieux-Lille : chicanes PAVÉES (surface 'cobbles', grip ×0,8, vmax ×0,95) entre des maisons
 *    flamandes serrées contre les murs ;
 *  - Citadelle : côté nord en zigzag autour des bastions — RACCOURCI À RISQUE : la corde droite
 *    entre les bastions passe par les douves (herbe, offroad) ; plus courte d'environ 22 m,
 *    rentable seulement en boost. Puis glacis ouest en montée (+3 m), tremplin des remparts (11),
 *    descente, pad, boîtes ;
 *  - Boulevard Vauban (arbres) vers le sud, boîtes, pad ;
 *  - Rond-point de la Porte de Paris (½ tour autour de l'arc) ;
 *  - Ligne droite au pied du Beffroi de l'Hôtel de Ville : grand tremplin (16) puis retour
 *    sur la Grand-Place.
 *
 * v2 (retouches visuelles) : bâti flamand par quartier fusionné (props/lille/houses.ts), « petit
 * centre » de la Grand-Place (immeuble Art déco à gradins + Trois Grâces, Grand'Garde, oriflammes au
 * lys), Beffroi Art déco de l'Hôtel de Ville (≈ 104 m), lucarnes baroques de la Vieille Bourse, ciel
 * du Nord bas et nuageux (lumière douce), trottoirs de grès et bas-côtés verts du parc de la Citadelle.
 *
 * Draw calls : terrain, structures, pads (TrackBuilder) + pavés/verges, props fusionnés, maisons,
 * arbres, réverbères, skyline, nuages, détails, raccourci = 13 meshes (≈ 135 k triangles).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GroundHit, TrackCreateOptions } from '../../core/types';
import { cityMeta } from '../cityMeta';
import { RAMP_LAUNCH_UP_BIG, RAMP_LAUNCH_UP_SMALL } from '../../physics/tuning';
import { GeometryBatch, TrackSpline, buildTrack, mulberry32, type BuiltTrack } from '../TrackBuilder';
import { LILLE, PropKit } from '../props/lille/kit';
import {
  BOURSE_HALF_X,
  BOURSE_HALF_Z,
  addBeffroi,
  addCci,
  addDeesse,
  addOpera,
  addPorteDeParis,
  addStartGantry,
  addVieilleBourse,
} from '../props/lille/monuments';
import { addLamps, addTrees, type Exclusion } from '../props/lille/city';
import { addLilleHouses } from '../props/lille/houses';
import { CENTRE_DEPTH, addGrandPlaceCentre } from '../props/lille/centre';
import { addLilleClouds } from '../props/lille/sky';
import { addLilleDetails } from '../props/lille/details';
import { BRADERIE_SETBACK, addBraderie, type BraderieInfo } from '../props/lille/braderie';
import { CITADEL, SOL } from '../props/lille/citadelle';
import { LilleVille, WHEEL, groundKind } from '../props/lille/ville';
import { createGroundDetail, dropUndersides, keepTriangles, coordSteps } from '../props/common/groundDetail';
import { compactMesh } from '../props/common/compact';
import { bakeInstances, cullBeyond, cullByRange } from '../props/common/sectors';
import { weldSteps } from '../props/common/simplify';
import { treeClipped, treeRound } from '../props/common/trees';
import { tintVertexColors } from '../variants/weather';
import { hintSteps, installShortcutCorridor, installShortcutHints } from '../shortcutHints';
import { addCrotte, type CrotteSpot } from '../props/common/crotte';
import { runSteps, type Steps } from '../../core/steps';

/** Crotte géante signature : pelouse de la Citadelle, face au virage. */
const CROTTE: CrotteSpot = { x: -409, y: 0, z: -179, face: [-347, -191], size: 15 };

export const meta = cityMeta('lille');

/** Arc de cercle échantillonné (à factoriser avec testTrack.ts). */
function arc(cx: number, cz: number, r: number, a0: number, a1: number, n: number, y = 0): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    out.push([cx + r * Math.cos(a), y, cz + r * Math.sin(a)]);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Tracé
// ---------------------------------------------------------------------------

export const ROAD_HALF_WIDTH = 9;
export const WALL_HALF_WIDTH = 13;

/** Centre de la Grand-Place (boucle) et de la colonne de la Déesse. */
const GRAND_PLACE = { x: 60, z: -40, r: 40 };
const DEESSE = new THREE.Vector3(42, 0, -40);
const BOURSE = new THREE.Vector3(0, 0, -80);
const PORTE_DE_PARIS = { x: -150, z: 168, r: 36 };
const BEFFROI = new THREE.Vector3(-140, 0, 66);
const OPERA = new THREE.Vector3(150, 0, -28);
const CCI = new THREE.Vector3(150, 0, -88);
/** v2 — « petit centre » : pied de façade de l'immeuble Art déco, rive sud de la Grand-Place (face au nord). */
const CENTRE = new THREE.Vector3(61, 0, 16);

export const LILLE_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  // Grand-Place : ligne de départ (cap est) puis demi-tour à gauche autour de la Déesse
  [0, 0, 0],
  [30, 0, 0],
  ...arc(GRAND_PLACE.x, GRAND_PLACE.z, GRAND_PLACE.r, 90, -90, 6),
  // Vieille Bourse (cap ouest, traversée de la cour)
  [28, 0, -80],
  [0, 0, -80],
  [-28, 0, -80],
  // Vieux-Lille pavé : chicanes vers le nord-ouest
  [-56, 0, -90],
  [-72, 0, -116],
  [-68, 0, -146],
  [-80, 0, -174],
  [-106, 0, -192],
  [-138, 0, -200],
  // Citadelle, côté nord : zigzag autour des bastions (raccourci par les douves)
  [-182, 0, -214.5],
  [-225, 0, -192],
  [-268, 0, -214.5],
  [-311, 0, -192],
  [-350, 0, -190],
  // Glacis ouest en montée (remparts), puis descente
  [-372, 0, -178],
  [-388, 1, -150],
  [-392, 3, -115],
  [-388, 3, -85],
  [-372, 1.5, -58],
  // Côté sud de la Citadelle (cap est) puis boulevard Vauban vers le sud
  [-340, 0, -44],
  [-300, 0, -38],
  [-260, 0, -28],
  [-225, 0, -2],
  [-206, 0, 35],
  [-196, 0, 80],
  [-190, 0, 128],
  // Rond-point de la Porte de Paris (½ tour par le sud)
  ...arc(PORTE_DE_PARIS.x, PORTE_DE_PARIS.z, PORTE_DE_PARIS.r, 180, 0, 6),
  // Ligne droite du Beffroi (cap nord) puis virage à droite vers la Grand-Place
  [-110, 0, 125],
  [-100, 0, 85],
  [-90, 0, 45],
  [-66, 0, 10],
  [-32, 0, 0],
];

/** M3 — Surface pavée du Vieux-Lille (à déplacer dans physics/tuning.ts : SURFACE_GRIP_COBBLES…). */
export const COBBLE_GRIP = 0.8;
export const COBBLE_SPEED_MULT = 0.95;

/** Corde du raccourci des douves (points monde XZ, sur la ligne moyenne des bastions). */
export const SHORTCUT_CHORD = { from: [-165, -204] as const, to: [-330, -202] as const };

/**
 * Raccourci « Par les douves » (retour PO) : chemin de halage étroit (6 m) qui quitte le côté nord à
 * gauche, longe les douves au pied du bastion nord-ouest de la Citadelle et rejoint le glacis ouest
 * (saute le tremplin des remparts). Surface 'dirt' (vmax ×0.88, grip ×0.8).
 * Abscisses (m) des embouchures sur la ligne centrale ; angles/rayon autour du centre de la Citadelle.
 */
export const MOAT_SHORTCUT = {
  sIn: 620,
  sOut: 850,
  /** Latéral (gauche) des embouchures puis des points d'approche à 20 m. */
  mouthLat: -8,
  approachLat: -14,
  ringAngles: [218, 202],
  ringRadius: 56,
  halfWidth: 3,
  grip: 0.8,
  speedMult: 0.88,
  /**
   * Retour PO (turbos dans les passages secrets peu rentables, docs/SHORTCUTS.md) : pads de boost sur le
   * chemin de halage (u = abscisse le long du tracé depuis l'embouchure d'entrée), en sortie du pied du
   * bastion, dans la ligne droite vers le glacis. Un 2e pad (u = 28) portait le gain à 1,8 s : écarté.
   */
  pads: [{ u0: 92 }],
} as const;

// Pré-échantillonnage pour exprimer les éléments de gameplay par des repères monde.
const pre = new TrackSpline(LILLE_POINTS, ROAD_HALF_WIDTH, WALL_HALF_WIDTH);
const _probe = new THREE.Vector3();
const tAt = (x: number, z: number): number => Math.round(pre.project(_probe.set(x, 0, z)).t * 10000) / 10000;

/** Le parc de la Citadelle le long de la piste : de la fin des maisons du Vieux-Lille au boulevard Vauban. */
const PARK_RANGE = [tAt(-176, -213), tAt(-213, 16)] as const;

/** Paramètres t des éléments de gameplay (exportés pour les tests). */
export const LILLE_LAYOUT = {
  /** Remparts de la Citadelle (petit, 11) ; boulevard avant le Beffroi (grand, 16). */
  ramps: [
    { t: tAt(-392, -122), launchUp: RAMP_LAUNCH_UP_SMALL, height: 1.4 },
    { t: tAt(-108, 116), launchUp: RAMP_LAUNCH_UP_BIG, height: 1.8 },
  ],
  pads: [
    { t: tAt(48, -80), lateral: 0 },
    { t: tAt(-362, -52), lateral: -3 },
    { t: tAt(-222, 2), lateral: 3 },
  ],
  itemRows: [
    { t: tAt(0, -80), count: 5 },
    { t: tAt(-318, -41), count: 4 },
    { t: tAt(-197, 72), count: 4 },
  ],
  /** Zone pavée (glissante) : de la sortie de la Bourse à l'entrée de la Citadelle. */
  cobbles: [{ t0: tAt(-32, -81), t1: tAt(-150, -204) }],
  /** Raccourci des douves : portion contournée par la corde. */
  shortcut: { t0: tAt(SHORTCUT_CHORD.from[0], SHORTCUT_CHORD.from[1]), t1: tAt(SHORTCUT_CHORD.to[0], SHORTCUT_CHORD.to[1]) },
  /** 13 portes : une à chaque séquence ; aucune ne peut être sautée (murs continus). */
  checkpoints: [
    0,
    tAt(100, -40),
    tAt(0, -80),
    tAt(-72, -130),
    tAt(-110, -194),
    tAt(-225, -192),
    tAt(-311, -192),
    tAt(-392, -112),
    tAt(-320, -42),
    tAt(-206, 35),
    tAt(-186, 168),
    tAt(-150, 204),
    tAt(-98, 80),
  ],
} as const;

// ---------------------------------------------------------------------------
// Création
// ---------------------------------------------------------------------------

/** Lille, avec les données de la braderie quand c'est la variante construite (tests). */
export type LilleTrack = BuiltTrack & { braderie?: BraderieInfo };

/** Braderie : grand soleil de fin d'été. */
const SUNNY = {
  skyColor: 0x86c5ee,
  fogColor: 0xdcebf2,
  fogNear: 200,
  fogFar: 800,
  light: { sunColor: 0xfff0cf, sunIntensity: 2.9, hemiSky: 0xd8ecfb, hemiGround: 0xa98a6a, hemiIntensity: 1.45 },
};

export function* trackSteps(opts?: TrackCreateOptions): Steps<LilleTrack> {
  const fete = opts?.variant === 'braderie';
  const track: LilleTrack = buildTrack({
    name: fete ? 'Lille — Grande Braderie' : 'Lille — Pavés du Nord',
    controlPoints: LILLE_POINTS,
    roadHalfWidth: ROAD_HALF_WIDTH,
    wallHalfWidth: WALL_HALF_WIDTH,
    ramps: LILLE_LAYOUT.ramps.map((r) => ({ t: r.t, lateral: 0, halfWidth: 4.5, length: 6, height: r.height, launchUp: r.launchUp })),
    boostPads: LILLE_LAYOUT.pads.map((p) => ({ t: p.t, lateral: p.lateral, length: 8, halfWidth: 2 })),
    itemBoxRows: LILLE_LAYOUT.itemRows.map((r) => ({ ...r })),
    checkpoints: [...LILLE_LAYOUT.checkpoints],
    // v2 : ciel du Nord bas et nuageux, lumière douce et chaude sur la brique (docs/research-cities-3.md §C)
    environment: fete ? SUNNY : {
      skyColor: 0xb9c4cf,
      fogColor: 0xcfd4d8,
      fogNear: 160,
      fogFar: 700,
      light: { sunColor: 0xffe7cc, sunIntensity: 2.0, hemiSky: 0xdde3ea, hemiGround: 0x8f6a55, hemiIntensity: 1.5 },
    },
    palette: {
      asphalt: 0x55575c,
      roadLine: LILLE.stone,
      curbA: LILLE.brick,
      curbB: LILLE.stone,
      offroad: 0xa89c8a, // trottoirs de grès gris-beige (centre ancien)
      grass: LILLE.pave,
      wallColors: [LILLE.brick, LILLE.brick, LILLE.stone],
      wallTop: LILLE.stone,
      rampA: LILLE.gold,
      rampB: LILLE.slate,
      rampSide: 0x3a3e45,
    },
  });
  yield;
  installCobbles(track);
  const moatPath = lilleMoatPath(track);
  const ville = yield* addDecor(track, moatPath, fete);
  addLilleDetails(track);
  const L = track.length;
  const corridor = installShortcutCorridor(track, {
    path: moatPath,
    halfWidth: MOAT_SHORTCUT.halfWidth,
    entryT: MOAT_SHORTCUT.sIn / L,
    exitT: MOAT_SHORTCUT.sOut / L,
    surface: 'dirt',
    grip: MOAT_SHORTCUT.grip,
    speedMult: MOAT_SHORTCUT.speedMult,
    pads: MOAT_SHORTCUT.pads.map((p) => ({ ...p })),
  });
  yield;
  const hints = yield* hintSteps(track, {
    entryT: MOAT_SHORTCUT.sIn / L,
    exitT: MOAT_SHORTCUT.sOut / L,
    side: 'left',
    entryLateral: -MOAT_SHORTCUT.mouthLat,
    pathPoints: moatPath,
    theme: 'lille',
    corridor,
    dirtWidth: 2 * MOAT_SHORTCUT.halfWidth,
    pathColors: [0x9a8466, 0x8c775a],
  });
  installShortcutHints(track, [hints]);
  yield* finishMeshes(track);
  if (fete) {
    track.variant = 'braderie';
    const S = LILLE_LAYOUT.cobbles[0];
    track.braderie = yield* addBraderie(
      track,
      ville,
      { court: tAt(0, -80) * L, bourse: S.t0 * L, cobblesEnd: S.t1 * L, parkStart: PARK_RANGE[0] * L, parkEnd: PARK_RANGE[1] * L, vauban0: tAt(-216, 12) * L, vauban1: tAt(-189, 134) * L },
      MOAT_SHORTCUT,
      LILLE_LAYOUT.ramps[1].t * L,
    );
    const clouds = track.root.getObjectByName('lille:clouds') as THREE.Mesh;
    tintVertexColors(clouds, [1.25, 1.22, 1.18]);
    (clouds.material as THREE.MeshToonMaterial).emissive.setHex(0x9fb0c0);
  }
  addCrotte(track.root, CROTTE);
  return track;
}

export function createTrack(opts?: TrackCreateOptions): LilleTrack {
  return runSteps(trackSteps(opts));
}

/** Axe du raccourci des douves (points tous les ~4 m ; y = route aux embouchures, niveau des douves ailleurs). */
export function lilleMoatPath(track: BuiltTrack): THREE.Vector3[] {
  const sp = track.spline;
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const at = (s: number, lat: number): THREE.Vector3 => {
    sp.frameAt(s, p, t, r);
    return p.clone().addScaledVector(r, lat);
  };
  const ring = (deg: number): THREE.Vector3 => {
    const a = (deg * Math.PI) / 180;
    return new THREE.Vector3(CITADEL.x + MOAT_SHORTCUT.ringRadius * Math.cos(a), 0, CITADEL.z + MOAT_SHORTCUT.ringRadius * Math.sin(a));
  };
  const M = MOAT_SHORTCUT;
  const ctrl = [at(M.sIn, M.mouthLat), at(M.sIn + 20, M.approachLat), ...M.ringAngles.map(ring), at(M.sOut - 20, M.approachLat), at(M.sOut, M.mouthLat)];
  const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal');
  const pts = curve.getSpacedPoints(Math.ceil(curve.getLength() / 4));
  for (const q of pts) {
    const inBand = Math.abs(sp.lateralOf(q.x, q.z)) <= track.wallHalfWidth;
    q.y = inBand ? sp.terrainHeight(q.x, q.z) : Math.max(sp.terrainHeight(q.x, q.z), 0.03);
  }
  return pts;
}

/** Vrai si t ∈ [t0, t1] (zones non bouclées). */
function inZones(t: number, zones: ReadonlyArray<{ t0: number; t1: number }>): boolean {
  for (let i = 0; i < zones.length; i++) if (t >= zones[i].t0 && t <= zones[i].t1) return true;
  return false;
}

/**
 * Enveloppe `sampleGround` : la route du Vieux-Lille devient 'cobbles' (grip/vmax réduits).
 * Sans allocation : l'objet GroundHit du TrackSpline est réutilisé et ses modulateurs remis à 1.
 * (À factoriser dans TrackBuilder : `surfaceZones: { t0, t1, surface, grip, speedMult }[]`.)
 */
function installCobbles(track: BuiltTrack): void {
  const spline = track.spline;
  const probe = new THREE.Vector3();
  const zones = LILLE_LAYOUT.cobbles;
  track.sampleGround = (x: number, z: number): GroundHit | null => {
    const hit = spline.sampleGround(x, z);
    if (!hit) return null;
    // grip/speedMult déjà réécrits par TrackSpline.sampleGround (bonus de dévers) : on les module (×).
    if (hit.surface === 'road' && inZones(spline.project(probe.set(x, 0, z)).t, zones)) {
      hit.surface = 'cobbles';
      hit.grip = (hit.grip ?? 1) * COBBLE_GRIP;
      hit.speedMult = (hit.speedMult ?? 1) * COBBLE_SPEED_MULT;
    }
    return hit;
  };
}

/**
 * v2 — Bas-côtés engazonnés du parc de la Citadelle (le bas-côté par défaut est un trottoir de grès) :
 * bandes vertes posées sur l'offroad entre la fin des maisons du Vieux-Lille et le boulevard Vauban, interrompues aux embouchures du raccourci des douves. Purement visuel (surface inchangée).
 */
function addParkVerges(track: BuiltTrack, batch: GeometryBatch): void {
  const spline = track.spline;
  const L = track.length;
  const s0 = PARK_RANGE[0] * L;
  const s1 = PARK_RANGE[1] * L;
  const R = track.roadHalfWidth;
  const W = track.wallHalfWidth;
  const step = 2;
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const t0 = new THREE.Vector3();
  const t1 = new THREE.Vector3();
  const r0 = new THREE.Vector3();
  const r1 = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const c = new THREE.Color(SOL.pelouse);
  const nearMouth = (s: number): boolean =>
    (s > MOAT_SHORTCUT.sIn - 12 && s < MOAT_SHORTCUT.sIn + 28) || (s > MOAT_SHORTCUT.sOut - 28 && s < MOAT_SHORTCUT.sOut + 12);
  const P = (p: THREE.Vector3, r: THREE.Vector3, lat: number): THREE.Vector3 => {
    const x = p.x + r.x * lat;
    const z = p.z + r.z * lat;
    return new THREE.Vector3(x, spline.terrainHeight(x, z) + 0.025, z);
  };
  for (let s = s0; s < s1; s += step) {
    spline.frameAt(s, p0, t0, r0);
    spline.frameAt(s + step, p1, t1, r1);
    for (const side of [-1, 1]) {
      if (side < 0 && nearMouth(s)) continue;
      const la = side * (R + 0.02);
      const lb = side * (W - 0.02);
      batch.quad(P(p0, r0, la), P(p1, r1, la), P(p1, r1, lb), P(p0, r0, lb), c, up);
    }
  }
}

// ---------------------------------------------------------------------------
// Décor
// ---------------------------------------------------------------------------

/** v2 — Statistiques du bâti (tests) : nombre de maisons par quartier au dernier `createTrack()`. */
export const LILLE_HOUSE_STATS: { styles: Record<'grandplace' | 'rang' | 'vieux' | 'brique', number> } = {
  styles: { grandplace: 0, rang: 0, vieux: 0, brique: 0 },
};

const EXCLUSIONS: Exclusion[] = [
  { kind: 'rect', x0: BOURSE.x - BOURSE_HALF_X - 2, x1: BOURSE.x + BOURSE_HALF_X + 2, z0: BOURSE.z - BOURSE_HALF_Z - 2, z1: BOURSE.z + BOURSE_HALF_Z + 2 },
  { kind: 'rect', x0: -14, x1: 62, z0: -66, z1: -14 },
  { kind: 'circle', x: GRAND_PLACE.x, z: GRAND_PLACE.z, r: 28 },
  { kind: 'rect', x0: 134, x1: 166, z0: -46, z1: -10 },
  { kind: 'rect', x0: 134, x1: 166, z0: -104, z1: -70 },
  { kind: 'rect', x0: -152, x1: -126, z0: 34, z1: 76 },
  { kind: 'circle', x: PORTE_DE_PARIS.x, z: PORTE_DE_PARIS.z, r: 24 },
  // v2 : immeuble Art déco + Grand'Garde (rive sud de la Grand-Place)
  { kind: 'rect', x0: CENTRE.x - 33, x1: CENTRE.x + 14, z0: CENTRE.z - 4, z1: CENTRE.z + CENTRE_DEPTH + 4 },
];

function* addDecor(track: BuiltTrack, moatPath: THREE.Vector3[], fete = false): Steps<LilleVille> {
  const spline = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;
  const kit = new PropKit();
  const h = (x: number, z: number): number => spline.terrainHeight(x, z);
  yield;
  const ville = new LilleVille(track, kit, moatPath, mulberry32(1667), fete);
  yield;
  yield* ville.buildGround();
  addParkVerges(track, ville.ground);

  // Grand-Place : dallage (rectangle + disque) au niveau de la route, colonne de la Déesse.
  {
    const f = kit.frame(0, 0, 0);
    const slab = (x0: number, x1: number, y: number, color: number): void => {
      const c = new THREE.Color(color);
      const P = (x: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
      ville.ground.quad(P(x0, -66), P(x1, -66), P(x1, -14), P(x0, -14), c, new THREE.Vector3(0, 1, 0));
    };
    slab(-26, 60, 0.012, LILLE.pave);
    const disc = new THREE.CircleGeometry(26.3, 24).rotateX(-Math.PI / 2);
    ville.ground.add(disc, new THREE.Matrix4().makeTranslation(GRAND_PLACE.x, 0.01, GRAND_PLACE.z), LILLE.pave);
    disc.dispose();
    // bandes de dallage plus sombres (lecture de la place)
    for (let k = 0; k < 6; k++) slab(-14 + k * 13, -12.5 + k * 13, 0.035, LILLE.paveDark);
    addDeesse(kit, kit.child(f, DEESSE.x, 0, DEESSE.z));
  }
  yield;

  addVieilleBourse(kit, kit.frame(BOURSE.x, h(BOURSE.x, BOURSE.z), BOURSE.z));
  // Opéra et CCI : façades tournées vers l'ouest (la Grand-Place).
  addOpera(kit, kit.frame(OPERA.x, h(OPERA.x, OPERA.z), OPERA.z, -Math.PI / 2));
  yield;
  addCci(kit, kit.frame(CCI.x, h(CCI.x, CCI.z), CCI.z, -Math.PI / 2));
  // Beffroi : corps de l'hôtel de ville vers le nord (−Z monde).
  addBeffroi(kit, kit.frame(BEFFROI.x, h(BEFFROI.x, BEFFROI.z), BEFFROI.z, -Math.PI / 2));
  addPorteDeParis(kit, kit.frame(PORTE_DE_PARIS.x, 0, PORTE_DE_PARIS.z), PORTE_DE_PARIS.r - WALL_HALF_WIDTH - 0.6);
  // v2 : petit centre de la Grand-Place (façade tournée vers le nord, la ligne droite de départ)
  addGrandPlaceCentre(kit, kit.frame(CENTRE.x, h(CENTRE.x, CENTRE.z), CENTRE.z, Math.PI));
  ville.rect(-28, -68, 62, -12);
  ville.rect(30, -70, 92, -10);
  ville.rect(BOURSE.x - BOURSE_HALF_X - 1, BOURSE.z - BOURSE_HALF_Z - 1, BOURSE.x + BOURSE_HALF_X + 1, BOURSE.z + BOURSE_HALF_Z + 1, true);
  ville.rect(133, -44, 164, -12, true);
  ville.rect(138, -102, 162, -74, true);
  ville.rect(-152, 34, -127, 76, true);
  ville.rect(CENTRE.x - 33, CENTRE.z - 1, CENTRE.x + 14, CENTRE.z + CENTRE_DEPTH + 1, true);
  ville.occ.markDisk(PORTE_DE_PARIS.x, PORTE_DE_PARIS.z, 26);

  // Portique de départ (x = droite, z = −tangente : face aux karts qui arrivent).
  {
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    spline.frameAt(0, p, t, r);
    const zAxis = t.clone().multiplyScalar(-1);
    const f = new THREE.Matrix4().makeBasis(r, new THREE.Vector3(0, 1, 0), zAxis).setPosition(p);
    addStartGantry(kit, f, track.wallHalfWidth + 0.9);
  }

  // Estaminets du boulevard Vauban, dans l'alignement des maisons
  const vauban0 = tAt(-216, 12);
  const vauban1 = tAt(-189, 134);
  ville.estaminets([[vauban0 * L + 34, W + 12.7], [vauban0 * L + 88, -(W + 12.7)]]);
  const inns: Exclusion[] = [[34, 1], [88, -1]].map(([ds, side]) => {
    const p = new THREE.Vector3();
    const r = new THREE.Vector3();
    spline.frameAt(vauban0 * L + ds, p, new THREE.Vector3(), r);
    return { kind: 'circle', x: p.x + r.x * side * (W + 12.7), z: p.z + r.z * side * (W + 12.7), r: 2.6 };
  });

  // v2 — Bâti flamand par quartier, fusionné : Grand-Place (pignons à redents et à volutes, commerces),
  // place du Théâtre (rang uniforme type Beauregard), abords de la Bourse, Vieux-Lille (maisons étroites
  // pastel / brique, boutiques), ligne du Beffroi (maisons de brique). v3 : quai du Vieux-Lille jusqu'au
  // parc, boulevard Vauban (façades en retrait, arbres et terrasses devant), tour de la Porte de Paris.
  const cob = LILLE_LAYOUT.cobbles[0];
  {
    const batch = new GeometryBatch();
    const rows: Array<{ foot: ReadonlyArray<readonly [number, number]>; top: number }> = [];
    for (const k of Object.keys(LILLE_HOUSE_STATS.styles) as Array<keyof typeof LILLE_HOUSE_STATS.styles>) LILLE_HOUSE_STATS.styles[k] = 0;
    yield;
    // braderie : façades reculées, la place des étals et des tas de moules
    const back = fete ? BRADERIE_SETBACK : 0;
    addLilleHouses(
      batch,
      spline,
      [
        { t0: 0.93, t1: 0.035, sides: [-1, 1], hMin: 12, hMax: 17, gap: 0.2, style: 'grandplace', setback: back },
        { t0: 0.035, t1: 0.14, sides: [1], hMin: 12, hMax: 12, gap: 0, style: 'rang', setback: back },
        { t0: 0.12, t1: cob.t0, sides: [-1, 1], hMin: 11, hMax: 15, gap: 0.2, style: 'grandplace', setback: back },
        { t0: cob.t0, t1: cob.t1, sides: [-1, 1], hMin: 9, hMax: 13, gap: 0.1, style: 'vieux', setback: back },
        { t0: 0.84, t1: 0.93, sides: [-1, 1], hMin: 9, hMax: 13, gap: 0.6, style: 'brique', setback: back },
        { t0: cob.t1, t1: PARK_RANGE[0], sides: [-1, 1], hMin: 9, hMax: 12, gap: 0.1, style: 'vieux', setback: back },
        { t0: vauban0, t1: vauban1, sides: [-1, 1], hMin: 10, hMax: 14, gap: 0.05, style: 'brique', setback: 8 },
        { t0: vauban1, t1: 0.84, sides: [1], hMin: 10, hMax: 14, gap: 0.05, style: 'brique', setback: fete ? BRADERIE_SETBACK : 2.4 },
      ],
      [...EXCLUSIONS, ...inns],
      1667,
      LILLE_HOUSE_STATS,
      (foot, top) => {
        ville.reserve(foot, true);
        rows.push({ foot, top });
      },
    );
    yield;
    ville.gables(rows);
    const houses = new THREE.Mesh(batch.build(), track.materials.structure);
    houses.name = 'houses';
    houses.castShadow = true;
    houses.receiveShadow = true;
    houses.userData.bankAware = true; // jamais entre les murs : rien à draper sur les virages relevés
    track.decor.add(houses);
  }
  yield;

  // Parc de la Citadelle, quartiers, braderie et passants
  ville.park();
  yield;
  ville.landmarks();
  ville.braderie();
  ville.life((x, z) => tAt(x, z) * L, LILLE_LAYOUT.ramps.map((r) => r.t * L));
  for (const [x, z] of [[-60, -96], [-71, -132], [-74, -164], [-98, -188], [-132, -199]] as const) ville.bunting(tAt(x, z) * L);
  yield* ville.fill();
  {
    // alignements du boulevard Vauban
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    for (let s = vauban0 * L + 4; s < vauban1 * L; s += 11) {
      spline.frameAt(s, p, t, r);
      for (const side of [-1, 1]) {
        const x = p.x + r.x * side * (W + 2.9);
        const z = p.z + r.z * side * (W + 2.9);
        ville.spots.clipped.push([new THREE.Vector3(x, h(x, z), z), 0.95]);
      }
    }
  }

  const propsGeo = kit.build();
  yield;
  dropUndersides(propsGeo, h);
  yield;
  const props = new THREE.Mesh(propsGeo, track.materials.structure);
  props.name = 'props';
  props.castShadow = true;
  props.receiveShadow = true;
  track.decor.add(props);
  kit.dispose();

  for (const [name, geo, spots, seed] of [['trees', treeRound(), ville.spots.round, 77], ['treesClipped', treeClipped(), ville.spots.clipped, 78]] as const)
    addTrees(track.decor, track.materials.structure, geo, spots, seed, name);

  addLamps(
    track.decor,
    track.materials.structure,
    spline,
    [
      [0.93, 0.16],
      [cob.t0, PARK_RANGE[0]],
      [vauban0, 0.92],
    ],
    16,
    EXCLUSIONS.slice(0, 2),
  );

  // Sols texturés : route (bitume, pavés du Nord), trottoirs, rues et pelouses
  const det = createGroundDetail();
  {
    const g = ville.ground.build();
    yield* weldSteps(g, 40);
    const m = new THREE.Mesh(g, track.materials.terrain);
    m.name = 'lilleGround';
    m.receiveShadow = true;
    track.decor.add(m);
    yield;
    det.applyByColor(m, groundKind);
  }
  yield* dressTerrain(track, det);

  {
    const town = ville.blocks.build('ville');
    town.userData.bankAware = true;
    track.decor.add(town);
    const sky = ville.skyline();
    yield;
    if (sky) track.decor.add(sky);
    const wheel = ville.wheel(track.materials.structure);
    track.decor.add(cullBeyond(wheel, WHEEL.x, WHEEL.z, 235));
    const boat = ville.barge(track.materials.structure);
    track.decor.add(cullBeyond(boat.mesh, CITADEL.x, CITADEL.z, 235));
    track.addUpdater((_dt, time) => {
      wheel.rotation.z = time * 0.12;
      boat.update(time);
    });
    // foules : dessinées à l'approche de leur quartier (centre x, z et portée)
    for (const [name, x, z, reach] of [['place', 30, -28, 330], ['vieux', -86, -148, 270], ['vauban', -150, 112, 310], ['parc', -290, -110, 290]] as const) {
      const c = ville.crowds[name].build(`passants:${name}`);
      track.decor.add(cullBeyond(c.mesh, x, z, reach));
      track.addUpdater((_dt, time) => c.update(time));
    }
  }
  yield;

  {
    let cx = 0;
    let cz = 0;
    for (let i = 0; i < spline.n; i++) {
      cx += spline.px[i];
      cz += spline.pz[i];
    }
    addLilleClouds(track.decor, cx / spline.n, cz / spline.n, 5962).userData.bankAware = true;
  }
  return ville;
}

/**
 * Maillage `terrain` de TrackBuilder : talus et nappe unie retirés (remplacés par les sols de la ville), chaussée du
 * Vieux-Lille teintée en grès, motifs de bitume, de pavés et de dalles.
 */
function* dressTerrain(track: BuiltTrack, det: ReturnType<typeof createGroundDetail>): Steps<void> {
  const terrain = track.root.getObjectByName('terrain') as THREE.Mesh;
  yield;
  const spline = track.spline;
  const L = track.length;
  const zones = LILLE_LAYOUT.cobbles;
  const coords = yield* coordSteps(terrain.geometry, spline);
  const col = terrain.geometry.getAttribute('color') as THREE.BufferAttribute;
  const c = new THREE.Color();
  const sett = new THREE.Color(0x958c80);
  const keep: number[] = [];
  for (let k = 0; k < coords.lat.length; k++) {
    if (c.fromBufferAttribute(col, k * 3).getHex() === LILLE.pave) continue;
    keep.push(k * 3);
    if (Math.abs(coords.lat[k]) < track.roadHalfWidth - 1.2 && inZones(coords.s[k] / L, zones)) for (let v = 0; v < 3; v++) col.setXYZ(k * 3 + v, sett.r, sett.g, sett.b);
  }
  yield;
  keepTriangles(terrain.geometry, keep);
  yield* weldSteps(terrain.geometry, 24, 0.009); // joints cachés par la sous-couche (cf. LilleVille.underlay)
  yield;
  det.applyTrack(terrain, spline, (s) => (inZones(s / L, zones) ? 'sett' : 'asphalt'), () => 'slab');
  yield;
}

/**
 * Dernière passe de rendu (le raccourci retouche les murs avant) : murs soudés, puis tout ce qui partage un matériau
 * et se voit de partout est réuni — décor, réverbères et arbres avec les murs, sols de la ville avec la chaussée. Les
 * gros maillages sont triés par cases (seule la partie visible est dessinée, image et ombres), puis compactés.
 */
function* finishMeshes(track: BuiltTrack): Steps<void> {
  const mesh = (name: string): THREE.Mesh => track.root.getObjectByName(name) as THREE.Mesh;
  const walls = mesh('structures');
  yield* weldSteps(walls.geometry, 24, 0.01); // 1 cm à 13 m de la caméra : moins d'un pixel
  yield;
  bakeInstances(walls, [mesh('lamps') as THREE.InstancedMesh, mesh('treesClipped') as THREE.InstancedMesh, mesh('trees') as THREE.InstancedMesh]);
  absorb(walls, mesh('props'));
  yield;
  absorb(mesh('terrain'), mesh('lilleGround'));
  yield;
  for (const name of ['structures', 'houses', 'terrain', 'ville', 'lille:details:props']) {
    const [m, ...twins] = cullByRange(mesh(name), 28, name !== 'lille:details:props');
    yield;
    compactMesh(m, ...twins);
    yield;
  }
}

/** Verse la géométrie de `from` dans `into` (mêmes attributs, même matériau) et retire `from`. */
function absorb(into: THREE.Mesh, from: THREE.Mesh): void {
  const g = mergeGeometries([into.geometry, from.geometry], false);
  if (!g) throw new Error(`Lille : maillages ${into.name} et ${from.name} incompatibles`);
  into.geometry.dispose();
  from.geometry.dispose();
  into.geometry = g;
  from.removeFromParent();
}
