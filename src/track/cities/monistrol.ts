/**
 * Monistrol-sur-Loire — « Sentiers du Bilhard » (M3.3).
 *
 * Course « village + nature » : place de la Victoire → ruelles pavées en pente → campagne
 * vellave → sentier des gorges du Bilhard (terre, gués, cascades, vasques) → grand tremplin
 * au-dessus de la Marmite de Géants → remontée par les prés → Château des Évêques → place.
 * Pas de pont sur la Loire, pas d'épingles du Velay (corrections PO).
 *
 * Tracé et zones : `src/track/props/monistrol/layout.ts`. Décor : `src/track/props/monistrol/`.
 * Les surfaces 'dirt' / 'water' / 'cobbles' sont obtenues en enveloppant `sampleGround`
 * (TrackBuilder ne gère qu'une demi-largeur et des surfaces road/offroad/ramp/boost).
 */
import * as THREE from 'three';
import type { GroundHit, TrackData } from '../../core/types';
import type { TrackMeta } from '../registry';
import { buildTrack, mulberry32, GeometryBatch, type BuiltTrack, type TrackSpline } from '../TrackBuilder';
import {
  FORD_HALF_LENGTH,
  MARMITE_OFFSET,
  MARMITE_RADIUS,
  MONISTROL_CHECKPOINTS,
  MONISTROL_ITEM_ROWS,
  MONISTROL_PADS,
  MONISTROL_POINTS,
  MONISTROL_RAMPS,
  MONISTROL_ZONES,
  PATH_HALF_WIDTH,
  ROAD_HALF_WIDTH,
  SURF_COBBLES,
  SURF_DIRT,
  SURF_FORD,
  SURF_STREAMBED,
  WALL_HALF_WIDTH,
  inRange,
} from '../props/monistrol/layout';
import type { DecorCtx, MonistrolLayout } from '../props/monistrol/shared';
import { addGroundOverlay } from '../props/monistrol/ground';
import { addGorge } from '../props/monistrol/gorge';
import { addChateau } from '../props/monistrol/chateau';
import { addTown } from '../props/monistrol/town';
import { addCountryside } from '../props/monistrol/countryside';
import { addMonistrolDetails } from '../props/monistrol/details';
import { PAL, PRIM, put } from '../props/monistrol/shared';
import { buildShortcutHints, installShortcutCorridor, installShortcutHints } from '../shortcutHints';

export * from '../props/monistrol/layout';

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
  const big = MONISTROL_RAMPS[1];
  const marmiteS = big.t * L + big.length + MARMITE_OFFSET;
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  spline.frameAt(marmiteS, p, t, r);
  const marmite = p.clone();
  // Côté intérieur du méandre : latéral du milieu de la corde par rapport au point médian.
  const s0 = MONISTROL_ZONES.shortcut[0] * L;
  const s1 = MONISTROL_ZONES.shortcut[1] * L;
  const sm = (s0 + s1) / 2;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  spline.frameAt(s0, a, t, r);
  spline.frameAt(s1, b, t, r);
  spline.frameAt(sm, p, t, r);
  const mid = a.add(b).multiplyScalar(0.5).sub(p);
  const shortcutSide = mid.x * r.x + mid.z * r.z >= 0 ? 1 : -1;
  return {
    fordS: MONISTROL_ZONES.fords.map((f) => f * L),
    shortcutSide,
    shortcutS0: s0,
    shortcutS1: s1,
    marmiteS,
    marmite,
    rampS,
    padS: MONISTROL_PADS.map((pd) => pd.t * L),
    dirtS0: MONISTROL_ZONES.dirt[0] * L,
    dirtS1: MONISTROL_ZONES.dirt[1] * L,
    chateauS: MONISTROL_ZONES.chateau * L,
  };
}

/**
 * Enveloppe de `sampleGround` : surfaces locales du circuit.
 * Ordre de priorité : tremplin/pad (inchangés) > Marmite > gué > sentier/berges/lit du ruisseau > pavés.
 */
function wrapSampleGround(track: BuiltTrack, lay: MonistrolLayout): (x: number, z: number) => GroundHit | null {
  const spline = track.spline;
  const L = spline.length;
  const W = WALL_HALF_WIDTH;
  const tmp = new THREE.Vector3();
  const mx = lay.marmite.x;
  const mz = lay.marmite.z;
  const r2 = MARMITE_RADIUS * MARMITE_RADIUS;
  const set = (hit: GroundHit, surface: GroundHit['surface'], m: { grip: number; speedMult: number }): GroundHit => {
    hit.surface = surface;
    hit.grip = m.grip;
    hit.speedMult = m.speedMult;
    return hit;
  };
  return (x: number, z: number): GroundHit | null => {
    const hit = spline.sampleGround(x, z);
    if (!hit) return null;
    // L'objet est partagé : toujours réinitialiser les modulateurs.
    hit.grip = 1;
    hit.speedMult = 1;
    if (hit.surface === 'ramp' || hit.surface === 'boost') return hit;
    const pr = spline.project(tmp.set(x, 0, z));
    const lat = pr.lateral;
    if (Math.abs(lat) > W) return hit; // talus
    const t = pr.t;
    const s = t * L;
    if ((x - mx) * (x - mx) + (z - mz) * (z - mz) <= r2) return set(hit, 'water', SURF_STREAMBED);
    for (let i = 0; i < lay.fordS.length; i++) {
      if (Math.abs(spline.wrapDelta(s - lay.fordS[i])) <= FORD_HALF_LENGTH) return set(hit, 'water', SURF_FORD);
    }
    if (inRange(t, MONISTROL_ZONES.dirt)) {
      if (Math.abs(lat) <= PATH_HALF_WIDTH) return set(hit, 'dirt', SURF_DIRT);
      if (s >= lay.shortcutS0 && s <= lay.shortcutS1 && lat * lay.shortcutSide > 0) {
        return set(hit, 'water', SURF_STREAMBED);
      }
      hit.surface = 'offroad';
      return hit;
    }
    if (hit.surface === 'road') {
      for (let i = 0; i < MONISTROL_ZONES.cobbles.length; i++) {
        if (inRange(t, MONISTROL_ZONES.cobbles[i])) return set(hit, 'cobbles', SURF_COBBLES);
      }
    }
    return hit;
  };
}

/**
 * Raccourci « Par le ruisseau » (retour PO) : à gauche, au début du méandre, le lit du ruisseau coupe
 * le col du méandre et rejoint le sentier à sa sortie. Lit étroit (6 m), surface 'water'
 * (vmax ×0.7, grip ×0.7) et deux rochers solides en quinconce. Abscisses (m) des embouchures.
 */
export const STREAM_SHORTCUT = {
  sIn: 630,
  sOut: 800,
  mouthLat: -6.5,
  approachLat: -16,
  /** Renflement (m) du milieu du lit vers l'apex du méandre. */
  bulge: 4,
  halfWidth: 3,
  grip: 0.7,
  speedMult: 0.7,
  /** Rochers : position relative le long du lit (0..1), décalage latéral (m), rayon (m). */
  rocks: [
    [0.4, 2.0, 0.6],
    [0.62, -2.0, 0.6],
  ] as ReadonlyArray<readonly [number, number, number]>,
} as const;

/** Axe du raccourci par le lit du ruisseau (points tous les ~3 m, y = terrain). */
export function monistrolStreamPath(spline: TrackSpline): THREE.Vector3[] {
  const S = STREAM_SHORTCUT;
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const at = (s: number, lat: number): THREE.Vector3 => {
    spline.frameAt(s, p, t, r);
    return p.clone().addScaledVector(r, lat);
  };
  const e2 = at(S.sIn + 14, S.approachLat);
  const x2 = at(S.sOut - 14, S.approachLat);
  const mid = e2.clone().lerp(x2, 0.5);
  const apex = at((S.sIn + S.sOut) / 2, 0);
  mid.addScaledVector(apex.sub(mid).setY(0).normalize(), S.bulge);
  const curve = new THREE.CatmullRomCurve3([at(S.sIn, S.mouthLat), e2, mid, x2, at(S.sOut, S.mouthLat)], false, 'centripetal');
  const pts = curve.getSpacedPoints(Math.ceil(curve.getLength() / 3));
  for (const q of pts) q.y = spline.terrainHeight(q.x, q.z);
  return pts;
}

/**
 * Grand saut de la Marmite : portique à chevrons au pied du tremplin (au-dessus des murs, hauteur 7 m)
 * et fanions tricolores le long de la zone de réception (hors murs). Fusionné dans `ctx.props`.
 */
function addJumpMarkers(ctx: DecorCtx): void {
  const big = MONISTROL_RAMPS[1];
  const s0 = big.t * ctx.L;
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const frame = (s: number): THREE.Matrix4 => {
    ctx.spline.frameAt(s, p, t, r);
    return new THREE.Matrix4().makeBasis(r, new THREE.Vector3(0, 1, 0), t.clone()).setPosition(p);
  };
  const W = WALL_HALF_WIDTH;
  // Portique au pied du tremplin
  const g = frame(s0 - 2);
  for (const sx of [-1, 1]) put(ctx.props, g, PRIM.box, sx * (W + 1), 3.6, 0, 0.5, 7.2, 0.5, PAL.basalt);
  put(ctx.props, g, PRIM.box, 0, 7.4, 0, 2 * W + 3, 0.9, 0.4, PAL.basalt);
  for (let k = -5; k <= 5; k++) put(ctx.props, g, PRIM.box, k * 2.2, 7.4, -0.22, 1.1, 0.7, 0.05, k % 2 === 0 ? 0xffd21f : 0x1b1b1b);
  // Fanions de réception (bleu / blanc / rouge), tous les 8 m de +30 à +70 m
  const cols = [0x1d4fbf, 0xf8f8f8, 0xe63946];
  for (let k = 0; k < 6; k++) {
    const f = frame(s0 + big.length + 30 + k * 8);
    for (const sx of [-1, 1]) {
      put(ctx.props, f, PRIM.cyl8, sx * (W + 1.2), 2, 0, 0.08, 4, 0.08, 0xdddddd);
      put(ctx.props, f, PRIM.box, sx * (W + 1.2), 3.5, 0.6, 0.04, 0.9, 1.2, cols[k % 3]);
    }
  }
}

export function createTrack(): TrackData {
  const track = buildTrack({
    name: 'Monistrol-sur-Loire — Sentiers du Bilhard',
    controlPoints: MONISTROL_POINTS,
    roadHalfWidth: ROAD_HALF_WIDTH,
    wallHalfWidth: WALL_HALF_WIDTH,
    embankmentWidth: 45,
    groundY: -0.3,
    groundSize: 1800,
    ramps: MONISTROL_RAMPS.map((r) => ({ ...r })),
    boostPads: MONISTROL_PADS.map((p) => ({ t: p.t, lateral: p.lateral, length: 8, halfWidth: 2 })),
    itemBoxRows: MONISTROL_ITEM_ROWS.map((r) => ({ ...r })),
    checkpoints: [...MONISTROL_CHECKPOINTS],
    environment: { skyColor: 0x9fd4ef, fogColor: 0xcfe4ea, fogNear: 150, fogFar: 720 },
    palette: {
      asphalt: 0x5f5b57,
      roadLine: 0xd9d2c2,
      curbA: 0x9a8f84,
      curbB: 0xb8ad9e,
      offroad: 0x5d8f3c,
      grass: 0x6fa34a,
      wallColors: [0x9a8c88, 0x8b7f7b, 0xa89a92],
      wallTop: 0xb9aba2,
      rampA: 0xe2b23c,
      rampB: 0x4a3f3a,
      rampSide: 0x6e625f,
    },
  });

  const lay = resolveLayout(track.spline);
  track.sampleGround = wrapSampleGround(track, lay);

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
  };

  // Raccourci du ruisseau : le décor aléatoire évite le lit ; rochers solides dans le lit.
  const streamPath = monistrolStreamPath(track.spline);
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
  });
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
