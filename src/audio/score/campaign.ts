/**
 * Circuit d'essai — « Meeting de campagne ». Fa majeur, 152 BPM, synthpop festive.
 * Couplet (A) bondissant, refrain (B) en escalier montant, pont (C) « fanfare républicaine » martelé.
 */
import type { ThemeDef } from '../themes';
import { DRUMS_16, METER_4_4, SCALES } from './common';

export const CAMPAIGN: ThemeDef = {
  id: 'campaign',
  title: 'Meeting de campagne',
  mood: 'Synthpop de meeting : confettis, slogans et lead en dents de scie',
  bpm: 152,
  root: 53,
  scale: SCALES.major,
  meter: METER_4_4,
  instruments: { lead: 'synth', counter: 'pulse', comp: 'square', bass: 'synthbass' },
  octaves: { lead: 12, counter: 12, comp: 12 },
  sections: [
    {
      name: 'intro',
      role: 'intro',
      chords: [0, 4],
      bass: 'R.R.O.R.R.R.O.R.',
      comp: '................',
      drums: DRUMS_16.groove,
      fill: DRUMS_16.fill,
    },
    {
      name: 'A',
      role: 'verse',
      chords: [0, 4, 5, 3, 0, 4, 3, 4],
      melody:
        '0 _ 2 4 _ 4 2 _ | 4 _ 6 _ 8 _ 7 6 | 7 _ 5 _ 4 _ 5 _ | 3 _ _ _ . . 4 5 | ' +
        '7 _ 7 _ 6 _ 4 _ | 6 _ 8 _ 6 4 _ . | 3 _ 5 _ 7 _ 5 3 | 4 _ _ _ _ _ . .',
      bass: 'R.R.O.R.R.R.O.R.',
      comp: '..x...x...x...x.',
      drums: DRUMS_16.rock,
      fill: DRUMS_16.fill,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: [3, 4, 0, 5, 3, 4, 0, 0],
      melody:
        '7 _ 7 8 _ 7 5 _ | 8 _ 8 9 _ 8 6 _ | 9 _ 9 11 _ 9 7 _ | 9 _ 8 _ 7 _ . 7 | ' +
        '7 _ 7 8 _ 7 5 _ | 8 _ 8 9 _ 8 6 _ | 7 _ 9 _ 11 _ 9 7 | 7 _ _ _ _ _ . .',
      counter:
        '5 _ _ _ 3 _ _ _ | 4 _ _ _ 6 _ _ _ | 4 _ _ _ 2 _ _ _ | 5 _ _ _ 2 _ _ _ | ' +
        '5 _ _ _ 3 _ _ _ | 6 _ _ _ 4 _ _ _ | 4 _ 2 _ 4 _ 6 _ | 7 _ _ _ _ _ . .',
      bass: 'R-.RO-.RR-.RO-.R',
      comp: '..X-..X-..X-..X-',
      drums: DRUMS_16.disco,
      fill: DRUMS_16.fill,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [5, 3, 0, 4, 5, 3, 1, 4],
      melody:
        '5 . 5 . 5 _ 9 _ | 7 _ 5 _ 3 _ . . | 4 . 4 . 4 _ 7 _ | 6 _ 4 _ 1 _ . . | ' +
        '9 . 9 . 9 _ 12 _ | 10 _ 9 _ 7 _ 5 _ | 5 _ 3 _ 5 _ 8 _ | 8 _ _ _ 6 _ 4 _',
      bass: 'R---..R.F---..F.',
      comp: 'x-..x-..x-..x-..',
      drums: DRUMS_16.march,
      fill: DRUMS_16.fill,
    },
  ],
  form: ['intro', 'A', 'B', 'A', 'C', 'B'],
  loopFrom: 1,
  finale: 'B',
  swing: 0,
  drone: false,
  tremolo: { rate: 6, depth: 0 },
  mix: { lead: 0.85, counter: 0.4, comp: 0.35, bass: 0.9, drums: 0.8 },
};
