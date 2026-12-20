/**
 * Rome — « Tarantella dei Sette Colli ». Ré mineur harmonique, 12/8 à 150 temps pointés/min :
 * mandoline en trémolo de médiator, accordéon (fisarmonica) en contre-chant, guitare sur les contretemps,
 * tambourin en charleston. Croches continues, cadences V → i.
 */
import type { ThemeDef } from '../themes';
import { DRUMS_12, METER_12_8, SCALES } from './common';

export const ROME: ThemeDef = {
  id: 'rome',
  title: 'Tarantella dei Sette Colli',
  mood: 'Tarentelle sur les sept collines : mandoline en trémolo, fisarmonica, tambourin',
  bpm: 150,
  root: 50,
  scale: SCALES.harmonicMinor,
  meter: METER_12_8,
  instruments: { lead: 'mandolin', counter: 'accordion', comp: 'guitar', bass: 'triangle' },
  octaves: { lead: 12, counter: 0, comp: 12 },
  sections: [
    {
      name: 'intro',
      role: 'intro',
      chords: [0, 4],
      bass: 'R-.F-.R-.F-.',
      comp: '..x..x..x..x',
      drums: DRUMS_12.tarantella,
      fill: DRUMS_12.fill,
    },
    {
      name: 'A',
      role: 'verse',
      chords: [0, 0, 4, 4, 0, 0, 4, 0],
      melody:
        '4 5 4 2 _ 0 2 _ 4 7 _ . | 7 6 7 9 _ 7 4 _ 2 4 _ . | 6 5 6 8 _ 6 4 _ 6 8 _ . | 8 9 8 6 _ 4 1 _ 4 6 _ . | ' +
        '4 5 4 2 _ 0 2 _ 4 7 _ . | 9 _ 7 9 _ 11 9 _ 7 4 _ . | 8 _ 6 4 _ 6 8 _ 7 6 _ 4 | 7 _ _ _ _ _ . . . . . .',
      bass: 'R-.F-.R-.F-.',
      comp: '..x..x..x..x',
      drums: DRUMS_12.tarantella,
      fill: DRUMS_12.fill,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: [3, 3, 0, 0, 4, 4, 0, 0],
      melody:
        '3 _ 3 5 _ 3 7 _ 5 3 _ . | 10 _ 10 9 _ 7 5 _ 7 10 _ . | 9 _ 9 7 _ 4 2 _ 4 7 _ . | 9 _ 7 4 _ 2 0 _ 2 4 _ . | ' +
        '8 _ 8 6 _ 4 1 _ 4 6 _ . | 8 _ 9 8 _ 6 4 _ 6 8 _ . | 7 _ 9 7 _ 4 2 _ 4 2 _ 1 | 0 _ _ _ _ _ . . . . . .',
      counter:
        '5 _ _ _ _ _ 7 _ _ _ _ _ | 5 _ _ _ _ _ 3 _ _ _ _ _ | 4 _ _ _ _ _ 2 _ _ _ _ _ | 0 _ _ _ _ _ 2 _ _ _ _ _ | ' +
        '1 _ _ _ _ _ 4 _ _ _ _ _ | 6 _ _ _ _ _ 4 _ _ _ _ _ | 2 _ _ _ _ _ 4 _ _ _ _ _ | 2 _ _ _ _ _ . . . . . .',
      bass: 'R-.F-.R-.O-.',
      comp: '..X..X..X..X',
      drums: DRUMS_12.tarantella,
      fill: DRUMS_12.fill,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [5, 5, 3, 3, 4, 4, 4, 4],
      melody:
        '5 _ 7 9 _ 7 5 _ 7 9 _ 12 | 11 _ 9 7 _ 5 7 _ _ . . . | 3 _ 5 7 _ 5 3 _ 5 7 _ 10 | 9 _ 7 5 _ 3 5 _ _ . . . | ' +
        '4 _ 6 8 _ 6 4 _ 6 8 _ 11 | 10 _ 8 6 _ 4 6 _ _ . . . | 1 1 1 4 4 4 6 6 6 8 8 8 | 11 _ _ 10 _ _ 8 _ _ 6 _ _',
      bass: 'R-.F-.R-.F-.',
      comp: '..x..x..x..x',
      drums: DRUMS_12.tarantella,
      fill: DRUMS_12.fill,
    },
  ],
  form: ['intro', 'A', 'B', 'A', 'C', 'B'],
  loopFrom: 1,
  finale: 'B',
  swing: 0,
  drone: false,
  tremolo: { rate: 6, depth: 0 },
  mix: { lead: 0.9, counter: 0.4, comp: 0.4, bass: 0.9, drums: 0.6 },
};
