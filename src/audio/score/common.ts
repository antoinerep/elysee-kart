/**
 * Briques communes des partitions : gammes, mesures, motifs de batterie.
 * (Aucune dépendance de valeur vers themes.ts : évite les imports circulaires.)
 */
import type { DrumBar, Meter } from '../themes';

export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
} as const;

/** 4/4 : 16 doubles croches, mélodie en croches. */
export const METER_4_4: Meter = { stepsPerBar: 16, stepsPerBeat: 4, unit: 2 };
/** 3/4 : 12 doubles croches, mélodie en croches (bourrée, valse). */
export const METER_3_4: Meter = { stepsPerBar: 12, stepsPerBeat: 4, unit: 2 };
/** 12/8 : 4 temps pointés de 3 croches, mélodie en croches (tarentelle, chant de marins). */
export const METER_12_8: Meter = { stepsPerBar: 12, stepsPerBeat: 3, unit: 1 };

/** Batteries 4/4 (16 pas). */
export const DRUMS_16 = {
  rock: { kick: 'X.......x.x.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' },
  disco: { kick: 'X...x...X...x...', snare: '....X.......X...', hat: '..x...x...x...x.' },
  march: { kick: 'X.......x.......', snare: 'x.xxX...x.xxX.x.', hat: '................' },
  polka: { kick: 'X.......x.......', snare: '....x.......x...', hat: '..x...x...x...x.' },
  swing: { kick: 'X.......x.......', snare: '....x.......x...', hat: 'x...x.x.x...x.x.' },
  groove: { kick: 'X.......x.......', snare: '................', hat: 'x.x.x.x.x.x.x.x.' },
  fill: { kick: 'X.......X.......', snare: '....x.x.x.xxXxXX', hat: 'x.x.x.x.........' },
} satisfies Record<string, DrumBar>;

/** Batteries ternaires / 3 temps (12 pas). */
export const DRUMS_12 = {
  jig: { kick: 'X.....x.....', snare: '...x.....x..', hat: 'x..x..x..x..' },
  tarantella: { kick: 'X.....X.....', snare: '...x.....x..', hat: 'X.xX.xX.xX.x' },
  bourree: { kick: 'X...x...x...', snare: '............', hat: 'x.x.x.x.x.x.' },
  fill: { kick: 'X.....X.....', snare: '...x.xx.xxXX', hat: 'x..x........' },
} satisfies Record<string, DrumBar>;
