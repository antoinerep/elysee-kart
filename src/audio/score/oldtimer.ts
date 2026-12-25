/**
 * Stadtpark, « Course d'anciennes » — « Zylinder sechs hustet ». Composition originale, si bémol majeur, swing à
 * 148 BPM, écrit en 12/8 (la croche « en l'air » tombe sur le 3e tiers du temps). Contrebasse qui marche note à note,
 * balais, piano en accords de sixte et de septième. A : clarinette ; B : trompette bouchée ; C : le piano bavarde,
 * la contrebasse passe à deux temps ; A2 : clarinette en triolets ; D : trompette et clarinette se répondent ; B2 : tous.
 * Dernier tour : saut en D, tempo +11 %, grosse caisse sur chaque temps, trombone sous la mélodie.
 */
import type { DrumBar, ThemeDef } from '../themes';
import { METER_12_8, SCALES } from './common';

const RIDE: DrumBar = { kick: 'x.....x.....', snare: '...x.....x..', hat: 'x..x.xx..x.x' };
const PUSH: DrumBar = { kick: 'x.....x....x', snare: '...X.....X.x', hat: 'x..x.xx..x.x' };
const SOFT: DrumBar = { kick: 'x...........', snare: '...x.....x..', hat: '...x.....x..' };
const TURN: DrumBar = { kick: 'x.....x.....', snare: '...x.xx.xX.X', hat: 'x..x........' };
const HOT: DrumBar = { kick: 'X..x..X..x..', snare: '..xX.x..xX.x', hat: 'X..x..X..x.x' };

/** Contrebasse : un jeton par temps (noire). */
const walk = (beats: string): string => beats.replace(/[^\s|]+/g, (t) => (t === '_' ? '_ _ _' : `${t} _ _`));
const NO_BASS = '............';

const A_CHORDS = [0, 5, 1, 4, 0, 5, 1, 4];
const B_CHORDS = [3, 3, 0, 5, 1, 4, 0, 4];

export const OLDTIMER: ThemeDef = {
  id: 'oldtimer',
  title: 'Zylinder sechs hustet',
  mood: 'Swing des années 1950 : contrebasse, balais, piano, clarinette et trompette bouchée',
  bpm: 148,
  root: 58,
  scale: SCALES.major,
  meter: METER_12_8,
  instruments: { lead: 'clarinet', counter: 'muted', comp: 'piano', bass: 'upright' },
  octaves: { lead: 0, counter: 0, comp: 0 },
  sections: [
    {
      name: 'intro',
      role: 'intro',
      chords: [0, 4],
      bass: NO_BASS,
      walk: walk('0 2 4 5 | 4 3 2 1'),
      comp: NO_BASS,
      drums: SOFT,
      fill: TURN,
    },
    {
      name: 'A',
      role: 'verse',
      chords: A_CHORDS,
      melody:
        '. . 4 5 _ 4 7 _ _ . . 5 | 7 _ 5 4 _ 2b 2 _ . . . . | . . 3 4 _ 3 5 _ _ . . 3 | 4 _ 3 1 _ . 4 _ _ _ . . | ' +
        '. . 4 5 _ 4 7 _ _ . . 8 | 9 _ 7 9 _ . 7 _ 5 _ . . | 8 _ 5 3 _ 5 8 _ . 7 _ . | 6 _ 4 1 _ 4 6 _ . . . .',
      counter:
        '. . . . . . . . . . . . | . . . . . . . . . 4 _ 2 | . . . . . . . . . . . . | . . . . . . 1 _ _ _ . . | ' +
        '. . . . . . . . . . . . | 2 _ _ _ . . . . . . . . | 3 _ _ _ _ . 1 _ _ . . . | 1 _ _ _ _ . 3 _ . 4 _ 5',
      bass: NO_BASS,
      walk: walk('0 2 4 4# | 5 4 2 2b | 1 3 5 3# | 4 6 8 6 | 7 4 5 4# | 5 4 2 2b | 1 2 3 3# | 4 3 2 1'),
      comp: 'x....x......',
      drums: RIDE,
      fill: TURN,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: B_CHORDS,
      instruments: { lead: 'muted', counter: 'clarinet' },
      melody:
        '7 _ 7 . . 8 7 _ 5 3 _ . | . . 5 7 _ 5 10 _ _ _ . . | 9 _ 9 . . 8 9 _ 7 4 _ . | . . 4 5 _ 7 9 _ _ _ . . | ' +
        '10 _ 8 . . 10 8 _ 5 3 _ . | . . 4 6 _ 8 11 _ _ 10 _ 8 | 9 _ 7 2b _ 2 4 _ 7 _ _ . | . . . 8 _ 6 4 _ . . . .',
      counter:
        '3 _ _ _ _ _ 5 _ _ _ _ . | 0 _ _ _ . . . . . 5 _ 3 | 2 _ _ _ _ _ 4 _ _ _ _ . | 0 _ _ _ . . . . . 4 _ 2 | ' +
        '1 _ _ _ _ _ 3 _ _ _ _ . | 1 _ _ _ . . 4 _ _ _ . . | 4 _ _ _ _ _ 2 _ _ . . . | . . . 3 _ 3 1 _ . 4 _ 5',
      bass: NO_BASS,
      walk: walk('3 5 7 5 | 3 4 5 6 | 7 6 5 4 | 5 4 2 2b | 1 3 5 3# | 4 5 6 8 | 7 5 4 2 | 4 3 2 1'),
      comp: '..x..X...x..',
      drums: PUSH,
      fill: TURN,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [5, 5, 1, 1, 3, 3, 4, 4],
      instruments: { lead: 'piano', counter: 'clarinet' },
      melody:
        '9 _ 9 8 _ 7 9 _ . . . . | 7 _ 5 . . 4 5 _ _ . . . | 10 _ 10 9 _ 8 10 _ . . . . | 8 _ 5 . . 4 5 _ _ . . . | ' +
        '12 _ 10 7 _ . 10 _ 7 5 _ . | . . 5 7 _ 8 10 _ _ _ . . | 11 _ 8 6 _ 8 11 _ 8 6 _ . | 4 . 4 . . 4 6 _ . 8 _ .',
      counter:
        '. . . . . . . . . 2 _ 0 | . . . . . . . . . 2 _ 4 | . . . . . . . . . 3 _ 1 | . . . . . . . . . 3 _ 5 | ' +
        '3 _ _ _ _ _ _ _ _ . . . | 5 _ _ _ _ _ 3 _ _ _ . . | 4 _ _ _ _ _ 1 _ _ _ _ . | 1 _ _ _ _ . 4 _ . 6 _ .',
      bass: NO_BASS,
      walk: walk('5 _ 2 _ | 5 _ 4 2 | 1 _ 5 _ | 1 _ 3 2 | 3 _ 7 _ | 3 _ 5 3# | 4 _ 8 _ | 4 5 6 8'),
      comp: '...x........',
      drums: SOFT,
      fill: TURN,
    },
    {
      name: 'A2',
      role: 'verse',
      chords: A_CHORDS,
      melody:
        '. . 4 5 7 5 4 _ 7 _ . 5 | 7 _ 9 7 5 4 2 _ . . . . | . . 3 4 5 4 3 _ 8 _ . 7 | 6 _ 4 3 _ 1 4 _ _ _ . . | ' +
        '. . 4 5 7 8 9 _ 7 _ . 8 | 9 _ 7 5 _ 7 9 _ . 7 _ . | 10 _ 8 5 _ 3 5 _ 8 _ . . | 8 _ 6 4 _ 6 8 _ . . . .',
      counter:
        '2 _ _ _ _ _ _ _ . . . . | 2 _ _ _ _ _ 0 _ _ 4 _ 2 | 1 _ _ _ _ _ _ _ . . . . | 1 _ _ _ _ _ 1 _ _ _ . . | ' +
        '2 _ _ _ _ . 4 _ _ _ . . | 5 _ _ _ . . 2 _ _ _ _ . | 3 _ _ _ _ _ 1 _ _ _ . . | 1 _ _ _ _ _ 3 _ . 4 _ 5',
      bass: NO_BASS,
      walk: walk('7 5 4 4# | 5 7 5 2b | 1 3 5 3# | 4 5 6 8 | 7 5 2 4# | 5 4 2 2b | 1 3 5 3# | 4 6 4 2'),
      comp: 'x....x...x..',
      drums: RIDE,
      fill: TURN,
    },
    {
      name: 'D',
      role: 'chorus',
      chords: [0, 3, 0, 0, 1, 4, 0, 4],
      instruments: { lead: 'muted', counter: 'clarinet' },
      melody:
        '4 _ 2b 2 _ . 4 _ 7 . . . | . . . . . . . . . . . . | 4 _ 2b 2 _ . 4 _ 9 . . . | . . . . . . . . . . . . | ' +
        '8 _ 5 8 _ 10 8 _ . 5 _ . | . . 4 6 _ 8 11 _ . 8 _ . | 9 _ 7 . . 9 7 _ . 4 _ . | 8 _ . 8 _ . 8 _ . . . .',
      counter:
        '. . . . . . . . . . . . | 5 _ 5 7 _ . 5 _ 3 . . . | . . . . . . . . . . . . | 4 _ 5 7 _ . 4 _ 2 . . . | ' +
        '3 _ _ _ _ . 1 _ _ _ . . | 1 _ _ _ _ . 4 _ _ _ . . | 4 _ _ _ . . 2 _ . 2 _ . | 4 _ . 4 _ . 4 _ . 4 _ 5',
      bass: NO_BASS,
      walk: walk('0 2 4 2 | 3 5 7 5 | 7 5 4 2 | 0 1 2 2b | 1 3 5 3# | 4 6 8 6 | 7 5 4 2 | 4 6 4 2'),
      comp: '.....X...x..',
      drums: PUSH,
      fill: TURN,
    },
    {
      name: 'B2',
      role: 'chorus',
      chords: B_CHORDS,
      instruments: { lead: 'muted', counter: 'clarinet' },
      melody:
        '7 _ 7 . . 8 7 _ 5 3 _ 5 | 7 _ 5 7 _ 8 10 _ _ _ . . | 11 _ 9 . . 8 9 _ 7 4 _ . | . . 4 5 _ 7 9 _ 7 9 _ . | ' +
        '10 _ 8 . . 10 8 _ 5 8 _ . | . . 8 10 _ 8 11 _ _ 8 _ 6 | 7 _ 9 7 _ 4 7 _ . . . . | . . . 8 _ . 8 _ . . . .',
      counter:
        '3 _ 3 . . 5 3 _ _ 0 _ . | 3 _ _ _ _ _ 5 _ _ 3 _ . | 4 _ 4 . . 4 4 _ _ 2 _ . | 0 _ _ _ _ . 2 _ _ _ _ . | ' +
        '5 _ 3 . . 5 3 _ _ 1 _ . | 1 _ _ _ _ . 4 _ _ _ . . | 2 _ 4 2 _ . 4 _ . 2 _ 0 | 1 _ 3 4 _ . 4 _ . . . .',
      bass: NO_BASS,
      walk: walk('3 5 7 5 | 3 4 5 6 | 7 5 4 2 | 5 4 2 2b | 1 2 3 3# | 4 5 6 8 | 7 4 5 3# | 4 6 4 1'),
      comp: '..x..X...x..',
      drums: PUSH,
      fill: TURN,
    },
  ],
  form: ['intro', 'A', 'B', 'C', 'A2', 'D', 'B2'],
  loopFrom: 1,
  finale: 'D',
  swing: 0,
  drone: false,
  tremolo: { rate: 5, depth: 0 },
  kit: 'brushes',
  voicing: 'swing',
  finalLap: { tempo: 1.11, drums: HOT, double: 'trombone' },
  mix: { lead: 0.86, counter: 0.42, comp: 0.42, bass: 0.95, drums: 0.88 },
};
