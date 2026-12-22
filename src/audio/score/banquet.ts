/**
 * Repas présidentiel — « Valse du banquet ». Composition originale, fa majeur, 3 temps à 156 BPM (un « oum-pa-pa » par mesure) :
 * clarinette guindée, verres de cristal qui tintent en contre-chant, tuba solennel sur le premier temps, guitare sur 2 et 3.
 * A : l'entrée des convives ; B : le grand tour de valse ; C : le ballet des maîtres d'hôtel, à pas de loup (ré mineur).
 */
import type { DrumBar, ThemeDef } from '../themes';
import { DRUMS_12, METER_3_4, SCALES } from './common';

const WALTZ: DrumBar = { kick: 'x...........', snare: '............', hat: '....x...x...' };
const GRAND: DrumBar = { kick: 'X...........', snare: '....x...x...', hat: '....x...x.x.' };
const HUSH: DrumBar = { kick: '............', snare: '............', hat: '....x...x...' };
const BASS = 'R---........';
const COMP = '....x-..x-..';

export const BANQUET: ThemeDef = {
  id: 'banquet',
  title: 'Valse du banquet',
  mood: 'Valse de réception un peu trop solennelle : clarinette, tuba, verres de cristal',
  bpm: 156,
  root: 53,
  scale: SCALES.major,
  meter: METER_3_4,
  instruments: { lead: 'clarinet', counter: 'bell', comp: 'guitar', bass: 'tuba' },
  octaves: { lead: 12, counter: 24, comp: 12 },
  sections: [
    { name: 'intro', role: 'intro', chords: [0, 4], bass: BASS, comp: COMP, drums: WALTZ, fill: DRUMS_12.fill },
    {
      name: 'A',
      role: 'verse',
      chords: [0, 0, 4, 4, 4, 4, 0, 0, 0, 0, 3, 3, 1, 4, 0, 0],
      melody:
        '2 _ 3 2 1 2 | 4 _ _ _ 7 _ | 6 _ 5 _ 4 _ | 1 _ _ _ . . | ' +
        '1 _ 2 1 0 1 | 4 _ _ _ 8 _ | 7 _ 5 _ 4 _ | 2 _ _ _ . . | ' +
        '2 _ 3 2 1 2 | 4 _ _ _ 9 _ | 10 _ 9 _ 7 _ | 5 _ _ _ . 5 | ' +
        '8 _ 7 _ 5 _ | 6 _ 4 _ 1 _ | 0 _ 2 4 7 _ | 7 _ _ _ . .',
      bass: BASS,
      comp: COMP,
      drums: WALTZ,
      fill: DRUMS_12.fill,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: [3, 3, 0, 0, 4, 4, 0, 0, 3, 3, 0, 5, 1, 4, 0, 0],
      melody:
        '10 _ _ _ 7 _ | 5 _ 7 _ 10 _ | 9 _ _ _ 7 _ | 4 _ _ _ . . | ' +
        '8 _ _ _ 6 _ | 4 _ 6 _ 8 _ | 7 8 7 _ 4 _ | 2 _ _ _ . . | ' +
        '10 _ _ _ 7 _ | 5 _ 7 _ 12 _ | 11 _ _ _ 9 _ | 7 _ 5 _ 9 _ | ' +
        '8 _ _ 7 5 _ | 6 _ _ 8 6 _ | 7 _ _ _ 4 _ | 0 _ _ _ . .',
      counter:
        '. . 0 . 3 . | . . 5 . 3 . | . . 0 . 2 . | . . 4 . 2 . | ' +
        '. . 1 . 4 . | . . 4 . 1 . | . . 0 . 2 . | 0 . 2 . 4 . | ' +
        '. . 0 . 3 . | . . 5 . 3 . | . . 0 . 4 . | . . 0 . 2 . | ' +
        '. . 1 . 3 . | . . 4 . 1 . | . . 2 . 4 . | 7 . . . . .',
      bass: BASS,
      comp: '....X-..X-..',
      drums: GRAND,
      fill: DRUMS_12.fill,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [5, 5, 2, 2, 3, 3, 0, 0, 5, 5, 1, 1, 4, 4, 4, 4],
      melody:
        '5 _ . 5 6 7 | 9 _ _ _ 7 _ | 6 _ . 4 5 6 | 9 _ _ _ 6 _ | ' +
        '5 _ . 3 4 5 | 7 _ _ _ 10 _ | 9 _ 7 _ 4 _ | 4 _ _ _ . . | ' +
        '5 _ . 5 6 7 | 9 _ _ _ 12 _ | 10 _ 8 _ 5 _ | 8 _ _ _ . . | ' +
        '4 . 4 . 4 . | 6 . 6 . 6 . | 8 . 8 . 8 . | 11 _ 10 9 8 6',
      counter:
        '. . . . . . | . . . . 2 . | . . . . . . | . . . . 4 . | ' +
        '. . . . . . | . . . . 3 . | . . . . . . | . . 4 . 7 . | ' +
        '. . . . . . | . . . . 2 . | . . . . . . | . . 1 . 5 . | ' +
        '. . . . . . | . . . . . . | . . . . . . | . . . . . .',
      bass: 'R-..........',
      comp: '....x...x...',
      drums: HUSH,
      fill: DRUMS_12.fill,
    },
  ],
  form: ['intro', 'A', 'B', 'C', 'B'],
  loopFrom: 1,
  finale: 'B',
  swing: 0,
  drone: false,
  tremolo: { rate: 5.2, depth: 0.08 },
  mix: { lead: 0.9, counter: 0.3, comp: 0.5, bass: 0.85, drums: 0.45 },
};
