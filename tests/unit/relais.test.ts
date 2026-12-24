/** Mode Relais (docs/mode-relais.md §10) : duos, tours, fenêtre du témoin, turbo, changement de pilote, bots, commandes à deux. */
import { parseLastRace } from '../../src/ui/lastRace';
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import type { Difficulty, GameEvent, KartInput, RelaisStep } from '../../src/core/types';
import { composeRelais, duoOf, relaisDraw, relaisLaps, relaisPartner, RelaisCrew, RelaisHandoff } from '../../src/core/relais';
import { RaceManager } from '../../src/core/RaceManager';
import { deriveKartParams, Kart } from '../../src/physics/Kart';
import { createBotBrain } from '../../src/ai/BotDriver';
import { createItemSystem } from '../../src/items/ItemSystem';
import { CHARACTERS, getCharacter } from '../../src/data/characters';
import { RELAIS_DUOS } from '../../src/data/relaisDuos';
import * as T from '../../src/physics/tuning';
import { ringTrack } from './helpers/ringTrack';

const DT = T.FIXED_DT;
const NEUTRAL: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false, useSignature: false };
const GATES = [0, 0.25, 0.5, 0.75];

/** Course dont le kart du joueur avance sur un rail à vitesse constante : les temps avant la ligne sont exacts. */
class Rail {
  readonly race: RaceManager;
  readonly inp: KartInput = { ...NEUTRAL, throttle: 1 };
  readonly events: GameEvent[] = [];
  dist: number;
  v = 30;
  held = false;
  /** Force du boost de l'humain à chaque pas. */
  boosts = 0;
  constructor(opts: { laps?: number; difficulty?: Difficulty; partner?: string; R?: number; first?: string } = {}) {
    this.race = new RaceManager(
      new Scene(),
      ringTrack(opts.R ?? 60, 13, { checkpoints: GATES }),
      { playerCharacterId: opts.first ?? 'philippe', difficulty: opts.difficulty ?? '150cc', seed: 5, laps: opts.laps, skipCountdown: true, relais: { partnerId: opts.partner ?? 'washington' } },
      { createBotBrain, createItemSystem },
    );
    this.dist = -6;
    this.place();
  }
  get L(): number {
    return this.race.track.length;
  }
  get me() {
    return this.race.player;
  }
  place(): void {
    const k = this.race.karts[0];
    const t = this.dist / this.L;
    const a = t * Math.PI * 2;
    const R = this.L / (2 * Math.PI);
    k.position.set(R * Math.sin(a), k.position.y, R * Math.cos(a));
    k.yaw = a + Math.PI / 2;
    k.velocity.set(Math.sin(k.yaw) * this.v, 0, Math.cos(k.yaw) * this.v);
    k.speed = this.v;
  }
  step(): void {
    const k = this.race.karts[0];
    const before = k.boostTime;
    this.race.step(DT, this.inp);
    if (k.boostTime > before) this.boosts++;
    this.race.drainEvents((e) => this.events.push(e));
    if (!this.held) {
      this.dist += this.v * DT;
      this.place();
    }
  }
  /** Avance jusqu'à `d` mètres au-delà (ou avant si négatif) de la fin du tour `lap`. */
  to(lap: number, d = 0): void {
    while (this.dist < lap * this.L + d) this.step();
  }
  steps(s: number): void {
    for (let i = 0; i < Math.round(s / DT); i++) this.step();
  }
  tap(s = 0.05): void {
    this.inp.useItem = true;
    this.steps(s);
    this.inp.useItem = false;
  }
  relais(): RelaisStep[] {
    return this.events.filter((e) => e.type === 'relais').map((e) => e.relais!);
  }
}

describe('1. duos', () => {
  it('18 duos, 36 pilotes, chacun une seule fois ; Durif, Jean-Marie Le Pen et les six du lot 6 hors des duos tirés au sort', () => {
    expect(RELAIS_DUOS).toHaveLength(18);
    const ids = RELAIS_DUOS.flatMap((d) => [...d.drivers]);
    expect(new Set(ids).size).toBe(36);
    expect([...ids, 'durif', 'jmlepen', 'coluche', 'balladur', 'degaulle', 'chirac', 'giscard', 'mitterrand'].sort()).toEqual(CHARACTERS.map((c) => c.id).sort());
  });
  it('1 000 graines, humains variés : 8 équipes, 16 pilotes différents, aucun à débloquer chez les bots', () => {
    for (let s = 0; s < 1000; s++) {
      const a = CHARACTERS[s % CHARACTERS.length];
      const b = CHARACTERS[(s * 7 + 1 + (s % 5)) % CHARACTERS.length];
      if (a === b) continue;
      const teams = composeRelais(a, b, s);
      const all = teams.flatMap((t) => [...t.drivers]);
      if (teams.length !== 8 || new Set(all.map((c) => c.id)).size !== 16 || all.slice(2).some((c) => !c.unlocked)) expect.fail(`graine ${s}, ${a.id} et ${b.id}`);
    }
    expect(composeRelais(CHARACTERS[0], CHARACTERS[5], 9)).toEqual(composeRelais(CHARACTERS[0], CHARACTERS[5], 9));
  });
  it('nom du duo humain dans les deux ordres ; pilote identique ou inconnu remplacé', () => {
    expect(duoOf('washington', 'philippe')).toBe('loupsDeMer');
    expect(duoOf('philippe', 'washington')).toBe('loupsDeMer');
    expect(duoOf('philippe', 'macron')).toBeNull();
    const first = CHARACTERS.find((c) => c.unlocked)!;
    for (const bad of [first.id, 'personne', undefined]) {
      const p = relaisPartner(first, bad);
      expect(p.unlocked && p.id !== first.id).toBe(true);
    }
  });
});

describe('2. tours et passages', () => {
  it('1 → 2, 3 → 4, 5 → 4, absent → 4', () => {
    expect([1, 2, 3, 4, 5, undefined, NaN].map(relaisLaps)).toEqual([2, 2, 4, 4, 4, 4, 4]);
  });
  it.each([
    [4, [0, 1, 0, 1], 3],
    [2, [0, 1], 1],
  ])('%i tours : pilotes %j, passages %i, aucun au départ ni à l’arrivée', (laps, order, passes) => {
    const r = new Rail({ laps });
    const seen: number[] = [];
    for (let l = 1; l <= laps; l++) {
      r.to(l, -r.L / 2);
      seen.push(r.me.relais!.active);
      expect(r.me.character).toBe(r.me.relais!.drivers[r.me.relais!.active]);
    }
    expect(seen).toEqual(order);
    r.to(laps, 5);
    expect(r.me.finished).toBe(true);
    expect(r.me.relais).toMatchObject({ passes, active: 1, success: 0 });
    // Dernier tour : ni annonce, ni zone.
    expect(r.relais()).toEqual(Array.from({ length: passes }, () => ['announce', 'open', 'none']).flat());
    expect(r.boosts).toBe(0);
  });
  it('les bots se relaient aussi : une course entière, chacun ses passages', () => {
    const r = new Rail({ laps: 2, R: 40 });
    r.race.setAutopilot(0, true);
    r.held = true;
    for (let i = 0; i < 200 / DT && r.race.phase !== 'finished'; i++) r.step();
    for (const x of r.race.racers) {
      expect(x.relais).toMatchObject({ passes: 1, active: 1 });
      expect(x.relais!.success).toBeLessThanOrEqual(1);
      expect((x.kart as Kart).stats).toBe(x.relais!.drivers[1].stats);
    }
  });
});

describe('3-4. fenêtre et turbo', () => {
  const press = (eta: number, difficulty: Difficulty): Rail => {
    const r = new Rail({ difficulty });
    r.to(1, -eta * r.v);
    r.tap();
    r.to(1, r.v);
    return r;
  };
  for (const d of ['50cc', 'elysee'] as const) {
    it(`${d} : 0,46 s avant = trop tôt ; 0,44 s avant et 0,19 s après = réussi ; 0,21 s après = rien`, () => {
      const early = press(0.46, d);
      expect([early.relais(), early.boosts, early.me.relais!.success]).toEqual([['announce', 'open', 'early'], 0, 0]);
      for (const t of [0.44, -0.19]) {
        const ok = press(t, d);
        expect([ok.relais(), ok.boosts, ok.me.relais!.success], String(t)).toEqual([['announce', 'open', 'ok'], 1, 1]);
      }
      const late = press(-0.21, d);
      expect([late.relais(), late.boosts]).toEqual([['announce', 'open', 'none'], 0]);
    });
  }
  it('réussi : 1,0 s ×1,35 à la ligne, sans remplacer un boost plus fort', () => {
    const r = new Rail();
    r.to(1, -0.3 * r.v);
    r.tap();
    while (r.me.relais!.passes === 0) r.step();
    const k = r.race.karts[0];
    expect(k.boostMult).toBe(T.RELAIS_BOOST_MULT);
    expect(k.boostTime).toBeGreaterThan(T.RELAIS_BOOST_DURATION - 0.02);
    expect(k.boostTime).toBeLessThanOrEqual(T.RELAIS_BOOST_DURATION);
    r.to(2, -0.3 * r.v);
    r.tap();
    k.applyBoost(2, 1.6);
    while (r.me.relais!.passes === 1) r.step();
    expect(k.boostMult).toBe(1.6);
  });
  it('un second appui ne rattrape pas un appui trop tôt ; une touche déjà tenue ne compte pas', () => {
    const r = new Rail();
    r.to(1, -1.2 * r.v);
    r.tap();
    r.to(1, -0.3 * r.v);
    r.tap();
    r.to(1, r.v);
    expect(r.relais()).toEqual(['announce', 'open', 'early']);
    r.to(2, -1.8 * r.v);
    r.inp.useItem = true;
    r.to(2, r.v);
    expect(r.relais().slice(3)).toEqual(['announce', 'open', 'none']);
    expect(r.boosts).toBe(0);
  });
  it('sans appui : vitesse identique juste avant et juste après', () => {
    const r = new Rail();
    r.to(1, -0.1 * r.v);
    r.held = true;
    const k = r.race.karts[0];
    let before = 0;
    while (r.me.relais!.passes === 0) {
      before = k.speed;
      r.step();
    }
    expect(Math.abs(k.speed - before)).toBeLessThan(0.2);
    const now = k.speed;
    r.step();
    expect(Math.abs(k.speed - now)).toBeLessThan(0.2);
  });
});

describe('5. gain du turbo', () => {
  it('ligne droite, 150cc, au plafond : entre 0,2 et 0,6 s', () => {
    // Rayon immense : la piste est droite. Temps pour couvrir la même distance, avec et sans turbo.
    const gains = [getCharacter('philippe'), getCharacter('riner'), getCharacter('attal')].map((c) => {
      const run = (boost: boolean): number => {
        const k = new Kart(ringTrack(100_000), { stats: c.stats, difficulty: '150cc' });
        const go = { ...NEUTRAL, throttle: 1 };
        for (let i = 0; i < 12 / DT; i++) k.step(DT, go);
        const x0 = k.position.x;
        if (boost) k.applyBoost(T.RELAIS_BOOST_DURATION, T.RELAIS_BOOST_MULT);
        let t = 0;
        while (k.position.x - x0 < 200) {
          k.step(DT, go);
          t += DT;
        }
        return t;
      };
      return run(false) - run(true);
    });
    console.info(`gain du turbo de témoin (s) : ${gains.map((g) => g.toFixed(3)).join(', ')}`);
    for (const g of gains) {
      expect(g).toBeGreaterThan(0.2);
      expect(g).toBeLessThan(0.6);
    }
  });
});

describe('6-8. changement de pilote', () => {
  it('l’appui du témoin ne lance pas l’objet, même tenu 2 s ; relâcher puis appuyer le lance', () => {
    const r = new Rail();
    r.to(1, -0.3 * r.v);
    r.me.item = 'bouclier';
    r.inp.useItem = true;
    r.steps(2);
    expect(r.me.item).toBe('bouclier');
    expect(r.me.relais!.success).toBe(1);
    r.inp.useItem = false;
    r.steps(0.05);
    r.tap();
    expect(r.me.item).toBeNull();
  });
  it('la roulette n’est pas accélérée par le témoin', () => {
    const r = new Rail();
    r.to(1, -0.3 * r.v);
    r.me.rouletteTime = 2;
    r.tap(0.2);
    expect(r.me.rouletteTime).toBeCloseTo(1.8, 1);
  });
  it('stats, vmax, masse, pouvoir du relayeur ; objet, pièces, jauge inchangés', () => {
    const r = new Rail({ first: 'philippe', partner: 'attal' });
    r.to(1, -0.2 * r.v);
    const k = r.race.karts[0];
    r.me.item = 'bouclier';
    r.race.coins.counts[0] = 4;
    r.me.signatureCharge = 0.5;
    while (r.me.relais!.passes === 0) r.step();
    const p = deriveKartParams(getCharacter('attal').stats, '150cc');
    expect(r.me.character.id).toBe('attal');
    expect([k.vmax, k.mass, k.accel, k.turnHigh, k.effectMult]).toEqual([p.vmax, p.mass, p.accel, p.turnHigh, p.effectMult]);
    expect(r.me.item).toBe('bouclier');
    expect(r.me.coins).toBe(4);
    expect(r.me.signatureCharge).toBeCloseTo(0.5, 1);
  });
  it('49.3 lancé 0,5 s avant la ligne : son effet et sa protection vont au bout, puis le relayeur lance le sien', () => {
    const r = new Rail({ first: 'philippe', partner: 'attal' });
    const items = r.race.items as unknown as { trapProof(x: unknown): boolean };
    r.to(1, -0.5 * r.v);
    r.me.signatureCharge = 1;
    r.inp.useSignature = true;
    r.steps(0.05);
    r.inp.useSignature = false;
    r.to(1, 2);
    expect(r.me.character.id).toBe('attal');
    expect(r.me.signatureActiveTime).toBeGreaterThan(1);
    expect(r.race.karts[0].boostIgnoreOffroad).toBe(true);
    expect(items.trapProof(r.me)).toBe(true);
    r.me.signatureCharge = 1;
    r.inp.useSignature = true;
    r.steps(0.05);
    expect(r.me.signatureCharge).toBe(1); // pas encore : l'autre pouvoir n'est pas fini
    r.inp.useSignature = false;
    while (r.me.signatureActiveTime > 0) r.step();
    r.me.signatureCharge = 1;
    r.inp.useSignature = true;
    r.steps(0.05);
    expect(r.me.signatureCharge).toBeLessThan(0.1);
    expect(items.trapProof(r.me)).toBe(false);
  });
});

describe('9. cas limites', () => {
  it('chute avant la ligne après un essai raté : essai rendu, pas de passage pendant le replacement', () => {
    const r = new Rail();
    r.to(1, -1.2 * r.v);
    r.tap();
    const k = r.race.karts[0];
    r.held = true;
    k.resetToTrack();
    while (k.respawnTime > 0) r.step();
    expect(r.me.relais!.passes).toBe(0);
    r.held = false;
    r.to(1, -0.3 * r.v);
    r.tap();
    r.to(1, r.v);
    expect(r.me.relais).toMatchObject({ passes: 1, success: 1 });
  });
  it('culbute après un appui réussi : le turbo attend la fin, et se perd au-delà de 3 s', () => {
    for (const [spin, want] of [
      [0.8, 1],
      [3.5, 0],
    ]) {
      const r = new Rail();
      const k = r.race.karts[0];
      r.to(1, -0.3 * r.v);
      r.tap();
      k.spinoutTime = k.spinoutDuration = spin;
      r.steps(0.5);
      expect(r.me.relais).toMatchObject({ passes: 1, success: 1 });
      expect(r.boosts).toBe(0);
      r.steps(3.5);
      expect(r.boosts, `culbute de ${spin} s`).toBe(want);
    }
  });
  it('ETA au-delà de 3 s : la zone se referme, puis se rouvre ; l’essai fait n’est pas rendu', () => {
    const h = new RelaisHandoff();
    expect(h.update(DT, 40, 30, false, true, false)).toBe('open');
    h.update(DT, 40, 30, false, true, true);
    expect(h.result).toBe('early');
    h.update(DT, 40, 10, false, true, false);
    expect(h.zone).toBe(false);
    h.update(DT, 10, 10, false, true, true);
    expect([h.zone, h.result]).toEqual([true, 'early']);
  });
  it('pause dans la zone : la touche déjà enfoncée à la reprise ne compte pas', () => {
    const r = new Rail();
    r.to(1, -0.3 * r.v);
    r.race.handoffOf(0)!.hold();
    r.inp.useItem = true;
    r.steps(0.1);
    expect(r.race.handoffOf(0)!.result).toBeNull();
    r.inp.useItem = false;
    r.steps(0.03);
    r.tap();
    expect(r.race.handoffOf(0)!.result).toBe('ok');
  });
  it('demi-tour sur la ligne : repasser ne redonne pas de témoin', () => {
    const r = new Rail();
    r.to(1, 3);
    expect(r.me.relais!.passes).toBe(1);
    for (let i = 0; i < 40; i++) {
      r.dist -= 2 * r.v * DT;
      r.step();
    }
    r.to(1, 20);
    expect(r.me.relais!.passes).toBe(1);
  });
  it('sans l’option, aucune trace du mode', () => {
    const race = new RaceManager(new Scene(), ringTrack(), { playerCharacterId: 'merkel', difficulty: '150cc', seed: 9 });
    expect(race.relais).toBe(false);
    expect(race.racers.every((x) => x.relais === undefined)).toBe(true);
    expect(race.handoffOf(0)).toBeNull();
  });
});

describe('10. bots', () => {
  it.each(Object.entries(T.RELAIS_BOT_SUCCESS))('%s : %d de réussite à 5 points près sur 1 000 passages', (d, p) => {
    const draw = relaisDraw(77, d as Difficulty);
    let n = 0;
    for (let i = 0; i < 1000; i++) if (draw()) n++;
    expect(Math.abs(n / 1000 - p)).toBeLessThanOrEqual(0.05);
  });
});

describe('11. à deux sur un kart', () => {
  const inp = (o: Partial<KartInput> = {}): KartInput => ({ ...NEUTRAL, ...o });
  it('chacun son rôle : le conducteur ne lance ni objet ni pouvoir, l’autre ne dirige pas', () => {
    const c = new RelaisCrew();
    c.combine(inp(), inp(), 0, false, DT);
    const o = c.combine(inp({ steer: 0.5, throttle: 1, useItem: true, useSignature: true }), inp({ steer: -1, brake: 1, drift: true }), 0, false, DT);
    expect(o).toMatchObject({ steer: 0.5, throttle: 1, brake: 0, drift: false, useItem: false, useSignature: false });
    expect(c.blocked).toBe(true);
    c.combine(inp(), inp(), 0, false, DT);
    c.combine(inp({ useItem: true }), inp(), 0, false, DT);
    expect(c.blocked).toBe(false); // une fois par course
    expect(c.combine(inp(), inp({ useItem: true, useSignature: true }), 0, false, DT)).toMatchObject({ useItem: true, useSignature: true });
  });
  it('après la ligne : gaz tenus 1 s, l’ancien dirige jusqu’à la première action du nouveau', () => {
    const c = new RelaisCrew();
    const old = inp({ steer: 0.4, drift: true });
    c.combine(old, inp(), 0, true, DT);
    let o = c.combine(old, inp(), 1, true, DT);
    expect(o).toMatchObject({ steer: 0.4, drift: true, throttle: 1 });
    o = c.combine(old, inp({ steer: 0.1 }), 1, true, DT);
    expect(o.steer).toBe(0.4);
    o = c.combine(old, inp({ steer: -0.2 }), 1, true, DT);
    expect(o).toMatchObject({ steer: -0.2, drift: false, throttle: 1 });
    expect(c.combine(old, inp({ brake: 1 }), 1, false, DT)).toMatchObject({ brake: 1, throttle: 0 });
    for (let i = 0; i < 1.1 / DT; i++) o = c.combine(old, inp(), 1, false, DT);
    expect(o).toMatchObject({ steer: 0, throttle: 0 });
  });
  it('sans action pendant 1 s : l’ancien rend la main', () => {
    const c = new RelaisCrew();
    let o = inp();
    for (let i = 0; i < 0.9 / DT; i++) o = c.combine(inp({ steer: 0.4 }), inp({ throttle: 1 }), 1, false, DT, true);
    expect(o).toMatchObject({ steer: 0.4, throttle: 1 });
    for (let i = 0; i < 0.2 / DT; i++) o = c.combine(inp({ steer: 0.4 }), inp(), 1, false, DT);
    expect(o.steer).toBe(0);
  });
  it('la touche Objet change de main à la fermeture de la zone, sur un nouvel appui', () => {
    const c = new RelaisCrew();
    c.combine(inp(), inp(), 0, true, DT);
    expect(c.combine(inp({ useItem: true }), inp(), 1, true, DT).useItem).toBe(false);
    expect(c.combine(inp(), inp({ useItem: true }), 1, true, DT).useItem).toBe(true);
    expect(c.combine(inp({ useItem: true }), inp(), 1, false, DT).useItem).toBe(false);
    c.combine(inp(), inp(), 1, false, DT);
    expect(c.combine(inp({ useItem: true }), inp(), 1, false, DT).useItem).toBe(true);
  });
  it('le pouvoir change de main avec l’objet, sur un nouvel appui', () => {
    const c = new RelaisCrew();
    const p = inp({ useSignature: true });
    c.combine(inp(), inp(), 0, true, DT);
    expect(c.combine(inp(), p, 1, true, DT).useSignature).toBe(true);
    expect(c.combine(p, inp(), 1, false, DT).useSignature).toBe(false);
    c.combine(inp(), inp(), 1, false, DT);
    expect(c.combine(p, inp(), 1, false, DT).useSignature).toBe(true);
    expect(c.combine(inp(), p, 1, false, DT).useSignature).toBe(false);
  });
  it('dans une course : un nouveau conducteur sans action ne fait pas ralentir le kart', () => {
    const slowest = (idle: boolean): number => {
      const r = new Rail();
      const c = new RelaisCrew();
      const k = r.race.karts[0];
      r.to(1, -0.2 * r.v);
      r.held = true;
      let min = Infinity;
      for (let i = 0; i < 1 / DT; i++) {
        Object.assign(r.inp, idle ? c.combine(inp({ throttle: 1 }), inp(), r.me.relais!.active, r.race.handoffOf(0)!.zone, DT) : inp({ throttle: 1 }));
        r.step();
        min = Math.min(min, k.speed);
      }
      expect(r.me.relais!.passes).toBe(1);
      return min;
    };
    expect(slowest(true)).toBeCloseTo(slowest(false), 5);
  });
});

describe('Relais : dernière course mémorisée', () => {
  const parse = (o: object) => parseLastRace(JSON.stringify({ characterId: 'merkel', characterId2: 'merz', trackId: 'test', difficulty: '150cc', laps: 4, players: 1, mode: 'relais', ...o }));
  it('garde les deux pilotes à un joueur comme à deux', () => {
    for (const players of [1, 2]) expect(parse({ players })).toMatchObject({ mode: 'relais', players, characterId: 'merkel', characterId2: 'merz', laps: 4 });
  });
  it('nombre de tours impossible : 4 ; même pilote deux fois : rien à rejouer', () => {
    expect(parse({ laps: 2 })?.laps).toBe(2);
    expect(parse({ laps: 3 })?.laps).toBe(4);
    expect(parse({ characterId2: 'merkel' })).toBeNull();
    expect(parse({ characterId2: undefined })).toBeNull();
  });
});
