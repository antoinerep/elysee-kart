/**
 * Berlin — « Spree Express ». Ré dorien, 134 BPM, électro-techno festive façon synthpop 80s :
 * kick 4/4 + clap sur 2 et 4, basse synthé pulsée en doubles croches entre les kicks, arpège « pulse »
 * scintillant en contre-chant (une octave au-dessus du lead), stabs d'accord à contretemps,
 * lead synthé à la mélodie courte et répétitive (le refrain se chante dans le U-Bahn).
 * Pont (C) : demi-tempo au kick, nappe tenue, le lead joue au robot (notes répétées).
 * Boucle A-B-A-C-B : 40 mesures ≈ 71,6 s.
 */
import type { DrumBar, ThemeDef } from '../themes';
import { DRUMS_16, METER_4_4, SCALES } from './common';

/** Batteries techno (16 pas). */
const TECHNO = {
  intro: { kick: 'X...x...x...x...', snare: '................', hat: '..x...x...x...x.' },
  verse: { kick: 'X...X...X...X...', snare: '....X.......X...', hat: '..x...x...x...x.' },
  chorus: { kick: 'X...X...X...X...', snare: '....X.......X..x', hat: 'x.X.x.X.x.X.x.X.' },
  bridge: { kick: 'X.......X.......', snare: '....x.......x...', hat: '..x...x...x...x.' },
  fill: { kick: 'X...X...X...X...', snare: '....X...x.x.xxxx', hat: '..x...x.........' },
} satisfies Record<string, DrumBar>;

/** Arpège montant/descendant en croches sur l'accord de chaque mesure (fondamentale, tierce, quinte, octave). */
function arp(chords: readonly number[]): string {
  return chords.map((c) => [c, c + 2, c + 4, c + 7, c + 2, c + 4, c + 7, c + 4].join(' ')).join(' | ');
}

const INTRO_CHORDS = [0, 0] as const;
const VERSE_CHORDS = [0, 0, 6, 6, 3, 3, 4, 4] as const;
const CHORUS_CHORDS = [3, 6, 2, 4, 3, 6, 4, 0] as const;

export const BERLIN: ThemeDef = {
  id: 'berlin',
  title: 'Spree Express',
  mood: 'Techno-synthpop de club berlinois, bon enfant : kick 4/4, basse pulsée, arpèges et clap',
  bpm: 134,
  root: 50,
  scale: SCALES.dorian,
  meter: METER_4_4,
  instruments: { lead: 'synth', counter: 'pulse', comp: 'square', bass: 'synthbass' },
  octaves: { lead: 12, counter: 24, comp: 12 },
  sections: [
    {
      name: 'intro',
      role: 'intro',
      chords: INTRO_CHORDS,
      counter: arp(INTRO_CHORDS),
      bass: '..R-..R-..R-..R-',
      comp: '................',
      drums: TECHNO.intro,
      fill: TECHNO.fill,
    },
    {
      name: 'A',
      role: 'verse',
      chords: VERSE_CHORDS,
      melody:
        '4 _ 4 7 _ 4 2 _ | 4 _ . 2 4 _ . . | 6 _ 6 8 _ 6 4 _ | 6 _ . 4 3 _ . . | ' +
        '3 _ 3 5 _ 7 _ 5 | 7 _ 5 3 _ 2 _ . | 4 _ 6 8 _ 6 4 _ | 1 _ _ _ . . . .',
      counter: arp(VERSE_CHORDS),
      bass: '.RR..RR..RR..RO.',
      comp: '..x...x...x...x.',
      drums: TECHNO.verse,
      fill: TECHNO.fill,
    },
    {
      name: 'B',
      role: 'chorus',
      chords: CHORUS_CHORDS,
      melody:
        '7 _ 7 _ 9 _ 7 5 | 6 _ . 6 8 _ 10 _ | 9 _ 9 _ 11 _ 9 7 | 8 _ _ _ 6 _ 4 _ | ' +
        '7 _ 7 _ 9 _ 7 5 | 6 _ . 6 8 _ 10 _ | 11 _ 10 _ 8 _ 6 _ | 7 _ _ _ . . 4 _',
      counter: arp(CHORUS_CHORDS),
      bass: '.RRR.RRR.RRR.ROR',
      comp: '..X..x..X..x.x..',
      drums: TECHNO.chorus,
      fill: TECHNO.fill,
    },
    {
      name: 'C',
      role: 'bridge',
      chords: [2, 2, 6, 6, 3, 3, 4, 4],
      melody:
        '9 _ _ _ 7 _ _ _ | 4 _ 6 _ 7 _ . . | 8 _ _ _ 6 _ _ _ | 4 _ 6 _ 8 _ . . | ' +
        '7 _ _ _ 5 _ _ _ | 3 _ 5 _ 7 _ . . | 8 _ 8 _ 8 _ 8 8 | 11 _ _ _ 10 _ 8 _',
      counter:
        '4 _ _ _ _ _ _ _ | 2 _ _ _ _ _ _ _ | 8 _ _ _ _ _ _ _ | 6 _ _ _ _ _ _ _ | ' +
        '5 _ _ _ _ _ _ _ | 3 _ _ _ _ _ _ _ | 6 _ _ _ _ _ _ _ | 4 _ _ _ 6 _ 8 _',
      bass: 'R---..R.F---..F.',
      comp: 'x-------x-------',
      drums: TECHNO.bridge,
      fill: DRUMS_16.fill,
    },
  ],
  form: ['intro', 'A', 'B', 'A', 'C', 'B'],
  loopFrom: 1,
  finale: 'B',
  swing: 0,
  drone: false,
  tremolo: { rate: 6, depth: 0 },
  mix: { lead: 0.8, counter: 0.32, comp: 0.3, bass: 0.95, drums: 0.85 },
};
