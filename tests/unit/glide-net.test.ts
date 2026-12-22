/** Vol plané en ligne : hôte autoritaire, invité prédit avec latence, choc décidé par l'hôte. */
import { describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three';
import { COIN_NONE } from '../../src/coins/CoinSystem';
import { simulateGlide } from '../../src/physics/glideSim';
import { RaceManager } from '../../src/core/RaceManager';
import { ClientRaceDriver, HostRaceDriver, type NetLink } from '../../src/net/NetRace';
import { localPermutation } from '../../src/net/seats';
import { neutralInput } from '../../src/net/protocol';
import { createFlatTrack } from '../../src/track/flatTrack';
import type { TrackData } from '../../src/core/types';
import * as T from '../../src/physics/tuning';
import { gi } from './helpers/glideTrack';

function flat(): TrackData {
  const t = createFlatTrack();
  const r = t.ramps[0];
  r.launchUp = T.GLIDE_LAUNCH_UP;
  r.glide = { landingT: (t.project(r.position).t + 60 / t.length) % 1 };
  return t;
}

/** Joue jusqu'à `seconds`, avec `lag` ms à l'aller et au retour. */
function session(seconds: number, lag: number, onStep: (host: RaceManager, client: RaceManager) => void, make: () => TrackData = flat): { host: RaceManager; client: RaceManager; snaps: number } {
  const chars = ['philippe', 'bardella'];
  const mk = (list: string[]): RaceManager => new RaceManager(new Scene(), make(), { playerCharacterId: list[0], coPlayerCharacterIds: list.slice(1), difficulty: '150cc', bots: 0, seed: 3 });
  const host = mk(chars);
  const client = mk([chars[1], chars[0]]);
  let now = 0;
  const up: [number, ArrayBuffer][] = [];
  const down: [number, ArrayBuffer][] = [];
  const link = (q: [number, ArrayBuffer][]): NetLink => ({
    sendFast: (_p, buf, len) => void q.push([now + lag, buf.slice(0, len)]),
    sendJson: () => {},
    rtt: () => 2 * lag,
    now: () => now,
  });
  const hd = new HostRaceDriver(host, [{ peerId: null, name: 'H' }, { peerId: 'B', name: 'B' }], link(down), 0, undefined);
  const cd = new ClientRaceDriver(client, [1], link(up), 0);
  expect(localPermutation([1], 2).toLocal[1]).toBe(0);
  cd.applyPoses(host.karts.map((k) => [k.position.x, k.position.y, k.position.z, k.yaw]));
  const drive = (r: RaceManager): number => {
    const k = r.karts[0];
    let e = Math.atan2(k.trackTangent.x, k.trackTangent.z) - k.yaw;
    e -= Math.round(e / (2 * Math.PI)) * 2 * Math.PI;
    return Math.max(-1, Math.min(1, -2.5 * e - 0.08 * k.lateral));
  };
  for (let i = 0; i < seconds / T.FIXED_DT; i++) {
    now += T.FIXED_DT * 1000;
    cd.step(T.FIXED_DT, gi({ steer: drive(client) }), null);
    while (up.length && up[0][0] <= now) hd.onInput('B', up.shift()![1]);
    hd.step(T.FIXED_DT, neutralInput(), null);
    while (down.length && down[0][0] <= now) cd.onSnapshot(down.shift()![1]);
    onStep(host, client);
  }
  return { host, client, snaps: cd.debug.snaps };
}

describe('vol plané en ligne', () => {
  it('l’invité vole en même temps que chez l’hôte, sans téléportation', () => {
    let both = 0;
    let max = 0;
    const r = session(24, 50, (h, c) => {
      if (h.karts[1].gliding && c.karts[0].gliding) {
        both++;
        max = Math.max(max, Math.abs(h.karts[1].position.y - c.karts[0].position.y));
      }
    });
    expect(r.host.karts[1].glideOpenCount).toBeGreaterThan(0);
    expect(r.client.karts[0].glideOpenCount).toBe(r.host.karts[1].glideOpenCount);
    expect(r.client.karts[0].glideLandCount).toBe(r.host.karts[1].glideLandCount);
    expect(both * T.FIXED_DT).toBeGreaterThan(1.8);
    expect(max).toBeLessThan(3);
    expect(r.snaps).toBeLessThanOrEqual(1);
  });

  it('10 pièces : bonus retiré au décollage chez l’hôte comme chez l’invité, sans recalage de plus', () => {
    const mult = 1 + T.COIN_MAX * T.COIN_SPEED_PER_COIN;
    let gap = 0;
    let fastest = 0;
    const r = session(24, 50, (h, c) => {
      h.karts[1].coinSpeedMult = c.karts[0].coinSpeedMult = mult;
      if (!h.karts[1].gliding || !c.karts[0].gliding) return;
      gap = Math.max(gap, Math.abs(h.karts[1].position.y - c.karts[0].position.y));
      if (h.karts[1].boostTime <= 0 && h.karts[1].glideTime > 1) fastest = Math.max(fastest, h.karts[1].speed);
    });
    expect(r.client.karts[0].glideLandCount).toBeGreaterThan(0);
    expect(r.client.karts[0].glideLandCount).toBe(r.host.karts[1].glideLandCount);
    expect(fastest).toBeGreaterThan(0);
    expect(fastest).toBeLessThan(r.host.karts[1].vmax * 1.02);
    expect(gap).toBeLessThan(3);
    expect(r.snaps).toBeLessThanOrEqual(1);
  });

  it('un choc décidé par l’hôte ferme aussi le parachute chez l’invité', () => {
    let hit = -1;
    let step = 0;
    let closedAfter = -1;
    const r = session(24, 50, (h, c) => {
      step++;
      if (hit < 0 && h.karts[1].gliding && h.karts[1].glideTime > 0.8) {
        h.karts[1].applySpinout(0.8, 0.5);
        hit = step;
      } else if (hit > 0 && closedAfter < 0 && !c.karts[0].gliding) closedAfter = (step - hit) * T.FIXED_DT;
    });
    expect(hit).toBeGreaterThan(0);
    expect(closedAfter).toBeGreaterThanOrEqual(0);
    expect(closedAfter).toBeLessThan(0.25);
    expect(r.client.karts[0].glideFlight).toBe(false);
    expect(r.client.karts[0].lastGlideClose === 'hit' || r.client.karts[0].glideOpenCount > 1).toBe(true);
  });

  it('pièces en l’air : ramassées chez l’hôte et chez l’invité, même compteur', () => {
    const path: Vector3[] = [];
    simulateGlide(flat(), 0, {
      posture: (k) => {
        if (k.gliding && path.length < 3 && k.glideTime >= 0.4 * (path.length + 1)) path.push(k.position.clone().setY(k.position.y + 0.5));
        return 0;
      },
    });
    expect(path).toHaveLength(3);
    // rangées de 5 : la trajectoire de course n'est pas exactement celle de l'essai
    const make = (): TrackData => {
      const t = flat();
      t.airCoins = path.flatMap((p) => {
        const tan = t.project(p).tangent.clone();
        return [-4, -2, 0, 2, 4].map((l) => new Vector3(p.x - tan.z * l, p.y, p.z + tan.x * l));
      });
      return t;
    };
    let hostAir = 0;
    let clientAir = 0;
    let gap = 0;
    let maxGap = 0;
    const taken = (r: RaceManager): number => {
      const c = r.coins;
      let n = 0;
      for (let i = c.fixedCount - 15; i < c.fixedCount; i++) if (c.state[i] === COIN_NONE) n++;
      return n;
    };
    const r = session(24, 50, (h, c) => {
      hostAir = Math.max(hostAir, taken(h));
      clientAir = Math.max(clientAir, taken(c));
      gap = h.racers[1].coins === c.racers[0].coins ? 0 : gap + T.FIXED_DT;
      maxGap = Math.max(maxGap, gap);
    }, make);
    expect(r.client.coins.fixedCount).toBe(r.host.coins.fixedCount);
    expect(hostAir).toBeGreaterThan(0);
    expect(clientAir).toBe(hostAir);
    expect(maxGap).toBeLessThan(0.5);
    expect(r.host.racers[1].coins).toBeLessThanOrEqual(T.COIN_MAX);
  });
});
