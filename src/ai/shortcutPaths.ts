/**
 * Raccourcis exploitables par les bots (`track.shortcuts`, champ optionnel des track-artists) :
 * polyligne densifiée (pas ≈ 1 m), abscisse cumulée, courbure absolue, abscisses d'entrée/sortie
 * sur la ligne centrale et latéral d'entrée. Construit une fois par circuit (cache WeakMap).
 */
import { Vector3 } from 'three';
import type { TrackData } from '../core/types';
import { getTrackSampler } from './trackSampler';
import type { RacingLine } from './racingLine';
import * as A from './aiTuning';
import * as P from '../physics/tuning';

export interface BotShortcut {
  name: string;
  /** Abscisses (m) d'entrée et de sortie sur la ligne centrale. */
  entryS: number;
  exitS: number;
  /** Latéral (m) du point d'entrée. */
  entryLat: number;
  n: number;
  xs: Float64Array;
  zs: Float64Array;
  /** Abscisse cumulée le long du raccourci (m). */
  cum: Float64Array;
  /** Courbure absolue (rad/m). */
  curv: Float64Array;
  length: number;
}

const STEP = 1;
const _v = new Vector3();
const _t = new Vector3();

function build(track: TrackData): BotShortcut[] {
  const out: BotShortcut[] = [];
  const list = track.shortcuts;
  if (!list) return out;
  const L = track.length;
  const smp = getTrackSampler(track);
  for (const sc of list) {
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
    // Latéral d'entrée mesuré sur la ligne centrale échantillonnée (la projection du circuit peut être
    // remplacée par celle d'un couloir de raccourci près de l'entrée).
    const entryS = (((sc.entryT % 1) + 1) % 1) * L;
    smp.pointAt(entryS, 0, _v);
    smp.tangentAt(entryS, _t);
    const entryLat = (xs[0] - _v.x) * -_t.z + (zs[0] - _v.z) * _t.x;
    out.push({
      name: sc.name,
      entryS,
      exitS: (((sc.exitT % 1) + 1) % 1) * L,
      entryLat,
      n,
      xs: Float64Array.from(xs),
      zs: Float64Array.from(zs),
      cum,
      curv,
      length: cum[n - 1],
    });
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

// ───────────────────────────── Rentabilité d'un raccourci ─────────────────────────────

/** Multiplicateur de vmax d'une surface (hors-piste, gué, terre, pavés…). */
function surfaceMult(track: TrackData, x: number, z: number): number {
  const g = track.sampleGround(x, z);
  if (!g) return 1;
  if (g.surface === 'offroad') return P.OFFROAD_SPEED_MULT;
  if (g.surface === 'boost') return 1;
  return g.speedMult ?? 1;
}

/**
 * Temps (s) d'un tracé échantillonné (pas `ds_i`, courbure `k_i`, multiplicateur de surface `m_i`) par un
 * modèle 1-D : vitesse plafonnée par le lacet et la surface, freinage anticipé (passe arrière),
 * accélération moteur / décélération de survitesse (passe avant). Départ à `v0`.
 */
function lapSim(ds: number[], k: number[], m: number[], vmax: number, accel: number, yaw: number, v0: number): number {
  const n = ds.length;
  const cap = new Float64Array(n);
  for (let i = 0; i < n; i++) cap[i] = Math.min(vmax * m[i], k[i] > 1e-4 ? yaw / k[i] : Infinity);
  for (let i = n - 2; i >= 0; i--) cap[i] = Math.min(cap[i], Math.sqrt(cap[i + 1] * cap[i + 1] + 2 * A.AI_BRAKE_DECEL * ds[i]));
  let v = Math.min(v0, cap[0]);
  let t = 0;
  for (let i = 0; i < n; i++) {
    const vt = vmax * m[i];
    const vs = Math.max(2, v);
    let nv: number;
    if (v > vt) nv = v - ((P.OVERSPEED_DECEL + (m[i] <= P.OFFROAD_SPEED_MULT ? P.OFFROAD_EXTRA_DECEL : 0)) * ds[i]) / vs;
    else {
      const u = v / vt;
      nv = v + (accel * (1 - u * u) * ds[i]) / vs;
    }
    nv = Math.min(nv, cap[i]);
    t += (2 * ds[i]) / Math.max(1, v + nv);
    v = nv;
  }
  return t;
}

const gainCache = new WeakMap<BotShortcut, Map<number, number>>();
const _a = new Vector3();
const _b = new Vector3();

/**
 * Gain estimé (s, > 0 : le raccourci est plus rapide) d'un raccourci pour un kart de vmax `vmax`, en comparant
 * « approche + tracé + retour » à la ligne de course (créditée du bonus de mini-turbos AI_SHORTCUT_MAIN_BONUS).
 */
export function shortcutGain(track: TrackData, sc: BotShortcut, rl: RacingLine, vmax: number, accel: number, yaw: number): number {
  let m = gainCache.get(sc);
  if (!m) {
    m = new Map();
    gainCache.set(sc, m);
  }
  const key = Math.round(vmax * 10) * 1000 + Math.round(yaw * 100);
  const hit = m.get(key);
  if (hit !== undefined) return hit;
  const smp = rl.smp;
  const pad = A.AI_SHORTCUT_EVAL_PAD;
  let span = sc.exitS - sc.entryS;
  if (span < 0) span += smp.length;
  // Ligne de course.
  const ds: number[] = [];
  const ks: number[] = [];
  const ms: number[] = [];
  for (let d = -pad; d < span + pad; d += 1) {
    smp.pointAt(sc.entryS + d, rl.offsetAt(sc.entryS + d), _a);
    smp.pointAt(sc.entryS + d + 1, rl.offsetAt(sc.entryS + d + 1), _b);
    ds.push(Math.hypot(_b.x - _a.x, _b.z - _a.z));
    ks.push(Math.abs(rl.curv[rl.index(sc.entryS + d)]));
    ms.push(surfaceMult(track, _a.x, _a.z));
  }
  const tMain = lapSim(ds, ks, ms, vmax, accel, yaw, vmax) * A.AI_SHORTCUT_MAIN_BONUS;
  // Approche (ligne → entrée), tracé, retour (sortie → ligne).
  const xs: number[] = [];
  const zs: number[] = [];
  smp.pointAt(sc.entryS - pad, rl.offsetAt(sc.entryS - pad), _a);
  const nA = Math.max(2, Math.round(Math.hypot(sc.xs[0] - _a.x, sc.zs[0] - _a.z)));
  for (let i = 0; i < nA; i++) {
    xs.push(_a.x + ((sc.xs[0] - _a.x) * i) / nA);
    zs.push(_a.z + ((sc.zs[0] - _a.z) * i) / nA);
  }
  for (let i = 0; i < sc.n; i++) {
    xs.push(sc.xs[i]);
    zs.push(sc.zs[i]);
  }
  smp.pointAt(sc.exitS + pad, rl.offsetAt(sc.exitS + pad), _b);
  const lx = sc.xs[sc.n - 1];
  const lz = sc.zs[sc.n - 1];
  const nB = Math.max(2, Math.round(Math.hypot(_b.x - lx, _b.z - lz)));
  for (let i = 1; i <= nB; i++) {
    xs.push(lx + ((_b.x - lx) * i) / nB);
    zs.push(lz + ((_b.z - lz) * i) / nB);
  }
  const ds2: number[] = [];
  const ks2: number[] = [];
  const ms2: number[] = [];
  const n = xs.length;
  for (let i = 0; i < n - 1; i++) {
    ds2.push(Math.hypot(xs[i + 1] - xs[i], zs[i + 1] - zs[i]));
    const a = Math.max(0, i - 6);
    const b = Math.min(n - 1, i + 6);
    const h1 = Math.atan2(xs[i] - xs[a], zs[i] - zs[a]);
    const h2 = Math.atan2(xs[b] - xs[i], zs[b] - zs[i]);
    const dh = Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1));
    let len = 0;
    for (let j = a; j < b; j++) len += Math.hypot(xs[j + 1] - xs[j], zs[j + 1] - zs[j]);
    ks2.push(Math.abs(dh) / Math.max(0.5, len));
    ms2.push(surfaceMult(track, xs[i], zs[i]));
  }
  const tShort = lapSim(ds2, ks2, ms2, vmax, accel, yaw, vmax);
  const gain = tMain - tShort;
  m.set(key, gain);
  return gain;
}
