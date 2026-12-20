/**
 * Thème principal (menus) — « Allons au volant ! ». Sol majeur, 124 BPM, marche synthpop.
 * Mesures 1-3 : clin d'œil à l'incipit de « La Marseillaise » (Rouget de Lisle, 1792, domaine public :
 * « Allons enfants de la patrie… »), qui dérape aussitôt en « pouet-pouet » de fanfare.
 * Refrain (B) : crochet original « ta-ta-taa » repris sur chaque accord. 16 mesures de mélodie (A + B).
 */
import type { ThemeDef } from '../themes';
import { DRUMS_16, METER_4_4, SCALES } from './common';

export const MENU: ThemeDef = {
  id: 'menu',
  title: 'Allons au volant !',
  mood: 'Salon de l’Élysée en fête : fanfare républicaine en synthpop, clin d’œil à La Marseillaise',
  bpm: 124,
  root: 55,
  scale: SCALES.major,
  meter: METER_4_4,
  instruments: { lead: 'brass', counter: 'flute', comp: 'pulse', bass: 'synthbass' },
  octaves: { lead: 12, counter: 24, comp: 12 },
  sections: [
    {
      name: 'intro',
      role: 'intro',
      chords: [0, 4],
      bass: 'R-..F-..R-..F-..',
      comp: '..x...x...x...x.',
      drums: DRUMS_16.march,
      fill: DRUMS_16.fill,
    },
    {
      name: 'A',
      role: 'verse',
      chords: [0, 0, 0, 4, 3, 0, 1, 4],
      melody:
        '. . . . . . -3 -3 | -3 _ 0 _ 0 _ 1 _ | 1 _ 4 _ _ 2 0 _ | 8 _ _ 6 4 _ . . | ' +
        '3 3 5 _ 7 _ 5 _ | 4 _ 2 _ 0 _ 2 _ | 1 _ 3 _ 5 _ 4 3 | 1 _ _ _ . . . .',
      bass: 'R-..F-..R-..F-..',
      comp: '..x...x...x...x.',
      drums: DRUMS_16.march,
      fill: DRUMS_16.fill,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: [0, 5, 3, 4, 0, 5, 1, 4],
      melody:
        '4 4 4 _ 7 _ 4 _ | 5 _ 4 _ 2 _ . . | 3 3 3 _ 7 _ 5 _ | 4 _ _ _ 6 _ 8 _ | ' +
        '7 7 7 _ 9 _ 7 _ | 9 _ 7 _ 5 _ 4 _ | 5 _ 3 _ 1 _ 3 _ | 4 _ _ _ _ _ . .',
      counter:
        '2 _ _ _ 4 _ _ _ | 2 _ _ _ 0 _ _ _ | 0 _ _ _ 2 _ _ _ | 1 _ _ _ 3 _ _ _ | ' +
        '4 _ _ _ 2 _ _ _ | 4 _ _ _ 5 _ _ _ | 3 _ _ _ 1 _ _ _ | 1 _ _ _ -1 _ _ _',
      bass: 'R-.RO-..R-.RF-..',
      comp: '..X-..X-..X-..X-',
      drums: DRUMS_16.disco,
      fill: DRUMS_16.fill,
    },
  ],
  form: ['intro', 'A', 'B', 'A', 'B'],
  loopFrom: 1,
  finale: 'B',
  swing: 0,
  drone: false,
  tremolo: { rate: 5, depth: 0.04 },
  mix: { lead: 0.9, counter: 0.45, comp: 0.4, bass: 0.85, drums: 0.6 },
};
