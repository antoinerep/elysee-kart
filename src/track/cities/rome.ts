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
 * v2 (retouches visuelles, tracé/gameplay inchangés) : palazzi générés à leur taille et fusionnés
 * (`props/rome/palazzi.ts`, 1 draw call), piazza du Trastevere dans le virage alley4
 * (`props/rome/piazza.ts`), Colisée à demi-colonnes + brèche en rampe de brique, dôme de Saint-Pierre
 * nervuré, Ponte Sisto, attique de Trevi, sampietrini en rangs, ciel bleu / brume dorée / soleil chaud.
 */
import * as THREE from 'three';
import type { GroundHit, TrackData, TrackProjection } from '../../core/types';
import type { TrackMeta } from '../registry';
import { KART_RADIUS, RAMP_LAUNCH_UP_BIG, RAMP_LAUNCH_UP_SMALL } from '../../physics/tuning';
import { GeometryBatch, buildTrack, createToonMaterial, mulberry32, type BuiltTrack, type TrackSpline } from '../TrackBuilder';
import { Kit, ROME, flatQuad, placeY } from '../props/rome/kit';
import { buildColosseum, buildVittoriano, makeOutlineGeometry } from '../props/rome/heroes';
import {
  CASTEL_RADIUS,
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
import { buildRomeDetails, type RomeDetails } from '../props/rome/details';
import { PALAZZO_FACADES, PALAZZO_ROOFS, addPalazzo, type PalazzoSpec } from '../props/rome/palazzi';
import { buildTrastevere, piazzaExclusions, type PiazzaResult } from '../props/rome/piazza';
import {
  FORUM_CUT_DRUM,
  ForumCut,
  buildForumCutDecor,
  carveForumCutWalls,
  forumCutControl,
  forumCutDrumPosition,
} from '../props/rome/forumCut';
import { buildShortcutHints, installShortcutHints } from '../shortcutHints';
import { appendShortcutPadMeshes, inShortcutPad, resolveShortcutPads, type ResolvedShortcutPad } from '../shortcutPads';

export const meta: TrackMeta = {
  id: 'rome',
  name: 'Circuito dei Sette Colli',
  city: 'Rome',
  country: 'IT',
  milestone: 'M4',
};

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
  /** v2 — Emprises des immeubles de rue (fusionnés dans `romeTown`) : devantures, tests. */
  romeBuildings: Placement[];
  /** v2 — Tous les palazzi générés (rue, piazza, rive droite). */
  palazzi: PalazzoSpec[];
  /** v2 — Piazza du Trastevere (« petit centre »). */
  trastevere: PiazzaResult & { x: number; z: number };
}

export function createTrack(): TrackData {
  const track = buildTrack({
    name: 'Rome — Circuito dei Sette Colli',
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
      asphalt: 0x5f5852,
      roadLine: 0xf1e9d6,
      curbA: ROME.terracotta,
      curbB: ROME.travertine,
      offroad: 0xcfb47e,
      grass: 0xc8b88e,
      wallColors: [ROME.travertine, 0xd6c39c],
      wallTop: 0xf2ebdd,
      rampA: 0xf2c230,
      rampB: 0x2a2522,
      rampSide: 0x3a332e,
    },
  }) as RomeTrack;
  const cut = createForumCut(track.spline);
  track.forumCut = cut;
  installSurfaces(track, cut);
  appendShortcutPadMeshes(track, forumCutPads(cut), (u, v, out) => cut.pointAt(u, v, out));
  carveForumCutWalls(cut, track.root.getObjectByName('structures') as THREE.Mesh | undefined);
  addDecor(track);
  track.details = buildRomeDetails(track, {
    sRange: (tag) => {
      const g = seg(tag);
      const k = track.length / ROME_LAYOUT.length;
      return [romeT(g.s0) * track.length, romeT(g.s0) * track.length + (g.s1 - g.s0) * k];
    },
    rand: mulberry32(1960),
    buildings: track.romeBuildings,
  });
  addForumCutHints(track, cut);
  return track;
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
function addForumCutHints(track: RomeTrack, cut: ForumCut): void {
  const sp = track.spline;
  const path: THREE.Vector3[] = [];
  for (let u = cut.uWallIn - 1.5; u <= cut.uWallOut + 1.5 + 1e-6; u += 6) path.push(cut.pointAt(u, u > cut.uWallIn + 8 && u < cut.uWallOut - 8 ? -0.8 : 0));
  path.push(cut.pointAt(cut.uWallOut + 1.5, 0));
  const entryLateral = sp.lateralOf(path[0].x, path[0].z);
  const hints = buildShortcutHints(track, {
    entryT: cut.tAt(cut.uWallIn),
    exitT: cut.tAt(cut.uWallOut),
    side: 'right',
    entryLateral,
    pathPoints: path,
    theme: 'rome',
    name: 'Forum de Trajan',
    hintText: 'Scavi',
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

interface Exclusion {
  x: number;
  z: number;
  r: number;
}

function addDecor(track: RomeTrack): void {
  const sp = track.spline;
  const R = track.roadHalfWidth;
  const W = track.wallHalfWidth;
  const rand = mulberry32(753);
  const props = new GeometryBatch();
  const kit = new Kit(props);
  const water = new GeometryBatch();
  const ground = new GeometryBatch();
  const cols: ColumnInstance[] = [];
  const exclusions: Exclusion[] = [];
  // Couloir du raccourci du Forum : rien de bâti ni planté dessus
  const cut = track.forumCut;
  for (let u = 0; u <= cut.len; u += 3) {
    const q = cut.pointAt(u, 0);
    if (sp.lateralOf(q.x, q.z) > W - 1) exclusions.push({ x: q.x, z: q.z, r: cut.halfWidth + 2.5 });
  }
  /** L'empreinte (centre, axes t/r, demi-tailles) chevauche-t-elle le couloir ? */
  const onCut = (cx: number, cz: number, t: THREE.Vector3, r: THREE.Vector3, hw: number, hd: number): boolean => {
    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) {
        const x = cx + t.x * hw * (i / 2) + r.x * hd * (j / 2);
        const z = cz + t.z * hw * (i / 2) + r.z * hd * (j / 2);
        if (cut.locate(x, z) && Math.abs(cut.v) < cut.halfWidth + 1.5 && cut.u > 0 && cut.u < cut.len) return true;
      }
    }
    return false;
  };
  const id = new THREE.Matrix4();
  const upV = new THREE.Vector3(0, 1, 0);

  // Repères clés issus du tracé
  const colo = seg('colosseo').center ?? { x: 30, z: -60 };
  const ven = seg('venezia').center ?? { x: -210, z: -155 };
  const castle = seg('spiral').center ?? { x: -303, z: 70 };
  const piazza0 = seg('sanpietro').center ?? { x: -230, z: -32 };
  const quayF = frameAtS(sp, seg('quay').s0 + 125);
  const quayX = quayF.p.x;

  // --- Colisée (héros, LOD + outline)
  {
    const geo = buildColosseum();
    const lod = makeHeroLod('colosseo', geo, track.materials.structure, 260, geo.shell);
    lod.position.set(colo.x, -0.1, colo.z);
    track.decor.add(lod);
    exclusions.push({ x: colo.x, z: colo.z, r: 44 });
  }
  // --- Vittoriano (héros), façade vers la place (+x monde)
  {
    const geo = buildVittoriano();
    const lod = makeHeroLod('vittoriano', geo, track.materials.structure, 280);
    const front = ven.x - (seg('venezia').radius ?? 35) - W - 3;
    lod.position.set(front - 10, -0.1, ven.z);
    lod.rotation.y = Math.PI / 2;
    track.decor.add(lod);
    exclusions.push({ x: front - 10, z: ven.z - 30, r: 34 }, { x: front - 10, z: ven.z + 30, r: 34 }, { x: front - 10, z: ven.z, r: 34 });
  }

  // --- Arc de Constantin, entre le Colisée et le Circo Massimo
  {
    const m = placeY(colo.x - 62, -0.1, colo.z + 32, 0);
    kit.block(m, 0, 0, 0, 25, 16, 7.4, ROME.travertine);
    kit.block(m, 0, 16, 0, 25, 5, 7.4, ROME.travertineDark);
    for (const side of [-1, 1]) {
      const fm = new THREE.Matrix4().multiplyMatrices(
        m,
        new THREE.Matrix4().makeBasis(new THREE.Vector3(side, 0, 0), upV, new THREE.Vector3(0, 0, side)).setPosition(0, 0, side * 3.73),
      );
      kit.archDecal(fm, 0, 0, 6.5, 7, new THREE.Color(ROME.arch), 4);
      kit.archDecal(fm, -8, 0, 3.2, 4.2, new THREE.Color(ROME.arch), 3);
      kit.archDecal(fm, 8, 0, 3.2, 4.2, new THREE.Color(ROME.arch), 3);
      for (const cx of [-10.6, -5, 5, 10.6]) kit.column(m, cx, 0, side * 4.4, 0.6, 15, 0xeee6d4);
    }
    exclusions.push({ x: colo.x - 62, z: colo.z + 32, r: 16 });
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
    kit.block(m, -bw, 5.6, 0, bw, 1.8, 0.3, 0x2f8a4e);
    kit.block(m, 0, 5.6, 0, bw, 1.8, 0.3, 0xf6f3ea);
    kit.block(m, bw, 5.6, 0, bw, 1.8, 0.3, 0xc8402e);
  }

  // --- Forum romain (à gauche de la Via) + Palatin + Circo Massimo
  {
    const via = seg('via');
    const f = frameAtS(sp, via.s0 + 140);
    const o = f.p.clone().addScaledVector(f.r, -(W + 9));
    o.y = -0.15;
    // x local = −tangente, z local = −droite (loin de la Via) : base directe
    const m = frameMatrix(o, f.r.clone().multiplyScalar(-1));
    buildForum(kit, cols, m, rand);
    const c0 = new THREE.Vector3(-70, 0, 0).applyMatrix4(m);
    const c1 = new THREE.Vector3(65, 0, 32).applyMatrix4(m);
    flatQuad(ground, Math.min(c0.x, c1.x), Math.min(c0.z, c1.z), Math.max(c0.x, c1.x), Math.max(c0.z, c1.z), -0.2, ROME.dirt);
    exclusions.push({ x: o.x, z: o.z + 14, r: 40 }, { x: o.x - 45, z: o.z + 14, r: 30 }, { x: o.x + 45, z: o.z + 14, r: 30 });
    const pal = new THREE.Vector3(-10, 0, 52).applyMatrix4(m);
    buildPalatine(kit, placeY(pal.x, -0.3, pal.z, 0.2));
    exclusions.push({ x: pal.x, z: pal.z, r: 22 });
  }
  {
    const circo = seg('circo');
    const len = circo.s1 - circo.s0;
    const f = frameAtS(sp, circo.s0 + len / 2);
    const o = f.p.clone().addScaledVector(f.r, W + 1);
    const m = frameMatrix(o, f.r);
    buildCircoTerraces(kit, m, len - 10);
    const c0 = new THREE.Vector3(-len / 2, 0, 4).applyMatrix4(m);
    const c1 = new THREE.Vector3(len / 2, 0, 50).applyMatrix4(m);
    flatQuad(ground, Math.min(c0.x, c1.x), Math.min(c0.z, c1.z), Math.max(c0.x, c1.x), Math.max(c0.z, c1.z), -0.2, ROME.grass);
  }

  // --- Piazza Venezia : colonne Trajane + tambours (raccourci) au centre du virage
  {
    buildTrajanColumn(kit, placeY(ven.x, -0.1, ven.z, 0));
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      cols.push({
        matrix: new THREE.Matrix4().compose(new THREE.Vector3(ven.x + Math.cos(a) * 8, 0, ven.z + Math.sin(a) * 7), new THREE.Quaternion(), new THREE.Vector3(0.7, 3 + (k % 3) * 1.5, 0.7)),
        color: 0x9b9a94,
      });
    }
    exclusions.push({ x: ven.x, z: ven.z, r: 24 });
  }

  // --- Fontaine de Trevi (côté extérieur du court tronçon trevi2)
  {
    const g = seg('trevi2');
    const f = frameAtS(sp, (g.s0 + g.s1) / 2);
    const o = f.p.clone().addScaledVector(f.r, W + 15);
    o.y = -0.1;
    buildTrevi(kit, water, frameMatrix(o, f.r.clone().multiplyScalar(-1)));
    exclusions.push({ x: o.x, z: o.z, r: 30 });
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
    const c0 = o.clone().addScaledVector(fa.r, -12).addScaledVector(fa.t, -22);
    const c1 = o.clone().addScaledVector(fa.r, 12).addScaledVector(fa.t, 30);
    flatQuad(ground, Math.min(c0.x, c1.x), Math.min(c0.z, c1.z), Math.max(c0.x, c1.x), Math.max(c0.z, c1.z), -0.2, 0xd9c7a0);
    exclusions.push({ x: o.x, z: o.z, r: 26 });
    const so = fb.p.clone().addScaledVector(fb.r, W + 20);
    so.y = -0.1;
    buildSantAgnese(kit, frameMatrix(so, fb.r.clone().multiplyScalar(-1)));
    exclusions.push({ x: so.x + fb.r.x * 10, z: so.z + fb.r.z * 10, r: 24 });
  }

  // --- Tibre : eau, murs de quai, pont des Anges, basilique sur l'autre rive
  const riverE = quayX - (W + EMBANKMENT) - 1;
  const riverW = riverE - 56;
  const riverZ0 = (seg('tevere2').center?.z ?? -240) - 70;
  const riverZ1 = castle.z + 120;
  {
    flatQuad(water, riverW, riverZ0, riverE, riverZ1, -0.15, ROME.tiber);
    for (const bx of [riverE, riverW]) kit.block(id, bx, -1.2, (riverZ0 + riverZ1) / 2, 2.4, 2.2, riverZ1 - riverZ0, ROME.travertineDark);
    buildPonte(kit, placeY(riverE + 1, 0, castle.z, Math.PI), riverE - riverW - 2);
    // v2 — Ponte Sisto (occhialone) en aval, visible depuis le Lungotevere
    buildPonteSisto(kit, placeY(riverE + 1, 0, quayF.p.z + 80, Math.PI), riverE - riverW - 2);
    buildBasilica(kit, placeY(riverW - 75, -0.1, piazza0.z, Math.PI / 2));
  }

  // --- Castel Sant'Angelo + créneaux du bastion sur le mur extérieur de la rampe
  {
    buildCastel(kit, placeY(castle.x, -0.1, castle.z, 0));
    exclusions.push({ x: castle.x, z: castle.z, r: CASTEL_RADIUS + 2 });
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
    // pavement intérieur (disque sous la ligne des murs)
    const c = new THREE.Color(0xd8cfbd);
    const segs = 24;
    const rr = (seg('sanpietro').radius ?? 45) - W - 0.6;
    for (let k = 0; k < segs; k++) {
      const a0 = (k / segs) * Math.PI * 2;
      const a1 = ((k + 1) / segs) * Math.PI * 2;
      ground.tri(
        new THREE.Vector3(piazza0.x, 0.02, piazza0.z),
        new THREE.Vector3(piazza0.x + Math.cos(a0) * rr, 0.02, piazza0.z + Math.sin(a0) * rr),
        new THREE.Vector3(piazza0.x + Math.cos(a1) * rr, 0.02, piazza0.z + Math.sin(a1) * rr),
        k % 2 === 0 ? c : new THREE.Color(0xc9bfab),
        upV,
      );
    }
    exclusions.push({ x: piazza0.x, z: piazza0.z, r: 78 });
  }

  // --- v2 : piazza du Trastevere (« petit centre ») nichée dans le virage alley4, visible par-dessus le muret
  let piazza: PiazzaResult;
  {
    const c4 = seg('alley4').center ?? { x: -126, z: -187 };
    const pin = { x: c4.x + 5, z: c4.z + 4, rotY: Math.PI };
    exclusions.push(...piazzaExclusions(pin));
    piazza = buildTrastevere(kit, water, ground, {
      ...pin,
      isFree: (x, z, margin) => Math.abs(sp.lateralOf(x, z)) >= W + margin,
      terrainY: (x, z) => sp.terrainHeight(x, z),
    });
    track.trastevere = { ...piazza, x: pin.x, z: pin.z };
  }

  // --- Pavés (sampietrini) des ruelles + terre du raccourci du Forum
  addCobblesAndDirt(sp, ground, R, W);
  // --- Raccourci du Forum de Trajan : sol, murets de ruines, tambour tombé, colonne brisée (indice)
  buildForumCutDecor(track.forumCut, kit, ground);

  // --- Mesh de props + eau + sol
  const propsMesh = new THREE.Mesh(props.build(), track.materials.structure);
  propsMesh.name = 'romeProps';
  propsMesh.castShadow = true;
  propsMesh.receiveShadow = true;
  const waterMat = createToonMaterial({ vertexColors: true, emissive: new THREE.Color(0x0c2a2c), emissiveIntensity: 1 });
  const waterMesh = new THREE.Mesh(water.build(), waterMat);
  waterMesh.name = 'romeWater';
  waterMesh.receiveShadow = true;
  const groundMesh = new THREE.Mesh(ground.build(), track.materials.terrain);
  groundMesh.name = 'romeGround';
  groundMesh.receiveShadow = true;
  track.decor.add(propsMesh, waterMesh, groundMesh);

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
  track.decor.add(makeInstanced('romeColumns', columnGeometry(), track.materials.structure, cols, true));

  // --- v2 : palazzi romains générés à leur vraie taille, fusionnés (1 draw call pour toute la ville)
  const isFree = (x: number, z: number, margin: number): boolean => {
    if (Math.abs(sp.lateralOf(x, z)) < W + margin) return false;
    for (const e of exclusions) if ((e.x - x) ** 2 + (e.z - z) ** 2 < e.r * e.r) return false;
    if (x < riverE + 3 && x > riverW - 3 && z > riverZ0 && z < riverZ1) return false;
    return true;
  };
  const buildings: Placement[] = [];
  const palazzi: PalazzoSpec[] = [...piazza.palazzi];
  const streets: Array<{ tag: string; sides: number[]; hMin: number; hMax: number }> = [
    { tag: 'via', sides: [1], hMin: 12, hMax: 18 },
    { tag: 'alley', sides: [-1, 1], hMin: 12, hMax: 19 },
    { tag: 'alley2', sides: [-1, 1], hMin: 12, hMax: 19 },
    { tag: 'alley3', sides: [-1, 1], hMin: 12, hMax: 19 },
    { tag: 'alley4', sides: [-1, 1], hMin: 12, hMax: 19 },
    { tag: 'alley5', sides: [-1, 1], hMin: 12, hMax: 19 },
    { tag: 'trevi', sides: [1], hMin: 12, hMax: 18 },
    { tag: 'trevi3', sides: [1], hMin: 12, hMax: 18 },
    { tag: 'corso', sides: [-1, 1], hMin: 13, hMax: 20 },
    { tag: 'navonaE', sides: [1], hMin: 12, hMax: 17 },
    { tag: 'navona', sides: [1], hMin: 12, hMax: 17 },
    { tag: 'navonaN', sides: [1], hMin: 12, hMax: 17 },
    { tag: 'navonaS', sides: [1], hMin: 12, hMax: 17 },
    { tag: 'tevere', sides: [-1, 1], hMin: 12, hMax: 17 },
    { tag: 'tevere2', sides: [1], hMin: 12, hMax: 17 },
    { tag: 'quay', sides: [-1], hMin: 11, hMax: 16 },
    { tag: 'conciliazione', sides: [1], hMin: 12, hMax: 18 },
    { tag: 'colosseo', sides: [1], hMin: 10, hMax: 15 },
  ];
  for (const st of streets) {
    const g = seg(st.tag);
    for (const side of st.sides) {
      let s = g.s0 + 4;
      while (s < g.s1 - 4) {
        const w = 10 + rand() * 8;
        const d = 10 + rand() * 6;
        const h = st.hMin + rand() * (st.hMax - st.hMin);
        const f = frameAtS(sp, s + w / 2);
        const lat = side * (W + 1.6 + d / 2);
        const cx = f.p.x + f.r.x * lat;
        const cz = f.p.z + f.r.z * lat;
        let ok = isFree(cx, cz, 1);
        for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
          if (!ok) break;
          ok = isFree(cx + f.t.x * u * w * 0.5 + f.r.x * v * d * 0.5, cz + f.t.z * u * w * 0.5 + f.r.z * v * d * 0.5, 0.8);
        }
        if (ok && onCut(cx, cz, f.t, f.r, w * 0.5, d * 0.5)) ok = false;
        if (ok) {
          const rotY = Math.atan2(-f.t.z, f.t.x);
          // (mêmes tirages qu'en v1 : la suite du décor — arbres — reste identique)
          const facade = PALAZZO_FACADES[Math.floor(rand() * PALAZZO_FACADES.length)];
          rand();
          const roof = PALAZZO_ROOFS[Math.floor(rand() * PALAZZO_ROOFS.length)];
          buildings.push({ x: cx, y: -0.2, z: cz, rotY, sx: w, sy: h, sz: d, color: facade });
          // z local = droite de la piste : la façade sur rue est du côté opposé au décalage latéral
          palazzi.push({ x: cx, y: -0.2, z: cz, rotY, w, h, d, facade, roof, street: side > 0 ? -1 : 1, detail: 'full' });
          exclusions.push({ x: cx, z: cz, r: Math.min(w, d) * 0.5 });
        }
        s += w + 1.2;
      }
    }
  }
  // Rive droite du Tibre : îlots d'immeubles en arrière-plan (façade vers le fleuve, +x)
  for (let k = 0; k < 22; k++) {
    const x = riverW - 14 - rand() * 60;
    const z = riverZ0 + rand() * (riverZ1 - riverZ0);
    if (Math.abs(z - piazza0.z) < 50 && x > riverW - 120) continue;
    if (!isFree(x, z, 4)) continue;
    const w = 14 + rand() * 12;
    const d = 12 + rand() * 10;
    const h = 12 + rand() * 9;
    palazzi.push({ x, y: -0.2, z, rotY: Math.PI / 2, w: d, h, d: w, facade: PALAZZO_FACADES[k % PALAZZO_FACADES.length], roof: PALAZZO_ROOFS[k % PALAZZO_ROOFS.length], street: 1, detail: 'simple' });
    exclusions.push({ x, z, r: Math.min(w, d) * 0.5 });
  }
  {
    const town = new GeometryBatch();
    const townKit = new Kit(town);
    const prand = mulberry32(1527);
    for (const p of palazzi) addPalazzo(townKit, p, prand);
    const townMesh = new THREE.Mesh(town.build(), track.materials.structure);
    townMesh.name = 'romeTown';
    townMesh.castShadow = false;
    townMesh.receiveShadow = true;
    track.decor.add(townMesh);
    track.romeBuildings = buildings;
    track.palazzi = palazzi;
  }

  // --- Végétation : pins parasols, cyprès, platanes des quais
  const pines: Placement[] = [];
  const cypresses: Placement[] = [];
  const planes: Placement[] = [];
  const tryTree = (list: Placement[], x: number, z: number, scale: number, margin = 3): void => {
    if (!isFree(x, z, margin)) return;
    list.push({ x, y: sp.terrainHeight(x, z) - 0.1, z, rotY: rand() * Math.PI * 2, sx: scale, sy: scale * (0.85 + rand() * 0.3), sz: scale });
    exclusions.push({ x, z, r: 2.5 * scale });
  };
  // Pins le long de la Via dei Fori Imperiali (côté Forum) et du Circo Massimo
  for (const tag of ['via', 'circo', 'start']) {
    const g = seg(tag);
    for (let s = g.s0 + 8; s < g.s1; s += 22) {
      const f = frameAtS(sp, s);
      for (const side of tag === 'via' ? [-1] : [-1, 1]) {
        const lat = side * (W + 4 + rand() * 3);
        tryTree(pines, f.p.x + f.r.x * lat, f.p.z + f.r.z * lat, 0.9 + rand() * 0.3, 2.5);
      }
    }
  }
  // Bosquets : Palatin, Colle Oppio, abords du Colisée, rive droite, Saint-Pierre
  const groves: Array<{ x: number; z: number; rx: number; rz: number; n: number; cyp: number }> = [
    { x: -100, z: -42, rx: 60, rz: 22, n: 26, cyp: 6 },
    { x: colo.x + 40, z: colo.z - 10, rx: 40, rz: 70, n: 16, cyp: 3 },
    { x: colo.x - 40, z: colo.z + 5, rx: 20, rz: 20, n: 6, cyp: 2 },
    { x: riverW - 50, z: castle.z - 60, rx: 50, rz: 140, n: 30, cyp: 10 },
    { x: piazza0.x, z: piazza0.z + 70, rx: 60, rz: 25, n: 14, cyp: 4 },
    { x: (castle.x + piazza0.x) / 2, z: castle.z + 40, rx: 50, rz: 30, n: 12, cyp: 4 },
    { x: ven.x + 90, z: ven.z - 5, rx: 50, rz: 15, n: 8, cyp: 2 },
  ];
  for (const gv of groves) {
    for (let k = 0; k < gv.n * 3 && k < 400; k++) {
      const x = gv.x + (rand() * 2 - 1) * gv.rx;
      const z = gv.z + (rand() * 2 - 1) * gv.rz;
      if (k % 3 !== 0) continue;
      tryTree(pines, x, z, 0.8 + rand() * 0.45);
    }
    for (let k = 0; k < gv.cyp; k++) {
      tryTree(cypresses, gv.x + (rand() * 2 - 1) * gv.rx, gv.z + (rand() * 2 - 1) * gv.rz, 0.9 + rand() * 0.3, 2);
    }
  }
  // Platanes des quais (Lungotevere) des deux côtés de la route
  for (const tag of ['quay', 'quayUp', 'tevere']) {
    const g = seg(tag);
    for (let s = g.s0 + 5; s < g.s1; s += 13) {
      const f = frameAtS(sp, s);
      for (const side of [-1, 1]) {
        const lat = side * (W + 3);
        tryTree(planes, f.p.x + f.r.x * lat, f.p.z + f.r.z * lat, 0.95 + rand() * 0.15, 2);
      }
    }
  }
  for (const pp of piazza.pines) pines.push({ x: pp.x, y: sp.terrainHeight(pp.x, pp.z) - 0.1, z: pp.z, rotY: rand() * Math.PI * 2, sx: pp.scale, sy: pp.scale, sz: pp.scale });
  track.decor.add(makeInstanced('romePines', pineGeometry(), track.materials.structure, pines, true));
  track.decor.add(makeInstanced('romeCypresses', cypressGeometry(), track.materials.structure, cypresses, true));
  track.decor.add(makeInstanced('romePlaneTrees', planeTreeGeometry(), track.materials.structure, planes, true));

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
    track.decor.add(scooters.mesh);
    track.scooters = scooters;
    track.movingObstacles = [...scooters.obstacles, ...stumps];
    track.addUpdater((dt) => scooters.update(dt));
  }

  // Eau : léger miroitement
  track.addUpdater((_dt, time) => {
    waterMat.emissiveIntensity = 0.8 + 0.35 * Math.sin(time * 1.3);
  });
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

/** Pavés des ruelles (damier décalé à deux tons) + terre de la bande intérieure du raccourci. */
function addCobblesAndDirt(sp: TrackSpline, ground: GeometryBatch, R: number, W: number): void {
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const pt = (s: number, lat: number, dy: number): THREE.Vector3 => {
    sp.frameAt(s, p, t, r);
    return new THREE.Vector3(p.x + r.x * lat, p.y + dy, p.z + r.z * lat);
  };
  const L = sp.length;
  // v2 : sampietrini en rangs décalés (appareil « en panneresse ») à tons de basalte chaud, plus lisible
  // qu'un damier et 3× moins de triangles.
  const tones = [0x6b6259, 0x635a52, 0x71675b, 0x5e5750, 0x686056].map((c) => new THREE.Color(c));
  const s0 = ROME_COBBLES.t0 * L;
  const s1 = ROME_COBBLES.t1 * L;
  const rowLen = 1.2;
  const chunk = (2 * R) / 3;
  let row = 0;
  for (let s = s0; s < s1 - 1e-3; s += rowLen, row++) {
    const sb = Math.min(s + rowLen, s1);
    const shift = row % 2 === 0 ? 0 : chunk / 2;
    const cuts = [-R];
    for (let la = -R + shift + (shift > 0 ? 0 : chunk); la < R - 0.3; la += chunk) cuts.push(la);
    cuts.push(R);
    for (let c = 0; c + 1 < cuts.length; c++) {
      const col = tones[(row * 7 + c * 3 + ((row * c) % 4)) % tones.length];
      ground.quad(pt(s, cuts[c], 0.065), pt(sb, cuts[c], 0.065), pt(sb, cuts[c + 1], 0.065), pt(s, cuts[c + 1], 0.065), col, up);
    }
  }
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
