/** Révolution en ligne (protocole 23) : l'hôte seul décide ; annonce et cages identiques chez tous ; départ, retour et pause pendant une cage. */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import { createBotBrain } from '../../src/ai/BotDriver';
import type { GameEvent } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import { getHazards } from '../../src/items/hazards';
import { createItemSystem } from '../../src/items/ItemSystem';
import type { RevolutionSystem } from '../../src/items/revolution';
import { SUITCASE_CAGED, SUITCASE_WARN } from '../../src/items/suitcase';
import * as T from '../../src/physics/tuning';
import { ClientRaceDriver, HostRaceDriver, type NetLink } from '../../src/net/NetRace';
import { TRACK_REGISTRY } from '../../src/track/registry';
import { gi } from './helpers/glideTrack';

const DT = T.FIXED_DT;
const CHARS = ['philippe', 'bardella', 'attal', 'melenchon', 'macron', 'merkel'];

/** Un hôte (siège 0) et deux invités (sièges 1 et 2), trois bots ; `lag` ms à l'aller comme au retour. */
function world(lag: number, drop = 0) {
  const mk = (seats: string[]): RaceManager =>
    new RaceManager(new Scene(), TRACK_REGISTRY.find((e) => e.meta.id === 'berlin')!.create!(), { playerCharacterId: seats[0], coPlayerCharacterIds: seats.slice(1), difficulty: '150cc', bots: 0, seed: 3, skipCountdown: true }, { createItemSystem });
  const host = mk(CHARS);
  let now = 0;
  let sent = 0;
  const wires = ['A', 'B'].map((id) => ({ id, up: [] as [number, ArrayBuffer][], down: [] as [number, ArrayBuffer | object][], on: true }));
  const down: NetLink = {
    sendFast: (p, b, len) => {
      if (drop && ++sent % Math.round(1 / drop) === 0) return;
      for (const w of wires) if (w.on && (p === null || p === w.id)) w.down.push([now + lag, b.slice(0, len)]);
    },
    sendJson: (p, m) => {
      for (const w of wires) if (w.on && (p === null || p === w.id)) w.down.push([now + lag, JSON.parse(JSON.stringify(m)) as object]);
    },
    rtt: () => 2 * lag,
    now: () => now,
  };
  const seats = CHARS.map((c, i) => ({ peerId: i === 1 ? 'A' : i === 2 ? 'B' : i === 0 ? null : `bot${i}`, name: c }));
  const hd = new HostRaceDriver(host, seats, down, 0, createBotBrain);
  for (let i = 3; i < CHARS.length; i++) hd.peerLeft(`bot${i}`, true);
  const guests = wires.map((w, g) => {
    const seat = g + 1;
    const order = CHARS.slice();
    [order[0], order[seat]] = [order[seat], order[0]];
    const race = mk(order);
    const cd = new ClientRaceDriver(race, [seat], { sendFast: (_p, b, len) => void (w.on && w.up.push([now + lag, b.slice(0, len)])), sendJson: () => {}, rtt: () => 2 * lag, now: () => now }, 0);
    cd.applyPoses(host.karts.map((k) => [k.position.x, k.position.y, k.position.z, k.yaw]));
    const events: GameEvent[] = [];
    return { w, seat, race, cd, events, local: (globalSeat: number): number => race.racers.findIndex((r) => r.character.id === CHARS[globalSeat]) };
  });
  const events: GameEvent[] = [];
  const drive = (r: RaceManager): number => {
    const k = r.karts[0];
    let e = Math.atan2(k.trackTangent.x, k.trackTangent.z) - k.yaw;
    e -= Math.round(e / (2 * Math.PI)) * 2 * Math.PI;
    return Math.max(-1, Math.min(1, -2.5 * e - 0.08 * k.lateral));
  };
  const press = { host: false, guest: false };
  const run = (seconds: number, each?: () => void): void => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      now += DT * 1000;
      for (const g of guests) g.cd.step(DT, gi({ steer: drive(g.race), useItem: g.seat === 2 && press.guest }), null);
      for (const g of guests) while (g.w.up.length && g.w.up[0][0] <= now) hd.onInput(g.w.id, g.w.up.shift()![1]);
      hd.step(DT, gi({ steer: drive(host), useItem: press.host }), null);
      host.drainEvents((e) => {
        events.push({ ...e });
        hd.onRaceEvent(e);
      });
      for (const g of guests) {
        while (g.w.down.length && g.w.down[0][0] <= now) {
          const m = g.w.down.shift()![1];
          if (!g.w.on) continue;
          if (m instanceof ArrayBuffer) g.cd.onSnapshot(m);
          else g.cd.onJson(m);
        }
        g.race.drainEvents((e) => void g.events.push({ ...e }));
      }
      each?.();
    }
  };
  /** Rangs imposés chez l'hôte juste avant l'appui : le siège 1 (invité A) est toujours visé. */
  const top = (order: number[]): void => order.forEach((seat, i) => void (host.racers[seat].rank = i + 1));
  return { host, hd, guests, events, press, run, top, wires, now: () => now };
}

/** L'appui a lieu quand le siège 1 est dans le premier tiers (2 sur 6), le lanceur derrière. */
function launch(w: ReturnType<typeof world>, by: 'host' | 'guest'): void {
  const seat = by === 'host' ? 0 : 2;
  // Le lanceur est ramené derrière tout le monde : les rangs suivent la progression.
  const k = w.host.karts;
  const lead = Math.max(...w.host.racers.map((r) => r.progress));
  expect(lead).toBeGreaterThan(0);
  expect(k[1].cageReady).toBe(true);
  w.host.racers[seat].item = 'revolution';
  const targets = (w.host.items as unknown as { revolution: RevolutionSystem }).revolution;
  // Sans dépendre de l'issue du départ : les places du moment de l'appui sont imposées au choix des cibles.
  const real = targets.targets.bind(targets);
  targets.targets = (i: number) => {
    const rank = w.host.racers.map((r) => r.rank);
    w.top(by === 'host' ? [1, 2, 3, 4, 5, 0] : [1, 0, 3, 4, 5, 2]);
    const n = real(i);
    w.host.racers.forEach((r, j) => void (r.rank = rank[j]));
    return n;
  };
  w.press[by] = true;
  w.run(0.15);
  w.press[by] = false;
}

describe('Révolution en ligne', () => {
  for (const [by, lag, drop] of [['host', 60, 0], ['guest', 60, 0], ['guest', 150, 0.05]] as const) {
    it(`lancée par ${by === 'host' ? 'l’hôte' : 'un invité'} (${lag} ms, ${drop * 100} % de pertes) : annonce, cages et durée identiques chez tous`, () => {
      const w = world(lag, drop);
      w.run(6);
      const views = [{ race: w.host, id: (s: number) => s, ev: w.events }, ...w.guests.map((g) => ({ race: g.race, id: g.local, ev: g.events }))];
      const two = by === 'host' ? [1, 2] : [1, 0];
      const time = views.map(() => [0, 0]);
      const warn = views.map(() => [0, 0]);
      const start = views.map(() => [-1, -1]);
      let t = 0;
      let jump = 0;
      const mine = w.guests[0].race.karts[0];
      const prev = mine.position.clone();
      const look = (): void => {
        t += DT;
        views.forEach((v, i) =>
          two.forEach((seat, j) => {
            const c = getHazards(v.race.track)!.suitcase![v.id(seat)];
            if (c === SUITCASE_WARN) warn[i][j] += DT;
            if (c === SUITCASE_CAGED) {
              time[i][j] += DT;
              if (start[i][j] < 0) start[i][j] = t;
            }
          }),
        );
        jump = Math.max(jump, mine.position.distanceTo(prev) - Math.abs(mine.speed) * DT);
        prev.copy(mine.position);
      };
      launch(w, by);
      prev.copy(mine.position);
      w.run(6.5, look);
      const n = w.events.find((e) => e.type === 'itemUse' && e.power === 'revolution');
      expect(n?.count).toBe(2);
      views.forEach((v, i) => {
        two.forEach((_, j) => {
          expect(Math.abs(time[i][j] - 3), `poste ${i}, kart ${j}`).toBeLessThan(0.2);
          expect(warn[i][j], `annonce, poste ${i}`).toBeGreaterThan(1.2 - 0.15 - (2 * lag) / 1000 - 0.15);
          expect(Math.abs(start[i][j] - start[0][j]), `début, poste ${i}`).toBeLessThan((2 * lag) / 1000 + 0.15);
        });
        const told = v.ev.filter((e) => e.type === 'cage' && e.count === 2);
        expect(told.map((e) => [e.racerId, e.targetId])).toEqual(expect.arrayContaining([[v.id(1), v.id(by === 'host' ? 0 : 2)]]));
        expect(v.ev.filter((e) => e.type === 'cage' && e.count === 1)).toHaveLength(2);
        expect(v.ev.filter((e) => e.type === 'itemUse' && e.power === 'revolution')).toHaveLength(1);
      });
      expect(jump).toBeLessThan(1);
      const g = w.guests[0];
      expect(g.race.karts[0].position.distanceTo(w.host.karts[1].position)).toBeLessThan(8);
    }, 60_000);
  }

  it('l’invité visé qui lève son bouclier pendant l’annonce reste libre, chez lui comme chez l’hôte', () => {
    const w = world(60);
    w.run(6);
    const g = w.guests[1]; // siège 2, le seul dont ce test tient la touche Objet
    launch(w, 'host');
    w.host.racers[2].item = 'bouclier';
    w.run(0.3);
    w.press.guest = true;
    w.run(0.1);
    w.press.guest = false;
    let caged = 0;
    w.run(3, () => (caged += g.race.karts[0].cageTime > 0 ? 1 : 0));
    expect(w.host.karts[2].cageCount).toBe(0);
    expect(caged).toBe(0);
    expect(w.host.karts[1].cageCount).toBe(1);
  }, 60_000);

  it('l’invité part pendant sa cage : le bot garde la cage, repart, et l’invité revenu retrouve son kart', () => {
    const w = world(40);
    w.run(6);
    launch(w, 'host');
    w.run(2);
    const k = w.host.karts[1];
    const left = k.cageTime;
    expect(left).toBeGreaterThan(1);
    w.wires[0].on = false;
    w.guests[0].w.down.length = w.guests[0].w.up.length = 0;
    expect(w.hd.peerLeft('A')).toBe(1);
    expect(w.hd.isBot(1)).toBe(true);
    expect(k.cageTime).toBeCloseTo(left, 5);
    w.run(1);
    expect(k.cageTime).toBeCloseTo(left - 1, 1);
    // Retour pendant la cage.
    expect(w.hd.peerBack('A')).toBe('back');
    w.wires[0].on = true;
    let seen = 0;
    w.run(4, () => (seen = Math.max(seen, w.guests[0].race.karts[0].cageTime)));
    expect(k.cageCount).toBe(1);
    expect(seen).toBeGreaterThan(0.1);
    expect(seen).toBeLessThan(left - 0.8);
    expect(w.guests[0].race.karts[0].cageTime).toBe(0);
    expect(w.guests[0].race.karts[0].position.distanceTo(k.position)).toBeLessThan(8);
    // Parti pour de bon juste après une autre cage : le bot attend, puis roule.
    (w.host.items as unknown as { suitcase: { fx: { cooldown: number }[]; cage(i: number, d: number, n: number): boolean } }).suitcase.fx[1].cooldown = 0;
    expect((w.host.items as unknown as { suitcase: { cage(i: number, d: number, n: number): boolean } }).suitcase.cage(1, 3, 0)).toBe(true);
    w.run(1);
    w.wires[0].on = false;
    w.hd.peerLeft('A', true);
    w.run(2.2);
    expect(k.cageTime).toBe(0);
    const from = w.host.racers[1].progress;
    w.run(8);
    expect(w.host.racers[1].progress).toBeGreaterThan(from + 60);
  }, 60_000);

  it('pause pendant la cage : le compte à rebours gèle chez tous et reprend là où il était', () => {
    const w = world(50);
    w.run(6);
    launch(w, 'host');
    w.run(2);
    const g = w.guests[0].race.karts[0];
    const [a, b] = [w.host.karts[1].cageTime, g.cageTime];
    expect(a).toBeGreaterThan(1);
    expect(b).toBeGreaterThan(1);
    // Pause commune : plus aucun pas nulle part, mais l'heure réelle et les derniers paquets avancent.
    const all = [w.hd, ...w.guests.map((x) => x.cd)];
    for (const d of all) d.freeze.freeze(w.now());
    w.run(5);
    expect(w.host.karts[1].cageTime).toBe(a);
    expect(g.cageTime).toBe(b);
    for (const d of all) d.freeze.release(w.now());
    let [h, c] = [0, 0];
    w.run(4, () => {
      h += w.host.karts[1].cageTime > 0 ? DT : 0;
      c += g.cageTime > 0 ? DT : 0;
    });
    expect(Math.abs(h - a)).toBeLessThan(0.05);
    expect(Math.abs(c - b)).toBeLessThan(0.2);
    expect([w.host.karts[1].cageCount, w.host.karts[1].cageTime, g.cageTime]).toEqual([1, 0, 0]);
  }, 60_000);
});
