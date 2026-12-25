/**
 * Musique du menu, proposition B — « Les chaises vertes ». Sol majeur, trois temps, 80 à la noire.
 * Un jardin public au soleil : harpe, cordes pincées, clarinette et flûte qui se répondent, sans aucune batterie.
 * Composition originale, 52 mesures (1 min 57), deux prises : à la seconde, clarinette et flûte échangent leurs entrées.
 */
import type { Arranger, Chord, MenuPiece } from '../menu/menuArranger';

const CHORDS = {
  G: { bass: 43, alt: 38, notes: [55, 59, 62, 69] },
  Em: { bass: 40, alt: 47, notes: [55, 59, 62, 67] },
  C: { bass: 36, alt: 43, notes: [52, 55, 59, 64] },
  Cm: { bass: 36, alt: 43, notes: [55, 57, 63] },
  D: { bass: 38, alt: 45, notes: [54, 57, 62, 66] },
  D7: { bass: 38, alt: 45, notes: [54, 60, 64] },
  Dsus: { bass: 38, alt: 45, notes: [55, 60, 64] },
  GB: { bass: 47, alt: 43, notes: [55, 62, 67] },
  Am: { bass: 45, alt: 40, notes: [55, 60, 64, 67] },
  A7: { bass: 45, alt: 40, notes: [55, 61, 64] },
  Bm: { bass: 47, alt: 42, notes: [54, 57, 62, 66] },
} as const satisfies Record<string, Chord>;
type Name = keyof typeof CHORDS;

export const JARDIN_GRID: Readonly<Record<'intro' | 'A' | 'A2' | 'B' | 'C' | 'coda', readonly (readonly Name[])[]>> = {
  intro: [['G'], ['C'], ['G'], ['Dsus']],
  A: [['G'], ['Em'], ['C'], ['D'], ['GB'], ['Am'], ['Dsus'], ['G']],
  A2: [['G'], ['Em'], ['Cm'], ['GB'], ['Am'], ['D7'], ['G'], ['G']],
  B: [['Em'], ['Bm'], ['C'], ['GB'], ['Am'], ['A7'], ['Dsus'], ['D7']],
  C: [['C'], ['GB'], ['Am'], ['Em'], ['C'], ['Bm'], ['Am'], ['Dsus']],
  coda: [['G'], ['C'], ['G'], ['Cm'], ['G'], ['C'], ['Dsus'], ['Dsus']],
};
export const JARDIN_CHORDS: Readonly<Record<string, Chord>> = CHORDS;

export const JARDIN_LINES = {
  A: ['0:D4:1 1:B4:1.5', '0:A4:.5 .5:G4:1.5 2:E4:1', '0:B4:2.5', '1:A4:1 2:F#4:1', '0:G4:1 1:D5:1.5', '0:C5:.5 .5:B4:1 1.5:G4:.5 2:E4:1', '0:A4:2.5', ''],
  A2: ['0:D4:1 1:B4:1.5', '0:D5:.5 .5:B4:1.5 2:G4:1', '0:A4:2 2:G4:1', '0:B4:2', '0:E4:1 1:G4:.5 1.5:C5:1.5', '0:A4:1 1:F#4:1 2:E4:1', '0:G4:2.5', ''],
  B: ['0:G5:2 2:F#5:1', '0:D5:2.5', '0:E5:1 1:G5:1 2:E5:1', '0:D5:2.5', '0:C5:1 1:E5:1.5', '0:E5:.5 .5:C#5:1.5 2:A4:1', '0:C5:1.5 1.5:D5:1', '0:A4:2'],
  C: ['0:E4:.5 .5:G4:.5 1:B4:2', '1:D5:.5 1.5:B4:1.5', '0:C5:1 1:A4:.5 1.5:E4:1.5', '0:G4:2.5', '0:E4:.5 .5:G4:.5 1:D5:2', '1:A4:.5 1.5:F#4:1.5', '0:E4:1 1:G4:1 2:C5:1', '0:A4:2.5'],
} as const;
const UNDER_B = ['1:B3:2', '1:F#4:.5 1.5:A4:1.5', '0:G4:2.5', '1:G4:.5 1.5:B4:1.5', '0:A3:2.5', '0:G4:2.5', '0:E4:2.5', '1:F#4:.5 1.5:E4:1'];
const REPLY_A = ['', '', '', '', '', '', '', '0:B4:.5 .5:D5:.5 1:A4:1.5'];
const REPLY_A2 = ['', '', '', '1.5:D5:.5 2:G5:1', '', '', '', '0:D5:.5 .5:E5:.5 1:B4:1.5'];
const OVER_A3 = ['', '0:G5:2.5', '0:Eb5:2.5', '0:D5:2.5', '', '1:C5:1.5', '0:D5:2.5', ''];
const CODA = ['', '0:E4:1 1:G4:1.5', '', '0:Eb4:1 1:G4:1.5', '', '0:E4:2.5', '', ''];

/** Pizzicatos des altos sur une mesure : temps et force. */
const PIZZ: readonly (readonly (readonly [number, number])[])[] = [
  [[1, 0.8], [2, 0.6]],
  [[1, 0.75]],
  [[2, 0.7]],
  [[1, 0.7], [2, 0.55], [2.5, 0.5]],
];

function garden(a: Arranger, bar: number, grid: readonly (readonly Name[])[], pizz: boolean, harp: number): void {
  const { rnd } = a;
  let last: (typeof PIZZ)[number] | null = null;
  grid.forEach(([name], i) => {
    const t = (bar + i) * 3;
    const c = CHORDS[name];
    a.play('bass', t, c.bass, pizz ? 1.4 : 2.4, 0.8);
    if (pizz && i % 4 === 3 && rnd() < 0.7) a.play('bass', t + 2, c.alt, 0.8, 0.55);
    if (pizz) {
      last = a.pick(PIZZ, last);
      for (const [b, v] of last) a.strum('pizz', t + b, c.notes.slice(b === 2.5 ? -1 : 0, 3), 0.5, 0.5 * v, 0.006);
    }
    // Harpe : un accord roulé qui sonne, puis quelques gouttes, jamais les mêmes.
    if (i % 2 === 0 || !pizz) a.strum('harp', t, c.notes, 3, harp, 0.034);
    else if (rnd() < 0.75) {
      const n = c.notes;
      const from = Math.floor(rnd() * (n.length - 1));
      a.play('harp', t + (rnd() < 0.5 ? 0.5 : 1), n[from], 2, harp * 0.85);
      if (rnd() < 0.6) a.play('harp', t + 1.5, n[from + 1], 1.5, harp * 0.75);
    }
  });
}

export const JARDIN: MenuPiece = {
  id: 'jardin',
  title: 'Les chaises vertes',
  bpm: 80,
  beatsPerBar: 3,
  bars: 52,
  swing: 0,
  takes: 2,
  write(a, take) {
    const swap = take % 2 === 1;
    const one = swap ? 'flute' : 'clarinet';
    const two = swap ? 'clarinet' : 'flute';
    const G = JARDIN_GRID;
    const L = JARDIN_LINES;
    garden(a, 0, G.intro, false, 0.55);
    garden(a, 4, G.A, true, 0.45);
    a.line(one, 4, L.A, 0.62);
    a.line('harp', 4, REPLY_A, 0.65);
    garden(a, 12, G.A2, true, 0.45);
    a.line(one, 12, L.A2, 0.66);
    a.line(two, 12, REPLY_A2, 0.45);
    garden(a, 20, G.B, true, 0.42);
    a.line('flute', 20, L.B, 0.5);
    a.line('clarinet', 20, UNDER_B, 0.42);
    // Les vents se taisent : la harpe parle seule (à la seconde prise, la clarinette la remplace).
    garden(a, 28, G.C, swap, 0.36);
    a.line(swap ? 'clarinet' : 'harp', 28, L.C, swap ? 0.55 : 0.85);
    garden(a, 36, G.A2, true, 0.45);
    a.line('clarinet', 36, L.A2, 0.64);
    a.line('flute', 36, OVER_A3, 0.32);
    garden(a, 44, G.coda, false, 0.5);
    a.line(two, 44, CODA, 0.48);
  },
};
