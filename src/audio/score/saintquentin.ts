/**
 * Saint-Quentin — « Le Tour des cloches ». Composition originale, sol dorien, 4/4 à 138 BPM.
 * A : la clarinette sort du parc au petit trot, les cloches ponctuent ; A2 : elles prennent goût à répondre ;
 * C : au pied de la basilique, longues tenues de chœur et carillon qui descend ; B : refrain, à fond autour de la tour ;
 * B2 : refrain au complet, les cloches ne lâchent plus la clarinette.
 */
import type { DrumBar, ThemeDef } from '../themes';
import { METER_4_4, SCALES } from './common';

const TROT: DrumBar = { kick: 'X.....x.X.......', snare: '....X.......X..x', hat: 'x.x.x.x.x.x.x.x.' };
const COBBLES: DrumBar = { kick: 'X..x..x.X..x....', snare: '....X.......X...', hat: 'x.xxx.x.x.xxx.x.' };
const TOLL: DrumBar = { kick: 'X.......x.......', snare: '............x...', hat: '....x.......x...' };
const RUN: DrumBar = { kick: 'X...X...X...X.x.', snare: '....X..x....X.x.', hat: '..x...x...x...x.' };
const ROLL: DrumBar = { kick: 'X.......X...X...', snare: '....x.x.x.xxXxXX', hat: 'x...............' };

export const SAINTQUENTIN: ThemeDef = {
  id: 'saintquentin',
  title: 'Le Tour des cloches',
  mood: 'Course en ville : clarinette espiègle, cloches qui répondent, chœur sous les voûtes, pavés sous les roues',
  bpm: 138,
  root: 55,
  scale: SCALES.dorian,
  meter: METER_4_4,
  instruments: { lead: 'clarinet', counter: 'bell', comp: 'piano', bass: 'upright' },
  octaves: { lead: 12, counter: 12, comp: 0 },
  sections: [
    {
      name: 'intro',
      role: 'intro',
      chords: [0, 3],
      counter: '7 _ . 4 _ . 2 _ | 5 _ . 3 _ . 0 _',
      bass: 'R-......F-......',
      comp: '................',
      drums: TOLL,
    },
    {
      name: 'A',
      role: 'verse',
      chords: [0, 0, 3, 3, 0, 6, 3, 4],
      melody:
        '4 . 2 4 . 0 2 . | 4 _ 5 4 2 _ . . | 5 . 3 5 . 7 5 . | 9 _ 7 5 3 _ . . | ' +
        '4 . 2 4 . 7 6 . | 8 _ 6 _ 3 _ . . | 5 . 7 5 3 . 2 . | 1 _ . 3 4 _ . .',
      bass: 'R-..F-..O-..F-..',
      comp: '....x-......x-..',
      drums: TROT,
      fill: ROLL,
    },
    {
      name: 'A2',
      role: 'verse',
      chords: [0, 0, 3, 3, 0, 6, 4, 0],
      melody:
        '4 . 2 4 . 0 2 . | 4 _ 5 4 2 _ . . | 5 . 3 5 . 7 5 . | 9 _ 7 5 3 _ . . | ' +
        '7 . 6 7 . 9 7 . | 8 _ 6 _ 10 _ . . | 8 . 6 4 . 1 4 . | 2 _ 1 _ 0 _ . .',
      counter:
        '. . . . . . . . | . . . . . . 7 4 | . . . . . . . . | . . . . . . 5 7 | ' +
        '. . . . 4 _ . . | . . . . . . 6 3 | . . . . 1 _ . . | . . . . 7 _ 4 _',
      bass: 'R-..F-..O-F-R-F-',
      comp: '....x-..x-..x-..',
      drums: COBBLES,
      fill: ROLL,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [2, 2, 6, 6, 3, 3, 4, 4],
      instruments: { lead: 'choir', counter: 'bell' },
      melody:
        '4 _ _ _ _ _ 2 _ | 6 _ _ _ _ _ _ _ | 3 _ _ _ _ _ 1 _ | 6 _ _ _ 8 _ _ _ | ' +
        '7 _ _ _ _ _ 5 _ | 10 _ _ _ 9 _ _ _ | 8 _ _ _ _ _ 6 _ | 11 _ _ _ _ _ _ _',
      counter:
        '9 . 8 . 6 . 4 . | 2 . . . 6 . . . | 8 . 6 . 5 . 3 . | 1 . . . 3 . . . | ' +
        '10 . 9 . 7 . 5 . | 3 . . . 7 . . . | 11 . 10 . 8 . 6 . | 4 . 6 . 8 . 11 .',
      bass: 'R-------F-------',
      comp: 'x-------x-------',
      drums: TOLL,
      fill: ROLL,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: [0, 6, 3, 0, 2, 6, 3, 4],
      melody:
        '7 _ 7 9 _ 7 11 _ | 10 _ 8 _ 6 _ 8 . | 9 _ 7 5 _ 7 9 _ | 11 _ 9 _ 7 _ . . | ' +
        '9 _ 9 11 _ 9 6 _ | 8 _ 10 _ 8 _ 6 . | 7 _ 5 7 _ 9 10 _ | 8 _ . 6 4 _ . .',
      counter:
        '0 _ _ _ 4 _ _ _ | 3 _ _ _ 1 _ _ _ | 0 _ _ _ 3 _ _ _ | 4 _ _ _ 2 _ _ _ | ' +
        '2 _ _ _ 4 _ _ _ | 3 _ _ _ 6 _ _ _ | 5 _ _ _ 3 _ _ _ | 4 _ _ _ 1 _ _ _',
      bass: 'R-.RF-.FO-.OF-F-',
      comp: '..x-..x-..x-..x-',
      drums: RUN,
      fill: ROLL,
    },
    {
      name: 'B2',
      role: 'chorus',
      chords: [0, 6, 3, 0, 2, 6, 4, 0],
      melody:
        '7 _ 7 9 _ 7 11 _ | 10 _ 8 _ 6 _ 8 . | 9 _ 7 5 _ 7 9 _ | 11 _ 9 _ 12 _ 11 . | ' +
        '9 _ 11 13 _ 11 9 _ | 8 _ 10 _ 13 _ 10 . | 11 _ 8 6 _ 8 4 _ | 7 _ 4 _ 7 _ . .',
      counter:
        '4 . 7 . 4 . 2 . | 3 . 6 . 3 . 1 . | 5 . 7 . 5 . 3 . | 4 . 2 . 4 . 7 . | ' +
        '6 . 4 . 6 . 9 . | 8 . 6 . 3 . 6 . | 4 . 6 . 8 . 6 . | 7 _ 4 _ 0 _ . .',
      bass: 'R-.RF-.FO-.OF-R-',
      comp: '..x-..x-..x-..x-',
      drums: RUN,
      fill: ROLL,
    },
  ],
  form: ['intro', 'A', 'A2', 'C', 'B', 'B2'],
  loopFrom: 1,
  finale: 'B',
  swing: 0,
  drone: false,
  tremolo: { rate: 5, depth: 0.04 },
  mix: { lead: 0.85, counter: 0.42, comp: 0.32, bass: 0.85, drums: 0.68 },
};
