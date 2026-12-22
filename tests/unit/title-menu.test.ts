import { describe, expect, it } from 'vitest';
import { verticalNeighbour, type Box } from '../../src/ui/MenuGroup';
import { parseLastRace } from '../../src/ui/lastRace';
import { pickStars, TITLE_STARS } from '../../src/render/titleStars';
import { CHARACTERS, findCharacter } from '../../src/data/characters';

const box = (x: number, y: number, w = 100, h = 50): Box => ({ x, y, w, h });

describe('navigation des menus (haut / bas)', () => {
  // Trois cartes, puis deux centrées dessous.
  const cards = [box(0, 0), box(110, 0), box(220, 0), box(55, 60), box(165, 60)];
  it('va à la carte la plus proche, dans les deux sens', () => {
    expect(verticalNeighbour(cards, 0, 1)).toBe(3);
    expect(verticalNeighbour(cards, 2, 1)).toBe(4);
    expect(verticalNeighbour(cards, 3, -1)).toBe(0);
  });
  it('au bout, repart de l’autre côté', () => {
    const list = [box(0, 0), box(0, 60), box(0, 120)];
    expect(verticalNeighbour(list, 2, 1)).toBe(0);
    expect(verticalNeighbour(list, 0, -1)).toBe(2);
  });
  it('une seule rangée : la sélection ne bouge pas', () => {
    expect(verticalNeighbour([box(0, 0), box(110, 0)], 1, 1)).toBe(1);
  });
});

describe('dernière course mémorisée', () => {
  const ok = { characterId: 'merkel', trackId: 'lyon', difficulty: '100cc', laps: 3, players: 1 };
  it('relit une course complète', () => {
    expect(parseLastRace(JSON.stringify(ok))).toEqual(ok);
    expect(parseLastRace(JSON.stringify({ ...ok, players: 2, characterId2: 'macron' }))?.players).toBe(2);
  });
  it('refuse un contenu absent, abîmé ou incohérent', () => {
    for (const raw of [null, '', '{', '3', 'null', '{}', JSON.stringify({ ...ok, laps: '3' }), JSON.stringify({ ...ok, players: 2 }), JSON.stringify({ ...ok, players: 2, characterId2: 'merkel' })])
      expect(parseLastRace(raw)).toBeNull();
  });
});

describe('pilotes en vedette', () => {
  it('trois pilotes différents et jouables, le dernier joué au centre', () => {
    const fav = findCharacter('merkel')!;
    for (let i = 0; i < 50; i++) {
      const s = pickStars(fav);
      expect(s[0]).toBe(fav);
      expect(new Set(s.map((c) => c.id)).size).toBe(TITLE_STARS);
      expect(s.every((c) => c.unlocked)).toBe(true);
    }
    expect(pickStars(undefined, CHARACTERS, () => 0)).toHaveLength(TITLE_STARS);
  });
});
