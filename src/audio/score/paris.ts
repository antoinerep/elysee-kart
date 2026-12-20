/**
 * Paris — « Musette de l'Étoile ». Mi mineur harmonique, 156 BPM, musette swing :
 * accordéon (anches désaccordées + trémolo), clarinette en contre-chant grave, guitare « pompe » sur 2 et 4,
 * contrebasse sur 1 et 3, balais. Croches ternaires.
 */
import type { ThemeDef } from '../themes';
import { DRUMS_16, METER_4_4, SCALES } from './common';

export const PARIS: ThemeDef = {
  id: 'paris',
  title: 'Musette de l’Étoile',
  mood: 'Bal musette swing sur les quais : accordéon, guitare pompe, contrebasse',
  bpm: 156,
  root: 52,
  scale: SCALES.harmonicMinor,
  meter: METER_4_4,
  instruments: { lead: 'accordion', counter: 'clarinet', comp: 'guitar', bass: 'triangle' },
  octaves: { lead: 12, counter: 12, comp: 12 },
  sections: [
    {
      name: 'intro',
      role: 'intro',
      chords: [0, 4],
      bass: 'R-......F-......',
      comp: '....x-......x-..',
      drums: DRUMS_16.swing,
      fill: DRUMS_16.fill,
    },
    {
      name: 'A',
      role: 'verse',
      chords: [0, 3, 4, 0, 0, 3, 4, 0],
      melody:
        '4 3 4 _ 7 _ 4 _ | 5 4 5 _ 7 _ 5 _ | 6 5 6 _ 8 _ 6 _ | 7 _ 4 _ 2 _ . . | ' +
        '7 6 7 _ 9 _ 7 _ | 5 4 5 _ 7 _ 10 _ | 8 _ 6 _ 4 _ 1 _ | 0 _ _ _ . . . .',
      bass: 'R-......F-......',
      comp: '....x-......x-..',
      drums: DRUMS_16.swing,
      fill: DRUMS_16.fill,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: [5, 3, 4, 0, 5, 3, 4, 0],
      melody:
        '7 _ 5 _ 7 9 _ 7 | 5 _ 3 _ 5 7 _ 5 | 4 _ 6 _ 8 _ 6 4 | 7 _ _ _ . . . . | ' +
        '9 _ 7 _ 5 _ 7 _ | 7 _ 5 _ 3 _ 5 _ | 6 _ 4 _ 6 _ 8 _ | 7 _ _ _ 4 _ . .',
      counter:
        '2 _ _ _ 5 _ _ _ | 0 _ _ _ 3 _ _ _ | 1 _ _ _ -1 _ _ _ | 0 _ _ _ _ _ . . | ' +
        '2 _ _ _ 5 _ _ _ | 0 _ _ _ -2 _ _ _ | -1 _ _ _ 1 _ _ _ | 2 _ _ _ _ _ . .',
      bass: 'R-..T-..F-..T-..',
      comp: '....X-......X-..',
      drums: DRUMS_16.swing,
      fill: DRUMS_16.fill,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [3, 3, 0, 0, 5, 5, 4, 4],
      melody:
        '3 _ 5 _ 7 _ 10 _ | 9 _ 7 _ 5 _ 3 _ | 4 _ 2 _ 0 _ 2 _ | 4 _ 7 _ 9 _ 7 _ | ' +
        '5 _ 7 _ 9 _ 7 _ | 5 _ 7 _ 5 _ 2 _ | 1 _ 4 _ 6 _ 8 _ | 6 _ 4 _ 3 _ 1 _',
      bass: 'R-..F-..R-..F-..',
      comp: '....x-......x-..',
      drums: DRUMS_16.swing,
      fill: DRUMS_16.fill,
    },
  ],
  form: ['intro', 'A', 'B', 'A', 'C', 'B', 'B'],
  loopFrom: 1,
  finale: 'B',
  swing: 0.55,
  drone: false,
  tremolo: { rate: 6.5, depth: 0.22 },
  mix: { lead: 0.85, counter: 0.45, comp: 0.45, bass: 0.95, drums: 0.5 },
};
