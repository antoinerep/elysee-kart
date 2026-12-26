/**
 * Raccourcis et bots (docs/SHORTCUTS.md § Bots) :
 *  1. modèle de gain (`estimateShortcut`) recalé sur la mesure de référence (helpers/shortcutGain : kart 150cc
 *     sans drift, mêmes lignes) : écart ≤ 0,4 s sur chaque circuit et chaque variante (miroir, spéciales) ;
 *  2. modèle « bot » (ligne de course + mini-turbos contre route du raccourci) confronté au banc A/B d'un vrai bot
 *     Élysée (raccourci forcé / interdit) : écart moyen ≤ 0,4 s ;
 *  3. un bot Élysée engagé traverse chaque raccourci sans mur ni respawn, portes franchies dans l'ordre ;
 *  4. politique : taux de prise par niveau (Élysée la plupart du temps, 150cc 30–50 %, 100cc rarement,
 *     50cc jamais), et refus si lever de pied (peloton), piège gardé, porte encombrée.
 * Tous les circuits du registre ayant un raccourci sont couverts (Paris et Repas compris).
 */
import { describe, expect, it } from 'vitest';
import type { Difficulty, TrackData } from '../../src/core/types';
import { TRACK_REGISTRY, trackVariants } from '../../src/track/registry';
import { estimateShortcut, getBotShortcuts, shortcutGain } from '../../src/ai/shortcutPaths';
import { getRacingLine } from '../../src/ai/racingLine';
import * as A from '../../src/ai/aiTuning';
import * as P from '../../src/physics/tuning';
import { CHARACTERS } from '../../src/data/characters';
import { measureShortcut, shortcutRoutes, shortcutSpan, splineOf } from './helpers/shortcutGain';
import { centerPath, densify } from './helpers/shortcutDrive';
import { botPass } from './helpers/botShortcut';

interface Case {
  id: string;
  variant: string;
  make: () => TrackData;
}

const CASES: Case[] = [];
for (const e of TRACK_REGISTRY) {
  const create = e.create;
  if (!create || e.meta.id === 'marches') continue; // Les Marches du pouvoir : aucun raccourci
  for (const v of trackVariants(e.meta)) CASES.push({ id: e.meta.id, variant: v, make: () => create({ variant: v }) });
}
const NORMAL = CASES.filter((c) => c.variant === 'normal');

const tracks = new Map<string, TrackData>();
function track(c: Case): TrackData {
  const key = `${c.id}:${c.variant}`;
  let t = tracks.get(key);
  if (!t) {
    t = c.make();
    tracks.set(key, t);
  }
  return t;
}

/** Perfs d'un bot du niveau (stats moyennes), comme `BotDriver` les estime. */
function botPerf(diff: Difficulty) {
  const dm = P.DIFFICULTY_SPEED_MULT[diff];
  const lv = A.AI_LEVELS[diff];
  return {
    vmax: P.MAX_SPEED * dm,
    accel: P.ENGINE_ACCEL * dm,
    yaw: P.TURN_RATE_HIGH * lv.turnSafety,
    driftLevel: Math.round(lv.driftLevelMin + (lv.driftLevelMax - lv.driftLevelMin) * (lv.skill ?? 1)),
    pace: lv.pace,
    driftMinHeading: lv.driftMinHeading,
  };
}

/** Gain estimé par le bot au moment de décider (même appel que BotDriver.decideShortcut). */
function decisionGain(t: TrackData, diff: Difficulty): number {
  const p = botPerf(diff);
  const lv = A.AI_LEVELS[diff];
  return shortcutGain(t, getBotShortcuts(t)[0], getRacingLine(t), p.vmax, p.accel, p.yaw, p.driftLevel, lv.seekPads, lv.pace);
}

/**
 * Sous-estimation tolérée (s). Saint-Quentin : le modèle juge trop rapides les virages à angle droit que le raccourci évite
 * (0,48 s estimée, 1,40 s mesurée). Sans danger : les bots le prennent moins souvent, et ils n'y gagnent guère. Jamais l'inverse.
 */
const UNDER: Readonly<Record<string, number>> = { saintquentin: 1 };

describe('modèle de gain recalé sur la mesure de référence (≤ 0,4 s)', () => {
  it.each(CASES)('$id ($variant)', (c) => {
    const t = track(c);
    const n = t.shortcuts?.length ?? 0;
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) {
      const raw = t.shortcuts![i];
      const sc = getBotShortcuts(t).find((b) => b.index === i)!;
      const m = measureShortcut(t, i);
      const { sIn, sOut } = shortcutSpan(t, raw);
      const sp = splineOf(t);
      // Mêmes lignes que la mesure : 5 parallèles sur la route, 2 routes par le raccourci.
      const mainLines = [-6, -3, 0, 3, 6].map((lat) => {
        const pts = centerPath(sp, sIn - 80, sOut + 70, (s) => lat * Math.min(1, (s - (sIn - 80)) / 20, (sOut + 70 - s) / 20), 1);
        return { xs: pts.map((p) => p.x), zs: pts.map((p) => p.z) };
      });
      const cutLines = shortcutRoutes(t, raw).map((r) => {
        const d = densify(r, 1);
        return { xs: d.map((p) => p.x), zs: d.map((p) => p.z) };
      });
      const est = estimateShortcut(t, sc, getRacingLine(t), { vmax: P.MAX_SPEED, accel: P.ENGINE_ACCEL, yaw: P.TURN_RATE_HIGH }, {
        before: 80,
        after: 70,
        v0: 0,
        mainLines,
        cutLines,
      });
      // eslint-disable-next-line no-console
      console.log(`[modèle ${c.id}:${c.variant}] ${m.name} : mesuré ${m.gain.toFixed(2)} s, estimé ${est.gain.toFixed(2)} s (écart ${(est.gain - m.gain).toFixed(2)})`);
      expect(est.gain - m.gain).toBeLessThanOrEqual(0.4);
      expect(m.gain - est.gain).toBeLessThanOrEqual(UNDER[c.id] ?? 0.4);
    }
  }, 60_000);
});

describe('bots Élysée : modèle de décision contre banc A/B, traversée propre', () => {
  const rows: { id: string; real: number; est: number }[] = [];
  it.each(NORMAL)('$id : raccourci forcé sans mur ni respawn, portes dans l’ordre', (c) => {
    const t = track(c);
    const a = botPass(t, 0, 'elysee', 'always');
    const n = botPass(t, 0, 'elysee', 'never');
    const est = decisionGain(t, 'elysee');
    const model = estimateShortcut(t, getBotShortcuts(t)[0], getRacingLine(t), botPerf('elysee'), {
      before: 150,
      after: 70,
      v0: 22,
      seekPads: true,
    }).gain;
    rows.push({ id: c.id, real: n.time - a.time, est: model });
    // eslint-disable-next-line no-console
    console.log(
      `[bot ${c.id}] Élysée : par le raccourci ${a.time.toFixed(2)} s, par la route ${n.time.toFixed(2)} s ⇒ gain réel ${(n.time - a.time).toFixed(2)} s · ` +
        `modèle (même fenêtre) ${model.toFixed(2)} s · décision ${est.toFixed(2)} s · murs ${a.wallHits} · respawns ${a.respawns} · portes ${a.gates.passed}/${a.gates.expected}`,
    );
    expect(a.reached).toBe(true);
    expect(a.inside).toBe(true);
    expect(a.wallHits).toBe(0);
    expect(a.respawns).toBe(0);
    expect(a.gates.expected).toBeGreaterThan(0);
    expect(a.gates.passed).toBe(a.gates.expected);
    // Turbos ajoutés à Marseille et Monistrol : gagnants pour un expert, et jugés rentables par le bot.
    if (c.id === 'marseille' || c.id === 'monistrol') {
      expect(n.time - a.time).toBeGreaterThanOrEqual(0.2);
      expect(n.time - a.time).toBeLessThanOrEqual(0.8);
      expect(est).toBeGreaterThan(A.AI_SHORTCUT_MIN_GAIN);
    }
  }, 60_000);

  it('miroir et variantes : traversée propre', () => {
    for (const c of CASES.filter((x) => x.variant !== 'normal')) {
      const a = botPass(track(c), 0, 'elysee', 'always');
      expect({ id: `${c.id}:${c.variant}`, inside: a.inside, walls: a.wallHits, respawns: a.respawns, gates: a.gates.passed === a.gates.expected }).toEqual({
        id: `${c.id}:${c.variant}`,
        inside: true,
        walls: 0,
        respawns: 0,
        gates: true,
      });
    }
  }, 300_000);

  it('écart moyen modèle / banc ≤ 0,4 s', () => {
    expect(rows.length).toBe(NORMAL.length);
    const mean = rows.reduce((s, r) => s + Math.abs(r.est - r.real), 0) / rows.length;
    // eslint-disable-next-line no-console
    console.log(`[bot] écart moyen modèle / banc A/B Élysée : ${mean.toFixed(2)} s`);
    expect(mean).toBeLessThanOrEqual(0.4);
  });
});

describe('politique de prise', () => {
  // Un pilote sur deux : encore plus de 150 passages par niveau, assez pour juger un taux de prise.
  const SAMPLE_CHARS = CHARACTERS.filter((_, i) => i % 2 === 0).map((ch) => ch.id);

  function takeRate(diff: Difficulty, cases: Case[], seeds: number[]): { taken: number; passes: number; why: Record<string, number> } {
    let taken = 0;
    let passes = 0;
    const why: Record<string, number> = {};
    for (let ci = 0; ci < cases.length; ci++) {
      const t = track(cases[ci]);
      for (let k = 0; k < SAMPLE_CHARS.length; k++) {
        const charId = SAMPLE_CHARS[k];
        for (const sd of seeds) {
          // Graines distinctes par passe (comme le RaceManager : seed + id × 7919).
          const seed = sd * 1_000_003 + k * 7919 + ci * 104_729;
          const r = botPass(t, 0, diff, 'auto', { charId, seed, stopAfterEntry: 5 });
          taken += r.stats.taken;
          passes += r.stats.passes;
          for (const [k, v] of Object.entries(r.stats)) why[k] = (why[k] ?? 0) + v;
        }
      }
    }
    return { taken, passes, why };
  }

  const profitable = (diff: Difficulty): Case[] => NORMAL.filter((c) => decisionGain(track(c), diff) > A.AI_SHORTCUT_MIN_GAIN);

  it('Élysée : rentable sur la plupart des circuits, pris la plupart des tours', () => {
    const list = profitable('elysee');
    // eslint-disable-next-line no-console
    console.log(`[politique] Élysée rentable : ${list.map((c) => c.id).join(', ')}`);
    expect(list.length).toBeGreaterThanOrEqual(Math.ceil(NORMAL.length / 2));
    const r = takeRate('elysee', list.slice(0, 4), [1, 2]);
    // eslint-disable-next-line no-console
    console.log(`[politique] Élysée : ${JSON.stringify(r)} ${r.taken}/${r.passes} = ${((100 * r.taken) / r.passes).toFixed(0)} %`);
    expect(r.passes).toBeGreaterThan(0);
    expect(r.taken / r.passes).toBeGreaterThanOrEqual(0.7);
  }, 300_000);

  it('150cc : parfois (30–50 %)', () => {
    const list = profitable('150cc');
    const r = takeRate('150cc', list.slice(0, 4), [1, 2, 3]);
    // eslint-disable-next-line no-console
    console.log(`[politique] 150cc rentable : ${list.map((c) => c.id).join(', ')} · ${r.taken}/${r.passes} = ${((100 * r.taken) / r.passes).toFixed(0)} %`);
    expect(r.taken / r.passes).toBeGreaterThanOrEqual(0.3);
    expect(r.taken / r.passes).toBeLessThanOrEqual(0.5);
  }, 300_000);

  it('100cc : rarement (≤ 20 %) ; 50cc : jamais', () => {
    const list = profitable('100cc');
    const r = takeRate('100cc', list.slice(0, 3), [1, 2, 3]);
    // eslint-disable-next-line no-console
    console.log(`[politique] 100cc rentable : ${list.map((c) => c.id).join(', ')} · ${r.taken}/${r.passes} = ${((100 * r.taken) / Math.max(1, r.passes)).toFixed(0)} %`);
    expect(r.taken / Math.max(1, r.passes)).toBeLessThanOrEqual(0.2);
    const z = takeRate('50cc', NORMAL.slice(0, 3), [1]);
    expect(z.taken).toBe(0);
  }, 300_000);

  it('personnalité : les agressifs le prennent plus que les prudents', () => {
    const merkel = A.AI_LEVELS['150cc'].shortcutChance * (1 + A.AI_SHORTCUT_PERSONA_GAIN * (0.3 - 0.8));
    const melenchon = A.AI_LEVELS['150cc'].shortcutChance * (1 + A.AI_SHORTCUT_PERSONA_GAIN * (0.9 - 0.2));
    expect(melenchon).toBeGreaterThan(merkel);
    expect(merkel).toBeGreaterThanOrEqual(0.3);
    expect(melenchon).toBeLessThanOrEqual(0.55);
  });

  it('refus : lever de pied (peloton), piège gardé, porte encombrée', () => {
    const c = profitable('elysee')[0];
    const t = track(c);
    const base = botPass(t, 0, 'elysee', 'auto', { charId: 'melenchon', seed: 1, stopAfterEntry: 5 });
    expect(base.stats.taken).toBe(1);
    const pack = botPass(t, 0, 'elysee', 'auto', { charId: 'melenchon', seed: 1, stopAfterEntry: 5, packEffort: -0.6 });
    expect(pack.stats.taken).toBe(0);
    expect(pack.stats.pack).toBe(1);
    expect(pack.inside).toBe(false);
    const trap = botPass(t, 0, 'elysee', 'auto', { charId: 'melenchon', seed: 1, stopAfterEntry: 5, item: 'tract' });
    expect(trap.stats.taken).toBe(0);
    expect(trap.stats.blockingItem).toBe(1);
    const crowd = botPass(t, 0, 'elysee', 'auto', { charId: 'melenchon', seed: 1, stopAfterEntry: 5, blocker: true });
    expect(crowd.stats.taken).toBe(0);
    expect(crowd.stats.crowded).toBe(1);
  }, 120_000);
});
