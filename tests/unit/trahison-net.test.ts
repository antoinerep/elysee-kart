/** Veste Retournée en ligne (docs/objets-2.md §8, critère 21) : l'hôte seul décide ; tous voient les mêmes camps et le même score. */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import { createBotBrain } from '../../src/ai/BotDriver';
import type { GameEvent, TeamId } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import { otherTeam, TEAM_IDS, teamScore, turncoatBot } from '../../src/core/teams';
import { createItemSystem } from '../../src/items/ItemSystem';
import * as T from '../../src/physics/tuning';
import { ClientRaceDriver, HostRaceDriver, type NetLink } from '../../src/net/NetRace';
import { TRACK_REGISTRY } from '../../src/track/registry';
import { gi } from './helpers/glideTrack';

const DT = T.FIXED_DT;
const HUMANS = ['philippe', 'merkel', 'attal'];
const BOTS = ['melenchon', 'bardella', 'macron', 'royal', 'chirac'];
const TEAMS: readonly TeamId[] = ['gauche', 'gauche', 'droite', 'gauche', 'droite', 'gauche', 'droite', 'droite'];

/** Un hôte (siège 0), deux invités (sièges 1 et 2), cinq vrais bots ; `lag` ms à l'aller comme au retour, `drop` : part des paquets rapides perdus. */
function world(lag: number, drop = 0) {
  const mk = (order: readonly number[]): RaceManager =>
    new RaceManager(
      new Scene(),
      TRACK_REGISTRY.find((e) => e.meta.id === 'berlin')!.create!(),
      { playerCharacterId: HUMANS[order[0]], coPlayerCharacterIds: order.slice(1, 3).map((g) => HUMANS[g]), opponentIds: BOTS, fixedTeams: order.map((g) => TEAMS[g]), difficulty: '150cc', seed: 3, laps: 2, skipCountdown: true },
      { createItemSystem, createBotBrain },
    );
  const host = mk([0, 1, 2, 3, 4, 5, 6, 7]);
  let now = 0;
  let sent = 0;
  const wires = ['A', 'B'].map((id) => ({ id, up: [] as [number, ArrayBuffer][], down: [] as [number, ArrayBuffer | object][], on: true }));
  const lost = (): boolean => drop > 0 && ++sent % Math.round(1 / drop) === 0;
  const down: NetLink = {
    sendFast: (p, b, len) => {
      if (lost()) return;
      for (const w of wires) if (w.on && (p === null || p === w.id)) w.down.push([now + lag, b.slice(0, len)]);
    },
    sendJson: (p, m) => {
      for (const w of wires) if (w.on && (p === null || p === w.id)) w.down.push([now + lag, JSON.parse(JSON.stringify(m)) as object]);
    },
    rtt: () => 2 * lag,
    now: () => now,
  };
  const hd = new HostRaceDriver(host, HUMANS.map((name, i) => ({ peerId: i === 0 ? null : wires[i - 1].id, name })), down, 0, createBotBrain);
  const guests = wires.map((w, g) => {
    const order = [0, 1, 2, 3, 4, 5, 6, 7];
    [order[0], order[g + 1]] = [order[g + 1], order[0]];
    const race = mk(order);
    const cd = new ClientRaceDriver(race, [g + 1], { sendFast: (_p, b, len) => void (w.on && !lost() && w.up.push([now + lag, b.slice(0, len)])), sendJson: () => {}, rtt: () => 2 * lag, now: () => now }, 0);
    cd.applyPoses(host.karts.map((k) => [k.position.x, k.position.y, k.position.z, k.yaw]));
    return { w, seat: g + 1, race, cd, events: [] as GameEvent[] };
  });
  const press = { host: false, guest: false };
  const steer = (r: RaceManager): number => {
    const k = r.karts[0];
    const e = Math.atan2(k.trackTangent.x, k.trackTangent.z) - k.yaw;
    return Math.max(-1, Math.min(1, -2.5 * Math.atan2(Math.sin(e), Math.cos(e)) - 0.08 * k.lateral));
  };
  const run = (seconds: number, each?: () => void): void => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      now += DT * 1000;
      for (const g of guests) g.cd.step(DT, gi({ steer: steer(g.race), useItem: g.seat === 2 && press.guest }), null);
      for (const g of guests) while (g.w.up.length && g.w.up[0][0] <= now) hd.onInput(g.w.id, g.w.up.shift()![1]);
      hd.step(DT, gi({ steer: steer(host), useItem: press.host }), null);
      host.drainEvents((e) => hd.onRaceEvent(e));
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
  /** Camps par numéro commun, vus de l'hôte puis de chaque invité (concurrent et kart). */
  const seen = (r: RaceManager, toLocal: (g: number) => number): string => HOSTS.map((g) => `${r.racers[toLocal(g)].team}/${r.karts[toLocal(g)].team}`).join(' ');
  const views = (): string[] => [seen(host, (g) => g), ...guests.map((x) => seen(x.race, (g) => x.cd.toGlobal.indexOf(g)))];
  return { host, hd, guests, press, run, views, wires };
}
const HOSTS = [0, 1, 2, 3, 4, 5, 6, 7];

/** L'humain du siège `seat` a l'objet en main et appuie. */
function turn(w: ReturnType<typeof world>, seat: 0 | 2): { bot: number; team: TeamId } {
  const r = w.host.racers[seat];
  r.item = 'trahison';
  r.rouletteTime = 0;
  w.run(0.5);
  const from = r.team!;
  let bot = -1;
  const key = seat === 0 ? 'host' : 'guest';
  const guess = (): void => {
    if (r.team === from) bot = turncoatBot(w.host.racers, seat);
  };
  guess();
  w.press[key] = true;
  w.run(0.6, guess);
  w.press[key] = false;
  expect(r.team).toBe(otherTeam(from));
  expect(w.host.racers[bot].team).toBe(from);
  return { bot, team: r.team! };
}

describe('Veste Retournée en ligne', () => {
  for (const [lag, drop] of [[0, 0], [150, 0.05]] as const) {
    for (const seat of [0, 2] as const) {
      it(`${lag} ms, ${drop * 100} % de pertes, lancée par ${seat ? 'un invité' : 'l’hôte'} : mêmes camps et même score final partout`, () => {
        const w = world(lag, drop);
        w.run(4);
        expect(new Set(w.views()).size).toBe(1);
        const { bot, team } = turn(w, seat);
        w.run(1);
        expect(new Set(w.views()).size).toBe(1);
        for (const t of TEAM_IDS) expect(w.host.racers.filter((r) => r.team === t)).toHaveLength(4);
        for (const g of w.guests) {
          const e = g.events.filter((x) => x.type === 'itemUse' && x.power === 'trahison');
          expect(e).toHaveLength(1);
          expect([g.cd.toGlobal[e[0].racerId], g.cd.toGlobal[e[0].targetId!], e[0].team]).toEqual([seat, bot, team]);
        }
        w.hd.endForAll();
        w.run(1);
        for (const g of w.guests) {
          expect(g.race.phase).toBe('finished');
          for (const t of TEAM_IDS) expect(teamScore(g.race.racers, t)).toBe(teamScore(w.host.racers, t));
        }
        expect(teamScore(w.host.racers, 'gauche') + teamScore(w.host.racers, 'droite')).toBe(39);
        expect(new Set(w.views()).size).toBe(1);
      }, 60_000);
    }
  }

  it('invité coupé pendant l’échange : à son retour il reçoit les camps du moment ; les résultats les redisent', () => {
    const w = world(40);
    w.run(4);
    const [, b] = w.guests;
    b.w.on = false;
    b.w.down.length = 0;
    w.hd.peerLeft('B', false);
    const { bot } = turn(w, 0);
    expect(new Set(w.views()).size).toBe(2);
    // Le stagiaire garde le camp de l'absent ; en face, il n'est jamais échangé (humain).
    expect(bot).toBeGreaterThanOrEqual(3);
    expect(w.host.racers[2].team).toBe('droite');
    b.w.on = true;
    w.hd.peerBack('B');
    w.run(0.5);
    expect(new Set(w.views()).size).toBe(1);
    // Message de camps faussé : les résultats rétablissent.
    b.race.setTeam(0, otherTeam(b.race.racers[0].team!));
    w.hd.endForAll();
    w.run(1);
    expect(new Set(w.views()).size).toBe(1);
  }, 60_000);

  it('un message mal formé ne change aucun camp', () => {
    const w = world(0);
    w.run(1);
    const before = w.views();
    const g = w.guests[0].cd;
    g.onJson({ t: 'camps', list: ['x', null, 3] });
    g.onJson({ t: 'camps', list: 'gauche' });
    g.onJson({ t: 'ev', e: { type: 'itemUse', power: 'trahison', racerId: 0, targetId: 4, team: 'centre' } });
    g.onJson({ t: 'ev', e: { type: 'itemUse', power: 'trahison', racerId: 0, targetId: 99, team: 'droite' } });
    expect(w.views()).toEqual(before);
  });
});
