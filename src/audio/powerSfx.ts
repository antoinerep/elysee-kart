/**
 * Sons des pouvoirs de src/items/powers : un geste par personnage, reconnaissable sans regarder (déclic d'appareil photo,
 * cloche à fromage, sifflement de chute, coucou…). 100 % synthétique ; l'impact différé (Pavé, Coucou) est planifié à
 * l'instant exact où il a lieu dans la course. 6 voix au plus par son (SFX_RULES.power).
 */
import { SIG_COUCOU_HIT_AT, SIG_PAVE_FLIGHT } from '../items/itemTuning';
import { midiToFreq } from './audioMath';
import { noise, SFX_PEAK, tone, type SfxTarget } from './sfx';
import { ENV } from './sfxMath';

export type PowerSound = (T: SfxTarget, at: number, vol: number) => void;

const m2f = midiToFreq;

export const POWER_SOUNDS: Readonly<Record<string, PowerSound>> = {
  // Déclic d'obturateur (clic, clac) puis scintillement de l'éclair.
  bardella(T, at, v) {
    noise(T, at, { filter: 'bandpass', f0: 1700, q: 2, env: ENV.tick, hold: 0.01, peak: SFX_PEAK.impact * v, lp: 2600 });
    noise(T, at + 0.09, { filter: 'bandpass', f0: 1100, q: 2, env: ENV.tick, hold: 0.02, peak: SFX_PEAK.impact * v, lp: 2200 });
    [88, 93, 96].forEach((n, i) => tone(T, at + 0.12 + i * 0.05, { wave: 'sine', f0: m2f(n), env: ENV.ding, hold: 0.04, peak: SFX_PEAK.chime * 0.45 * v }));
  },
  // Déroulé feutré, puis trois notes de cérémonie.
  lisnard(T, at, v) {
    noise(T, at, { filter: 'lowpass', f0: 420, f1: 1300, q: 0.7, env: ENV.whoosh, hold: 0.2, peak: SFX_PEAK.whoosh * 0.8 * v });
    [60, 67, 72].forEach((n, i) => tone(T, at + 0.12 + i * 0.12, { wave: 'reed', f0: m2f(n), env: ENV.horn, hold: i === 2 ? 0.3 : 0.05, peak: SFX_PEAK.item * 0.5 * v, lp: 1700 }));
  },
  // Cloche à fromage qu'on soulève, puis trois « ploc » épais.
  roussel(T, at, v) {
    tone(T, at, { wave: 'soft', f0: m2f(79), env: ENV.gong, hold: 0.05, peak: SFX_PEAK.chime * 0.7 * v });
    tone(T, at, { wave: 'sine', f0: m2f(79) * 2.7, env: ENV.ding, hold: 0, peak: SFX_PEAK.chime * 0.2 * v });
    for (let i = 0; i < 3; i++) tone(T, at + 0.16 + i * 0.13, { wave: 'sine', f0: 300 - i * 45, f1: 105, glide: 0.09, env: ENV.thud, hold: 0.03, peak: SFX_PEAK.impact * 0.75 * v });
  },
  // Sifflement qui descend tout le long de la cloche, puis « boum » de gros livre et feuilles.
  zemmour(T, at, v) {
    const end = at + SIG_PAVE_FLIGHT;
    tone(T, at, { wave: 'sine', f0: 1150, f1: 320, glide: SIG_PAVE_FLIGHT, env: ENV.whoosh, hold: SIG_PAVE_FLIGHT - 0.3, peak: SFX_PEAK.item * 0.5 * v });
    tone(T, end, { wave: 'sine', f0: 130, f1: 48, glide: 0.16, env: ENV.thud, hold: 0.06, peak: SFX_PEAK.impact * 1.1 * v });
    noise(T, end, { filter: 'lowpass', f0: 900, f1: 220, q: 0.7, env: ENV.thud, hold: 0.04, peak: SFX_PEAK.impact * 0.6 * v });
    noise(T, end + 0.12, { filter: 'bandpass', f0: 1400, q: 1.2, env: ENV.whoosh, hold: 0.05, peak: SFX_PEAK.whoosh * 0.3 * v, lp: 2200 });
  },
  // Grand accord de théâtre porté par un souffle.
  villepin(T, at, v) {
    noise(T, at, { filter: 'bandpass', f0: 260, f1: 1100, q: 0.8, env: ENV.whoosh, hold: 0.15, peak: SFX_PEAK.whoosh * 0.7 * v, lp: 1800 });
    tone(T, at, { wave: 'sine', f0: 82, f1: 55, glide: 0.2, env: ENV.gong, hold: 0.05, peak: SFX_PEAK.impact * 0.7 * v });
    [53, 60, 65, 69].forEach((n) => tone(T, at + 0.04, { wave: 'reed', f0: m2f(n), env: ENV.horn, hold: 0.4, peak: SFX_PEAK.item * 0.26 * v, lp: 1500 }));
  },
  // Palettes qui claquent, puis porte-voix sur deux tons.
  arthaud(T, at, v) {
    for (let i = 0; i < 2; i++) tone(T, at + i * 0.1, { wave: 'soft', f0: 210 - i * 40, f1: 120, glide: 0.05, env: ENV.thud, hold: 0, peak: SFX_PEAK.impact * 0.8 * v, lp: 1200 });
    [67, 67, 72].forEach((n, i) => tone(T, at + 0.22 + i * 0.13, { wave: 'reed', f0: m2f(n), env: ENV.horn, hold: i === 2 ? 0.2 : 0.03, peak: SFX_PEAK.item * 0.5 * v, lp: 1400 }));
  },
  // « Coucou » (tierce descendante), hélice, puis choc de la caisse en bois.
  merz(T, at, v) {
    tone(T, at, { wave: 'soft', f0: m2f(79), env: ENV.toy, hold: 0.12, peak: SFX_PEAK.chime * v, lp: 2000 });
    tone(T, at + 0.24, { wave: 'soft', f0: m2f(75), env: ENV.toy, hold: 0.2, peak: SFX_PEAK.chime * v, lp: 2000 });
    tone(T, at + 0.05, { wave: 'purr', f0: 92, f1: 128, glide: 0.9, env: ENV.whoosh, hold: SIG_COUCOU_HIT_AT - 0.3, peak: SFX_PEAK.item * 0.5 * v, lp: 800, vib: [24, 45] });
    tone(T, at + SIG_COUCOU_HIT_AT, { wave: 'soft', f0: 240, f1: 110, glide: 0.06, env: ENV.thud, hold: 0.02, peak: SFX_PEAK.impact * 0.9 * v, lp: 1500 });
  },
};
