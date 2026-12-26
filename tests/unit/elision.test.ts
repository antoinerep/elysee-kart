import { describe, expect, it } from 'vitest';
import { elides } from '../../src/i18n/elision';
import { format } from '../../src/i18n/core';
import { fillAnnouncement } from '../../src/audio/Voice';
import { NEWS_LINES, fillNews } from '../../src/data/newsLines';
import { CONJ_TRACKS_TOO_SHORT } from '../../src/conjugaison/gates';
import { CITY_METAS } from '../../src/track/cityMeta';
import { fitTrackIndex } from '../../src/ui/trackFit';

describe('élision devant un nom', () => {
  it('voyelles accentuées, h muet, y', () => {
    for (const w of ['Emmanuel Macron', 'Éric Zemmour', 'édouard', 'Angela', 'Hugo', 'Hélène', 'Henri', 'Yves']) expect(elides(w), w).toBe(true);
    for (const w of ['Hollande', 'Hamon', 'Hue', 'Yannick', 'Marine', 'J1', '', 'Zoé']) expect(elides(w), w).toBe(false);
  });

  it('textes du jeu : de et que, en français seulement', () => {
    expect(format('{what} de {who} !', { what: 'Pavé', who: 'Éric Zemmour' }, 'fr')).toBe('Pavé d’Éric Zemmour !');
    expect(format('J2 de {name}', { name: 'François Hollande' }, 'fr')).toBe('J2 de François Hollande');
    expect(format('En tant que {name}.', { name: 'Emma' }, 'fr')).toBe('En tant qu’Emma.');
    expect(format('Code {name}', { name: 'Emma' }, 'fr')).toBe('Code Emma');
    expect(format('de {name}', { name: 'Emma' }, 'en')).toBe('de Emma');
    expect(fillAnnouncement('Touché par {what} de {who} !', { what: 'un Pavé', who: 'Hamon' })).toBe('Touché par un Pavé de Hamon !');
    expect(fillNews('La motion de {a}', { a: 'Attal' })).toBe('La motion d’Attal');
  });

  it('annonce : majuscule en tête de phrase', () => {
    expect(fillAnnouncement('Autsch! {what}, mit Grüßen von {who}!', { what: 'ein Wahlversprechen', who: 'Attal' })).toBe('Autsch! Ein Wahlversprechen, mit Grüßen von Attal!');
  });
});

describe('pluriel des dépêches du départ', () => {
  it('« 1 pilote », « 8 pilotes »', () => {
    const lines = NEWS_LINES.start.filter((l) => l.includes('{n}'));
    const one = lines.map((l) => fillNews(l, { n: '1', city: 'à Lyon' })).join('\n');
    expect(one).toContain('1 pilote sur');
    expect(one).toContain('1 kart s’élance ');
    expect(one).not.toMatch(/1 (pilotes|karts)/);
    expect(fillNews(lines[0], { n: '8', city: 'à Lyon' })).toContain('8 pilotes sur');
  });
});

describe('Conjugaison : circuit à l’ouverture', () => {
  const tracks = CITY_METAS.map((m) => ({ id: m.id, available: true }));
  const unfit = (id: string): boolean => CONJ_TRACKS_TOO_SHORT.autres.includes(id) || !!CITY_METAS.find((m) => m.id === id)?.raceOnly;

  it('un circuit grisé cède la place au premier qui convient, un circuit permis reste', () => {
    for (let i = 0; i < tracks.length; i++) {
      const got = fitTrackIndex(tracks, i, unfit);
      expect(unfit(tracks[got].id), tracks[i].id).toBe(false);
      if (!unfit(tracks[i].id)) expect(got).toBe(i);
    }
  });
});
