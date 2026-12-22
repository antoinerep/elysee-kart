/**
 * Vol plané « Parachute doré » — formules pures partagées par `Kart` (jeu) et par la prédiction (bots, réglage des
 * circuits). Aucune dépendance à three ni à la piste. Constantes : `GLIDE_*` dans tuning.ts.
 */
import type { GlidePosture } from '../core/types';
import * as T from './tuning';

/** Interpole une valeur (redressé, neutre, piqué) selon le tangage −1..1. */
function byPitch(pull: number, neutral: number, dive: number, pitch: number): number {
  return pitch >= 0 ? neutral + (dive - neutral) * pitch : neutral + (neutral - pull) * pitch;
}

/** Posture déduite des entrées. `armed` : le drift a été relâché depuis l'ouverture. Drift + frein = neutre. */
export function glidePosture(drift: boolean, brake: number, armed: boolean): GlidePosture {
  const dive = drift && armed;
  const pull = brake >= T.GLIDE_PULL_BRAKE_MIN;
  return dive === pull ? 0 : dive ? 1 : -1;
}

/** Taux de chute stabilisé (m/s, > 0) pour un tangage et une vmax de kart. */
export function glideSink(pitch: number, vmax: number): number {
  const k = 1 + (vmax / T.MAX_SPEED - 1) * T.GLIDE_SINK_SPEED_SHARE;
  return byPitch(T.GLIDE_SINK_PULL, T.GLIDE_SINK, T.GLIDE_SINK_DIVE, pitch) * k;
}

/** Multiplicateur de la vitesse avant visée. */
export function glideSpeedMult(pitch: number): number {
  return byPitch(T.GLIDE_SPEED_MULT_PULL, T.GLIDE_SPEED_MULT, T.GLIDE_SPEED_MULT_DIVE, pitch);
}

export function glideTurnMult(pitch: number): number {
  return byPitch(T.GLIDE_TURN_MULT_PULL, 1, T.GLIDE_TURN_MULT_DIVE, pitch);
}

/** Tangage au pas suivant. */
export function stepGlidePitch(pitch: number, posture: GlidePosture, dt: number): number {
  return posture + (pitch - posture) * Math.exp(-T.GLIDE_PITCH_RATE * dt);
}

/** Vitesse verticale au pas suivant, parachute ouvert. */
export function stepGlideVertical(vy: number, sink: number, dt: number): number {
  return -sink + (vy + sink) * Math.exp(-T.GLIDE_VERTICAL_RATE * dt);
}

/** Vitesse avant au pas suivant, parachute ouvert. */
export function stepGlideSpeed(v: number, target: number, dt: number): number {
  return v < target ? Math.min(target, v + T.GLIDE_ACCEL * dt) : Math.max(target, v - T.GLIDE_DECEL * dt);
}

export interface GlidePredictOptions {
  /** Hauteur de départ au-dessus du sol d'arrivée (m) : hauteur de la lèvre + dénivelé. */
  height: number;
  /** Vitesse verticale au départ (m/s). Défaut GLIDE_LAUNCH_UP. */
  verticalVel?: number;
  /** vmax du kart (m/s) : `kart.vmax`, ou MAX_SPEED × DIFFICULTY_SPEED_MULT. Défaut MAX_SPEED. */
  vmax?: number;
  /** Vitesse avant au départ (m/s). Défaut vmax. */
  speed?: number;
  /** Multiplicateur de vmax (pièces, rubber-band, ralentissement, boost). Défaut 1. */
  speedMult?: number;
  /** Posture tenue pendant tout le vol. Défaut 0. */
  posture?: GlidePosture;
  /** Tangage de départ. Défaut 0. */
  pitch?: number;
  /** Temps avant l'ouverture (s). Défaut GLIDE_OPEN_DELAY ; 0 = déjà ouvert (prédiction en plein vol). */
  openDelay?: number;
  /** Temps restant parachute ouvert (s). Défaut GLIDE_MAX_TIME (en vol : `kart.glideTimeLeft`). */
  maxTime?: number;
}

export interface GlidePrediction {
  /** Durée totale jusqu'au sol et durée parachute ouvert (s). */
  time: number;
  glideTime: number;
  /** Portée horizontale (m) depuis le départ. */
  distance: number;
  /** Hauteur max au-dessus du sol d'arrivée (m). */
  apex: number;
  /** Vitesse avant à l'atterrissage (m/s). */
  landSpeed: number;
  /** Parachute refermé par la durée max avant le sol. */
  timedOut: boolean;
}

export function createGlidePrediction(): GlidePrediction {
  return { time: 0, glideTime: 0, distance: 0, apex: 0, landSpeed: 0, timedOut: false };
}

/**
 * Prédit un vol en ligne droite au-dessus d'un sol d'arrivée plat. Fonction pure et déterministe, mêmes formules et
 * même pas que `Kart`. Passer `out` pour ne rien allouer.
 */
export function predictGlide(o: GlidePredictOptions, out: GlidePrediction = createGlidePrediction()): GlidePrediction {
  const dt = T.FIXED_DT;
  const vmax = o.vmax ?? T.MAX_SPEED;
  const target = vmax * (o.speedMult ?? 1);
  const posture = o.posture ?? 0;
  const openDelay = o.openDelay ?? T.GLIDE_OPEN_DELAY;
  const maxTime = Math.min(o.maxTime ?? T.GLIDE_MAX_TIME, T.GLIDE_MAX_TIME);
  let y = o.height;
  let vy = o.verticalVel ?? T.GLIDE_LAUNCH_UP;
  let v = o.speed ?? target;
  let pitch = o.pitch ?? 0;
  let time = 0;
  let open = 0;
  out.distance = 0;
  out.apex = y;
  out.timedOut = false;
  for (let i = 0; i < 2400; i++) {
    if (time >= openDelay - 1e-9 && !out.timedOut) {
      pitch = stepGlidePitch(pitch, posture, dt);
      v = stepGlideSpeed(v, target * glideSpeedMult(pitch), dt);
      vy = stepGlideVertical(vy, glideSink(pitch, vmax), dt);
      open += dt;
      if (open >= maxTime - 1e-9) out.timedOut = true;
    } else vy -= T.GRAVITY * dt;
    y += vy * dt;
    out.distance += v * dt;
    time += dt;
    if (y > out.apex) out.apex = y;
    if (y <= 0 && vy <= 0) break;
  }
  out.time = time;
  out.glideTime = open;
  out.landSpeed = v;
  return out;
}
