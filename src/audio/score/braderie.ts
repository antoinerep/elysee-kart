/**
 * Lille, « Braderie » — « Moules, frites et bémols ». Composition originale, fa majeur, 12/8 à 124 temps/min :
 * la Fanfare du Beffroi défile un peu de travers. Cornet en tête, trombone à coulisse qui répond à côté,
 * accordéon à contretemps, grosse caisse de rue. Le « bancal » est écrit : départs de phrase après le temps et mesures
 * coupées en 3 × 4 croches au lieu de 4 × 3 (A mes. 7, B mes. 7, C mes. 7), jamais par de fausses notes.
 * B : refrain ; C : l'accordéon seul en ré mineur, le trombone ponctue ; A2, B2 : tout le monde.
 */
import type { DrumBar, ThemeDef } from '../themes';
import { METER_12_8, SCALES } from './common';

const STROLL: DrumBar = { kick: 'X.....x.....', snare: '...x.x...x..', hat: '......x.....' };
const PARADE: DrumBar = { kick: 'X.....x..x..', snare: '...x.x...x.x', hat: '...x.....x..' };
const SOLO: DrumBar = { kick: 'x.....x.....', snare: '.........x.x', hat: '............' };
const ROLL: DrumBar = { kick: 'X...x...x...', snare: '......x.xxxX', hat: '............' };

const A_MEL =
  '. . 4 7 _ 4 6 _ 5 4 _ . | . . 4 2 _ 4 5 _ 3 2 _ . | . . 1 4 _ 1 3 _ 2 1 _ . | 1 2 3 4 _ 6 8 _ _ _ . . | ' +
  '. . 8 10 _ 8 9 _ 8 7 _ 5 | 6 _ 4 8 _ 6 4 _ . 4 4 4 | 7 _ 9 . 4 _ 7 . 2 _ 4 . | 0 _ _ . . . 0 _ _ . . .';
const A_CHORDS = [0, 0, 4, 4, 1, 4, 0, 0];
const B_CHORDS = [3, 3, 0, 5, 1, 4, 0, 0];

export const BRADERIE: ThemeDef = {
  id: 'braderie',
  title: 'Moules, frites et bémols',
  mood: 'Fanfare de rue un peu bancale : cornet, trombone à coulisse, accordéon, grosse caisse',
  bpm: 124,
  root: 53,
  scale: SCALES.major,
  meter: METER_12_8,
  instruments: { lead: 'cornet', counter: 'trombone', comp: 'accordion', bass: 'tuba' },
  octaves: { lead: 12, counter: 0, comp: 0 },
  sections: [
    {
      name: 'intro',
      role: 'intro',
      chords: [0, 4],
      bass: 'R-.L-.R-.L-.',
      comp: '............',
      drums: STROLL,
      fill: ROLL,
    },
    {
      name: 'A',
      role: 'verse',
      chords: A_CHORDS,
      melody: A_MEL,
      counter:
        '. . . . . . . . . . . . | . . . . . . . . . 0 1 2 | . . . . . . . . . . . . | . . . . . . . . . 4 _ 3 | ' +
        '. . . . . . . . . . . . | . . . . . . . . . . . . | . . . . . . . . . . . . | . . . 4 _ 2 . . . 4 5 6',
      bass: 'R-....L-....',
      comp: '...x.x...x..',
      drums: STROLL,
      fill: ROLL,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: B_CHORDS,
      instruments: { counter: 'accordion' },
      melody:
        '7 _ _ 5 _ 7 10 _ 9 7 _ _ | 5 _ 7 5 _ 3 5 _ _ _ _ . | 7 _ _ 4 _ 7 9 _ 8 7 _ _ | 5 _ 7 9 _ 7 5 _ _ . 5 6 | ' +
        '8 _ . 8 _ . 8 _ 7 5 _ 7 | 8 _ . 6 _ . 4 _ 5 6 _ . | 7 _ 4 . 9 _ 7 . 4 _ 2 . | 0 _ 2 4 _ 6 7 _ _ . . .',
      counter:
        '3 _ _ _ _ _ 5 _ _ _ _ _ | 7 _ _ _ _ _ 5 _ _ _ _ _ | 4 _ _ _ _ _ 2 _ _ _ _ _ | 2 _ _ _ _ _ 0 _ _ _ . . | ' +
        '1 _ _ _ _ _ 3 _ _ _ _ _ | 4 _ _ _ _ _ 1 _ _ _ _ _ | 2 _ _ . 4 _ _ . 2 _ _ . | 2 _ _ _ _ _ 2 _ _ . . .',
      bass: 'R-.F-.R-.L-.',
      comp: '..x..X..x..X',
      drums: PARADE,
      fill: ROLL,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [5, 1, 4, 0, 5, 1, 4, 4],
      instruments: { lead: 'accordion' },
      melody:
        '9 _ 8 9 _ 7 5 _ 7 9 _ 11 | 10 _ 9 10 _ 8 5 _ _ . . . | 8 _ 7 8 _ 6 4 _ 6 8 _ 10 | 9 _ 8 9 _ 7 4 _ _ . . . | ' +
        '5 6 7 9 _ 7 5 6 7 9 _ 7 | 8 7 8 10 _ 8 5 _ _ . . . | 8 _ . . 6 _ . . 4 _ . . | . . . . . . 4 4 4 6 _ 8',
      counter:
        '. . . . . . . . . . . . | . . . . . . . . . 1 _ 3 | . . . . . . . . . . . . | . . . . . . . . . 2 _ 4 | ' +
        '. . . . . . . . . . . . | . . . . . . . . . 5 _ 3 | . . . . . . . . . . . . | 1 _ 1 1 _ . . . . . . .',
      bass: 'R-....F-....',
      comp: '.....x.....x',
      drums: SOLO,
      fill: ROLL,
    },
    {
      name: 'A2',
      role: 'verse',
      chords: A_CHORDS,
      instruments: { counter: 'accordion' },
      melody: A_MEL,
      counter:
        '4 _ _ _ _ _ 2 _ _ _ _ _ | 2 _ _ _ _ _ 0 _ _ _ _ _ | 4 _ _ _ _ _ 1 _ _ _ _ _ | 1 _ _ _ _ _ 4 _ _ _ _ _ | ' +
        '3 _ _ _ _ _ 1 _ _ _ _ _ | 4 _ _ _ _ _ 1 _ _ . . . | 2 _ _ . 0 _ _ . 2 _ _ . | . . . 4 _ 2 . . . 4 5 6',
      bass: 'R-.F-.R-.L-.',
      comp: '...x.x...x..',
      drums: PARADE,
      fill: ROLL,
    },
    {
      name: 'B2',
      role: 'chorus',
      chords: B_CHORDS,
      melody:
        '7 _ _ 5 _ 7 10 _ 9 7 _ _ | 5 _ 7 5 _ 3 5 _ _ _ _ . | 7 _ _ 4 _ 7 9 _ 8 7 _ _ | 5 _ 7 9 _ 7 5 _ _ . 5 6 | ' +
        '8 _ . 8 _ . 8 _ 7 5 _ 7 | 8 _ . 6 _ . 4 _ 5 6 _ . | 7 _ 4 . 9 _ 7 . 4 _ 2 . | 0 _ 2 4 _ 6 7 _ _ . . .',
      counter:
        '3 _ _ 3 _ _ 5 _ 4 3 _ _ | 3 _ 5 3 _ 1 3 _ _ 3 4 5 | 0 _ _ 2 _ 4 4 _ _ 2 _ _ | 5 _ _ 2 _ _ 5 _ _ . 5 4 | ' +
        '1 _ . 3 _ . 5 _ . 3 _ . | 1 _ . 4 _ . 1 _ . -1 _ . | 0 _ _ . 2 _ _ . 4 _ _ . | 2 _ 0 2 _ 4 2 _ _ . . .',
      bass: 'R-.F-.R-.L-.',
      comp: '..x..X..x..X',
      drums: PARADE,
      fill: ROLL,
    },
  ],
  form: ['intro', 'A', 'B', 'C', 'A2', 'B2'],
  loopFrom: 1,
  finale: 'B',
  swing: 0,
  drone: false,
  tremolo: { rate: 6, depth: 0 },
  kit: 'street',
  mix: { lead: 0.88, counter: 0.55, comp: 0.33, bass: 0.92, drums: 0.72 },
};
