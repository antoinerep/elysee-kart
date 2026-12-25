/**
 * Caventou, « Sortie d'école » — « Cartable à l'envers ». Composition originale, sol majeur, 4/4 sautillant à
 * 144 BPM. La sonnette retentit, puis tout le monde sort : A, le métallophone sautille et la flûte à bec répond ;
 * B, refrain à la flûte ; C, partie de cache-cache au piano d'enfant ; A2, la flûte tient le chant du dessous ;
 * D, jeu de mains (l'un propose, l'autre répète) ; B2, tout le monde.
 * Dernier tour : saut au jeu de mains, tempo +14 %, claquements serrés, xylophone qui répète tout en écho.
 */
import type { DrumBar, ThemeDef } from '../themes';
import { METER_4_4, SCALES } from './common';

const SKIP: DrumBar = { kick: 'X.......x.....x.', snare: '....x.......x...', hat: 'x.....x.x.....x.' };
const PLAY: DrumBar = { kick: 'X.....x.X.......', snare: '....X.......X.x.', hat: 'x...x.x.x...x.x.' };
const HIDE: DrumBar = { kick: 'x...............', snare: '................', hat: 'x...x...x...x...' };
const HANDS: DrumBar = { kick: 'X.......X.......', snare: '....x..x....x.x.', hat: '..x...x...x...x.' };
const CLAPS: DrumBar = { kick: 'X.......X.......', snare: '....x...x.x.x.X.', hat: 'x.x.x.x.........' };
const CRAZY: DrumBar = { kick: 'X...x...X...x.x.', snare: '....X..x....X.x.', hat: 'x.x...x.x.x...x.' };

const A_CHORDS = [0, 3, 4, 0, 5, 1, 4, 0];
const B_CHORDS = [3, 4, 0, 5, 3, 4, 0, 0];

export const ECOLE: ThemeDef = {
  id: 'ecole',
  title: 'Cartable à l’envers',
  mood: 'Comptine de cour d’école : métallophone, flûte à bec, piano d’enfant, claquements de mains, sonnette',
  bpm: 144,
  root: 55,
  scale: SCALES.major,
  meter: METER_4_4,
  instruments: { lead: 'metallo', counter: 'recorder', comp: 'toypiano', bass: 'roundbass' },
  octaves: { lead: 12, counter: 12, comp: 0 },
  sections: [
    {
      name: 'intro',
      role: 'intro',
      chords: [0, 4],
      instruments: { lead: 'schoolbell' },
      melody: '4 _ _ _ _ _ . . | . . . . . . . .',
      counter: '. . . . . . . . | 1 . 1 . 1 2 3 .',
      bass: 'R-......L-......',
      comp: '................',
      drums: HIDE,
      fill: CLAPS,
    },
    {
      name: 'A',
      role: 'verse',
      chords: A_CHORDS,
      melody:
        '0 . 4 . 2 3 4 . | 5 . 3 . 5 _ . . | 4 . 6 . 4 3 1 . | 2 . 0 . 2 _ . . | ' +
        '5 . 7 . 5 4 2 . | 3 . 5 . 8 _ 5 . | 6 . 4 . 8 . 6 4 | 7 . 7 . 7 . . .',
      counter:
        '. . . . . . . . | . . . . . . 7 5 | . . . . . . . . | . . . . . . 4 2 | ' +
        '. . . . . . . . | 1 _ _ _ . . . . | 1 _ _ _ 4 _ _ _ | 2 . 4 . 2 . . .',
      bass: 'R-....R-F-......',
      comp: '....x.......x...',
      drums: SKIP,
      fill: CLAPS,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: B_CHORDS,
      instruments: { lead: 'recorder', counter: 'metallo' },
      melody:
        '7 7 . 5 7 _ 8 . | 8 8 . 6 8 _ 6 . | 9 . 7 . 4 . 2 4 | 5 _ . 4 5 7 . . | ' +
        '7 7 . 5 7 _ 10 . | 8 . 10 8 6 _ 4 . | 4 5 . 4 7 . 9 . | 7 . 4 . 7 _ . .',
      counter:
        '3 _ 5 _ 3 _ 5 _ | 4 _ 1 _ 4 _ 1 _ | 2 _ 4 _ 2 _ 0 _ | 0 _ 2 _ 0 _ 2 _ | ' +
        '3 _ 5 _ 3 _ 5 _ | 1 _ 4 _ 1 _ 1 _ | 2 _ 0 _ 2 _ 4 _ | 2 . 0 . 2 _ . .',
      bass: 'R-..F-..R-..L-..',
      comp: '..x...X...x...X.',
      drums: PLAY,
      fill: CLAPS,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [5, 5, 1, 1, 5, 1, 4, 4],
      instruments: { lead: 'toypiano', counter: 'xylo' },
      melody:
        '2 . 4 . 5 . 2 . | 0 . 2 . 5 _ _ . | 3 . 5 . 8 . 5 . | 1 . 3 . 5 _ _ . | ' +
        '7 . 5 . 2 . 5 7 | 8 . 5 . 3 . 5 8 | 6 . 6 . 6 8 6 4 | 1 . 4 . 6 . 8 .',
      counter:
        '. . . . . . . . | . . . . . . 9 7 | . . . . . . . . | . . . . . . 8 10 | ' +
        '0 _ . . 0 _ . . | 1 _ . . 1 _ . . | 4 . 4 . 4 . . . | . . . . . . . .',
      bass: 'R---....F---....',
      comp: '............x...',
      drums: HIDE,
      fill: CLAPS,
    },
    {
      name: 'A2',
      role: 'verse',
      chords: A_CHORDS,
      melody:
        '0 . 4 4 2 3 4 . | 5 . 3 3 5 _ 7 . | 4 . 6 6 4 3 1 . | 2 . 0 0 2 _ 4 . | ' +
        '5 . 7 7 5 4 2 . | 3 . 5 5 8 _ 5 . | 6 4 6 8 6 _ 4 _ | 7 . 4 . 7 _ . .',
      counter:
        '2 _ _ _ . . . . | 0 _ _ _ 0 _ _ _ | 1 _ _ _ 1 _ _ _ | 0 _ _ _ 0 _ _ _ | ' +
        '2 _ _ _ 0 _ _ _ | 1 _ _ _ 3 _ _ _ | 4 _ _ _ 1 _ _ _ | 2 . . . 2 4 . .',
      bass: 'R-....R-F-..L-..',
      comp: '....x.......x...',
      drums: SKIP,
      fill: CLAPS,
    },
    {
      name: 'D',
      role: 'chorus',
      chords: [0, 0, 3, 3, 0, 0, 4, 4],
      instruments: { lead: 'recorder', counter: 'metallo' },
      melody:
        '4 _ _ 2 4 . . . | . . . . . . . . | 5 _ _ 3 5 . . . | . . . . . . . . | ' +
        '7 _ _ 4 7 . . . | . . . . . . . . | 8 _ 6 _ 4 _ 1 _ | 4 4 . 4 4 . 6 8',
      counter:
        '. . . . . . . . | 4 . 4 2 4 . . . | . . . . . . . . | 5 . 5 3 5 . . . | ' +
        '. . . . . . . . | 7 . 7 4 7 . . . | 1 _ _ _ 1 _ _ _ | 1 . . 1 1 . . .',
      bass: 'R-..R-..F-..R-..',
      comp: '..x...x...x...x.',
      drums: HANDS,
      fill: CLAPS,
    },
    {
      name: 'B2',
      role: 'chorus',
      chords: B_CHORDS,
      melody:
        '7 7 5 5 7 _ 8 . | 8 8 6 6 8 _ 6 . | 9 . 7 9 7 . 4 . | 5 4 5 7 9 _ . . | ' +
        '10 10 . 7 10 _ 7 . | 8 . 10 8 6 _ 8 . | 9 7 4 7 9 7 4 7 | 7 . 7 . 7 _ . .',
      counter:
        '5 _ _ _ 3 _ _ _ | 4 _ _ _ 4 _ 1 _ | 4 _ _ _ 2 _ 0 _ | 2 _ _ _ 5 _ 4 2 | ' +
        '3 _ 5 _ 3 _ 5 _ | 1 _ _ _ 4 _ _ _ | 2 _ _ _ 4 _ _ _ | 4 . 2 . 4 _ . .',
      bass: 'R-..F-..R-..L-..',
      comp: '..x...X...x...X.',
      drums: PLAY,
      fill: CLAPS,
    },
  ],
  form: ['intro', 'A', 'B', 'C', 'A2', 'D', 'B2'],
  loopFrom: 1,
  finale: 'D',
  swing: 0.25,
  drone: false,
  tremolo: { rate: 6, depth: 0 },
  kit: 'school',
  finalLap: { tempo: 1.14, drums: CRAZY, echo: 'xylo' },
  mix: { lead: 0.95, counter: 0.6, comp: 0.4, bass: 0.95, drums: 0.7 },
};
