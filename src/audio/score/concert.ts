/**
 * Le Grand Stade, « Soir de concert » — « Motion de danse ». Composition originale, mi dorien, 4/4 à 120 BPM : le tempo des
 * lumières et des vagues de basses (`CONCERT_BPM`). A : riff de guitare sur basse bondissante ; B : refrain disco, cuivres et
 * contrechant ; C : le chœur tient de longues notes, la batterie retient son souffle ; B2 : refrain au complet.
 */
import { CONCERT_BPM } from '../../physics/tuning';
import type { DrumBar, ThemeDef } from '../themes';
import { METER_4_4, SCALES } from './common';

const COUNT: DrumBar = { kick: 'X...X...X...X...', snare: '................', hat: 'x...x...x...x...' };
const ROCK: DrumBar = { kick: 'X.....x.X.x.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' };
const DISCO: DrumBar = { kick: 'X...X...X...X...', snare: '....X.......X..x', hat: '..X...X...X...X.' };
const FLOAT: DrumBar = { kick: 'X.......X.......', snare: '............x...', hat: 'x...x...x...x...' };
const ROLL: DrumBar = { kick: 'X...X...X...X...', snare: '....X...x.x.xxXX', hat: 'x.x.x.x.........' };

export const CONCERT: ThemeDef = {
  id: 'concert',
  title: 'Motion de danse',
  mood: 'Rock-disco à paillettes : guitare rieuse, cuivres, basse qui rebondit, chœur de tribune',
  bpm: CONCERT_BPM,
  root: 52,
  scale: SCALES.dorian,
  meter: METER_4_4,
  instruments: { lead: 'guitar', counter: 'brass', comp: 'piano', bass: 'synthbass' },
  octaves: { lead: 12, counter: 0, comp: 12 },
  sections: [
    { name: 'intro', role: 'intro', chords: [0, 6], bass: 'R-R-..R-F-F-..O-', comp: '................', drums: COUNT, fill: ROLL },
    {
      name: 'A',
      role: 'verse',
      chords: [0, 0, 3, 3, 0, 0, 6, 4],
      melody:
        '0 . 0 2 . 3 4 _ | . . 4 3 . 2 0 _ | 3 . 3 5 . 6 7 _ | . . 5 3 2 _ . . | ' +
        '0 . 0 2 . 3 4 _ | . . 7 6 . 4 2 _ | 1 . 3 . 6 _ 5 . | 4 _ . 4 6 5 4 .',
      counter:
        '. . . . . . . . | 7 _ . . . . . . | . . . . . . . . | 5 . 7 . 10 _ . . | ' +
        '. . . . . . . . | 9 _ . . 7 _ . . | . . . . 8 _ . . | 6 _ . . 8 _ . .',
      bass: 'R-.OR-.OR-.OF-O-',
      comp: '....x-.x....x-..',
      drums: ROCK,
      fill: ROLL,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: [0, 3, 6, 2, 0, 3, 4, 0],
      instruments: { lead: 'brass', counter: 'guitar' },
      melody:
        '7 _ 7 9 . 7 4 _ | 5 _ 5 7 . 5 3 _ | 6 . 8 . 10 _ 8 . | 9 _ 8 6 4 _ . . | ' +
        '7 _ 7 9 . 11 9 _ | 10 _ 9 7 . 5 7 _ | 8 . 8 9 8 . 6 . | 7 _ . 4 7 _ . .',
      counter:
        '. . 2 . 4 . 2 . | . . 3 . 5 . 3 . | . . 1 . 3 . 1 . | . . 4 . 2 . 6 . | ' +
        '. . 2 . 4 . 2 . | . . 3 . 5 . 3 . | . . 1 . 4 . 1 . | 0 . 2 . 4 _ . .',
      bass: 'R-O-R-O-R-O-F-O-',
      comp: '..x-..x-..x-..x-',
      drums: DISCO,
      fill: ROLL,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [3, 3, 6, 6, 2, 2, 4, 4],
      instruments: { lead: 'choir', counter: 'guitar' },
      melody:
        '7 _ _ _ 5 _ _ _ | 10 _ _ _ _ _ 9 7 | 8 _ _ _ 6 _ _ _ | 10 _ _ _ _ _ 8 6 | ' +
        '9 _ _ _ 6 _ _ _ | 11 _ _ _ _ _ 9 8 | 8 _ _ _ 11 _ _ _ | 13 _ _ _ 11 _ _ _',
      counter:
        '. . . . 3 . 5 . | . . . . 7 . 5 . | . . . . 1 . 3 . | . . . . 6 . 3 . | ' +
        '. . . . 2 . 4 . | . . . . 6 . 4 . | . . . . 1 . 4 . | 4 . 6 . 8 . 11 .',
      bass: 'R-----..F-----O-',
      comp: 'x---....x---....',
      drums: FLOAT,
      fill: ROLL,
    },
    {
      name: 'B2',
      role: 'chorus',
      chords: [0, 3, 6, 2, 0, 3, 4, 0],
      instruments: { lead: 'brass', counter: 'choir' },
      melody:
        '7 _ 7 9 . 7 11 _ | 10 _ 10 9 . 7 5 _ | 6 . 8 . 10 _ 13 . | 11 _ 9 8 9 _ . . | ' +
        '7 _ 7 9 . 11 14 _ | 12 _ 10 9 . 7 10 _ | 8 . 8 9 11 . 8 . | 7 _ . 4 7 _ . .',
      counter:
        '2 _ _ _ 4 _ _ _ | 3 _ _ _ 5 _ _ _ | 3 _ _ _ 1 _ _ _ | 4 _ _ _ 2 _ _ _ | ' +
        '4 _ _ _ 2 _ _ _ | 5 _ _ _ 3 _ _ _ | 4 _ _ _ 1 _ _ _ | 2 _ . . 0 _ . .',
      bass: 'R-O-R-O-R-O-F-O-',
      comp: '..x-..x-..x-..x-',
      drums: DISCO,
      fill: ROLL,
    },
  ],
  form: ['intro', 'A', 'B', 'C', 'B2'],
  loopFrom: 1,
  finale: 'B',
  swing: 0,
  drone: false,
  tremolo: { rate: 5, depth: 0.04 },
  mix: { lead: 0.82, counter: 0.42, comp: 0.32, bass: 0.9, drums: 0.72 },
};
