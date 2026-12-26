/**
 * Le Lou-vroum, « Vernissage » — « Valse des petits fours ». Composition originale, sol majeur, 3/4 à 156 BPM :
 * un orchestre de chambre très digne qui joue un peu trop vite parce que les karts arrivent.
 * A : la flûte trottine d'un plateau à l'autre ; B : refrain, grande valse de verrière ; C : la clarinette fait des
 * courbettes et s'arrête pour goûter ; B2 : refrain au complet, contrechant tournoyant.
 */
import type { DrumBar, ThemeDef } from '../themes';
import { METER_3_4, SCALES } from './common';

const LIGHT: DrumBar = { kick: 'x...........', snare: '............', hat: '....x...x...' };
const WALTZ: DrumBar = { kick: 'X...........', snare: '....x...x...', hat: '....x.x.x.x.' };
const BOW: DrumBar = { kick: 'x...........', snare: '........x...', hat: '....x.......' };
const TURN: DrumBar = { kick: 'X.......x...', snare: '....x.x.xxxX', hat: '............' };

export const VERNISSAGE: ThemeDef = {
  id: 'vernissage',
  title: 'Valse des petits fours',
  mood: 'Réception ensoleillée : flûte pimpante, clarinette à courbettes, piano de salon pressé',
  bpm: 156,
  root: 55,
  scale: SCALES.major,
  meter: METER_3_4,
  instruments: { lead: 'flute', counter: 'clarinet', comp: 'piano', bass: 'upright' },
  octaves: { lead: 12, counter: 12, comp: 12 },
  sections: [
    { name: 'intro', role: 'intro', chords: [0, 4], bass: 'R---........', comp: '....x-..x-..', drums: LIGHT, fill: TURN },
    {
      name: 'A',
      role: 'verse',
      chords: [0, 0, 4, 4, 1, 4, 0, 0, 0, 0, 3, 3, 1, 4, 0, 0],
      melody:
        '4 . 4 5 4 2 | 7 _ . 4 2 _ | 6 . 6 7 6 4 | 8 _ . 6 4 _ | ' +
        '5 . 5 6 5 3 | 8 _ . 6 4 _ | 7 _ 9 _ 7 _ | 4 _ _ _ . . | ' +
        '4 . 4 5 4 2 | 7 _ . 9 11 _ | 10 . 10 11 10 7 | 7 _ . 5 3 _ | ' +
        '8 . 5 . 8 . | 11 _ 8 _ 6 _ | 7 _ . 9 7 _ | 7 _ _ _ . .',
      bass: 'R---........',
      comp: '....x-..x-..',
      drums: LIGHT,
      fill: TURN,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: [0, 0, 5, 5, 3, 3, 4, 4, 0, 0, 5, 5, 1, 4, 0, 0],
      melody:
        '11 _ _ _ 9 _ | 7 _ 9 _ 11 _ | 12 _ _ _ 9 _ | 7 _ . . 9 _ | ' +
        '7 _ _ _ 5 _ | 3 _ 5 7 10 _ | 11 _ _ _ 8 _ | 6 _ . 8 11 _ | ' +
        '11 _ _ _ 9 _ | 7 9 11 _ 14 _ | 12 _ _ _ 9 _ | 7 _ 9 _ 12 _ | ' +
        '10 _ 8 _ 12 _ | 11 _ 8 _ 6 _ | 7 _ _ 9 7 _ | 7 _ _ _ . .',
      counter:
        '. . 2 . 4 . | . . 4 . 2 . | . . 2 . 5 . | . . 5 . 2 . | ' +
        '. . 0 . 3 . | . . 3 . 0 . | . . 1 . 4 . | . . 4 . 1 . | ' +
        '. . 2 . 4 . | . . 4 . 2 . | . . 2 . 5 . | . . 5 . 2 . | ' +
        '. . 1 . 3 . | . . 4 . 1 . | . . 2 . 4 . | 2 . 4 . 7 .',
      bass: 'R---....F-..',
      comp: '....X-..X-..',
      drums: WALTZ,
      fill: TURN,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [3, 3, 0, 0, 1, 1, 4, 4, 5, 5, 2, 2, 3, 1, 4, 4],
      instruments: { lead: 'clarinet', counter: 'flute' },
      melody:
        '5 _ _ 7 5 3 | 0 _ . . 3 _ | 4 _ _ 7 4 2 | 0 _ . . 2 _ | ' +
        '5 _ _ 8 5 3 | 1 _ . . 3 _ | 6 _ _ 8 6 4 | 4 _ . . . . | ' +
        '9 _ _ 12 9 7 | 5 _ . . 7 _ | 9 _ _ 11 9 6 | 4 _ . . 6 _ | ' +
        '7 . 10 . 12 . | 8 . 10 . 12 . | 11 . 8 . 6 . | 4 6 8 11 . .',
      counter:
        '. . . . . . | . . 7 10 . . | . . . . . . | . . 7 9 . . | ' +
        '. . . . . . | . . 8 10 . . | . . . . . . | . . 8 11 . . | ' +
        '. . . . . . | . . 9 12 . . | . . . . . . | . . 9 11 . . | ' +
        '. . . . . . | . . . . . . | . . . . . . | . . . . . .',
      bass: 'R-......F-..',
      comp: '....x...x...',
      drums: BOW,
      fill: TURN,
    },
    {
      name: 'B2',
      role: 'chorus',
      chords: [0, 0, 5, 5, 3, 3, 4, 4, 0, 0, 5, 5, 1, 4, 0, 0],
      melody:
        '11 _ _ 9 11 9 | 7 _ 9 _ 11 _ | 12 _ _ 9 12 9 | 7 _ . 7 9 _ | ' +
        '10 _ _ 7 10 7 | 5 _ 7 _ 10 _ | 11 _ _ 8 11 8 | 6 8 11 _ 13 _ | ' +
        '14 _ _ 11 14 11 | 9 _ 11 _ 14 _ | 12 _ _ 9 12 9 | 7 _ 9 _ 12 _ | ' +
        '10 8 5 8 10 12 | 11 _ 8 _ 6 _ | 7 _ 9 _ 11 _ | 14 _ _ _ . .',
      counter:
        '2 _ 4 _ 2 _ | 4 _ _ _ 2 _ | 0 _ 2 _ 5 _ | 2 _ _ _ 0 _ | ' +
        '0 _ 3 _ 5 _ | 3 _ _ _ 0 _ | 1 _ 4 _ 6 _ | 4 _ _ _ 1 _ | ' +
        '2 _ 4 _ 7 _ | 4 _ _ _ 2 _ | 0 _ 2 _ 5 _ | 2 _ _ _ 5 _ | ' +
        '3 _ _ _ 1 _ | 1 _ 4 _ 1 _ | 2 _ 4 _ 2 _ | 0 _ _ _ . .',
      bass: 'R---....F-..',
      comp: '....X-..X-..',
      drums: WALTZ,
      fill: TURN,
    },
  ],
  form: ['intro', 'A', 'B', 'C', 'B2'],
  loopFrom: 1,
  finale: 'B',
  swing: 0,
  drone: false,
  kit: 'brushes',
  tremolo: { rate: 4.6, depth: 0.06 },
  mix: { lead: 0.74, counter: 0.4, comp: 0.34, bass: 0.7, drums: 0.42 },
};
