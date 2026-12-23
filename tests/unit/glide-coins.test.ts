/** Vol plané avec 10 pièces : le bonus de vitesse des pièces ne compte pas en vol, donc la réception reste celle prévue. */
import { describe, expect, it } from 'vitest';
import type { GlidePosture, TrackData } from '../../src/core/types';
import { Kart } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';
import { createTrack as monistrol } from '../../src/track/cities/monistrol';
import { createTrack as marseille } from '../../src/track/cities/marseille';
import { createTrack as chambre, CHAMBRE_LANDING } from '../../src/track/cities/chambre';
import { createTrack as repas, REPAS_LANDING } from '../../src/track/cities/repas';
import { AUFFES_FLIGHT } from '../../src/track/props/marseille/flight';
import { mirrorTrack } from '../../src/track/variants/mirror';
import { CCS, flyWithRealCoins, zeroAndTen } from './helpers/coinFlight';
import { gi, glideTrack } from './helpers/glideTrack';

const POSTURES: readonly GlidePosture[] = [0, 1, -1];
/** Écart de portée admis entre 0 et 10 pièces (m) : l'excès de vitesse se résorbe à taux fixe sur le tremplin. Sans la règle : 4 à 20 m. */
const SAME = 2.5;
const rampOf = (t: TrackData): number => t.ramps.findIndex((r) => r.glide);

const rep = repas();
const cha = chambre();
/** `end` : fin de la réception prévue, en m après `landingT`. */
const CITIES: Array<{ name: string; track: TrackData; end: number }> = [
  { name: 'monistrol', track: monistrol(), end: T.GLIDE_OVERSHOOT_MAX },
  { name: 'marseille', track: marseille(), end: AUFFES_FLIGHT.clearEnd - AUFFES_FLIGHT.landing },
  { name: 'repas', track: rep, end: rep.features.jumpT * rep.length + REPAS_LANDING[1] - rep.ramps[rampOf(rep)].glide!.landingT * rep.length },
  { name: 'chambre', track: cha, end: cha.features.jumpT * cha.length + CHAMBRE_LANDING[1] - cha.ramps[rampOf(cha)].glide!.landingT * cha.length },
];

for (const { name, track, end } of CITIES)
  describe(`${name} — vol plané avec 10 pièces`, () => {
    for (const [side, t] of [['normal', track], ['miroir', mirrorTrack(track)]] as const)
      it(`${side} : même point de chute qu'avec 0 pièce, 4 cylindrées × 3 postures × avec / sans boost`, () => {
        for (const cc of CCS)
          for (const boost of [false, true])
            for (const posture of POSTURES) {
              const [zero, ten] = zeroAndTen(t, rampOf(t), cc, boost, posture);
              const id = `${cc} posture ${posture} boost ${boost}`;
              expect(zero.outcome, id).toBe('land');
              expect(ten.outcome, id).toBe('land');
              expect(Math.abs(ten.pastLanding - zero.pastLanding), id).toBeLessThan(SAME);
            }
      });

    it('pièces vraiment ramassées (CoinSystem), vol neutre et piqué : posé sur la réception prévue', () => {
      for (const cc of CCS)
        for (const boost of [false, true])
          for (const posture of [0, 1] as const) {
            const r = flyWithRealCoins(track, rampOf(track), cc, boost, posture);
            const id = `${cc} posture ${posture} boost ${boost}`;
            expect(r.coins, id).toBe(T.COIN_MAX);
            expect(r.outcome, id).toBe('land');
            expect(r.past, id).toBeLessThan(end);
          }
    });
  });

describe('bonus des pièces et décollage', () => {
  const launch = (glide: boolean): { before: number; after: number; land: number } => {
    const k = new Kart(glideTrack(glide ? { glide: { landingZ: 230 } } : {}));
    k.coinSpeedMult = 1 + T.COIN_MAX * T.COIN_SPEED_PER_COIN;
    k.velocity.set(0, 0, k.vmax * k.coinSpeedMult);
    let before = 0;
    let after = 0;
    for (let i = 0; i < 2400; i++) {
      const v = k.velocity.z;
      const ground = k.grounded;
      k.step(T.FIXED_DT, gi());
      if (ground && !k.grounded) [before, after] = [v, k.velocity.z];
      if (after && k.grounded) break;
    }
    for (let i = 0; i < 600; i++) k.step(T.FIXED_DT, gi());
    return { before, after, land: k.velocity.z };
  };

  it('tremplin de vol : bonus retiré au décollage, rendu au sol', () => {
    const r = launch(true);
    expect(r.before / r.after).toBeCloseTo(1 + T.COIN_MAX * T.COIN_SPEED_PER_COIN, 2);
    expect(r.land).toBeGreaterThan(T.MAX_SPEED * 1.08);
  });

  it('tremplin ordinaire : bonus conservé en l’air', () => {
    const r = launch(false);
    expect(r.after / r.before).toBeCloseTo(1, 3);
    expect(r.before).toBeGreaterThan(T.MAX_SPEED * 1.08);
  });
});
