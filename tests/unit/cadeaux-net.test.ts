/** Fusée et étoile en ligne : l'hôte décide, l'invité prédit sans à-coup (deux bits libres de l'instantané, protocole inchangé). */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import type { ItemKind } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import { createItemSystem } from '../../src/items/ItemSystem';
import * as I from '../../src/items/itemTuning';
import { NET_PROTOCOL_VERSION } from '../../src/physics/tuning';
import { ClientRaceDriver, HostRaceDriver, type NetLink } from '../../src/net/NetRace';
import { createSnapshot, decodeSnapshot, encodeSnapshot, F_ROCKET, F_STAR, ITEM_CODES } from '../../src/net/protocol';
import * as T from '../../src/physics/tuning';
import { TRACK_REGISTRY } from '../../src/track/registry';
import { gi } from './helpers/glideTrack';

interface Probe {
  t: number;
  host: RaceManager;
  client: RaceManager;
  /** Écart de position du kart invité entre deux pas, au-delà de sa vitesse (m). */
  jump: number;
}

/** Hôte H (siège 0) et invité B (siège 1) sur Berlin ; `who` reçoit `item` puis appuie. */
function session(who: 'host' | 'guest', item: ItemKind, lag: number, seconds: number, each: (p: Probe) => void, deny = false): { snaps: number; client: RaceManager; host: RaceManager } {
  const chars = ['philippe', 'bardella'];
  const mk = (list: string[]): RaceManager =>
    new RaceManager(new Scene(), TRACK_REGISTRY.find((e) => e.meta.id === 'berlin')!.create!(), { playerCharacterId: list[0], coPlayerCharacterIds: list.slice(1), difficulty: '150cc', bots: 0, seed: 3 }, { createItemSystem });
  const host = mk(chars);
  const client = mk([chars[1], chars[0]]);
  let now = 0;
  const up: [number, ArrayBuffer][] = [];
  const down: [number, ArrayBuffer][] = [];
  const link = (q: [number, ArrayBuffer][]): NetLink => ({ sendFast: (_p, b, len) => void q.push([now + lag, b.slice(0, len)]), sendJson: () => {}, rtt: () => 2 * lag, now: () => now });
  const hd = new HostRaceDriver(host, [{ peerId: null, name: 'H' }, { peerId: 'B', name: 'B' }], link(down), 0, undefined);
  const cd = new ClientRaceDriver(client, [1], link(up), 0);
  cd.applyPoses(host.karts.map((k) => [k.position.x, k.position.y, k.position.z, k.yaw]));
  const drive = (r: RaceManager): number => {
    const k = r.karts[0];
    let e = Math.atan2(k.trackTangent.x, k.trackTangent.z) - k.yaw;
    e -= Math.round(e / (2 * Math.PI)) * 2 * Math.PI;
    return Math.max(-1, Math.min(1, -2.5 * e - 0.08 * k.lateral));
  };
  const GIVE = 9;
  const n = Math.round(seconds / T.FIXED_DT);
  const prev = client.karts[0].position.clone();
  for (let i = 0; i < n; i++) {
    now += T.FIXED_DT * 1000;
    const t = i * T.FIXED_DT;
    const target = who === 'host' ? host.racers[0] : host.racers[1];
    if (Math.abs(t - GIVE) < T.FIXED_DT / 2) target.item = item;
    if (deny && t > GIVE + 0.99 && t < GIVE + 1.3) target.item = null; // l'hôte a volé l'objet entre-temps
    const press = t > GIVE + 1 && t < GIVE + 1.15;
    cd.step(T.FIXED_DT, gi({ steer: drive(client), useItem: who === 'guest' && press }), null);
    while (up.length && up[0][0] <= now) hd.onInput('B', up.shift()![1]);
    hd.step(T.FIXED_DT, gi({ steer: drive(host), useItem: who === 'host' && press }), null);
    while (down.length && down[0][0] <= now) cd.onSnapshot(down.shift()![1]);
    const jump = client.karts[0].position.distanceTo(prev) - Math.abs(client.karts[0].speed) * T.FIXED_DT;
    prev.copy(client.karts[0].position);
    each({ t: t - GIVE - 1, host, client, jump });
  }
  return { snaps: cd.debug.snaps, host, client };
}

describe('fusée et étoile en ligne', () => {
  it('instantané inchangé : deux derniers bits libres, codes d’objets ajoutés en fin de liste', () => {
    expect(NET_PROTOCOL_VERSION).toBe(36);
    expect(ITEM_CODES.slice(-7)).toEqual(['fusee', 'etoile', 'valise', 'revolution', 'coupEtat', 'trahison', 'fusion']);
    const s = createSnapshot(2);
    s.kartCount = 2;
    s.karts[0].flags = F_ROCKET;
    s.karts[1].flags = F_STAR | 1;
    const buf = new ArrayBuffer(2048);
    const len = encodeSnapshot(buf, s, 0, 0, 0);
    const d = createSnapshot(2);
    expect(decodeSnapshot(buf.slice(0, len), d, 0, 0, 0)).toBeTruthy();
    expect(d.karts[0].flags).toBe(F_ROCKET);
    expect(d.karts[1].flags).toBe(F_STAR | 1);
  });

  for (const lag of [30, 90]) {
    it(`invité en fusée (${lag} ms) : départ immédiat, fin ensemble, jamais de téléportation`, () => {
      let first = -1;
      let hostEnd = -1;
      let guestEnd = -1;
      let jump = 0;
      let starts = 0;
      let was = false;
      const r = session('guest', 'fusee', lag, 18, ({ t, host, client, jump: j }) => {
        const c = client.karts[0].rocketTime > 0;
        if (c && !was) starts++;
        if (!c && was) guestEnd = t;
        was = c;
        if (c && first < 0) first = t;
        if (host.karts[1].rocketTime > 0) hostEnd = t;
        if (t > 0) jump = Math.max(jump, j);
      });
      expect(first).toBeGreaterThanOrEqual(0);
      expect(first).toBeLessThan(0.06);
      expect(starts).toBe(1);
      expect(Math.abs(hostEnd - guestEnd)).toBeLessThan(0.05 + (2 * lag) / 1000 + 0.15);
      expect(jump).toBeLessThan(1);
      expect(r.snaps).toBeLessThanOrEqual(1);
      expect(r.host.karts[1].position.distanceTo(r.client.karts[0].position)).toBeLessThan(8);
    });
  }

  it('étoile de l’invité : immédiate, même durée que chez l’hôte', () => {
    let g = 0;
    let h = 0;
    let first = -1;
    const r = session('guest', 'etoile', 60, 18, ({ t, host, client }) => {
      if (client.karts[0].starTime > 0) {
        g += T.FIXED_DT;
        if (first < 0) first = t;
      }
      if (host.karts[1].starTime > 0) h += T.FIXED_DT;
    });
    expect(first).toBeLessThan(0.06);
    expect(h).toBeCloseTo(I.ETOILE_TIME, 1);
    expect(Math.abs(g - h)).toBeLessThan(0.3);
    expect(r.snaps).toBeLessThanOrEqual(1);
  });

  it('objet perdu chez l’hôte : la fusée prédite s’arrête vite chez l’invité', () => {
    let on = 0;
    const r = session('guest', 'fusee', 60, 14, ({ client }) => {
      if (client.karts[0].rocketTime > 0) on += T.FIXED_DT;
    }, true);
    expect(on).toBeLessThan(0.35);
    expect(r.client.karts[0].rocketTime).toBe(0);
  });

  it('fusée puis étoile de l’hôte : visibles chez l’invité pendant toute leur durée', () => {
    for (const item of ['fusee', 'etoile'] as ItemKind[]) {
      let seen = 0;
      let real = 0;
      session('host', item, 60, 18, ({ host, client }) => {
        const f = item === 'fusee' ? 'rocketTime' : 'starTime';
        if (host.karts[0][f] > 0) real += T.FIXED_DT;
        if (client.karts[1][f] > 0) seen += T.FIXED_DT;
      });
      expect(real).toBeGreaterThan(2);
      expect(Math.abs(seen - real), item).toBeLessThan(0.2);
    }
  });
});
