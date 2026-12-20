/**
 * Monistrol-sur-Loire — « Bourrée du Bilhard ». Sol mixolydien, 3 temps à 156 BPM, bourrée auvergnate :
 * cabrette (cornemuse du Massif central : anche nasillarde), vielle à roue en contre-chant,
 * bourdon tonique + quinte permanent, sabots en grosse caisse. Forme traditionnelle AABB, puis CC.
 */
import type { ThemeDef } from '../themes';
import { DRUMS_12, METER_3_4, SCALES } from './common';

const A_MEL =
  '4 _ 4 5 4 2 | 0 _ 2 _ 4 _ | 6 _ 8 _ 6 5 | 4 _ _ _ 2 _ | ' +
  '4 _ 4 5 4 2 | 0 _ 2 _ 4 _ | 6 _ 5 _ 3 _ | 4 _ 2 1 0 _';
const B_MEL =
  '7 _ 7 8 7 5 | 3 _ 5 _ 7 _ | 9 _ 8 _ 7 _ | 4 _ _ _ . . | ' +
  '7 _ 7 8 7 5 | 6 _ 8 _ 10 _ | 9 _ 8 7 6 _ | 7 _ _ _ . .';
const A_CHORDS = [0, 0, 6, 0, 0, 0, 6, 0];
const B_CHORDS = [3, 3, 0, 0, 3, 6, 0, 0];
const BASS = 'R-......L-..';
const COMP = '....x-..x-..';

export const MONISTROL: ThemeDef = {
  id: 'monistrol',
  title: 'Bourrée du Bilhard',
  mood: 'Bourrée auvergnate : cabrette, vielle à roue, bourdon, sabots sur le plancher',
  bpm: 156,
  root: 55,
  scale: SCALES.mixolydian,
  meter: METER_3_4,
  instruments: { lead: 'cabrette', counter: 'hurdy', comp: 'hurdy', bass: 'triangle' },
  octaves: { lead: 12, counter: 0, comp: 0 },
  sections: [
    { name: 'intro', role: 'intro', chords: [0, 0], bass: BASS, comp: COMP, drums: DRUMS_12.bourree, fill: DRUMS_12.fill },
    { name: 'A', role: 'verse', chords: A_CHORDS, melody: A_MEL, bass: BASS, comp: COMP, drums: DRUMS_12.bourree },
    {
      name: 'A2',
      role: 'verse',
      chords: A_CHORDS,
      melody: A_MEL,
      counter:
        '0 _ _ _ _ _ | 2 _ _ _ _ _ | 1 _ _ _ _ _ | 2 _ _ _ _ _ | ' +
        '4 _ _ _ 2 _ | 0 _ _ _ _ _ | -1 _ _ _ 1 _ | 0 _ _ _ _ _',
      bass: BASS,
      comp: COMP,
      drums: DRUMS_12.bourree,
      fill: DRUMS_12.fill,
    },
    { name: 'B', role: 'chorus', chords: B_CHORDS, melody: B_MEL, bass: BASS, comp: COMP, drums: DRUMS_12.bourree },
    {
      name: 'B2',
      role: 'chorus',
      chords: B_CHORDS,
      melody: B_MEL,
      counter:
        '3 _ _ _ _ _ | 5 _ _ _ _ _ | 4 _ _ _ _ _ | 2 _ _ _ _ _ | ' +
        '5 _ _ _ 3 _ | 3 _ _ _ _ _ | 4 _ _ _ 2 _ | 4 _ _ _ _ _',
      bass: BASS,
      comp: COMP,
      drums: DRUMS_12.bourree,
      fill: DRUMS_12.fill,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [6, 6, 3, 3, 6, 6, 4, 0],
      melody:
        '10 _ 8 _ 6 _ | 5 _ 6 _ 8 _ | 7 _ 5 _ 3 _ | 2 _ 3 _ 5 _ | ' +
        '6 _ 8 10 8 6 | 5 _ 6 _ 8 _ | 8 _ 6 _ 4 _ | 2 _ 1 _ 0 _',
      bass: BASS,
      comp: COMP,
      drums: DRUMS_12.bourree,
      fill: DRUMS_12.fill,
    },
  ],
  form: ['intro', 'A', 'A2', 'B', 'B2', 'C', 'C', 'B', 'B2'],
  loopFrom: 1,
  finale: 'B',
  swing: 0.12,
  drone: true,
  tremolo: { rate: 7, depth: 0.05 },
  mix: { lead: 0.85, counter: 0.45, comp: 0.3, bass: 0.8, drums: 0.6 },
};
