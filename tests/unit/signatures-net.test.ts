/** Premiers pouvoirs en ligne (DESIGN §4.6) : un invité voit ce que l'hôte voit, au même endroit et aussi longtemps, sans second effet. */
import { describe, expect, it } from 'vitest';
import { Matrix4, Scene, Vector3, type InstancedMesh } from 'three';
import { createBotBrain } from '../../src/ai/BotDriver';
import type { GameEvent } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import { CHARACTERS } from '../../src/data/characters';
import { createItemSystem } from '../../src/items/ItemSystem';
import * as I from '../../src/items/itemTuning';
import * as T from '../../src/physics/tuning';
import { ClientRaceDriver, HostRaceDriver, type NetLink } from '../../src/net/NetRace';
import { TRACK_REGISTRY } from '../../src/track/registry';
import { gi } from './helpers/glideTrack';

const DT = T.FIXED_DT;
const HUMANS = ['roussel', 'merz', 'hue'];
const BOTS = ['bayrou', 'villepin', 'bardella', 'royal', 'chirac'];
const IDS = [0, 1, 2, 3, 4, 5, 6, 7];
/** Lanceurs : l'hôte, l'invité qui regarde, l'autre invité, un bot. */
const CASTERS = [['l’hôte', 0], ['lui-même', 1], ['un autre invité', 2], ['un bot', 3]] as const;

/** Ce que chaque pouvoir montre : lots d'instances de `itemVisuals`, et durée (s) à l'écran de l'hôte. */
const SHOWN: Record<string, Record<string, number>> = {
  lepen: { douaneArms: I.SIG_DOUANE_LIFE, douaneBooths: I.SIG_DOUANE_LIFE },
  attal: { bistrots: I.SIG_ATTAL_BISTROT_TIME },
  retailleau: { sirens: I.SIFFLET_VISUAL_TIME },
  melenchon: { decoys: I.HOLO_LIFE },
  glucksmann: { stars: I.STARS_LIFE },
  macron: { emtTrails: I.SIG_EMT_BOOST_TIME, bubbles: I.SIG_EMT_SHIELD_TIME },
  merkel: { rautes: I.RAUTE_LIFE },
  riner: { ipponArcs: I.SIG_IPPON_FX_TIME, ipponRings: I.SIG_IPPON_FX_TIME },
  philippe: {},
};
const LOTS = [...new Set(Object.values(SHOWN).flatMap((o) => Object.keys(o)))];
const FIXED = ['douaneArms', 'douaneBooths', 'bistrots'];

/* eslint-disable @typescript-eslint/no-explicit-any */
const inside = (r: RaceManager): any => r.items as any;
const lot = (r: RaceManager, name: string): InstancedMesh => inside(r).meshes[name];
const _m = new Matrix4();
const place = (r: RaceManager, name: string): Vector3 => {
  lot(r, name).getMatrixAt(0, _m);
  return new Vector3().setFromMatrixPosition(_m);
};

function world(lag: number) {
  const mk = (order: readonly number[]): RaceManager =>
    new RaceManager(
      new Scene(),
      TRACK_REGISTRY.find((e) => e.meta.id === 'berlin')!.create!(),
      { playerCharacterId: HUMANS[order[0]], coPlayerCharacterIds: order.slice(1, 3).map((g) => HUMANS[g]), opponentIds: BOTS, difficulty: '150cc', seed: 3, laps: 3, skipCountdown: true },
      { createItemSystem, createBotBrain },
    );
  const host = mk(IDS);
  let now = 0;
  const wires = ['A', 'B'].map((id) => ({ id, up: [] as [number, ArrayBuffer][], down: [] as [number, ArrayBuffer | object][], on: true }));
  let json = 0;
  const down: NetLink = {
    sendFast: (p, b, len) => {
      for (const w of wires) if (w.on && (p === null || p === w.id)) w.down.push([now + lag, b.slice(0, len)]);
    },
    sendJson: (p, m) => {
      json++;
      for (const w of wires) if (w.on && (p === null || p === w.id)) w.down.push([now + lag, JSON.parse(JSON.stringify(m)) as object]);
    },
    rtt: () => 2 * lag,
    now: () => now,
  };
  const hd = new HostRaceDriver(host, HUMANS.map((name, i) => ({ peerId: i === 0 ? null : wires[i - 1].id, name })), down, 0, createBotBrain);
  const join = (g: number) => {
    const w = wires[g];
    const order = [...IDS];
    [order[0], order[g + 1]] = [order[g + 1], order[0]];
    const race = mk(order);
    const link: NetLink = { sendFast: (_p, b, len) => void (w.on && w.up.push([now + lag, b.slice(0, len)])), sendJson: () => {}, rtt: () => 2 * lag, now: () => now };
    const cd = new ClientRaceDriver(race, [g + 1], link, 0);
    cd.applyPoses(host.karts.map((k) => [k.position.x, k.position.y, k.position.z, k.yaw]));
    return { w, seat: g + 1, race, cd, events: [] as GameEvent[] };
  };
  const guests = [join(0), join(1)];
  // Boîtes vides et jauges à zéro : seul le pouvoir essayé s'affiche.
  for (const b of inside(host).boxes) Object.assign(b, { active: false, respawn: 1e9 });
  const hostEvents: GameEvent[] = [];
  const press = [false, false, false];
  const steer = (r: RaceManager): number => {
    const k = r.karts[0];
    const e = Math.atan2(k.trackTangent.x, k.trackTangent.z) - k.yaw;
    return Math.max(-1, Math.min(1, -2.5 * Math.atan2(Math.sin(e), Math.cos(e)) - 0.08 * k.lateral));
  };
  const run = (seconds: number, each?: () => void): void => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      now += DT * 1000;
      host.racers.forEach((r, g) => {
        if (!press[g]) r.signatureCharge = 0;
      });
      for (const g of guests) g.cd.step(DT, gi({ steer: steer(g.race), useSignature: press[g.seat] }), null);
      for (const g of guests) while (g.w.up.length && g.w.up[0][0] <= now) hd.onInput(g.w.id, g.w.up.shift()![1]);
      hd.step(DT, gi({ steer: steer(host), useSignature: press[0] }), null);
      host.drainEvents((e) => {
        hostEvents.push({ ...e });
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
        g.cd.frame();
        g.race.items.render!(1, now / 1000);
      }
      host.items.render!(1, now / 1000);
      each?.();
    }
  };
  /** Le kart `seat` lance `id` : touche pour un humain, appel direct pour un bot. */
  const cast = (seat: number, id: string): void => {
    const c = CHARACTERS.find((x) => x.signature.id === id)!;
    for (const [r, l] of [[host, seat], ...guests.map((g) => [g.race, g.cd.toGlobal.indexOf(seat)])] as [RaceManager, number][]) (r.racers[l] as { character: unknown }).character = c;
    if (id === 'riner') {
      // Une cible à portée, 3 m devant.
      const k = host.karts[seat];
      const o = host.karts[7];
      o.position.set(k.position.x + Math.sin(k.yaw) * 3, k.position.y, k.position.z + Math.cos(k.yaw) * 3);
      o.velocity.copy(k.velocity);
    }
    if (seat < 3) {
      host.racers[seat].signatureCharge = 1;
      press[seat] = true;
    } else inside(host).fireSignature(host.racers[seat], inside(host).fx[seat]);
  };
  const release = (): void => void press.fill(false);
  /** Tir de `from` posé sur le kart `on`. */
  const shoot = (from: number, on: number): void => {
    const p = inside(host).allocProjectile('express', host.racers[from]);
    const k = host.karts[on].position;
    Object.assign(p, { x: k.x, y: k.y + 0.5, z: k.z, vx: 0, vy: 0, vz: 0, age: 1, life: 5, targetId: -1 });
  };
  return { host, hd, guests, run, cast, release, shoot, hostEvents, join, wires, jsonCount: () => json };
}

const count = (list: readonly GameEvent[], type: string): number => list.filter((e) => e.type === type).length;

describe('premiers pouvoirs en ligne', () => {
  for (const lag of [0, 150]) {
    for (const [who, seat] of lag ? CASTERS.slice(1) : CASTERS.slice(0, 1)) {
      it.each(Object.keys(SHOWN).filter((id) => seat === 0 || id !== 'philippe'))(`%s, ${lag} ms, lancé par ${who} : mêmes visuels, même place, même durée`, (id) => {
        const w = world(lag);
        w.run(2);
        const views = [w.host, w.guests[0].race];
        const local = [seat, w.guests[0].cd.toGlobal.indexOf(seat)];
        const time = views.map(() => Object.fromEntries(LOTS.map((n) => [n, 0])));
        const spot = views.map(() => ({}) as Record<string, Vector3>);
        const most = views.map(() => Object.fromEntries(LOTS.map((n) => [n, 0])));
        const balls: number[] = [];
        w.hostEvents.length = w.guests[0].events.length = 0;
        const n0 = w.jsonCount();
        w.cast(seat, id);
        let steps = 0;
        w.run(Math.max(0, ...Object.values(SHOWN[id])) + 1.2, () => {
          if (++steps === 60) w.release();
          views.forEach((r, v) => {
            for (const n of LOTS) {
              const c = lot(r, n).count;
              if (!c) continue;
              time[v][n] += DT;
              most[v][n] = Math.max(most[v][n], c);
              if (spot[v][n]) continue;
              spot[v][n] = place(r, n);
              if (!FIXED.includes(n) && !n.startsWith('ippon')) spot[v][n].sub(r.karts[local[v]].position);
            }
          });
          balls.push(((w.guests[0].cd as any).hazards.mesh as InstancedMesh).count);
        });
        for (const n of LOTS) {
          const want = SHOWN[id][n];
          expect([n, time[1][n] > 0]).toEqual([n, time[0][n] > 0]);
          if (want === undefined) continue;
          // Un tir ou un choc peut abréger l'effet : la référence est l'écran de l'hôte.
          expect(time[0][n]).toBeGreaterThan(0.2);
          expect(time[0][n]).toBeLessThan(want + 0.05);
          // La barrière suit l'heure de la course : elle apparaît chez l'invité déjà vieille du trajet.
          const slack = n.startsWith('douane') ? (4 * lag) / 1000 + 0.1 : 0.12;
          expect(Math.abs(time[1][n] - time[0][n])).toBeLessThan(slack);
          expect(most[1][n]).toBe(most[0][n]);
          if (FIXED.includes(n)) expect(spot[1][n].distanceTo(spot[0][n])).toBeLessThan(0.02);
          else if (!n.startsWith('ippon')) expect(Math.abs(spot[1][n].length() - spot[0][n].length())).toBeLessThan(0.5);
        }
        // Une seule annonce, aucun événement fabriqué par l'invité (donc aucun son en double), aucun message en plus.
        const mine = w.guests[0].events;
        expect(count(mine, 'signature')).toBe(1);
        const late = lag ? 1 : 0; // un événement peut encore être en route
        for (const t of ['signature', 'hit', 'boost', 'shieldBlock']) expect(count(w.hostEvents, t) - count(mine, t)).toBeOneOf(late ? [0, 1, 2] : [0]);
        expect(w.jsonCount() - n0).toBeLessThanOrEqual(w.hostEvents.length + 5);
        // Repère générique de la barrière : jamais à côté de la vraie.
        if (id === 'lepen') expect(Math.max(...balls)).toBe(0);
      }, 240_000);
    }
  }

  it.each([['glucksmann', 'stars'], ['merkel', 'rautes'], ['melenchon', 'decoys'], ['macron', 'bubbles']])('%s : un tir paré use le visuel chez l’invité aussi', (id, name) => {
    const w = world(150);
    w.run(2);
    w.cast(0, id);
    w.run(1);
    w.release();
    const g = w.guests[0].race;
    const before = lot(g, name).count;
    expect(before).toBeGreaterThan(0);
    expect(before).toBe(lot(w.host, name).count);
    w.shoot(6, 0);
    w.run(0.5);
    expect(lot(w.host, name).count).toBeLessThan(before);
    expect(lot(g, name).count).toBe(lot(w.host, name).count);
    expect(w.guests[0].events.filter((e) => e.type === 'shieldBlock')).toHaveLength(1);
  }, 240_000);

  it('la Tirade balaie la barrière chez l’invité aussi', () => {
    const w = world(150);
    w.run(2);
    w.cast(0, 'lepen');
    w.run(1);
    w.release();
    const t = inside(w.host).traps.find((x: { active: boolean }) => x.active);
    const k = w.host.karts[4];
    k.position.set(t.x - k.trackTangent.x * 10, t.y, t.z - k.trackTangent.z * 10);
    k.yaw = Math.atan2(t.x - k.position.x, t.z - k.position.z);
    expect(lot(w.guests[0].race, 'douaneArms').count).toBe(1);
    w.run(0.2);
    inside(w.host).fireSignature(w.host.racers[4], inside(w.host).fx[4]);
    w.run(1);
    expect(lot(w.host, 'douaneArms').count).toBe(0);
    expect(lot(w.guests[0].race, 'douaneArms').count).toBe(0);
  }, 240_000);

  it('page rechargée en cours d’effet : rien ne plante, rien ne reste', () => {
    for (const id of ['lepen', 'attal', 'glucksmann', 'macron', 'riner']) {
      const w = world(40);
      w.run(2);
      w.wires[1].on = false;
      w.hd.peerLeft('B', false);
      w.cast(0, id);
      w.run(0.3);
      w.release();
      expect(w.hd.claim('B', 'B')).toBe('race');
      w.wires[1].up.length = w.wires[1].down.length = 0;
      w.wires[1].on = true;
      w.guests[1] = w.join(1);
      w.hd.peerBack('B');
      w.run(0.4);
      const g = w.guests[1];
      const ball = (g.cd as any).hazards.mesh as InstancedMesh;
      if (id === 'lepen') expect(ball.count).toBe(1); // la barrière gêne : au moins son repère
      w.shoot(6, 0); // parade d'un effet jamais vu ici
      w.run(7);
      for (const n of LOTS) expect([id, n, lot(g.race, n).count]).toEqual([id, n, 0]);
      expect(ball.count).toBe(0);
    }
  }, 240_000);

  it('événement mal formé ou très en retard : aucun visuel', () => {
    const w = world(0);
    w.run(1);
    const g = w.guests[0];
    const bad = [undefined, null, 'x', [], [null], [{ x: 1 }], [{ p: 0, l: 1, x: 'a', y: 0, z: 0, w: 0, a: 0, b: 0, c: 0 }]];
    for (const p of ['sig:lepen', 'sig:attal']) for (const fx of bad) g.cd.onJson({ t: 'ev', e: { type: 'signature', racerId: 0, power: p, fx }, time: g.race.raceTime });
    for (const id of Object.keys(SHOWN)) g.cd.onJson({ t: 'ev', e: { type: 'signature', racerId: 0, power: `sig:${id}`, fx: [{ p: 0, l: 5, x: 0, y: 0, z: 0, w: 0, a: 1, b: 1, c: 0 }] }, time: g.race.raceTime - 20 });
    g.cd.onJson({ t: 'ev', e: { type: 'hit', racerId: 0, targetId: 99, power: 'sig:riner' }, time: g.race.raceTime });
    g.race.items.render!(1, 1);
    for (const n of LOTS) expect([n, lot(g.race, n).count]).toEqual([n, 0]);
  });
});
