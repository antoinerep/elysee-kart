/** Affichage en course : priorité des messages du centre, fête d'un record, bouton « Circuit suivant ». */
import { describe, expect, it } from 'vitest';
import { MessageGate, MSG, TRIVIA_CALM } from '../../src/ui/messagePriority';
import { celebratesRecord } from '../../src/records/recordParty';
import { hasNextTrack, nextTrackId } from '../../src/core/nextTrack';
import { TRACK_REGISTRY } from '../../src/track/registry';

describe('un seul message central à la fois', () => {
  it('un message moins important est abandonné, pas mis en attente', () => {
    const g = new MessageGate();
    expect(g.offer(MSG.vital, 1)).toBe(true);
    for (const l of [MSG.trivia, MSG.normal, MSG.important]) expect(g.offer(l, 1)).toBe(false);
    g.update(1.01);
    expect(g.free).toBe(true);
    expect(g.current).toBe(MSG.trivia);
  });

  it('un message plus important, ou aussi important et plus récent, prend la place', () => {
    const g = new MessageGate();
    expect(g.offer(MSG.normal, 1)).toBe(true);
    expect(g.offer(MSG.normal, 1)).toBe(true);
    expect(g.offer(MSG.vital, 1)).toBe(true);
    expect(g.offer(MSG.vital, 1)).toBe(true);
    expect(g.current).toBe(MSG.vital);
  });

  it('une alerte affichée ailleurs fait taire ce qui est moins important', () => {
    const g = new MessageGate();
    expect(g.offer(MSG.normal, 1, MSG.important)).toBe(false);
    expect(g.offer(MSG.important, 1, MSG.important)).toBe(true);
  });

  it('messages compacts : une anecdote attend le calme, les autres non', () => {
    const g = new MessageGate();
    expect(g.offer(MSG.trivia, 1, MSG.trivia, TRIVIA_CALM)).toBe(true);
    g.update(1.1);
    expect(g.offer(MSG.trivia, 1, MSG.trivia, TRIVIA_CALM)).toBe(false);
    expect(g.offer(MSG.normal, 1, MSG.trivia, TRIVIA_CALM)).toBe(true);
    g.update(1 + TRIVIA_CALM + 0.1);
    expect(g.offer(MSG.trivia, 1, MSG.trivia, TRIVIA_CALM)).toBe(true);
    g.reset();
    expect(g.offer(MSG.trivia, 1)).toBe(true);
  });
});

describe('fête du record', () => {
  it('temps existant battu ou podium : grande annonce ; premier temps hors podium : mention discrète', () => {
    expect(celebratesRecord(62.5, 8)).toBe(true);
    expect(celebratesRecord(null, 3)).toBe(true);
    expect(celebratesRecord(null, 4)).toBe(false);
    expect(celebratesRecord(null, 8)).toBe(false);
    expect(celebratesRecord(null, Infinity)).toBe(false);
  });
});

describe('circuit suivant', () => {
  const tracks = TRACK_REGISTRY.map((e) => ({ id: e.meta.id, available: e.create !== null }));

  it('suit l’ordre du menu, en boucle, sans circuit d’essai ni Marches du pouvoir', () => {
    const seen: string[] = [];
    let id = 'lyon';
    do {
      seen.push(id);
      id = nextTrackId(tracks, id)!;
    } while (id !== 'lyon' && seen.length < 50);
    expect(seen).toEqual(tracks.map((t) => t.id).filter((x) => x !== 'test' && x !== 'marches'));
    expect(nextTrackId(tracks, 'marches')).toBe('lyon');
    expect(nextTrackId(tracks, 'test')).toBe('lyon');
  });

  it('saute les circuits pas encore livrés ; aucun autre circuit : pas de bouton', () => {
    expect(nextTrackId([{ id: 'a', available: true }, { id: 'b', available: false }, { id: 'c', available: true }], 'a')).toBe('c');
    expect(nextTrackId([{ id: 'a', available: true }, { id: 'test', available: true }], 'a')).toBeNull();
  });

  it('course simple seulement', () => {
    expect(hasNextTrack('solo') && hasNextTrack('split')).toBe(true);
    for (const m of ['online', 'gp', 'timetrial', 'battle', 'teams', 'relais', 'conjugaison'] as const) expect(hasNextTrack(m)).toBe(false);
  });
});
