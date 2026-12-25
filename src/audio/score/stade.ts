/**
 * Le Grand Stade — « Fanfare pour une pelouse volante ». Composition originale, fa majeur, 4/4 à 144 BPM.
 * A : la fanfare entre au pas, une question, une réponse ; A2 : le trombone s'en mêle et marche sur les pieds du cornet ;
 * C : la demi-pelouse se lève, chœur et longues tenues au-dessus d'un roulement ; B : refrain, tout le stade debout ;
 * B2 : refrain au complet, contrechant en marches.
 */
import type { DrumBar, ThemeDef } from '../themes';
import { METER_4_4, SCALES } from './common';

const STOMP: DrumBar = { kick: 'X...X.......X...', snare: '........X.......', hat: '..x...x...x...x.' };
const MARCH: DrumBar = { kick: 'X.......X.....x.', snare: '....X.xx....X.xx', hat: 'x...x...x...x...' };
const PARADE: DrumBar = { kick: 'X.....x.X...x...', snare: '....X.......X.xx', hat: 'x.x.x.x.x.x.x.x.' };
const RISE: DrumBar = { kick: 'X...............', snare: 'x.x.x.x.x.x.x.x.', hat: '................' };
const ROLL: DrumBar = { kick: 'X...X...X...X...', snare: 'x.x.x.xxx.xxXxXX', hat: '................' };

export const STADE: ThemeDef = {
  id: 'stade',
  title: 'Fanfare pour une pelouse volante',
  mood: 'Soir de fête : cornet fier, trombone farceur, chœur de tribune, tambours qui tapent du pied',
  bpm: 144,
  root: 53,
  scale: SCALES.major,
  meter: METER_4_4,
  instruments: { lead: 'cornet', counter: 'trombone', comp: 'piano', bass: 'tuba' },
  octaves: { lead: 12, counter: 0, comp: 12 },
  sections: [
    {
      name: 'intro',
      role: 'intro',
      chords: [0, 4],
      melody: '0 . 0 0 4 _ . . | 1 . 1 1 6 _ . .',
      bass: 'R-..F-..R-..F-..',
      comp: 'x-......x-......',
      drums: STOMP,
    },
    {
      name: 'A',
      role: 'verse',
      chords: [0, 0, 3, 4, 0, 5, 3, 4],
      melody:
        '0 . 0 2 4 _ . 2 | 4 _ 7 _ 4 _ . . | 3 . 3 5 7 _ . 5 | 6 _ 4 _ 8 _ . . | ' +
        '7 . 7 8 9 _ . 7 | 9 _ 7 _ 5 _ . . | 3 . 5 . 7 . 10 . | 8 _ 6 _ 4 _ . .',
      bass: 'R-..F-..R-..F-..',
      comp: '....x-......x-..',
      drums: MARCH,
      fill: ROLL,
    },
    {
      name: 'A2',
      role: 'verse',
      chords: [0, 0, 3, 4, 0, 5, 4, 0],
      melody:
        '0 . 0 2 4 _ . 2 | 4 _ 7 _ 4 _ . . | 3 . 3 5 7 _ . 5 | 6 _ 4 _ 8 _ . . | ' +
        '9 . 9 8 7 _ . 4 | 5 _ 7 _ 9 _ . . | 8 . 6 . 4 . 6 . | 7 _ . 4 7 _ . .',
      counter:
        '. . . . . . . . | . . . . . . 4 2 | 0 _ . . . . . . | . . . . . . 4 6 | ' +
        '7 _ . . . . . . | . . . . . . 7 5 | 4 _ . 1 4 _ . . | 2 _ . 2 0 _ . .',
      bass: 'R-..F-..R-F-O-F-',
      comp: '....x-......x-x-',
      drums: MARCH,
      fill: ROLL,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [5, 5, 2, 2, 3, 3, 1, 4],
      instruments: { lead: 'choir', counter: 'cornet' },
      melody:
        '5 _ _ _ 7 _ _ _ | 9 _ _ _ _ _ 8 7 | 6 _ _ _ 4 _ _ _ | 6 _ _ _ _ _ 4 6 | ' +
        '7 _ _ _ 5 _ _ _ | 10 _ _ _ _ _ 9 7 | 8 _ _ _ 10 _ _ _ | 11 _ _ _ 8 _ _ _',
      counter:
        '. . . . . . 5 7 | . . . . 2 . 5 . | . . . . . . 4 6 | . . . . 2 . 4 . | ' +
        '. . . . . . 5 7 | . . . . 3 . 5 . | 1 . 3 . 5 . 8 . | 4 . 6 . 8 . 11 .',
      bass: 'R-----..F-----..',
      comp: 'x---....x---....',
      drums: RISE,
      fill: ROLL,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: [0, 4, 5, 2, 3, 0, 1, 4],
      melody:
        '4 _ . 4 7 _ 9 _ | 8 _ . 6 4 _ . 6 | 7 _ . 7 9 _ 7 _ | 6 _ . 4 2 _ . 4 | ' +
        '5 . 7 . 10 _ 9 _ | 7 . 4 . 9 _ 7 _ | 8 . 5 . 3 . 5 8 | 11 _ 8 _ 6 _ . .',
      counter:
        '2 _ _ _ 0 _ _ _ | 1 _ _ _ 4 _ _ _ | 5 _ _ _ 2 _ _ _ | 4 _ _ _ 2 _ _ _ | ' +
        '3 _ _ _ 5 _ _ _ | 4 _ _ _ 2 _ _ _ | 3 _ _ _ 5 _ _ _ | 4 _ _ _ 1 _ _ _',
      bass: 'R-.RF-..O-.OF-..',
      comp: '..x-..X-..x-..X-',
      drums: PARADE,
      fill: ROLL,
    },
    {
      name: 'B2',
      role: 'chorus',
      chords: [0, 4, 5, 2, 3, 0, 4, 0],
      melody:
        '4 _ 4 4 7 _ 9 _ | 8 _ 8 6 4 _ 6 _ | 7 _ 7 7 9 _ 12 _ | 11 _ 9 6 4 _ 6 _ | ' +
        '10 . 7 . 10 _ 12 _ | 11 . 9 . 7 _ 9 _ | 8 . 8 9 8 . 6 . | 7 _ . 4 7 _ . .',
      counter:
        '2 _ 4 _ 7 _ 4 _ | 1 _ 4 _ 6 _ 4 _ | 2 _ 5 _ 7 _ 5 _ | 2 _ 4 _ 6 _ 4 _ | ' +
        '3 _ 5 _ 7 _ 5 _ | 2 _ 4 _ 7 _ 4 _ | 1 _ 4 _ 6 _ 4 _ | 4 _ . 2 0 _ . .',
      bass: 'R-.RF-R-O-.OF-R-',
      comp: '..x-..X-..x-..X-',
      drums: PARADE,
      fill: ROLL,
    },
  ],
  form: ['intro', 'A', 'A2', 'C', 'B', 'B2'],
  loopFrom: 1,
  finale: 'B',
  swing: 0,
  drone: false,
  tremolo: { rate: 5, depth: 0.05 },
  mix: { lead: 0.88, counter: 0.5, comp: 0.3, bass: 0.85, drums: 0.7 },
};
