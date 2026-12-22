/**
 * Monistrol-sur-Loire — « Sentiers du Bilhard » v2 (retour PO : circuit pavé, relief, gorges).
 *
 * Course « vieille ville + gorges » sur ≈ 37 m de dénivelé : départ en haut du bourg (place de la
 * Victoire) → descente rapide en lacets doux dans les ruelles pavées → plongée sous-bois → gorges du
 * Bilhard (route pavée encaissée entre falaises de granit, ruisseau, ponts de pierre en dos-d'âne,
 * cascades, vasques, brume) → grand saut au-dessus de la Marmite de Géants → remontée raide par les
 * prés → cour du Château des Évêques (sommet) → place. Pas de pont sur la Loire, pas d'épingles du
 * Velay (corrections PO).
 *
 * Tracé et zones : `src/track/props/monistrol/layout.ts`. Relief : `terrain.ts` (remplace le sol plat
 * de TrackBuilder). Décor : `src/track/props/monistrol/`. Chaussée : 'cobbles' (pavés, grip 0.92)
 * dans le centre ancien seulement (MONISTROL_COBBLE_RANGE : château → place → haut des ruelles),
 * 'road' (bitume, route normale) partout ailleurs ; seuls le lit du raccourci et la Marmite sont 'water'.
 */
import * as THREE from 'three';
import type { GroundHit, TrackData } from '../../core/types';
import type { TrackMeta } from '../registry';
import { buildTrack, mulberry32, GeometryBatch, type BuiltTrack, type TrackSpline } from '../TrackBuilder';
import {
  BRIDGE_RAMP_INDICES,
  MARMITE_OFFSET,
  MARMITE_RADIUS,
  MARMITE_RAMP_INDEX,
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
import { addChateau } from '../props/monistrol/chateau';
import { addTown } from '../props/monistrol/town';
import { addCountryside } from '../props/monistrol/countryside';
import { addMonistrolDetails } from '../props/monistrol/details';
import { addTerrain, createTerrainHeight } from '../props/monistrol/terrain';
import { STREAM_SHORTCUT, computeStream, monistrolStreamPath } from '../props/monistrol/stream';
import { PAL, PRIM, put } from '../props/monistrol/shared';
import { buildShortcutHints, installShortcutCorridor, installShortcutHints } from '../shortcutHints';

export * from '../props/monistrol/layout';
export { STREAM_SHORTCUT, monistrolStreamPath } from '../props/monistrol/stream';

/** Multiplicateur du dévers automatique (TRACK_BANK_AUTO_FACTOR) propre à Monistrol. */
export const MONISTROL_BANK_FACTOR = 1.7;

export const meta: TrackMeta = {
  id: 'monistrol',
  name: 'Sentiers du Bilhard',
  city: 'Monistrol-sur-Loire',
  country: 'FR',
  milestone: 'M3',
};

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
 * Grand saut de la Marmite : portique à chevrons au pied du tremplin (au-dessus des murs, hauteur 7 m)
 * et fanions tricolores le long de la zone de réception (hors murs). Fusionné dans `ctx.props`.
 */
function addJumpMarkers(ctx: DecorCtx): void {
  const big = MONISTROL_RAMPS[MARMITE_RAMP_INDEX];
  const s0 = big.t * ctx.L;
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const frame = (s: number): THREE.Matrix4 => {
    ctx.spline.frameAt(s, p, t, r);
    // z = −tangente : (right, up, tangente) serait indirect (faces inversées) ; les z locaux sont donc niés ci-dessous.
    return new THREE.Matrix4().makeBasis(r, new THREE.Vector3(0, 1, 0), t.clone().negate()).setPosition(p);
  };
  const W = WALL_HALF_WIDTH;
  // Portique au pied du tremplin
  const g = frame(s0 - 2);
  for (const sx of [-1, 1]) put(ctx.props, g, PRIM.box, sx * (W + 1), 3.6, 0, 0.5, 7.2, 0.5, PAL.basalt);
  put(ctx.props, g, PRIM.box, 0, 7.4, 0, 2 * W + 3, 0.9, 0.4, PAL.basalt);
  for (let k = -5; k <= 5; k++) put(ctx.props, g, PRIM.box, k * 2.2, 7.4, 0.22, 1.1, 0.7, 0.05, k % 2 === 0 ? 0xffd21f : 0x1b1b1b);
  // Fanions de réception (bleu / blanc / rouge), tous les 8 m de +30 à +70 m
  const cols = [0x1d4fbf, 0xf8f8f8, 0xe63946];
  for (let k = 0; k < 6; k++) {
    const f = frame(s0 + big.length + 30 + k * 8);
    for (const sx of [-1, 1]) {
      put(ctx.props, f, PRIM.cyl8, sx * (W + 1.2), 2, 0, 0.08, 4, 0.08, 0xdddddd);
      put(ctx.props, f, PRIM.box, sx * (W + 1.2), 3.5, -0.6, 0.04, 0.9, 1.2, cols[k % 3]);
    }
  }
}

/**
 * Relève les pads du raccourci (derniers quads fusionnés dans `boostPads`, 8 tranches × 6 sommets) au-dessus du
 * ruban d'eau. Visuel seulement : la hauteur de roulage ne change pas.
 */
function liftShortcutPads(track: BuiltTrack, count: number, dy: number): void {
  const pos = (track.root.getObjectByName('boostPads') as THREE.Mesh).geometry.getAttribute('position');
  for (let i = pos.count - count * 8 * 6; i < pos.count; i++) pos.setY(i, pos.getY(i) + dy);
}

export function createTrack(): TrackData {
  const track = buildTrack({
    name: 'Monistrol-sur-Loire — Sentiers du Bilhard',
    controlPoints: MONISTROL_POINTS,
    roadHalfWidth: ROAD_HALF_WIDTH,
    wallHalfWidth: WALL_HALF_WIDTH,
    // Le relief (terrain.ts) remplace le sol plat : talus générique réduit à une jupe raide cachée
    // sous le relief, sol plat de TrackBuilder dégénéré.
    embankmentWidth: 8,
    groundY: -40,
    groundSize: 0.001,
    ramps: MONISTROL_RAMPS.map((r) => ({ ...r })),
    boostPads: MONISTROL_PADS.map((p) => ({ t: p.t, lateral: p.lateral, length: 8, halfWidth: 2 })),
    itemBoxRows: MONISTROL_ITEM_ROWS.map((r) => ({ ...r })),
    checkpoints: [...MONISTROL_CHECKPOINTS],
    // Virages relevés : lacets doux de la descente et courbes de la remontée, rayons larges ⇒ dévers
    // automatique renforcé (ponts de pierre = tremplins, déjà plats).
    bank: { factor: MONISTROL_BANK_FACTOR },
    environment: { skyColor: 0x9fd4ef, fogColor: 0xcfe0e4, fogNear: 140, fogFar: 680 },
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
      // Tremplins et ponts en dos-d'âne : pierre claire / granit (le grand saut a son portique).
      rampA: 0xd8c49a,
      rampB: 0x8c8174,
      rampSide: 0x6e625f,
    },
  });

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

  addTerrain(ctx);
  addJumpMarkers(ctx);
  addGroundOverlay(ctx);
  addChateau(ctx);
  addMonistrolDetails(ctx); // avant la ville et la campagne : ses zones passent dans ctx.keepOut
  addTown(ctx);
  addGorge(ctx);
  addCountryside(ctx);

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
  const hints = buildShortcutHints(track, {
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
  return track;
}
