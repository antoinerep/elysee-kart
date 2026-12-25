/**
 * Des partitions du menu aux notes jouées : lecture des lignes écrites, grilles d'accords, et « main » du musicien
 * (balancement, micro-décalages, accents, tempo qui respire). Pur et reproductible : une prise = un numéro de passage.
 *
 * Ligne : une chaîne par mesure, groupes `temps:note:durée` séparés par des espaces, en noires (`'1:C5:.5 2:A4:1.5'`) ;
 * chaîne vide = silence.
 */
import { seeded, type MenuInstrument } from './menuInstruments';

export interface MenuNote {
  /** Position et durée en noires, depuis le début de la prise. */
  beat: number;
  beats: number;
  inst: MenuInstrument;
  midi: number;
  /** 0..1 */
  vel: number;
  /** Décalage humain (s). */
  shift: number;
}

export interface Chord {
  /** Fondamentale et note de réponse de la basse. */
  bass: number;
  alt: number;
  notes: readonly number[];
}

export interface MenuPiece {
  id: 'cafe' | 'jardin';
  title: string;
  bpm: number;
  beatsPerBar: number;
  bars: number;
  /** Retard de la croche « en l'air » (fraction de noire ; 0 = droit, 0,17 = ternaire). */
  swing: number;
  /** Nombre de prises différentes avant de retrouver exactement la même musique. */
  takes: number;
  write(a: Arranger, take: number): void;
}

const NAMES: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function noteToMidi(s: string): number {
  const m = /^([A-G])([#b]?)(\d)$/.exec(s);
  if (!m) throw new Error(`Note invalide : « ${s} »`);
  return 12 * (Number(m[3]) + 1) + NAMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

export class Arranger {
  readonly notes: MenuNote[] = [];
  readonly rnd: () => number;

  constructor(
    private readonly piece: MenuPiece,
    take: number,
  ) {
    this.rnd = seeded(20261225 + take * 7919);
  }

  /** Une note, avec sa petite imprécision. `late` : jeu en arrière du temps (s). */
  play(inst: MenuInstrument, beat: number, midi: number, beats: number, vel: number, late = 0): void {
    const { rnd } = this;
    const human = (rnd() + rnd() - 1) * 0.011;
    this.notes.push({ beat, beats, inst, midi, vel: Math.min(1, vel * (0.9 + 0.2 * rnd())), shift: late + human });
  }

  /** Ligne écrite. La phrase enfle vers son milieu (4 mesures) et s'appuie un peu sur les notes hautes et longues. */
  line(inst: MenuInstrument, bar: number, bars: readonly string[], vel: number): void {
    const { beatsPerBar } = this.piece;
    bars.forEach((src, i) => {
      for (const g of src.split(' ').filter(Boolean)) {
        const [b, n, d] = g.split(':');
        const at = Number(b);
        const len = Number(d);
        const midi = noteToMidi(n);
        const arc = 0.86 + 0.2 * Math.sin((Math.PI * ((i % 4) + at / beatsPerBar)) / 4);
        const lean = (len >= 1 ? 1.04 : 0.93) * (1 + (midi - 69) * 0.006);
        this.play(inst, (bar + i) * beatsPerBar + at, midi, len, vel * arc * lean, 0.012);
      }
    });
  }

  /** Accord égrené par les doigts, du grave à l'aigu (parfois l'inverse). */
  strum(inst: MenuInstrument, beat: number, notes: readonly number[], beats: number, vel: number, spread = 0.014): void {
    const up = this.rnd() < 0.15;
    notes.forEach((m, i) => {
      const k = up ? notes.length - 1 - i : i;
      this.play(inst, beat, m, beats, vel * (0.85 + 0.15 * (i / notes.length)), k * spread * (0.8 + 0.5 * this.rnd()));
    });
  }

  /** Tire un élément différent du précédent. */
  pick<T>(list: readonly T[], last: T | null): T {
    const rest = list.filter((x) => x !== last);
    return rest[Math.floor(this.rnd() * rest.length)];
  }
}

/** Prise complète, dans l'ordre du temps. */
export function arrange(piece: MenuPiece, take: number): MenuNote[] {
  const a = new Arranger(piece, take % piece.takes);
  piece.write(a, take % piece.takes);
  return a.notes.sort((x, y) => noteTime(piece, x) - noteTime(piece, y));
}

/** Durée d'une prise (s). */
export function takeSeconds(p: MenuPiece): number {
  return (p.bars * p.beatsPerBar * 60) / p.bpm;
}

/** Ampleur (s) du tempo qui avance et se retient, sur quatre mesures. */
const RUBATO = 0.022;

/** Instant (s) d'une position écrite : balancement des croches, puis respiration du tempo. */
export function beatTime(p: MenuPiece, beat: number): number {
  const whole = Math.floor(beat + 1e-9);
  const f = beat - whole;
  const mid = 0.5 + p.swing;
  const swung = whole + (f < 0.5 ? f * 2 * mid : mid + (f - 0.5) * 2 * (1 - mid));
  return (swung * 60) / p.bpm - RUBATO * Math.sin((2 * Math.PI * swung) / (4 * p.beatsPerBar));
}

export function noteTime(p: MenuPiece, n: MenuNote): number {
  return Math.max(0, beatTime(p, n.beat) + n.shift);
}
