/**
 * Hambourg — « Ahoi Bundestag ! ». La mineur, 12/8 à 120 temps pointés/min, chant de marins :
 * orgue de Barbarie (carré + jeu de flûte à l'octave, trémolo), nappe de synthé « maritime » en contre-chant,
 * tuba de port en basse. Pont (C) : valse d'orgue sur les quais.
 */
import type { ThemeDef } from '../themes';
import { DRUMS_12, METER_12_8, SCALES } from './common';

export const HAMBURG: ThemeDef = {
  id: 'hamburg',
  title: 'Ahoi Bundestag !',
  mood: 'Orgue de Barbarie sur le port, chant de marins en mineur, synthé maritime',
  bpm: 120,
  root: 57,
  scale: SCALES.minor,
  meter: METER_12_8,
  instruments: { lead: 'barrel', counter: 'synth', comp: 'barrel', bass: 'tuba' },
  octaves: { lead: 12, counter: 0, comp: 0 },
  sections: [
    {
      name: 'intro',
      role: 'intro',
      chords: [0, 4],
      bass: 'R-.F-.R-.F-.',
      comp: '...x-....x-.',
      drums: DRUMS_12.jig,
      fill: DRUMS_12.fill,
    },
    {
      name: 'A',
      role: 'verse',
      chords: [0, 0, 6, 6, 0, 0, 4, 0],
      melody:
        '4 _ 4 4 _ 2 0 _ 2 4 _ 7 | 7 _ 6 4 _ 2 4 _ _ _ _ . | 6 _ 6 6 _ 5 6 _ 8 10 _ 8 | 8 _ 6 5 _ 3 1 _ _ _ _ . | ' +
        '4 _ 4 4 _ 2 0 _ 2 4 _ 7 | 9 _ 7 6 _ 4 7 _ _ _ _ 7 | 8 _ 7 6 _ 4 3 _ 2 1 _ _ | 0 _ _ _ _ _ . . . . . .',
      bass: 'R-.F-.R-.F-.',
      comp: '...x-....x-.',
      drums: DRUMS_12.jig,
      fill: DRUMS_12.fill,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: [2, 6, 0, 4, 2, 6, 4, 0],
      melody:
        '9 _ _ 9 _ 7 6 _ 7 9 _ _ | 10 _ _ 8 _ 6 8 _ _ _ _ . | 7 _ _ 7 _ 9 11 _ 9 7 _ _ | 8 _ 6 4 _ 6 8 _ _ _ _ . | ' +
        '9 _ _ 9 _ 7 6 _ 7 9 _ _ | 10 _ _ 12 _ 10 8 _ _ 6 _ _ | 8 _ 7 6 _ 4 8 _ 7 6 _ 4 | 7 _ _ _ _ _ . . . . . .',
      counter:
        '4 _ _ _ _ _ 2 _ _ _ _ _ | 1 _ _ _ _ _ 3 _ _ _ _ _ | 2 _ _ _ _ _ 4 _ _ _ _ _ | 1 _ _ _ _ _ -1 _ _ _ _ _ | ' +
        '4 _ _ _ _ _ 2 _ _ _ _ _ | 3 _ _ _ _ _ 5 _ _ _ _ _ | 4 _ _ _ _ _ 1 _ _ _ _ _ | 0 _ _ _ _ _ . . . . . .',
      bass: 'R-.F-.R-.O-.',
      comp: '...X-....X-.',
      drums: DRUMS_12.jig,
      fill: DRUMS_12.fill,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [5, 5, 2, 2, 3, 3, 4, 4],
      melody:
        '5 _ 7 9 _ 7 5 _ 7 9 _ 12 | 11 _ 9 7 _ _ . . . . . . | 2 _ 4 6 _ 4 2 _ 4 6 _ 9 | 8 _ 6 4 _ _ . . . . . . | ' +
        '3 _ 5 7 _ 5 3 _ 5 7 _ 10 | 9 _ 7 5 _ _ . . . . . . | 4 _ 6 8 _ 6 4 _ 6 8 _ 11 | 10 _ 8 6 _ _ 4 _ _ 1 _ _',
      bass: 'R..F..R..F..',
      comp: '...x.x...x.x',
      drums: DRUMS_12.jig,
      fill: DRUMS_12.fill,
    },
  ],
  form: ['intro', 'A', 'B', 'A', 'C', 'B'],
  loopFrom: 1,
  finale: 'B',
  swing: 0,
  drone: false,
  tremolo: { rate: 5.5, depth: 0.16 },
  mix: { lead: 0.8, counter: 0.4, comp: 0.3, bass: 0.9, drums: 0.55 },
};
