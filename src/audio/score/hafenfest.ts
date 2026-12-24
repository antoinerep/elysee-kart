/**
 * Hambourg, « Hafengeburtstag » — « Elf Heringe, kein Ton ». Composition originale, ré mixolydien, 4/4 chaloupé à
 * 122 BPM : le Shantychor « Die heiseren Heringe », sans paroles. A : l'accordéon appelle, les voix graves répondent ;
 * B : refrain à deux voix d'hommes ; C : l'accordéon s'étire sur les tenues du chœur ; A2 : le chœur appelle,
 * l'accordéon répond ; B2 : refrain, fifre de bord par-dessus et accords du chœur.
 */
import type { DrumBar, ThemeDef } from '../themes';
import { METER_4_4, SCALES } from './common';

const HAUL: DrumBar = { kick: 'X.......x.......', snare: '....x.......x...', hat: '......x.......x.' };
const DECK: DrumBar = { kick: 'X.......X.....x.', snare: '....X.......X...', hat: '..x...x...x...x.' };
const SWAY: DrumBar = { kick: 'x...............', snare: '............x...', hat: '....x.......x...' };
const ROLL: DrumBar = { kick: 'X.......X.......', snare: '....x.....x.X.x.', hat: '................' };

const B_MEL =
  '4 _ _ 4 5 _ 4 _ | 3 _ _ 5 7 _ _ _ | 7 _ _ 5 4 _ 2 _ | 3 _ _ 1 3 _ . . | ' +
  '4 _ _ 4 5 _ 7 _ | 8 _ 7 _ 5 _ 3 _ | 6 _ 6 _ 3 _ 1 _ | 0 _ _ _ 0 _ _ .';
const VERSE = [0, 0, 6, 6, 3, 0, 6, 0];
const CHORUS = [0, 3, 0, 6, 0, 3, 6, 0];

export const HAFENFEST: ThemeDef = {
  id: 'hafenfest',
  title: 'Elf Heringe, kein Ton',
  mood: 'Chant de marins sans paroles : chœur grave, accordéon, fifre, tuba, coups de talon sur le pont',
  bpm: 122,
  root: 50,
  scale: SCALES.mixolydian,
  meter: METER_4_4,
  instruments: { lead: 'accordion', counter: 'choir', comp: 'accordion', bass: 'tuba' },
  octaves: { lead: 0, counter: 0, comp: 3 }, // accords entre fa3 et mi4 : les chanteurs restent des hommes
  sections: [
    {
      name: 'intro',
      role: 'intro',
      chords: [0, 6],
      bass: 'R-----..R-----..',
      comp: '....x-......x-..',
      drums: HAUL,
      fill: ROLL,
    },
    {
      name: 'A',
      role: 'verse',
      chords: VERSE,
      melody:
        '7 _ 9 11 _ 12 11 _ | . . . . . . . . | 10 _ 8 10 _ 11 10 8 | . . . . . . . . | ' +
        '10 _ 12 14 _ 12 10 _ | 11 _ 9 7 _ 9 11 _ | 10 _ 8 _ 6 _ 8 _ | 7 _ _ . . . . .',
      counter:
        '. . . . . . . . | 4 _ _ 2 0 _ . . | . . . . . . . . | 3 _ _ 1 -1 _ . . | ' +
        '3 _ _ _ _ _ _ _ | 2 _ _ _ _ _ _ _ | 1 _ _ _ _ _ _ _ | 0 _ . 4 4 _ 0 _',
      bass: 'R-----..F-----..',
      comp: '....x-......x-..',
      drums: HAUL,
      fill: ROLL,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: CHORUS,
      instruments: { lead: 'choir' },
      melody: B_MEL,
      counter:
        '2 _ _ 2 3 _ 2 _ | -2 _ _ 3 5 _ _ _ | 4 _ _ 3 2 _ 0 _ | 1 _ _ -1 1 _ . . | ' +
        '2 _ _ 2 3 _ 5 _ | 5 _ 5 _ 3 _ -2 _ | 3 _ 3 _ 1 _ -1 _ | -3 _ _ _ 0 _ . .',
      bass: 'R---..F-R---..L-',
      comp: '....X-......X-..',
      drums: DECK,
      fill: ROLL,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [3, 3, 0, 0, 4, 4, 6, 6],
      melody:
        '10 _ _ _ 12 _ 14 _ | 12 _ _ 10 10 _ _ _ | 11 _ _ _ 9 _ 7 _ | 9 _ _ 11 11 _ _ _ | ' +
        '11 _ _ _ 13 _ 15 _ | 13 _ _ 11 8 _ _ _ | 10 _ _ _ 8 _ 6 _ | 8 _ 10 _ 13 _ . .',
      counter:
        '3 _ _ _ _ _ _ _ | 5 _ _ _ _ _ _ _ | 4 _ _ _ _ _ _ _ | 2 _ _ _ _ _ _ _ | ' +
        '4 _ _ _ _ _ _ _ | 1 _ _ _ _ _ _ _ | 3 _ _ _ _ _ _ _ | 1 _ _ _ 3 _ . .',
      bass: 'R-------F-------',
      comp: '........x---....',
      drums: SWAY,
      fill: ROLL,
    },
    {
      name: 'A2',
      role: 'verse',
      chords: VERSE,
      instruments: { lead: 'choir', counter: 'accordion' },
      melody:
        '0 _ 2 4 _ 5 4 _ | . . . . . . . . | 3 _ 1 3 _ 4 3 1 | . . . . . . . . | ' +
        '3 _ 5 7 _ 5 3 _ | 4 _ 2 0 _ 2 4 _ | 3 _ 1 _ -1 _ 1 _ | 0 _ _ . . . . .',
      counter:
        '. . . . . . . . | 7 9 11 _ 9 _ 7 . | . . . . . . . . | 10 8 6 _ 8 _ 10 . | ' +
        '12 _ _ _ 10 _ _ _ | 9 _ _ _ 11 _ _ _ | 10 _ _ _ 8 _ _ _ | 7 _ . 11 11 _ 14 _',
      bass: 'R-----..F-----..',
      comp: '....x-......x-..',
      drums: HAUL,
      fill: ROLL,
    },
    {
      name: 'B2',
      role: 'chorus',
      chords: CHORUS,
      instruments: { lead: 'choir', counter: 'flute', comp: 'choir' },
      melody: B_MEL,
      counter:
        '9 _ 11 _ 9 _ 11 _ | 10 _ 12 _ 14 _ 12 _ | 11 _ 9 _ 11 _ 9 _ | 8 _ 10 _ 8 10 13 _ | ' +
        '9 _ 11 _ 9 _ 11 _ | 12 _ 10 _ 12 _ 10 _ | 13 _ 10 _ 8 _ 10 _ | 9 _ 11 _ 14 _ _ .',
      bass: 'R---..F-R---..L-',
      comp: '........x----...',
      drums: DECK,
      fill: ROLL,
    },
  ],
  form: ['intro', 'A', 'B', 'C', 'A2', 'B2'],
  loopFrom: 1,
  finale: 'B',
  swing: 0.5,
  drone: false,
  tremolo: { rate: 5, depth: 0.06 },
  kit: 'street',
  mix: { lead: 0.8, counter: 0.55, comp: 0.27, bass: 0.7, drums: 0.62 },
};
