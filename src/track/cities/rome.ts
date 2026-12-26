/**
 * Rome — « Circuito dei Sette Colli » (M4, DESIGN.md §7.7), ≈ 1 990 m.
 *
 * Tracé « tortue » (lignes droites + arcs de cercle) dans le sens de la course, depuis la ligne
 * (t = 0) sur l'esplanade du Colisée, cap +X :
 *   start/colosseo  demi-tour à gauche R 60 autour du Colisée (côté effondré vu de la grille)
 *   via             Via dei Fori Imperiali, 240 m : pads 1 et 2, Forum romain à gauche
 *   venezia         Piazza Venezia, ½ tour à droite R 35 devant le Vittoriano ; RACCOURCI : la bande
 *                   intérieure (forum de Trajan) est en terre (surface 'dirt'), tambours de colonnes
 *   alley…corso     ruelles PAVÉES (surface 'cobbles') + 4 scooters en va-et-vient, Fontaine de Trevi
 *   navona*         Piazza Navona : boucle autour des 3 fontaines (R 25 ×2 ⇒ deux drifts)
 *   tevere/quay     quai bas du Tibre (platanes) ; petit tremplin (11) en dos d'âne ; pont des Anges
 *   spiral          rampe hélicoïdale de Castel Sant'Angelo : ½ tour à gauche R 28, +5 m (+3 m avant)
 *   bastion         palier au sommet (8 m) : GRAND TREMPLIN (16) vers la Via della Conciliazione
 *   conciliazione   descente de 8 m (8 %, pentes < 10 % après lissage de la spline)
 *   sanpietro       place Saint-Pierre, ½ tour R 45 dans la colonnade (obélisque au centre) ; pad 3
 *   circo           Circo Massimo (gradins herbeux), retour au Colisée
 *
 * Écarts assumés vs §7.7 (contraintes du TrackBuilder, cf. rapport) :
 *  - la rampe hélicoïdale fait ½ tour (et non ¾) : un ¾ de tour croise sa propre entrée, or le
 *    sol est 2D (une seule portion de piste par point (x, z)) ;
 *  - ruelles : la largeur de route est globale (R 9 / murs 13) ; l'étroitesse est suggérée par les
 *    façades posées au ras des murs. À factoriser : demi-largeur variable par section.
 *
 * Ville continue (tracé/gameplay inchangés) : rangées mitoyennes, quartiers, Tibre, sols et passants sont dans
 * `props/rome/ville.ts`, façades et horizon dans `town.ts`, mobilier dans `street.ts`. La dernière passe de rendu
 * (`finishMeshes`) soude, texture et découpe les maillages.
 *
 * Variante `antique` (DESIGN §7.0.0 decies) : « Rome antique », `props/rome/antique*.ts`. Tracé, sols, obstacles et
 * éléments de jeu identiques ; monuments, façades, habits et passants changent, rien d'aujourd'hui n'est construit.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GroundHit, TrackCreateOptions, TrackData, TrackProjection } from '../../core/types';
import { cityMeta } from '../cityMeta';
import { KART_RADIUS, RAMP_LAUNCH_UP_BIG, RAMP_LAUNCH_UP_SMALL } from '../../physics/tuning';
import { buildTrack, createToonMaterial, mulberry32, type BuiltTrack, type TrackSpline } from '../TrackBuilder';
import { Kit, ROME, placeY } from '../props/rome/kit';
import { buildColosseum, buildVittoriano, makeOutlineGeometry } from '../props/rome/heroes';
import {
  CASTEL_RADIUS,
  archFlanks,
  buildBasilica,
  buildCastel,
  buildCircoTerraces,
  buildForum,
  buildNavonaFountains,
  buildPalatine,
  buildPonte,
  buildPonteSisto,
  buildSantAgnese,
  buildStPeterPiazza,
  buildTrajanColumn,
  buildTrevi,
  obelisk,
  type ColumnInstance,
} from '../props/rome/monuments';
import {
  columnGeometry,
  cypressGeometry,
  makeInstanced,
  pineGeometry,
  planeTreeGeometry,
  type Placement,
} from '../props/rome/instanced';
import { SCOOTER_COLORS, ScooterTraffic, type ScooterRoute } from '../props/rome/scooters';
import { addAntique, type AntiqueInfo, type AntiqueSite, type StallSpot } from '../props/rome/antique';
import { ANT, LOOKS, PaintedKit, aqueduct, honorColumn, marbleBench, stall, temple, torch, triumph } from '../props/rome/antiqueKit';
import { basilica, capitol, circus, colosseumDress, domeTemple, forum, mausoleum, nymphaeum, palace, roundTemple } from '../props/rome/antiqueMonuments';
import { buildRomeDetails, type RomeDetails } from '../props/rome/details';
import { barge, campanile, church, lamp, planter, table, vaults } from '../props/rome/street';
import { BORGO, CENTRO, LAND_Y, LUNGO, RIONE, RomeVille, TIBER, groundKind, type Casa } from '../props/rome/ville';
import { addPigeons } from '../props/common/crowd';
import { lightenMeshes } from '../props/common/compact';
import { createGroundDetail, dropUndersides, keepTriangles, coordSteps } from '../props/common/groundDetail';
import { cullBeyond, splitInstances, splitIntoSectors } from '../props/common/sectors';
import { weldSteps } from '../props/common/simplify';
import { DirectBatch, PropKit } from '../props/londres/kit';
import { bench, ledge } from '../props/londres/street';
import { buildTrastevere, piazzaExclusions, type PiazzaResult } from '../props/rome/piazza';
import {
  FORUM_CUT_DRUM,
  ForumCut,
  buildForumCutDecor,
  carveForumCutWalls,
  forumCutControl,
  forumCutDrumPosition,
} from '../props/rome/forumCut';
import { hintSteps, installShortcutHints } from '../shortcutHints';
import { appendShortcutPadMeshes, inShortcutPad, resolveShortcutPads, type ResolvedShortcutPad } from '../shortcutPads';
import { addCrotte, type CrotteSpot } from '../props/common/crotte';
import { runSteps, type Steps } from '../../core/steps';

/** Crotte géante signature : sur un toit-terrasse, face au virage. */
const CROTTE: CrotteSpot = { x: -237, y: 16.2, z: -376, face: [-180, -350], size: 13, light: 'mini' };

export const meta = cityMeta('rome');

// ---------------------------------------------------------------------------
// Tracé
// ---------------------------------------------------------------------------

/** ['S', longueur, Δy, tag] | ['A', rayon, angle° (+ droite / − gauche), Δy, tag] */
type Seg = readonly ['S', number, number, string] | readonly ['A', number, number, number, string];

export const ROME_SEGMENTS: readonly Seg[] = [
  ['S', 30, 0, 'start'],
  ['A', 60, -180, 0, 'colosseo'],
  ['S', 240, 0, 'via'],
  ['A', 35, 180, 0, 'venezia'],
  ['S', 30, 0, 'alley'],
  ['A', 30, -40, 0, 'alley2'],
  ['S', 20, 0, 'alley3'],
  ['A', 30, 40, 0, 'alley4'],
  ['S', 20, 0, 'alley5'],
  ['A', 25, -90, 0, 'trevi'],
  ['S', 10, 0, 'trevi2'],
  ['A', 25, -90, 0, 'trevi3'],
  ['S', 60, 0, 'corso'],
  ['A', 25, 90, 0, 'navonaE'],
  ['S', 30, 0, 'navona'],
  ['A', 25, -180, 0, 'navonaN'],
  ['S', 30, 0, 'navonaW'],
  ['A', 25, 90, 0, 'navonaS'],
  ['S', 30, 0, 'tevere'],
  ['A', 35, -90, 0, 'tevere2'],
  ['S', 250, 0, 'quay'],
  ['S', 69.9, 3, 'quayUp'],
  ['A', 28, -180, 5, 'spiral'],
  ['S', 10, 0, 'bastion'],
  ['S', 100, -8, 'conciliazione'],
  ['A', 45, 180, 0, 'sanpietro'],
  ['A', 32, -90, 0, 'ret'],
  ['S', 153.1, 0, 'circo'],
];

export interface SegInfo {
  tag: string;
  /** Abscisses (m, tortue) de début/fin. */
  s0: number;
  s1: number;
  /** Centre de l'arc (x, z) si arc. */
  center?: { x: number; z: number };
  radius?: number;
}

export interface RomeLayout {
  points: Array<[number, number, number]>;
  length: number;
  segs: Map<string, SegInfo>;
}

/** Déroule la tortue : points de contrôle + abscisses de chaque séquence. */
export function computeRomeLayout(): RomeLayout {
  let x = 0;
  let z = 0;
  let y = 0;
  let th = 0;
  let s = 0;
  const points: Array<[number, number, number]> = [[0, 0, 0]];
  const segs = new Map<string, SegInfo>();
  for (const seg of ROME_SEGMENTS) {
    if (seg[0] === 'S') {
      const [, len, dy, tag] = seg;
      const n = Math.max(1, Math.round(len / 12));
      for (let i = 1; i <= n; i++) {
        points.push([x + (Math.cos(th) * len * i) / n, y + (dy * i) / n, z + (Math.sin(th) * len * i) / n]);
      }
      segs.set(tag, { tag, s0: s, s1: s + len });
      x += Math.cos(th) * len;
      z += Math.sin(th) * len;
      y += dy;
      s += len;
    } else {
      const [, r, deg, dy, tag] = seg;
      const sg = deg > 0 ? 1 : -1;
      const cx = x - r * Math.sin(th) * sg;
      const cz = z + r * Math.cos(th) * sg;
      const a0 = Math.atan2(z - cz, x - cx);
      const tot = (deg * Math.PI) / 180;
      const n = Math.max(2, Math.round(Math.abs(deg) / 15));
      for (let i = 1; i <= n; i++) {
        const a = a0 + (tot * i) / n;
        points.push([cx + r * Math.cos(a), y + (dy * i) / n, cz + r * Math.sin(a)]);
      }
      const len = Math.abs(tot) * r;
      segs.set(tag, { tag, s0: s, s1: s + len, center: { x: cx, z: cz }, radius: r });
      x = cx + r * Math.cos(a0 + tot);
      z = cz + r * Math.sin(a0 + tot);
      y += dy;
      th += tot;
      s += len;
    }
  }
  // Le dernier point rejoint le premier : la courbe est fermée, on le retire.
  const last = points[points.length - 1];
  if (Math.hypot(last[0], last[2]) < 1) points.pop();
  return { points, length: s, segs };
}

export const ROME_LAYOUT = computeRomeLayout();

function seg(tag: string): SegInfo {
  const info = ROME_LAYOUT.segs.get(tag);
  if (!info) throw new Error(`rome : séquence inconnue ${tag}`);
  return info;
}

/** t normalisé d'une abscisse « tortue » (m). */
export function romeT(s: number): number {
  const t = s / ROME_LAYOUT.length;
  return ((t % 1) + 1) % 1;
}

/** t à une fraction d'une séquence. */
export function romeTAt(tag: string, frac: number): number {
  const g = seg(tag);
  return romeT(g.s0 + (g.s1 - g.s0) * frac);
}

const ROAD_HALF_WIDTH = 9;
const WALL_HALF_WIDTH = 13;
const EMBANKMENT = 22;
/** Couleur des talus et de la nappe de TrackBuilder : sert à les reconnaître pour les remplacer. */
const ROME_VERGE = 0xc8b88e;

/** M3/M4 — Surfaces spéciales (valeurs recommandées par types.ts ; à déplacer dans physics/tuning.ts). */
export const ROME_COBBLE_GRIP = 0.8;
export const ROME_COBBLE_SPEED_MULT = 0.95;
/** Terre du Forum (raccourci) : grip ×0,85 (§7.7) ; vmax ×0,8 ⇒ rentable surtout en boost. */
export const ROME_DIRT_GRIP = 0.85;
export const ROME_DIRT_SPEED_MULT = 0.8;
/**
 * v0.3 — Raccourci du Forum de Trajan (couloir de terre autour de la colonne) : terre « tassée »,
 * grip ×0,85, vmax ×0,92 (terre tassée ; 'dirt' recommandé 0,9). Gain ≈ 1 s en ligne idéale.
 */
export const ROME_FORUM_CUT_GRIP = 0.85;
export const ROME_FORUM_CUT_SPEED_MULT = 0.92;
/**
 * Retour PO (« des turbos dans les passages secrets qui ne raccourcissent pas beaucoup », docs/SHORTCUTS.md) :
 * pad de boost en sortie du tour de la colonne, dans la ligne droite vers les ruelles. `fromWallOut` = début
 * du pad avant la brèche de sortie (m, le long du couloir) ; v = tracé conseillé (−0,8).
 */
export const ROME_FORUM_CUT_PADS = [{ fromWallOut: 24, v: -0.8, length: 8, halfWidth: 2 }] as const;

export const ROME_RAMPS = [
  { t: romeT(seg('quay').s0 + 120), launchUp: RAMP_LAUNCH_UP_SMALL, height: 1.4 },
  { t: romeT(seg('bastion').s0 + 2), launchUp: RAMP_LAUNCH_UP_BIG, height: 1.8 },
] as const;

export const ROME_PADS = [
  { t: romeT(seg('via').s0 + 50), lateral: -3 },
  { t: romeT(seg('via').s0 + 150), lateral: 3 },
  { t: romeT(seg('sanpietro').s1 - 14), lateral: 0 },
] as const;

export const ROME_ITEM_ROWS = [
  { t: romeT(seg('via').s0 + 100), count: 4 },
  { t: romeT(seg('quay').s0 + 60), count: 5 },
  { t: romeT(seg('circo').s0 + 90), count: 4 },
] as const;

/**
 * 15 portes : une par séquence, resserrées autour de Piazza Venezia (raccourci du Forum : entrée,
 * apex, sortie), de Navona et de la rampe, pour qu'aucune coupe ne saute une portion.
 */
export const ROME_CHECKPOINTS: readonly number[] = [
  0,
  romeTAt('colosseo', 0.5),
  romeTAt('via', 0.5),
  romeTAt('venezia', 0),
  romeTAt('venezia', 0.5),
  romeTAt('venezia', 1),
  romeTAt('alley4', 0.5),
  romeTAt('trevi3', 1),
  romeTAt('navonaN', 0.5),
  romeTAt('tevere2', 1),
  romeTAt('quay', 0.6),
  romeTAt('spiral', 0.5),
  romeTAt('conciliazione', 1),
  romeTAt('sanpietro', 0.5),
  romeTAt('circo', 0.15),
];

/** Zones de surface (t0..t1) : pavés des ruelles, terre du Forum de Trajan (bande intérieure). */
export const ROME_COBBLES = { t0: romeTAt('alley', 0), t1: romeTAt('corso', 1) } as const;
export const ROME_FORUM_DIRT = { t0: romeT(seg('via').s1 - 40), t1: romeTAt('venezia', 0.75) } as const;

// ---------------------------------------------------------------------------
// Zones de surface (enveloppe de sampleGround)
// ---------------------------------------------------------------------------

/**
 * Localisateur restreint à une plage d'échantillons de la spline (sans allocation) : renvoie le
 * latéral signé si (x, z) appartient à la portion [i0, i1], NaN sinon. Les portions non adjacentes
 * étant séparées de > 2·(W + 4) m, le plus proche dans la plage est le plus proche global.
 */
class ZoneLocator {
  private readonly minX: number;
  private readonly maxX: number;
  private readonly minZ: number;
  private readonly maxZ: number;
  private readonly accept: number;

  constructor(
    private readonly sp: TrackSpline,
    private readonly i0: number,
    private readonly i1: number,
  ) {
    let a = Infinity;
    let b = -Infinity;
    let c = Infinity;
    let d = -Infinity;
    for (let i = i0; i <= i1; i++) {
      a = Math.min(a, sp.px[i]);
      b = Math.max(b, sp.px[i]);
      c = Math.min(c, sp.pz[i]);
      d = Math.max(d, sp.pz[i]);
    }
    const m = sp.wallHalfWidth + 2;
    this.minX = a - m;
    this.maxX = b + m;
    this.minZ = c - m;
    this.maxZ = d + m;
    this.accept = (sp.wallHalfWidth + 1) ** 2;
  }

  lateral(x: number, z: number): number {
    if (x < this.minX || x > this.maxX || z < this.minZ || z > this.maxZ) return NaN;
    const sp = this.sp;
    let best = -1;
    let bestD = Infinity;
    const lo = Math.max(0, this.i0 - 6);
    const hi = Math.min(sp.n - 1, this.i1 + 6);
    for (let i = lo; i <= hi; i++) {
      const dx = sp.px[i] - x;
      const dz = sp.pz[i] - z;
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best < this.i0 || best > this.i1 || bestD > this.accept) return NaN;
    return (x - sp.px[best]) * -sp.tz[best] + (z - sp.pz[best]) * sp.tx[best];
  }
}

/** Pads du couloir du Forum (repère local du couloir). */
export function forumCutPads(cut: ForumCut): ResolvedShortcutPad[] {
  return resolveShortcutPads(ROME_FORUM_CUT_PADS.map((p) => ({ u0: cut.uWallOut - p.fromWallOut, v: p.v, length: p.length, halfWidth: p.halfWidth })));
}

function installSurfaces(track: BuiltTrack, cut: ForumCut): void {
  const sp = track.spline;
  const idx = (t: number): number => Math.min(sp.n - 1, Math.max(0, Math.round(t * sp.n)));
  const cobbles = new ZoneLocator(sp, idx(ROME_COBBLES.t0), idx(ROME_COBBLES.t1));
  const forum = new ZoneLocator(sp, idx(ROME_FORUM_DIRT.t0), idx(ROME_FORUM_DIRT.t1));
  const R = track.roadHalfWidth;
  const W = track.wallHalfWidth;
  const wallLimit = W - KART_RADIUS;
  /** Décalage du latéral rapporté dans le couloir : |v| = demi-largeur − rayon ⇔ |lat| = wallLimit. */
  const latOffset = wallLimit - (cut.halfWidth - KART_RADIUS);
  const cutHit: GroundHit = {
    height: 0,
    normal: new THREE.Vector3(0, 1, 0),
    surface: 'dirt',
    grip: ROME_FORUM_CUT_GRIP,
    speedMult: ROME_FORUM_CUT_SPEED_MULT,
  };
  const padHit: GroundHit = { height: 0, normal: new THREE.Vector3(0, 1, 0), surface: 'boost', grip: 1, speedMult: 1 };
  const pads = forumCutPads(cut);
  const cutProj: TrackProjection = { t: 0, point: new THREE.Vector3(), tangent: new THREE.Vector3(0, 0, 1), lateral: 0 };
  const probe = new THREE.Vector3();
  track.project = (p: THREE.Vector3): TrackProjection => {
    const pr = sp.project(p);
    if (!cut.captures(p.x, p.z, pr.lateral, R, wallLimit)) return pr;
    const v = cut.v;
    const latRep = v + (v >= 0 ? latOffset : -latOffset);
    cutProj.t = cut.tAt(cut.u);
    cutProj.tangent.set(cut.tx, 0, cut.tz);
    // droite = (−tz, tx)
    cutProj.point.set(p.x + cut.tz * latRep, 0, p.z - cut.tx * latRep);
    cutProj.lateral = latRep;
    return cutProj;
  };
  track.sampleGround = (x: number, z: number): GroundHit | null => {
    const mainLat = sp.project(probe.set(x, 0, z)).lateral;
    if (cut.captures(x, z, mainLat, R, wallLimit)) {
      if (inShortcutPad(pads, cut.u, cut.v)) {
        padHit.normal.set(0, 1, 0);
        return padHit;
      }
      cutHit.normal.set(0, 1, 0);
      return cutHit;
    }
    const hit = sp.sampleGround(x, z);
    if (!hit) return null;
    // grip/speedMult déjà réécrits par TrackSpline.sampleGround (bonus de dévers) : on les module (×).
    if (hit.surface === 'road') {
      const lat = cobbles.lateral(x, z);
      if (lat === lat && Math.abs(lat) <= R) {
        hit.surface = 'cobbles';
        hit.grip = (hit.grip ?? 1) * ROME_COBBLE_GRIP;
        hit.speedMult = (hit.speedMult ?? 1) * ROME_COBBLE_SPEED_MULT;
      }
    } else if (hit.surface === 'offroad') {
      // virage à droite ⇒ l'intérieur (forum de Trajan) est à droite : latéral > 0
      const lat = forum.lateral(x, z);
      if (lat === lat && lat > R && lat <= W) {
        hit.surface = 'dirt';
        hit.grip = (hit.grip ?? 1) * ROME_DIRT_GRIP;
        hit.speedMult = (hit.speedMult ?? 1) * ROME_DIRT_SPEED_MULT;
      }
    }
    return hit;
  };
}

// ---------------------------------------------------------------------------
// Construction
// ---------------------------------------------------------------------------

export interface RomeTrack extends BuiltTrack {
  scooters: ScooterTraffic;
  /** v0.3 — Raccourci du Forum de Trajan (couloir autour de la colonne). */
  forumCut: ForumCut;
  /** Détails locaux (gelaterie, pizza al taglio, trattorie, Fiat 500, Vespa, chats, nasoni, linge). */
  details: RomeDetails;
  /** Emprises des immeubles de rue (fusionnés dans `romeTown`) : devantures, tests. */
  romeBuildings: Placement[];
  /** Immeubles des rangées qui bordent la piste. */
  palazzi: Casa[];
  ville: { houses: number; blocks: number; people: number };
  /** v2 — Piazza du Trastevere (« petit centre »). */
  trastevere: PiazzaResult & { x: number; z: number };
  /** Variante « Rome antique » : ce qu'elle a posé. `details` et `trastevere` n'existent alors pas. */
  antique?: AntiqueInfo;
}

export function* trackSteps(opts?: TrackCreateOptions): Steps<TrackData> {
  const old = opts?.variant === 'antique';
  const track = buildTrack({
    name: old ? 'Rome — Rome antique' : 'Rome — Circuito dei Sette Colli',
    controlPoints: ROME_LAYOUT.points,
    roadHalfWidth: ROAD_HALF_WIDTH,
    wallHalfWidth: WALL_HALF_WIDTH,
    embankmentWidth: EMBANKMENT,
    samples: 2400,
    ramps: ROME_RAMPS.map((r) => ({ t: r.t, lateral: 0, halfWidth: 4.5, length: 6, height: r.height, launchUp: r.launchUp })),
    boostPads: ROME_PADS.map((p) => ({ t: p.t, lateral: p.lateral, length: 8, halfWidth: 2 })),
    itemBoxRows: ROME_ITEM_ROWS.map((r) => ({ ...r })),
    checkpoints: [...ROME_CHECKPOINTS],
    // v2 : ciel bleu profond, brume dorée, soleil chaud d'après-midi (≠ Venise : ciel rose, brume lagunaire)
    environment: {
      skyColor: ROME.sky,
      fogColor: 0xf0dcb6,
      fogNear: 190,
      fogFar: 860,
      light: { sunColor: 0xffdcaa, sunIntensity: 2.75, hemiSky: 0xcfe4ff, hemiGround: 0xb98257, hemiIntensity: 1.3 },
    },
    palette: {
      asphalt: old ? 0x8f8069 : 0x5f5852,
      roadLine: old ? 0xa39479 : 0xf1e9d6,
      curbA: old ? ANT.red : ROME.terracotta,
      curbB: ROME.travertine,
      offroad: 0xcfb47e,
      grass: ROME_VERGE,
      wallColors: [ROME.travertine, 0xd6c39c],
      wallTop: 0xf2ebdd,
      rampA: 0xf2c230,
      rampB: 0x2a2522,
      rampSide: 0x3a332e,
    },
  }) as RomeTrack;
  yield;
  const cut = createForumCut(track.spline);
  track.forumCut = cut;
  installSurfaces(track, cut);
  appendShortcutPadMeshes(track, forumCutPads(cut), (u, v, out) => cut.pointAt(u, v, out));
  yield;
  carveForumCutWalls(cut, track.root.getObjectByName('structures') as THREE.Mesh | undefined);
  yield;
  const parts = yield* addDecor(track, old);
  const ville = parts.ville;
  if (old) {
    track.variant = 'antique';
    const info = yield* addAntique(track, parts.site as AntiqueSite);
    track.antique = info;
    track.ville.people = info.people;
    yield* addForumCutHints(track, cut, true);
    yield* finishMeshes(track, parts, true);
    yield* lighten(track);
    addCrotte(track.root, CROTTE);
    return track;
  }
  track.details = yield* buildRomeDetails(track, {
    sRange: (tag) => {
      const g = seg(tag);
      const k = track.length / ROME_LAYOUT.length;
      return [romeT(g.s0) * track.length, romeT(g.s0) * track.length + (g.s1 - g.s0) * k];
    },
    rand: mulberry32(1960),
    buildings: track.romeBuildings,
    groundY: (x, z) => ville.landY(x, z),
  });
  yield;
  addLife(track, ville);
  yield;
  yield* addForumCutHints(track, cut);
  yield* finishMeshes(track, parts);
  yield* lighten(track);
  addCrotte(track.root, CROTTE);
  return track;
}

export function createTrack(opts?: TrackCreateOptions): TrackData {
  return runSteps(trackSteps(opts));
}

function* lighten(track: RomeTrack): Steps<void> {
  for (const name of ['romePines', 'romePlaneTrees']) splitInstances(track.root.getObjectByName(name) as THREE.InstancedMesh, 250);
  yield* lightenMeshes(track.root, { structures: 28, romeTown: 28, terrain: 28, 'rome-details': 28 }, ['terrain', 'romeTown']);
}

/**
 * Couloir du raccourci : quitte la Via 33 m avant la place (latéral +6, côté intérieur), fait le tour
 * de la colonne Trajane (R 16, de 110° à 250°) et rejoint les ruelles au milieu de alley2.
 */
function createForumCut(sp: TrackSpline): ForumCut {
  const ven = seg('venezia');
  const via = seg('via');
  const a2 = seg('alley2');
  const at = (s: number, lat: number): THREE.Vector3 => {
    const f = frameAtS(sp, s);
    return f.p.clone().addScaledVector(f.r, lat).setY(0);
  };
  const c = ven.center ?? { x: -210, z: -155 };
  return new ForumCut(sp, forumCutControl(c, [at(via.s1 - 58, 1), at(via.s1 - 33, 6)], [at((a2.s0 + a2.s1) / 2, 6), at(a2.s1 + 8, 1.5)]));
}

/** Indices (module commun) : tracts, brèche signalée, scintillement, panneau « Scavi → ». */
function* addForumCutHints(track: RomeTrack, cut: ForumCut, old = false): Steps<void> {
  const sp = track.spline;
  const path: THREE.Vector3[] = [];
  for (let u = cut.uWallIn - 1.5; u <= cut.uWallOut + 1.5 + 1e-6; u += 6) path.push(cut.pointAt(u, u > cut.uWallIn + 8 && u < cut.uWallOut - 8 ? -0.8 : 0));
  path.push(cut.pointAt(cut.uWallOut + 1.5, 0));
  const entryLateral = sp.lateralOf(path[0].x, path[0].z);
  yield;
  const hints = yield* hintSteps(track, {
    entryT: cut.tAt(cut.uWallIn),
    exitT: cut.tAt(cut.uWallOut),
    side: 'right',
    entryLateral,
    pathPoints: path,
    theme: old ? 'antique' : 'rome',
    name: 'Forum de Trajan',
    hintText: old ? 'COMPENDIVM' : 'Scavi',
    carveWalls: false,
    dirtPath: false,
  });
  installShortcutHints(track, [hints]);
}

// ---------------------------------------------------------------------------
// Décor
// ---------------------------------------------------------------------------

interface Frame {
  p: THREE.Vector3;
  t: THREE.Vector3;
  r: THREE.Vector3;
}

function frameAtS(sp: TrackSpline, sTurtle: number): Frame {
  const f: Frame = { p: new THREE.Vector3(), t: new THREE.Vector3(), r: new THREE.Vector3() };
  sp.frameAt(romeT(sTurtle) * sp.length, f.p, f.t, f.r);
  return f;
}

/** Repère monde direct : origine `o`, z local = `zAxis` (horizontalisé), y vers le haut, x = y × z. */
function frameMatrix(o: THREE.Vector3, zAxis: THREE.Vector3): THREE.Matrix4 {
  const up = new THREE.Vector3(0, 1, 0);
  const z = zAxis.clone().setY(0).normalize();
  const x = new THREE.Vector3().crossVectors(up, z);
  return new THREE.Matrix4().makeBasis(x, up, z).setPosition(o);
}

/** Morceaux du décor fondus dans la chaussée et les murs par `finishMeshes`. */
interface DecorParts {
  ville: RomeVille;
  statics: THREE.Mesh;
  /** Rome antique : emplacements laissés à `addAntique`. */
  site?: AntiqueSite;
}

function* addDecor(track: RomeTrack, old = false): Steps<DecorParts> {
  const sp = track.spline;
  const R = track.roadHalfWidth;
  const W = track.wallHalfWidth;
  const rand = mulberry32(753);
  const props = new PropKit();
  const kit = old ? new PaintedKit(props.batch) : new Kit(props.batch);
  const water = new DirectBatch();
  const ground = new DirectBatch();
  yield;
  const cols: ColumnInstance[] = [];
  const ville = new RomeVille(track, props, mulberry32(1527), old);
  yield;
  // mobilier de rue : à part dans l'Antiquité (dessiné de près seulement)
  const street = old ? new PropKit() : props;
  const site: Partial<AntiqueSite> = { ville, street };
  const stalls: StallSpot[] = [];
  // Couloir du raccourci du Forum : rien de bâti ni planté dessus
  const cut = track.forumCut;
  for (let u = 0; u <= cut.len; u += 3) {
    const q = cut.pointAt(u, 0);
    if (sp.lateralOf(q.x, q.z) > W - 1) ville.reserveDisk(q.x, q.z, cut.halfWidth + 2.5);
  }
  const upV = new THREE.Vector3(0, 1, 0);

  // Repères clés issus du tracé
  const colo = seg('colosseo').center ?? { x: 30, z: -60 };
  const ven = seg('venezia').center ?? { x: -210, z: -155 };
  const castle = seg('spiral').center ?? { x: -303, z: 70 };
  const piazza0 = seg('sanpietro').center ?? { x: -230, z: -32 };
  const quayF = frameAtS(sp, seg('quay').s0 + 125);

  // --- Colisée (héros, LOD + outline)
  {
    const geo = old ? buildColosseum(true, colosseumDress) : buildColosseum();
    yield;
    site.colosseum = { x: colo.x, z: colo.z };
    const lod = makeHeroLod('colosseo', geo, track.materials.structure, 260, geo.shell);
    lod.position.set(colo.x, -0.1, colo.z);
    track.decor.add(lod);
    ville.reserveDisk(colo.x, colo.z, 33);
    for (const dx of [-14, 14]) ville.reserveDisk(colo.x + dx, colo.z, 28);
  }
  // --- Vittoriano (héros), façade vers la place (+x monde)
  {
    const front = ven.x - (seg('venezia').radius ?? 35) - W - 3;
    yield;
    if (old) capitol(kit, cols, placeY(front - 6, -0.1, ven.z, Math.PI / 2));
    else {
      const lod = makeHeroLod('vittoriano', buildVittoriano(), track.materials.structure, 280);
      lod.position.set(front - 10, -0.1, ven.z);
      lod.rotation.y = Math.PI / 2;
      track.decor.add(lod);
    }
    ville.reserve([[front - 41, ven.z - 54], [front + 1, ven.z - 54], [front + 1, ven.z + 54], [front - 41, ven.z + 54]]);
  }

  // --- Arc de Constantin, entre le Colisée et le Circo Massimo
  {
    const m = placeY(colo.x - 60, -0.1, colo.z + 30, Math.PI / 2);
    if (old) triumph(kit, m, 25, 7.4);
    else {
      kit.block(m, 0, 0, 0, 25, 16, 7.4, ROME.travertine);
      kit.block(m, 0, 16, 0, 25, 5, 7.4, ROME.travertineDark);
    }
    for (const side of old ? [] : [-1, 1]) {
      const fm = new THREE.Matrix4().multiplyMatrices(
        m,
        new THREE.Matrix4().makeBasis(new THREE.Vector3(side, 0, 0), upV, new THREE.Vector3(0, 0, side)).setPosition(0, 0, side * 3.73),
      );
      kit.archDecal(fm, 0, 0, 6.5, 7, new THREE.Color(ROME.arch), 4);
      kit.archDecal(fm, -8, 0, 3.2, 4.2, new THREE.Color(ROME.arch), 3);
      kit.archDecal(fm, 8, 0, 3.2, 4.2, new THREE.Color(ROME.arch), 3);
      for (const cx of [-10.6, -5, 5, 10.6]) kit.column(m, cx, 0, side * 4.4, 0.6, 15, 0xeee6d4);
    }
    if (!old) archFlanks(kit, m, 0, 0, 25, 7.4);
    ville.reserveDisk(colo.x - 60, colo.z + 30, 7);
    for (const dz of [-9, 9]) ville.reserveDisk(colo.x - 60, colo.z + 30 + dz, 5);
  }

  // --- Portique de départ (travertin, bannière verte/blanche/rouge neutre)
  {
    const f = frameAtS(sp, 0);
    const m = frameMatrix(f.p, f.t.clone().multiplyScalar(-1));
    const span = R + 1.8;
    kit.block(m, -span, 0, 0, 1.2, 7.5, 1.2, ROME.travertine);
    kit.block(m, span, 0, 0, 1.2, 7.5, 1.2, ROME.travertine);
    kit.block(m, 0, 7.5, 0, 2 * span + 1.6, 1, 1.2, ROME.travertineDark);
    const bw = (2 * span) / 3;
    if (old) for (const x of [-span, span]) for (const [y, h, tone] of [[0, 2.4, ANT.red], [2.4, 0.3, ANT.gold], [7.1, 0.5, ANT.gold]] as const) kit.block(m, x, y, 0, 1.36, h, 1.36, tone);
    else {
      kit.block(m, -bw, 5.6, 0, bw, 1.8, 0.3, 0x2f8a4e);
      kit.block(m, 0, 5.6, 0, bw, 1.8, 0.3, 0xf6f3ea);
      kit.block(m, bw, 5.6, 0, bw, 1.8, 0.3, 0xc8402e);
    }
  }

  // --- Forum romain (à gauche de la Via) + Palatin + Circo Massimo
  {
    const via = seg('via');
    const f = frameAtS(sp, via.s0 + 140);
    const o = f.p.clone().addScaledVector(f.r, -(W + 9));
    o.y = -0.15;
    // x local = −tangente, z local = −droite (loin de la Via) : base directe
    const m = frameMatrix(o, f.r.clone().multiplyScalar(-1));
    if (old) site.curia = forum(kit, cols, m);
    else buildForum(kit, cols, m, rand);
    ville.reserve([[o.x - 72, o.z - 5], [o.x + 46, o.z - 5], [o.x + 46, o.z + 10], [o.x - 72, o.z + 10]]);
    // basilique aux trois voûtes, entre le Forum et le Colisée, ouverte vers la Via
    const hall = new THREE.Matrix4().multiplyMatrices(m, placeY(70, 0, 10, Math.PI));
    if (old) basilica(kit, hall);
    else vaults(props, hall);
    ville.reserve([[o.x + 51, o.z + 9], [o.x + 89, o.z + 9], [o.x + 89, o.z + 25], [o.x + 51, o.z + 25]]);
    const pal = new THREE.Vector3(-10, 0, 52).applyMatrix4(m);
    if (old) palace(kit, cols, placeY(pal.x, -0.3, pal.z, 0.2));
    else buildPalatine(kit, placeY(pal.x, -0.3, pal.z, 0.2));
    ville.reserveDisk(pal.x, pal.z, 13);
  }
  {
    const circo = seg('circo');
    const len = circo.s1 - circo.s0;
    const f = frameAtS(sp, circo.s0 + len / 2);
    const o = f.p.clone().addScaledVector(f.r, W + 1);
    const m = frameMatrix(o, f.r);
    if (old) {
      circus(kit, (q) => obelisk(kit, q, 0, 0, 13, 0xe2a878), m, len - 10);
      site.circus = m;
      site.circusLength = len - 10;
      ville.path([[o.x - len / 2 + 5, o.z + 9], [o.x + len / 2 - 5, o.z + 9]], 8.4, 0xe0bd7c, 0.09);
      ville.reserve([[o.x - len / 2 + 4, o.z + 0.4], [o.x + len / 2 - 4, o.z + 0.4], [o.x + len / 2 - 4, o.z + 26], [o.x - len / 2 + 4, o.z + 26]]);
    } else buildCircoTerraces(kit, m, len - 10);
    ville.occ.markPolygon([[o.x - len / 2, o.z], [o.x + len / 2, o.z], [o.x + len / 2, o.z + 25], [o.x - len / 2, o.z + 25]]);
  }

  // --- Piazza Venezia : colonne Trajane + tambours (raccourci) au centre du virage
  {
    if (old) honorColumn(kit, placeY(ven.x, -0.1, ven.z, 0), 36, ANT.red);
    else buildTrajanColumn(kit, placeY(ven.x, -0.1, ven.z, 0));
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      cols.push({
        matrix: new THREE.Matrix4().compose(new THREE.Vector3(ven.x + Math.cos(a) * 8, 0, ven.z + Math.sin(a) * 7), new THREE.Quaternion(), new THREE.Vector3(0.7, 3 + (k % 3) * 1.5, 0.7)),
        color: old ? 0xf0b080 : 0x9b9a94,
      });
    }
    ville.reserveDisk(ven.x, ven.z, 9);
  }

  // --- Fontaine de Trevi (côté extérieur du court tronçon trevi2)
  {
    const g = seg('trevi2');
    const f = frameAtS(sp, (g.s0 + g.s1) / 2);
    const o = f.p.clone().addScaledVector(f.r, W + 15);
    o.y = -0.1;
    const m = frameMatrix(o, f.r.clone().multiplyScalar(-1));
    yield;
    if (old) nymphaeum(kit, water, m);
    else {
      buildTrevi(kit, water, m);
      ville.flanks(m, 52, -12, 0, 20);
      for (const x of [-26, 10]) ville.frontage(m, x, x + 16, 20);
    }
    ville.reserve([[o.x - 1, o.z - 28], [o.x + 15, o.z - 28], [o.x + 15, o.z + 28], [o.x - 1, o.z + 28]]);
    ville.reserveDisk(o.x - 1, o.z, 13);
  }

  // --- Piazza Navona : fontaines au centre de l'ovale + Sant'Agnese à l'ouest
  {
    const a = seg('navona');
    const b = seg('navonaW');
    const fa = frameAtS(sp, (a.s0 + a.s1) / 2);
    const fb = frameAtS(sp, (b.s0 + b.s1) / 2);
    const o = fa.p.clone().add(fb.p).multiplyScalar(0.5);
    o.y = -0.1;
    buildNavonaFountains(kit, water, frameMatrix(o, fa.t), 14);
    ville.reserveDisk(o.x, o.z, 7.6);
    for (const dz of [-14, 14]) ville.reserveDisk(o.x, o.z + dz, 5.6);
    const so = fb.p.clone().addScaledVector(fb.r, W + 20);
    so.y = -0.1;
    const sm = frameMatrix(so, fb.r.clone().multiplyScalar(-1));
    if (old) temple(kit, cols, sm, 30, 17, 20, LOOKS[3], 2.4, 8);
    else {
      buildSantAgnese(kit, sm);
      ville.flanks(sm, 34, -12, -2, 17);
    }
    ville.reserve([[so.x - 23, so.z - 18], [so.x + 2.5, so.z - 18], [so.x + 2.5, so.z + 18], [so.x - 23, so.z + 18]]);
  }

  // --- Tibre : pont des Anges au pied du château, pont Sisto en aval, basilique dans l'axe de sa place
  {
    const span = TIBER.east - TIBER.west;
    buildPonte(kit, placeY(TIBER.east + 4.6, 0, castle.z, Math.PI), span + 7);
    buildPonteSisto(kit, placeY(TIBER.east + 1, 0, quayF.p.z + 80, Math.PI), span + 2);
    for (let k = 0; k < 4; k++) kit.block(placeY(TIBER.east + 1 + k * 0.9, LAND_Y, quayF.p.z + 80), 0, 0, 0, 0.95, 4.2 - k * 1.05, 8.6, ROME.travertine);
    ville.reserve([[TIBER.east - 1, quayF.p.z + 75], [TIBER.east + 5, quayF.p.z + 75], [TIBER.east + 5, quayF.p.z + 85], [TIBER.east - 1, quayF.p.z + 85]]);
    const axis = placeY(TIBER.west - 82, -0.1, piazza0.z, Math.PI / 2);
    if (old) {
      domeTemple(kit, cols, axis);
      // aqueduc le long de l'autre rive, ouvert dans l'axe du temple
      for (const [z0, bays] of [[-218, 32], [118, 25]] as const) aqueduct(kit, placeY(TIBER.west - 18, LAND_Y, z0, Math.PI / 2), bays);
      ville.reserve([[TIBER.west - 24, -365], [TIBER.west - 12, -365], [TIBER.west - 12, 233], [TIBER.west - 24, 233]]);
    } else buildBasilica(kit, axis);
    ville.reserve([[TIBER.west - 170, piazza0.z - 38], [TIBER.west - 80, piazza0.z - 38], [TIBER.west - 80, piazza0.z + 38], [TIBER.west - 170, piazza0.z + 38]]);
    ville.occ.markPolygon([[TIBER.west - 82, piazza0.z - 26], [TIBER.west, piazza0.z - 26], [TIBER.west, piazza0.z + 26], [TIBER.west - 82, piazza0.z + 26]]);
  }

  // --- Castel Sant'Angelo + créneaux du bastion sur le mur extérieur de la rampe
  {
    if (old) mausoleum(kit, placeY(castle.x, -0.1, castle.z, 0), CASTEL_RADIUS);
    else buildCastel(kit, placeY(castle.x, -0.1, castle.z, 0));
    ville.reserveDisk(castle.x, castle.z, CASTEL_RADIUS + 0.6);
    const g = seg('spiral');
    for (let s = g.s0 + 2; s < g.s1 + 30; s += 2.6) {
      const f = frameAtS(sp, s);
      const o = f.p.clone().addScaledVector(f.r, W + 0.25);
      const m = frameMatrix(o, f.r);
      kit.block(m, 0, 0.9, 0, 1.3, 1.1, 0.6, ROME.travertineDark);
    }
    // parapets du pont en dos d'âne (petit tremplin)
    const fq = frameAtS(sp, seg('quay').s0 + 123);
    for (const side of [-1, 1]) {
      const o = fq.p.clone().addScaledVector(fq.r, side * (R + 1.5));
      kit.block(frameMatrix(o, fq.r), 0, 0, 0, 10, 1.4, 0.8, ROME.travertine);
    }
  }

  // --- Place Saint-Pierre
  {
    const rad = 66;
    buildStPeterPiazza(kit, water, cols, placeY(piazza0.x, -0.1, piazza0.z, 0), [
      { a0: (175 * Math.PI) / 180, a1: (245 * Math.PI) / 180 },
      { a0: (295 * Math.PI) / 180, a1: (365 * Math.PI) / 180 },
    ], rad);
    for (const dx of [-15, 0, 15]) ville.reserveDisk(piazza0.x + dx, piazza0.z, dx === 0 ? 3.4 : 5);
    for (const [a0, a1] of [[175, 245], [295, 365]] as const)
      for (let a = a0; a <= a1; a += 4) ville.reserveDisk(piazza0.x + Math.cos((a * Math.PI) / 180) * (rad + 2.5), piazza0.z + Math.sin((a * Math.PI) / 180) * (rad + 2.5), 5);
    // rayons de travertin convergeant vers l'obélisque
    const rr = (seg('sanpietro').radius ?? 45) - W - 0.8;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.2;
      ville.path([[piazza0.x + Math.cos(a) * 4, piazza0.z + Math.sin(a) * 4], [piazza0.x + Math.cos(a) * rr, piazza0.z + Math.sin(a) * rr]], 0.5, 0xf3ead6);
    }
    for (const r of [12, 21, rr - 0.4]) {
      const ringPts = Array.from({ length: 29 }, (_, k) => [piazza0.x + Math.cos((k / 28) * Math.PI * 2) * r, piazza0.z + Math.sin((k / 28) * Math.PI * 2) * r] as const);
      ville.path(ringPts, 0.45, 0xf3ead6);
    }
  }

  // --- v2 : piazza du Trastevere (« petit centre ») nichée dans le virage alley4, visible par-dessus le muret
  let piazza: PiazzaResult = { exclusions: [], pines: [], palazzi: [], stats: { pavingCells: 0 } };
  if (old) {
    // place du temple rond, à l'intérieur du même virage
    const c4 = seg('alley4').center ?? { x: -126, z: -187 };
    const m = placeY(c4.x + 5, LAND_Y, c4.z + 4, Math.PI);
    for (const e of piazzaExclusions({ x: c4.x + 5, z: c4.z + 4, rotY: Math.PI })) ville.occ.markDisk(e.x, e.z, e.r);
    roundTemple(kit, cols, water, m);
    temple(kit, cols, new THREE.Matrix4().multiplyMatrices(m, placeY(0, 0, -19)), 20, 22, 17, LOOKS[2], 2, 6);
    ville.reserveDisk(c4.x + 5, c4.z + 4, 8);
    ville.reserveDisk(c4.x + 5, c4.z + 15, 3);
    ville.reserve([[c4.x - 7, c4.z + 21], [c4.x + 17, c4.z + 21], [c4.x + 17, c4.z + 46], [c4.x - 7, c4.z + 46]]);
  } else {
    const c4 = seg('alley4').center ?? { x: -126, z: -187 };
    const pin = { x: c4.x + 5, z: c4.z + 4, rotY: Math.PI };
    for (const e of piazzaExclusions(pin)) ville.occ.markDisk(e.x, e.z, e.r);
    piazza = buildTrastevere(kit, water, ville.ground, {
      ...pin,
      isFree: (x, z, margin) => Math.abs(sp.lateralOf(x, z)) >= W + margin,
      terrainY: () => LAND_Y,
    });
    yield;
    for (const p of piazza.palazzi) ville.casa(p.x, p.z, p.w, p.d, p.h, p.rotY);
    // basilique, campanile et fontaine
    ville.reserve([[pin.x - 13, pin.z + 11], [pin.x + 13, pin.z + 11], [pin.x + 13, pin.z + 43], [pin.x - 13, pin.z + 43]]);
    ville.reserveDisk(pin.x + 14, pin.z + 22, 4);
    ville.reserveDisk(pin.x, pin.z, 7.8);
    track.trastevere = { ...piazza, x: pin.x, z: pin.z };
  }

  // --- Terre de la bande intérieure (raccourci du Forum)
  addDirt(sp, ground, R, W);
  yield;
  // --- Raccourci du Forum de Trajan : sol, murets de ruines, tambour tombé, colonne brisée (indice)
  buildForumCutDecor(track.forumCut, old ? new Kit(props.batch) : kit, ground, old ? ANT.wood : undefined);

  // --- Tambours de colonnes du raccourci (obstacles fixes dans la bande de terre)
  const stumps: { position: THREE.Vector3; radius: number }[] = [];
  {
    const ve = seg('venezia');
    for (const frac of [0.2, 0.45, 0.7]) {
      const f = frameAtS(sp, ve.s0 + (ve.s1 - ve.s0) * frac);
      const p = f.p.clone().addScaledVector(f.r, R + 2.2);
      p.y = 0;
      stumps.push({ position: p, radius: 0.8 });
      cols.push({ matrix: new THREE.Matrix4().compose(p, new THREE.Quaternion(), new THREE.Vector3(0.75, 2.4, 0.75)), color: ROME.travertine });
    }
    // Tambour tombé à l'apex du raccourci (visuel dans romeProps)
    stumps.push({ position: forumCutDrumPosition(track.forumCut), radius: FORUM_CUT_DRUM.radius });
  }

  // --- Colonnes (InstancedMesh)
  const columns = (): THREE.InstancedMesh => makeInstanced('romeColumns', columnGeometry(), track.materials.structure, cols, true);
  if (!old) track.decor.add(columns());

  // --- Rangées mitoyennes le long de la piste (s : abscisses de la spline)
  const S = (tag: string, frac: number, plus = 0): number => romeTAt(tag, frac) * sp.length + plus;
  const row = (tag0: string, f0: number, tag1: string, f1: number, side: 1 | -1, setback: number, style: typeof CENTRO, depth = 10): void =>
    ville.row({ s0: S(tag0, f0), s1: S(tag1, f1), side, setback, depth, style });
  row('colosseo', 0, 'via', 0, 1, 6.5, LUNGO);
  row('via', 0, 'via', 0.88, 1, 4.6, CENTRO);
  row('via', 0.565, 'via', 0.69, 1, 1.7, RIONE, 5); // maisons basses adossées au chevet de la basilique
  row('alley', 0, 'trevi', 1, -1, 2.6, CENTRO);
  row('alley2', 0.8, 'trevi3', 0.9, 1, 2.6, CENTRO);
  row('trevi3', 0.9, 'corso', 1, 1, 3.2, CENTRO);
  yield;
  row('corso', 0, 'navonaE', 0.42, -1, 3.2, CENTRO);
  row('navonaE', 0.2, 'navonaS', 0.6, 1, 4.4, CENTRO);
  row('navonaS', 0.6, 'tevere2', 0.9, 1, 3, RIONE);
  row('navonaS', 0.55, 'tevere', 1, -1, 2.6, RIONE);
  row('quay', 0.02, 'quayUp', 0.55, -1, 4.6, LUNGO, 9);
  row('conciliazione', 0.05, 'conciliazione', 0.86, 1, 3, BORGO, 10);
  row('conciliazione', 0.3, 'conciliazione', 1, -1, 2.4, BORGO, 9);
  row('sanpietro', 0.97, 'ret', 1, 1, 5, RIONE);

  // --- Églises et campaniles : l'horizon se hérisse de coupoles au-dessus des toits
  const lead = 0x93a6b0;
  for (const [i, [x, z, yaw, k, wall]] of ([
    [-146, -226, 0, 0.92, 0xe6bf8a], [-232, -238, Math.PI, 0.8, 0xe0a98f], [-40, -152, 0, 1.05, 0xe3c08a], [112, -62, -Math.PI / 2, 1, 0xdca67c],
    [-66, 84, Math.PI, 1.15, 0xe6c492], [-214, 74, Math.PI, 1.05, 0xe0b48c], [-456, -168, Math.PI / 2, 1.2, 0xdfb487], [-462, 78, Math.PI / 2, 1.1, 0xe6bf8a], [-216, -396, 0, 1.05, 0xe0a98f],
  ] as const).entries()) {
    const m = placeY(x, LAND_Y, z, yaw);
    if (old) temple(kit, cols, new THREE.Matrix4().multiplyMatrices(m, placeY(0, 0, -5)), 19 * k, 23 * k, 23 * k, LOOKS[i % 5], 3, 6);
    else church(props, m, k, wall, lead);
    const P = (a: number, b: number): readonly [number, number] => {
      const v = new THREE.Vector3(a * k, 0, b * k).applyMatrix4(m);
      return [v.x, v.z];
    };
    ville.reserve([P(-11, -28), P(11, -28), P(11, 1), P(-11, 1)]);
  }
  for (const [x, z, h] of [[-108, -168, 30], [36, -156, 28], [-10, 62, 31], [-236, 40, 27], [-440, -100, 32], [-300, -318, 29], [-132, -318, 30]] as const) {
    if (old) honorColumn(kit, placeY(x, LAND_Y, z, 0), h, h % 2 ? ANT.blue : ANT.red);
    else campanile(props, placeY(x, LAND_Y, z, 0), h);
    ville.reserve([[x - 3, z - 3], [x + 3, z - 3], [x + 3, z + 3], [x - 3, z + 3]]);
  }
  if (old) splitInstances(track.decor.add(columns()).getObjectByName('romeColumns') as THREE.InstancedMesh, 480); // après le dernier temple
  const blocks = yield* ville.fill(piazza0.z);

  // --- Arbres : pins de la Via, du Palatin et du Circo, cyprès des fouilles, platanes du quai
  // (place nette autour de la tortue des légionnaires)
  for (let s = S('via', 0.06); s < S('via', 0.98); s += 17) if (!old || Math.abs(s - S('via', 0.2)) > 14) ville.tree('pines', ...ville.at(s, -(W + 5.5)), 0.9 + rand() * 0.3);
  for (let s = S('circo', 0.1); s < S('circo', 0.98); s += 16) for (const side of [-1, 1]) ville.tree('pines', ...ville.at(s + side * 4, side * (W + 5 + rand() * 2)), 0.9 + rand() * 0.3);
  ville.grove('pines', -164, -62, -50, -20, 22);
  ville.grove('pines', -150, 36, 2, 47, 9);
  ville.grove('pines', -8, -106, 70, -94, 5);
  ville.grove('pines', 34, -26, 74, -14, 4);
  ville.grove('cypresses', -178, -72, -50, -58, 12);
  ville.grove('cypresses', -318, 46, -288, 102, 9);
  ville.grove('pines', -318, 98, -288, 104, 1);
  ville.grove('pines', -404 - 60, piazza0.z - 24, TIBER.west - 6, piazza0.z + 24, 8, (_x, z) => Math.abs(z - piazza0.z) < 13);
  for (let s = S('quay', 0.03); s < S('quayUp', 0.95); s += 15) {
    const [x, z] = ville.at(s, W + 3.1);
    if (Math.abs(z - quayF.p.z - 80) > 7) ville.tree('planes', x, z, 0.86 + rand() * 0.12);
  }
  for (let z = -300; z < 190; z += 15) if (Math.abs(z - piazza0.z) > 16) ville.tree('planes', TIBER.west - 5, z, 0.8 + rand() * 0.15);
  for (const pp of piazza.pines) ville.tree('pines', pp.x, pp.z, pp.scale, 1);

  const light = old ? torch : lamp;
  // --- Quais : garde-corps ajouré, lanternes, barques à l'amarre
  for (let z = -260; z < 118; z += 6) {
    if (Math.abs(z + 3 - quayF.p.z - 80) < 6) continue;
    const m = placeY(TIBER.east + 0.5, LAND_Y, z + 3, 0);
    ledge(props, m, -0.05, 0.05, 0.92, 1.02, -3, 3, old ? ANT.red : 0x3c4a44, true);
    for (const q of [-3, -1]) ledge(props, m, -0.09, 0.09, 0, 1.12, q - 0.09, q + 0.09, 0xd9c8a4);
    if (((z + 260) / 6) % 4 === 0) light(street, placeY(TIBER.east + 1.1, LAND_Y, z, Math.PI / 2));
  }
  for (const [z, hull, tone] of [[-206, 0x2f5a7a, 0xc8402e], [-190, 0x7a2433, 0xf2c94c], [-118, 0x2f6b4a, 0xc8402e], [-84, 0xf0e3c5, 0x2f8a8a], [-6, 0x7a2433, 0x2f6b3a], [22, 0x2f5a7a, 0xf08a3a]] as const) {
    barge(props, placeY(TIBER.east - 9 - (Math.abs(z) % 5) * 2, TIBER.y + 0.25, z, (z % 7) * 0.03), hull, tone);
    barge(props, placeY(TIBER.west + 5, TIBER.y + 0.25, z + 34, 0.04), tone, hull);
  }

  // --- Terrasses, pots de fleurs, lanternes et bancs des trottoirs
  const shades = [0xf3ead3, 0xc8402e, 0x2f6b3a, 0xe0a03a];
  const terrace = (tag: string, f: number, side: 1 | -1, lat: number, n: number, tone: number): void => {
    const s0 = S(tag, f);
    for (let i = 0; i < n; i++) {
      const m = ville.frame(s0 + i * 3.4, side * (W + lat));
      const [x, z] = ville.at(s0 + i * 3.4, side * (W + lat));
      if (ville.occ.at(x, z) && ville.dist(x, z) > W + lat + 0.6) continue;
      if (old) {
        // un étal sur deux places, son marchand derrière
        if (i % 2 === 0) {
          stall(street, m, stalls.length);
          stalls.push({ x, z, yaw: Math.atan2(m.elements[8], m.elements[10]) });
          ville.reserve([[-1.7, -1.3], [2.1, -1.3], [2.1, 0.5], [-1.7, 0.5]].map(([a, b]) => [x + m.elements[0] * a + m.elements[8] * b, z + m.elements[2] * a + m.elements[10] * b] as const));
        }
        continue;
      }
      table(props, m, 0, 0, i % 2 === 0 ? shades[tone % 4] : null, tone % 2 ? 0x2f6b3a : 0xc8402e);
      ville.reserveDisk(x, z, 1);
      if (i === 0 || i === n - 1) planter(props, m, i === 0 ? 1.9 : -1.9, 0.2, [0xe8588a, 0xf6f3ea, 0xf08a3a][tone % 3]);
    }
  };
  terrace('colosseo', 0.1, 1, 3.6, 6, 0);
  terrace('colosseo', 0.38, 1, 3.6, 7, 1);
  terrace('colosseo', 0.68, 1, 3.6, 6, 3);
  terrace('via', 0.12, 1, 2.6, 6, 2);
  terrace('via', 0.42, 1, 2.6, 7, 0);
  terrace('via', 0.7, 1, 2.6, 6, 1);
  terrace('corso', 0.15, 1, 1.9, 4, 0);
  terrace('navonaN', 0.1, 1, 2.6, 5, 2);
  terrace('navonaN', 0.6, 1, 2.6, 5, 0);
  terrace('navona', 0.1, 1, 2.6, 5, 3);
  terrace('quay', 0.12, -1, 2.4, 5, 1);
  terrace('quay', 0.62, -1, 2.4, 6, 0);
  terrace('ret', 0.1, 1, 2.8, 5, 2);
  // pizzeria à ciel ouvert sur la place au sud de Saint-Pierre
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const [x, z] = [-240 + i * 5.2, 1 + j * 4.6] as const;
    if (old) {
      stall(street, placeY(x, LAND_Y, z, 0.3), stalls.length);
      stalls.push({ x, z, yaw: 0.3 });
    } else table(props, placeY(x, LAND_Y, z, 0.3), 0, 0, (i + j) % 2 === 0 ? shades[(i + j) % 4] : null);
    ville.reserveDisk(x, z, 1.2);
  }
  for (const [tag, f0, f1, side, lat, step] of [
    ['via', 0.05, 0.86, 1, 1.2, 26], ['colosseo', 0.05, 0.95, 1, 1.3, 24], ['circo', 0.05, 0.95, 1, 1.2, 30], ['quay', 0.05, 0.95, -1, 1.2, 28], ['corso', 0.1, 0.95, -1, 1.1, 20], ['navonaN', 0.05, 0.95, 1, 1.2, 24], ['alley', 0.2, 1, -1, 1.1, 18],
  ] as const) for (let s = S(tag, f0); s < S(tag, f1); s += step) light(street, ville.frame(s, side * (W + lat)));
  for (const [x, z, a] of [[-222, -300, 1.57], [-210, -300, -1.57], [-222, -336, 1.57], [-210, -336, -1.57], [-36, -58, 0], [-60, -72, 3.1], [-120, -72, 3.1], [-250, -16, 0.4], [-212, -14, -0.4], [-216, -268, 3.1]] as const) {
    if (!ville.occ.at(x, z)) continue;
    (old ? marbleBench : bench)(street, placeY(x, LAND_Y, z, a));
    ville.reserveDisk(x, z, 0.9);
  }
  for (const [x, z] of [[ven.x + 22, ven.z - 14], [-216, -286], [piazza0.x + 7, piazza0.z + 9], [piazza0.x - 8, piazza0.z - 9], [-38, -46], [-131, -190]] as const) addPigeons(props.batch, rand, x, LAND_Y, z, 7, 2);
  yield;

  // --- Maillages : eau, calques entre les murs, colonnes, ville, arbres
  yield* ville.buildGround(water);
  const waterMat = createToonMaterial({ vertexColors: true, emissive: new THREE.Color(0x0c2a2c), emissiveIntensity: 1 });
  const waterMesh = new THREE.Mesh(water.build(), waterMat);
  waterMesh.name = 'romeWater';
  waterMesh.receiveShadow = true;
  // la terre du couloir s'arrête au bord de la chaussée : elle ne déborde pas sur les pavés
  const dirtGeo = ground.build();
  const dc = yield* coordSteps(dirtGeo, sp);
  const onVerge: number[] = [];
  for (let k = 0; k < dc.lat.length; k++) if (Math.abs(dc.lat[k]) > R - 0.4) onVerge.push(k * 3);
  keepTriangles(dirtGeo, onVerge);
  const groundMesh = new THREE.Mesh(dirtGeo, track.materials.terrain);
  groundMesh.name = 'romeGround';
  groundMesh.receiveShadow = true;
  const town = ville.blocks.build('romeTown');
  town.userData.bankAware = true; // jamais entre les murs : rien à draper sur les virages relevés
  town.castShadow = true;
  town.receiveShadow = true;
  track.decor.add(waterMesh, groundMesh, town);
  track.romeBuildings = ville.casas.map((c) => ({ x: c.x, y: c.y, z: c.z, rotY: c.rotY, sx: c.w, sy: c.h, sz: c.d, color: c.facade }));
  track.palazzi = ville.casas;
  track.ville = { houses: ville.casas.length, blocks, people: 0 };
  const propsGeo = props.build();
  yield;
  dropUndersides(propsGeo, () => LAND_Y, 0.4);
  yield;
  // dans le décor le temps que les détails locaux y cherchent leur place, puis fondu dans les murs
  const statics = new THREE.Mesh(propsGeo, track.materials.structure);
  statics.name = 'romeProps';
  track.decor.add(statics);
  const place = (l: ReadonlyArray<{ x: number; y: number; z: number; s: number }>): Placement[] =>
    l.map((t) => ({ x: t.x, y: t.y, z: t.z, rotY: rand() * Math.PI * 2, sx: t.s, sy: t.s * (0.9 + rand() * 0.25), sz: t.s, color: new THREE.Color().setScalar(0.88 + rand() * 0.12).getHex() }));
  track.decor.add(makeInstanced('romePines', pineGeometry(), track.materials.structure, place(ville.pines), true));
  track.decor.add(makeInstanced('romeCypresses', cypressGeometry(), track.materials.structure, place(ville.cypresses), true));
  track.decor.add(makeInstanced('romePlaneTrees', planeTreeGeometry(), track.materials.structure, place(ville.planes), true));

  // --- Obstacles : scooters des ruelles + tambours de colonnes du raccourci
  {
    const a = seg('alley').s0;
    const b = seg('corso').s1;
    const toS = (s: number): number => romeT(s) * sp.length;
    const routes: ScooterRoute[] = [
      { s0: toS(a + 8), s1: toS(a + 90), lateral: 3.5, phase: 0, color: SCOOTER_COLORS[0] },
      { s0: toS(a + 55), s1: toS(a + 150), lateral: -3.5, phase: 0.35, color: SCOOTER_COLORS[1] },
      { s0: toS(a + 125), s1: toS(a + 215), lateral: 2.2, phase: 0.7, color: SCOOTER_COLORS[2] },
      { s0: toS(a + 180), s1: toS(b - 6), lateral: -4.2, phase: 0.15, color: SCOOTER_COLORS[3] },
    ];
    const scooters = new ScooterTraffic(sp, routes, track.materials.structure);
    if (!old) track.decor.add(scooters.mesh);
    site.scooters = scooters;
    track.scooters = scooters;
    track.movingObstacles = [...scooters.obstacles, ...stumps];
    track.addUpdater((dt) => scooters.update(dt));
  }

  // Eau : léger miroitement
  track.addUpdater((_dt, time) => {
    waterMat.emissiveIntensity = 0.8 + 0.35 * Math.sin(time * 1.3);
  });
  if (!old) return { ville, statics };
  return { ville, statics, site: { ...site, stalls, s: S, strollers: () => strollers(track, ville) } as AntiqueSite };
}

/** Places des passants le long du tracé (communes au circuit normal et à la Rome antique). */
function strollers(track: RomeTrack, ville: RomeVille): void {
  const W = track.wallHalfWidth;
  const S = (tag: string, frac: number): number => romeTAt(tag, frac) * track.length;
  const L = track.length;
  for (const side of [-1, 1] as const) {
    ville.fans('colisee', L - 46, L + 26, side, 20);
    ville.fans('tibre', S('sanpietro', 0.05), S('sanpietro', 0.95), side, 17);
  }
  ville.fans('colisee', S('colosseo', 0.1), S('colosseo', 0.95), 1, 20);
  ville.fans('colisee', S('via', 0.05), S('via', 0.8), 1, 20);
  ville.walkers('colisee', ville.kerb(S('colosseo', 0.05), S('colosseo', 0.98), W + 5), 22, 0.9);
  ville.walkers('colisee', ville.kerb(S('via', 0.02), S('via', 0.86), W + 3.6), 24, 0.7);
  ville.walkers('colisee', ville.kerb(S('via', 0.05), S('via', 0.35), -(W + 3)), 12, 1.6);
  ville.walkers('colisee', [[-150, -79.5], [-30, -79.5]], 20, 1.6);
  ville.walkers('colisee', [[-42, -62], [-40, -16]], 12, 3);
  ville.tour('colisee', -20, -90, 0.6, 12, 0xf2c94c);
  ville.tour('colisee', -44, -44, 1.2, 11, 0xe8588a);
  ville.tour('colisee', -4, -20, 0.4, 10, 0x2f8a8a);
  ville.fans('centre', S('trevi', 0.2), S('trevi3', 0.8), 1, 24, 2);
  ville.fans('centre', S('navona', 0), S('navonaW', 1), -1, 26);
  ville.fans('centre', S('navonaN', 0), S('navonaN', 1), 1, 14);
  ville.walkers('centre', ville.kerb(S('alley', 0), S('trevi', 0.9), -(W + 1.7)), 14, 0.5);
  ville.walkers('centre', ville.kerb(S('trevi3', 0.9), S('corso', 1), W + 2), 9, 0.6);
  ville.walkers('centre', ville.kerb(S('corso', 0), S('navonaE', 0.4), -(W + 2)), 9, 0.6);
  ville.walkers('centre', ville.kerb(S('navona', 0), S('navonaW', 0), W + 3), 14, 0.7);
  ville.walkers('centre', [[-223, -346], [-223, -294], [-209, -294], [-209, -346]], 18, 1.6);
  ville.walkers('centre', [[-150, -196], [-112, -196]], 12, 6);
  ville.walkers('centre', [[-232, -284], [-200, -268]], 8, 3);
  if (track.trastevere) ville.tour('centre', track.trastevere.x + 9, track.trastevere.z - 6, 2.4, 8, 0xf2c94c);
  ville.walkers('tibre', ville.kerb(S('quay', 0.02), S('quayUp', 0.1), W + 2), 28, 1.1);
  ville.walkers('tibre', ville.kerb(S('quay', 0.02), S('quayUp', 0.1), -(W + 3.4)), 20, 0.8);
  ville.walkers('tibre', [[-258, -20], [-232, -8], [-202, -20]], 16, 5);
  ville.walkers('tibre', [[-252, -44], [-230, -56], [-208, -44]], 12, 4);
  ville.walkers('tibre', [[-292, -40], [-262, -86]], 7, 1.6);
  ville.walkers('tibre', [[-172, -44], [-198, -86]], 7, 1.6);
  ville.tour('tibre', -222, -46, 0.5, 12, 0xe8588a);
}

/** Passants, touristes, horizon : après les détails locaux, qui cherchent leur place dans le décor. */
function addLife(track: RomeTrack, ville: RomeVille): void {
  for (const f of track.details.footprints) ville.reserveDisk(f.x, f.z, Math.max(0.5, f.radius * 0.7));
  strollers(track, ville);
  let people = 0;
  for (const [zone, x, z] of [['colisee', -30, -70], ['centre', -160, -280], ['tibre', -285, -80]] as const) {
    people += ville.crowds[zone].count;
    const c = ville.crowds[zone].build(`passants:${zone}`);
    track.decor.add(cullBeyond(c.mesh, x, z, 260));
    track.addUpdater((_dt, time) => c.update(time));
  }
  track.ville.people = people;
  const sky = ville.skyline();
  if (sky) track.decor.add(sky);
}

/**
 * Dernière passe de rendu (le raccourci retouche les murs avant) : talus de TrackBuilder retirés, bandes soudées, motifs
 * de bitume, de sampietrini et de dalles, puis fusion de ce qui partage un matériau : décor fixe et détails avec les
 * murs, sols de la ville avec la chaussée. La nappe d'origine, loin dessous, reste en filet de sécurité.
 */
function* finishMeshes(track: RomeTrack, parts: DecorParts, old = false): Steps<void> {
  const mesh = (name: string): THREE.Mesh => track.root.getObjectByName(name) as THREE.Mesh;
  const terrain = mesh('terrain');
  const { spline } = track;
  const L = spline.length;
  const inCobbles = (s: number): boolean => s >= ROME_COBBLES.t0 * L && s <= ROME_COBBLES.t1 * L;
  const coords = yield* coordSteps(terrain.geometry, spline);
  const col = terrain.geometry.getAttribute('color') as THREE.BufferAttribute;
  const pos = terrain.geometry.getAttribute('position');
  const c = new THREE.Color();
  const basalt = new THREE.Color(0x7d7266);
  const keep: number[] = [];
  for (let k = 0; k < coords.lat.length; k++) {
    const i = k * 3;
    const hexa = c.fromBufferAttribute(col, i).getHex();
    if (hexa === ROME_VERGE) {
      if (Math.hypot(pos.getX(i + 1) - pos.getX(i), pos.getZ(i + 1) - pos.getZ(i)) < 100) continue;
      for (let v = 0; v < 3; v++) pos.setY(i + v, -6);
    } else if (Math.abs(coords.lat[k]) < spline.roadHalfWidth - 1.2 && inCobbles(coords.s[k])) {
      for (let v = 0; v < 3; v++) col.setXYZ(i + v, basalt.r, basalt.g, basalt.b);
    }
    keep.push(i);
  }
  yield;
  keepTriangles(terrain.geometry, keep);
  yield* weldSteps(terrain.geometry, 24, 0.009); // joints cachés par la sous-couche (cf. RomeVille.underlay)
  yield;
  const det = createGroundDetail();
  yield;
  det.applyTrack(terrain, spline, (s) => (inCobbles(s) ? 'sett' : old ? 'slab' : 'asphalt'), () => 'slab');
  yield;
  const landGeo = parts.ville.ground.build();
  yield* weldSteps(landGeo, 40);
  const land = new THREE.Mesh(landGeo, terrain.material);
  det.applyByColor(land, groundKind);
  absorb(terrain, land);
  terrain.renderOrder = 5; // après la ville : le sol caché par les façades n'est pas calculé
  det.applyByColor(mesh('romeGround'), () => 'grass');

  const walls = mesh('structures');
  yield;
  dropDegenerate(walls.geometry); // mur ouvert au passage du raccourci
  yield* weldSteps(walls.geometry, 24, 0.01); // 1 cm à 13 m de la caméra : moins d'un pixel
  parts.statics.removeFromParent();
  absorb(walls, parts.statics);
  yield;
  splitIntoSectors(walls, 200); // derrière la caméra ou hors de la zone d'ombre : pas dessiné
  yield;
}

function dropDegenerate(geo: THREE.BufferGeometry): void {
  const p = geo.getAttribute('position');
  const keep: number[] = [];
  for (let i = 0; i + 2 < p.count; i += 3) if (p.getX(i) !== p.getX(i + 1) || p.getZ(i) !== p.getZ(i + 1) || p.getY(i) !== p.getY(i + 1)) keep.push(i);
  keepTriangles(geo, keep);
}

/** Verse la géométrie de `from` dans `into` (mêmes attributs, même matériau). */
function absorb(into: THREE.Mesh, from: THREE.Mesh): void {
  const g = mergeGeometries([into.geometry, from.geometry], false);
  if (!g) throw new Error(`Rome : maillages ${into.name} et ${from.name} incompatibles`);
  into.geometry.dispose();
  from.geometry.dispose();
  into.geometry = g;
}


/** Monument héros : LOD 2 niveaux, outline (inverted hull) sur le niveau détaillé. */
function makeHeroLod(name: string, geo: { hi: THREE.BufferGeometry; lo: THREE.BufferGeometry }, mat: THREE.Material, dist: number, outlineSrc = geo.hi): THREE.LOD {
  const lod = new THREE.LOD();
  lod.name = name;
  const hiGroup = new THREE.Group();
  const hi = new THREE.Mesh(geo.hi, mat);
  hi.name = `${name}:hi`;
  hi.castShadow = true;
  hi.receiveShadow = true;
  const outline = new THREE.Mesh(makeOutlineGeometry(outlineSrc, 0.12), new THREE.MeshBasicMaterial({ color: 0x1c140e, side: THREE.BackSide }));
  outline.name = `${name}:outline`;
  hiGroup.add(hi, outline);
  const lo = new THREE.Mesh(geo.lo, mat);
  lo.name = `${name}:lo`;
  lo.receiveShadow = true;
  lod.addLevel(hiGroup, 0);
  lod.addLevel(lo, dist);
  return lod;
}

/** Terre de la bande intérieure du raccourci. */
function addDirt(sp: TrackSpline, ground: DirectBatch, R: number, W: number): void {
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const pt = (s: number, lat: number, dy: number): THREE.Vector3 => {
    sp.frameAt(s, p, t, r);
    return new THREE.Vector3(p.x + r.x * lat, p.y + dy, p.z + r.z * lat);
  };
  const L = sp.length;
  const d0 = ROME_FORUM_DIRT.t0 * L;
  const d1 = ROME_FORUM_DIRT.t1 * L;
  const cDirt = new THREE.Color(ROME.dirt);
  const cDirt2 = new THREE.Color(0xa77f4e);
  let k = 0;
  for (let s = d0; s < d1 - 1e-3; s += 2, k++) {
    const sb = Math.min(s + 2, d1);
    ground.quad(pt(s, R, 0.03), pt(sb, R, 0.03), pt(sb, W, 0.03), pt(s, W, 0.03), k % 3 === 0 ? cDirt2 : cDirt, up);
  }
}
