/**
 * Venise, « Acqua alta » — « Barcarolle en bottes ». Composition originale, ré mineur, 6/8 à 120 (noire pointée) :
 * une barcarolle qui se balance, puis se dépêche parce que les karts arrivent. Notée en 12/8 (deux mesures à 6/8).
 * A : la mandoline se dandine d'une planche à l'autre sur des pizzicatos ; B : refrain, grande phrase de gondolier en
 * majeur ; C : la clarinette traverse la place sur la pointe des bottes ; B2 : refrain au complet, contrechant ondulant.
 */
import type { DrumBar, ThemeDef } from '../themes';
import { METER_12_8, SCALES } from './common';

const ROCKING: DrumBar = { kick: 'x.....x.....', snare: '............', hat: '...x.x...x.x' };
const ROWING: DrumBar = { kick: 'X.....X.....', snare: '...x.....x..', hat: 'x.xx.xx.xx.x' };
const TIPTOE: DrumBar = { kick: 'x...........', snare: '.........x..', hat: '..x.....x...' };
const SPLASH: DrumBar = { kick: 'X.....X.....', snare: '...x.xx.xxxX', hat: 'x..x........' };

const A_CHORDS = [0, 0, 3, 0, 6, 2, 4, 0];
const B_CHORDS = [2, 6, 5, 2, 3, 0, 4, 0];

export const ACQUA: ThemeDef = {
  id: 'acqua',
  title: 'Barcarolle en bottes',
  mood: 'Venise les pieds dans l’eau : mandoline malicieuse, pizzicatos, clarinette sur la pointe des bottes',
  bpm: 120,
  root: 50,
  scale: SCALES.minor,
  meter: METER_12_8,
  instruments: { lead: 'mandolin', counter: 'clarinet', comp: 'guitar', bass: 'upright' },
  octaves: { lead: 12, counter: 0, comp: 12 },
  sections: [
    { name: 'intro', role: 'intro', chords: [0, 4], bass: 'R--...F--...', comp: '...x.x...x.x', drums: ROCKING, fill: SPLASH },
    {
      name: 'A',
      role: 'verse',
      chords: A_CHORDS,
      melody:
        '4 _ 5 4 _ 2 0 _ 2 4 _ . | 7 _ 6 7 _ 9 7 _ _ 4 _ . | 5 _ 6 7 _ 5 3 _ 5 7 _ . | 4 _ 3 2 _ 1 2 _ _ . . 4 | ' +
        '6 _ 5 6 _ 8 10 _ 8 6 _ . | 9 _ 8 9 _ 6 4 _ _ . . 4 | 6 5 4 6 _ 8 11 _ 8 6 _ 4 | 7 _ 4 2 _ 1 0 _ _ . . .',
      bass: 'R--...F--...',
      comp: '...x.x...x.x',
      drums: ROCKING,
      fill: SPLASH,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: B_CHORDS,
      melody:
        '9 _ _ _ _ 11 13 _ 11 9 _ 8 | 8 _ _ _ _ 10 13 _ 10 8 _ . | 12 _ _ _ _ 11 12 _ 9 7 _ 9 | 11 _ _ 9 _ . . 9 8 9 _ . | ' +
        '10 _ _ _ _ 12 14 _ 12 10 _ . | 11 _ _ _ _ 9 7 _ 9 11 _ . | 11 _ 10 8 _ 6 8 _ 10 11 _ 8 | 7 _ _ 4 _ 7 7 _ _ . . .',
      counter:
        '. . . 4 . 6 . . . 6 . . | . . . 3 . 6 . . . 6 . . | . . . 5 . 7 . . . 5 . . | . . . 4 . 6 4 . . . . . | ' +
        '. . . 3 . 5 . . . 5 . . | . . . 2 . 4 . . . 4 . . | . . . 4 . 4 . . . 6 . . | . . . 2 . 4 0 _ _ . . .',
      bass: 'R--..RF--..F',
      comp: '...X.x...X.x',
      drums: ROWING,
      fill: SPLASH,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [3, 3, 0, 0, 5, 5, 4, 4],
      instruments: { lead: 'clarinet', counter: 'mandolin' },
      melody:
        '3 . 5 3 . . 5 . 7 5 . . | 10 . 7 5 . 7 3 _ _ . . . | 2 . 4 2 . . 4 . 7 4 . . | 9 . 7 4 . 7 2 _ _ . . . | ' +
        '5 . 7 5 . . 7 . 9 7 . . | 12 . 9 7 . 9 5 _ _ . . . | 4 . 6 8 . 6 8 . 11 8 . . | 11 _ 10 8 _ 6 4 5 6 8 _ .',
      counter:
        '. . . . . . . . . . . . | . . . . . . . . . 10 12 10 | . . . . . . . . . . . . | . . . . . . . . . 7 9 11 | ' +
        '. . . . . . . . . . . . | . . . . . . . . . 9 7 9 | . . . . . . . . . . . . | . . . . . . . . . . . .',
      bass: 'R-....F-....',
      comp: '.....x.....x',
      drums: TIPTOE,
      fill: SPLASH,
    },
    {
      name: 'B2',
      role: 'chorus',
      chords: B_CHORDS,
      melody:
        '9 _ 7 9 _ 11 13 _ 11 9 _ 6 | 8 _ 6 8 _ 10 13 _ 10 8 _ . | 12 _ 9 12 _ 14 12 _ 9 7 _ 9 | 11 _ 9 6 _ 9 11 _ _ . . . | ' +
        '10 _ 9 10 _ 12 14 _ 12 10 _ . | 11 _ 9 11 _ 14 11 _ 9 7 _ . | 13 _ 11 8 _ 11 10 _ 8 6 _ 8 | 7 _ 9 11 _ 9 7 _ _ . . .',
      counter:
        '2 _ _ 4 _ _ 6 _ _ 4 _ _ | 3 _ _ 6 _ _ 3 _ _ 1 _ _ | 2 _ _ 5 _ _ 7 _ _ 5 _ _ | 4 _ _ 2 _ _ 4 _ _ 6 _ _ | ' +
        '3 _ _ 5 _ _ 7 _ _ 5 _ _ | 4 _ _ 2 _ _ 4 _ _ 2 _ _ | 4 _ _ 6 _ _ 4 _ _ 1 _ _ | 2 _ _ 4 _ _ 0 _ _ . . .',
      bass: 'R--..RF--..F',
      comp: '...X.x...X.x',
      drums: ROWING,
      fill: SPLASH,
    },
  ],
  form: ['intro', 'A', 'B', 'C', 'A', 'B2'],
  loopFrom: 1,
  finale: 'B',
  swing: 0,
  drone: false,
  kit: 'brushes',
  tremolo: { rate: 5.2, depth: 0.05 },
  mix: { lead: 0.76, counter: 0.4, comp: 0.36, bass: 0.72, drums: 0.42 },
};
