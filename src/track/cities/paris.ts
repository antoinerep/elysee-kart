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
 *  (terre-plein infranchissable) → grand tremplin à la bascule → descente → Palais de l'Élysée
 *  → rue Royale (virage à gauche R 30 ; raccourci : Galerie de la Madeleine, passage couvert à pads) → Concorde.
 *
 * Géographie compressée et assumée (DESIGN §7). Repère carte : x = est, z = sud.
 */
import * as THREE from 'three';
import type { GroundHit, TrackCreateOptions, TrackData, TrackProjection } from '../../core/types';
import { KART_RADIUS } from '../../physics/tuning';
import { cityMeta } from '../cityMeta';
import { buildTrack, type BuiltTrack } from '../TrackBuilder';
import { buildParisLayout, type LayoutResult } from '../props/paris/layout';
import { decorateParis } from '../props/paris/decor';
import { PARIS } from '../props/paris/kit';
import { hintSteps, installShortcutCorridor, installShortcutHints, type ShortcutCorridor } from '../shortcutHints';
import { dropFlat, weldSteps } from '../props/common/simplify';
import { SOL } from '../props/paris/ville';
import { bakeInstances, cullByRange, splitInstances, splitIntoSectors } from '../props/common/sectors';
import { buildParisStrike, type ParisStrikeInfo } from '../props/paris/strike';
import { DOUANE, installDouane } from '../props/paris/douane';
import { PARIS_PASSAGE, parisPassagePath, passagePads, passagePillars } from '../props/paris/passage';
import { addCrotte, type CrotteSpot } from '../props/common/crotte';
import { runSteps, type Steps } from '../../core/steps';

/** Crotte géante signature : sur les toits de zinc, face à la sortie de l’épicerie. */
const CROTTE: CrotteSpot = { x: 96.5, y: 25.2, z: -10, face: [70, 64], size: 14, light: 'mini' };

export { PARIS_PASSAGE, parisPassagePath } from '../props/paris/passage';

export const meta = cityMeta('paris');

export const PARIS_ROAD_HALF_WIDTH = 9;
export const PARIS_WALL_HALF_WIDTH = 15;
/** Talus court : la ville est faite de trottoirs/esplanades posés au niveau de la route. */
const EMBANKMENT = 12;
const GROUND_Y = -3;
/** Échantillons de la spline (pas ≈ 1,1 m, comme les autres circuits) : budget de triangles du terrain. */
const SAMPLES = 2000;

/** Surfaces (DESIGN §7.6 + recommandations de types.ts). */
export const PARIS_COBBLES_GRIP = 0.8;
export const PARIS_COBBLES_SPEED = 0.95;
/** Terre-plein de l'épingle du Sacré-Cœur : demi-épaisseur (m) du mur bas entre les deux branches. */
export const PARIS_BUTTE_MEDIAN_HALF = 1.0;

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
  /** Épingle du Sacré-Cœur : plage t des deux branches proches (séparées par le terre-plein, sans porte). */
  butte: { t0: number; t1: number };
  /** Centre, hauteur et rayon du rond-point de l'Étoile. */
  etoile: { x: number; z: number; y: number; r: number };
}

/** Raccourci de la Galerie de la Madeleine résolu (tests, décor). */
export interface ParisPassage {
  path: THREE.Vector3[];
  entryT: number;
  exitT: number;
  length: number;
  corridor: ShortcutCorridor;
  /** Pads : centre, direction (unitaire, sens de la course), demi-longueur, demi-largeur. */
  pads: Array<{ center: THREE.Vector3; dir: THREE.Vector3; halfLength: number; halfWidth: number }>;
  /** Colonnes de fonte (obstacles fixes, aussi dans `movingObstacles`). */
  pillars: Array<{ position: THREE.Vector3; radius: number }>;
}

export interface ParisTrack extends BuiltTrack {
  gameplay: ParisGameplay;
  passage: ParisPassage;
  movingObstacles: { position: THREE.Vector3; radius: number }[];
  /** Variante « jour de grève » : rue barrée et décor (absent en variante normale). */
  strike?: ParisStrikeInfo;
}

const _v = new THREE.Vector3();

export function* trackSteps(opts?: TrackCreateOptions): Steps<TrackData> {
  return yield* parisSteps(opts);
}

export function createTrack(opts?: TrackCreateOptions): TrackData {
  return runSteps(trackSteps(opts));
}

/** Variante typée (tests). `variant: 'strike'` → Paris un jour de grève (descente barrée, détour). */
export function* parisSteps(opts?: TrackCreateOptions): Steps<ParisTrack> {
  // propres à cette construction : une autre peut avancer entre deux étapes (core/steps.ts)
  const _v = new THREE.Vector3();
  const strike = opts?.variant === 'strike';
  const layout = buildParisLayout(strike);
  yield;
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
  yield;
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
      asphalt: 0x4d5057,
      roadLine: 0xf1ede4,
      curbA: 0x1d4fbf,
      curbB: 0xf1ede4,
      offroad: 0xc4b89f,
      grass: SOL.talus,
      wallColors: [PARIS.stone, PARIS.stone, PARIS.zinc],
      wallTop: PARIS.stoneShade,
    },
  });
  yield;

  const L = track.length;
  // Grève : la rue barrée (axe d'origine de la descente, entre l'entrée et la sortie du détour) reste dégagée.
  const exclusions: Array<{ x: number; z: number; r: number }> = [];
  if (strike) {
    const a = layout.markers.greveIn;
    const b = layout.markers.greveEnd;
    for (let x = a.x + 12; x <= b.x - 6; x += 8) exclusions.push({ x, z: a.z, r: 12 });
  }
  // Galerie de la Madeleine : axe (hauteur du sol aux embouchures) partagé par le décor et la physique.
  const passagePath = parisPassagePath(layout, (x, z) => track.sampleGround(x, z)?.height ?? null);
  const sOf = (name: string, offset = 0): number => {
    const m = layout.markers[name];
    if (!m) throw new Error(`Paris : repère inconnu ${name}`);
    return (((track.project(_v.set(m.x, m.y, m.z)).t * L + offset) % L) + L) % L;
  };
  // Grève : la rue est au cortège, pas de péage.
  const douane = strike ? undefined : sOf('eiffel', DOUANE.at);
  const { traffic } = yield* decorateParis({
    track,
    layout,
    exclusions,
    passage: { path: passagePath, pillars: passagePillars(passagePath) },
    douane,
    s: sOf,
  });

  // --- Requête de sol enrichie : pavés de Montmartre.
  // NB (à factoriser dans TrackBuilder) : des « zones de surface » déclaratives (plage de t ou
  // capsule, + grip/speedMult) éviteraient cette enveloppe par ville.
  const baseSample = track.sampleGround;
  const [cobT0, cobT1] = gp.cobbles;
  const sampleGround = (x: number, z: number): GroundHit | null => {
    const hit = baseSample(x, z);
    if (!hit) return null;
    // grip/speedMult déjà réécrits par TrackSpline.sampleGround (bonus de dévers) : on les module (×).
    if (hit.surface === 'road') {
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
    for (let i = 0; i < ETOILE_CAR_RINGS.length; i++) {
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

  const withGround = Object.assign(track, { sampleGround, movingObstacles: obstacles, gameplay: gp });
  installButteMedian(withGround, layout);
  const out: ParisTrack = Object.assign(withGround, { passage: (yield* installPassage(withGround, passagePath)) });
  if (douane !== undefined) installDouane(out, douane);
  if (strike) {
    out.variant = 'strike';
    out.name = 'Paris — Grand Prix de l\u2019Étoile (jour de grève)';
    out.strike = yield* buildParisStrike(out, buildParisLayout(false), layout);
  }
  yield* splitForCulling(out);
  addCrotte(out.root, CROTTE);
  return out;
}

export function createParisTrack(opts?: TrackCreateOptions): ParisTrack {
  return runSteps(parisSteps(opts));
}

/** Distance (m) au-delà de laquelle un quartier de passants (moins de 8 px de haut) n'est plus dessiné. */
const CROWD_VIEW = 160;

/** Foule réduite en qualité basse (ombres coupées), comme dans common/crowd.ts (instances déjà mélangées) ; rien au loin. */
function thinCrowd(m: THREE.InstancedMesh): void {
  const n = m.count;
  const few = Math.ceil(n * 0.4);
  const ball = m.boundingSphere as THREE.Sphere;
  m.onBeforeRender = (renderer, _scene, camera) => {
    const e = camera.matrixWorld.elements;
    const dx = e[12] - ball.center.x * m.matrixWorld.elements[0]; // miroir : x symétrisé
    const dz = e[14] - ball.center.z;
    const reach = CROWD_VIEW + ball.radius;
    m.count = dx * dx + dz * dz > reach * reach ? 0 : renderer.shadowMap.enabled ? n : few;
  };
}

/**
 * Dernière passe de rendu (les raccourcis et la grève retouchent les maillages avant) : murs soudés, arbres et petit
 * mobilier fondus dans les props, props et passants découpés en secteurs, et gros maillages triés pour ne dessiner que
 * la partie visible (image et zone d'ombre).
 */
function* splitForCulling(track: BuiltTrack): Steps<void> {
  const merged: Record<string, number> = { parisProps: 300 };
  const walls = track.root.getObjectByName('structures') as THREE.Mesh | undefined;
  if (walls) {
    yield* weldSteps(walls.geometry);
    dropFlat(walls.geometry);
  }
  const list: THREE.Mesh[] = [];
  track.root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) list.push(o as THREE.Mesh);
  });
  const props = list.find((m) => m.name === 'parisProps');
  yield;
  const small = ['treesClipped', 'treesRound', 'davioudBenches', 'topiary', 'bouquinistes', 'lamps'];
  if (props) bakeInstances(props, list.filter((m): m is THREE.InstancedMesh => (m as THREE.InstancedMesh).isInstancedMesh && small.includes(m.name)));
  yield;
  const whole = ['terrain', 'parisVille', 'parisGround', 'structures', 'paris:strike'];
  for (const m of list) {
    if (merged[m.name]) for (const part of splitIntoSectors(m, merged[m.name])) cullByRange(part);
    else if (whole.includes(m.name)) cullByRange(m);
  }
  yield;
  const people = list.find((m) => m.name === 'passants') as THREE.InstancedMesh | undefined;
  if (people) for (const m of splitInstances(people, 400, 12)) thinCrowd(m);
}

/**
 * Raccourci de la Galerie de la Madeleine (cf. props/paris/passage.ts) : couloir physique (sol 'road', murs = devantures), deux pads de
 * boost dans le passage, colonnes de fonte (obstacles fixes) à la corde du virage central, indices (tracts
 * dorés, plaque de rue, brèche) et `track.shortcuts` (minimap, pièces, bots).
 */
function* installPassage(
  track: BuiltTrack & { movingObstacles: { position: THREE.Vector3; radius: number }[] },
  path: THREE.Vector3[],
): Steps<ParisPassage> {
  const S = PARIS_PASSAGE;
  let length = 0;
  for (let i = 1; i < path.length; i++) length += path[i].distanceTo(path[i - 1]);
  const entryT = track.project(path[0]).t;
  const exitT = track.project(path[path.length - 1]).t;
  const corridor = installShortcutCorridor(track, {
    path,
    halfWidth: S.halfWidth,
    entryT,
    exitT,
    surface: 'road',
    grip: 1,
    speedMult: 1,
  });

  // Pads de boost (rectangles orientés le long du passage) : la requête de sol y renvoie 'boost'.
  const pads = passagePads(path);
  const corridorSample = track.sampleGround;
  track.sampleGround = (x: number, z: number): GroundHit | null => {
    const hit = corridorSample(x, z);
    if (!hit || hit.surface === 'ramp') return hit;
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      const dx = x - p.center.x;
      const dz = z - p.center.z;
      const u = dx * p.dir.x + dz * p.dir.z;
      const v = -dx * p.dir.z + dz * p.dir.x;
      if (u >= -p.halfLength && u <= p.halfLength && v >= -p.halfWidth && v <= p.halfWidth) {
        hit.surface = 'boost';
        break;
      }
    }
    return hit;
  };
  addPadVisuals(track, pads);

  // Colonnes de fonte : obstacles fixes (même collision que la circulation de l'Étoile).
  const pillars = passagePillars(path).map((p) => ({ position: p, radius: S.pillarRadius }));
  for (const pl of pillars) track.movingObstacles.push(pl);
  yield;

  const hints = yield* hintSteps(track, {
    entryT,
    exitT,
    side: 'left',
    entryLateral: S.mouthLat,
    pathPoints: path,
    theme: 'paris',
    name: S.name,
    hintText: S.name,
    corridor,
    dirtPath: false,
  });
  installShortcutHints(track, [hints]);
  return { path, entryT, exitT, length, corridor, pads, pillars };
}

/**
 * Chevrons des pads du passage : ajoutés à la géométrie du maillage `boostPads` du circuit (même matériau
 * animé, aucun draw call en plus). UV : u en travers (0..1), v le long (1 chevron / 2 m).
 */
function addPadVisuals(track: BuiltTrack, pads: ParisPassage['pads']): void {
  const mesh = track.root.getObjectByName('boostPads') as THREE.Mesh | undefined;
  if (!mesh) return;
  const g = mesh.geometry;
  const pos = Array.from(g.getAttribute('position').array as Float32Array);
  const nor = Array.from(g.getAttribute('normal').array as Float32Array);
  const uv = Array.from(g.getAttribute('uv').array as Float32Array);
  for (const p of pads) {
    const rx = -p.dir.z;
    const rz = p.dir.x;
    const steps = 6;
    for (let k = 0; k < steps; k++) {
      const u0 = -p.halfLength + (2 * p.halfLength * k) / steps;
      const u1 = u0 + (2 * p.halfLength) / steps;
      const corner = (u: number, v: number): [number, number, number] => {
        const x = p.center.x + p.dir.x * u + rx * v;
        const z = p.center.z + p.dir.z * u + rz * v;
        const h = track.sampleGround(x, z);
        return [x, (h ? h.height : p.center.y) + 0.05, z];
      };
      const q0 = corner(u0, -p.halfWidth);
      const q1 = corner(u1, -p.halfWidth);
      const q2 = corner(u1, p.halfWidth);
      const q3 = corner(u0, p.halfWidth);
      const va = (u0 + p.halfLength) / 2;
      const vb = (u1 + p.halfLength) / 2;
      // u = 0 à gauche (v = −hw, comme TrackBuilder), 1 à droite
      const verts: Array<[number[], number, number]> = [
        [q0, 0, va],
        [q2, 1, vb],
        [q1, 0, vb],
        [q0, 0, va],
        [q3, 1, va],
        [q2, 1, vb],
      ];
      // orientation : normale vers le haut
      const e1x = q2[0] - q0[0];
      const e1z = q2[2] - q0[2];
      const e2x = q1[0] - q0[0];
      const e2z = q1[2] - q0[2];
      const up = e1z * e2x - e1x * e2z >= 0;
      const order = up ? [0, 1, 2, 3, 4, 5] : [0, 2, 1, 3, 5, 4];
      for (const o of order) {
        const [q, u, v] = verts[o];
        pos.push(q[0], q[1], q[2]);
        nor.push(0, 1, 0);
        uv.push(u, v);
      }
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  g.computeBoundingBox();
}

/**
 * Terre-plein de l'épingle du Sacré-Cœur : les deux branches (26 m d'axe à axe) ont des bandes de murs qui se
 * chevauchent ; sans butée, on passerait d'une branche à l'autre en coupant l'épingle. On enveloppe `project`
 * pour qu'un mur bas (épaisseur 2·PARIS_BUTTE_MEDIAN_HALF) sépare les branches sur toute la zone de chevauchement.
 */
function installButteMedian(track: BuiltTrack, layout: LayoutResult): void {
  const h = layout.centers.butte;
  const zc = h.z;
  const x0 = h.x + 2;
  const x1 = h.x + 44;
  const reach = PARIS_BUTTE_MEDIAN_HALF + KART_RADIUS;
  const limit = track.wallHalfWidth - KART_RADIUS;
  const baseProject = track.project;
  const out: TrackProjection = { t: 0, point: new THREE.Vector3(), tangent: new THREE.Vector3(1, 0, 0), lateral: 0 };
  track.project = (p: THREE.Vector3): TrackProjection => {
    const pr = baseProject(p);
    const dz = p.z - zc;
    if (p.x < x0 || p.x > x1 || dz >= reach || dz <= -reach) return pr;
    // Normale de poussée : vers la branche du côté où se trouve le point.
    const nz = dz >= 0 ? 1 : -1;
    const depth = reach - Math.abs(dz);
    const tx = pr.tangent.x >= 0 ? 1 : -1;
    // droite = (−tz, 0, tx) = (0, 0, tx) ; poussée = −côté·droite ⇒ côté = −signe(droite·n)
    const side = -(tx * nz);
    const lat = side * (limit + depth);
    out.t = pr.t;
    out.tangent.set(tx, 0, 0);
    out.lateral = lat;
    out.point.set(p.x, pr.point.y, p.z - tx * lat);
    return out;
  };
}

/** Convertit les repères du tracé en paramètres t (pads, tremplins, boîtes, checkpoints, zones). */
function resolveGameplay(probe: BuiltTrack, layout: LayoutResult): ParisGameplay {
  const L = probe.length;
  const t = (name: string, offset = 0): number => {
    const m = layout.markers[name];
    const tt = probe.project(_v.set(m.x, m.y, m.z)).t;
    return ((((tt * L + offset) % L) + L) % L) / L;
  };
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
    // 16 portes ; aucune dans l'épingle du Sacré-Cœur (branches proches, séparées par le terre-plein).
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
    butte: { t0: t('butteIn', 0), t1: t('crest', 12) },
    etoile: { x: layout.centers.etoile.x, z: layout.centers.etoile.z, y: layout.markers.etoile.y, r: layout.centers.etoile.r },
  };
}
