/** Mode Coalitions — textes, tableau final et dernière course mémorisée (DESIGN §17.7 et §17.9). */
import { describe, expect, it } from 'vitest';
import { parseLastRace } from '../../src/ui/lastRace';
import { gapLine, CAMP_LABELS } from '../../src/ui/teamTexts';
import { teamResults } from '../../src/ui/TeamHud';
import { TEAM_POINTS } from '../../src/physics/tuning';
import type { RaceManager } from '../../src/core/RaceManager';
import type { TeamId } from '../../src/core/types';

const base = { characterId: 'merkel', trackId: 'test', difficulty: '150cc', laps: 3, players: 1 };
const parse = (o: object) => parseLastRace(JSON.stringify({ ...base, ...o }));

/** Course factice : camps dans l'ordre d'arrivée, `done` pilotes arrivés. */
function fake(camps: string, done: number, phase = 'finished'): RaceManager {
  const racers = [...camps].map((c, i) => ({ id: i, team: (c === 'g' ? 'gauche' : 'droite') as TeamId, rank: i + 1, finished: i < done, finishTime: 60 + i, isPlayer: i === 0, character: { name: `Prénom <Nom${i}>` } }));
  return { phase, racers, order: racers.map((r) => r.id), isEstimated: () => false } as unknown as RaceManager;
}
const me = (r: RaceManager, ...ids: number[]) => ids.map((i) => r.racers[i]);
const total = (html: string, t: TeamId): number => Number(new RegExp(`team-total-${t}">(\\d+)<`).exec(html)![1]);

describe('Coalitions : dernière course', () => {
  it('garde le mode et le choix de camp, « Peu importe » compris', () => {
    for (const team of ['gauche', 'droite', 'auto']) expect(parse({ mode: 'teams', team })).toMatchObject({ mode: 'teams', team });
  });
  it('camp illisible → « Peu importe » ; à deux : un choix chacun ; course simple inchangée', () => {
    expect(parse({ mode: 'teams', team: 'centre' })?.team).toBe('auto');
    expect(parse({ mode: 'teams' })?.team).toBe('auto');
    expect(parse({ mode: 'teams', players: 2, characterId2: 'macron', team: 'droite', team2: 'x' })).toMatchObject({ team: 'droite', team2: 'auto' });
    expect(parse({})).toEqual(base);
  });
});

describe('Coalitions : tableau final', () => {
  const all = TEAM_POINTS.reduce((a, b) => a + b, 0);
  it('avant la fin : arrivés seuls comptés, aucun vainqueur', () => {
    const race = fake('gdgdgdgd', 1, 'racing');
    const r = teamResults(race, me(race, 0));
    expect(r.title).toBe('Dépouillement en cours…');
    expect([total(r.html, 'gauche'), total(r.html, 'droite')]).toEqual([TEAM_POINTS[0], 0]);
    expect(r.html).not.toContain(' won');
    expect(r.html).toContain('Vote enregistré : 10 pts. On attend les autres bulletins.');
    expect(r.html).not.toContain('tm-faces');
  });
  it('à la fin : majorité, totaux, consolation du camp battu seulement', () => {
    const race = fake('dgdgdgdg', 8);
    const lost = teamResults(race, me(race, 1));
    expect(lost.title).toBe('Majorité pour Rive droite !');
    expect(total(lost.html, 'gauche') + total(lost.html, 'droite')).toBe(all);
    expect(lost.html).toContain('Place à l’opposition constructive.');
    expect(teamResults(race, me(race, 0)).html).not.toContain('opposition');
  });
  it('à deux : pastilles J1 et J2, consolation au seul battu, votes des deux', () => {
    const race = fake('dgdgdgdg', 8);
    const r = teamResults(race, me(race, 0, 1));
    expect(r.html).toContain('J2 : Place à l’opposition constructive.');
    expect(r.html.match(/class="ptag/g)).toHaveLength(2);
    expect(teamResults(race, me(race, 1, 3)).html).not.toMatch(/J\d : Place/);
    const live = fake('dgdgdgdg', 2, 'racing');
    expect(teamResults(live, me(live, 0, 1)).html).toContain('Votes enregistrés : 10 pts (J1), 8 pts (J2).');
    expect(teamResults(live, me(live, 0, 4)).html).not.toContain('enregistré'); // J2 roule encore
  });
  it('échappe les noms (pilotes de l’Atelier)', () => {
    expect(teamResults(fake('gdgdgdgd', 8), []).html).not.toContain('<Nom');
  });
  it('phrase selon l’écart, libellé « Sans boussole »', () => {
    expect([1, 3, 5, 9, 11, 23].map(gapLine).map((s) => s.slice(0, 6))).toEqual(['On rec', 'On rec', 'Une co', 'Une co', 'Pas be', 'Pas be']);
    expect(CAMP_LABELS['sans-boussole']).toBe('Sans boussole');
  });
});
