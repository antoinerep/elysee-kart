/**
 * Raccourcis exploitables par les bots (`track.shortcuts`, champ optionnel des track-artists) — docs/SHORTCUTS.md § Bots.
 *
 * Par raccourci (construit une fois par circuit, cache WeakMap) :
 * - le tracé conseillé densifié (pas ≈ 1 m), son abscisse cumulée et sa courbure (`xs`, `zs`, `cum`, `curv`) ;
 * - la **route** suivie par un bot engagé (`route`) : ligne de course jusqu'à AI_SHORTCUT_ROUTE_BEFORE m avant
 *   l'entrée, glissement latéral progressif vers l'embouchure, tracé conseillé, retour symétrique sur la ligne de
 *   course jusqu'à AI_SHORTCUT_ROUTE_AFTER m après la sortie ; lissée comme la roule un kart, avec sa courbure.
 *
 * Rentabilité (`estimateShortcut`, `shortcutGain`) : modèle de temps à pas fixe avec la même physique
 * longitudinale que `Kart` (surfaces, pads de boost, moteur, survitesse, lacet), et, pour un bot qui drifte, les
 * mini-turbos qu'il prend sur la ligne principale. La route évaluée est exactement celle que suit le bot.
 * Vol plané : une ligne qui franchit la lèvre d'un tremplin `glide` est parcourue en vol jusqu'à l'atterrissage (mêmes
 * formules que `physics/glide.ts`, posture neutre) : vitesse de vol, ni virage à freiner, ni drift, ni pad survolé,
 * puis boost d'atterrissage. La route du raccourci subit la même règle si elle prend le tremplin.
 * Tout dépend du tracé conseillé et de `sampleGround` : un circuit refondu (pads, tracé) est réévalué sans
 * constante par circuit.
 */
import { Vector3 } from 'three';
import type { HardShortcut, TrackData } from '../core/types';
import { getTrackSampler } from './trackSampler';
import { getRacingLine, type RacingLine } from './racingLine';
import * as A from './aiTuning';
import * as P from '../physics/tuning';
import { glideSink, stepGlideSpeed, stepGlideVertical } from '../physics/glide';

/** Polyligne roulée (pas ≈ 1 m) : points lissés, abscisse cumulée, courbure absolue. */
export interface BotRoute {
  n: number;
  xs: Float64Array;
  zs: Float64Array;
  cum: Float64Array;
  /** Courbure absolue (rad/m) de la polyligne lissée. */
  curv: Float64Array;
  length: number;
  /** Abscisses (m, le long de la route) du début et de la fin du tracé conseillé. */
  pathFrom: number;
  pathTo: number;
}

export interface BotShortcut {
  name: string;
  /** Index dans `track.shortcuts`. */
  index: number;
  /** Abscisses (m) d'entrée et de sortie sur la ligne centrale. */
  entryS: number;
  exitS: number;
  /** Latéral (m) du point d'entrée. */
  entryLat: number;
  /** Latéral (m) du dernier point du tracé, mesuré à l'abscisse de sortie. */
  exitLat: number;
  n: number;
  xs: Float64Array;
  zs: Float64Array;
  /** Abscisse cumulée le long du raccourci (m). */
  cum: Float64Array;
  /** Courbure absolue (rad/m). */
  curv: Float64Array;
  length: number;
  /** Route complète suivie par un bot engagé (approche + tracé + retour). */
  route: BotRoute;
}

const STEP = 1;
const _v = new Vector3();
const _t = new Vector3();
const _a = new Vector3();

function smoothstep(x: number): number {
  const u = x < 0 ? 0 : x > 1 ? 1 : x;
  return u * u * (3 - 2 * u);
}

/** Ajoute à la polyligne le segment (pas ≈ 1 m) du dernier point vers (x, z), extrémité comprise. */
function pushSegment(xs: number[], zs: number[], x: number, z: number): void {
  const x0 = xs[xs.length - 1];
  const z0 = zs[zs.length - 1];
  const k = Math.max(1, Math.round(Math.hypot(x - x0, z - z0)));
  for (let i = 1; i <= k; i++) {
    xs.push(x0 + ((x - x0) * i) / k);
    zs.push(z0 + ((z - z0) * i) / k);
  }
}

/** Lissage (moyenne glissante de rayon AI_SHORTCUT_EVAL_SMOOTH, 2 passes, extrémités fixes). */
function smoothPolyline(xs: ArrayLike<number>, zs: ArrayLike<number>): { xs: Float64Array; zs: Float64Array } {
  const n = xs.length;
  let sx = Float64Array.from(xs);
  let sz = Float64Array.from(zs);
  const R = A.AI_SHORTCUT_EVAL_SMOOTH;
  for (let pass = 0; pass < 2; pass++) {
    const nx = Float64Array.from(sx);
    const nz = Float64Array.from(sz);
    for (let i = R; i < n - R; i++) {
      let ax = 0;
      let az = 0;
      for (let j = -R; j <= R; j++) {
        ax += sx[i + j];
        az += sz[i + j];
      }
      nx[i] = ax / (2 * R + 1);
      nz[i] = az / (2 * R + 1);
    }
    sx = nx;
    sz = nz;
  }
  return { xs: sx, zs: sz };
}

/**
 * Abscisse cumulée et courbure absolue (demi-fenêtre AI_SHORTCUT_EVAL_CURV_WINDOW points) d'une polyligne.
 * Les points confondus sont ignorés (pas de cap `atan2(0, 0)` aux extrémités ni aux raccords).
 */
function cumCurv(xs: Float64Array, zs: Float64Array): { cum: Float64Array; curv: Float64Array } {
  const n = xs.length;
  const cum = new Float64Array(n);
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]);
  const curv = new Float64Array(n);
  const W = A.AI_SHORTCUT_EVAL_CURV_WINDOW;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - W);
    const b = Math.min(n - 1, i + W);
    if (cum[i] - cum[a] < 0.5 || cum[b] - cum[i] < 0.5) continue;
    const h1 = Math.atan2(xs[i] - xs[a], zs[i] - zs[a]);
    const h2 = Math.atan2(xs[b] - xs[i], zs[b] - zs[i]);
    const dh = Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1));
    curv[i] = Math.abs(dh) / Math.max(0.5, (cum[b] - cum[a]) / 2);
  }
  return { cum, curv };
}

/** Latéral (m) d'un point par rapport à la ligne centrale à l'abscisse s. */
function lateralAt(track: TrackData, s: number, x: number, z: number): number {
  const smp = getTrackSampler(track);
  smp.pointAt(s, 0, _v);
  smp.tangentAt(s, _t);
  return (x - _v.x) * -_t.z + (z - _v.z) * _t.x;
}

type RouteSource = Pick<BotShortcut, 'entryS' | 'exitS' | 'entryLat' | 'exitLat' | 'n' | 'xs' | 'zs'>;

/**
 * Route « ligne de course → embouchure → tracé → ligne de course » sur [entrée − before, sortie + after] (m de
 * ligne centrale). Glissement latéral smoothstep sur AI_SHORTCUT_EVAL_RAMP m vers le latéral de l'embouchure
 * (borné à la chaussée) jusqu'à AI_SHORTCUT_EVAL_JOIN m de l'entrée, puis droite vers le 1er point ; symétrique
 * en sortie. Lissée (c'est la trajectoire roulée).
 */
export function buildRoute(track: TrackData, sc: RouteSource, rl: RacingLine, before: number, after: number): BotRoute {
  const smp = rl.smp;
  const join = A.AI_SHORTCUT_EVAL_JOIN;
  const ramp = A.AI_SHORTCUT_EVAL_RAMP;
  const lim = Math.max(0, track.roadHalfWidth - 1);
  // Raccord dans l'axe du passage (prolongé de JOIN m) s'il tombe sur la chaussée : on entre droit dans
  // l'embouchure sans en frôler les montants ; sinon (embouchure perpendiculaire), latéral de l'embouchure borné.
  const axisLat = (k0: number, k1: number, s: number, sign: number, fallback: number): number => {
    const dx = sc.xs[k1] - sc.xs[k0];
    const dz = sc.zs[k1] - sc.zs[k0];
    const l = Math.hypot(dx, dz) || 1;
    const x = sc.xs[k0] + (sign * dx * join) / l;
    const z = sc.zs[k0] + (sign * dz * join) / l;
    const lat = lateralAt(track, s, x, z);
    const g = track.sampleGround(x, z);
    return Math.abs(lat) <= lim && g !== null && g.surface !== 'offroad' ? lat : Math.max(-lim, Math.min(lim, fallback));
  };
  const kA = Math.min(sc.n - 1, 4);
  const latIn = axisLat(0, kA, sc.entryS - join, -1, sc.entryLat);
  const latOut = axisLat(sc.n - 1, Math.max(0, sc.n - 1 - 4), sc.exitS + join, -1, sc.exitLat);
  const xs: number[] = [];
  const zs: number[] = [];
  for (let d = -before; d <= -join; d += 1) {
    const s = sc.entryS + d;
    const o = rl.offsetAt(s);
    smp.pointAt(s, o + (latIn - o) * smoothstep((d + join + ramp) / ramp), _a);
    xs.push(_a.x);
    zs.push(_a.z);
  }
  pushSegment(xs, zs, sc.xs[0], sc.zs[0]);
  const iFrom = xs.length - 1;
  for (let i = 1; i < sc.n; i++) {
    xs.push(sc.xs[i]);
    zs.push(sc.zs[i]);
  }
  const iTo = xs.length - 1;
  let first = true;
  for (let d = join; d <= Math.max(join, after); d += 1) {
    const s = sc.exitS + d;
    const o = rl.offsetAt(s);
    smp.pointAt(s, o + (latOut - o) * smoothstep(1 - (d - join) / ramp), _a);
    if (first) {
      pushSegment(xs, zs, _a.x, _a.z);
      first = false;
    } else {
      xs.push(_a.x);
      zs.push(_a.z);
    }
  }
  const sm = smoothPolyline(xs, zs);
  const { cum, curv } = cumCurv(sm.xs, sm.zs);
  const n = sm.xs.length;
  return { n, xs: sm.xs, zs: sm.zs, cum, curv, length: cum[n - 1], pathFrom: cum[iFrom], pathTo: cum[iTo] };
}

/** Tracé mesuré (abscisses, courbure) et sa route, prise `before` m avant l'entrée. */
function measured(track: TrackData, rl: RacingLine, sc: { name: string; entryT: number; exitT: number }, index: number, xs: number[], zs: number[], before: number): BotShortcut {
  const L = track.length;
  const n = xs.length;
  const cum = new Float64Array(n);
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]);
  const curv = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 2);
    const b = Math.min(n - 1, i + 2);
    const c = Math.min(n - 1, b + 2);
    const a0 = Math.max(0, a - 2);
    if (b <= a || c <= b || a <= a0) continue;
    const h1 = Math.atan2(xs[a] - xs[a0], zs[a] - zs[a0]);
    const h2 = Math.atan2(xs[c] - xs[b], zs[c] - zs[b]);
    let d = h2 - h1;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const len = Math.max(0.5, cum[c] - cum[a0]) * 0.75;
    curv[i] = Math.abs(d) / len;
  }
  // Latéraux mesurés sur la ligne centrale échantillonnée (la projection du circuit peut être remplacée par
  // celle d'un couloir de raccourci près de l'entrée).
  const entryS = (((sc.entryT % 1) + 1) % 1) * L;
  const exitS = (((sc.exitT % 1) + 1) % 1) * L;
  const base = {
    name: sc.name,
    index,
    entryS,
    exitS,
    entryLat: lateralAt(track, entryS, xs[0], zs[0]),
    exitLat: lateralAt(track, exitS, xs[n - 1], zs[n - 1]),
    n,
    xs: Float64Array.from(xs),
    zs: Float64Array.from(zs),
    cum,
    curv,
    length: cum[n - 1],
  };
  return { ...base, route: buildRoute(track, base, rl, before, A.AI_SHORTCUT_ROUTE_AFTER) };
}

function build(track: TrackData): BotShortcut[] {
  const out: BotShortcut[] = [];
  const list = track.shortcuts;
  if (!list) return out;
  const rl = getRacingLine(track);
  for (let index = 0; index < list.length; index++) {
    const sc = list[index];
    if (!sc.path || sc.path.length < 2) continue;
    const xs: number[] = [];
    const zs: number[] = [];
    for (let i = 0; i < sc.path.length - 1; i++) {
      const a = sc.path[i];
      const b = sc.path[i + 1];
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      const k = Math.max(1, Math.ceil(d / STEP));
      for (let j = 0; j < k; j++) {
        xs.push(a.x + ((b.x - a.x) * j) / k);
        zs.push(a.z + ((b.z - a.z) * j) / k);
      }
    }
    const last = sc.path[sc.path.length - 1];
    xs.push(last.x);
    zs.push(last.z);
    out.push(measured(track, rl, sc, index, xs, zs, A.AI_SHORTCUT_ROUTE_BEFORE));
  }
  return out;
}

const cache = new WeakMap<TrackData, BotShortcut[]>();

export function getBotShortcuts(track: TrackData): BotShortcut[] {
  let s = cache.get(track);
  if (!s) {
    s = build(track);
    cache.set(track, s);
  }
  return s;
}

/** Raccourci fou vu par un bot : la bonne route, et celle d'un raté (décalée hors de la ligne). */
export interface BotHardShortcut {
  hard: HardShortcut;
  good: BotShortcut;
  bad: BotShortcut;
  /** La route part à cette distance (m) de l'entrée. */
  before: number;
}

const hardCache = new WeakMap<TrackData, BotHardShortcut[]>();

export function getBotHardShortcuts(track: TrackData): BotHardShortcut[] {
  let out = hardCache.get(track);
  if (!out) {
    const rl = getRacingLine(track);
    out = (track.hardShortcuts ?? []).map((hard, index) => {
      const before = hard.kind === 'hole' ? A.BOT_HARD_HOLE_BEFORE : A.AI_SHORTCUT_ROUTE_BEFORE;
      const route = (shift: number): BotShortcut => {
        const p = hard.path;
        const xs: number[] = [];
        const zs: number[] = [];
        p.forEach((q, i) => {
          const a = p[Math.max(0, i - 1)];
          const b = p[Math.min(p.length - 1, i + 1)];
          const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
          const x = q.x - ((b.z - a.z) / l) * shift;
          const z = q.z + ((b.x - a.x) / l) * shift;
          if (i === 0) {
            xs.push(x);
            zs.push(z);
          } else pushSegment(xs, zs, x, z);
        });
        return measured(track, rl, hard, index, xs, zs, before);
      };
      return { hard, good: route(0), bad: route(A.BOT_HARD_FAIL_SHIFT), before };
    });
    hardCache.set(track, out);
  }
  return out;
}

// ───────────────────────────── Rentabilité d'un raccourci ─────────────────────────────

/** Profil d'une polyligne roulée prêt à simuler. */
interface EvalPath {
  ds: Float64Array;
  curv: Float64Array;
  /** Multiplicateur de vmax de la surface (`speedMult`). */
  mult: Float64Array;
  offroad: Uint8Array;
  boost: Uint8Array;
  /** Hauteur du sol (m ; NaN : vide) et, à la lèvre d'un tremplin de vol, vitesse verticale d'envol (m/s ; 0 ailleurs). */
  height: Float64Array;
  launch: Float64Array;
}

/** Vitesse d'envol si (x, z) vient de quitter un tremplin de vol (le plus proche, comme `Kart`), sinon 0. */
function glideLaunch(track: TrackData, x: number, z: number, dx: number, dz: number): number {
  let best = P.RAMP_SEARCH_RADIUS * P.RAMP_SEARCH_RADIUS;
  let out = 0;
  for (const r of track.ramps) {
    const d = (r.position.x - x) ** 2 + (r.position.z - z) ** 2;
    if (d >= best) continue;
    best = d;
    const fwd = dx * r.forward.x + dz * r.forward.z >= Math.hypot(dx, dz) * P.GLIDE_RAMP_MIN_DOT;
    out = r.glide && fwd ? r.launchUp : 0;
  }
  return out;
}

/**
 * Profil d'une polyligne déjà lissée (courbure `curv` par point) ; surfaces lues sous les points, ou sous le pad
 * visé (`padX`/`padZ`, NaN : aucun) par un bot qui cherche les pads.
 */
function profile(
  track: TrackData,
  xs: ArrayLike<number>,
  zs: ArrayLike<number>,
  curv: ArrayLike<number>,
  padX?: Float64Array,
  padZ?: Float64Array,
): EvalPath {
  const m = Math.max(1, xs.length - 1);
  const ds = new Float64Array(m);
  const c = new Float64Array(m);
  const mult = new Float64Array(m);
  const offroad = new Uint8Array(m);
  const boost = new Uint8Array(m);
  const height = new Float64Array(m);
  const launch = new Float64Array(m);
  let onRamp = false;
  for (let i = 0; i < m; i++) {
    ds[i] = Math.hypot(xs[i + 1] - xs[i], zs[i + 1] - zs[i]);
    c[i] = curv[i];
    let g = track.sampleGround(xs[i], zs[i]);
    height[i] = g ? g.height : NaN;
    const ramp = g !== null && g.surface === 'ramp';
    if (onRamp && !ramp) launch[i] = glideLaunch(track, xs[i], zs[i], xs[i + 1] - xs[i], zs[i + 1] - zs[i]);
    onRamp = ramp;
    if (padX && padZ && !Number.isNaN(padX[i])) {
      const gp = track.sampleGround(padX[i], padZ[i]);
      if (gp && gp.surface === 'boost') g = gp;
    }
    mult[i] = g ? (g.speedMult ?? 1) : 1;
    offroad[i] = g && g.surface === 'offroad' ? 1 : 0;
    boost[i] = g && g.surface === 'boost' ? 1 : 0;
  }
  return { ds, curv: c, mult, offroad, boost, height, launch };
}

/** Performances d'un kart utilisées par le modèle (stats publiques + difficulté + profil de pilotage). */
export interface KartPerf {
  /** vmax (m/s) sur route. */
  vmax: number;
  /** Accélération moteur effective (m/s²). */
  accel: number;
  /** Lacet disponible hors drift à vmax (rad/s). */
  yaw: number;
  /**
   * Lacet disponible à l'arrêt (rad/s ; défaut yaw × TURN_RATE_LOW / TURN_RATE_HIGH) : comme `Kart`, le lacet
   * varie linéairement de yawLow (v = 0) à yaw (v = vmax), d'où une vitesse de virage v = yawLow / (k + (yawLow − yaw) / vmax).
   */
  yawLow?: number;
  /** Rythme du bot (lever de pied hors boost au-delà de pace × vmax, `AiLevel.pace`) ; défaut 1. */
  pace?: number;
  /**
   * Niveau de mini-turbo visé sur la ligne principale (0 : pas de drift — mesure de référence ; 1..3 : bot qui
   * drifte dans les virages et y gagne des mini-turbos). La route du raccourci est roulée sans drift.
   */
  driftLevel?: number;
  /** Cap cumulé minimal (rad) d'un virage pour y lancer un drift (`AiLevel.driftMinHeading`) ; défaut 0,4. */
  driftMinHeading?: number;
}

const DRIFT_THRESH = [0, P.DRIFT_LEVEL1, P.DRIFT_LEVEL2, P.DRIFT_LEVEL3];

/** Cap cumulé (rad) du virage qui commence en i, tant qu'il demande au moins AI_SHORTCUT_EVAL_DRIFT_YAW × SCAN_END à la vitesse v. */
function turnAhead(p: EvalPath, i: number, v: number): number {
  const kMin = (A.AI_SHORTCUT_EVAL_DRIFT_YAW * A.AI_DRIFT_SCAN_END) / Math.max(1, v);
  let sum = 0;
  let gap = 0;
  let dist = 0;
  const maxDist = A.AI_DRIFT_SCAN_TIME * v;
  for (let j = i; j < p.ds.length && dist < maxDist; j++) {
    if (p.curv[j] < kMin) {
      gap += p.ds[j];
      if (gap > A.AI_SHORTCUT_EVAL_DRIFT_GAP) break;
    } else gap = 0;
    sum += p.curv[j] * p.ds[j];
    dist += p.ds[j];
  }
  return sum;
}

/**
 * Temps (s) pour parcourir `p` en partant à `v0` : intégration à pas fixe des règles de `Kart` (surfaces, pads,
 * moteur, survitesse, boost), vitesse plafonnée par le lacet (`yaw / courbure`) avec freinage anticipé ; si
 * `driftLevel` > 0, drift dans les virages assez marqués et mini-turbo à la sortie (modèle simplifié).
 */
function pathTime(p: EvalPath, perf: KartPerf, v0: number, driftLevel: number, noDriftFrom = Infinity, noDriftTo = -Infinity): number {
  const m = p.ds.length;
  const cap = new Float64Array(m);
  const yawLow = perf.yawLow ?? (perf.yaw * P.TURN_RATE_LOW) / P.TURN_RATE_HIGH;
  const slope = (yawLow - perf.yaw) / perf.vmax;
  const pace = perf.pace ?? 1;
  for (let i = 0; i < m; i++) cap[i] = p.curv[i] > 1e-4 ? yawLow / (p.curv[i] + slope) : Infinity;
  // Un virage situé après une lèvre de vol est survolé : il ne fait pas freiner avant l'envol.
  for (let i = m - 2; i >= 0; i--) if (p.launch[i + 1] <= 0) cap[i] = Math.min(cap[i], Math.sqrt(cap[i + 1] * cap[i + 1] + 2 * A.AI_SHORTCUT_EVAL_BRAKE * p.ds[i]));
  const dt = A.AI_SHORTCUT_EVAL_DT;
  let i = 0;
  let along = 0;
  let v = Math.min(v0, cap[0]);
  let t = 0;
  let boostT = 0;
  let boostMult = 1;
  let onBoost = false;
  let drifting = false;
  let charge = 0;
  let low = 0;
  let cool = 0;
  const target = DRIFT_THRESH[Math.max(0, Math.min(3, driftLevel))];
  const minHeading = perf.driftMinHeading ?? 0.4;
  let air = false;
  let y = 0;
  let vy = 0;
  let airT = 0;
  while (i < m && t < 120) {
    if (!air && p.launch[i] > 0) {
      air = true;
      drifting = false;
      y = i > 0 ? p.height[i - 1] : p.height[i];
      vy = p.launch[i];
      airT = 0;
    }
    if (air) {
      const open = airT >= P.GLIDE_OPEN_DELAY && airT < P.GLIDE_OPEN_DELAY + P.GLIDE_MAX_TIME;
      if (open) {
        v = stepGlideSpeed(v, perf.vmax * (boostT > 0 ? Math.min(boostMult, P.GLIDE_BOOST_MULT_MAX) : P.GLIDE_SPEED_MULT), dt);
        vy = stepGlideVertical(vy, glideSink(0, perf.vmax), dt);
      } else vy -= P.GRAVITY * dt;
      y += vy * dt;
      airT += dt;
      t += dt;
      boostT = Math.max(0, boostT - dt);
      let step = v * dt;
      // Une seule envolée à la fois : la lèvre est déjà franchie.
      while (i < m && along + step >= p.ds[i]) {
        step -= p.ds[i] - along;
        along = 0;
        i++;
      }
      along += step;
      if (i < m && vy <= 0 && y <= p.height[i]) {
        air = false;
        onBoost = false;
        boostMult = Math.max(boostT > 0 ? boostMult : 1, P.GLIDE_LAND_BOOST_MULT);
        boostT = Math.max(boostT, P.GLIDE_LAND_BOOST_DURATION);
      }
      continue;
    }
    const isBoost = p.boost[i] === 1;
    if (isBoost && !onBoost) {
      boostMult = boostT > 0 ? Math.max(boostMult, P.BOOST_PAD_MULT) : P.BOOST_PAD_MULT;
      boostT = Math.max(boostT, P.BOOST_PAD_DURATION);
    }
    onBoost = isBoost;
    if (driftLevel > 0 && !(i >= noDriftFrom && i <= noDriftTo && !drifting)) {
      const needYaw = v * p.curv[i];
      cool -= dt;
      if (!drifting) {
        if (cool <= 0 && needYaw >= A.AI_SHORTCUT_EVAL_DRIFT_YAW && v >= A.AI_DRIFT_MIN_SPEED_FRAC * perf.vmax && turnAhead(p, i, v) >= minHeading) {
          drifting = true;
          charge = 0;
          low = 0;
        }
      } else {
        charge += P.DRIFT_CHARGE_RATE * A.AI_SHORTCUT_EVAL_DRIFT_CHARGE * dt;
        low = needYaw < A.AI_SHORTCUT_EVAL_DRIFT_YAW ? low + dt : 0;
        const lvl = charge >= P.DRIFT_LEVEL3 ? 3 : charge >= P.DRIFT_LEVEL2 ? 2 : charge >= P.DRIFT_LEVEL1 ? 1 : 0;
        if (charge >= target || (low > A.AI_SHORTCUT_EVAL_DRIFT_HOLD && lvl >= 1) || low > A.AI_SHORTCUT_EVAL_DRIFT_HOLD * 3) {
          drifting = false;
          cool = A.AI_SHORTCUT_EVAL_DRIFT_COOLDOWN;
          if (lvl >= 1) {
            boostMult = boostT > 0 ? Math.max(boostMult, P.MINITURBO_MULT[lvl]) : P.MINITURBO_MULT[lvl];
            boostT = Math.max(boostT, P.MINITURBO_DURATION[lvl]);
          }
        }
      }
    }
    const off = p.offroad[i] === 1;
    const base = perf.vmax * p.mult[i];
    const boosting = boostT > 0;
    const vt = boosting ? base * boostMult * (off ? P.OFFROAD_BOOST_MULT : 1) : base * pace * (off ? P.OFFROAD_SPEED_MULT : 1);
    if (boosting && v < vt) v = Math.min(vt, v + P.BOOST_ACCEL * dt);
    else if (v > vt) v = Math.max(vt, v - (P.OVERSPEED_DECEL + (off ? P.OFFROAD_EXTRA_DECEL : 0)) * dt);
    else {
      const u = v / vt;
      v = Math.min(vt, v + perf.accel * (1 - u * u) * dt);
    }
    if (v > cap[i]) v = cap[i];
    boostT = Math.max(0, boostT - dt);
    let step = Math.max(0.05, v) * dt;
    while (i < m && along + step >= p.ds[i]) {
      step -= p.ds[i] - along;
      along = 0;
      i++;
    }
    along += step;
    t += dt;
  }
  return t;
}

export interface ShortcutEstimate {
  /** Temps estimé par la ligne principale (s). */
  tMain: number;
  /** Temps estimé par la route du raccourci (s). */
  tCut: number;
  /** tMain − tCut (s, > 0 : le raccourci est plus rapide). */
  gain: number;
}

export interface EstimateOptions {
  /** Fenêtre (m de ligne centrale) avant l'entrée et après la sortie (défaut : route des bots). */
  before?: number;
  after?: number;
  /** Vitesse de départ (défaut : vmax). */
  v0?: number;
  /**
   * Lignes principales candidates (polylignes, pas ≈ 1 m) : on garde la plus rapide. Défaut : la ligne de course
   * (avec les pads visés si `seekPads`). Sert au recalage sur la mesure de référence (mêmes lignes qu'elle).
   */
  mainLines?: { xs: ArrayLike<number>; zs: ArrayLike<number> }[];
  /** Routes de raccourci candidates (polylignes, pas ≈ 1 m) : la plus rapide remplace la route des bots. */
  cutLines?: { xs: ArrayLike<number>; zs: ArrayLike<number> }[];
  /** Le bot va chercher les pads de boost de la ligne principale (`AiLevel.seekPads`). */
  seekPads?: boolean;
}

/** Temps de la plus rapide des polylignes (lissées comme la route). */
function bestLineTime(track: TrackData, lines: { xs: ArrayLike<number>; zs: ArrayLike<number> }[], perf: KartPerf, v0: number, drift: number): number {
  let t = Infinity;
  for (const line of lines) {
    const sm = smoothPolyline(line.xs, line.zs);
    const cc = cumCurv(sm.xs, sm.zs);
    t = Math.min(t, pathTime(profile(track, sm.xs, sm.zs, cc.curv), perf, v0, drift));
  }
  return t;
}

/** Estimation détaillée « ligne principale » contre « route du raccourci ». */
export function estimateShortcut(track: TrackData, sc: BotShortcut, rl: RacingLine, perf: KartPerf, opts: EstimateOptions = {}): ShortcutEstimate {
  const smp = rl.smp;
  const before = opts.before ?? A.AI_SHORTCUT_ROUTE_BEFORE;
  const after = opts.after ?? A.AI_SHORTCUT_ROUTE_AFTER;
  const v0 = opts.v0 ?? perf.vmax;
  const drift = perf.driftLevel ?? 0;
  let span = sc.exitS - sc.entryS;
  if (span < 0) span += smp.length;
  let tMain = Infinity;
  if (opts.mainLines) tMain = bestLineTime(track, opts.mainLines, perf, v0, drift);
  else {
    const n = Math.floor(span + after + before) + 1;
    const mx = new Float64Array(n);
    const mz = new Float64Array(n);
    const px = new Float64Array(n).fill(NaN);
    const pz = new Float64Array(n);
    const curv = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      const s = sc.entryS - before + k;
      smp.pointAt(s, rl.offsetAt(s), _a);
      mx[k] = _a.x;
      mz[k] = _a.z;
      const idx = rl.index(s);
      curv[k] = Math.abs(rl.curv[idx]);
      if (opts.seekPads && !Number.isNaN(rl.padLat[idx])) {
        smp.pointAt(s, rl.padLat[idx], _a);
        px[k] = _a.x;
        pz[k] = _a.z;
      }
    }
    tMain = pathTime(profile(track, mx, mz, curv, px, pz), perf, v0, drift);
  }
  let tCut: number;
  if (opts.cutLines) tCut = bestLineTime(track, opts.cutLines, perf, v0, 0);
  else {
    const route = before === A.AI_SHORTCUT_ROUTE_BEFORE && after === A.AI_SHORTCUT_ROUTE_AFTER ? sc.route : buildRoute(track, sc, rl, before, after);
    // Drift (mini-turbos) seulement hors de la route des bots : avant la décision et après le retour.
    const from = Math.max(0, before - A.AI_SHORTCUT_APPROACH);
    const to = route.length - Math.max(0, after - A.AI_SHORTCUT_ROUTE_AFTER);
    let iFrom = 0;
    while (iFrom < route.n - 1 && route.cum[iFrom] < from) iFrom++;
    let iTo = iFrom;
    while (iTo < route.n - 1 && route.cum[iTo] < to) iTo++;
    // Le bot (poursuite à lookahead) coupe les raccords de la route mieux que le plafond de courbure : crédit
    // constant recalé sur les bancs A/B bot (tests/unit/ai-shortcuts.test.ts).
    tCut = pathTime(profile(track, route.xs, route.zs, route.curv), perf, v0, drift, iFrom, iTo) - A.AI_SHORTCUT_EVAL_ROUTE_CREDIT;
  }
  return { tMain, tCut, gain: tMain - tCut };
}

const gainCache = new WeakMap<BotShortcut, Map<number, number>>();

/**
 * Gain estimé (s, > 0 : le raccourci est plus rapide) pour un bot : ligne de course (mini-turbos au niveau visé,
 * pads si `seekPads`) contre route du raccourci, de la décision (AI_SHORTCUT_APPROACH m avant l'entrée) à
 * AI_SHORTCUT_EVAL_AFTER m après la sortie, départ à vmax. Mis en cache.
 */
export function shortcutGain(
  track: TrackData,
  sc: BotShortcut,
  rl: RacingLine,
  vmax: number,
  accel: number,
  yaw: number,
  driftLevel = 0,
  seekPads = false,
  pace = 1,
): number {
  let m = gainCache.get(sc);
  if (!m) {
    m = new Map();
    gainCache.set(sc, m);
  }
  const key = ((Math.round(vmax * 10) * 1000 + Math.round(accel * 10)) * 1000 + Math.round(yaw * 100)) * 10 + driftLevel * 2 + (seekPads ? 1 : 0) + Math.round(pace * 100) * 1e13;
  const hit = m.get(key);
  if (hit !== undefined) return hit;
  const gain = estimateShortcut(track, sc, rl, { vmax, accel, yaw, driftLevel, pace }, { seekPads, before: A.AI_SHORTCUT_APPROACH, after: A.AI_SHORTCUT_EVAL_AFTER }).gain;
  m.set(key, gain);
  return gain;
}
