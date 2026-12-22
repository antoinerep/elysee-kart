/** Fin de course en ligne (hôte autoritaire) : on attend tous les humains connectés, sauf un joueur immobile ou parti. */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import { RaceManager } from '../../src/core/RaceManager';
import { HostRaceDriver, type NetLink } from '../../src/net/NetRace';
import { encodeInputs, neutralInput } from '../../src/net/protocol';
import * as T from '../../src/physics/tuning';
import { ringTrack } from './helpers/ringTrack';

type Slot = { peerId: string | null; name: string };

function setup(slots: Slot[]) {
  const chars = ['philippe', 'bardella', 'attal', 'melenchon'].slice(0, slots.length);
  const race = new RaceManager(new Scene(), ringTrack(), { playerCharacterId: chars[0], coPlayerCharacterIds: chars.slice(1), difficulty: '150cc', bots: 0, skipCountdown: true });
  const sent: Record<string, unknown>[] = [];
  const fast: string[] = [];
  const link: NetLink = { sendFast: (p) => void fast.push(p ?? ''), sendJson: (_p, m) => void sent.push(m as Record<string, unknown>), rtt: () => 0, now: () => 0 };
  const hd = new HostRaceDriver(race, slots, link, 0, undefined);
  const idle: [number, number][] = [];
  hd.onIdle = (id, left) => idle.push([id, Math.round(left)]);
  const none = neutralInput();
  const run = (sec: number, each?: () => void): void => {
    for (let i = 0; i < Math.round(sec / T.FIXED_DT); i++) {
      each?.();
      hd.step(T.FIXED_DT, none, none);
    }
  };
  /** Arrivée réelle de l'humain `h`, comme au passage de la ligne. */
  const finish = (h: number): void => {
    const r = race.racers[h];
    r.finished = true;
    r.finishTime = race.raceTime;
    if (race.humanIds.every((k) => !race.isRacing(k))) race.playerFinishTime = race.raceTime;
  };
  return { race, hd, run, finish, idle, sent, fast };
}
const HOST: Slot = { peerId: null, name: 'H' };
const A: Slot = { peerId: 'A', name: 'A' };
const B: Slot = { peerId: 'B', name: 'B' };

describe('net — fin de course', () => {
  it('hôte arrivé : classement provisoire, la course continue bien au-delà de RESULTS_MAX_WAIT', () => {
    const s = setup([HOST, A, B]);
    s.run(1);
    s.finish(0);
    s.run(T.RESULTS_DELAY + 0.2);
    expect(s.race.resultsVisible).toBe(true);
    expect(s.hd.waiting()).toBe(2);
    s.finish(1);
    s.run(T.RESULTS_MAX_WAIT + 10);
    expect(s.race.phase).toBe('racing');
    expect(s.race.playerFinishTime).toBe(-1);
    expect(s.hd.waiting()).toBe(1);
    s.finish(2);
    s.run(0.1);
    expect(s.race.phase).toBe('finished');
    expect(s.race.isEstimated(2)).toBe(false);
  }, 20_000);

  it('hôte à 2 : pas de classement tant que J2 roule', () => {
    const s = setup([HOST, { peerId: null, name: 'J2' }, B]);
    s.finish(0);
    s.run(T.RESULTS_DELAY + 1);
    expect(s.race.resultsVisible).toBe(false);
    s.finish(1);
    s.run(T.RESULTS_DELAY + 0.2);
    expect(s.race.resultsVisible).toBe(true);
    expect(s.race.playerFinishTime).toBe(-1);
  });

  it('déconnexion ou retour au salon : les autres ne sont pas bloqués', () => {
    const s = setup([HOST, A, B]);
    s.finish(0);
    s.finish(1);
    s.run(1);
    expect(s.hd.peerLeft('B')).toBe(1);
    expect(s.race.playerFinishTime).toBeGreaterThanOrEqual(0);
    expect(s.hd.waiting()).toBe(0);
    // Un joueur ARRIVÉ qui repart au salon ne devient pas un bot et ne reçoit plus d'instantanés.
    expect(s.hd.peerLeft('A')).toBe(-1);
    expect(s.hd.isBot(1)).toBe(false);
    s.fast.length = 0;
    s.run(1);
    expect(s.fast).toEqual([]);
  });

  it('joueur immobile : prévenu, puis remplacé à NET_IDLE_LIMIT ; jamais tant que personne n’attend', () => {
    const s = setup([HOST, A]);
    s.run(T.NET_IDLE_LIMIT + 5);
    expect(s.idle).toEqual([]);
    s.finish(0);
    s.run(0.1);
    const grace = T.NET_IDLE_LIMIT - T.NET_IDLE_WARN;
    expect(s.idle).toEqual([[1, grace]]);
    s.run(grace - 1);
    expect(s.hd.waiting()).toBe(1);
    s.run(1.5);
    expect(s.idle.at(-1)).toEqual([1, -1]);
    expect(s.hd.isBot(1)).toBe(true);
    expect(s.race.playerFinishTime).toBeGreaterThan(0);
  }, 30_000);

  it('joueur lent qui avance : jamais remplacé, même longtemps après', () => {
    const s = setup([HOST, A]);
    s.finish(0);
    let p = 1;
    let n = 0;
    const buf = new ArrayBuffer(64);
    // 0,2 m/s : bien plus lent que n'importe quel kart qui roule.
    s.run(T.NET_IDLE_LIMIT * 2, () => {
      if (n++ % 2 === 0) s.hd.onInput('A', buf.slice(0, encodeInputs(buf, (n + 1) / 2, [1], 1, () => ({ ...neutralInput(), throttle: 0.3 }))));
      p += 0.2 * T.FIXED_DT;
      s.race.racers[1].progress = p;
      s.race.karts[1].position.copy(s.race.track.centerline.getPointAt((p / s.race.track.length) % 1));
    });
    expect(s.hd.isBot(1)).toBe(false);
    expect(s.idle.filter(([, left]) => left < 0)).toEqual([]);
  }, 30_000);

  it('joueur absent poussé par les autres karts : la progression subie ne compte pas', () => {
    const s = setup([HOST, A]);
    s.finish(0);
    let p = 1;
    s.run(T.NET_IDLE_LIMIT + 1, () => {
      p += T.FIXED_DT;
      s.race.karts[1].position.copy(s.race.track.centerline.getPointAt((p / s.race.track.length) % 1));
    });
    expect(s.hd.isBot(1)).toBe(true);
  }, 30_000);

  it('« Terminer pour tout le monde » : résultats envoyés, temps des autres marqués estimés', () => {
    const s = setup([HOST, A]);
    s.run(1);
    s.finish(0);
    s.hd.endForAll();
    s.run(0.1);
    const res = s.sent.find((m) => m.t === 'results') as { list: { id: number; est: boolean }[] };
    expect(res.list.map((r) => r.est)).toEqual([false, true]);
  });
});
