/**
 * Protocole réseau d'Élysée Kart (DESIGN §12.2.3). Messages binaires compacts (`ArrayBuffer` / `DataView`),
 * octet 0 = type :
 *  - INPUT    client → hôte (canal `fast`, 60 Hz) : tick + pour chaque kart local (1 ou 2 : écran partagé en ligne)
 *             son id global et ses NET_INPUT_REDUNDANCY derniers inputs (4 o chacun) ;
 *  - SNAPSHOT hôte → client (canal `fast`, 30 Hz) : tick hôte, ack PAR PAIR (dernier tick d'input appliqué pour ce
 *             poste — ses karts partagent un même flux de ticks, donc un même ack),
 *             temps de course, phase, état de chaque kart (≈ 34 o), dangers en vol (8 o chacun) ;
 *  - PING / PONG (horloge, RTT) ;
 *  - JSON (canal `rel`) : salon, départ, événements de jeu, résultats, émotes (rares → JSON compact).
 * Tout encodeur écrit dans un tampon réutilisé ; les décodeurs remplissent des objets fournis (pas d'allocation
 * dans la boucle chaude hors JSON).
 */
import type { ItemKind, KartInput, TrickKind } from '../core/types';
import { NET_GLIDE_TIME_QUANT, NET_INPUT_REDUNDANCY, NET_LOCAL_PLAYERS_MAX, NET_MAX_PROJECTILES, NET_POS_QUANT, NET_VEL_QUANT, RACE_MAX_RACERS } from '../physics/tuning';
import { SUITCASE_CAGED } from '../items/suitcase';

export const MSG_INPUT = 1;
export const MSG_SNAPSHOT = 2;
export const MSG_PING = 3;
export const MSG_PONG = 4;
export const MSG_JSON = 10;

/* ───────────────────────── Quantification ───────────────────────── */

const I16_MAX = 32767;

export function quantize(v: number, step: number): number {
  const q = Math.round(v / step);
  return q > I16_MAX ? I16_MAX : q < -I16_MAX ? -I16_MAX : q;
}
export function dequantize(q: number, step: number): number {
  return q * step;
}
/** Angle (rad) → uint16 (pas 2π/65536). */
export function quantizeAngle(a: number): number {
  const tau = Math.PI * 2;
  let n = (a % tau) / tau;
  if (n < 0) n += 1;
  return Math.round(n * 65536) & 0xffff;
}
export function dequantizeAngle(q: number): number {
  const a = (q / 65536) * Math.PI * 2;
  return a > Math.PI ? a - Math.PI * 2 : a;
}
function u8(v: number, scale: number): number {
  const q = Math.round(v * scale);
  return q < 0 ? 0 : q > 255 ? 255 : q;
}

/* ───────────────────────── Inputs ───────────────────────── */

const TRICKS: (TrickKind | undefined)[] = [undefined, 'spin', 'frontflip', 'backflip', 'rollLeft', 'rollRight'];

/** Écrit un input sur 4 octets à `o`. */
export function writeInput(dv: DataView, o: number, inp: KartInput): void {
  dv.setInt8(o, Math.max(-127, Math.min(127, Math.round(inp.steer * 127))));
  dv.setUint8(o + 1, u8(inp.throttle, 255));
  dv.setUint8(o + 2, u8(inp.brake, 255));
  const td = inp.trickDir ? Math.max(0, TRICKS.indexOf(inp.trickDir)) : 0;
  dv.setUint8(o + 3, (inp.drift ? 1 : 0) | (inp.trick ? 2 : 0) | (inp.useItem ? 4 : 0) | (inp.useSignature ? 8 : 0) | (td << 4));
}

/** Lit un input (valeurs bornées : anti-triche minimal). */
export function readInput(dv: DataView, o: number, out: KartInput): void {
  out.steer = Math.max(-1, Math.min(1, dv.getInt8(o) / 127));
  out.throttle = dv.getUint8(o + 1) / 255;
  out.brake = dv.getUint8(o + 2) / 255;
  const b = dv.getUint8(o + 3);
  out.drift = (b & 1) !== 0;
  out.trick = (b & 2) !== 0;
  out.useItem = (b & 4) !== 0;
  out.useSignature = (b & 8) !== 0;
  out.trickDir = TRICKS[(b >> 4) & 7];
}

export function neutralInput(): KartInput {
  return { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false, useSignature: false };
}

export function copyKartInput(dst: KartInput, src: KartInput): void {
  dst.steer = src.steer;
  dst.throttle = src.throttle;
  dst.brake = src.brake;
  dst.drift = src.drift;
  dst.trick = src.trick;
  dst.useItem = src.useItem;
  dst.useSignature = src.useSignature ?? false;
  dst.trickDir = src.trickDir;
}

/** En-tête d'un paquet INPUT : type, tick, nombre de slots, nombre d'inputs par slot. */
const INPUT_HEADER = 1 + 4 + 1 + 1;

/** Taille max d'un paquet INPUT pour `slots` karts locaux (redondance complète). */
export function inputPacketBytes(slots: number): number {
  return INPUT_HEADER + slots * (1 + 4 * NET_INPUT_REDUNDANCY);
}

/** Paquet INPUT d'un poste à un seul joueur (redondance complète). */
export const INPUT_PACKET_BYTES = inputPacketBytes(1);

/**
 * Paquet INPUT (protocole v2, multi-karts) :
 *   [type u8][tick u32 du plus récent][slots u8 (1..NET_LOCAL_PLAYERS_MAX)][n u8]
 *   puis pour chaque slot : [id GLOBAL du kart u8][n × input 4 o] (plus récent d'abord).
 * Les slots d'un même poste partagent le tick et la redondance (`n`) : un seul flux de ticks par pair.
 * `history(slot, i)` renvoie l'input du slot au tick `tick - i` (ou null s'il n'existe pas : l'historique
 * du slot 0 fixe `n`, un trou sur un autre slot est écrit neutre).
 */
export function encodeInputs(
  buf: ArrayBuffer,
  tick: number,
  kartIds: readonly number[],
  slots: number,
  history: (slot: number, i: number) => KartInput | null,
): number {
  const dv = new DataView(buf);
  const ns = Math.max(1, Math.min(NET_LOCAL_PLAYERS_MAX, slots, kartIds.length));
  dv.setUint8(0, MSG_INPUT);
  dv.setUint32(1, tick >>> 0);
  dv.setUint8(5, ns);
  let n = 0;
  while (n < NET_INPUT_REDUNDANCY && history(0, n)) n++;
  dv.setUint8(6, n);
  let o = INPUT_HEADER;
  for (let s = 0; s < ns; s++) {
    dv.setUint8(o, kartIds[s] & 255);
    o++;
    for (let i = 0; i < n; i++) {
      writeInput(dv, o, history(s, i) ?? NEUTRAL_INPUT);
      o += 4;
    }
  }
  return o;
}

const NEUTRAL_INPUT: KartInput = neutralInput();

export interface DecodedInputs {
  tick: number;
  /** Inputs par slot. */
  count: number;
  /** Nombre de slots (karts) du paquet. */
  slots: number;
  /** kartIds[s] = id GLOBAL du kart du slot `s`. */
  kartIds: number[];
  /** inputs[s][i] = input du slot `s` au tick `tick - i`. */
  inputs: KartInput[][];
}

export function createDecodedInputs(): DecodedInputs {
  const inputs: KartInput[][] = [];
  const kartIds: number[] = [];
  for (let s = 0; s < NET_LOCAL_PLAYERS_MAX; s++) {
    const row: KartInput[] = [];
    for (let i = 0; i < NET_INPUT_REDUNDANCY; i++) row.push(neutralInput());
    inputs.push(row);
    kartIds.push(0);
  }
  return { tick: 0, count: 0, slots: 0, kartIds, inputs };
}

/** Décode un paquet INPUT dans `out` ; false si mal formé (slots hors bornes, redondance excessive, tronqué). */
export function decodeInputs(buf: ArrayBuffer, out: DecodedInputs): boolean {
  if (buf.byteLength < INPUT_HEADER) return false;
  const dv = new DataView(buf);
  if (dv.getUint8(0) !== MSG_INPUT) return false;
  const ns = dv.getUint8(5);
  const n = dv.getUint8(6);
  if (ns < 1 || ns > NET_LOCAL_PLAYERS_MAX || n > NET_INPUT_REDUNDANCY) return false;
  if (buf.byteLength < INPUT_HEADER + ns * (1 + 4 * n)) return false;
  out.tick = dv.getUint32(1);
  out.count = n;
  out.slots = ns;
  let o = INPUT_HEADER;
  for (let s = 0; s < ns; s++) {
    out.kartIds[s] = dv.getUint8(o);
    o++;
    const row = out.inputs[s];
    for (let i = 0; i < n; i++) {
      readInput(dv, o, row[i]);
      o += 4;
    }
  }
  return true;
}

/* ───────────────────────── Snapshots ───────────────────────── */

/** Codes réseau des objets (ordre figé : on n'ajoute qu'à la fin ; v0.7 : 6 objets ajoutés par agent-ai-gameplay). */
export const ITEM_CODES: readonly ItemKind[] = [
  'tract',
  'sondageExpress',
  'sondageGuide',
  'coalition',
  'bouclier',
  'censure',
  'langueDeBois',
  'promesse',
  'tripleSondage',
  'referendum',
  'greve',
  'remaniement',
  'fusee',
  'etoile',
  'valise',
  'revolution',
  'coupEtat',
  'trahison',
  'fusion',
];
export const ITEM_ROULETTE = 255;

/** Bits d'état d'un kart (16 bits). */
export const F_DRIFT = 1;
export const F_DRIFT_LV_SHIFT = 1; // 2 bits
export const F_DRIFT_RIGHT = 8;
export const F_AIR = 16;
export const F_TRICK = 32;
export const F_FINISHED = 64;
export const F_RESPAWN = 128;
export const F_SHIELD = 256;
export const F_SIG_ACTIVE = 512;
export const F_BOT = 1024;
/** Vol plané (v3) : vol en cours, parachute ouvert, parachute refermé avant le sol. */
export const F_GLIDE_FLIGHT = 2048;
export const F_GLIDE = 4096;
export const F_GLIDE_SPENT = 8192;
/** Fusée « Remontada » et « Immunité étoilée » en cours (deux derniers bits libres, taille inchangée). */
export const F_ROCKET = 16384;
export const F_STAR = 32768;

export interface KartSnap {
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vy: number;
  vz: number;
  flags: number;
  lap: number;
  nextCheckpoint: number;
  rank: number;
  /** ItemKind ou null ; `roulette` = roulette en cours. */
  item: ItemKind | null;
  roulette: boolean;
  sigCharge: number;
  /** Progression (m), pas 0.25 m. */
  progress: number;
  coins: number;
  /** Minuteries d'effets (s) et multiplicateurs. */
  spinout: number;
  slip: number;
  boost: number;
  boostMult: number;
  slow: number;
  slowMult: number;
  trickKind: number;
  /** Retenu par la Vague de paix (v13 : bit haut de l'octet `trickKind`, taille inchangée) : l'hôte seul en décide. */
  truce: boolean;
  /**
   * Grosse Valise (v22 : bits 3-6 de l'octet `trickKind`, taille inchangée) : état `SUITCASE_*` de items/suitcase.ts, et Valise en main sûre.
   * En cage, pas de vol plané possible : ses octets portent le temps restant et la durée de la cage (s).
   */
  suitcase: number;
  suitcaseSure: boolean;
  cageTime: number;
  cageTotal: number;
  /** Vol plané (v3) : temps parachute ouvert (s), tangage −1..1, tremplin (−1 = aucun). */
  glideTime: number;
  glidePitch: number;
  glideRamp: number;
}

export function createKartSnap(): KartSnap {
  return {
    x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, flags: 0, lap: 1, nextCheckpoint: 0, rank: 1, item: null, roulette: false,
    sigCharge: 0, progress: 0, coins: 0, spinout: 0, slip: 0, boost: 0, boostMult: 1, slow: 0, slowMult: 1, trickKind: 0, truce: false, suitcase: 0, suitcaseSure: false, cageTime: 0, cageTotal: 0,
    glideTime: 0, glidePitch: 0, glideRamp: -1,
  };
}

/** Danger en vol (projectile ou piège). `kind` : code de HAZARD_KINDS. */
export interface HazardSnap {
  kind: number;
  owner: number;
  x: number;
  y: number;
  z: number;
}

export const HAZARD_KINDS: readonly string[] = ['other', 'tract', 'douane', 'express', 'guided', 'censure'];

export interface Snapshot {
  tick: number;
  ack: number;
  raceTime: number;
  /** 0 = compte à rebours, 1 = course, 2 = terminée. */
  phase: number;
  /** Origine de la quantification (centre du circuit) — non transmise, connue des deux côtés. */
  karts: KartSnap[];
  kartCount: number;
  hazards: HazardSnap[];
  hazardCount: number;
}

export function createSnapshot(maxKarts = RACE_MAX_RACERS): Snapshot {
  const karts: KartSnap[] = [];
  for (let i = 0; i < maxKarts; i++) karts.push(createKartSnap());
  const hazards: HazardSnap[] = [];
  for (let i = 0; i < NET_MAX_PROJECTILES; i++) hazards.push({ kind: 0, owner: 0, x: 0, y: 0, z: 0 });
  return { tick: 0, ack: 0, raceTime: 0, phase: 0, karts, kartCount: 0, hazards, hazardCount: 0 };
}

export const KART_SNAP_BYTES = 34;
export const HAZARD_SNAP_BYTES = 8;
const SNAP_HEADER = 1 + 4 + 4 + 4 + 1 + 1;
/** Offset de l'ack dans un SNAPSHOT (réécrit par destinataire sans réencoder). */
export const SNAP_ACK_OFFSET = 5;

export function snapshotBytes(kartCount: number, hazardCount: number): number {
  return SNAP_HEADER + kartCount * KART_SNAP_BYTES + 1 + hazardCount * HAZARD_SNAP_BYTES;
}

/** Encode `s` dans `buf` (positions relatives à `origin`). Renvoie la taille. */
export function encodeSnapshot(buf: ArrayBuffer, s: Snapshot, ox: number, oy: number, oz: number): number {
  const dv = new DataView(buf);
  dv.setUint8(0, MSG_SNAPSHOT);
  dv.setUint32(1, s.tick >>> 0);
  dv.setUint32(5, s.ack >>> 0);
  dv.setFloat32(9, s.raceTime);
  dv.setUint8(13, s.phase);
  dv.setUint8(14, s.kartCount);
  let o = SNAP_HEADER;
  for (let i = 0; i < s.kartCount; i++) {
    const k = s.karts[i];
    dv.setInt16(o, quantize(k.x - ox, NET_POS_QUANT));
    dv.setInt16(o + 2, quantize(k.y - oy, NET_POS_QUANT));
    dv.setInt16(o + 4, quantize(k.z - oz, NET_POS_QUANT));
    dv.setUint16(o + 6, quantizeAngle(k.yaw));
    dv.setInt16(o + 8, quantize(k.vx, NET_VEL_QUANT));
    dv.setInt16(o + 10, quantize(k.vy, NET_VEL_QUANT));
    dv.setInt16(o + 12, quantize(k.vz, NET_VEL_QUANT));
    dv.setUint16(o + 14, k.flags & 0xffff);
    dv.setUint8(o + 16, Math.min(255, k.lap));
    dv.setUint8(o + 17, Math.min(255, k.nextCheckpoint));
    dv.setUint8(o + 18, Math.min(255, k.rank));
    dv.setUint8(o + 19, k.roulette ? ITEM_ROULETTE : k.item ? ITEM_CODES.indexOf(k.item) + 1 : 0);
    dv.setUint8(o + 20, u8(k.sigCharge, 255));
    dv.setUint16(o + 21, Math.max(0, Math.min(65535, Math.round(k.progress * 4))));
    dv.setUint8(o + 23, Math.max(0, Math.min(255, k.coins | 0)));
    dv.setUint8(o + 24, u8(k.spinout, 100));
    dv.setUint8(o + 25, u8(k.slip, 100));
    dv.setUint8(o + 26, u8(k.boost, 50));
    dv.setUint8(o + 27, u8(k.boostMult - 1, 200));
    dv.setUint8(o + 28, u8(k.slow, 20));
    dv.setUint8(o + 29, u8(k.slowMult, 255));
    const caged = k.suitcase === SUITCASE_CAGED;
    dv.setUint8(o + 30, (k.trickKind & 7) | ((k.suitcase & 7) << 3) | (k.suitcaseSure ? 64 : 0) | (k.truce ? 128 : 0));
    dv.setUint8(o + 31, u8(caged ? k.cageTime : k.glideTime, 1 / NET_GLIDE_TIME_QUANT));
    dv.setInt8(o + 32, Math.round(Math.max(-1, Math.min(1, k.glidePitch)) * 127));
    if (caged) dv.setUint8(o + 33, u8(k.cageTotal, 20));
    else dv.setUint8(o + 33, k.glideRamp >= 0 && k.glideRamp < 255 ? k.glideRamp : 255);
    o += KART_SNAP_BYTES;
  }
  const hn = Math.min(s.hazardCount, NET_MAX_PROJECTILES);
  dv.setUint8(o, hn);
  o++;
  for (let i = 0; i < hn; i++) {
    const h = s.hazards[i];
    dv.setUint8(o, h.kind);
    dv.setUint8(o + 1, h.owner);
    dv.setInt16(o + 2, quantize(h.x - ox, NET_POS_QUANT * 4));
    dv.setInt16(o + 4, quantize(h.y - oy, NET_POS_QUANT * 4));
    dv.setInt16(o + 6, quantize(h.z - oz, NET_POS_QUANT * 4));
    o += HAZARD_SNAP_BYTES;
  }
  return o;
}

/** Décode un SNAPSHOT dans `out` ; false si mal formé. */
export function decodeSnapshot(buf: ArrayBuffer, out: Snapshot, ox: number, oy: number, oz: number): boolean {
  if (buf.byteLength < SNAP_HEADER + 1) return false;
  const dv = new DataView(buf);
  if (dv.getUint8(0) !== MSG_SNAPSHOT) return false;
  const n = dv.getUint8(14);
  if (n > out.karts.length || buf.byteLength < SNAP_HEADER + n * KART_SNAP_BYTES + 1) return false;
  out.tick = dv.getUint32(1);
  out.ack = dv.getUint32(5);
  out.raceTime = dv.getFloat32(9);
  out.phase = dv.getUint8(13);
  out.kartCount = n;
  let o = SNAP_HEADER;
  for (let i = 0; i < n; i++) {
    const k = out.karts[i];
    k.x = dequantize(dv.getInt16(o), NET_POS_QUANT) + ox;
    k.y = dequantize(dv.getInt16(o + 2), NET_POS_QUANT) + oy;
    k.z = dequantize(dv.getInt16(o + 4), NET_POS_QUANT) + oz;
    k.yaw = dequantizeAngle(dv.getUint16(o + 6));
    k.vx = dequantize(dv.getInt16(o + 8), NET_VEL_QUANT);
    k.vy = dequantize(dv.getInt16(o + 10), NET_VEL_QUANT);
    k.vz = dequantize(dv.getInt16(o + 12), NET_VEL_QUANT);
    k.flags = dv.getUint16(o + 14);
    k.lap = dv.getUint8(o + 16);
    k.nextCheckpoint = dv.getUint8(o + 17);
    k.rank = dv.getUint8(o + 18);
    const it = dv.getUint8(o + 19);
    k.roulette = it === ITEM_ROULETTE;
    k.item = it > 0 && it <= ITEM_CODES.length ? ITEM_CODES[it - 1] : null;
    k.sigCharge = dv.getUint8(o + 20) / 255;
    k.progress = dv.getUint16(o + 21) / 4;
    k.coins = dv.getUint8(o + 23);
    k.spinout = dv.getUint8(o + 24) / 100;
    k.slip = dv.getUint8(o + 25) / 100;
    k.boost = dv.getUint8(o + 26) / 50;
    k.boostMult = 1 + dv.getUint8(o + 27) / 200;
    k.slow = dv.getUint8(o + 28) / 20;
    k.slowMult = dv.getUint8(o + 29) / 255;
    k.trickKind = dv.getUint8(o + 30) & 7;
    k.suitcase = (dv.getUint8(o + 30) >> 3) & 7;
    k.suitcaseSure = (dv.getUint8(o + 30) & 64) !== 0;
    k.truce = (dv.getUint8(o + 30) & 128) !== 0;
    const caged = k.suitcase === SUITCASE_CAGED;
    k.cageTime = caged ? dv.getUint8(o + 31) * NET_GLIDE_TIME_QUANT : 0;
    k.cageTotal = caged ? dv.getUint8(o + 33) / 20 : 0;
    k.glideTime = caged ? 0 : dv.getUint8(o + 31) * NET_GLIDE_TIME_QUANT;
    k.glidePitch = Math.max(-1, dv.getInt8(o + 32) / 127);
    const gr = dv.getUint8(o + 33);
    k.glideRamp = gr === 255 || caged ? -1 : gr;
    o += KART_SNAP_BYTES;
  }
  const hn = Math.min(dv.getUint8(o), out.hazards.length);
  o++;
  if (buf.byteLength < o + hn * HAZARD_SNAP_BYTES) return false;
  out.hazardCount = hn;
  for (let i = 0; i < hn; i++) {
    const h = out.hazards[i];
    h.kind = dv.getUint8(o);
    h.owner = dv.getUint8(o + 1);
    h.x = dequantize(dv.getInt16(o + 2), NET_POS_QUANT * 4) + ox;
    h.y = dequantize(dv.getInt16(o + 4), NET_POS_QUANT * 4) + oy;
    h.z = dequantize(dv.getInt16(o + 6), NET_POS_QUANT * 4) + oz;
    o += HAZARD_SNAP_BYTES;
  }
  return true;
}

/* ───────────────────────── Ping / pong ───────────────────────── */

export function encodePing(buf: ArrayBuffer, t0: number): number {
  const dv = new DataView(buf);
  dv.setUint8(0, MSG_PING);
  dv.setFloat64(1, t0);
  return 9;
}
export function encodePong(buf: ArrayBuffer, t0: number, tRemote: number): number {
  const dv = new DataView(buf);
  dv.setUint8(0, MSG_PONG);
  dv.setFloat64(1, t0);
  dv.setFloat64(9, tRemote);
  return 17;
}

/* ───────────────────────── JSON (canal fiable) ───────────────────────── */

const enc = new TextEncoder();
const dec = new TextDecoder();

export function encodeJson(msg: unknown): ArrayBuffer {
  const body = enc.encode(JSON.stringify(msg));
  const out = new Uint8Array(body.length + 1);
  out[0] = MSG_JSON;
  out.set(body, 1);
  return out.buffer;
}

export function decodeJson(buf: ArrayBuffer): unknown {
  const u = new Uint8Array(buf);
  if (u.length < 2 || u[0] !== MSG_JSON) return null;
  try {
    return JSON.parse(dec.decode(u.subarray(1))) as unknown;
  } catch {
    return null;
  }
}

export function msgType(buf: ArrayBuffer): number {
  return buf.byteLength > 0 ? new Uint8Array(buf)[0] : 0;
}

/** Copie un ArrayBuffer (le transport peut réutiliser ses tampons). */
export function sliceBuffer(buf: ArrayBuffer, len: number): ArrayBuffer {
  return buf.slice(0, len);
}
