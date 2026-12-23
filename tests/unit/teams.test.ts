/** Mode Coalitions (DESIGN §17.11, tests 1 à 4) : camps, composition, grille, points. Aucun effectif codé en dur. */
import { afterEach, describe, expect, it } from 'vitest';
import { Scene } from 'three';
import type { CharacterDef, TeamChoice, TeamId } from '../../src/core/types';
import { campOf, composeTeams, otherTeam, TEAM_CHOICES, TEAM_IDS, teamGrid, teamPoints, teamScore } from '../../src/core/teams';
import { RaceManager } from '../../src/core/RaceManager';
import { CHARACTERS, getCharacter } from '../../src/data/characters';
import { randomCustomDriver, registerCustomDrivers } from '../../src/custom';
import { RACE_RACERS, TEAM_POINTS, TEAM_SIZE } from '../../src/physics/tuning';
import { ringTrack } from './helpers/ringTrack';

const inCamp = (t: string): CharacterDef[] => CHARACTERS.filter((c) => campOf(c) === t);
const count = (teams: readonly TeamId[], t: TeamId): number => teams.filter((x) => x === t).length;

function check(humans: CharacterDef[], choices: TeamChoice[], seed: number): TeamId[] {
  const { teams, bots } = composeTeams(humans, choices, seed);
  const all = [...humans, ...bots];
  const what = `${humans.map((h) => h.id).join('+')} ${choices.join()} graine ${seed}`;
  if (teams.length !== RACE_RACERS || all.length !== RACE_RACERS || count(teams, 'gauche') !== TEAM_SIZE) expect.fail(`pas 4 contre 4 : ${what}`);
  if (new Set(all.map((c) => c.id)).size !== RACE_RACERS) expect.fail(`doublon : ${what}`);
  all.forEach((c, i) => {
    if (campOf(c) !== 'sans-boussole' && campOf(c) !== teams[i]) expect.fail(`${c.id} dans l'autre camp : ${what}`);
    if (i >= humans.length && !c.unlocked) expect.fail(`bot à débloquer : ${what}`);
  });
  humans.forEach((h, i) => {
    if (campOf(h) === 'sans-boussole' && choices[i] !== 'auto' && teams[i] !== choices[i]) expect.fail(`choix ignoré : ${what}`);
  });
  return teams;
}

afterEach(() => void registerCustomDrivers([]));

describe('1. camps', () => {
  it('chaque pilote a un camp ; de quoi remplir chaque camp deux fois sans pilote à débloquer', () => {
    for (const c of CHARACTERS) expect(['gauche', 'droite', 'sans-boussole'], c.id).toContain(c.camp);
    for (const t of TEAM_IDS) expect(inCamp(t).filter((c) => c.unlocked).length, t).toBeGreaterThanOrEqual(TEAM_SIZE * 2);
  });
  it('un pilote de l’Atelier est sans boussole', () => {
    const d = randomCustomDriver(() => 0.4);
    registerCustomDrivers([d]);
    expect(campOf(getCharacter(d.id))).toBe('sans-boussole');
  });
});

describe('2. composition', () => {
  it('1 000 graines × chaque pilote et chaque choix : 4 contre 4, sans doublon, chacun dans son camp', () => {
    const custom = randomCustomDriver(() => 0.4);
    registerCustomDrivers([custom]);
    for (const c of [...CHARACTERS, getCharacter(custom.id)]) {
      for (const choice of campOf(c) === 'sans-boussole' ? TEAM_CHOICES : (['auto'] as const)) for (let s = 0; s < 1000; s++) check([c], [choice], s);
    }
  });
  it('4 humains dans un camp, y compris ses seuls pilotes', () => {
    for (const t of TEAM_IDS) {
      const own = inCamp(t);
      for (let s = 0; s < 1000; s++) {
        const humans = [0, 1, 2, 3].map((i) => own[(s * 3 + i) % own.length]);
        expect(check(humans, ['auto', 'auto', 'auto', 'auto'], s).slice(0, 4)).toEqual([t, t, t, t]);
      }
    }
  });
  it('« Peu importe » : les deux camps sortent, deux humains sont séparés, même graine = même résultat', () => {
    const free = inCamp('sans-boussole');
    const seen = new Set<TeamId>();
    for (let s = 0; s < 40; s++) {
      seen.add(check([free[0]], ['auto'], s)[0]);
      const two = check([free[0], free[1]], ['auto', 'auto'], s);
      expect(two[0]).not.toBe(two[1]);
      expect(composeTeams([free[0]], ['auto'], s)).toEqual(composeTeams([free[0]], ['auto'], s));
    }
    expect(seen.size).toBe(2);
  });
});

describe('3. grille', () => {
  const layout = (teams: TeamId[], order: number[]): TeamId[] => {
    const out: TeamId[] = [];
    teamGrid(teams, order).forEach((s, id) => (out[s] = teams[id]));
    return out;
  };
  it('A B B A A B B A, joueur seul 8e, somme des places égale', () => {
    for (const c of CHARACTERS) {
      const { teams } = composeTeams([c], ['auto'], 7);
      const a = teams[0];
      const b = otherTeam(a);
      expect(layout(teams, [0])).toEqual([a, b, b, a, a, b, b, a]);
      expect(teamGrid(teams, [0])[0]).toBe(RACE_RACERS - 1);
      const sum = (t: TeamId): number => teamGrid(teams, [0]).reduce((n, s, id) => n + (teams[id] === t ? s + 1 : 0), 0);
      expect(sum(a)).toBe(sum(b));
    }
  });
  it('à deux : 8e et 7e adversaires, 8e et 5e alliés', () => {
    const rest: TeamId[] = ['gauche', 'gauche', 'gauche', 'droite', 'droite', 'droite'];
    expect(teamGrid(['gauche', 'droite', ...rest], [1, 0]).slice(0, 2)).toEqual([6, 7]);
    expect(teamGrid(['gauche', 'gauche', 'gauche', 'gauche', 'droite', 'droite', 'droite', 'droite'], [0, 1]).slice(0, 2)).toEqual([7, 4]);
  });
  it('dans une vraie course : camps posés sur les concurrents et les karts, rangs de départ = grille', () => {
    const race = new RaceManager(new Scene(), ringTrack(), { playerCharacterId: 'merkel', difficulty: '150cc', seed: 9, teams: ['droite'] });
    expect(race.teams).toBe(true);
    expect(race.player.team).toBe('droite');
    expect(race.player.rank).toBe(8);
    race.racers.forEach((r, i) => expect(race.karts[i].team).toBe(r.team));
    expect([...race.racers].sort((a, b) => a.rank - b.rank).map((r) => r.team === 'droite')).toEqual([true, false, false, true, true, false, false, true]);
    const plain = new RaceManager(new Scene(), ringTrack(), { playerCharacterId: 'merkel', difficulty: '150cc', seed: 9 });
    expect(plain.racers.every((r) => r.team === undefined) && plain.karts.every((k) => k.team === undefined)).toBe(true);
  });
});

describe('4. points', () => {
  it('toutes les répartitions de 4 places : total 39, jamais d’égalité ; {1,6,7,8} perd 16 – 23', () => {
    let n = 0;
    for (let m = 0; m < 256; m++) {
      const mine = [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => m & (1 << i));
      if (mine.length !== 4) continue;
      n++;
      const racers = TEAM_POINTS.map((_, i) => ({ rank: i + 1, team: mine.includes(i) ? 'gauche' : 'droite' })) as unknown as Parameters<typeof teamScore>[0];
      const [g, d] = [teamScore(racers, 'gauche'), teamScore(racers, 'droite')];
      expect(g + d).toBe(39);
      expect(g).not.toBe(d);
      if (mine.join() === '0,5,6,7') expect([g, d]).toEqual([16, 23]);
    }
    expect(n).toBe(70);
    expect(teamPoints(1)).toBe(10);
    expect(teamPoints(9)).toBe(0);
  });
});
