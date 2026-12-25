/**
 * Musique du menu, proposition A — « Un allongé, s'il vous plaît ». Fa majeur, 88 à la noire, léger balancement.
 * Le café du coin : piano feutré, guitare nylon, contrebasse, balais, et un accordéon qui passe au milieu.
 * Composition originale, 48 mesures (2 min 11), deux prises : à la seconde, guitare et piano échangent leurs rôles.
 */
import type { Arranger, Chord, MenuPiece } from '../menu/menuArranger';

const CHORDS = {
  F: { bass: 41, alt: 36, notes: [57, 60, 64, 67] },
  F6: { bass: 41, alt: 36, notes: [57, 60, 62] },
  Bb: { bass: 34, alt: 41, notes: [57, 62, 65] },
  Bbm: { bass: 34, alt: 41, notes: [55, 61, 65] },
  Am: { bass: 45, alt: 40, notes: [55, 60, 64] },
  Dm: { bass: 38, alt: 45, notes: [53, 57, 60, 64] },
  D7: { bass: 38, alt: 45, notes: [54, 60, 63] },
  Gm: { bass: 43, alt: 38, notes: [53, 58, 62] },
  G7: { bass: 43, alt: 38, notes: [53, 59, 64] },
  C7: { bass: 36, alt: 43, notes: [52, 58, 62] },
  Csus: { bass: 36, alt: 43, notes: [53, 58, 62] },
  Cm: { bass: 36, alt: 43, notes: [58, 63, 67] },
  F7: { bass: 41, alt: 36, notes: [57, 63, 67] },
} as const satisfies Record<string, Chord>;
type Name = keyof typeof CHORDS;

/** Une entrée par mesure ; deux accords = deux temps chacun. */
export const CAFE_GRID: Readonly<Record<'vamp' | 'A' | 'A2' | 'B' | 'C', readonly (readonly Name[])[]>> = {
  vamp: [['F'], ['Bb'], ['F'], ['Csus']],
  A: [['F'], ['Bb'], ['Am'], ['Dm'], ['Gm'], ['C7'], ['F6'], ['Csus']],
  A2: [['F'], ['Bb'], ['Am'], ['D7'], ['Gm'], ['C7'], ['F6'], ['F6']],
  B: [['Bb'], ['Bbm'], ['Am'], ['D7'], ['Gm'], ['C7'], ['F'], ['Cm', 'F7']],
  C: [['Dm'], ['G7'], ['Dm'], ['G7'], ['Bb'], ['Am'], ['Gm'], ['Csus']],
};
export const CAFE_CHORDS: Readonly<Record<string, Chord>> = CHORDS;

export const CAFE_LINES = {
  A: ['1:C5:.5 1.5:D5:.5 2:A4:1.5', '.5:F4:.5 1:G4:.5 1.5:A4:1.5', '1:C5:.5 1.5:E5:.5 2:D5:1 3.5:C5:.5', '0:A4:2.5', '.5:Bb4:.5 1:D5:1 2.5:C5:.5 3:Bb4:.5 3.5:A4:.5', '0:G4:1.5 2.5:E4:.5 3:G4:.5 3.5:Bb4:.5', '0:A4:3', ''],
  A2: ['1:C5:.5 1.5:D5:.5 2:F5:1.5', '.5:E5:.5 1:D5:.5 1.5:A4:1.5', '1:G4:.5 1.5:C5:.5 2:E5:1.5', '0:Eb5:1 1.5:C5:.5 2:A4:1.5', '1:Bb4:.5 1.5:A4:.5 2:G4:1 3:D5:1', '0:A4:1 1.5:G4:.5 2.5:E4:1', '0:F4:2.5', ''],
  B: ['0:D5:3', '0:Db5:2 2.5:C5:.5 3:Bb4:1', '0:C5:3', '1:A4:1 2:F#4:1.5', '0:Bb4:2 2.5:A4:.5 3:G4:1', '0:A4:1.5 2:D5:1.5', '0:C5:3.5', ''],
  C: ['.5:A4:.5 1:F4:.5 1.5:E4:1.5', '1:D4:.5 1.5:E4:.5 2:B4:1.5', '0:A4:1 1.5:C5:.5 2:E5:1 3:D5:1', '0:B4:2.5', '.5:D5:.5 1:C5:.5 1.5:A4:.5 2:F4:1.5', '.5:E4:.5 1:G4:1 2.5:C5:1', '0:Bb4:1.5 1.5:A4:.5 2:D4:2', '1:G4:.5 1.5:A4:.5 2:C5:1.5'],
} as const;
/** Réponses pendant les silences des autres. */
const REPLY_B = ['', '', '2:E4:.5 2.5:G4:1', '', '', '', '1.5:E4:.5 2:A4:.5 2.5:G4:1', '1:G4:.5 1.5:Eb5:.5 2:D5:.5 2.5:C5:1'];
const TAIL_A = ['', '', '', '', '', '', '', '1.5:F4:.5 2:G4:.5 2.5:D4:1'];
/** Accordéon tenu très bas sous la dernière reprise. */
const HOLD = ['0:C4:3.5', '0:D4:3.5', '0:C4:3.5', '0:C4:3', '0:Bb3:3.5', '0:Bb3:3', '0:A3:3.5', ''];

/** Façons d'accompagner une mesure : [temps, accord entier ou deux notes du haut, durée, force]. */
type Hit = readonly [at: number, full: boolean, beats: number, vel: number];
const COMP: readonly (readonly Hit[])[] = [
  [[0, true, 1.4, 1], [1.5, false, 0.6, 0.7], [2.5, true, 1.3, 0.85]],
  [[0.5, true, 1.2, 0.85], [2, true, 1.6, 0.95]],
  [[0, true, 2.6, 0.95], [3.5, false, 0.5, 0.65]],
  [[0, false, 0.9, 0.8], [1, true, 1.2, 0.9], [2.5, true, 1.2, 0.8]],
  [[0, true, 3.2, 0.9]],
];
const COMP_SPLIT: readonly Hit[] = [[0, true, 1.7, 0.9], [2, true, 1.7, 0.95]];

interface Feel {
  comp: 'guitar' | 'piano';
  compVel: number;
  /** Mesures à peine posées : un accord par mesure. */
  sparse?: boolean;
  drums: 0 | 1 | 2;
}

function rhythm(a: Arranger, bar: number, grid: readonly (readonly Name[])[], feel: Feel): void {
  const { rnd } = a;
  let last: readonly Hit[] | null = null;
  grid.forEach((names, i) => {
    const t = (bar + i) * 4;
    const at = (beat: number): Chord => CHORDS[names[beat >= 2 && names.length > 1 ? 1 : 0]];
    const hits: readonly Hit[] = names.length > 1 ? COMP_SPLIT : feel.sparse ? COMP[4] : a.pick(COMP, last);
    last = hits;
    for (const [b, full, beats, v] of hits) {
      const n = at(b).notes;
      a.strum(feel.comp, t + b, full ? n : n.slice(-2), beats, feel.compVel * v, feel.comp === 'guitar' ? 0.016 : 0.007);
    }
    // Contrebasse à deux temps ; de temps en temps, une note de passage vers l'accord suivant.
    const c = at(0);
    a.play('bass', t, c.bass, 1.7, 0.95);
    const second = names.length > 1 ? at(2).bass : c.alt;
    const next = CHORDS[(grid[i + 1] ?? grid[0])[0]].bass;
    if (!feel.sparse || rnd() < 0.5) a.play('bass', t + 2, second, 1.3, 0.8);
    if (!feel.sparse && i % 2 === 1 && rnd() < 0.7) a.play('bass', t + 3.5, next > 36 && rnd() < 0.5 ? next - 1 : next + 2, 0.45, 0.6);
    if (feel.drums === 0) return;
    for (const b of [0, 2]) if (rnd() < 0.9) a.play('swirl', t + b, 0, 1, 0.55 + 0.2 * rnd());
    for (const b of [1, 3]) if (rnd() < 0.95) a.play('tap', t + b, 0, 1, feel.drums === 2 ? 0.7 : 0.45);
    if (feel.drums === 2) {
      if (rnd() < 0.5) a.play('tap', t + (rnd() < 0.6 ? 3.5 : 1.5), 0, 1, 0.26);
      a.play('kick', t, 0, 1, 0.5);
      if (rnd() < 0.35) a.play('kick', t + 2.5, 0, 1, 0.3);
    }
  });
}

export const CAFE: MenuPiece = {
  id: 'cafe',
  title: 'Un allongé, s’il vous plaît',
  bpm: 88,
  beatsPerBar: 4,
  bars: 48,
  swing: 0.1,
  takes: 2,
  write(a, take) {
    const swap = take % 2 === 1;
    const lead = swap ? 'guitar' : 'piano';
    const comp = swap ? 'piano' : 'guitar';
    const G = CAFE_GRID;
    const compVel = swap ? 0.36 : 0.5;
    rhythm(a, 0, G.vamp, { comp: 'guitar', compVel: 0.5, sparse: true, drums: 0 });
    rhythm(a, 4, G.A, { comp, compVel, drums: 1 });
    a.line(lead, 4, CAFE_LINES.A, 0.8);
    a.line(comp, 4, TAIL_A, 0.6);
    rhythm(a, 12, G.A2, { comp, compVel, drums: 2 });
    a.line(lead, 12, CAFE_LINES.A2, 0.84);
    rhythm(a, 20, G.B, { comp: 'guitar', compVel: 0.5, drums: 2 });
    a.line('accordion', 20, CAFE_LINES.B, 0.62);
    a.line('piano', 20, REPLY_B, 0.6);
    // Tout le monde pose les mains : un seul soliste, presque rien dessous.
    rhythm(a, 28, G.C, { comp: swap ? 'guitar' : 'piano', compVel: 0.36, sparse: true, drums: 0 });
    a.line(swap ? 'piano' : 'guitar', 28, CAFE_LINES.C, 0.8);
    rhythm(a, 36, G.A2, { comp: 'guitar', compVel: 0.48, drums: 2 });
    a.line('piano', 36, CAFE_LINES.A2, 0.8);
    a.line('accordion', 36, HOLD, 0.3);
    rhythm(a, 44, G.vamp, { comp: 'guitar', compVel: 0.45, sparse: true, drums: 1 });
  },
};
