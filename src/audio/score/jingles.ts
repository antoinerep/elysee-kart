/**
 * Jingles (joués une fois, sur leur propre bus).
 *  - start   : appel de clairon au feu vert. Uniquement tonique / quinte / octave, transposé dans la tonalité
 *              du thème de course qui démarre au même instant (pas de frottement majeur/mineur).
 *  - victory : fanfare de victoire (1er).
 *  - finish  : arrivée hors victoire — trombone « wah-wah-wah-waaah » chromatique, puis petit « ta-da » consolateur.
 *  - podium  : marche républicaine courte sur le tableau final (top 3).
 *  - immunite : « Immunité étoilée » (objet), 6 s = durée de l'invincibilité. Marche de cirque syncopée, composée pour le jeu.
 */
import type { JingleDef, JingleId } from '../themes';
import { METER_4_4, SCALES } from './common';

export const JINGLES: Readonly<Record<JingleId, JingleDef>> = {
  start: {
    id: 'start',
    title: 'Clairon du départ',
    bpm: 150,
    root: 60,
    scale: SCALES.major,
    meter: METER_4_4,
    voices: [
      { instrument: 'brass', octave: 12, notes: '0 0 0 _ 4 _ _ _ | 7 _ _ _ _ _ . .', velocity: 1 },
      { instrument: 'brass', octave: 0, notes: '4 4 4 _ 7 _ _ _ | 4 _ _ _ _ _ . .', velocity: 0.6 },
      { instrument: 'tuba', octave: -12, notes: '0 _ _ _ -3 _ _ _ | 0 _ _ _ _ _ . .', velocity: 0.9 },
    ],
    drums: { snare: 'x.xxX...x.xxX...', crash: '................X', kick: 'X.......X.......X' },
  },
  victory: {
    id: 'victory',
    title: 'Fanfare de victoire',
    bpm: 132,
    root: 60,
    scale: SCALES.major,
    meter: METER_4_4,
    voices: [
      { instrument: 'brass', octave: 0, notes: '0 0 0 _ 4 _ 2 4 | 7 _ _ _ 5 _ 7 _ | 9 _ 8 _ 9 _ 11 _ | 14 _ _ _ _ _ . .', velocity: 1 },
      { instrument: 'brass', octave: 0, notes: '-3 -3 -3 _ 0 _ 0 2 | 3 _ _ _ 3 _ 5 _ | 4 _ 4 _ 4 _ 7 _ | 7 _ _ _ _ _ . .', velocity: 0.6 },
      { instrument: 'flute', octave: 12, notes: '. . . . . . . . | . . . . . . . . | 7 9 11 9 11 14 11 14 | 14 _ _ _ _ _ . .', velocity: 0.5 },
      { instrument: 'tuba', octave: -12, notes: '0 _ . . 4 _ . . | 3 _ . . 5 _ . . | 0 _ . . 4 _ . . | 0 _ _ _ _ _ . .', velocity: 0.9 },
    ],
    drums: {
      kick: 'X.......X.......X.......X.......X.......X.......X...............',
      snare: 'x.xxX...x.xxX...x.xxX...x.xxX...x.x.x.x.xxxxxxxxX...............',
      crash: 'X...............................................X...............',
    },
  },
  finish: {
    id: 'finish',
    title: 'Arrivée (trombone consolateur)',
    bpm: 96,
    root: 55,
    scale: SCALES.chromatic,
    meter: METER_4_4,
    voices: [
      { instrument: 'brass', octave: -12, notes: '7 _ _ 6 _ _ 5 _ | _ 4 _ _ _ _ _ _ | . . . . . . . .', velocity: 0.9 },
      { instrument: 'flute', octave: 12, notes: '. . . . . . . . | . . . . . . . . | 0 _ 7 _ 12 _ _ _', velocity: 0.55 },
    ],
    drums: { snare: '................................x...x...', kick: '................................X...X...' },
  },
  immunite: {
    id: 'immunite',
    title: 'Immunité étoilée',
    bpm: 160,
    root: 60,
    scale: SCALES.major,
    meter: METER_4_4,
    voices: [
      { instrument: 'flute', octave: 12, notes: '4 . 2 4 _ 5 4 2 | 3 . 1 3 _ 4 3 1 | 2 4 _ 7 6 _ 4 5 | 6 _ 4 1 0 _ 7 .', velocity: 0.8 },
      { instrument: 'brass', octave: 0, notes: '. 2 . 2 . 2 . 2 | . 3 . 3 . 3 . 3 | . 4 . 4 . 5 . 5 | . 3 . 3 2 _ 4 .', velocity: 0.45 },
      { instrument: 'tuba', octave: -12, notes: '0 . 4 . 0 . 4 . | -3 . 1 . -3 . 1 . | 0 . 4 . 3 . 0 . | 1 . -3 . 0 _ 0 .', velocity: 0.8 },
    ],
    drums: {
      kick: 'X...x...X...x...X...x...X...x...X...x...X...x...X...x...X...X...',
      hat: '..x...x...x...x...x...x...x...x...x...x...x...x...x...x...x.....',
      snare: '....x.......x.......x.......x.......x.......x.......x.xxX...X...',
    },
  },
  podium: {
    id: 'podium',
    title: 'Marche du podium',
    bpm: 128,
    root: 60,
    scale: SCALES.major,
    meter: METER_4_4,
    voices: [
      { instrument: 'brass', octave: 12, notes: '4 _ 4 5 7 _ 4 _ | 5 _ 5 6 8 _ 5 _ | 7 _ 9 _ 8 _ 6 _ | 7 _ _ _ 7 _ . .', velocity: 1 },
      { instrument: 'brass', octave: 12, notes: '2 _ 2 2 4 _ 2 _ | 3 _ 3 3 4 _ 3 _ | 4 _ 4 _ 4 _ 4 _ | 4 _ _ _ 4 _ . .', velocity: 0.55 },
      { instrument: 'tuba', octave: -12, notes: '0 _ -3 _ 0 _ -3 _ | -3 _ -1 _ -3 _ -1 _ | 0 _ -3 _ -3 _ -1 _ | 0 _ _ _ 0 _ . .', velocity: 0.9 },
    ],
    drums: {
      kick: 'X...x...X...x...X...x...X...x...X...x...X...x...X...X...........',
      snare: 'x.xxx.x.x.xxx.x.x.xxx.x.x.xxx.x.x.xxx.x.x.xxx.x.X...X...........',
      crash: 'X...............................................X...............',
    },
  },
};
