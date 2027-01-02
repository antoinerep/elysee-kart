/**
 * Sainte-Foy-lès-Lyon — « La Dégringolade des hauteurs ». Composition originale, sol majeur, 12/8 à 144 BPM.
 * A : la flûte part en balade entre les pavillons, le xylophone trottine derrière ; A2 : ils se répondent ;
 * C : les jardins et la chapelle, grandes tenues de chœur au-dessus d'un jet d'eau de boîte à musique ;
 * B : refrain, la traversée du terrain et la longue rue droite, tout dévale ; B2 : refrain au complet, retour par la grande rue.
 */
import type { DrumBar, ThemeDef } from '../themes';
import { METER_12_8, SCALES } from './common';

const STROLL: DrumBar = { kick: 'X.....x.....', snare: '...x.....x..', hat: 'x.xx.xx.xx.x' };
const PEBBLES: DrumBar = { kick: 'X.....x..x..', snare: '...X.x...X.x', hat: 'x.xx.xx.xx.x' };
const GARDEN: DrumBar = { kick: 'X...........', snare: '.........x..', hat: '...x.....x..' };
const DOWNHILL: DrumBar = { kick: 'X..x..X..x.x', snare: '...X.....X..', hat: 'x.xX.xx.xX.x' };
const TUMBLE: DrumBar = { kick: 'X.....X.....', snare: '...xx.xxXXXX', hat: 'x...........' };

export const SAINTEFOY: ThemeDef = {
  id: 'saintefoy',
  title: 'La Dégringolade des hauteurs',
  mood: 'Course de colline : flûte en balade, xylophone qui dévale, chœur léger au-dessus des jardins',
  bpm: 144,
  root: 55,
  scale: SCALES.major,
  meter: METER_12_8,
  instruments: { lead: 'flute', counter: 'xylo', comp: 'guitar', bass: 'upright' },
  octaves: { lead: 12, counter: 12, comp: 0 },
  sections: [
    {
      name: 'intro',
      role: 'intro',
      chords: [0, 4],
      counter: '0 . 2 4 . 2 4 . 5 7 . . | 8 . 6 4 . 6 4 . 3 1 . .',
      bass: 'R-....F-....',
      comp: '............',
      drums: GARDEN,
    },
    {
      name: 'A',
      role: 'verse',
      chords: [0, 0, 3, 4, 0, 5, 3, 4],
      melody:
        '4 _ 4 5 _ 4 2 _ 0 2 _ . | 4 _ 5 7 _ 5 4 _ _ . . . | 5 _ 5 7 _ 5 3 _ 2 3 _ . | 4 _ 3 1 _ 3 4 _ _ . . . | ' +
        '4 _ 4 5 _ 4 2 _ 4 7 _ . | 9 _ 7 5 _ 7 9 _ _ . . . | 7 _ 5 3 _ 5 7 _ 5 3 _ . | 4 _ 6 8 _ 6 4 _ _ . . .',
      bass: 'R-.F-.O-.F-.',
      comp: '...x-....x-.',
      drums: STROLL,
      fill: TUMBLE,
    },
    {
      name: 'A2',
      role: 'verse',
      chords: [0, 0, 3, 4, 0, 5, 4, 0],
      melody:
        '4 _ 4 5 _ 4 2 _ 0 2 _ . | 4 _ 5 7 _ 5 4 _ _ . . . | 5 _ 5 7 _ 5 3 _ 2 3 _ . | 4 _ 3 1 _ 3 4 _ _ . . . | ' +
        '7 _ 7 8 _ 7 4 _ 7 9 _ . | 9 _ 7 5 _ 7 9 _ _ . . . | 8 _ 6 4 _ 6 8 _ 10 8 _ . | 7 _ 4 2 _ 4 0 _ _ . . .',
      counter:
        '. . . . . . . . . . . . | . . . . . . . . 7 9 . 7 | . . . . . . . . . . . . | . . . . . . . . 8 6 . 4 | ' +
        '. . . . . . . . . . . . | . . . . . . . . 5 7 . 9 | . . . . . . . . . . . . | . . . . . . . . 4 2 . 0',
      bass: 'R-.F-.O-.F-R',
      comp: '...x-....x-.',
      drums: PEBBLES,
      fill: TUMBLE,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [5, 5, 3, 3, 1, 1, 4, 4],
      instruments: { lead: 'choir', counter: 'musicbox' },
      melody:
        '7 _ _ _ _ _ 9 _ _ _ _ _ | 5 _ _ _ _ _ _ _ _ _ _ _ | 7 _ _ _ _ _ 5 _ _ _ _ _ | 3 _ _ _ _ _ _ _ _ _ _ _ | ' +
        '5 _ _ _ _ _ 8 _ _ _ _ _ | 3 _ _ _ _ _ 5 _ _ _ _ _ | 4 _ _ _ _ _ 6 _ _ _ _ _ | 8 _ _ _ _ _ _ _ _ _ _ _',
      counter:
        '5 . 7 9 . 7 12 . 9 7 . . | 5 . 7 9 . 7 5 . . . . . | 3 . 5 7 . 5 10 . 7 5 . . | 3 . 5 7 . 5 3 . . . . . | ' +
        '1 . 3 5 . 3 8 . 5 3 . . | 1 . 3 5 . 8 10 . . . . . | 4 . 6 8 . 6 11 . 8 6 . . | 4 . 6 8 . 11 13 . . . . .',
      bass: 'R-----F-----',
      comp: 'x-----x-----',
      drums: GARDEN,
      fill: TUMBLE,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: [0, 4, 5, 3, 0, 4, 3, 4],
      melody:
        '11 _ _ 9 _ 7 9 _ 7 4 _ . | 8 _ _ 6 _ 4 6 _ 8 11 _ . | 12 _ _ 11 _ 9 7 _ 9 5 _ . | 7 _ 5 3 _ 5 7 _ _ 9 _ . | ' +
        '11 _ _ 9 _ 7 9 _ 11 14 _ . | 13 _ _ 11 _ 8 6 _ 8 11 _ . | 10 _ 9 7 _ 5 7 _ 5 3 _ . | 4 _ 6 8 _ 6 8 _ 11 8 _ .',
      counter:
        '4 . . 4 . . 2 . . 2 . . | 1 . . 1 . . 4 . . 4 . . | 2 . . 2 . . 5 . . 5 . . | 3 . . 3 . . 0 . . 0 . . | ' +
        '4 . . 4 . . 2 . . 2 . . | 1 . . 1 . . 4 . . 4 . . | 5 . . 5 . . 3 . . 3 . . | 6 . . 6 . . 4 . 3 1 . .',
      bass: 'R-RF-.O-OF-.',
      comp: '..x-.x-.x-.x',
      drums: DOWNHILL,
      fill: TUMBLE,
    },
    {
      name: 'B2',
      role: 'chorus',
      chords: [0, 4, 5, 3, 0, 4, 4, 0],
      melody:
        '11 _ _ 9 _ 7 9 _ 7 4 _ . | 8 _ _ 6 _ 4 6 _ 8 11 _ . | 12 _ _ 11 _ 9 7 _ 9 5 _ . | 7 _ 5 3 _ 5 7 _ _ 9 _ . | ' +
        '11 _ _ 9 _ 7 9 _ 11 14 _ . | 13 _ _ 11 _ 8 6 _ 8 11 _ . | 8 _ 8 11 _ 8 6 _ 6 4 _ . | 7 _ 9 7 _ 4 7 _ _ . . .',
      counter:
        '4 . 7 4 . 2 0 . 2 4 . . | 6 . 8 6 . 4 1 . 4 6 . . | 5 . 7 9 . 7 5 . 2 5 . . | 3 . 5 7 . 5 3 . 0 3 . . | ' +
        '4 . 7 4 . 2 0 . 2 4 . . | 6 . 8 6 . 4 1 . 4 6 . . | 4 . 6 8 . 6 4 . 3 1 . . | 0 . 2 4 . 2 0 . . . . .',
      bass: 'R-RF-.O-OF-R',
      comp: '..x-.x-.x-.x',
      drums: DOWNHILL,
      fill: TUMBLE,
    },
  ],
  form: ['intro', 'A', 'A2', 'C', 'B', 'B2'],
  loopFrom: 1,
  finale: 'B',
  swing: 0,
  drone: false,
  tremolo: { rate: 5, depth: 0.05 },
  mix: { lead: 0.85, counter: 0.5, comp: 0.34, bass: 0.85, drums: 0.66 },
};
