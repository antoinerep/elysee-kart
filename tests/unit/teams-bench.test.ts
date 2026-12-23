/**
 * Mode Coalitions (DESIGN §17.11, test 8) : aucun camp avantagé.
 *
 * Banc complet (long, hors suite) : TEAMS_BENCH=1 npx vitest run tests/unit/teams-bench.test.ts
 * 100 courses de 3 tours, un bot conduit aussi le kart du joueur ; pilote, circuit et graine changent à chaque course.
 * BENCH_RACES=300 pour une mesure plus fine ; BENCH_DIFF=elysee pour un autre niveau.
 *
 * Suite permanente : une course par circuit d'un échantillon, vérifiée sur ce qui ne dépend pas de la chance.
 */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import type { Difficulty, TeamId } from '../../src/core/types';
import { createBotBrain } from '../../src/ai/BotDriver';
import { RaceManager } from '../../src/core/RaceManager';
import { teamScore } from '../../src/core/teams';
import { CHARACTERS } from '../../src/data/characters';
import { createItemSystem } from '../../src/items/ItemSystem';
import { FIXED_DT, TEAM_SIZE } from '../../src/physics/tuning';
import { benchTracks } from './helpers/aiBench';

const proc = (globalThis as unknown as { process: { env: Record<string, string | undefined>; stdout: { write(s: string): void } } }).process;
const env = proc.env;
const log = (s: string): void => void proc.stdout.write(`${s}\n`);
const tracks = benchTracks();
const pilots = CHARACTERS.filter((c) => c.unlocked);

function race(i: number, difficulty: Difficulty, laps: number) {
  const bt = tracks[i % tracks.length];
  const track = bt.make();
  const seed = 1000 + i * 7919;
  // 11 est premier avec la plupart des effectifs : les pilotes défilent sans suivre les circuits.
  const rm = new RaceManager(new Scene(), track, { playerCharacterId: pilots[(i * 11) % pilots.length].id, difficulty, laps, demo: true, seed, teams: ['auto'] }, {
    createBotBrain,
    createItemSystem: (ctx) => createItemSystem(ctx, { seed: seed + 5 }),
  });
  const start: Record<TeamId, number> = { gauche: teamScore(rm.racers, 'gauche'), droite: teamScore(rm.racers, 'droite') };
  let friendly = 0;
  const hits: Record<TeamId, number> = { gauche: 0, droite: 0 };
  for (let n = 0; n < 600 / FIXED_DT && rm.phase !== 'finished'; n++) {
    rm.step(FIXED_DT, rm.player.input);
    track.update?.(FIXED_DT, n * FIXED_DT);
    rm.drainEvents((e) => {
      if (e.type !== 'hit' || e.targetId === undefined || e.targetId === e.racerId) return;
      const team = rm.racers[e.racerId].team!;
      if (rm.racers[e.targetId].team === team) friendly++;
      else hits[team]++;
    });
  }
  const g = teamScore(rm.racers, 'gauche');
  const d = teamScore(rm.racers, 'droite');
  return { rm, id: bt.id, g, d, start, friendly, hits, won: (g > d ? 'gauche' : 'droite') as TeamId };
}

describe('Coalitions : courses complètes', () => {
  for (let i = 0; i < Math.min(3, tracks.length); i++) {
    it(`${tracks[i].id} : 4 contre 4 jusqu’au bout, 39 points, un vainqueur, aucun coup entre alliés`, () => {
      const r = race(i, '150cc', 1);
      expect(r.rm.phase).toBe('finished');
      expect(r.rm.racers.filter((x) => x.team === 'gauche')).toHaveLength(TEAM_SIZE);
      expect(r.g + r.d).toBe(39);
      expect(r.g).not.toBe(r.d);
      expect(r.friendly).toBe(0);
      expect(r.hits.gauche + r.hits.droite).toBeGreaterThan(0);
    });
  }
});

describe.runIf(env.TEAMS_BENCH)('banc des camps', () => {
  it('chaque camp gagne entre 35 et 65 % des courses', () => {
    const N = Number(env.BENCH_RACES ?? 100);
    const diff = (env.BENCH_DIFF ?? '150cc') as Difficulty;
    const wins: Record<TeamId, number> = { gauche: 0, droite: 0 };
    const hits: Record<TeamId, number> = { gauche: 0, droite: 0 };
    let player = 0;
    let pole = 0;
    let points = 0;
    let friendly = 0;
    let rank = 0;
    const byTrack = new Map<string, number[]>();
    for (let i = 0; i < N; i++) {
      const r = race(i, diff, 3);
      wins[r.won]++;
      points += r.g;
      if (r.rm.player.team === r.won) player++;
      if ((r.start.gauche > r.start.droite ? 'gauche' : 'droite') === r.won) pole++;
      friendly += r.friendly;
      hits.gauche += r.hits.gauche;
      hits.droite += r.hits.droite;
      rank += r.rm.player.rank;
      const t = byTrack.get(r.id) ?? [0, 0];
      t[r.won === 'gauche' ? 0 : 1]++;
      byTrack.set(r.id, t);
    }
    log(`${diff}, ${N} courses : gauche ${wins.gauche}, droite ${wins.droite} ; points moyens ${(points / N).toFixed(1)} – ${(39 - points / N).toFixed(1)}`);
    log(`camp du joueur (parti 8e) gagnant ${player}, camp le mieux placé au départ ${pole} ; place moyenne du joueur ${(rank / N).toFixed(1)}`);
    log(`coups portés : gauche ${hits.gauche}, droite ${hits.droite}, entre alliés ${friendly}`);
    log([...byTrack].map(([k, v]) => `${k} ${v[0]}–${v[1]}`).join(', '));
    expect(friendly).toBe(0);
    for (const w of [wins.gauche, wins.droite]) {
      expect(w).toBeGreaterThanOrEqual(N * 0.35);
      expect(w).toBeLessThanOrEqual(N * 0.65);
    }
  }, 3_600_000);
});
