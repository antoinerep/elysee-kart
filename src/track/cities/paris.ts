/**
 * Paris — « Grand Prix de l'Étoile » (M4, DESIGN.md §7.6), ≈ 2 200 m.
 *
 * Sens de la course depuis t = 0 (Concorde, cap ouest) :
 *  Concorde → Champs-Élysées (montée +5 m, pads 1-2, boîtes) → bretelle → rond-point de l'Étoile
 *  (¾ de tour à gauche autour de l'Arc, 6 voitures génériques en circulation, jamais sous l'Arc) →
 *  avenue d'Iéna (courbe à droite R 40, descente −8 m) → pont d'Iéna sur la Seine → Tour Eiffel (on
 *  passe entre les 4 piliers, pad 3) → voie sur berge (pont-tunnel, bouquinistes, péniches, rampe +
 *  petit tremplin) → boucle du parvis de Notre-Dame → cour du Louvre (slalom des pyramides, guichets)
 *  → montée pavée de Montmartre (+15 m, deux courbes R 22, surface 'cobbles') → épingle du Sacré-Cœur
 *  (raccourci : escaliers de la Butte) → grand tremplin à la bascule → descente → Palais de l'Élysée
 *  → rue Royale (virage à gauche R 30) → Concorde.
 *
 * Géographie compressée et assumée (DESIGN §7). Repère carte : x = est, z = sud.
 */
import * as THREE from 'three';
import type { GroundHit, TrackCreateOptions, TrackData } from '../../core/types';
import type { TrackMeta } from '../registry';
import { buildTrack, type BuiltTrack } from '../TrackBuilder';
import { buildParisLayout, type LayoutResult } from '../props/paris/layout';
import { decorateParis } from '../props/paris/decor';
import { PARIS } from '../props/paris/kit';
import { buildShortcutHints, installShortcutCorridor, installShortcutHints } from '../shortcutHints';
import { buildParisStrike, type ParisStrikeInfo } from '../props/paris/strike';

export const meta: TrackMeta = {
  id: 'paris',
  name: 'Grand Prix de l\u2019Étoile',
  city: 'Paris',
  country: 'FR',
  milestone: 'M4',
  variants: ['strike'],
};

export const PARIS_ROAD_HALF_WIDTH = 9;
export const PARIS_WALL_HALF_WIDTH = 15;
/** Talus court : la ville est faite de trottoirs/esplanades posés au niveau de la route. */
const EMBANKMENT = 12;
const GROUND_Y = -3;
const SAMPLES = 2400;

/** Surfaces (DESIGN §7.6 + recommandations de types.ts). */
export const PARIS_COBBLES_GRIP = 0.8;
export const PARIS_COBBLES_SPEED = 0.95;
/** Escaliers de la Butte (raccourci) : bosses en série ⇒ vmax ×0,55 (rentable surtout en boost). */
export const PARIS_STAIRS_GRIP = 0.8;
export const PARIS_STAIRS_SPEED = 0.55;

/**
 * Raccourci « Escaliers de la Butte » (retour PO) : à droite avant l'épingle du Sacré-Cœur, un
 * demi-tour serré (R 12 m) par les escaliers qui grimpent (+3 m) jusqu'à la branche haute.
 * Couloir de 10 m, surface 'cobbles' (marches : vmax ×0.7, grip ×0.8). Aucune porte n'est sautée.
 * Repères relatifs au centre de l'épingle (`layout.centers.butte`).
 */
export const PARIS_STAIRS_SHORTCUT = {
  /** Centre du demi-tour : décalage en x depuis le centre de l'épingle. */
  dx: 26,
  radius: 12,
  /** z de l'embouchure d'entrée (approche) depuis le centre de l'épingle. */
  entryDz: 21.6,
  mouthLat: 8,
  halfWidth: 5,
  grip: 0.8,
  speedMult: 0.7,
} as const;

/** Circulation de l'Étoile (DESIGN §7.6 / A13). */
export const ETOILE_CAR_SPEED = 10;
export const ETOILE_CAR_RADIUS = 1.8;
const ETOILE_CAR_RINGS = [41, 46, 50, 43, 48, 39];

export interface ParisGameplay {
  /** Tremplins [petit (quai), grand (Butte)]. */
  ramps: Array<{ t: number; launchUp: number; height: number }>;
  pads: Array<{ t: number; lateral: number }>;
  itemRows: Array<{ t: number; count: number }>;
  checkpoints: number[];
  /** Plage [t0, t1] de la montée pavée de Montmartre. */
  cobbles: [number, number];
  /** Escaliers : capsule A → B de rayon r (hors route), et plage t de l'épingle (sans porte). */
  stairs: { ax: number; az: number; bx: number; bz: number; r: number; t0: number; t1: number };
  /** Centre, hauteur et rayon du rond-point de l'Étoile. */
  etoile: { x: number; z: number; y: number; r: number };
}

export interface ParisTrack extends BuiltTrack {
  gameplay: ParisGameplay;
  movingObstacles: { position: THREE.Vector3; radius: number }[];
  /** Variante « jour de grève » : rue barrée et décor (absent en variante normale). */
  strike?: ParisStrikeInfo;
}

const _v = new THREE.Vector3();

export function createTrack(opts?: TrackCreateOptions): TrackData {
  return createParisTrack(opts);
}

/** Variante typée (tests). `variant: 'strike'` → Paris un jour de grève (descente barrée, détour). */
export function createParisTrack(opts?: TrackCreateOptions): ParisTrack {
  const strike = opts?.variant === 'strike';
  const layout = buildParisLayout(strike);
  // 1re passe : spline seule (sans décor) pour convertir les repères du tracé en t.
  const probe = buildTrack({
    name: 'probe',
    controlPoints: layout.points,
    roadHalfWidth: PARIS_ROAD_HALF_WIDTH,
    wallHalfWidth: PARIS_WALL_HALF_WIDTH,
    ramps: [],
    boostPads: [],
    samples: SAMPLES,
    embankmentWidth: EMBANKMENT,
    groundY: GROUND_Y,
    groundSize: 10,
  });
  const gp = resolveGameplay(probe, layout);
  // Virages relevés (auto) : plats sous le pont-tunnel des quais et sur le pont d'Iéna (ouvrages construits à plat).
  const bankFlat: Array<readonly [number, number]> = [];
  {
    const Lp = probe.length;
    const tq = probe.project(_v.set(layout.markers.quais.x, 0, layout.markers.quais.z)).t;
    bankFlat.push([tq + (35 - 23 - 10) / Lp, tq + (35 + 23 + 10) / Lp]);
    const ti = probe.project(_v.set(-290, 0, 237)).t;
    bankFlat.push([ti - 40 / Lp, ti + 40 / Lp]);
  }
  probe.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) m.geometry.dispose();
  });

  const track = buildTrack({
    name: 'Paris — Grand Prix de l\u2019Étoile',
    controlPoints: layout.points,
    roadHalfWidth: PARIS_ROAD_HALF_WIDTH,
    wallHalfWidth: PARIS_WALL_HALF_WIDTH,
    samples: SAMPLES,
    embankmentWidth: EMBANKMENT,
    groundY: GROUND_Y,
    groundSize: 2200,
    ramps: gp.ramps.map((r) => ({ t: r.t, lateral: 0, halfWidth: 4.5, length: 6, height: r.height, launchUp: r.launchUp })),
    boostPads: gp.pads.map((p) => ({ t: p.t, lateral: p.lateral, length: 8, halfWidth: 2 })),
    itemBoxRows: gp.itemRows,
    checkpoints: gp.checkpoints,
    bank: { flat: bankFlat },
    spawnBehind: 5,
    environment: { skyColor: 0xb9cde3, fogColor: 0xd9dfe8, fogNear: 220, fogFar: 900 },
    palette: {
      asphalt: 0x56595f,
      roadLine: 0xf1ede4,
      curbA: 0x1d4fbf,
      curbB: 0xf1ede4,
      offroad: 0xc9bd9f,
      grass: 0x7fa65a,
      wallColors: [PARIS.stone, PARIS.stone, PARIS.zinc],
      wallTop: PARIS.stoneShade,
    },
  });

  const L = track.length;
  // Grève : la rue barrée (axe d'origine de la descente, entre l'entrée et la sortie du détour) reste dégagée.
  const exclusions: Array<{ x: number; z: number; r: number }> = [];
  if (strike) {
    const a = layout.markers.greveIn;
    const b = layout.markers.greveEnd;
    for (let x = a.x + 12; x <= b.x - 6; x += 8) exclusions.push({ x, z: a.z, r: 12 });
  }
  const { traffic } = decorateParis({
    track,
    layout,
    exclusions,
    s: (name: string, offset = 0): number => {
      const m = layout.markers[name];
      if (!m) throw new Error(`Paris : repère inconnu ${name}`);
      const t = track.project(_v.set(m.x, m.y, m.z)).t;
      return (((t * L + offset) % L) + L) % L;
    },
  });

  // --- Requête de sol enrichie : pavés de Montmartre et escaliers de la Butte.
  // NB (à factoriser dans TrackBuilder) : des « zones de surface » déclaratives (plage de t ou
  // capsule, + grip/speedMult) éviteraient cette enveloppe par ville.
  const baseSample = track.sampleGround;
  const st = gp.stairs;
  const sx = st.bx - st.ax;
  const sz = st.bz - st.az;
  const sl2 = sx * sx + sz * sz;
  const [cobT0, cobT1] = gp.cobbles;
  const sampleGround = (x: number, z: number): GroundHit | null => {
    const hit = baseSample(x, z);
    if (!hit) return null;
    // grip/speedMult déjà réécrits par TrackSpline.sampleGround (bonus de dévers) : on les module (×).
    if (hit.surface === 'offroad') {
      let u = ((x - st.ax) * sx + (z - st.az) * sz) / sl2;
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      const dx = x - (st.ax + sx * u);
      const dz = z - (st.az + sz * u);
      if (dx * dx + dz * dz < st.r * st.r) {
        hit.surface = 'cobbles';
        hit.grip = (hit.grip ?? 1) * PARIS_STAIRS_GRIP;
        hit.speedMult = (hit.speedMult ?? 1) * PARIS_STAIRS_SPEED;
      }
    } else if (hit.surface === 'road') {
      const t = track.project(_v.set(x, hit.height, z)).t;
      if (t >= cobT0 && t <= cobT1) {
        hit.surface = 'cobbles';
        hit.grip = (hit.grip ?? 1) * PARIS_COBBLES_GRIP;
        hit.speedMult = (hit.speedMult ?? 1) * PARIS_COBBLES_SPEED;
      }
    }
    return hit;
  };

  // --- Circulation de l'Étoile : 6 voitures en sens de course (île à gauche ⇒ angle décroissant).
  const et = gp.etoile;
  const obstacles = ETOILE_CAR_RINGS.map(() => ({ position: new THREE.Vector3(), radius: ETOILE_CAR_RADIUS }));
  const phases = ETOILE_CAR_RINGS.map((_, i) => (i / ETOILE_CAR_RINGS.length) * Math.PI * 2 + 0.3 * Math.sin(i * 2.3));
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3(1, 1, 1);
  const _up = new THREE.Vector3(0, 1, 0);
  // Hauteur du sol (chaussée relevée) sous chaque anneau, tabulée par angle (aucune requête par frame).
  const CAR_Y_STEPS = 96;
  const carY = ETOILE_CAR_RINGS.map((r) => {
    const tab = new Float32Array(CAR_Y_STEPS);
    for (let k = 0; k < CAR_Y_STEPS; k++) {
      const a = (k / CAR_Y_STEPS) * Math.PI * 2;
      const g = track.spline.sampleGround(et.x + Math.cos(a) * r, et.z + Math.sin(a) * r);
      // Hors de l'anneau (quart sans chaussée : bretelles à d'autres hauteurs) ⇒ niveau de l'Étoile.
      tab[k] = g && Math.abs(g.height - et.y) < 3 ? Math.max(et.y, g.height) : et.y;
    }
    return tab;
  });
  const placeCars = (time: number): void => {
    for (let i = 0; i < obstacles.length; i++) {
      const r = ETOILE_CAR_RINGS[i];
      const a = phases[i] - (ETOILE_CAR_SPEED / r) * time;
      const u = ((((a / (Math.PI * 2)) % 1) + 1) % 1) * CAR_Y_STEPS;
      const k0 = Math.floor(u) % CAR_Y_STEPS;
      const tab = carY[i];
      const y = tab[k0] + (tab[(k0 + 1) % CAR_Y_STEPS] - tab[k0]) * (u - Math.floor(u));
      const p = obstacles[i].position.set(et.x + Math.cos(a) * r, y, et.z + Math.sin(a) * r);
      // marche : dérivée de (cos a, sin a) avec a décroissant ⇒ (sin a, −cos a) ; +z local = avant
      _q.setFromAxisAngle(_up, Math.atan2(Math.sin(a), -Math.cos(a)));
      _m.compose(p, _q, _s);
      traffic.setMatrixAt(i, _m);
    }
    traffic.instanceMatrix.needsUpdate = true;
  };
  placeCars(0);
  track.addUpdater((_dt, time) => placeCars(time));

  const out: ParisTrack = Object.assign(track, { sampleGround, movingObstacles: obstacles, gameplay: gp });
  installStairsShortcut(out, layout);
  if (strike) {
    out.variant = 'strike';
    out.name = 'Paris — Grand Prix de l\u2019Étoile (jour de grève)';
    out.strike = buildParisStrike(out, buildParisLayout(false), layout);
  }
  return out;
}

/** Axe du raccourci des escaliers de la Butte (demi-cercle, y interpolé entre les deux branches). */
export function parisStairsPath(track: BuiltTrack, layout: LayoutResult): THREE.Vector3[] {
  const S = PARIS_STAIRS_SHORTCUT;
  const b = layout.centers.butte;
  const cx = b.x + S.dx;
  const sp = track.spline;
  const L = track.length;
  const p = new THREE.Vector3();
  const tg = new THREE.Vector3();
  const r = new THREE.Vector3();
  const mouth = (z: number): { pt: THREE.Vector3; s: number } => {
    const s = sp.project(_v.set(cx, 0, z)).t * L;
    sp.frameAt(s, p, tg, r);
    return { pt: p.clone().addScaledVector(r, S.mouthLat), s };
  };
  const a = mouth(b.z + S.entryDz);
  const e = mouth(b.z - b.r);
  const cz = (a.pt.z + e.pt.z) / 2;
  const rz = (a.pt.z - e.pt.z) / 2;
  const n = 14;
  const pts: THREE.Vector3[] = [];
  for (let k = 0; k <= n; k++) {
    const ang = ((90 + (180 * k) / n) * Math.PI) / 180;
    pts.push(new THREE.Vector3(cx + S.radius * Math.cos(ang), a.pt.y + ((e.pt.y - a.pt.y) * k) / n, cz + rz * Math.sin(ang)));
  }
  pts[0].x = a.pt.x;
  pts[n].x = e.pt.x;
  return pts;
}

function installStairsShortcut(track: ParisTrack, layout: LayoutResult): void {
  const S = PARIS_STAIRS_SHORTCUT;
  const path = parisStairsPath(track, layout);
  const entryT = track.project(path[0]).t;
  const exitT = track.project(path[path.length - 1]).t;
  const corridor = installShortcutCorridor(track, {
    path,
    halfWidth: S.halfWidth,
    entryT,
    exitT,
    surface: 'cobbles',
    grip: S.grip,
    speedMult: S.speedMult,
  });
  const hints = buildShortcutHints(track, {
    entryT,
    exitT,
    side: 'right',
    entryLateral: S.mouthLat,
    pathPoints: path,
    theme: 'paris',
    corridor,
    dirtWidth: 2 * S.halfWidth - 1,
    pathColors: [PARIS.stoneLight, PARIS.stoneShade],
  });
  installShortcutHints(track, [hints]);
}

/** Convertit les repères du tracé en paramètres t (pads, tremplins, boîtes, checkpoints, zones). */
function resolveGameplay(probe: BuiltTrack, layout: LayoutResult): ParisGameplay {
  const L = probe.length;
  const t = (name: string, offset = 0): number => {
    const m = layout.markers[name];
    const tt = probe.project(_v.set(m.x, m.y, m.z)).t;
    return ((((tt * L + offset) % L) + L) % L) / L;
  };
  const butte = layout.centers.butte;
  const crest = layout.markers.crest;
  return {
    ramps: [
      { t: t('quaiRamp', 30), launchUp: 11, height: 1.4 }, // petit : rampe de remontée du quai
      { t: t('crest', 4), launchUp: 16, height: 1.8 }, // grand : bascule de la Butte
    ],
    pads: [
      { t: t('champs', 80), lateral: -3 },
      { t: t('champs', 190), lateral: 3 },
      { t: t('eiffel', 56), lateral: 0 }, // sous la Tour Eiffel
    ],
    itemRows: [
      { t: t('champs', 135), count: 5 },
      { t: t('quais', 85), count: 4 },
      { t: t('elysee', 62), count: 4 },
    ],
    // 16 portes ; aucune dans l'épingle du Sacré-Cœur (raccourci légal des escaliers).
    checkpoints: [
      0,
      t('champs', 60),
      t('champs', 230),
      t('etoile', 70),
      t('etoile', 160),
      t('iena', 40),
      t('pontIena', 80),
      t('eiffel', 90),
      t('notreDame', 15),
      t('notreDame', 65),
      t('slalom2', 20),
      t('mm2', 40),
      t('mm4', 20),
      t('descent', 40),
      t('descent', 150),
      t('elysee', 40),
    ],
    cobbles: [t('montmartre', 0), t('crest', 0)],
    stairs: { ax: butte.x, az: butte.z, bx: crest.x + 2, bz: butte.z, r: 13, t0: t('butteIn', 0), t1: t('crest', 12) },
    etoile: { x: layout.centers.etoile.x, z: layout.centers.etoile.z, y: layout.markers.etoile.y, r: layout.centers.etoile.r },
  };
}
