/**
 * Vol plané — essai d'un tremplin réel : fait voler un vrai `Kart` sur le circuit fourni (murs, dénivelés, vide,
 * anneaux compris). Sert à régler tremplin et atterrissage, et aux tests des circuits. Hors boucle chaude (alloue).
 * Pour une estimation rapide sans circuit : `predictGlide` (glide.ts).
 */
import { Vector3 } from 'three';
import type { Difficulty, GlidePosture, KartInput, KartStats, TrackData } from '../core/types';
import { Kart } from './Kart';
import * as T from './tuning';

export interface GlideSimOptions {
  difficulty?: Difficulty;
  stats?: KartStats;
  /** Vitesse au pied du tremplin (× vmax du kart, bonus de pièces compris). Défaut 1. */
  entrySpeed?: number;
  /** Pièces portées (0..COIN_MAX) : même bonus que `CoinSystem`. Défaut 0. */
  coins?: number;
  /** Boost déjà actif au pied du tremplin (durée s, multiplicateur). Défaut : aucun. */
  boost?: { duration: number; mult: number };
  /** Écart latéral au centre du tremplin (m, + à droite). Défaut 0. */
  lateral?: number;
  /** Posture tenue, ou décidée à chaque pas. Défaut 0. */
  posture?: GlidePosture | ((k: Kart) => GlidePosture);
  /** `center` = suit la ligne centrale (défaut) ; `straight` = tout droit ; ou braquage −1..1 à chaque pas. */
  steer?: 'center' | 'straight' | ((k: Kart) => number);
  /** Lance une figure au décollage. */
  trick?: boolean;
}

export interface GlideSimResult {
  /** `land` = posé ; `crash` = replacé avant le tremplin ; `none` = ce tremplin n'a pas déclenché de vol. */
  outcome: 'land' | 'crash' | 'none';
  /** Durée du décollage au sol et durée parachute ouvert (s). */
  time: number;
  glideTime: number;
  /** Distance horizontale en ligne droite entre décollage et point de chute (m). */
  distance: number;
  /** Point de chute : t, position par rapport à `landingT` (m, + = après), latéral (m), vitesse (m/s). */
  landT: number;
  pastLanding: number;
  lateral: number;
  landSpeed: number;
  offroad: boolean;
  aligned: boolean;
  rings: number;
  /** Hauteur max au-dessus du pied du tremplin (m). */
  apex: number;
}

export function simulateGlide(track: TrackData, rampIndex: number, o: GlideSimOptions = {}): GlideSimResult {
  const ramp = track.ramps[rampIndex];
  if (!ramp) throw new Error(`simulateGlide : pas de tremplin ${rampIndex}`);
  const k = new Kart(track, { difficulty: o.difficulty, stats: o.stats });
  const f = ramp.forward;
  const start = new Vector3().copy(ramp.position).addScaledVector(f, -3);
  start.x += -f.z * (o.lateral ?? 0);
  start.z += f.x * (o.lateral ?? 0);
  k.reset(start, Math.atan2(f.x, f.z));
  k.coinSpeedMult = 1 + T.COIN_SPEED_PER_COIN * Math.min(T.COIN_MAX, o.coins ?? 0);
  if (o.boost) k.setBoost(o.boost.duration, o.boost.mult);
  const v = k.vmax * k.coinSpeedMult * (o.entrySpeed ?? 1);
  k.velocity.set(f.x * v, 0, f.z * v);
  const inp: KartInput = { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false };
  const r: GlideSimResult = { outcome: 'none', time: 0, glideTime: 0, distance: 0, landT: 0, pastLanding: 0, lateral: 0, landSpeed: 0, offroad: false, aligned: false, rings: 0, apex: 0 };
  const from = new Vector3();
  let flying = false;
  for (let i = 0; i < 1800; i++) {
    const p = typeof o.posture === 'function' ? o.posture(k) : (o.posture ?? 0);
    inp.drift = k.gliding && p === 1;
    inp.brake = k.gliding && p === -1 ? 1 : 0;
    inp.trick = !!o.trick && k.glideFlight && k.trickStartCount === 0;
    if (typeof o.steer === 'function') inp.steer = o.steer(k);
    else if (o.steer !== 'straight') {
      const t = k.trackTangent;
      let e = Math.atan2(t.x, t.z) - k.yaw;
      e -= Math.round(e / (2 * Math.PI)) * 2 * Math.PI;
      inp.steer = Math.max(-1, Math.min(1, -2.5 * e - 0.08 * (k.lateral - (o.lateral ?? 0))));
    }
    const toLanding = k.glideToLanding;
    k.step(T.FIXED_DT, inp);
    if (!flying) {
      if (k.glideFlight) {
        flying = true;
        from.copy(k.position);
      } else if (i > 360 || k.respawnTime > 0) return r;
      continue;
    }
    r.time += T.FIXED_DT;
    r.apex = Math.max(r.apex, k.position.y - ramp.position.y);
    if (k.glideFlight) continue;
    r.outcome = k.respawnTime > 0 ? 'crash' : 'land';
    r.glideTime = k.glideTime;
    r.distance = Math.hypot(k.position.x - from.x, k.position.z - from.z);
    r.landT = k.trackT;
    r.pastLanding = -toLanding;
    r.lateral = k.lateral;
    r.landSpeed = Math.hypot(k.velocity.x, k.velocity.z);
    r.offroad = k.onSurface === 'offroad';
    r.aligned = k.glideAlignedCount > 0;
    r.rings = k.airRingCount;
    return r;
  }
  return r;
}
