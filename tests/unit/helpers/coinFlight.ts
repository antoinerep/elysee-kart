/** Vol plané avec des pièces réellement ramassées : vrai `CoinSystem`, du ramassage au poser. */
import { Vector3 } from 'three';
import type { Difficulty, GlidePosture, TrackData } from '../../../src/core/types';
import { CoinSystem } from '../../../src/coins/CoinSystem';
import { Kart } from '../../../src/physics/Kart';
import { simulateGlide, type GlideSimResult } from '../../../src/physics/glideSim';
import * as T from '../../../src/physics/tuning';
import { gi } from './glideTrack';

export const CCS: readonly Difficulty[] = ['50cc', '100cc', '150cc', 'elysee'];
const PAD = { duration: T.BOOST_PAD_DURATION, mult: T.BOOST_PAD_MULT };

export interface CoinFlight {
  outcome: 'land' | 'crash' | 'none';
  /** Pièces portées au décollage. */
  coins: number;
  /** Position du poser par rapport à `landingT` (m). */
  past: number;
}

/** Ramasse 10 pièces du circuit, s'élance `runUp` m avant le tremplin et vole en suivant l'axe. */
export function flyWithRealCoins(track: TrackData, ramp: number, difficulty: Difficulty, boost: boolean, posture: GlidePosture = 0, runUp = 20): CoinFlight {
  const k = new Kart(track, { difficulty });
  const purse = new CoinSystem(track, [k]);
  for (let i = 0; i < T.COIN_MAX; i++) {
    k.position.set(purse.px[i], purse.py[i] - T.COIN_HEIGHT, purse.pz[i]);
    purse.update(T.FIXED_DT, [k]);
  }
  const L = track.length;
  const t = track.project(track.ramps[ramp].position).t - runUp / L;
  const f = track.centerline.getTangentAt(t, new Vector3());
  k.reset(track.centerline.getPointAt(t), Math.atan2(f.x, f.z));
  k.velocity.set(f.x, 0, f.z).setLength(k.vmax * k.coinSpeedMult * (boost ? PAD.mult : 1));
  const out: CoinFlight = { outcome: 'none', coins: 0, past: 0 };
  let boosted = false;
  for (let i = 0; i < 1200; i++) {
    let e = Math.atan2(k.trackTangent.x, k.trackTangent.z) - k.yaw;
    e -= Math.round(e / (2 * Math.PI)) * 2 * Math.PI;
    if (boost && !boosted && k.onSurface === 'ramp') {
      boosted = true;
      k.setBoost(PAD.duration, PAD.mult);
    }
    const was = k.glideFlight;
    const to = k.glideToLanding;
    k.step(T.FIXED_DT, gi({ steer: Math.max(-1, Math.min(1, -2.5 * e - 0.08 * k.lateral)), drift: k.gliding && posture > 0, brake: k.gliding && posture < 0 ? 1 : 0 }));
    if (!was && k.glideFlight) out.coins = purse.counts[0];
    purse.update(T.FIXED_DT, [k]);
    if (was && !k.glideFlight) {
      out.outcome = k.respawnTime > 0 ? 'crash' : 'land';
      out.past = -to;
      return out;
    }
  }
  return out;
}

/** Même vol avec 0 puis 10 pièces, avec ou sans boost de pad au décollage. */
export function zeroAndTen(track: TrackData, ramp: number, difficulty: Difficulty, boost: boolean, posture: GlidePosture, lateral = 0): [GlideSimResult, GlideSimResult] {
  const o = { difficulty, posture, lateral, entrySpeed: boost ? PAD.mult : 1, boost: boost ? PAD : undefined };
  return [simulateGlide(track, ramp, o), simulateGlide(track, ramp, { ...o, coins: T.COIN_MAX })];
}
