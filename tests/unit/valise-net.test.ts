/** Grosse Valise en ligne (protocole 22) : l'hôte tire, l'invité joue le même résultat, au même moment, chez tous. */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import { RaceManager } from '../../src/core/RaceManager';
import { getHazards } from '../../src/items/hazards';
import { createItemSystem } from '../../src/items/ItemSystem';
import { SUITCASE_CAGED, SUITCASE_CASH, SUITCASE_LOSE, SUITCASE_WIN } from '../../src/items/suitcase';
import * as T from '../../src/physics/tuning';
import { ClientRaceDriver, HostRaceDriver, type NetLink } from '../../src/net/NetRace';
import { createSnapshot, decodeSnapshot, encodeSnapshot } from '../../src/net/protocol';
import { TRACK_REGISTRY } from '../../src/track/registry';
import { gi } from './helpers/glideTrack';

interface Seen {
  cage: number;
  boost: number;
  first: number;
  last: number;
  codes: Set<number>;
}
const blank = (): Seen => ({ cage: 0, boost: 0, first: -1, last: -1, codes: new Set() });

/** Hôte (siège 0), invité (siège 1). `who` ouvre une Valise dont le tirage est imposé chez l'hôte ; `drop` : part d'instantanés perdus. */
function play(who: 'host' | 'guest', win: boolean, lag: number, drop = 0, deny = false) {
  const chars = ['philippe', 'bardella'];
  const mk = (list: string[]): RaceManager =>
    new RaceManager(new Scene(), TRACK_REGISTRY.find((e) => e.meta.id === 'berlin')!.create!(), { playerCharacterId: list[0], coPlayerCharacterIds: list.slice(1), difficulty: '150cc', bots: 0, seed: 3 }, { createItemSystem });
  const host = mk(chars);
  const client = mk([chars[1], chars[0]]);
  (host.items as unknown as { suitcase: { rng: () => number } }).suitcase.rng = () => (win ? 0 : 0.999);
  let now = 0;
  let sent = 0;
  const up: [number, ArrayBuffer][] = [];
  const down: [number, ArrayBuffer][] = [];
  const link = (q: [number, ArrayBuffer][], lossy: boolean): NetLink => ({
    sendFast: (_p, b, len) => {
      if (lossy && drop && ++sent % Math.round(1 / drop) === 0) return;
      q.push([now + lag, b.slice(0, len)]);
    },
    sendJson: () => {}, rtt: () => 2 * lag, now: () => now,
  });
  const hd = new HostRaceDriver(host, [{ peerId: null, name: 'H' }, { peerId: 'B', name: 'B' }], link(down, true), 0, undefined);
  const cd = new ClientRaceDriver(client, [1], link(up, false), 0);
  cd.applyPoses(host.karts.map((k) => [k.position.x, k.position.y, k.position.z, k.yaw]));
  const drive = (r: RaceManager): number => {
    const k = r.karts[0];
    let e = Math.atan2(k.trackTangent.x, k.trackTangent.z) - k.yaw;
    e -= Math.round(e / (2 * Math.PI)) * 2 * Math.PI;
    return Math.max(-1, Math.min(1, -2.5 * e - 0.08 * k.lateral));
  };
  const h = blank();
  const c = blank();
  const hi = who === 'host' ? 0 : 1;
  const ci = who === 'host' ? 1 : 0;
  const note = (s: Seen, r: RaceManager, i: number, t: number): void => {
    const k = r.karts[i];
    if (k.cageTime > 0) {
      s.cage += T.FIXED_DT;
      if (s.first < 0) s.first = t;
      s.last = t;
    }
    if (k.boostTime > 0 && t > 1.6) s.boost += T.FIXED_DT;
    s.codes.add(getHazards(r.track)?.suitcase?.[i] ?? 0);
  };
  let jump = 0;
  /** Jusqu'à 0,6 s après le résultat : ensuite, à 49 m/s, ce pilote de test peut frôler un mur chez l'un et pas chez l'autre. */
  let startJump = 0;
  const prev = client.karts[0].position.clone();
  for (let i = 0; i < 18 / T.FIXED_DT; i++) {
    now += T.FIXED_DT * 1000;
    const t = i * T.FIXED_DT - 9;
    if (Math.abs(t) < T.FIXED_DT / 2) host.racers[hi].item = 'valise';
    if (deny && t > 0.99 && t < 1.3) host.racers[hi].item = null;
    const press = t > 1 && t < 1.15;
    cd.step(T.FIXED_DT, gi({ steer: drive(client), useItem: who === 'guest' && press }), null);
    while (up.length && up[0][0] <= now) hd.onInput('B', up.shift()![1]);
    hd.step(T.FIXED_DT, gi({ steer: drive(host), useItem: who === 'host' && press }), null);
    while (down.length && down[0][0] <= now) cd.onSnapshot(down.shift()![1]);
    note(h, host, hi, t);
    note(c, client, ci, t);
    if (t > 0) jump = Math.max(jump, client.karts[0].position.distanceTo(prev) - Math.abs(client.karts[0].speed) * T.FIXED_DT);
    if (t < 2.2) startJump = jump;
    prev.copy(client.karts[0].position);
  }
  return { h, c, jump, startJump, snaps: cd.debug.snaps, gap: host.karts[hi].position.distanceTo(client.karts[ci].position) };
}

describe('Grosse Valise en ligne', () => {
  it('instantané : état, temps restant et durée de la cage, sans gêner figure, trêve ni vol plané', () => {
    const s = createSnapshot(3);
    s.kartCount = 3;
    Object.assign(s.karts[0], { suitcase: SUITCASE_CAGED, cageTime: 3.24, cageTotal: 5, trickKind: 4, truce: true, glideRamp: 2 });
    Object.assign(s.karts[1], { suitcase: SUITCASE_LOSE, suitcaseSure: true, glideTime: 1.5, glideRamp: 7, trickKind: 3 });
    const buf = new ArrayBuffer(2048);
    const len = encodeSnapshot(buf, s, 0, 0, 0);
    const d = createSnapshot(3);
    expect(decodeSnapshot(buf.slice(0, len), d, 0, 0, 0)).toBeTruthy();
    expect(d.karts[0]).toMatchObject({ suitcase: SUITCASE_CAGED, suitcaseSure: false, trickKind: 4, truce: true, glideRamp: -1, glideTime: 0 });
    expect(d.karts[0].cageTime).toBeCloseTo(3.24, 2);
    expect(d.karts[0].cageTotal).toBeCloseTo(5, 2);
    expect(d.karts[1]).toMatchObject({ suitcase: SUITCASE_LOSE, suitcaseSure: true, trickKind: 3, truce: false, glideRamp: 7, cageTime: 0 });
    expect(d.karts[1].glideTime).toBeCloseTo(1.5, 2);
    expect(d.karts[2].suitcase).toBe(0);
  });

  for (const [lag, drop] of [[30, 0], [90, 0], [150, 0], [60, 0.2]] as const) {
    it(`invité en cage (${lag} ms, ${drop * 100} % de pertes) : même début, même durée, sans à-coup`, () => {
      const r = play('guest', false, lag, drop);
      expect(r.h.cage).toBeCloseTo(5, 1);
      expect(Math.abs(r.c.cage - r.h.cage)).toBeLessThan(0.2);
      expect(Math.abs(r.c.first - r.h.first)).toBeLessThan(lag / 500 + 0.1);
      expect(r.c.codes.has(SUITCASE_CAGED)).toBe(true);
      expect(r.jump).toBeLessThan(1);
      expect(r.snaps).toBeLessThanOrEqual(1);
      expect(r.gap).toBeLessThan(8);
    });

    it(`invité gagnant (${lag} ms, ${drop * 100} % de pertes) : même boost, pas de cage`, () => {
      const r = play('guest', true, lag, drop);
      expect(r.h.boost).toBeGreaterThan(4.8);
      expect(Math.abs(r.c.boost - r.h.boost)).toBeLessThan(0.2);
      expect(r.c.cage).toBe(0);
      expect(r.c.codes.has(SUITCASE_CASH)).toBe(true);
      expect(r.startJump).toBeLessThan(1);
      expect(r.snaps).toBeLessThanOrEqual(1);
    });
  }

  it('Valise de l’hôte vue par l’invité : suspense, cage ou billets', () => {
    const lost = play('host', false, 60).c;
    expect(lost.codes.has(SUITCASE_LOSE)).toBe(true);
    expect(Math.abs(lost.cage - 5)).toBeLessThan(0.2);
    const won = play('host', true, 60).c;
    expect(won.codes.has(SUITCASE_WIN)).toBe(true);
    expect(won.codes.has(SUITCASE_CASH)).toBe(true);
    expect(won.cage).toBe(0);
  });

  it('objet perdu chez l’hôte : le suspense prédit s’efface, rien ne se passe', () => {
    const r = play('guest', false, 60, 0, true);
    expect(r.h.codes.size).toBe(1);
    expect(r.c.cage).toBe(0);
    expect(r.c.codes.has(SUITCASE_CASH)).toBe(false);
  });
});
