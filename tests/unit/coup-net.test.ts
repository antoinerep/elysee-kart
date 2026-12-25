/** Coup d'État en ligne (docs/objets-2.md §8, critère 21) : l'hôte seul décide ; personne ne voit un kart traverser la carte. */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import { createBotBrain } from '../../src/ai/BotDriver';
import type { GameEvent } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import { getHazards } from '../../src/items/hazards';
import { createItemSystem } from '../../src/items/ItemSystem';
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
  return { host, hd, guests, events, press, run, wires, now: () => now };
}

/** Le siège `by` tombe dernier, puis appuie. */
function launch(w: ReturnType<typeof world>, by: 'host' | 'guest'): number {
  const seat = by === 'host' ? 0 : 2;
  const r = w.host.racers[seat];
  for (let i = 0; i < 60 && r.rank !== 6; i++) w.run(0.5, () => w.host.karts[seat].applySlow(0.2, 0.3));
  expect(r.rank).toBe(6);
  r.item = 'coupEtat';
  r.rouletteTime = 0;
  w.press[by] = true;
  w.run(0.15);
  w.press[by] = false;
  return seat;
}

describe('Coup d’État en ligne', () => {
  for (const [by, lag, drop] of [['host', 60, 0], ['guest', 60, 0], ['guest', 150, 0.05], ['host', 150, 0.05]] as const) {
    it(`lancé par ${by === 'host' ? 'l’hôte' : 'un invité'} (${lag} ms, ${drop * 100} % de pertes) : même échange chez tous, aucun kart ne traverse la carte`, () => {
      const w = world(lag, drop);
      w.run(5);
      // Le premier : l'invité A, pour qu'un kart piloté sur un poste distant soit renversé.
      for (let i = 0; i < 40 && w.host.racers[1].rank !== 1; i++) w.run(0.5, () => w.host.karts.forEach((o, k) => k !== 1 && o.applySlow(0.2, 0.5)));
      const seat = launch(w, by);
      const views = [{ race: w.host, id: (s: number) => s, ev: w.events }, ...w.guests.map((g) => ({ race: g.race, id: g.local, ev: g.events }))];
      const alerted = views.map(() => false);
      const cuts0 = views.map((v) => v.race.karts.map((k) => k.swapCount));
      let done: GameEvent | undefined;
      let worst = 0;
      w.run(9, () => {
        views.forEach((v, n) => {
          if (getHazards(v.race.track)?.coup?.phase !== 'idle') alerted[n] = true;
          // Une image ne montre jamais un kart entre deux places : le tracé d'un pas (prev → position) reste court.
          for (const k of v.race.karts) worst = Math.max(worst, k.prevPosition.distanceTo(k.position));
        });
        done ??= w.events.find((e) => e.type === 'coup' && e.count === 1);
      });
      expect(done).toBeDefined();
      expect(done!.racerId).toBe(seat);
      expect(alerted).toEqual([true, true, true]);
      expect(worst).toBeLessThan(4);
      for (const [n, v] of views.entries()) {
        const e = v.ev.filter((x) => x.type === 'coup' && x.count === 1);
        expect(e, `poste ${n}`).toHaveLength(1);
        expect(e[0].racerId).toBe(v.id(done!.racerId));
        expect(e[0].targetId).toBe(v.id(done!.targetId!));
        expect(getHazards(v.race.track)?.coup?.phase).toBe('idle');
        // La caméra a été prévenue pour chacun des deux.
        for (const s of [done!.racerId, done!.targetId!]) expect(v.race.karts[v.id(s)].swapCount, `poste ${n}, kart ${s}`).toBeGreaterThan(cuts0[n][v.id(s)]);
        for (let s = 0; s < CHARS.length; s++) {
          const a = v.race.karts[v.id(s)];
          const b = w.host.karts[s];
          expect(a.position.distanceTo(b.position), `poste ${n}, kart ${s}`).toBeLessThan(20);
          expect(v.race.racers[v.id(s)].lap).toBe(w.host.racers[s].lap);
        }
      }
      // Personne n'est pris pour un absent.
      expect(w.events.some((e) => e.label?.includes('bot'))).toBe(false);
    }, 120_000);
  }
});
