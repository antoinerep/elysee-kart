/**
 * Monistrol-sur-Loire — « Sentiers du Bilhard » v2 (retour PO : circuit pavé, relief, gorges).
 *
 * Course « vieille ville + gorges » sur ≈ 37 m de dénivelé : départ en haut du bourg (place de la
 * Victoire) → descente rapide en lacets doux dans les ruelles pavées → plongée sous-bois → gorges du
 * Bilhard (route pavée encaissée entre falaises de granit, ruisseau, ponts de pierre en dos-d'âne,
 * cascades, vasques, brume) → vol plané au-dessus de la Marmite de Géants → remontée raide par les
 * prés → cour du Château des Évêques (sommet) → place. Pas de pont sur la Loire, pas d'épingles du
 * Velay (corrections PO).
 *
 * Tracé et zones : `src/track/props/monistrol/layout.ts`. Relief : `terrain.ts` (remplace le sol plat
 * de TrackBuilder). Décor : `src/track/props/monistrol/`. Chaussée : 'cobbles' (pavés, grip 0.92)
 * dans le centre ancien seulement (MONISTROL_COBBLE_RANGE : château → place → haut des ruelles),
 * 'road' (bitume, route normale) partout ailleurs ; seuls le lit du raccourci et la Marmite sont 'water'.
 */
import * as THREE from 'three';
import { BURLE_ENVIRONMENT, BURLE_PALETTE, addBurle, prepareBurle, type BurleInfo } from '../props/monistrol/burle';
import { lightenMeshes } from '../props/common/compact';
import type { GroundHit, TrackCreateOptions, TrackData } from '../../core/types';
import { cityMeta } from '../cityMeta';
import { buildTrack, mulberry32, GeometryBatch, type BuiltTrack, type TrackSpline } from '../TrackBuilder';
import {
  BRIDGE_RAMP_INDICES,
  MARMITE_COINS_RISKY,
  MARMITE_COINS_SAFE,
  MARMITE_OFFSET,
  MARMITE_RADIUS,
  MARMITE_RAMP_INDEX,
  MARMITE_RINGS,
  MONISTROL_CHECKPOINTS,
  MONISTROL_ITEM_ROWS,
  MONISTROL_PADS,
  MONISTROL_POINTS,
  MONISTROL_RAMPS,
  MONISTROL_ZONES,
  ROAD_HALF_WIDTH,
  SURF_ASPHALT,
  SURF_PAVED,
  SURF_STREAMBED,
  WALL_HALF_WIDTH,
  isCobbleT,
} from '../props/monistrol/layout';
import type { DecorCtx, MonistrolLayout } from '../props/monistrol/shared';
import { addGroundOverlay } from '../props/monistrol/ground';
import { addGorge } from '../props/monistrol/gorge';
import { addFlightZone } from '../props/monistrol/flight';
import { addChateau } from '../props/monistrol/chateau';
import { addTown } from '../props/monistrol/town';
import { addCountryside } from '../props/monistrol/countryside';
import { addMonistrolDetails } from '../props/monistrol/details';
import { addTerrain, createTerrainHeight } from '../props/monistrol/terrain';
import { STREAM_SHORTCUT, computeStream, monistrolStreamPath } from '../props/monistrol/stream';
import { PAL, PRIM, put } from '../props/monistrol/shared';
import { addConscrits, prepareConscrits, CONSCRITS_ENVIRONMENT, CONSCRITS_SETBACK, type ConscritsInfo } from '../props/monistrol/conscrits';
import { hintSteps, installShortcutCorridor, installShortcutHints } from '../shortcutHints';
import { addCrotte, type CrotteSpot } from '../props/common/crotte';
import { runSteps, type Steps } from '../../core/steps';

/** Crotte géante signature : dans le pré aux vaches, avant le château. */
const CROTTE: CrotteSpot = { x: -193, y: 34.2, z: -118, face: [-209, -182], size: 15, light: true };

export * from '../props/monistrol/layout';
export { STREAM_SHORTCUT, monistrolStreamPath } from '../props/monistrol/stream';

/** Multiplicateur du dévers automatique (TRACK_BANK_AUTO_FACTOR) propre à Monistrol. */
export const MONISTROL_BANK_FACTOR = 1.7;

export const meta = cityMeta('monistrol');

/** Monistrol, avec les données de la fête quand c'est la variante construite (tests). */
export type MonistrolTrack = BuiltTrack & { conscrits?: ConscritsInfo; burle?: BurleInfo };

/** Résout les positions de gameplay/décor (abscisses) sur la spline. */
export function resolveLayout(spline: TrackSpline): MonistrolLayout {
  const L = spline.length;
  const rampS = MONISTROL_RAMPS.map((r) => r.t * L);
  const big = MONISTROL_RAMPS[MARMITE_RAMP_INDEX];
  const marmiteS = big.t * L + big.length + MARMITE_OFFSET;
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  spline.frameAt(marmiteS, p, t, r);
  const marmite = p.clone();
  // Côté intérieur du méandre : latéral du milieu de la corde par rapport au point médian.
  const s0 = STREAM_SHORTCUT.sIn;
  const s1 = STREAM_SHORTCUT.sOut;
  const sm = (s0 + s1) / 2;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  spline.frameAt(s0, a, t, r);
  spline.frameAt(s1, b, t, r);
  spline.frameAt(sm, p, t, r);
  const mid = a.add(b).multiplyScalar(0.5).sub(p);
  const shortcutSide = mid.x * r.x + mid.z * r.z >= 0 ? 1 : -1;
  return {
    L,
    bridgeS: BRIDGE_RAMP_INDICES.map((i) => MONISTROL_RAMPS[i].t * L + MONISTROL_RAMPS[i].length / 2),
    shortcutSide,
    shortcutS0: s0,
    shortcutS1: s1,
    marmiteS,
    marmite,
    rampS,
    padS: MONISTROL_PADS.map((pd) => pd.t * L),
    gorgeS0: MONISTROL_ZONES.gorge[0] * L,
    gorgeS1: MONISTROL_ZONES.gorge[1] * L,
    chateauS: MONISTROL_ZONES.chateau * L,
  };
}

/** Fonction de hauteur du relief du circuit (tests, outils) : même calcul que le décor. */
export function monistrolTerrainHeight(spline: TrackSpline): (x: number, z: number) => number {
  const lay = resolveLayout(spline);
  return createTerrainHeight(spline, computeStream(spline, lay), monistrolStreamPath(spline));
}

/**
 * Enveloppe de `sampleGround` : surfaces locales du circuit.
 * Ordre : tremplin/pad (inchangés) > bas-côtés et talus (inchangés) > Marmite ('water') > pavés du
 * centre ancien ('cobbles') > bitume ('road', route normale). Zéro allocation (sonde réutilisée).
 */
function wrapSampleGround(track: BuiltTrack, lay: MonistrolLayout): (x: number, z: number) => GroundHit | null {
  const spline = track.spline;
  const mx = lay.marmite.x;
  const mz = lay.marmite.z;
  const r2 = MARMITE_RADIUS * MARMITE_RADIUS;
  const probe = new THREE.Vector3();
  return (x: number, z: number): GroundHit | null => {
    const hit = spline.sampleGround(x, z);
    if (!hit) return null;
    // Modulateurs réécrits par TrackSpline.sampleGround (dévers) : on les module (×).
    if (hit.surface !== 'road') return hit;
    if ((x - mx) * (x - mx) + (z - mz) * (z - mz) <= r2) {
      hit.surface = 'water';
      hit.grip = (hit.grip ?? 1) * SURF_STREAMBED.grip;
      hit.speedMult = (hit.speedMult ?? 1) * SURF_STREAMBED.speedMult;
      return hit;
    }
    // Frontière pavé / bitume : même t que le visuel (ground.ts), au latéral près (projection).
    const paved = isCobbleT(spline.project(probe.set(x, 0, z)).t);
    const m = paved ? SURF_PAVED : SURF_ASPHALT;
    if (paved) hit.surface = 'cobbles';
    hit.grip = (hit.grip ?? 1) * m.grip;
    hit.speedMult = (hit.speedMult ?? 1) * m.speedMult;
    return hit;
  };
}

/**
 * Relève les pads du raccourci (derniers quads fusionnés dans `boostPads`, 8 tranches × 6 sommets) au-dessus du
 * ruban d'eau. Visuel seulement : la hauteur de roulage ne change pas.
 */
function liftShortcutPads(track: BuiltTrack, count: number, dy: number): void {
  const pos = (track.root.getObjectByName('boostPads') as THREE.Mesh).geometry.getAttribute('position');
  for (let i = pos.count - count * 8 * 6; i < pos.count; i++) pos.setY(i, pos.getY(i) + dy);
}

export function* trackSteps(opts?: TrackCreateOptions): Steps<TrackData> {
  const fete = opts?.variant === 'conscrits';
  const burle = opts?.variant === 'burle';
  const track: MonistrolTrack = buildTrack({
    name: fete ? 'Monistrol-sur-Loire — Fête des conscrits' : burle ? 'Monistrol-sur-Loire — La burle' : 'Monistrol-sur-Loire — Sentiers du Bilhard',
    controlPoints: MONISTROL_POINTS,
    roadHalfWidth: ROAD_HALF_WIDTH,
    wallHalfWidth: WALL_HALF_WIDTH,
    // Le relief (terrain.ts) remplace le sol plat : talus générique réduit à une jupe raide cachée
    // sous le relief, sol plat de TrackBuilder dégénéré.
    embankmentWidth: 8,
    groundY: -40,
    groundSize: 0.001,
    ramps: MONISTROL_RAMPS.map((r) => ({ ...r })),
    airRings: MARMITE_RINGS.map((r) => ({ ...r })),
    airCoins: [...MARMITE_COINS_SAFE, ...MARMITE_COINS_RISKY].map((c) => ({ ...c })),
    boostPads: MONISTROL_PADS.map((p) => ({ t: p.t, lateral: p.lateral, length: 8, halfWidth: 2 })),
    itemBoxRows: MONISTROL_ITEM_ROWS.map((r) => ({ ...r })),
    checkpoints: [...MONISTROL_CHECKPOINTS],
    // Virages relevés : lacets doux de la descente et courbes de la remontée, rayons larges ⇒ dévers
    // automatique renforcé (ponts de pierre = tremplins, déjà plats).
    bank: { factor: MONISTROL_BANK_FACTOR },
    environment: fete ? CONSCRITS_ENVIRONMENT : burle ? BURLE_ENVIRONMENT : { skyColor: 0x9fd4ef, fogColor: 0xcfe0e4, fogNear: 140, fogFar: 680 },
    palette: {
      // Chaussée recouverte par la texture de pavés (ground.ts) ; bordures et murets de granit.
      asphalt: 0x8f8577,
      roadLine: 0x8f8577,
      curbA: 0x8b8378,
      curbB: 0xa49a8b,
      offroad: 0x5f7f3c,
      grass: 0x5f7f3c,
      wallColors: [0x9a8c88, 0x8b7f7b, 0xa89a92],
      wallTop: 0xb9aba2,
      // Tremplins et ponts en dos-d'âne : pierre claire / granit (le tremplin de vol est doré, cf. flight.ts).
      rampA: 0xd8c49a,
      rampB: 0x8c8174,
      rampSide: 0x6e625f,
      ...(burle ? BURLE_PALETTE : {}),
    },
  });
  yield;

  const lay = resolveLayout(track.spline);
  track.sampleGround = wrapSampleGround(track, lay);

  // Lit du raccourci et ruisseau, puis relief (creusé par les deux).
  const streamPath = monistrolStreamPath(track.spline);
  const stream = computeStream(track.spline, lay);
  const height = createTerrainHeight(track.spline, stream, streamPath);

  const ctx: DecorCtx = {
    track,
    spline: track.spline,
    L: track.length,
    props: new GeometryBatch(),
    rand: mulberry32(43120), // code postal de Monistrol
    obstacles: [],
    keepOut: [],
    trees: [],
    lay,
    height,
    stream,
    ...(fete ? { fete: { setback: CONSCRITS_SETBACK } } : {}),
  };

  // Raccourci du ruisseau : le décor aléatoire évite le lit ; rochers solides dans le lit.
  for (let i = 0; i < streamPath.length; i += 2) ctx.keepOut.push({ x: streamPath[i].x, z: streamPath[i].z, r: STREAM_SHORTCUT.halfWidth + 3 });
  {
    const n = streamPath.length;
    for (const [u, off, rad] of STREAM_SHORTCUT.rocks) {
      const i = Math.min(n - 2, Math.max(1, Math.round(u * (n - 1))));
      const d = streamPath[i + 1].clone().sub(streamPath[i - 1]).setY(0).normalize();
      const pos = streamPath[i].clone().add(new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(off));
      ctx.obstacles.push({ position: pos, radius: rad });
      const f = new THREE.Matrix4().makeTranslation(pos.x, pos.y, pos.z);
      put(ctx.props, f, PRIM.cone8, 0, 0.4, 0, rad * 1.25, 0.9, rad * 1.25, PAL.granite, u * 7);
      put(ctx.props, f, PRIM.cone8, 0.2, 0.25, 0.1, rad * 0.8, 0.5, rad * 0.8, PAL.graniteLight, u * 3);
    }
  }

  const route = fete ? prepareConscrits(ctx) : null; // réserve le chemin des chars roulants

  if (burle) prepareBurle(ctx); // hiver : places réservées, cheminées relevées par la ville

  yield* addTerrain(ctx);
  addFlightZone(ctx);
  yield;
  addGroundOverlay(ctx);
  yield;
  addChateau(ctx);
  addMonistrolDetails(ctx); // avant la ville et la campagne : ses zones passent dans ctx.keepOut
  yield;
  addTown(ctx);
  yield;
  addGorge(ctx);
  yield* addCountryside(ctx);

  const propsMesh = new THREE.Mesh(ctx.props.build(), track.materials.structure);
  propsMesh.name = 'props';
  propsMesh.castShadow = true;
  propsMesh.receiveShadow = true;
  track.decor.add(propsMesh);

  track.movingObstacles = ctx.obstacles;

  const L = track.length;
  const corridor = installShortcutCorridor(track, {
    path: streamPath,
    halfWidth: STREAM_SHORTCUT.halfWidth,
    entryT: STREAM_SHORTCUT.sIn / L,
    exitT: STREAM_SHORTCUT.sOut / L,
    surface: 'water',
    grip: STREAM_SHORTCUT.grip,
    speedMult: STREAM_SHORTCUT.speedMult,
    pads: STREAM_SHORTCUT.pads.map((p) => ({ ...p })),
  });
  liftShortcutPads(track, corridor.pads.length, STREAM_SHORTCUT.padLift);
  yield;
  const hints = yield* hintSteps(track, {
    entryT: STREAM_SHORTCUT.sIn / L,
    exitT: STREAM_SHORTCUT.sOut / L,
    side: 'left',
    entryLateral: -STREAM_SHORTCUT.mouthLat,
    pathPoints: streamPath,
    theme: 'monistrol',
    corridor,
    dirtWidth: 2 * STREAM_SHORTCUT.halfWidth,
    pathColors: [PAL.water, PAL.waterDeep],
  });
  installShortcutHints(track, [hints]);
  if (route) {
    track.variant = 'conscrits';
    track.conscrits = yield* addConscrits(ctx, route); // découpe et compacte aussi le reste du circuit
    addCrotte(track.root, CROTTE);
    return track;
  }
  if (burle) track.burle = yield* addBurle(ctx);
  yield* lightenMeshes(track.root, { structures: 28, relief: 28, terrain: 28, props: 28, 'monistrol:details:props': 28, 'monistrol:burle:decor': 28 }, ['terrain', 'structures', 'relief']);
  addCrotte(track.root, CROTTE);
  return track;
}

export function createTrack(opts?: TrackCreateOptions): TrackData {
  return runSteps(trackSteps(opts));
}
