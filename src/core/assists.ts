/**
 * Aides à la conduite (accessibilité, DESIGN §Accessibilité) — appliquées à l'INPUT d'un joueur avant le pas
 * de simulation (donc identiques en local, en écran partagé et en ligne : le client envoie l'input assisté).
 *
 * 1. Aide à la direction (Off / Légère / Forte) : vise un point de la ligne centrale à `vitesse × ASSIST_LOOKAHEAD_TIME`
 *    devant, à l'écart latéral du joueur légèrement ramené vers le centre et borné à la route moins
 *    ASSIST_EDGE_MARGIN ; calcule le braquage qui donnerait le lacet `écart de cap × ASSIST_HEADING_GAIN` (formule
 *    du kart, drift compris) et ajoute au braquage du joueur une correction bornée par ASSIST_STEER_STRENGTH.
 *    Le joueur garde la priorité : au-delà de |braquage| ≥ ASSIST_OVERRIDE_STEER, correction × ASSIST_OVERRIDE_SCALE
 *    (jamais d'inversion de sens). Pas d'aide en l'air, à l'arrêt, en marche arrière, en culbute ni à contresens.
 * 2. Drift automatique : dans un virage serré (changement de cap ≥ ASSIST_DRIFT_MIN_TURN sur ASSIST_DRIFT_LOOKAHEAD m)
 *    où le joueur braque déjà, appuie sur drift (hop) et le maintient ; relâche au niveau orange
 *    (ASSIST_DRIFT_RELEASE_LEVEL, jamais violet), en sortie de virage (niveau ≥ 1) ou si le virage s'inverse.
 *    Un appui manuel sur drift reprend la main.
 *
 * Zéro allocation par pas : l'état et l'input de sortie sont réutilisés ; l'échantillonnage de la spline est
 * précalculé une fois par circuit (WeakMap).
 */
import type { KartInput, TrackData } from './types';
import * as T from '../physics/tuning';

export type SteerAssistLevel = 'off' | 'light' | 'strong';

export interface AssistConfig {
  steer: SteerAssistLevel;
  autoDrift: boolean;
}

/** Vue minimale du kart lue par les aides (sous-ensemble public de `Kart`). */
export interface AssistKartView {
  readonly track: TrackData;
  readonly position: { readonly x: number; readonly z: number };
  readonly yaw: number;
  readonly speed: number;
  readonly vmax: number;
  readonly turnLow: number;
  readonly turnHigh: number;
  readonly driftBase: number;
  readonly driftRange: number;
  readonly drifting: boolean;
  readonly driftDir: number;
  readonly driftLevel: number;
  readonly grounded: boolean;
  readonly disabled: boolean;
  readonly respawnTime: number;
  readonly trackT: number;
  readonly lateral: number;
}

/** Échantillons de la ligne centrale (pas ≈ 2 m), partagés par circuit. */
interface CenterSamples {
  n: number;
  ds: number;
  px: Float64Array;
  pz: Float64Array;
  tx: Float64Array;
  tz: Float64Array;
}

const samplesCache = new WeakMap<TrackData, CenterSamples>();

function samplesFor(track: TrackData): CenterSamples {
  let s = samplesCache.get(track);
  if (s) return s;
  const n = Math.max(32, Math.round(track.length / 2));
  const pts = track.centerline.getSpacedPoints(n);
  const px = new Float64Array(n);
  const pz = new Float64Array(n);
  const tx = new Float64Array(n);
  const tz = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    px[i] = pts[i].x;
    pz[i] = pts[i].z;
  }
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n;
    const b = (i + 1) % n;
    const x = px[b] - px[a];
    const z = pz[b] - pz[a];
    const l = Math.hypot(x, z) || 1;
    tx[i] = x / l;
    tz[i] = z / l;
  }
  s = { n, ds: track.length / n, px, pz, tx, tz };
  samplesCache.set(track, s);
  return s;
}

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Changement de cap (rad, signé : + = virage à gauche, cap croissant) entre `t` et `t + dist` m. */
export function upcomingTurn(track: TrackData, t: number, dist: number): number {
  const s = samplesFor(track);
  const i0 = ((Math.round(t * s.n) % s.n) + s.n) % s.n;
  const i1 = (i0 + Math.max(1, Math.round(dist / s.ds))) % s.n;
  return wrapAngle(Math.atan2(s.tx[i1], s.tz[i1]) - Math.atan2(s.tx[i0], s.tz[i0]));
}

/**
 * Braquage qui donnerait le lacet `yawRate` (rad/s) au kart, d'après la loi de lacet de `Kart.step`
 * (hors drift : -steer × taux × facteur vitesse ; en drift : -dir × (base + range × intérieur) × facteur vitesse).
 */
export function steerForYawRate(k: AssistKartView, yawRate: number): number {
  const absSpeed = Math.abs(k.speed);
  const sf = clamp(absSpeed / T.TURN_FULL_SPEED, 0.05, 1);
  if (k.drifting && k.driftDir !== 0) {
    const inward = (-yawRate / (k.driftDir * sf) - k.driftBase) / (k.driftRange || 1);
    return clamp(inward, -1, 1) * k.driftDir;
  }
  const u = clamp(absSpeed / (k.vmax || 1), 0, 1);
  const rate = k.turnLow + (k.turnHigh - k.turnLow) * u;
  return clamp(-yawRate / (rate * sf), -1, 1);
}

/**
 * Braquage « idéal » d'après la ligne de course (tangente de la spline + marge aux bords), ou NaN si l'aide ne
 * s'applique pas (en l'air, lent, marche arrière, culbute, respawn, contresens).
 */
export function idealSteer(k: AssistKartView, level: SteerAssistLevel): number {
  if (!k.grounded || k.disabled || k.respawnTime > 0 || k.speed < T.ASSIST_MIN_SPEED) return NaN;
  const track = k.track;
  const s = samplesFor(track);
  const la = clamp(k.speed * T.ASSIST_LOOKAHEAD_TIME, T.ASSIST_LOOKAHEAD_MIN, T.ASSIST_LOOKAHEAD_MAX);
  const i0 = ((Math.round(k.trackT * s.n) % s.n) + s.n) % s.n;
  const i = (i0 + Math.max(1, Math.round(la / s.ds))) % s.n;
  // Contresens / demi-tour : on laisse faire le joueur.
  const fx = Math.sin(k.yaw);
  const fz = Math.cos(k.yaw);
  if (fx * s.tx[i0] + fz * s.tz[i0] < Math.cos(T.ASSIST_MAX_HEADING_ERR)) return NaN;
  // Largeur locale au point visé : l'aide ne suit pas un bord qui se resserre.
  const half = Math.min(track.roadHalfWidth, track.halfWidthAt?.(i / s.n) ?? Infinity);
  const edge = Math.max(0, half - T.ASSIST_EDGE_MARGIN);
  const lat = clamp(k.lateral * (1 - T.ASSIST_CENTER_PULL[level]), -edge, edge);
  // Droite de la course = (-tz, tx) (même convention que `TrackProjection.lateral`).
  const tx = s.px[i] - s.tz[i] * lat;
  const tz = s.pz[i] + s.tx[i] * lat;
  const desired = Math.atan2(tx - k.position.x, tz - k.position.z);
  const err = wrapAngle(desired - k.yaw);
  return steerForYawRate(k, err * T.ASSIST_HEADING_GAIN);
}

/**
 * Mélange braquage joueur + aide : correction bornée par l'autorité du niveau ; priorité au joueur au-delà
 * d'ASSIST_OVERRIDE_STEER (correction réduite, jamais d'inversion du sens choisi).
 */
export function blendSteer(raw: number, ideal: number, level: SteerAssistLevel): number {
  const auth = T.ASSIST_STEER_STRENGTH[level];
  if (auth <= 0 || !Number.isFinite(ideal)) return raw;
  const strong = Math.abs(raw) >= T.ASSIST_OVERRIDE_STEER;
  const max = strong ? auth * T.ASSIST_OVERRIDE_SCALE : auth;
  let out = raw + clamp(ideal - raw, -max, max);
  if (strong && Math.sign(out) !== Math.sign(raw)) out = 0;
  return clamp(out, -1, 1);
}

type DriftPhase = 'idle' | 'arming' | 'drifting' | 'cooldown';

/** État des aides d'UN joueur (réutilisé d'un pas à l'autre). */
export class AssistState {
  readonly out: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false, useSignature: false };
  phase: DriftPhase = 'idle';
  private timer = 0;
  private turnDir = 0;
  private manual = false;
  /** Compteurs (debug / tests). */
  autoDrifts = 0;
  lastSteerCorrection = 0;

  reset(): void {
    this.phase = 'idle';
    this.timer = 0;
    this.turnDir = 0;
    this.manual = false;
    this.lastSteerCorrection = 0;
  }

  /** Applique les aides `cfg` à `raw` pour le kart `k` ; renvoie `this.out` (ou `raw` si aucune aide). */
  apply(raw: KartInput, k: AssistKartView, cfg: Readonly<AssistConfig>, dt: number): KartInput {
    if (cfg.steer === 'off' && !cfg.autoDrift) {
      if (this.phase !== 'idle') this.reset();
      return raw;
    }
    const o = this.out;
    o.steer = raw.steer;
    o.throttle = raw.throttle;
    o.brake = raw.brake;
    o.drift = raw.drift;
    o.trick = raw.trick;
    o.useItem = raw.useItem;
    o.useSignature = raw.useSignature;
    o.trickDir = raw.trickDir;
    if (cfg.steer !== 'off') {
      const s = blendSteer(raw.steer, idealSteer(k, cfg.steer), cfg.steer);
      this.lastSteerCorrection = s - raw.steer;
      o.steer = s;
    } else this.lastSteerCorrection = 0;
    if (cfg.autoDrift) this.autoDrift(o, raw, k, dt);
    else if (this.phase !== 'idle') this.reset();
    return o;
  }

  private release(o: KartInput): void {
    o.drift = false;
    this.phase = 'cooldown';
    this.timer = 0;
  }

  private autoDrift(o: KartInput, raw: KartInput, k: AssistKartView, dt: number): void {
    // Appui manuel : le joueur reprend la main jusqu'au relâchement.
    if (raw.drift) {
      this.manual = true;
      this.phase = 'idle';
      return;
    }
    if (this.manual) {
      this.manual = false;
      this.phase = 'cooldown';
      this.timer = 0;
    }
    this.timer += dt;
    if (k.respawnTime > 0 || k.disabled) {
      if (this.phase !== 'idle') this.release(o);
      return;
    }
    switch (this.phase) {
      case 'cooldown':
        o.drift = false;
        if (this.timer >= T.ASSIST_DRIFT_COOLDOWN) this.phase = 'idle';
        return;
      case 'idle': {
        if (!k.grounded || k.drifting || k.speed < k.vmax * T.ASSIST_DRIFT_SPEED_FRAC) return;
        const turn = upcomingTurn(k.track, k.trackT, T.ASSIST_DRIFT_LOOKAHEAD);
        if (Math.abs(turn) < T.ASSIST_DRIFT_MIN_TURN) return;
        const dir = turn > 0 ? -1 : 1; // virage à gauche (cap croissant) = braquage négatif
        if (o.steer * dir <= T.DRIFT_STEER_THRESHOLD) return; // le joueur (ou l'aide) doit braquer dans le virage
        this.turnDir = dir;
        this.phase = 'arming';
        this.timer = 0;
        o.drift = true;
        return;
      }
      case 'arming':
        o.drift = true;
        if (k.drifting) {
          this.phase = 'drifting';
          this.autoDrifts++;
        } else if (this.timer >= T.ASSIST_DRIFT_START_TIMEOUT) this.release(o);
        return;
      case 'drifting': {
        o.drift = true;
        if (!k.drifting) {
          this.release(o);
          return;
        }
        if (k.driftLevel >= T.ASSIST_DRIFT_RELEASE_LEVEL) {
          this.release(o);
          return;
        }
        const turn = upcomingTurn(k.track, k.trackT, T.ASSIST_DRIFT_LOOKAHEAD);
        const dir = turn > 0 ? -1 : 1;
        if ((Math.abs(turn) < T.ASSIST_DRIFT_EXIT_TURN && k.driftLevel >= 1) || (Math.abs(turn) >= T.ASSIST_DRIFT_MIN_TURN && dir !== this.turnDir)) {
          this.release(o);
        }
        return;
      }
    }
  }
}

/** Aides de tous les joueurs locaux. */
export class Assists {
  readonly states: AssistState[] = [new AssistState(), new AssistState()];

  apply(player: number, raw: KartInput, k: AssistKartView, cfg: Readonly<AssistConfig> | undefined, dt: number): KartInput {
    const st = this.states[player];
    if (!st || !cfg) return raw;
    return st.apply(raw, k, cfg, dt);
  }

  reset(): void {
    for (const s of this.states) s.reset();
  }
}
