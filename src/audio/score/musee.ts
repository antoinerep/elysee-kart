/**
 * Nuit au Lou-vroum — « Sur la pointe des gants ». Composition originale, mi mineur (dorien), 4/4 à 134 BPM, balancée :
 * on marche sur la pointe des pieds, on s'arrête, on repart — la phrase se tait net sur le quatrième temps.
 * A : contrebasse et vibraphone seuls, pas feutrés ; A2 : la clarinette répond derrière la porte ;
 * C : la grande galerie, notes tenues sous la verrière, puis montée d'escalier ; B : refrain, la cape au vent ;
 * B2 : refrain au complet, contrechant en mouvement contraire.
 */
import type { DrumBar, ThemeDef } from '../themes';
import { METER_4_4, SCALES } from './common';

const TIPTOE: DrumBar = { kick: 'x.........x.....', snare: '................', hat: '....x..x....x...' };
const SNEAK: DrumBar = { kick: 'x.....x...x.....', snare: '....x.......x...', hat: '..x.x..x..x.x..x' };
const DASH: DrumBar = { kick: 'X.....x.X.....x.', snare: '....X.......X...', hat: 'x.x.x.xxx.x.x.xx' };
const HUSH: DrumBar = { kick: 'x...............', snare: '................', hat: 'x...x...x...x.x.' };
const CLOCK: DrumBar = { kick: 'X.......X.......', snare: '....x...x.x.xxxX', hat: 'x...x...x...x...' };

export const MUSEE: ThemeDef = {
  id: 'musee',
  title: 'Sur la pointe des gants',
  mood: 'Espièglerie nocturne : vibraphone feutré, clarinette moqueuse, contrebasse à pas de loup',
  bpm: 134,
  root: 52,
  scale: SCALES.dorian,
  meter: METER_4_4,
  instruments: { lead: 'metallo', counter: 'clarinet', comp: 'piano', bass: 'upright' },
  octaves: { lead: 12, counter: 12, comp: 12 },
  sections: [
    {
      name: 'intro',
      role: 'intro',
      chords: [0, 0],
      melody: '. . . . 4 . 3 . | 2 . . 1 0 _ . .',
      bass: 'R-..F-..R-..F-..',
      comp: '................',
      drums: TIPTOE,
    },
    {
      name: 'A',
      role: 'verse',
      chords: [0, 0, 3, 3, 0, 5, 1, 4],
      melody:
        '0 . 2 . 4 . . 5 | 4 _ . 2 0 _ . . | 3 . 5 . 7 . . 8 | 7 _ . 5 3 _ . . | ' +
        '4 . 6 . 7 . . 9 | 8 7 5 . 2 _ . . | 1 . 3 . 5 . 8 . | 6 _ 4 _ 1 _ . .',
      bass: 'R-..F-..R-..F-..',
      comp: '......x-......x-',
      drums: TIPTOE,
      fill: SNEAK,
    },
    {
      name: 'A2',
      role: 'verse',
      chords: [0, 0, 3, 3, 0, 5, 1, 0],
      melody:
        '0 . 2 . 4 . 4 5 | 4 _ . 2 0 _ . . | 3 . 5 . 7 . 7 8 | 7 _ . 5 3 _ . . | ' +
        '7 . 9 . 11 . . 9 | 10 9 7 . 5 _ . . | 8 . 7 . 5 . 3 . | 4 . 2 . 0 _ . .',
      counter:
        '. . . . . . . . | . . . . . . 7 9 | 10 _ . . . . . . | . . . . . . 8 7 | ' +
        '4 _ . . . . . . | . . . . . . 9 7 | 5 _ _ _ 1 _ _ _ | . . . . . . 4 7',
      bass: 'R-..F-R-O-..F-..',
      comp: '....x-....x-..x-',
      drums: SNEAK,
      fill: CLOCK,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [2, 2, 6, 6, 3, 3, 1, 4],
      instruments: { lead: 'clarinet', counter: 'metallo' },
      melody:
        '9 _ _ _ _ _ 8 7 | 6 _ _ _ 4 _ _ _ | 8 _ _ _ _ _ 6 5 | 3 _ _ _ 6 _ _ _ | ' +
        '7 _ _ _ _ _ 8 9 | 10 _ _ _ 7 _ _ _ | 5 . 7 . 8 . 10 . | 8 . 11 . 13 _ . .',
      counter:
        '. . 2 . 4 . 6 . | . . 2 . 4 . 6 . | . . 1 . 3 . 6 . | . . 1 . 3 . 6 . | ' +
        '. . 3 . 5 . 7 . | . . 3 . 5 . 7 . | 1 _ _ _ 3 _ _ _ | 4 _ _ _ 6 _ . .',
      bass: 'R-----..F-----..',
      comp: 'x---....x---....',
      drums: HUSH,
      fill: CLOCK,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: [0, 3, 6, 2, 5, 1, 4, 0],
      melody:
        '7 . 7 9 11 _ . 9 | 10 _ 9 7 5 _ . . | 6 . 6 8 10 _ . 8 | 9 _ 8 6 4 _ . . | ' +
        '5 . 7 . 9 . 12 _ | 10 _ 8 _ 5 _ 7 _ | 8 . 6 . 4 . 6 8 | 7 _ . 4 7 _ . .',
      counter:
        '4 _ _ _ 2 _ _ _ | 3 _ _ _ 0 _ _ _ | 3 _ _ _ 1 _ _ _ | 2 _ _ _ 6 _ _ _ | ' +
        '2 _ _ _ 5 _ _ _ | 3 _ _ _ 1 _ _ _ | 4 _ _ _ 1 _ _ _ | 2 _ _ _ . . . .',
      bass: 'R-.RF-..O-.OF-..',
      comp: '..x-..X-..x-..X-',
      drums: DASH,
      fill: CLOCK,
    },
    {
      name: 'B2',
      role: 'chorus',
      chords: [0, 3, 6, 2, 5, 1, 4, 0],
      melody:
        '7 . 7 9 11 _ 11 9 | 10 _ 9 7 5 _ 7 8 | 6 . 6 8 10 _ 10 8 | 9 _ 8 6 4 _ 6 8 | ' +
        '9 . 7 . 9 . 12 _ | 10 _ 12 _ 10 _ 8 _ | 11 . 8 . 6 . 8 11 | 14 _ . 11 7 _ . .',
      counter:
        '4 _ 2 _ 0 _ 2 _ | 3 _ 5 _ 7 _ 5 _ | 3 _ 1 _ -1 _ 1 _ | 2 _ 4 _ 6 _ 4 _ | ' +
        '2 _ 5 _ 7 _ 5 _ | 3 _ 1 _ 3 _ 5 _ | 4 _ 6 _ 8 _ 6 _ | 4 _ _ 2 0 _ . .',
      bass: 'R-.RF-R-O-.OF-R-',
      comp: '..x-..X-..x-..X-',
      drums: DASH,
      fill: CLOCK,
    },
  ],
  form: ['intro', 'A', 'A2', 'C', 'B', 'B2'],
  loopFrom: 1,
  finale: 'B',
  swing: 0.3,
  drone: false,
  kit: 'brushes',
  tremolo: { rate: 4.5, depth: 0.08 },
  mix: { lead: 0.8, counter: 0.4, comp: 0.3, bass: 0.72, drums: 0.5 },
};
