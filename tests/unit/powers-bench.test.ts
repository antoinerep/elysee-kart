/**
 * Banc d'équilibrage des pouvoirs (long, hors suite) : POWERS_BENCH=1 npx vitest run tests/unit/powers-bench.test.ts
 *
 * Courses jumelles : mêmes graines, même pilote, ni objets ni autres pouvoirs. Le bot testé choisit son moment ; dans la
 * jumelle, l'activation est supprimée au même pas. Gain = avance prise sur la moyenne des 7 rivaux (s) et places, 8 s après.
 * BENCH_IDS=roussel,merz limite aux pouvoirs cités ; BENCH_SEEDS=2 (6 par défaut) réduit l'échantillon. BENCH_BLOCK=0.5 : le bouclier du bot encaisse un coup 0,5 s après
 * l'activation (Bravitude ne rapporte rien si personne ne tire). Dans la jumelle, sans bouclier, il ne se passe rien.
 * BENCH_ITEM=revolution : donnée dès que le bot est 5e ou moins bien placé ; mesure aussi ce que perdent les karts mis en cage.
 * BENCH_RARE=5 (avec POWERS_BENCH) : fréquence de la Révolution et du Coup d'État, sur 5 courses complètes par circuit, à 8 et à 12 karts.
 * BENCH_ITEM=valise:win,valise:lose,fusee : même mesure pour un objet (Grosse Valise : résultat imposé), donné au bot au même moment.
 */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import type { ItemKind } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import { createBotBrain } from '../../src/ai/BotDriver';
import { createItemSystem } from '../../src/items/ItemSystem';
import { BUILT_IN_POWERS, POWERS } from '../../src/items/powers';
import { REVOLUTION_MIN_RANK } from '../../src/items/itemTuning';
import { coupChance } from '../../src/items/coup';
import { revolutionChance } from '../../src/items/revolution';
import { FIXED_DT } from '../../src/physics/tuning';
import { benchTracks } from './helpers/aiBench';

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
/** Sortie directe : Vitest masque la console des tests réussis dans cette configuration. */
const log = (s: string): void => void (globalThis as unknown as { process: { stdout: { write(s: string): void } } }).process.stdout.write(`${s}\n`);
const WINDOW = Number(env.BENCH_WINDOW ?? 8);
const BLOCK = env.BENCH_BLOCK ? Math.round(Number(env.BENCH_BLOCK) / FIXED_DT) : -1;
const ITEMS = env.BENCH_ITEM?.split(',');
const SEEDS = Number(env.BENCH_SEEDS ?? 6);
const SUBJECTS = [1, 3, 5, 7];
const tracks = benchTracks().slice(0, 5);

interface Sample {
  fireStep: number;
  ahead: number;
  rank: number;
  /** Révolution : progression et place de chacun, et qui a été mis en cage. */
  all?: { progress: number; rank: number; caged: boolean }[];
}

/** `suppress` : pas auquel l'activation est annulée (jumelle), −1 = course normale. */
function run(make: () => ReturnType<(typeof tracks)[number]['make']>, id: string, subject: number, seed: number, at: number, suppress: number): Sample | null {
  let n = 0;
  let fired = -1;
  const rm = new RaceManager(new Scene(), make(), { playerCharacterId: 'philippe', difficulty: '150cc', demo: true, seed, skipCountdown: true }, {
    createBotBrain,
    createItemSystem: (ctx) => {
      const s = createItemSystem(ctx, { seed });
      const base = s.update.bind(s);
      s.update = (dt, c) => {
        for (const r of c.racers) {
          r.item = null;
          if (r.id !== subject || fired >= 0 || n * FIXED_DT < at) r.signatureCharge = 0;
          else r.signatureCharge = 1;
        }
        const me = c.racers[subject];
        if (suppress >= 0 && n >= suppress && fired < 0) {
          me.signatureCharge = 0;
          fired = n;
        }
        const armed = me.signatureCharge >= 1;
        if (BLOCK >= 0 && fired >= 0 && n === fired + BLOCK && me.shieldTime > 0) (s as unknown as { guard(t: typeof me, by: number, trap: boolean, blast: boolean): number }).guard(me, (subject + 1) % c.racers.length, false, false);
        base(dt, c);
        if (armed && me.signatureCharge < 1) fired = n;
      };
      return s;
    },
  });
  const me = rm.racers[subject];
  me.character = { ...me.character, signature: { ...me.character.signature, id } };
  for (; n < 60 / FIXED_DT; n++) {
    rm.step(FIXED_DT, rm.player.input);
    if (fired >= 0 && n >= fired + WINDOW / FIXED_DT) {
      let sum = 0;
      for (const r of rm.racers) if (r !== me) sum += r.progress;
      return { fireStep: fired, ahead: me.progress - sum / 7, rank: me.rank };
    }
  }
  return null;
}

/** Même jumelle pour un objet : `what` = `fusee`, `valise:win`, `valise:lose`… */
function runItem(make: () => ReturnType<(typeof tracks)[number]['make']>, what: string, subject: number, seed: number, at: number, suppress: number): Sample | null {
  const [kind, result] = what.split(':') as [ItemKind, string | undefined];
  let n = 0;
  let fired = -1;
  const back = kind === 'revolution' ? REVOLUTION_MIN_RANK : 1;
  const rm = new RaceManager(new Scene(), make(), { playerCharacterId: 'philippe', difficulty: '150cc', demo: true, seed, skipCountdown: true }, {
    createBotBrain,
    createItemSystem: (ctx) => {
      const s = createItemSystem(ctx, { seed });
      if (result) (s as unknown as { suitcase: { rng: () => number } }).suitcase.rng = () => (result === 'win' ? 0 : 0.999);
      const base = s.update.bind(s);
      s.update = (dt, c) => {
        for (const r of c.racers) {
          r.signatureCharge = 0;
          r.item = r.id === subject && fired < 0 && n * FIXED_DT >= at && r.rank >= back ? kind : null;
        }
        const me = c.racers[subject];
        if (suppress >= 0 && n >= suppress && fired < 0) {
          me.item = null;
          fired = n;
        }
        const armed = me.item !== null;
        base(dt, c);
        if (armed && me.item === null) fired = n;
      };
      return s;
    },
  });
  const me = rm.racers[subject];
  for (; n < 60 / FIXED_DT; n++) {
    rm.step(FIXED_DT, rm.player.input);
    if (fired >= 0 && n >= fired + WINDOW / FIXED_DT) {
      let sum = 0;
      for (const r of rm.racers) if (r !== me) sum += r.progress;
      return { fireStep: fired, ahead: me.progress - sum / 7, rank: me.rank, all: rm.racers.map((r, i) => ({ progress: r.progress, rank: r.rank, caged: rm.karts[i].cageCount > 0 })) };
    }
  }
  return null;
}

describe.runIf(env.POWERS_BENCH && ITEMS)('équilibrage des objets', () => {
  it('gain par usage', () => {
    for (const what of ITEMS ?? []) {
      const g: number[] = [];
      let places = 0;
      const lost: number[] = [];
      let lostPlaces = 0;
      for (const t of tracks)
        for (const subject of SUBJECTS)
          for (let seed = 1; seed <= SEEDS; seed++) {
            const at = 8 + ((seed * 7 + subject * 3) % 12);
            const a = runItem(t.make, what, subject, seed, at, -1);
            if (!a) continue;
            const b = runItem(t.make, what, subject, seed, at, a.fireStep)!;
            g.push((a.ahead - b.ahead) / 27);
            places += b.rank - a.rank;
            a.all!.forEach((x, i) => {
              if (what !== 'revolution' || !x.caged) return;
              lost.push((x.progress - b.all![i].progress) / 27);
              lostPlaces += b.all![i].rank - x.rank;
            });
          }
      const m = g.reduce((x, y) => x + y, 0) / g.length;
      const sd = Math.sqrt(g.reduce((x, y) => x + (y - m) ** 2, 0) / (g.length - 1));
      log(`${what.padEnd(12)} ${m.toFixed(2)} s ± ${(sd / Math.sqrt(g.length)).toFixed(2)}  ${(places / g.length).toFixed(2)} places  (${g.length} usages)`);
      if (lost.length) log(`  mis en cage ${(lost.reduce((x, y) => x + y, 0) / lost.length).toFixed(2)} s, ${(lostPlaces / lost.length).toFixed(2)} places  (${(lost.length / g.length).toFixed(2)} par usage)`);
    }
  }, 3_600_000);
});

describe.runIf(env.POWERS_BENCH && env.BENCH_RARE)('fréquence des objets très rares', () => {
  it('tirages rares par course complète', () => {
    for (const bots of [7, 11]) {
      const tries: number[] = [];
      const coups: number[] = [];
      for (const t of tracks)
        for (let seed = 1; seed <= Number(env.BENCH_RARE); seed++) {
          const rm = new RaceManager(new Scene(), t.make(), { playerCharacterId: 'philippe', difficulty: '150cc', demo: true, seed, skipCountdown: true, bots }, { createBotBrain, createItemSystem });
          const rev = (rm.items as unknown as { revolution: { tries: number; rng: () => number } }).revolution;
          const coup = (rm.items as unknown as { coup: { tries: number; rng: () => number } }).coup;
          coup.rng = rev.rng = () => 1; // jamais gagné : on compte les tirages permis
          for (let n = 0; n < 400 / FIXED_DT && !rm.racers.every((r) => r.finished); n++) rm.step(FIXED_DT, rm.player.input);
          tries.push(rev.tries);
          coups.push(coup.tries);
        }
      for (const [name, list, chance] of [['Révolution', tries, revolutionChance(bots + 1, bots + 1)], ['Coup d’État', coups, coupChance(bots + 1, bots + 1)]] as const) {
        const mean = list.reduce((a, b) => a + b, 0) / list.length;
        const p = list.reduce((a, b) => a + 1 - (1 - chance) ** b, 0) / list.length;
        log(`${name}, ${bots + 1} karts : ${mean.toFixed(1)} tirages permis (${Math.min(...list)} à ${Math.max(...list)}), ${(p * 100).toFixed(1)} % des courses, 1 sur ${(1 / p).toFixed(1)}  (${list.length} courses)`);
      }
    }
  }, 3_600_000);
});

describe.runIf(env.POWERS_BENCH && !ITEMS && !env.BENCH_RARE)('équilibrage des pouvoirs', () => {
  it('gain par activation, comparé aux neuf premiers', () => {
    const only = env.BENCH_IDS?.split(',');
    const rows: { id: string; s: number; se: number; places: number; used: number }[] = [];
    for (const id of [...BUILT_IN_POWERS, ...Object.keys(POWERS)]) {
      if (only && !only.includes(id)) continue;
      const g: number[] = [];
      const p: number[] = [];
      let total = 0;
      for (const t of tracks)
        for (const subject of SUBJECTS)
          for (let seed = 1; seed <= SEEDS; seed++) {
            total++;
            const at = 8 + ((seed * 7 + subject * 3) % 12);
            const a = run(t.make, id, subject, seed, at, -1);
            if (!a) continue;
            const b = run(t.make, id, subject, seed, at, a.fireStep)!;
            g.push((a.ahead - b.ahead) / 27);
            p.push(b.rank - a.rank);
          }
      const m = g.reduce((x, y) => x + y, 0) / g.length;
      const sd = Math.sqrt(g.reduce((x, y) => x + (y - m) ** 2, 0) / (g.length - 1));
      const row = { id, s: m, se: sd / Math.sqrt(g.length), places: p.reduce((x, y) => x + y, 0) / p.length, used: g.length / total };
      rows.push(row);
      log(`${id.padEnd(12)} ${row.s.toFixed(2)} s ± ${row.se.toFixed(2)}  ${row.places.toFixed(2)} places  utilisé ${(row.used * 100).toFixed(0)} %`);
    }
    if (only) return;
    const best = Math.max(...rows.filter((r) => BUILT_IN_POWERS.includes(r.id)).map((r) => r.s));
    for (const r of rows) if (!BUILT_IN_POWERS.includes(r.id)) expect(r.s, r.id).toBeLessThanOrEqual(best * 1.1);
  }, 3_600_000);
});
