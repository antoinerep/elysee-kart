/**
 * Lyon — « Guinguette des Deux Fleuves ». Ré majeur, 144 BPM, polka-java de bord de Saône :
 * accordéon musette (anches désaccordées), clarinette en contre-chant, guitare en contretemps, contrebasse.
 * Pont (C) en si mineur, façon java des bords de l'eau.
 */
import type { ThemeDef } from '../themes';
import { DRUMS_16, METER_4_4, SCALES } from './common';

export const LYON: ThemeDef = {
  id: 'lyon',
  title: 'Guinguette des Deux Fleuves',
  mood: 'Guinguette sur la Saône : accordéon, clarinette, guitare pompe, pas de polka',
  bpm: 144,
  root: 50,
  scale: SCALES.major,
  meter: METER_4_4,
  instruments: { lead: 'accordion', counter: 'clarinet', comp: 'guitar', bass: 'triangle' },
  octaves: { lead: 12, counter: 12, comp: 12 },
  sections: [
    {
      name: 'intro',
      role: 'intro',
      chords: [0, 4],
      bass: 'R-..L-..R-..F-..',
      comp: '..x...x...x...x.',
      drums: DRUMS_16.polka,
      fill: DRUMS_16.fill,
    },
    {
      name: 'A',
      role: 'verse',
      chords: [0, 0, 4, 4, 4, 4, 0, 0],
      melody:
        '4 3 4 _ 7 _ 4 _ | 2 1 2 _ 4 _ 2 _ | 1 0 1 _ 4 _ 6 _ | 8 _ 6 _ 4 _ . . | ' +
        '6 5 6 _ 8 _ 6 _ | 4 3 4 _ 6 _ 4 _ | 2 _ 4 _ 7 _ 9 _ | 7 _ _ _ . . . .',
      bass: 'R-..L-..R-..F-..',
      comp: '..x...x...x...x.',
      drums: DRUMS_16.polka,
      fill: DRUMS_16.fill,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: [3, 3, 0, 0, 4, 4, 0, 0],
      melody:
        '7 _ 7 _ 8 7 5 _ | 3 _ 5 _ 7 _ _ . | 7 _ 7 _ 9 7 4 _ | 2 _ 4 _ 7 _ _ . | ' +
        '8 _ 8 _ 9 8 6 _ | 4 _ 6 _ 8 _ 10 _ | 9 _ 7 _ 4 _ 2 _ | 0 _ _ _ . . . .',
      counter:
        '5 _ _ _ _ _ _ _ | 3 _ _ _ 5 _ _ _ | 4 _ _ _ _ _ _ _ | 2 _ _ _ 4 _ _ _ | ' +
        '6 _ _ _ _ _ _ _ | 4 _ _ _ 6 _ _ _ | 4 _ _ _ 2 _ _ _ | -3 _ _ _ . . . .',
      bass: 'R-..F-..R-..F-.T',
      comp: '..X...X...X...X.',
      drums: DRUMS_16.polka,
      fill: DRUMS_16.fill,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [5, 5, 1, 1, 4, 4, 0, 4],
      melody:
        '5 _ 7 _ 9 _ 7 5 | 4 _ 5 _ _ _ . . | 3 _ 5 _ 8 _ 5 3 | 2 _ 3 _ _ _ . . | ' +
        '4 _ 6 _ 8 _ 6 4 | 6 _ 8 _ 11 _ 10 _ | 9 _ 7 _ 4 _ 2 _ | 1 _ _ _ 4 _ 6 _',
      counter:
        '. . . . 2 _ 4 _ | 7 _ _ _ 6 _ 5 _ | . . . . 1 _ 3 _ | 5 _ _ _ 4 _ 3 _ | ' +
        '. . . . 6 _ 8 _ | 8 _ _ _ 7 _ 6 _ | 4 _ _ _ 2 _ _ _ | 4 _ _ _ . . . .',
      bass: 'R-..F-..R-..F-..',
      comp: '..x-..x-..x-..x-',
      drums: DRUMS_16.swing,
      fill: DRUMS_16.fill,
    },
  ],
  form: ['intro', 'A', 'B', 'A', 'C', 'B'],
  loopFrom: 1,
  finale: 'B',
  swing: 0.25,
  drone: false,
  tremolo: { rate: 6.5, depth: 0.18 },
  mix: { lead: 0.85, counter: 0.5, comp: 0.45, bass: 0.95, drums: 0.6 },
};
