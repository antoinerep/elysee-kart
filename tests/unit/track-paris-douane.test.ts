/** « La douane du canal » (Paris, DESIGN §7.6.1) : cinq pièces ou une douche, un passage libre, les mêmes règles pour tous. */
import { beforeAll, describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three';
import { createBotBrain } from '../../src/ai/BotDriver';
import { TOLL_PAID, TOLL_PARRIED, TOLL_WET } from '../../src/coins/Toll';
import { RaceManager } from '../../src/core/RaceManager';
import type { GameEvent, TrackData } from '../../src/core/types';
import { createItemSystem } from '../../src/items/ItemSystem';
import { ClientRaceDriver, HostRaceDriver, type NetLink } from '../../src/net/NetRace';
import * as T from '../../src/physics/tuning';
import { createParisTrack } from '../../src/track/cities/paris';
import { mirrorTrack } from '../../src/track/variants/mirror';
import { gi } from './helpers/glideTrack';

let track: TrackData;
beforeAll(() => {
  track = createParisTrack();
});

const GO = gi({ throttle: 1 });
const race = (tr: TrackData, extra: object = {}): RaceManager =>
  new RaceManager(new Scene(), tr, { playerCharacterId: 'philippe', difficulty: '100cc', seed: 3, bots: 0, skipCountdown: true, ...extra }, { createBotBrain, createItemSystem });

/** Pose le kart `i` à `before` m du portique, à `lat` m de l'axe, lancé à 30 m/s. */
function place(r: RaceManager, lat: number, before = 12, i = 0): void {
  const tr = r.track;
  const t = tr.toll!.t - before / tr.length;
  const p = tr.centerline.getPointAt(t);
  const pr = tr.project(p);
  const [tx, tz] = [pr.tangent.x, pr.tangent.z];
  const pos = new Vector3(p.x - tz * lat, 0, p.z + tx * lat);
  pos.y = tr.sampleGround(pos.x, pos.z)!.height;
  const k = r.karts[i];
  k.reset(pos, Math.atan2(tx, tz));
  k.velocity.set(tx * 30, 0, tz * 30);
  k.speed = 30;
}
function run(r: RaceManager, time: number): { tolls: number[]; events: GameEvent[]; min: number; stop: number } {
  const events: GameEvent[] = [];
  let min = Infinity;
  let stop = 0;
  for (let i = 0; i < time / T.FIXED_DT; i++) {
    r.step(T.FIXED_DT, GO);
    r.drainEvents((e) => void events.push(e));
    const v = r.karts[0].velocity.length();
    min = Math.min(min, v);
    if (v < 3) stop += T.FIXED_DT;
  }
  return { tolls: events.filter((e) => e.type === 'toll').map((e) => e.count!), events, min, stop };
}
const coins = (r: RaceManager, n: number): void => void (r.coins.counts[0] = n);

describe('péage de Paris', () => {
  it('sur les quais, loin des tremplins et des boîtes ; portes et tracé inchangés ; absent en grève', () => {
    const at = track.toll!.t * track.length;
    const gap = (p: Vector3): number => {
      const d = track.project(p).t - track.toll!.t;
      return Math.abs(d - Math.round(d)) * track.length;
    };
    for (const q of [...track.ramps.map((x) => x.position), ...track.itemBoxes!]) expect(gap(q)).toBeGreaterThan(50);
    expect(at).toBeGreaterThan(1000);
    // Passage libre plus étroit que la voie payante, assez large pour un kart.
    const { from, to, free } = track.toll!;
    expect(track.roadHalfWidth - to).toBeLessThan((to - from) / 2);
    expect(free - T.KART_RADIUS).toBeGreaterThan(to + T.TOLL_DRUM_RADIUS);
    expect(free + T.KART_RADIUS).toBeLessThan(track.roadHalfWidth);
    expect(T.TOLL_GATE_WIDTH).toBeGreaterThan(2 * T.KART_COLLISION_RADIUS + 0.8);
    expect(createParisTrack({ variant: 'strike' }).toll).toBeUndefined();
  });

  it('cinq pièces : prélevées, sans ralentir', () => {
    const r = race(track);
    coins(r, T.TOLL_PRICE + 2);
    place(r, -2);
    const o = run(r, 0.6);
    expect(T.TOLL_PRICE).toBe(5);
    expect(o.tolls).toEqual([TOLL_PAID]);
    expect(r.coins.counts[0]).toBe(2);
    expect(r.karts[0].coinSpeedMult).toBeCloseTo(1 + 2 * T.COIN_SPEED_PER_COIN);
    expect(o.min).toBeGreaterThan(20);
  });

  it('quatre pièces : pas assez, arrosé, mais rien n’est pris', () => {
    const r = race(track);
    coins(r, T.TOLL_PRICE - 1);
    place(r, -2);
    expect(run(r, 0.6).tolls).toEqual([TOLL_WET]);
    expect(r.coins.counts[0]).toBe(T.TOLL_PRICE - 1);
  });

  it('sans pièce : arrosé, arrêté un instant, puis il repart ; jamais deux fois de suite', () => {
    const r = race(track);
    coins(r, 0);
    place(r, -2);
    const o = run(r, 2.5);
    expect(o.tolls).toEqual([TOLL_WET]);
    expect(o.min).toBeLessThan(1.6);
    expect(o.stop).toBeGreaterThan(0.3);
    expect(o.stop).toBeLessThan(1.1);
    expect(r.karts[0].velocity.length()).toBeGreaterThan(10);
    for (const [wait, expected] of [[0, []], [T.TOLL_IMMUNITY_TIME + 1, []], [0, [TOLL_WET]]] as const) {
      if (wait) run(r, wait);
      coins(r, 0);
      place(r, -2);
      const again = run(r, 0.6);
      expect(again.tolls, `attente ${wait}`).toEqual(expected);
    }
  });

  it('passage libre : ni pièce ni douche, mais l’ouverture est étroite et un fût barre la sortie', () => {
    const { free } = track.toll!;
    /** Conduite vers l'écart `lat`, puis `out` une fois l'ouverture passée. */
    const drive = (lat: number, out?: number): ReturnType<typeof run> & { dist: number; bumps: number; coins: number } => {
      const r = race(track);
      coins(r, 2);
      place(r, lat, 25);
      const s0 = track.toll!.t * track.length - 25;
      let min = Infinity;
      const tolls: number[] = [];
      for (let i = 0; i < 2.5 / T.FIXED_DT; i++) {
        const past = (r.karts[0].trackT - track.toll!.t) * track.length;
        const k = r.karts[0];
        const pr = track.project(k.position);
        const side = k.velocity.x * -pr.tangent.z + k.velocity.z * pr.tangent.x;
        const goal = past > -5 && out !== undefined ? out : lat;
        r.step(T.FIXED_DT, gi({ throttle: 1, steer: out === undefined ? 0 : Math.max(-1, Math.min(1, 0.6 * (goal - pr.lateral) - 0.25 * side)) }));
        r.drainEvents((e) => void (e.type === 'toll' && tolls.push(e.count!)));
        min = Math.min(min, r.karts[0].velocity.length());
      }
      return { tolls, events: [], min, stop: 0, dist: r.karts[0].trackT * track.length - s0, bumps: r.karts[0].bumpCount, coins: r.coins.counts[0] };
    };
    const straight = drive(free);
    const wide = drive(12);
    const swerve = [drive(free, 8.5), drive(free, 5)];
    console.log(`passage libre, vitesse mini : ${[straight, wide, ...swerve].map((o) => `${o.min.toFixed(1)} m/s, ${o.bumps} choc, ${o.dist.toFixed(0)} m en 2,5 s`).join(' / ')}`);
    for (const o of [straight, wide, ...swerve]) {
      expect([o.tolls, o.coins]).toEqual([[], 2]);
      expect(o.dist, 'jamais coincé').toBeGreaterThan(o === wide ? 15 : 30);
    }
    expect(straight.bumps).toBeGreaterThan(0);
    expect(wide.min).toBeLessThan(15);
    expect(wide.bumps).toBeGreaterThan(0);
    expect(swerve.some((o) => o.bumps === 0 && o.min > 20)).toBe(true);
  });

  it('bouclier consommé, étoile et protection après une chute : pas d’arrêt', () => {
    const r = race(track);
    coins(r, 0);
    place(r, -2);
    r.racers[0].shieldTime = 5;
    const o = run(r, 0.6);
    expect(o.tolls).toEqual([TOLL_PARRIED]);
    expect(o.events.filter((e) => e.type === 'shieldBlock')).toHaveLength(1);
    expect(r.racers[0].shieldTime).toBe(0);
    expect(o.min).toBeGreaterThan(20);
    for (const f of ['star', 'protect'] as const) {
      const s = race(track);
      coins(s, 0);
      place(s, -2);
      if (f === 'star') s.karts[0].startStar(4);
      else s.karts[0].protectTime = 3;
      const u = run(s, 0.6);
      expect(u.tolls, f).toEqual([]);
      expect(u.min, f).toBeGreaterThan(20);
    }
  });

  it('miroir : même péage, de l’autre côté', () => {
    const m = mirrorTrack(createParisTrack());
    const r = race(m);
    coins(r, 0);
    place(r, 2);
    expect(run(r, 0.6).tolls).toEqual([TOLL_WET]);
    const s = race(m);
    coins(s, 0);
    place(s, m.toll!.free);
    expect(run(s, 0.6).tolls).toEqual([]);
  });

  it('Conjugaison : décor seulement, rien de solide sur la chaussée', () => {
    track.setRoadHazards!(false);
    expect(track.toll!.enabled).toBe(false);
    const r = race(track);
    track.setRoadHazards!(false); // comme RaceManager en Conjugaison
    coins(r, 0);
    place(r, 4.8, 15);
    const o = run(r, 0.7);
    expect(o.tolls).toEqual([]);
    expect(o.min).toBeGreaterThan(20);
    track.setRoadHazards!(true);
    expect(track.toll!.enabled).toBe(true);
  });

  it('bots : passent, paient ou prennent le passage libre, sans rester bloqués', () => {
    for (const poor of [false, true]) {
      const r = race(track, { bots: 7, demo: true, difficulty: '150cc', laps: 2 });
      const seen = { paid: 0, wet: 0 };
      const near = new Float64Array(8);
      const s0 = track.toll!.t * track.length;
      for (let i = 0; i < 230 / T.FIXED_DT && r.racers.some((x) => !x.finished); i++) {
        if (poor) for (let k = 0; k < 8; k++) r.coins.counts[k] = 0;
        r.step(T.FIXED_DT, GO);
        r.drainEvents((e) => {
          if (e.type === 'toll' && e.count === TOLL_PAID) seen.paid++;
          if (e.type === 'toll' && e.count === TOLL_WET) seen.wet++;
        });
        for (let k = 0; k < 8; k++) if (Math.abs(r.karts[k].trackT * track.length - s0) < 40) near[k] += T.FIXED_DT;
      }
      console.log(`péage, bots ${poor ? 'sans pièce' : 'ordinaires'} : ${seen.paid} payés, ${seen.wet} arrosés, ${Math.max(...near).toFixed(1)} s au plus dans la zone (2 tours), ${r.raceTime.toFixed(0)} s`);
      expect(r.racers.every((x) => x.finished)).toBe(true);
      expect(Math.max(...near)).toBeLessThan(16);
      if (poor) expect(seen.wet).toBeLessThan(10);
      else expect(seen.paid).toBeGreaterThan(4);
    }
  });

  it('en ligne : l’hôte décide, l’invité s’arrête et repart au même endroit', () => {
    const lag = 60;
    const mk = (list: string[]): RaceManager => race(createParisTrack(), { playerCharacterId: list[0], coPlayerCharacterIds: list.slice(1) });
    const host = mk(['philippe', 'bardella']);
    const client = mk(['bardella', 'philippe']);
    let now = 0;
    const up: [number, ArrayBuffer][] = [];
    const down: [number, ArrayBuffer][] = [];
    const json: [number, string][] = [];
    const link = (q: [number, ArrayBuffer][], j: boolean): NetLink => ({
      sendFast: (_p, b, len) => void q.push([now + lag, b.slice(0, len)]),
      sendJson: (_p, m) => void (j && json.push([now + lag, JSON.stringify(m)])),
      rtt: () => 2 * lag,
      now: () => now,
    });
    const hd = new HostRaceDriver(host, [{ peerId: null, name: 'H' }, { peerId: 'B', name: 'B' }], link(down, true), 0, undefined);
    const cd = new ClientRaceDriver(client, [1], link(up, false), 0);
    place(host, 0, 60, 1);
    place(host, 2, 200, 0);
    place(client, 0, 60, 0);
    host.coins.counts[1] = 0;
    const seen = { host: 0, guest: 0 };
    const min = { host: 99, guest: 99 };
    let gap = 0;
    for (let i = 0; i < 6 / T.FIXED_DT; i++) {
      now += T.FIXED_DT * 1000;
      cd.step(T.FIXED_DT, GO, null);
      while (up.length && up[0][0] <= now) hd.onInput('B', up.shift()![1]);
      hd.step(T.FIXED_DT, gi({}), null);
      host.drainEvents((e) => {
        if (e.type === 'toll') seen.host++;
        hd.onRaceEvent(e);
      });
      while (down.length && down[0][0] <= now) cd.onSnapshot(down.shift()![1]);
      while (json.length && json[0][0] <= now) cd.onJson(JSON.parse(json.shift()![1]) as object);
      client.drainEvents((e) => {
        if (e.type === 'toll' && e.racerId === 0) seen.guest++;
      });
      min.host = Math.min(min.host, host.karts[1].velocity.length());
      min.guest = Math.min(min.guest, client.karts[0].velocity.length());
      if (i * T.FIXED_DT > 5) gap = Math.max(gap, Math.abs(host.karts[1].position.distanceTo(client.karts[0].position) - (client.karts[0].velocity.length() * lag) / 1000));
    }
    console.log(`en ligne : vitesses mini ${min.host.toFixed(1)} / ${min.guest.toFixed(1)} m/s, écart final ${gap.toFixed(2)} m`);
    expect(seen).toEqual({ host: 1, guest: 1 });
    expect(min.host).toBeLessThan(2);
    expect(min.guest).toBeLessThan(2);
    expect(gap).toBeLessThan(1.5);
  });
});
