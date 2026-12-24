/**
 * Monistrol, « Fête des conscrits » — « La classe est enrhumée ». Composition originale, mi bémol majeur, 4/4 à
 * 148 BPM : la banda « Les Cuivres enrhumés ». A : couplet en do mineur, trompette syncopée ; B : refrain en majeur,
 * trombones en dessous ; C : les trombones chantent, les trompettes répondent ; D : quatre mesures de tambours où
 * l'oreille se repose ; A2, B2 : tout le monde. Musique de bal : ni sonnerie, ni pas cadencé.
 */
import type { DrumBar, ThemeDef } from '../themes';
import { METER_4_4, SCALES } from './common';

const BANDA: DrumBar = { kick: 'X.....x.X.......', snare: '....x..x....x.x.', hat: '..x...x...x...x.' };
const PARTY: DrumBar = { kick: 'X.....x.X...x...', snare: '....X..x.x..X.x.', hat: '..x...x...x...x.' };
const SOFT: DrumBar = { kick: 'x.......x.......', snare: '............x.x.', hat: '....x.......x...' };
const SKINS: DrumBar = { kick: 'X..x..x...x.x...', snare: '..x.x..x.x..X.xx', hat: '................' };
const ROLL: DrumBar = { kick: 'X.......X.......', snare: 'x...x...x.x.xxxX', hat: '................' };

const A_MEL =
  '5 . 5 7 . 5 9 _ | 8 . 7 8 . 7 5 _ | 4 . 4 6 . 4 8 _ | 7 . 6 7 . 6 5 _ | ' +
  '5 . 5 7 . 9 12 _ | 10 . 8 10 . 12 8 _ | 11 _ 8 _ 6 _ 8 _ | 11 . 11 . 11 11 13 .';
const A_CHORDS = [5, 5, 4, 5, 5, 1, 4, 4];
const B_CHORDS = [0, 4, 3, 0, 0, 1, 4, 0];

export const CONSCRITS: ThemeDef = {
  id: 'conscrits',
  title: 'La classe est enrhumée',
  mood: 'Banda de village : trompettes, trombones, soubassophone, tambours et grosse caisse',
  bpm: 148,
  root: 51,
  scale: SCALES.major,
  meter: METER_4_4,
  instruments: { lead: 'cornet', counter: 'trombone', comp: 'trombone', bass: 'tuba' },
  octaves: { lead: 0, counter: 0, comp: 0 },
  sections: [
    {
      name: 'intro',
      role: 'intro',
      chords: [4, 4],
      bass: 'R-....L-R-......',
      comp: '................',
      drums: SKINS,
      fill: ROLL,
    },
    {
      name: 'A',
      role: 'verse',
      chords: A_CHORDS,
      melody: A_MEL,
      counter:
        '5 _ _ _ . . . . | . . . . . . 2 4 | 4 _ _ _ . . . . | . . . . . . 4 5 | ' +
        '5 _ _ _ . . . . | 3 _ _ _ . . . . | 4 _ _ _ 1 _ _ _ | 4 . 4 . 4 4 6 .',
      bass: 'R-....F-R-..L-..',
      comp: '....x.......x...',
      drums: BANDA,
      fill: ROLL,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: B_CHORDS,
      melody:
        '9 _ 9 11 _ 9 7 _ | 8 _ 8 11 _ 8 6 _ | 7 _ 7 10 _ 7 5 _ | 7 _ _ . . 7 8 . | ' +
        '9 _ 9 11 _ 12 11 9 | 10 _ 8 _ 5 _ 8 _ | 11 _ . 10 8 _ 6 _ | 7 . 7 . 7 _ . .',
      counter:
        '0 _ _ _ 2 _ _ _ | 1 _ _ _ -1 _ _ _ | 3 _ _ _ 5 _ _ _ | 2 _ . 4 3 2 . . | ' +
        '0 _ _ _ 2 _ _ _ | 3 _ _ _ 1 _ _ _ | 4 _ _ _ 1 _ -1 _ | 0 . 2 . 0 _ . .',
      bass: 'R-..F-..R-..F-L-',
      comp: '..X...X...X...X.',
      drums: PARTY,
      fill: ROLL,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [3, 3, 0, 0, 1, 1, 4, 4],
      instruments: { lead: 'trombone', counter: 'cornet' },
      melody:
        '3 _ _ 5 7 _ 5 _ | 10 _ 8 7 _ _ . . | 2 _ _ 4 7 _ 4 _ | 9 _ 8 7 _ _ . . | ' +
        '3 _ _ 5 8 _ 5 _ | 10 _ 8 5 _ _ . . | 4 _ 6 _ 8 _ 6 _ | 8 . 8 . 11 . 13 .',
      counter:
        '. . . . . . . . | . . . . . . 10 12 | . . . . . . . . | . . . . . . 11 14 | ' +
        '. . . . . . . . | . . . . . . 12 10 | . . . . . . . . | 6 . 6 . 8 . 11 .',
      bass: 'R---....F---....',
      comp: '....x.......x...',
      drums: SOFT,
      fill: ROLL,
    },
    {
      name: 'D',
      role: 'verse',
      chords: [0, 0, 4, 4],
      counter: '0 . 0 . 2 _ . . | . . . . . . . . | 1 . 1 . 4 _ . . | . . 4 . 4 4 6 .',
      bass: 'R-....L-........',
      comp: '................',
      drums: SKINS,
      fill: ROLL,
    },
    {
      name: 'A2',
      role: 'verse',
      chords: A_CHORDS,
      melody: A_MEL,
      counter:
        '5 _ 4 _ 5 _ 7 _ | 5 _ _ 3 _ _ 5 _ | 4 _ 1 _ 4 _ 6 _ | 5 _ _ 4 _ _ 2 _ | ' +
        '5 _ 4 _ 5 _ 5 _ | 3 _ _ 5 _ _ 3 _ | 4 _ _ _ 1 _ 4 _ | 4 . 4 . 4 4 6 .',
      bass: 'R-....F-R-..L-..',
      comp: '....x.......x...',
      drums: BANDA,
      fill: ROLL,
    },
    {
      name: 'B2',
      role: 'chorus',
      chords: B_CHORDS,
      melody:
        '9 _ 9 11 _ 9 7 _ | 8 _ 8 11 _ 8 6 _ | 7 _ 7 10 _ 7 5 _ | 7 _ _ . . 7 8 . | ' +
        '9 _ 9 11 _ 12 14 _ | 12 _ 10 _ 8 _ 10 _ | 11 _ 13 _ 11 _ 8 _ | 7 . 11 . 14 _ . .',
      counter:
        '0 _ _ _ 2 _ _ _ | 1 _ _ _ -1 _ _ _ | 3 _ _ _ 5 _ _ _ | 2 _ . 4 3 2 . . | ' +
        '0 _ _ _ 2 _ 4 _ | 3 _ _ _ 1 _ 3 _ | 4 _ _ _ 6 _ 4 _ | 2 . 4 . 2 _ . .',
      bass: 'R-..F-..R-..F-L-',
      comp: '..X...X...X...X.',
      drums: PARTY,
      fill: ROLL,
    },
  ],
  form: ['intro', 'A', 'B', 'C', 'D', 'A2', 'B2'],
  loopFrom: 1,
  finale: 'B',
  swing: 0.12,
  drone: false,
  tremolo: { rate: 6, depth: 0 },
  kit: 'street',
  mix: { lead: 0.9, counter: 0.54, comp: 0.3, bass: 0.9, drums: 0.72 },
};
