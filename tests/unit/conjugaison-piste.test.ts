/**
 * Étape « Piste » du mode Conjugaison : tests 6 à 12 de docs/mode-conjugaison.md, §12, et cas limites du §11.
 * `CONJ_COURSES=100` : nombre de courses du test 11 (12 par défaut).
 */
import { Scene } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Difficulty, GameEvent, KartInput, TrackData } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import type { BotBrainFactory } from '../../src/core/fallbacks';
import { createBotBrain } from '../../src/ai/BotDriver';
import { getTrackSampler } from '../../src/ai/trackSampler';
import { createItemSystem } from '../../src/items/ItemSystem';
import { cachedLayout } from '../../src/coins/CoinSystem';
import { ConjugaisonMode, type ConjKart } from '../../src/conjugaison/ConjugaisonMode';
import { CONJ_DIFFICULTY, CONJ_GATE_EXCLUDE, CONJ_TRACKS_TOO_SHORT, conjGroup, excludedRanges, laneAt, laneLimits, placeGates } from '../../src/conjugaison/gates';
import { CONJ_RETRY_GAP, type Outcome, type Question } from '../../src/conjugaison/questions';
import { type ConjLevel } from '../../src/conjugaison/verbs';
import * as T from '../../src/physics/tuning';
import { TRACK_REGISTRY, trackVariants } from '../../src/track/registry';
import type { LilleTrack } from '../../src/track/cities/lille';
import { straightTrack } from './aiHelpers';
import { decorIn } from './helpers/gateClearance';
import { ringTrack } from './helpers/ringTrack';
import { fixedOpponents } from './helpers/roster';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const DT = T.FIXED_DT;
const GO: KartInput = { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false, useSignature: false };
const GROUPS: readonly ConjLevel[] = ['ce2', 'cm'];
const mod = (x: number, L: number): number => ((x % L) + L) % L;

interface Built {
  id: string;
  variant: string;
  track: TrackData;
}
const built: Built[] = [];
beforeAll(() => {
  for (const e of TRACK_REGISTRY)
    if (e.create && !e.meta.raceOnly) for (const v of trackVariants(e.meta)) built.push({ id: e.meta.id, variant: v, track: e.create({ variant: v }) });
  for (const b of built) b.track.setRoadHazards?.(false); // comme RaceManager en Conjugaison
}, 300_000);
const trackOf = (id: string): TrackData => (built.find((b) => b.id === id && b.variant === 'normal') as Built).track;

/** Force le résultat de chaque question : la voie est choisie au passage, le pilotage n'y change rien. */
function force(mode: ConjugaisonMode, pick: (q: Question) => Outcome): void {
  const m = mode as unknown as { answer(k: ConjKart, lane: number, time: number): void };
  const answer = m.answer.bind(mode);
  m.answer = (k, _lane, time) => {
    const q = mode.question as Question;
    const outcome = pick(q);
    answer(k, outcome === 'abstention' ? -1 : outcome === 'ok' ? q.correctLane : (q.correctLane + 1) % q.answers.length, time);
  };
}

describe('conjugaison : placement des portiques (test 6)', () => {
  it('respecte les conditions du §3.2 sur les 17 circuits et leurs variantes', () => {
    expect(new Set(built.map((b) => b.id)).size).toBe(17);
    const short: Record<string, ConjLevel[]> = {};
    for (const { id, variant, track } of built)
      for (const level of GROUPS) {
        const name = `${id} ${variant} ${level}`;
        const group = conjGroup(level);
        const { gates, enough } = placeGates(track, level);
        const L = track.length;
        if (!enough) (short[`${id}:${variant}`] ??= []).push(level);
        else expect(gates.length, name).toBeGreaterThanOrEqual(T.CONJ_GATES_MIN[group]);
        expect(gates.length, name).toBeLessThanOrEqual(T.CONJ_GATES_MAX[group]);
        const sampler = getTrackSampler(track);
        gates.forEach((s, i) => {
          if (gates.length > 1) expect(mod(gates[(i + 1) % gates.length] - s, L), name).toBeGreaterThanOrEqual(T.CONJ_GATE_GAP_MIN[group]);
          expect(1 / sampler.maxAbsCurvature(s - 45, 70), name).toBeGreaterThanOrEqual(60);
          expect(s, name).toBeGreaterThan(120);
          expect(s, name).toBeLessThan(L - 60);
          for (let d = -45; d <= 10; d += 1)
            for (const lat of [0, track.roadHalfWidth - 0.5, 0.5 - track.roadHalfWidth]) {
              const p = sampler.pointAt(s + d, lat, track.spawn.position.clone());
              expect(['road', 'dirt', 'cobbles'], `${name} ${s}${d}`).toContain(track.sampleGround(p.x, p.z)?.surface);
            }
          for (const r of track.ramps) {
            const from = track.project(r.position).t * L;
            expect(mod(from - s, L), name).toBeGreaterThan(50);
            expect(mod(s - (r.glide ? r.glide.landingT * L : from), L), name).toBeGreaterThan(r.glide ? 60 : 90);
          }
          for (const c of track.shortcuts ?? []) expect(mod(s - c.entryT * L + 40, L), name).toBeGreaterThan(mod((c.exitT - c.entryT) * L, L) + 80);
          for (const [a, b] of excludedRanges(track)) expect(s < a || s > b, name).toBe(true);
        });
      }
    // La carte des circuits lit cette liste : construire 16 circuits pour l'afficher serait trop long.
    const expected: Record<string, ConjLevel[]> = {};
    for (const { id, variant } of built) {
      const groups = GROUPS.filter((l) => CONJ_TRACKS_TOO_SHORT[conjGroup(l)].includes(id));
      if (groups.length > 0) expected[`${id}:${variant}`] = groups;
    }
    expect(short).toEqual(expected);
  });

  it('retire les tas de moules de la chaussée en Conjugaison, et les rend aux autres courses', () => {
    const t = (built.find((b) => b.id === 'lille' && b.variant === 'braderie') as Built).track as LilleTrack;
    const { x, z } = (t.braderie as NonNullable<LilleTrack['braderie']>).heaps.centers[0];
    expect(t.sampleGround(x, z)?.surface).not.toBe('offroad');
    t.setRoadHazards?.(true);
    expect(t.sampleGround(x, z)?.surface).toBe('offroad');
    t.setRoadHazards?.(false);
  });

  it('donne deux fois le même calcul, et le même en miroir', () => {
    for (const e of TRACK_REGISTRY.slice(0, 6)) {
      const again = e.create?.() as TrackData;
      for (const level of GROUPS) {
        const gates = placeGates(trackOf(e.meta.id), level).gates;
        expect(placeGates(again, level).gates).toEqual(gates);
        expect(placeGates((built.find((b) => b.id === e.meta.id && b.variant === 'mirror') as Built).track, level).gates).toEqual(gates);
      }
    }
  });

  it('ne traverse aucun décor, d’un mur à l’autre', () => {
    const names = new Set(built.map((b) => b.track.name));
    for (const key of Object.keys(CONJ_GATE_EXCLUDE)) expect(names.has(key), key).toBe(true);
    for (const { id, variant, track } of built) {
      if (variant === 'mirror') continue;
      const gates = [...new Set(GROUPS.flatMap((l) => (placeGates(track, l).enough ? placeGates(track, l).gates : [])))];
      const hits = decorIn(track, gates, { half: track.wallHalfWidth + 0.4, low: 3.2, high: 7, before: 0.3, after: 0.3 });
      gates.forEach((s, i) => expect(hits[i], `${id} ${variant} ${s} m`).toEqual([]));
    }
  });
});

describe('conjugaison : voies (test 8)', () => {
  it('sépare les voies et l’abstention à 0,35 m d’une limite', () => {
    expect(laneLimits('ce2', 9)).toEqual([0]);
    expect(laneLimits('college', 9)).toEqual([-3, 3]);
    for (const x of [-0.34, 0, 0.34]) expect(laneAt(x, [0])).toBe(-1);
    expect([-12, -0.36, 0.36, 12].map((x) => laneAt(x, [0]))).toEqual([0, 0, 1, 1]);
    expect([-12, -3.36, -3.34, -2.66, -2.64, 0, 2.64, 2.66, 3.34, 3.36, 12].map((x) => laneAt(x, [-3, 3]))).toEqual([0, 0, -1, -1, 1, 1, 1, -1, -1, 2, 2]);
  });

  it('juge la position au passage, en 50cc comme en Élysée', () => {
    for (const difficulty of ['50cc', 'elysee'] as const)
      for (const [lateral, lane] of [[-0.36, 0], [-0.34, -1], [0.34, -1], [0.36, 1]] as const) {
        const { race, k } = straight('ce2', difficulty);
        k.position.x = -lateral; // piste d'essai : la droite est du côté −X
        const m = race.conjugaison as ConjugaisonMode;
        while (m.history.length === 0) race.step(DT, GO);
        expect(m.history[0].lane, `${difficulty} ${lateral}`).toBe(lane);
        expect(m.history[0].outcome).toBe(lane < 0 ? 'abstention' : lane === m.history[0].question.correctLane ? 'ok' : 'ko');
      }
  });
});

/** Course seul sur une ligne droite de 2 km. */
function straight(level: ConjLevel, difficulty: Difficulty) {
  const race = new RaceManager(new Scene(), straightTrack(), { playerCharacterId: 'philippe', difficulty, bots: 0, seed: 4, skipCountdown: true, conjugaison: { level } });
  const k = race.karts[0];
  k.reset(k.position.set(0, 0, 0), 0);
  return { race, k };
}

describe('conjugaison : effets (test 9)', () => {
  /** Temps pour parcourir 250 m après le premier portique (ou le troisième, avec la série). */
  const time = (level: ConjLevel, difficulty: Difficulty, outcomes: readonly Outcome[]): number => {
    const { race, k } = straight(level, difficulty);
    const m = race.conjugaison as ConjugaisonMode;
    force(m, (q) => outcomes[q.id]);
    while (m.history.length < outcomes.length) race.step(DT, GO);
    const from = k.position.z;
    const t0 = race.raceTime;
    while (k.position.z < from + 250) race.step(DT, GO);
    return race.raceTime - t0;
  };
  it('fait gagner et perdre les durées prévues', () => {
    const rows: string[] = [];
    for (const [level, difficulty, lossMin, lossMax] of [['ce2', '50cc', 0.2, 0.45], ['cm', '100cc', 0.4, 0.8], ['academie', '150cc', 0.4, 0.8]] as const) {
      const base = time(level, difficulty, ['abstention']);
      const gain = base - time(level, difficulty, ['ok']);
      const streak = time(level, difficulty, ['ok', 'ok', 'abstention']) - time(level, difficulty, ['ok', 'ok', 'ok']);
      const loss = time(level, difficulty, ['ko']) - base;
      rows.push(`${level} ${difficulty} : +${gain.toFixed(2)} s, série +${streak.toFixed(2)} s, −${loss.toFixed(2)} s`);
      expect(gain, rows[rows.length - 1]).toBeGreaterThan(0.3);
      expect(gain).toBeLessThan(0.7);
      expect(streak).toBeGreaterThan(gain);
      expect(loss, rows[rows.length - 1]).toBeGreaterThan(lossMin);
      expect(loss).toBeLessThan(lossMax);
    }
    if (env.CONJ_MESURES) console.info(rows.join('\n'));
  });
});

/** Mode seul, avec des karts posés à la main : `move(i, m)` avance le kart i. */
function rail(level: ConjLevel, difficulty: Difficulty, n: number, seed = 1, laps = 3) {
  const track = ringTrack(300, 13);
  const L = track.length;
  const log: string[] = [];
  const karts = Array.from({ length: n }, () => ({
    trackT: 0, lateral: 3, vmax: 20, speed: 20, respawnCount: 0,
    applyBoost: (d: number) => void log.push(`turbo ${d}`), cancelBoost: () => void log.push('coupe'), applySlow: (d: number, m: number) => void log.push(`frein ${d} ${m}`),
  }));
  const racers = karts.map(() => ({ finished: false, lap: 1, progress: 0 }));
  const events: GameEvent[] = [];
  const mode = new ConjugaisonMode({ level }, track, racers as never, karts as never, laps, difficulty, seed, (e) => events.push(e));
  const pos = karts.map(() => 0);
  const move = (i: number, d: number): void => {
    pos[i] += d;
    karts[i].trackT = mod(pos[i], L) / L;
    racers[i].progress = pos[i];
  };
  /** Avance le joueur jusqu'à `to` m, par pas de 2 m. */
  const drive = (to: number): void => {
    while (pos[0] < to) {
      move(0, Math.min(2, to - pos[0]));
      mode.step(0.1, 0);
    }
  };
  return { mode, karts, racers, events, log, move, drive, L };
}

describe('conjugaison : bots (test 10)', () => {
  it('réussissent selon la table, sans lien avec leur voie', () => {
    for (const level of GROUPS)
      for (const difficulty of ['50cc', '100cc', '150cc', 'elysee'] as const) {
        const { mode, karts, move } = rail(level, difficulty, 8, 77);
        const left = [0, 0];
        const right = [0, 0];
        let before = 0;
        while (left[0] + right[0] < 10_000)
          for (let i = 1; i < 8; i++) {
            karts[i].lateral = (mode.passed[i] + i) % 2 ? 4 : -4;
            const side = karts[i].lateral < 0 ? left : right;
            before = mode.succeeded[i];
            const passed = mode.passed[i];
            move(i, 4);
            (mode as unknown as { advance(i: number, t: number): void }).advance(i, 0);
            side[0] += mode.passed[i] - passed;
            side[1] += mode.succeeded[i] - before;
          }
        const p = T.CONJ_BOT_SUCCESS[conjGroup(level)][difficulty];
        const name = `${level} ${difficulty}`;
        expect(Math.abs((left[1] + right[1]) / (left[0] + right[0]) - p), name).toBeLessThan(0.02);
        expect(Math.abs(left[1] / left[0] - right[1] / right[0]), name).toBeLessThan(0.04);
      }
  });
});

describe('conjugaison : déroulement et cas limites (§11)', () => {
  it('affiche la première question dès le départ, les suivantes à l’heure et après le message', () => {
    const { mode, drive, karts } = rail('ce2', '50cc', 1);
    expect(mode.visible).toBe(true);
    expect(mode.question?.tense).toBe('present');
    karts[0].lateral = mode.question?.correctLane === 0 ? 4 : -4;
    drive(mode.gates[0] + 2);
    expect(mode.last?.outcome).toBe('ko');
    expect(mode.visible).toBe(false);
    expect(mode.messageTime).toBeGreaterThan(T.CONJ_MSG_KO_TIME - 0.3); // deux pas de 0,1 s
    mode.prepare();
    expect(mode.question?.id).toBe(1);
    drive(mode.gates[1] - 12 * 20 - 3);
    expect(mode.visible).toBe(false);
    drive(mode.gates[1] - 12 * 20 + 3);
    expect(mode.visible).toBe(true);
    expect(mode.timeLeft).toBeCloseTo(12, 0);
  });

  it('compte la série, l’abstention et les effets', () => {
    const { mode, drive, log } = rail('ce2', '50cc', 1);
    const plan: Outcome[] = ['ok', 'ok', 'ok', 'abstention', 'ok', 'ko'];
    force(mode, (q) => plan[q.id]);
    let gate = 0;
    const next = (): void => {
      drive(Math.floor(gate / mode.gates.length) * 2 * Math.PI * 300 + mode.gates[gate % mode.gates.length] + 4);
      gate++;
    };
    for (let i = 0; i < plan.length; i++) next();
    expect(log).toEqual(['turbo 1.2', 'turbo 1.2', 'turbo 1.6', 'turbo 1.2', 'coupe', 'frein 0.8 0.75']);
    expect(mode.history.map((h) => h.streak)).toEqual([1, 2, 3, 0, 1, 0]);
    expect([mode.correct, mode.bestStreak, mode.streak]).toEqual([4, 3, 0]);
  });

  it('ne rejuge ni après un demi-tour, ni en marche arrière', () => {
    const { mode, drive, move } = rail('ce2', '50cc', 1);
    drive(mode.gates[0] + 6);
    expect(mode.history).toHaveLength(1);
    for (let i = 0; i < 10; i++) {
      move(0, -2);
      mode.step(DT, 0);
    }
    drive(mode.gates[0] + 20);
    expect(mode.history).toHaveLength(1);
    expect(mode.gate).toBe(1);
  });

  it('annule la question si le kart est replacé au-delà du portique, garde la question s’il est replacé avant', () => {
    const { mode, drive, move, karts, events } = rail('ce2', '50cc', 1);
    force(mode, () => 'ok');
    drive(mode.gates[0] + 4);
    mode.prepare();
    drive(mode.gates[1] - 20);
    const q = mode.question;
    move(0, -30);
    karts[0].respawnCount++;
    mode.step(DT, 0);
    expect(mode.question).toBe(q);
    drive(mode.gates[1] - 1);
    move(0, 3);
    karts[0].respawnCount++;
    mode.step(DT, 0);
    expect([mode.history.length, mode.cancelled, mode.streak, mode.gate]).toEqual([1, 1, 1, 2]);
    expect(events[events.length - 1].conj).toBe('annulee');
    mode.prepare();
    expect(mode.question).not.toBe(q);
  });

  it('ne pose plus de question après le dernier portique', () => {
    const { mode, drive, L } = rail('ce2', '50cc', 1, 1, 1);
    drive(L - 10);
    mode.prepare();
    expect(mode.history).toHaveLength(mode.gates.length);
    expect([mode.question, mode.visible, mode.pendingGate]).toEqual([null, false, -1]);
  });

  it('fait revenir une faute une seule fois, après au moins 2 autres questions (test 12)', () => {
    const { mode, drive, L } = rail('ce2', '50cc', 1, 9, 8);
    force(mode, () => 'ko');
    drive(8 * L - 10);
    const seen = new Map<string, Question[]>();
    for (const h of mode.history) seen.set(h.question.label, [...(seen.get(h.question.label) ?? []), h.question]);
    for (const list of seen.values()) {
      expect(list.length).toBeLessThanOrEqual(2);
      if (list.length === 2) {
        expect(list[1].retry).toBe(true);
        expect(list[1].id - list[0].id).toBeGreaterThan(CONJ_RETRY_GAP);
      }
    }
    expect([...seen.values()].filter((l) => l.length === 2).length).toBeGreaterThan(5);
  });
});

/** Pilotes de la course : `player` est le pilote d'essai du joueur (`skill` et ligne du tirage remplacés). */
function drivers(skill: number, offset: number, seed: number): BotBrainFactory {
  return (o) => createBotBrain(o.seed === seed + 1 ? { ...o, skill, lineOffset: offset } : o);
}

function raceOn(track: TrackData, level: ConjLevel, difficulty: Difficulty, seed: number, skill: number, bots?: number, laps?: number): RaceManager {
  const race = new RaceManager(
    new Scene(), track, { playerCharacterId: 'philippe', difficulty, seed, bots, laps, conjugaison: { level }, opponentIds: fixedOpponents('philippe', seed) },
    { createBotBrain: drivers(skill, ((seed % 4) - 1.5) * 1.6, seed), createItemSystem },
  );
  race.setAutopilot(0, true);
  return race;
}

describe('conjugaison : courses entières', () => {
  it('laisse le temps de lire (test 7)', () => {
    const rows: string[] = [];
    // « college » roule comme « cm » (mêmes portiques, même cylindrée, même plancher) : une seule des deux.
    expect([conjGroup('college'), CONJ_DIFFICULTY.college]).toEqual([conjGroup('cm'), CONJ_DIFFICULTY.cm]);
    for (const level of ['ce2', 'cm', 'academie'] as const) {
      const floor = { ce2: 8, cm: 5.5, academie: 4.5 }[level];
      const times: number[] = [];
      for (const { id, variant, track } of built) {
        if (variant !== 'normal' || !placeGates(track, level).enough) continue;
        // 2 tours : le premier, puis le passage de la ligne ; un troisième repose les mêmes portiques.
        const race = raceOn(track, level, CONJ_DIFFICULTY[level], 5, 1, 0, 2);
        const m = race.conjugaison as ConjugaisonMode;
        force(m, (q) => (q.id % 2 ? 'ko' : 'ok'));
        for (let i = 0; i < 400 / DT && !race.player.finished; i++) {
          race.step(DT, race.player.input);
          race.karts[0].coinSpeedMult = 1 + T.COIN_MAX * T.COIN_SPEED_PER_COIN; // toujours 10 pièces
          track.update?.(DT, i * DT);
        }
        expect(race.player.finished, id).toBe(true);
        expect(m.cancelled, id).toBe(0);
        expect(m.history.length, id).toBe(2 * m.gates.length);
        times.push(...m.shownFor.slice(1));
        expect(Math.min(...m.shownFor.slice(1)), `${level} ${id}`).toBeGreaterThanOrEqual(floor);
      }
      times.sort((a, b) => a - b);
      rows.push(`${level} : lecture ${times[0].toFixed(1)} s au moins, ${times[times.length >> 1].toFixed(1)} s médiane (${times.length} questions)`);
    }
    if (env.CONJ_MESURES) console.info(rows.join('\n'));
  });

  it('n’a ni objet, ni pouvoir, ni jauge, ni pièce avant un portique (test 12)', () => {
    const track = trackOf('hambourg');
    const race = raceOn(track, 'ce2', '50cc', 3, 0.35);
    const m = race.conjugaison as ConjugaisonMode;
    const L = track.length;
    const events: GameEvent[] = [];
    for (const p of race.coins.layout.positions) {
      const s = track.project(p).t * L;
      for (const g of m.gates) expect(mod(s - g + 60, L)).toBeGreaterThan(70);
    }
    const normal = cachedLayout(track).positions;
    expect(race.coins.layout.positions.every((p) => normal.includes(p))).toBe(true);
    expect(race.coins.fixedCount).toBeGreaterThan(20);
    for (let i = 0; i < 60 / DT; i++) {
      race.step(DT, race.player.input);
      if (i === 2000) for (const r of race.racers) race.forceUse(r.id, 'signature');
      race.drainEvents((e) => events.push(e));
      for (const r of race.racers) if (r.item || r.rouletteTime > 0 || r.signatureCharge > 0 || r.signatureActiveTime > 0) throw new Error('objet ou pouvoir');
    }
    expect(events.filter((e) => ['itemGet', 'itemUse', 'hit', 'signature'].includes(e.type))).toEqual([]);
    expect(events.some((e) => e.type === 'conjugaison' && e.conj === 'question')).toBe(true);
  });

  it('laisse gagner un enfant moyen (test 11)', () => {
    const races = Number(env.CONJ_COURSES ?? 12);
    const rate = Number(env.CONJ_REUSSITE ?? 0.6);
    const ids = [...new Set(built.map((b) => b.id))].filter((id) => placeGates(trackOf(id), 'ce2').enough);
    const ranks: number[] = [];
    let ok = 0;
    let asked = 0;
    for (let n = 0; n < races; n++) {
      const track = trackOf(ids[n % ids.length]);
      const race = raceOn(track, 'ce2', '50cc', 1000 + n * 37, 0.35);
      const m = race.conjugaison as ConjugaisonMode;
      let x = 1000 + n * 7;
      force(m, () => {
        x = (Math.imul(x, 1103515245) + 12345) >>> 0;
        return ((x >>> 8) % 10_000) / 10_000 < rate ? 'ok' : 'ko';
      });
      for (let i = 0; i < 500 / DT && !race.player.finished; i++) {
        race.step(DT, race.player.input);
        track.update?.(DT, i * DT);
      }
      expect(race.player.finished).toBe(true);
      ranks.push(race.player.rank);
      ok += m.correct;
      asked += m.history.length;
    }
    const top4 = ranks.filter((r) => r <= 4).length;
    if (env.CONJ_MESURES)
      console.info(`${races} courses, ${((100 * ok) / asked).toFixed(0)} % de bonnes réponses : 4 premiers ${top4}, victoires ${ranks.filter((r) => r === 1).length}, place moyenne ${(ranks.reduce((a, b) => a + b, 0) / races).toFixed(2)}, places ${[1, 2, 3, 4, 5, 6, 7, 8].map((r) => ranks.filter((v) => v === r).length)}`);
    expect(top4 / races).toBeGreaterThanOrEqual(0.5);
    // 12 courses entières : plus de 60 s sur la machine de publication. Le nombre reste : c'est lui qui rend le taux lisible.
  }, 240_000);
});
