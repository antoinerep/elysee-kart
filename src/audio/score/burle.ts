/**
 * Monistrol, « La burle » — « Soupe à la fenêtre ». Composition originale, ré dorien, 4/4 à 140 BPM. A : une flûte qui
 * tourne comme la poudrerie sur un accordéon tranquille ; B : refrain clair, grelots de métallophone ; C : la vielle prend
 * le vent, les clochettes répondent ; A2, B2 : tout le monde rentre au chaud. Batterie aux balais, sans cuivres.
 */
import type { DrumBar, ThemeDef } from '../themes';
import { METER_4_4, SCALES } from './common';

const STEPS: DrumBar = { kick: 'X.....x.X.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' };
const SLEIGH: DrumBar = { kick: 'X.....x.X...x...', snare: '....X.......X..x', hat: 'x.xxx.xxx.xxx.xx' };
const WIND: DrumBar = { kick: 'x...............', snare: '............x...', hat: 'x...x...x...x...' };
const TURN: DrumBar = { kick: 'X.......X.......', snare: '....x..x..x.x.xx', hat: 'x.x.x.x.........' };

const A_CHORDS = [0, 0, 3, 0, 0, 3, 4, 0];
const B_CHORDS = [2, 6, 3, 0, 2, 6, 4, 0];
const A_MEL =
  '4 . 2 4 7 _ 4 . | 4 . 2 4 0 _ . . | 5 . 3 5 7 _ 5 . | 4 _ 2 _ 0 _ . . | ' +
  '4 . 2 4 7 _ 9 . | 10 . 8 7 5 _ 3 . | 4 . 6 4 8 _ 6 . | 7 . 4 . 7 _ . .';

export const BURLE: ThemeDef = {
  id: 'burle',
  title: 'Soupe à la fenêtre',
  mood: 'Hiver en Velay : flûte, accordéon, vielle, grelots et balais',
  bpm: 140,
  root: 50,
  scale: SCALES.dorian,
  meter: METER_4_4,
  instruments: { lead: 'flute', counter: 'accordion', comp: 'mandolin', bass: 'triangle' },
  octaves: { lead: 12, counter: 0, comp: 12 },
  sections: [
    { name: 'intro', role: 'intro', chords: [0, 4], bass: 'R-......L-......', comp: '....x.......x...', drums: WIND, fill: TURN },
    {
      name: 'A',
      role: 'verse',
      chords: A_CHORDS,
      melody: A_MEL,
      counter:
        '0 _ _ _ 2 _ _ _ | 0 _ _ _ 4 _ 2 _ | 3 _ _ _ 5 _ 3 _ | 2 _ 4 _ 2 _ 4 2 | ' +
        '0 _ _ _ 2 _ _ _ | 3 _ _ _ 0 _ _ _ | 1 _ _ _ 4 _ _ _ | 2 _ 0 _ 2 _ . .',
      bass: 'R-....R-F-..L-..',
      comp: '....x..x....x...',
      drums: STEPS,
      fill: TURN,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: B_CHORDS,
      instruments: { lead: 'metallo', counter: 'accordion' },
      melody:
        '9 _ 11 9 6 _ 4 . | 8 _ 10 8 6 _ . . | 7 _ 10 7 5 _ 3 . | 4 _ . 2 4 _ 7 . | ' +
        '9 _ 11 9 13 _ 11 . | 10 _ 8 _ 6 _ 8 . | 11 _ 8 _ 6 _ 4 . | 7 . 7 . 7 _ . .',
      counter:
        '2 _ _ _ 4 _ _ _ | 6 _ _ _ 3 _ _ _ | 3 _ _ _ 0 _ _ _ | 2 _ . . 0 _ 2 . | ' +
        '2 _ _ _ 4 _ _ _ | 3 _ _ _ 1 _ _ _ | 4 _ _ _ 1 _ _ _ | 0 . 2 . 0 _ . .',
      bass: 'R-..F-..R-..F-L-',
      comp: '..x...x...x...x.',
      drums: SLEIGH,
      fill: TURN,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [0, 0, 6, 6, 3, 3, 4, 4],
      instruments: { lead: 'hurdy', counter: 'metallo' },
      melody:
        '0 _ _ 2 4 _ _ . | 7 _ 6 4 2 _ _ . | 6 _ _ 8 10 _ _ . | 8 _ 6 _ 3 _ _ . | ' +
        '7 _ _ 5 3 _ _ . | 5 _ 7 _ 10 _ _ . | 8 _ _ 6 4 _ _ . | 6 _ 8 _ 11 _ 8 .',
      counter:
        '. . . . . . . . | . . . . . . 9 11 | . . . . . . . . | . . . . . . 10 8 | ' +
        '. . . . . . . . | . . . . . . 5 7 | . . . . . . . . | 4 . 4 . 4 . 6 .',
      bass: 'R---....F---....',
      comp: '............x...',
      drums: WIND,
      fill: TURN,
    },
    {
      name: 'A2',
      role: 'verse',
      chords: A_CHORDS,
      melody: A_MEL,
      counter:
        '0 _ 2 _ 4 _ 2 _ | 0 _ 2 _ 4 _ 2 _ | 3 _ 5 _ 3 _ 5 _ | 2 _ 4 _ 2 _ 4 2 | ' +
        '0 _ 2 _ 4 _ 2 _ | 3 _ 5 _ 0 _ 5 _ | 1 _ 4 _ 1 _ 4 _ | 2 _ 0 _ 2 _ . .',
      bass: 'R-..F-R-F-..L-..',
      comp: '....x..x....x..x',
      drums: STEPS,
      fill: TURN,
    },
    {
      name: 'B2',
      role: 'chorus',
      chords: B_CHORDS,
      melody:
        '9 _ 11 9 6 _ 9 . | 8 _ 10 8 6 _ 8 . | 7 _ 10 7 5 _ 7 . | 4 . 2 4 7 _ 9 . | ' +
        '9 _ 11 9 13 _ 11 . | 10 _ 8 _ 6 _ 8 . | 11 _ 8 6 4 _ 6 . | 7 . 4 . 7 _ . .',
      counter:
        '2 _ 4 _ 2 _ 4 _ | 6 _ 3 _ 1 _ 3 _ | 3 _ 5 _ 0 _ 3 _ | 2 _ 0 _ 2 _ . . | ' +
        '2 _ 4 _ 6 _ 4 _ | 3 _ 1 _ 3 _ 1 _ | 4 _ 1 _ 1 _ 4 _ | 0 . 2 . 0 _ . .',
      bass: 'R-..F-..R-..F-L-',
      comp: '..x...x...x...x.',
      drums: SLEIGH,
      fill: TURN,
    },
  ],
  form: ['intro', 'A', 'B', 'C', 'A2', 'B2'],
  loopFrom: 1,
  finale: 'B',
  swing: 0.08,
  drone: false,
  tremolo: { rate: 6, depth: 0 },
  kit: 'brushes',
  mix: { lead: 0.8, counter: 0.5, comp: 0.4, bass: 0.9, drums: 0.7 },
};
