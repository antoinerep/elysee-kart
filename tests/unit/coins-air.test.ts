/** Pièces en l'air posées par les circuits (`TrackData.airCoins`) : contrat, placement, miroir, ramassage en vol. */
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import type { TrackData } from '../../src/core/types';
import { CoinSystem, COIN_IDLE, COIN_NONE } from '../../src/coins/CoinSystem';
import { placeCoins } from '../../src/coins/placement';
import { Kart } from '../../src/physics/Kart';
import { simulateGlide } from '../../src/physics/glideSim';
import { buildTrack, type AirCoinSpec, type ControlPoint } from '../../src/track/TrackBuilder';
import { mirrorTrack } from '../../src/track/variants/mirror';
import * as T from '../../src/physics/tuning';
import { GT_LIP_Z, gi, glideTrack } from './helpers/glideTrack';

const SPECS: AirCoinSpec[] = [
  { t: 0.3, height: 9 },
  { t: 0.31, lateral: 4, height: 8 },
  { t: 1.32, lateral: -3, height: 7 },
];

function oval(airCoins?: AirCoinSpec[]): TrackData {
  const controlPoints = Array.from({ length: 12 }, (_, i): ControlPoint => {
    const a = (i / 12) * Math.PI * 2;
    return [Math.cos(a) * 110, 2, Math.sin(a) * 70];
  });
  return buildTrack({ name: 'oval-air', controlPoints, roadHalfWidth: 8, wallHalfWidth: 12, ramps: [{ t: 0.2 }], boostPads: [], airCoins });
}
const arr = (l: readonly Vector3[]): number[][] => l.map((p) => p.toArray());

/** Tremplin « vol » au-dessus d'un vide ; pièces tous les 0,3 s sur la trajectoire réelle, relevées de `dy`. */
function flight(dy = 0): { track: TrackData; coins: Vector3[] } {
  const make = (): TrackData => glideTrack({ launchUp: T.GLIDE_LAUNCH_UP, glide: { landingZ: GT_LIP_Z + 60 }, gap: [GT_LIP_Z + 5, GT_LIP_Z + 50] });
  const coins: Vector3[] = [];
  let next = 0.3;
  simulateGlide(make(), 0, {
    posture: (k) => {
      if (k.gliding && k.glideTime >= next && coins.length < 4) {
        coins.push(k.position.clone().setY(k.position.y + 0.5 + dy));
        next += 0.3;
      }
      return 0;
    },
  });
  const track = make();
  track.airCoins = coins;
  return { track, coins };
}

function fly(track: TrackData, layoutCoins: Vector3[]): { sys: CoinSystem; kart: Kart } {
  const sys = new CoinSystem(track, [new Kart(track)], { positions: layoutCoins, groups: [] });
  const kart = new Kart(track);
  const r = track.ramps[0];
  kart.reset(r.position.clone().addScaledVector(r.forward, -3), 0);
  kart.velocity.set(0, 0, kart.vmax);
  for (let i = 0; i < 480 && kart.glideLandCount === 0; i++) {
    kart.step(T.FIXED_DT, gi());
    sys.update(T.FIXED_DT, [kart]);
  }
  return { sys, kart };
}

describe('pièces en l’air', () => {
  it('constructeur : t, écart latéral et hauteur ; champ absent sans option', () => {
    const tr = oval(SPECS);
    expect(tr.airCoins).toHaveLength(3);
    tr.airCoins!.forEach((p, i) => {
      const pr = tr.project(p);
      expect(pr.t).toBeCloseTo(SPECS[i].t % 1, 2);
      expect(pr.lateral).toBeCloseTo(SPECS[i].lateral ?? 0, 1);
      expect(p.y).toBeCloseTo(2 + SPECS[i].height, 1);
    });
    expect('airCoins' in oval()).toBe(false);
  });

  it('placement : ajoutées à la fin, hauteur exacte, groupes automatiques inchangés', () => {
    const base = placeCoins(oval());
    const tr = oval(SPECS);
    const lay = placeCoins(tr);
    const n = base.positions.length;
    expect(arr(lay.positions.slice(0, n))).toEqual(arr(base.positions));
    expect(lay.groups.slice(0, -1)).toEqual(base.groups);
    expect(lay.groups.at(-1)).toMatchObject({ kind: 'air', start: n, count: 3 });
    expect(arr(lay.positions.slice(n))).toEqual(arr(tr.airCoins!));
    expect(lay.positions[n]).not.toBe(tr.airCoins![0]);
    expect(new CoinSystem(tr, []).capacity).toBe(n + 3 + T.COIN_DROP_POOL);
  });

  it('placement : acceptées au-dessus du vide', () => {
    const { track, coins } = flight();
    expect(coins).toHaveLength(4);
    expect(coins.some((p) => track.sampleGround(p.x, p.z) === null)).toBe(true);
    expect(arr(placeCoins(track).positions.slice(-4))).toEqual(arr(coins));
  });

  it('miroir : x opposé, même hauteur, circuit d’origine intact', () => {
    const base = oval(SPECS);
    const before = arr(base.airCoins!);
    const m = mirrorTrack(base);
    m.airCoins!.forEach((p, i) => {
      expect(p.x).toBeCloseTo(-before[i][0], 9);
      expect(p.y).toBe(before[i][1]);
      expect(p.z).toBe(before[i][2]);
    });
    expect(arr(base.airCoins!)).toEqual(before);
    expect(arr(placeCoins(m).positions.slice(-3))).toEqual(arr(m.airCoins!));
  });

  it('ramassage : seulement à la bonne hauteur, réapparition au même endroit après 12 s', () => {
    const track = glideTrack();
    const kart = new Kart(track);
    const pos = new Vector3(kart.position.x, kart.position.y + 8, kart.position.z);
    const sys = new CoinSystem(track, [kart], { positions: [pos], groups: [] });
    sys.update(T.FIXED_DT, [kart]);
    expect(sys.counts[0]).toBe(0);
    kart.position.y += 7.5;
    sys.update(T.FIXED_DT, [kart]);
    expect(sys.counts[0]).toBe(1);
    expect(sys.state[0]).toBe(COIN_NONE);
    kart.position.y -= 7.5;
    for (let t = 0; t < T.COIN_RESPAWN_TIME + 0.2; t += 0.1) sys.update(0.1, [kart]);
    expect(sys.state[0]).toBe(COIN_IDLE);
    expect(sys.py[0]).toBeCloseTo(pos.y, 4);
    expect(sys.counts[0]).toBe(1);
  });

  it('un kart en vol prend les pièces de sa trajectoire, pas celles 3 m plus haut', () => {
    const on = flight();
    const a = fly(on.track, on.coins);
    expect(a.kart.glideLandCount).toBe(1);
    expect(a.sys.collected[0]).toBe(4);
    const off = flight(3);
    expect(fly(off.track, off.coins).sys.collected[0]).toBe(0);
  });

  it(`au plus ${T.COIN_MAX} pièces portées, même avec 15 pièces en l’air`, () => {
    const { track, coins } = flight();
    const many = Array.from({ length: 15 }, (_, i) => coins[i % coins.length].clone());
    const { sys, kart } = fly(track, many);
    expect(sys.collected[0]).toBe(15);
    expect(sys.counts[0]).toBe(T.COIN_MAX);
    expect(kart.coinSpeedMult).toBeCloseTo(1 + T.COIN_MAX * T.COIN_SPEED_PER_COIN);
  });
});
