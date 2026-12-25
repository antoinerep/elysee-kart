/**
 * Coalitions en ligne (DESIGN §17.8, §17.11 tests 16 à 19) : limites et équilibrage du salon, messages, camps composés
 * par l'hôte, entre alliés chez l'invité, départs. Deux sessions reliées en mémoire, sans réseau ni rendu.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Scene } from 'three';
import type { GameEvent, TeamChoice, TeamId } from '../../src/core/types';
import { createBotBrain } from '../../src/ai/BotDriver';
import { RaceManager, type RaceOptions } from '../../src/core/RaceManager';
import { campOf, TEAM_IDS, teamScore } from '../../src/core/teams';
import { CHARACTERS } from '../../src/data/characters';
import { createItemSystem } from '../../src/items/ItemSystem';
import { ClientRaceDriver, HostRaceDriver, type NetLink, type NetRaceDriver } from '../../src/net/NetRace';
import { NetSession, type NetGameApi } from '../../src/net/NetSession';
import { encodeJson, neutralInput } from '../../src/net/protocol';
import { campCount, campFull, enterTeams, fitPlace, lobbyPlaces, parseLineup, parseMode, parseTeam, placeTeam } from '../../src/net/teamLobby';
import type { SeatPlayer } from '../../src/net/seats';
import { NullTransport, type NetChannel } from '../../src/net/transport';
import * as T from '../../src/physics/tuning';
import { TEAM_LOBBY_TEXTS } from '../../src/ui/teamTexts';
import { ringTrack } from './helpers/ringTrack';

const ids = (camp: string): string[] => CHARACTERS.filter((c) => campOf(c) === camp && c.unlocked).map((c) => c.id);
const LEFT = ids('gauche');
const RIGHT = ids('droite');
const FREE = ids('sans-boussole');
const settings = { trackId: 'test', laps: 1, difficulty: '150cc' as const, bots: true };
const player = (id: string, char: string, team?: TeamChoice, duo?: { char: string; team?: TeamChoice }): SeatPlayer => ({ id, name: id, char, host: id === 'H', team, duo: duo ? { name: `${id}2`, ...duo } : null });

describe('règles du salon', () => {
  it('valeurs inconnues : course normale, « Peu importe »', () => {
    expect(['teams', 'race', 'x', undefined, 3].map(parseMode)).toEqual(['teams', 'race', 'race', 'race', 'race']);
    expect(['gauche', 'droite', 'auto', 'centre', null].map(parseTeam)).toEqual(['gauche', 'droite', 'auto', 'auto', 'auto']);
  });

  it('6 pilotes de gauche : les 4 premiers restent, 2 reçoivent un pilote sans boussole non pris', () => {
    const list = LEFT.slice(0, 6).map((c, i) => player(i ? `P${i}` : 'H', c));
    list.push(player('Z', FREE[0]));
    const moved = enterTeams(list);
    expect(moved.map((m) => [m.peerId, m.what])).toEqual([['P4', 'driver'], ['P5', 'driver']]);
    expect(list.slice(0, 4).map((p) => p.char)).toEqual(LEFT.slice(0, 4));
    for (const p of list.slice(4, 6)) expect([FREE.includes(p.char), p.team]).toEqual([true, 'auto']);
    expect(new Set(list.map((p) => p.char)).size).toBe(7);
  });

  it('camp complet : un pilote libre passe en « Peu importe », et garde son pilote ; J2 compte comme une place', () => {
    const list = [player('H', LEFT[0], undefined, { char: LEFT[1] }), player('A', LEFT[2], undefined, { char: FREE[0], team: 'gauche' }), player('B', FREE[1], 'gauche')];
    expect(enterTeams(list)).toEqual([{ peerId: 'B', local: 0, what: 'auto' }]);
    expect([list[2].char, list[2].team]).toEqual([FREE[1], 'auto']);
    expect(campCount(lobbyPlaces(list), 'gauche')).toBe(4);
  });

  it('au hasard, 3 000 salons : jamais plus de 4 par camp, pilotes uniques, et la course se compose toujours', () => {
    let seed = 7;
    const rnd = (n: number): number => (seed = (seed * 16807) % 2147483647) % n;
    const all = CHARACTERS.filter((c) => c.unlocked).map((c) => c.id);
    for (let k = 0; k < 3000; k++) {
      const pool = [...all].sort(() => rnd(3) - 1);
      const list = Array.from({ length: 1 + rnd(8) }, (_, i) => player(i ? `P${i}` : 'H', pool[i], (['gauche', 'droite', 'auto'] as const)[rnd(3)]));
      enterTeams(list);
      const places = lobbyPlaces(list);
      for (const t of TEAM_IDS) if (campCount(places, t) > T.TEAM_SIZE) expect.fail(`camp trop plein : ${JSON.stringify(list)}`);
      if (new Set(places.map((p) => p.char)).size !== places.length) expect.fail('pilote en double');
    }
  });

  it('nouveau venu : sa propre place ne compte pas contre lui', () => {
    const four = LEFT.slice(0, 4).map((c) => ({ char: c }));
    expect(campFull(four, 'gauche')).toBe(true);
    expect(campFull(four, 'gauche', four[0])).toBe(false);
    expect(fitPlace(four[3], four.slice(0, 3), new Set())).toBe('ok');
  });

  it('départ : composition incohérente ou pilote inconnu refusés', () => {
    const teams = ['gauche', 'gauche', 'gauche', 'gauche', 'droite', 'droite', 'droite', 'droite'];
    const botChars = LEFT.slice(0, 6);
    expect(parseLineup({ mode: 'teams', teams, botChars }, 2)).toEqual({ teams, bots: botChars });
    expect(parseLineup({ mode: 'race' }, 2)).toBeNull();
    expect(parseLineup({ mode: 'teams', teams: teams.slice(1), botChars }, 2)).toBeNull();
    expect(parseLineup({ mode: 'teams', teams: teams.map(() => 'gauche'), botChars }, 2)).toBeNull();
    expect(parseLineup({ mode: 'teams', teams, botChars: ['inconnu', ...botChars.slice(1)] }, 2)).toBeNull();
  });
});

/* ───────────── Sessions reliées en mémoire ───────────── */

/** Réseau en mémoire : livre à la main (`pump`), dans l'ordre. */
class Hub {
  readonly nodes = new Map<string, Node>();
  private readonly queue: (() => void)[] = [];
  now = 0;
  /** Ce poste n'entend plus l'hôte. */
  deaf = '';
  post(from: string, to: string | null, ch: NetChannel, data: ArrayBuffer): void {
    if (!this.nodes.has(from)) return; // poste débranché
    for (const [id, n] of this.nodes) if (id !== from && (to === null || to === id) && !(from === 'H' && id === this.deaf)) this.queue.push(() => this.nodes.has(id) && n.onMessage(from, data, ch));
  }
  pump(): void {
    for (let n = 0; this.queue.length && n < 5000; n++) this.queue.shift()!();
  }
}
class Node extends NullTransport {
  constructor(readonly hub: Hub, id: string) {
    super();
    this.selfId = id;
    hub.nodes.set(id, this);
  }
  alive(): boolean {
    return true; // liaison ouverte : l'invité attend l'hôte muet
  }
  override send(to: string | null = null, ch: NetChannel = 'rel', data?: ArrayBuffer, len?: number): void {
    if (data) this.hub.post(this.selfId, to, ch, data.slice(0, len ?? data.byteLength));
  }
}

interface Post {
  s: NetSession;
  said: string[];
  race: () => RaceManager;
  net: () => NetRaceDriver;
}

describe('sessions', () => {
  const closing: NetSession[] = [];
  beforeAll(() => void vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} }));
  afterEach(() => {
    for (const c of closing.splice(0)) c.close();
    vi.useRealTimers();
  });
  afterAll(() => void vi.unstubAllGlobals());

  async function join(hub: Hub, id: string, char: string, o: { team?: TeamChoice; duo?: string; duoTeam?: TeamChoice } = {}): Promise<Post> {
    const said: string[] = [];
    let race: RaceManager | null = null;
    const game = {
      net: null as NetRaceDriver | null,
      get race() {
        return race!;
      },
      notify: (t: string) => void said.push(t),
      toMenu: () => {},
      createBotBrain,
      startNetRace(opts: RaceOptions, _track: string, make: (r: RaceManager) => NetRaceDriver) {
        race = new RaceManager(new Scene(), ringTrack(), opts, { createItemSystem, createBotBrain });
        this.net = make(race);
      },
    };
    const s = new NetSession(id === 'H' ? 'host' : 'client', 'ABCDE', new Node(hub, id), game as unknown as NetGameApi, id.padEnd(2, '_'), char, settings);
    closing.push(s);
    if (o.team) s.chooseTeam(o.team);
    if (o.duo) {
      s.setDuo(true, '', o.duo);
      if (o.duoTeam) s.chooseTeam(o.duoTeam, 1);
    }
    await s.start();
    hub.pump();
    return { s, said, race: () => race!, net: () => game.net! };
  }
  const teamsOf = (p: Post): TeamChoice[] => lobbyPlaces(p.s.state.players).map(placeTeam);

  it('choix de camp : libre pour un pilote sans boussole, refusé contre son pilote ou dans un camp plein ; J2 à part', async () => {
    vi.useFakeTimers();
    const hub = new Hub();
    const h = await join(hub, 'H', LEFT[0]);
    const a = await join(hub, 'A', FREE[0], { duo: FREE[1], duoTeam: 'droite' });
    h.s.setSettings({ mode: 'teams' });
    hub.pump();
    expect(a.s.mode).toBe('teams');
    expect(teamsOf(a)).toEqual(['gauche', 'auto', 'droite']);
    a.s.chooseTeam('gauche');
    hub.pump();
    expect(teamsOf(h)).toEqual(['gauche', 'gauche', 'droite']);
    h.s.chooseTeam('droite'); // contraire à son pilote
    expect(teamsOf(h)[0]).toBe('gauche');
    a.s.chooseTeam('droite');
    a.s.chooseTeam('auto', 1);
    hub.pump();
    expect(teamsOf(h)).toEqual(['gauche', 'droite', 'auto']);
    // Cinquième de gauche : camp refusé, pilote de gauche refusé, l'arrivant reçoit un pilote sans boussole.
    for (const [i, id] of ['B', 'C', 'D'].entries()) await join(hub, id, LEFT[i + 1]);
    a.s.chooseTeam('gauche');
    hub.pump();
    expect(teamsOf(h)[1]).toBe('droite');
    expect(a.said.at(-1)).toBe(TEAM_LOBBY_TEXTS.full);
    a.s.pick(LEFT[5]);
    hub.pump();
    expect(h.s.state.players[1].char).toBe(FREE[0]);
    const e = await join(hub, 'E', LEFT[6]);
    expect(FREE).toContain(e.s.me!.char);
    expect(e.said).toEqual([TEAM_LOBBY_TEXTS.swapped]);
    expect(campCount(lobbyPlaces(h.s.state.players), 'gauche')).toBe(4);
    // Une place se libère : personne d'autre ne bouge, et le camp se rouvre.
    const before = h.s.state.players.map((p) => p.char);
    h.s.kick('D');
    expect(h.s.state.players.map((p) => p.char)).toEqual(before.filter((_, i) => i !== 4));
    hub.pump();
    a.s.chooseTeam('gauche');
    hub.pump();
    expect(teamsOf(h)[1]).toBe('gauche');
  });

  it('passage en Coalitions avec 6 pilotes de gauche : 2 joueurs prévenus', async () => {
    vi.useFakeTimers();
    const hub = new Hub();
    const all = [await join(hub, 'H', LEFT[0])];
    for (let i = 1; i < 6; i++) all.push(await join(hub, `P${i}`, LEFT[i]));
    all[0].s.setSettings({ mode: 'teams' });
    hub.pump();
    expect(all.map((p) => p.said)).toEqual([[], [], [], [], [TEAM_LOBBY_TEXTS.swapped], [TEAM_LOBBY_TEXTS.swapped]]);
    expect(teamsOf(all[5])).toEqual(['gauche', 'gauche', 'gauche', 'gauche', 'auto', 'auto']);
  });

  it('course normale : aucun camp, demandes de camp ignorées, bots selon la case de l’hôte', async () => {
    vi.useFakeTimers();
    const hub = new Hub();
    const h = await join(hub, 'H', LEFT[0]);
    const a = await join(hub, 'A', FREE[0]);
    a.s.chooseTeam('gauche');
    h.s.setSettings({ bots: false });
    hub.pump();
    expect(h.s.launch()).toBe(true);
    hub.pump();
    for (const p of [h, a]) {
      expect(p.race().teams).toBe(false);
      expect(p.race().racers.map((r) => r.team)).toEqual([undefined, undefined]);
    }
  });

  /** Lance une course par équipes : hôte seul, A (2 joueurs), B. Rend les ids locaux de chaque poste en ids globaux. */
  async function launched(): Promise<{ hub: Hub; h: Post; a: Post; b: Post; sync: (seconds: number) => void }> {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance', 'Date'] });
    const hub = new Hub();
    const h = await join(hub, 'H', LEFT[0]);
    const a = await join(hub, 'A', FREE[0], { duo: FREE[1], team: 'gauche', duoTeam: 'droite' });
    const b = await join(hub, 'B', FREE[2]);
    h.s.setSettings({ mode: 'teams', bots: false });
    hub.pump();
    expect(h.s.launch()).toBe(true);
    hub.pump();
    const live = new Set([h, a, b]);
    const sync = (seconds: number): void => {
      for (let i = Math.round(seconds / T.FIXED_DT); i > 0; i--) {
        vi.advanceTimersByTime(T.FIXED_DT * 1000);
        for (const p of live) {
          if (p.s.isClosed) live.delete(p);
          else {
            p.net().step(T.FIXED_DT, neutralInput(), neutralInput());
            p.race().drainEvents((e) => p.net().onRaceEvent(e));
          }
        }
        hub.pump();
      }
    };
    return { hub, h, a, b, sync };
  }
  const global = (p: Post, l: number): number => (p.net() instanceof ClientRaceDriver ? (p.net() as ClientRaceDriver).toGlobal[l] : l);
  const view = (p: Post): string[] => {
    const out: string[] = [];
    p.race().racers.forEach((r, l) => (out[global(p, l)] = `${r.character.id} ${r.team} ${p.race().karts[l].team}`));
    return out;
  };

  it('mêmes camps, mêmes bots et même score final partout ; seuls les joueurs du poste sont colorés', async () => {
    const { h, a, b, sync } = await launched();
    expect(h.race().racers).toHaveLength(8); // bots imposés malgré la case décochée
    for (const p of [a, b]) expect(view(p)).toEqual(view(h));
    expect(h.race().racers.slice(0, 3).map((r) => r.team)).toEqual(['gauche', 'gauche', 'droite']);
    for (const t of TEAM_IDS) expect(h.race().racers.filter((r) => r.team === t)).toHaveLength(4);
    expect(a.race().racers.slice(0, 4).map((r) => r.displayColor)).toEqual(['#ffd23f', '#3fd1ff', '#ffffff', '#ffffff']);
    expect(b.race().racers.slice(0, 4).map((r) => r.displayColor)).toEqual(['#ffd23f', '#ffffff', '#ffffff', '#ffffff']);
    sync(8);
    expect(h.race().phase).toBe('racing');
    (h.net() as HostRaceDriver).endForAll();
    sync(0.05);
    for (const p of [a, b]) {
      expect(p.race().phase).toBe('finished');
      expect(p.race().order.map((l) => global(p, l))).toEqual(h.race().order);
      for (const t of TEAM_IDS) expect(teamScore(p.race().racers, t)).toBe(teamScore(h.race().racers, t));
    }
    expect(teamScore(h.race().racers, 'gauche') + teamScore(h.race().racers, 'droite')).toBe(39);
  });

  it('rangs des résultats : appliqués tout de suite, un instantané plus ancien ne les défait pas', async () => {
    const { hub, h, a, sync } = await launched();
    sync(6);
    const order = [...h.race().order].reverse();
    const list = order.map((id, i) => ({ id, time: 60 + i, est: false, rank: i + 1 }));
    hub.nodes.get('A')!.onMessage('H', encodeJson({ t: 'results', list }), 'rel');
    a.net().step(T.FIXED_DT, neutralInput(), neutralInput());
    expect(a.race().order.map((l) => global(a, l))).toEqual(order);
    expect(a.race().racers.map((r) => r.rank)).toEqual(a.race().racers.map((r) => a.race().order.indexOf(r.id) + 1));
  });

  it('invité parti en course : le stagiaire garde camp, place et points ; de retour, l’invité retrouve son camp', async () => {
    const { hub, h, a, b, sync } = await launched();
    sync(5);
    const teams = h.race().racers.map((r) => r.team);
    const node = hub.nodes.get('B')!;
    hub.nodes.delete('B');
    sync(T.NET_TIMEOUT + 1);
    const hd = h.net() as HostRaceDriver;
    expect(hd.isBot(3)).toBe(true);
    expect(h.race().racers.map((r) => r.team)).toEqual(teams);
    expect(view(a)).toEqual(view(h));
    expect(h.race().karts[3].team).toBe(teams[3]);
    hub.nodes.set('B', node);
    sync(3);
    expect(hd.isBot(3)).toBe(false);
    expect(view(b)).toEqual(view(h));
    expect(h.s.state.players.map((p) => p.id)).toEqual(['H', 'A', 'B']);
    // Retour au salon : mode et choix gardés, y compris ceux du J2.
    h.s.hostBackToLobby();
    hub.pump();
    expect(a.s.mode).toBe('teams');
    expect(a.s.state.players.map((p) => [p.team, p.duo?.team])).toEqual([['auto', undefined], ['gauche', 'droite'], ['auto', undefined]]);
  }, 30_000);

  it('seul coupé de l’hôte en course : score provisoire, aucun vainqueur ; course finie : le résultat reste', async () => {
    for (const over of [false, true]) {
      const { hub, h, a, sync } = await launched();
      sync(5);
      if (over) (h.net() as HostRaceDriver).endForAll();
      sync(0.1);
      let why = '';
      a.s.onClosed = (r) => (why = r);
      // Les autres entendent encore l'hôte : la partie continue sans lui, il s'arrête.
      a.s.transport.onPeerLeave('H');
      hub.deaf = 'A';
      sync(8);
      expect(why).toMatch(/^Liaison perdue avec la partie/);
      expect(/Score provisoire : ‹ Gauche \d+ – \d+ Droite ›, aucun camp n’est déclaré vainqueur/.test(why)).toBe(!over);
      closing.splice(0).forEach((c) => c.close());
    }
  });

  it('version 9 contre la version courante : refus clair, pas de course', async () => {
    vi.useFakeTimers();
    expect(T.NET_PROTOCOL_VERSION).toBe(34);
    const hub = new Hub();
    const h = await join(hub, 'H', LEFT[0]);
    const got: Record<string, unknown>[] = [];
    const old = new Node(hub, 'V9');
    old.onMessage = (_p, d) => {
      const s = new TextDecoder().decode(new Uint8Array(d).slice(1));
      if (s.startsWith('{')) got.push(JSON.parse(s));
    };
    old.send(null, 'rel', encodeJson({ t: 'hello', v: 9, name: 'Vieux', char: RIGHT[0] }));
    hub.pump();
    expect(h.s.state.players).toHaveLength(1);
    expect(got.find((m) => m.t === 'refused')?.reason).toMatch(/version/);
  });
});

/* ───────────── Entre alliés chez l'invité ───────────── */

describe('entre alliés, prédiction de l’invité', () => {
  function guest(mate: TeamId | undefined, char = FREE[1]) {
    const mine: TeamId = 'gauche';
    const teams: TeamId[] | undefined = mate && [mine, mate, ...(mate === mine ? (['gauche', 'gauche', 'droite', 'droite', 'droite', 'droite'] as const) : (['gauche', 'gauche', 'gauche', 'droite', 'droite', 'droite'] as const))];
    const race = new RaceManager(new Scene(), ringTrack(), { playerCharacterId: FREE.find((f) => f !== char)!, coPlayerCharacterIds: [char], difficulty: '150cc', seed: 5, skipCountdown: true, bots: 6, fixedTeams: teams, opponentIds: CHARACTERS.filter((c) => c.id !== char && !FREE.includes(c.id)).slice(0, 6).map((c) => c.id) }, { createItemSystem });
    let now = 0;
    const link: NetLink = { sendFast: () => {}, sendJson: () => {}, rtt: () => 0, now: () => now };
    const d = new ClientRaceDriver(race, [1], link, 0);
    race.ctx.phase = 'racing';
    race.ctx.raceTime = 1;
    const step = (n: number, each: () => void = () => {}): void => {
      for (let i = 0; i < n; i++) {
        now += T.FIXED_DT * 1000;
        each();
        d.step(T.FIXED_DT, { ...neutralInput(), throttle: 1 });
      }
    };
    return { race, d, step };
  }

  it('choc : un allié ne pousse pas et ne freine pas ; un adversaire, si', () => {
    const run = (mate: TeamId | undefined): { bumps: number; speed: number; gap: number } => {
      const { race, step } = guest(mate);
      step(240);
      const [me, o] = race.karts;
      // L'autre kart, posé juste devant et bien plus lent.
      o.position.copy(me.position);
      o.position.x += Math.sin(me.yaw) * 1.2;
      o.position.z += Math.cos(me.yaw) * 1.2;
      o.velocity.set(0, 0, 0);
      const before = me.speed;
      const n = me.bumpCount;
      step(1);
      return { bumps: me.bumpCount - n, speed: Math.hypot(me.velocity.x, me.velocity.z) / before, gap: Math.hypot(o.position.x - me.position.x, o.position.z - me.position.z) };
    };
    const ally = run('gauche');
    expect(ally.bumps).toBe(0);
    expect(ally.speed).toBeGreaterThan(0.98);
    expect(ally.gap).toBeGreaterThan(1.2); // séparés, pas de traversée
    for (const foe of [run('droite'), run(undefined)]) {
      expect(foe.bumps).toBe(1);
      expect(foe.speed).toBeLessThan(0.9);
    }
  });

  /** Entités d'un pouvoir annoncées par l'hôte : ce qu'elles font à mon kart, contre la même course sans rien. */
  it('chaque pouvoir lancé par un allié et relayé par l’hôte : mon kart roule exactement comme sans lui', () => {
    const state = (r: RaceManager): number[] => {
      const k = r.karts[0];
      return [k.position.x, k.position.z, k.velocity.x, k.velocity.z, k.spinoutTime, k.slowTime, k.slipTime, k.gripTime, k.speed];
    };
    let foes = 0;
    for (const c of CHARACTERS) {
      if (c.id === 'lisnard' || c.id === 'hamon') continue; // aident tout le monde (§17.4)
      const play = (mate: TeamId, fire: boolean): number[] => {
        const { race, d, step } = guest(mate, c.id);
        step(60);
        // `racerId` 0 = id global de l'hôte, kart 1 de cette course.
        if (fire) for (const e of fired(race)) d.onJson({ t: 'ev', e, time: race.raceTime });
        step(360);
        return state(race);
      };
      expect(play('gauche', true), c.id).toEqual(play('gauche', false));
      if (play('droite', true).join() !== play('droite', false).join()) foes++;
    }
    expect(foes).toBeGreaterThan(0); // les mêmes entités agissent bien sur un adversaire
  }, 60_000);
});

/** Événements « signature » d'un hôte (mêmes karts et camps, ids globaux) : le kart 1 de l'invité lance son pouvoir 14 m devant le kart 0. */
function fired(g: RaceManager): GameEvent[] {
  const host = new RaceManager(new Scene(), ringTrack(), { playerCharacterId: g.racers[1].character.id, coPlayerCharacterIds: [g.racers[0].character.id], difficulty: '150cc', seed: 5, skipCountdown: true, fixedTeams: [1, 0, 2, 3, 4, 5, 6, 7].map((i) => g.racers[i].team!), opponentIds: g.racers.slice(2).map((x) => x.character.id) }, { createItemSystem });
  // Personne d'autre à portée ; l'invité est là où il se voit.
  host.karts.forEach((x, i) => i > 1 && x.position.set(9000 + i * 50, 0, 9000));
  host.karts[1].position.copy(g.karts[0].position);
  const me = g.karts[0];
  const k = host.karts[0];
  k.position.set(me.position.x + Math.sin(me.yaw) * 14, me.position.y, me.position.z + Math.cos(me.yaw) * 14);
  k.yaw = me.yaw;
  host.racers[0].signatureCharge = 1;
  host.items.update(T.FIXED_DT, host.ctx);
  host.racers[0].input.useSignature = true;
  host.items.update(T.FIXED_DT, host.ctx);
  const out: GameEvent[] = [];
  host.drainEvents((e) => e.type === 'signature' && out.push(structuredClone(e)));
  return out;
}
