/**
 * Fantôme : données, enregistrement (zéro allocation en course) et encodage compact.
 *
 * - `GhostRecorder` : tampons `Float32Array` / `Uint8Array` pré-alloués (GHOST_MAX_DURATION × GHOST_SAMPLE_RATE),
 *   un échantillon tous les 1/GHOST_SAMPLE_RATE s de temps de course (interpolé entre deux pas fixes) :
 *   position, cap, « up » visuel (roulis / tangage), lacet visuel de drift, drapeaux (drift, boost, figure, en l'air),
 *   progression de la figure. Passages de portes et débuts de tour notés pour les temps intermédiaires.
 * - `extractLap` / `extractRace` : copie (hors boucle chaude) du meilleur tour ou de la course entière.
 * - Encodage binaire : entiers quantifiés (cm, mrad…), deltas d'ordre 2 (position, cap) ou 1 (le reste),
 *   varint zigzag par colonne, puis compression des suites d'octets nuls (RLE) → base64.
 *   Lien de partage : même binaire, compressé « deflate-raw » si disponible, en base64url (`share.ts`).
 */
import type { TrickKind } from '../core/types';
import { GHOST_MAX_DURATION, GHOST_SAMPLE_RATE } from '../physics/tuning';

export type GhostKind = 'lap' | 'race';

/** Un fantôme décodé (ou extrait d'un enregistrement). Temps en secondes. */
export interface GhostData {
  kind: GhostKind;
  trackId: string;
  characterId: string;
  /** Temps du tour (lap) ou temps total (race). */
  time: number;
  /** Tours de la course (race) ; 1 pour un tour. */
  laps: number;
  /** Fréquence d'échantillonnage (Hz). */
  rate: number;
  /** Temps-fantôme du 1er échantillon (≤ 0 : le tour commence entre deux échantillons). */
  t0: number;
  /** Date d'enregistrement (ms Unix, à la seconde près). */
  date: number;
  /** Temps-fantôme à chaque passage de porte (tour : portes 1..n-1 puis la ligne ; course : tous les passages). */
  splits: Float32Array;
  count: number;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  yaw: Float32Array;
  /** Composantes x / z du vecteur « up » visuel (y = √(1 − x² − z²)). */
  ux: Float32Array;
  uz: Float32Array;
  /** Lacet visuel de la carrosserie (drift), rad. */
  dvy: Float32Array;
  /** Bits 0-1 : drift (0 aucun, 1 gauche −1, 2 droite +1) ; bit 2 : boost ; bits 3-5 : figure (0 aucune, 1..5) ; bit 6 : en l'air ;
   *  bit 7 : parachute ouvert (vol plané ; toujours 0 dans les fantômes antérieurs, format inchangé). */
  flags: Uint8Array;
  /** Progression de la figure (0..100). */
  trick: Uint8Array;
}

export const TRICK_KINDS: readonly TrickKind[] = ['spin', 'frontflip', 'backflip', 'rollLeft', 'rollRight'];
export const FLAG_BOOST = 4;
export const FLAG_AIR = 64;
export const FLAG_GLIDE = 128;

/** État lu sur le kart à chaque pas (implémenté par `physics/Kart`). */
export interface GhostSource {
  readonly position: { x: number; y: number; z: number };
  readonly prevPosition: { x: number; y: number; z: number };
  readonly yaw: number;
  readonly prevYaw: number;
  readonly visualUp: { x: number; y: number; z: number };
  readonly drifting: boolean;
  readonly driftDir: number;
  readonly driftVisualYaw: number;
  readonly boostTime: number;
  readonly trickActive: boolean;
  readonly trickKind: TrickKind;
  readonly trickProgress: number;
  readonly airborne: boolean;
  readonly gliding?: boolean;
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Drapeaux d'un échantillon. */
export function packFlags(s: GhostSource): number {
  let f = 0;
  if (s.drifting) f |= s.driftDir < 0 ? 1 : 2;
  if (s.boostTime > 0) f |= FLAG_BOOST;
  if (s.trickActive) f |= (TRICK_KINDS.indexOf(s.trickKind) + 1) << 3;
  if (s.airborne) f |= FLAG_AIR;
  if (s.gliding) f |= FLAG_GLIDE;
  return f;
}

const MAX_PASSES = 4096;
const MAX_LAPS = 64;

/** Enregistreur à tampons fixes : aucune allocation par pas. */
export class GhostRecorder {
  readonly rate: number;
  readonly capacity: number;
  count = 0;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly z: Float32Array;
  readonly yaw: Float32Array;
  readonly ux: Float32Array;
  readonly uz: Float32Array;
  readonly dvy: Float32Array;
  readonly flags: Uint8Array;
  readonly trick: Uint8Array;
  /** Passages de portes : index de porte, temps de course, tour en cours au passage. */
  readonly passGate = new Int16Array(MAX_PASSES);
  readonly passTime = new Float32Array(MAX_PASSES);
  readonly passLap = new Int16Array(MAX_PASSES);
  passCount = 0;
  /** Début (temps de course) du tour L (index L, 1-based). */
  readonly lapStart = new Float32Array(MAX_LAPS + 2);
  /** Plein (durée max atteinte) : l'enregistrement est arrêté. */
  full = false;

  constructor(rate = GHOST_SAMPLE_RATE, maxDuration = GHOST_MAX_DURATION) {
    this.rate = rate;
    this.capacity = Math.ceil(rate * maxDuration) + 2;
    const n = this.capacity;
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.z = new Float32Array(n);
    this.yaw = new Float32Array(n);
    this.ux = new Float32Array(n);
    this.uz = new Float32Array(n);
    this.dvy = new Float32Array(n);
    this.flags = new Uint8Array(n);
    this.trick = new Uint8Array(n);
  }

  reset(): void {
    this.count = 0;
    this.passCount = 0;
    this.full = false;
    this.lapStart.fill(0);
  }

  /**
   * Appelé après chaque pas fixe : écrit les échantillons dont l'instant (i / rate) tombe dans ]now − dt, now],
   * interpolés entre la position précédente et la courante. `now` < 0 (compte à rebours) : rien.
   */
  step(now: number, dt: number, s: GhostSource): void {
    if (now < 0 || this.full) return;
    const rate = this.rate;
    const t0 = now - dt;
    for (let guard = 0; guard < 8; guard++) {
      const i = this.count;
      const ts = i / rate;
      if (ts > now + 1e-9) return;
      if (i >= this.capacity) {
        this.full = true;
        return;
      }
      let f = dt > 0 ? (ts - t0) / dt : 1;
      if (f < 0) f = 0;
      else if (f > 1) f = 1;
      const p = s.prevPosition;
      const q = s.position;
      this.x[i] = p.x + (q.x - p.x) * f;
      this.y[i] = p.y + (q.y - p.y) * f;
      this.z[i] = p.z + (q.z - p.z) * f;
      this.yaw[i] = wrapAngle(s.prevYaw + wrapAngle(s.yaw - s.prevYaw) * f);
      this.ux[i] = s.visualUp.x;
      this.uz[i] = s.visualUp.z;
      this.dvy[i] = s.driftVisualYaw;
      this.flags[i] = packFlags(s);
      this.trick[i] = s.trickActive ? Math.round(Math.min(1, Math.max(0, s.trickProgress)) * 100) : 0;
      this.count = i + 1;
    }
  }

  /** Passage d'une porte (`lap` = tour en cours AVANT le passage). */
  addPass(gate: number, time: number, lap: number): void {
    const k = this.passCount;
    if (k >= MAX_PASSES) return;
    this.passGate[k] = gate;
    this.passTime[k] = time;
    this.passLap[k] = lap;
    this.passCount = k + 1;
  }

  /** Retour après une chute : oublie les passages du tour `lap` à refaire (portes ≥ `next`, 0 = aucune). Renvoie leur nombre. */
  rewind(lap: number, next: number): number {
    const before = this.passCount;
    while (next > 0 && this.passCount > 0 && this.passLap[this.passCount - 1] === lap && this.passGate[this.passCount - 1] >= next) this.passCount--;
    return before - this.passCount;
  }

  /** Début du tour `lap` (1-based) à l'instant `time`. */
  setLapStart(lap: number, time: number): void {
    if (lap >= 1 && lap < this.lapStart.length) this.lapStart[lap] = time;
  }

  /** Copie des échantillons [i0, i1] dans un nouveau fantôme (hors boucle chaude). */
  private slice(i0: number, i1: number): Pick<GhostData, 'count' | 'x' | 'y' | 'z' | 'yaw' | 'ux' | 'uz' | 'dvy' | 'flags' | 'trick'> {
    const a = Math.max(0, i0);
    const b = Math.min(this.count - 1, i1) + 1;
    return {
      count: Math.max(0, b - a),
      x: this.x.slice(a, b),
      y: this.y.slice(a, b),
      z: this.z.slice(a, b),
      yaw: this.yaw.slice(a, b),
      ux: this.ux.slice(a, b),
      uz: this.uz.slice(a, b),
      dvy: this.dvy.slice(a, b),
      flags: this.flags.slice(a, b),
      trick: this.trick.slice(a, b),
    };
  }

  /** Fantôme du tour `lap` (début `start`, fin `end`, temps de course). */
  extractLap(lap: number, start: number, end: number, meta: { trackId: string; characterId: string; date?: number }): GhostData {
    const i0 = Math.max(0, Math.floor(start * this.rate));
    const i1 = Math.ceil(end * this.rate);
    const splits: number[] = [];
    for (let k = 0; k < this.passCount; k++) if (this.passLap[k] === lap && this.passGate[k] !== 0) splits.push(this.passTime[k] - start);
    splits.push(end - start);
    return {
      kind: 'lap',
      trackId: meta.trackId,
      characterId: meta.characterId,
      time: end - start,
      laps: 1,
      rate: this.rate,
      t0: i0 / this.rate - start,
      date: meta.date ?? Date.now(),
      splits: Float32Array.from(splits),
      ...this.slice(i0, i1),
    };
  }

  /** Fantôme de la course entière (de 0 à `end`). */
  extractRace(laps: number, end: number, meta: { trackId: string; characterId: string; date?: number }): GhostData {
    const splits: number[] = [];
    for (let k = 0; k < this.passCount; k++) splits.push(this.passTime[k]);
    return {
      kind: 'race',
      trackId: meta.trackId,
      characterId: meta.characterId,
      time: end,
      laps,
      rate: this.rate,
      t0: 0,
      date: meta.date ?? Date.now(),
      splits: Float32Array.from(splits),
      ...this.slice(0, Math.ceil(end * this.rate)),
    };
  }
}

// ───────────────────────────── Encodage binaire ─────────────────────────────

const MAGIC = 0x47; // 'G'
const VERSION = 1;
const Q_POS = 100; // cm
const Q_YAW = 1000; // mrad
const Q_UP = 1000;
const Q_DVY = 1000;
/** Bornes de validation au décodage. */
const MAX_ID_LEN = 64;
const MAX_SPLITS = 4096;
/** Cap cumulé (rad) : bien au-delà de toute course réelle. */
const MAX_YAW = 10_000;

class ByteWriter {
  buf = new Uint8Array(4096);
  len = 0;
  byte(b: number): void {
    if (this.len >= this.buf.length) {
      const n = new Uint8Array(this.buf.length * 2);
      n.set(this.buf);
      this.buf = n;
    }
    this.buf[this.len++] = b & 255;
  }
  /** Entier non signé (≤ 2^53), 7 bits par octet. */
  uvar(v: number): void {
    let n = Math.max(0, Math.floor(v));
    while (n >= 128) {
      this.byte((n % 128) | 128);
      n = Math.floor(n / 128);
    }
    this.byte(n);
  }
  svar(v: number): void {
    this.uvar(v >= 0 ? v * 2 : -v * 2 - 1);
  }
  str(s: string): void {
    const t = s.slice(0, MAX_ID_LEN);
    this.byte(t.length);
    for (let i = 0; i < t.length; i++) this.byte(t.charCodeAt(i) & 127);
  }
  bytes(): Uint8Array {
    return this.buf.subarray(0, this.len);
  }
}

class ByteReader {
  pos = 0;
  constructor(private readonly b: Uint8Array) {}
  byte(): number {
    if (this.pos >= this.b.length) throw new Error('ghost: fin de données');
    return this.b[this.pos++];
  }
  uvar(): number {
    let v = 0;
    let mul = 1;
    for (let i = 0; i < 8; i++) {
      const b = this.byte();
      v += (b & 127) * mul;
      if (b < 128) return v;
      mul *= 128;
    }
    throw new Error('ghost: varint invalide');
  }
  svar(): number {
    const u = this.uvar();
    return u % 2 === 0 ? u / 2 : -(u + 1) / 2;
  }
  str(): string {
    const n = this.byte();
    if (n > MAX_ID_LEN) throw new Error('ghost: chaîne trop longue');
    let s = '';
    for (let i = 0; i < n; i++) s += String.fromCharCode(this.byte());
    return s;
  }
  get done(): boolean {
    return this.pos >= this.b.length;
  }
}

/** Colonne quantifiée : deltas d'ordre `order` (1 ou 2), varint zigzag. */
function writeColumn(w: ByteWriter, src: ArrayLike<number>, count: number, scale: number, order: 1 | 2, unwrap = false): void {
  let prevQ = 0;
  let prevD = 0;
  let acc = 0;
  let prevRaw = 0;
  for (let i = 0; i < count; i++) {
    let v = src[i];
    if (unwrap) {
      // angle continu (pas de saut ±π) pour garder des deltas petits
      acc = i === 0 ? v : acc + wrapAngle(v - prevRaw);
      prevRaw = v;
      v = acc;
    }
    const q = Math.round(v * scale);
    const d = q - prevQ;
    prevQ = q;
    if (order === 1) w.svar(d);
    else {
      w.svar(d - prevD);
      prevD = d;
    }
  }
}

function readColumn(r: ByteReader, dst: Float32Array | Uint8Array, count: number, scale: number, order: 1 | 2, wrap = false): void {
  let q = 0;
  let d = 0;
  for (let i = 0; i < count; i++) {
    if (order === 1) q += r.svar();
    else {
      d += r.svar();
      q += d;
    }
    const v = q / scale;
    if (wrap && Math.abs(v) > MAX_YAW) throw new Error('ghost: cap aberrant'); // `wrapAngle` ne finirait jamais
    dst[i] = wrap ? wrapAngle(v) : v;
  }
}

/** Suites d'octets nuls → [0, longueur] (1..255). */
export function rleZeros(src: Uint8Array): Uint8Array {
  const out = new Uint8Array(src.length + 16);
  let o = 0;
  let i = 0;
  let grow = out;
  const push = (b: number): void => {
    if (o >= grow.length) {
      const n = new Uint8Array(grow.length * 2);
      n.set(grow);
      grow = n;
    }
    grow[o++] = b;
  };
  while (i < src.length) {
    const b = src[i];
    if (b !== 0) {
      push(b);
      i++;
      continue;
    }
    let run = 0;
    while (i < src.length && src[i] === 0 && run < 255) {
      run++;
      i++;
    }
    push(0);
    push(run);
  }
  return grow.slice(0, o);
}

export function unrleZeros(src: Uint8Array): Uint8Array {
  let n = 0;
  for (let i = 0; i < src.length; i++) {
    if (src[i] === 0) {
      if (i + 1 >= src.length) throw new Error('ghost: RLE tronqué');
      n += src[++i];
    } else n++;
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (let i = 0; i < src.length; i++) {
    if (src[i] === 0) o += src[++i];
    else out[o++] = src[i];
  }
  return out;
}

/** Binaire compact d'un fantôme. */
export function encodeGhostBytes(g: GhostData): Uint8Array {
  const w = new ByteWriter();
  w.byte(g.kind === 'lap' ? 0 : 1);
  w.str(g.trackId);
  w.str(g.characterId);
  w.uvar(Math.round(g.time * 1000));
  w.uvar(g.laps);
  w.uvar(g.rate);
  w.uvar(g.count);
  w.svar(Math.round(g.t0 * 1000));
  w.uvar(Math.floor(g.date / 1000));
  const ns = Math.min(MAX_SPLITS, g.splits.length);
  w.uvar(ns);
  let prev = 0;
  for (let i = 0; i < ns; i++) {
    const ms = Math.round(g.splits[i] * 1000);
    w.svar(ms - prev);
    prev = ms;
  }
  const n = g.count;
  writeColumn(w, g.x, n, Q_POS, 2);
  writeColumn(w, g.y, n, Q_POS, 2);
  writeColumn(w, g.z, n, Q_POS, 2);
  writeColumn(w, g.yaw, n, Q_YAW, 2, true);
  writeColumn(w, g.ux, n, Q_UP, 1);
  writeColumn(w, g.uz, n, Q_UP, 1);
  writeColumn(w, g.dvy, n, Q_DVY, 1);
  writeColumn(w, g.flags, n, 1, 1);
  writeColumn(w, g.trick, n, 1, 1);
  const body = rleZeros(w.bytes());
  const out = new Uint8Array(body.length + 2);
  out[0] = MAGIC;
  out[1] = VERSION;
  out.set(body, 2);
  return out;
}

/** Décodage ; null si les données sont invalides (version, bornes, troncature). */
export function decodeGhostBytes(bytes: Uint8Array): GhostData | null {
  try {
    if (bytes.length < 3 || bytes[0] !== MAGIC || bytes[1] !== VERSION) return null;
    const r = new ByteReader(unrleZeros(bytes.subarray(2)));
    const kindB = r.byte();
    if (kindB > 1) return null;
    const trackId = r.str();
    const characterId = r.str();
    const time = r.uvar() / 1000;
    const laps = r.uvar();
    const rate = r.uvar();
    const count = r.uvar();
    const t0 = r.svar() / 1000;
    const date = r.uvar() * 1000;
    if (!trackId || !characterId || rate < 1 || rate > 240 || count < 2 || count > rate * GHOST_MAX_DURATION + 2 || laps < 1 || laps > 99) return null;
    if (!(time > 0) || t0 > 0 || t0 < -2 / rate) return null;
    const ns = r.uvar();
    if (ns > MAX_SPLITS) return null;
    const splits = new Float32Array(ns);
    let ms = 0;
    for (let i = 0; i < ns; i++) {
      ms += r.svar();
      splits[i] = ms / 1000;
    }
    const g: GhostData = {
      kind: kindB === 0 ? 'lap' : 'race',
      trackId,
      characterId,
      time,
      laps,
      rate,
      t0,
      date,
      splits,
      count,
      x: new Float32Array(count),
      y: new Float32Array(count),
      z: new Float32Array(count),
      yaw: new Float32Array(count),
      ux: new Float32Array(count),
      uz: new Float32Array(count),
      dvy: new Float32Array(count),
      flags: new Uint8Array(count),
      trick: new Uint8Array(count),
    };
    readColumn(r, g.x, count, Q_POS, 2);
    readColumn(r, g.y, count, Q_POS, 2);
    readColumn(r, g.z, count, Q_POS, 2);
    readColumn(r, g.yaw, count, Q_YAW, 2, true);
    readColumn(r, g.ux, count, Q_UP, 1);
    readColumn(r, g.uz, count, Q_UP, 1);
    readColumn(r, g.dvy, count, Q_DVY, 1);
    readColumn(r, g.flags, count, 1, 1);
    readColumn(r, g.trick, count, 1, 1);
    if (!r.done) return null;
    for (let i = 0; i < count; i++) if (!Number.isFinite(g.x[i]) || !Number.isFinite(g.z[i])) return null;
    return g;
  } catch {
    return null;
  }
}

// ───────────────────────────── base64 ─────────────────────────────

export function bytesToBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

export function base64ToBytes(s: string): Uint8Array | null {
  try {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export function toBase64Url(b: Uint8Array): string {
  return bytesToBase64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) return null;
  const t = s.replace(/-/g, '+').replace(/_/g, '/');
  return base64ToBytes(t + '='.repeat((4 - (t.length % 4)) % 4));
}

/** Fantôme → base64 (stockage local). */
export function encodeGhost(g: GhostData): string {
  return bytesToBase64(encodeGhostBytes(g));
}

export function decodeGhost(s: string): GhostData | null {
  const b = base64ToBytes(s);
  return b ? decodeGhostBytes(b) : null;
}

/** « 1:12.48 » (minutes:secondes.centièmes). */
export function formatGhostTime(s: number): string {
  if (!Number.isFinite(s) || s < 0) return '-:--.--';
  const cs = Math.round(s * 100);
  const m = Math.floor(cs / 6000);
  const sec = Math.floor((cs % 6000) / 100);
  const c = cs % 100;
  return `${m}:${String(sec).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
}
