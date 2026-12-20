/**
 * Lille — « Ducasse du Beffroi ». Si bémol majeur, 138 BPM, marche de fanfare de ducasse :
 * cuivres en tête, clarinette qui court entre les phrases, tuba « oum-pa », caisse claire de défilé.
 * Pont (C) en sol mineur, façon carillon du beffroi.
 */
import type { ThemeDef } from '../themes';
import { DRUMS_16, METER_4_4, SCALES } from './common';

export const LILLE: ThemeDef = {
  id: 'lille',
  title: 'Ducasse du Beffroi',
  mood: 'Fanfare de ducasse sous le beffroi : cuivres, clarinette, tuba et caisse claire',
  bpm: 138,
  root: 58,
  scale: SCALES.major,
  meter: METER_4_4,
  instruments: { lead: 'brass', counter: 'clarinet', comp: 'brass', bass: 'tuba' },
  octaves: { lead: 12, counter: 12, comp: 0 },
  sections: [
    {
      name: 'intro',
      role: 'intro',
      chords: [0, 4],
      bass: 'R-..F-..R-..F-..',
      comp: '..x-..x-..x-..x-',
      drums: DRUMS_16.march,
      fill: DRUMS_16.fill,
    },
    {
      name: 'A',
      role: 'verse',
      chords: [0, 0, 4, 0, 0, 3, 4, 0],
      melody:
        '0 . 0 . 2 _ 4 _ | 7 _ 4 _ 2 _ 0 _ | 1 . 1 . 4 _ 6 _ | 7 _ _ _ 4 _ . . | ' +
        '0 . 0 . 2 _ 4 _ | 5 _ 7 _ 10 _ 9 _ | 8 _ 6 _ 4 _ 1 _ | 0 _ _ _ . . . .',
      bass: 'R-..F-..R-..F-..',
      comp: '..x-..x-..x-..x-',
      drums: DRUMS_16.march,
      fill: DRUMS_16.fill,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: [3, 0, 4, 0, 3, 0, 4, 0],
      melody:
        '7 _ 7 _ 7 _ 5 7 | 9 _ _ _ 7 _ _ _ | 8 _ 8 _ 8 _ 6 8 | 9 _ _ _ . . 7 9 | ' +
        '10 _ 10 _ 10 _ 9 7 | 9 _ 7 _ 4 _ 2 _ | 1 _ 4 _ 6 _ 8 _ | 7 _ _ _ _ _ . .',
      counter:
        '. . 3 4 5 _ . . | . . 4 3 2 _ . . | . . 4 5 6 _ . . | . . 4 3 2 _ . . | ' +
        '. . 5 6 7 _ . . | . . 4 3 2 _ 0 _ | 1 _ 1 _ 4 _ 4 _ | 2 _ _ _ . . . .',
      bass: 'R-..F-..R-..F-..',
      comp: '..X-..X-..X-..X-',
      drums: DRUMS_16.march,
      fill: DRUMS_16.fill,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [5, 5, 1, 1, 4, 4, 4, 4],
      melody:
        '9 _ 7 _ 5 _ 7 _ | 9 _ 11 _ 9 _ _ _ | 8 _ 5 _ 3 _ 5 _ | 8 _ 10 _ 8 _ _ _ | ' +
        '6 _ 4 _ 6 _ 8 _ | 11 _ 10 _ 8 _ 6 _ | 4 _ 6 _ 8 _ 11 _ | 10 _ 8 _ 6 _ 4 _',
      bass: 'R---F---R---F---',
      comp: 'x-..x-..x-..x-..',
      drums: DRUMS_16.polka,
      fill: DRUMS_16.fill,
    },
  ],
  form: ['intro', 'A', 'B', 'A', 'C', 'B'],
  loopFrom: 1,
  finale: 'B',
  swing: 0,
  drone: false,
  tremolo: { rate: 6, depth: 0 },
  mix: { lead: 0.85, counter: 0.45, comp: 0.3, bass: 0.95, drums: 0.75 },
};
