/**
 * La Chambre — « Le ressort s'emballe ». Composition originale, ré majeur, 4/4 à 144 BPM : une boîte à musique
 * qu'on vient de remonter, d'abord sage, puis lancée à fond avec tous les jouets.
 * A : la boîte seule, basse et tic-tac (cellule boiteuse 3 + 3 + 2) ; A2 : le xylophone répond, le petit tambour entre ;
 * C : piano d'enfant, on remonte la clé (si mineur, montée finale) ; B : refrain au xylophone ;
 * D : course en croches sans respirer ; B2 : refrain au complet, la boîte à musique à la tierce.
 * Le pont précède le refrain : dès le dernier tour (saut en B), B → D → B2 s'enchaînent sans retomber.
 */
import type { DrumBar, ThemeDef } from '../themes';
import { METER_4_4, SCALES } from './common';

const TICK: DrumBar = { kick: 'x...............', snare: '................', hat: '....x.......x...' };
const PARADE: DrumBar = { kick: 'x.......x.......', snare: '....x.......x.x.', hat: '..x...x...x...x.' };
const RUN: DrumBar = { kick: 'X...x...X...x...', snare: '....X.......X.xx', hat: '..x...x...x...x.' };
const WIND: DrumBar = { kick: 'x.......x.......', snare: '................', hat: 'x...x...x...x...' };
const ROLL: DrumBar = { kick: 'X.......X.......', snare: 'x...x...x.x.xxxX', hat: '................' };

export const CHAMBRE: ThemeDef = {
  id: 'chambre',
  title: 'Le ressort s’emballe',
  mood: 'Boîte à musique qui s’emballe : xylophone jouet, piano d’enfant, petit tambour, basse ronde',
  bpm: 144,
  root: 50,
  scale: SCALES.major,
  meter: METER_4_4,
  instruments: { lead: 'musicbox', counter: 'xylo', comp: 'toypiano', bass: 'roundbass' },
  octaves: { lead: 12, counter: 12, comp: 12 },
  sections: [
    {
      name: 'intro',
      role: 'intro',
      chords: [0, 4],
      melody: '7 _ _ _ 11 _ _ _ | 13 _ 11 _ 8 _ 6 _',
      bass: 'R-------........',
      comp: '................',
      drums: TICK,
    },
    {
      name: 'A',
      role: 'verse',
      chords: [0, 5, 3, 4, 0, 2, 1, 4],
      melody:
        '11 _ 9 7 _ 9 11 _ | 12 _ 9 7 _ 5 7 _ | 10 _ 9 10 _ 12 14 _ | 13 _ 11 8 _ _ . . | ' +
        '11 _ 9 7 _ 9 11 _ | 13 _ 11 9 _ 6 9 _ | 8 _ 10 12 _ 10 8 _ | 11 _ 10 8 _ 6 8 _',
      bass: 'R-----..F-----..',
      comp: '....x-......x-..',
      drums: TICK,
      fill: PARADE,
    },
    {
      name: 'A2',
      role: 'verse',
      chords: [0, 5, 3, 4, 0, 5, 4, 0],
      melody:
        '11 . 9 7 . 9 11 12 | 12 . 9 7 . 5 7 9 | 10 . 9 10 . 12 14 12 | 13 _ 11 8 _ _ . . | ' +
        '11 . 9 7 . 9 11 12 | 14 _ 12 9 _ 7 9 _ | 8 . 11 13 . 11 10 8 | 7 _ _ 4 7 _ . .',
      counter:
        '. . . . 2 . 4 . | . . . . 2 . 0 . | . . . . 3 . 5 . | . . . . 4 6 8 6 | ' +
        '. . . . 2 . 4 . | . . . . 5 . 2 . | . . . . 4 . 1 . | . . . . . . 2 4',
      bass: 'R--.F--.R--.F--.',
      comp: '..x-..x-..x-..x-',
      drums: PARADE,
      fill: ROLL,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [5, 5, 1, 1, 3, 3, 4, 4],
      instruments: { lead: 'toypiano', counter: 'musicbox' },
      melody:
        '5 _ _ 7 9 _ _ _ | 8 _ 7 _ 5 _ _ _ | 8 _ _ 10 12 _ _ _ | 10 _ 8 _ 5 _ _ _ | ' +
        '10 _ _ 9 7 _ _ _ | 5 _ 7 _ 10 _ _ _ | 4 . 6 . 8 . 6 . | 8 . 10 . 11 . 13 .',
      counter:
        '. . . . . . 12 . | . . . . . . 9 . | . . . . . . 8 . | . . . . . . 12 . | ' +
        '. . . . . . 14 . | . . . . . . 12 . | . . . . . . . . | . . . . . . . .',
      bass: 'R-----..R---L---',
      comp: '....x-......x-..',
      drums: WIND,
      fill: ROLL,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: [3, 4, 2, 5, 1, 4, 0, 0],
      instruments: { lead: 'xylo', counter: 'musicbox' },
      melody:
        '10 10 . 10 12 _ 14 _ | 13 _ 11 _ 8 9 10 11 | 9 9 . 9 11 _ 13 _ | 12 _ 9 _ 7 _ . 9 | ' +
        '10 10 . 8 10 _ 12 _ | 11 _ 13 _ 11 10 8 6 | 7 9 11 9 14 _ 11 _ | 14 _ . 11 7 _ . .',
      counter:
        '5 _ _ _ 7 _ _ _ | 6 _ _ _ 4 _ _ _ | 4 _ _ _ 6 _ _ _ | 5 _ _ _ 2 _ _ _ | ' +
        '3 _ _ _ 5 _ _ _ | 6 _ _ _ 4 _ _ _ | 4 _ _ _ 7 _ _ _ | 9 _ _ _ . . . .',
      bass: 'R--.O-..F--.O-..',
      comp: '..X-..x-..X-..x-',
      drums: RUN,
      fill: ROLL,
    },
    {
      name: 'D',
      role: 'verse',
      chords: [0, 5, 1, 4, 0, 5, 3, 4],
      instruments: { lead: 'xylo', counter: 'musicbox' },
      melody:
        '7 9 11 7 9 11 14 11 | 12 9 7 12 9 7 5 7 | 8 10 12 8 10 12 13 12 | 11 8 6 11 8 6 4 6 | ' +
        '7 9 11 7 9 11 14 11 | 12 14 12 9 12 9 7 9 | 10 12 14 12 10 9 8 7 | 8 . 8 . 11 . 13 .',
      counter:
        '4 _ _ _ _ _ _ _ | 5 _ _ _ _ _ _ _ | 5 _ _ _ _ _ _ _ | 4 _ _ _ _ _ _ _ | ' +
        '4 _ _ _ _ _ 7 _ | 9 _ _ _ _ _ _ _ | 7 _ _ _ 5 _ _ _ | 6 _ _ _ . . . .',
      bass: 'R-R-O-R-F-F-O-F-',
      comp: '....X-......X-..',
      drums: RUN,
      fill: ROLL,
    },
    {
      name: 'B2',
      role: 'chorus',
      chords: [3, 4, 2, 5, 1, 4, 0, 0],
      instruments: { lead: 'xylo', counter: 'musicbox' },
      melody:
        '10 10 12 10 12 _ 14 _ | 13 _ 11 _ 8 9 10 11 | 9 9 11 9 11 _ 13 _ | 12 _ 9 _ 7 8 9 7 | ' +
        '10 10 12 10 12 _ 14 _ | 13 _ 11 _ 13 11 10 8 | 7 9 11 9 14 _ 11 _ | 14 _ 11 9 7 _ . .',
      counter:
        '5 _ _ 7 10 _ 12 _ | 11 _ 8 _ 6 _ _ _ | 4 _ _ 6 9 _ 11 _ | 9 _ 7 _ 5 _ _ _ | ' +
        '5 _ _ 8 10 _ 12 _ | 11 _ 8 _ 11 _ 8 _ | 4 _ 7 _ 9 _ 7 _ | 9 _ _ _ 4 _ . .',
      bass: 'R-R-O-R-F-F-O-F-',
      comp: '..X-..x-..X-..x-',
      drums: RUN,
      fill: ROLL,
    },
  ],
  form: ['intro', 'A', 'A2', 'C', 'B', 'D', 'B2'],
  loopFrom: 1,
  finale: 'B',
  swing: 0.1,
  drone: false,
  tremolo: { rate: 5, depth: 0 },
  kit: 'toy',
  mix: { lead: 0.82, counter: 0.34, comp: 0.27, bass: 0.68, drums: 0.6 },
};
