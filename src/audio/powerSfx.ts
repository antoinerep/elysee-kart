/**
 * Sons des pouvoirs de src/items/powers : un geste par personnage, reconnaissable sans regarder (déclic d'appareil photo,
 * cloche à fromage, sifflement de chute, coucou…). 100 % synthétique ; l'impact différé (Pavé, Coucou) est planifié à
 * l'instant exact où il a lieu dans la course. 6 voix au plus par son (SFX_RULES.power).
 */
import { SIG_COUCOU_HIT_AT, SIG_COURBE_DELAY, SIG_JOGGING_COUNT, SIG_JOGGING_GAP, SIG_JOGGING_TIME, SIG_MAISON_ACTIVE_AT, SIG_PAVE_FLIGHT, SIG_REVENU_DROP, SIG_TIERS_SHIELD_TIME } from '../items/itemTuning';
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
  // Courbe qui descend pendant l'attente, puis remonte d'un trait à l'instant du boost.
  hollande(T, at, v) {
    tone(T, at, { wave: 'soft', f0: m2f(72), f1: m2f(55), glide: SIG_COURBE_DELAY - 0.2, env: ENV.whoosh, hold: SIG_COURBE_DELAY - 0.35, peak: SFX_PEAK.item * 0.5 * v, lp: 1400 });
    const up = at + SIG_COURBE_DELAY;
    tone(T, up, { wave: 'soft', f0: m2f(55), f1: m2f(79), glide: 0.3, env: ENV.whoosh, hold: 0.25, peak: SFX_PEAK.item * 0.7 * v, lp: 1800 });
    tone(T, up + 0.32, { wave: 'sine', f0: m2f(84), env: ENV.ding, hold: 0.04, peak: SFX_PEAK.chime * 0.5 * v });
  },
  // Retardateur (deux bips), déclic, puis un souffle qui s'efface : il n'est plus sur la photo.
  poutou(T, at, v) {
    for (let i = 0; i < 2; i++) tone(T, at + i * 0.09, { wave: 'sine', f0: m2f(81), env: ENV.click, hold: 0.02, peak: SFX_PEAK.chime * 0.5 * v });
    noise(T, at + 0.2, { filter: 'bandpass', f0: 1500, q: 2, env: ENV.tick, hold: 0.015, peak: SFX_PEAK.impact * v, lp: 2400 });
    noise(T, at + 0.24, { filter: 'bandpass', f0: 1300, f1: 380, q: 0.9, env: ENV.whoosh, hold: 0.25, peak: SFX_PEAK.whoosh * 0.7 * v, lp: 1900 });
    tone(T, at + 0.26, { wave: 'sine', f0: m2f(76), f1: m2f(88), glide: 0.35, env: ENV.pad, hold: 0.2, peak: SFX_PEAK.item * 0.3 * v });
  },
  // Choc sourd de la maison qui se pose, volets qui claquent, puis la sonnette (deux tons).
  boutin(T, at, v) {
    const land = at + SIG_MAISON_ACTIVE_AT;
    tone(T, land, { wave: 'sine', f0: 120, f1: 52, glide: 0.12, env: ENV.thud, hold: 0.05, peak: SFX_PEAK.impact * v });
    noise(T, land + 0.02, { filter: 'lowpass', f0: 800, f1: 250, q: 0.7, env: ENV.thud, hold: 0.03, peak: SFX_PEAK.impact * 0.5 * v });
    tone(T, land + 0.14, { wave: 'soft', f0: 260, f1: 170, glide: 0.04, env: ENV.thud, hold: 0, peak: SFX_PEAK.impact * 0.5 * v, lp: 1300 });
    tone(T, land + 0.28, { wave: 'soft', f0: m2f(76), env: ENV.ding, hold: 0.06, peak: SFX_PEAK.chime * 0.8 * v });
    tone(T, land + 0.5, { wave: 'soft', f0: m2f(71), env: ENV.ding, hold: 0.1, peak: SFX_PEAK.chime * 0.8 * v });
  },
  // Quatre notes graves, chantées (mélodie originale, sans rapport avec la chanson), et une cloche de troupeau.
  lassalle(T, at, v) {
    ([[50, 0, 0.12], [57, 0.2, 0.08], [54, 0.36, 0.08], [59, 0.52, 0.42]] as const).forEach(([n, t, hold]) =>
      tone(T, at + t, { wave: 'reed', f0: m2f(n), env: ENV.horn, hold, peak: SFX_PEAK.item * 0.65 * v, lp: 1100, vib: [5.5, 5] }),
    );
    tone(T, at + 0.62, { wave: 'toy', f0: m2f(78), env: ENV.ding, hold: 0.02, peak: SFX_PEAK.chime * 0.4 * v });
  },
  // Nappe qui flotte vers le haut, impulsion sourde, deux bips de liaison radio.
  cheminade(T, at, v) {
    tone(T, at, { wave: 'sine', f0: 74, f1: 46, glide: 0.35, env: ENV.gong, hold: 0.1, peak: SFX_PEAK.impact * 0.8 * v });
    tone(T, at + 0.04, { wave: 'sine', f0: m2f(57), f1: m2f(69), glide: 0.8, env: ENV.pad, hold: 0.6, peak: SFX_PEAK.item * 0.45 * v, vib: [4, 7] });
    tone(T, at + 0.04, { wave: 'sine', f0: m2f(64), f1: m2f(76), glide: 0.8, env: ENV.pad, hold: 0.6, peak: SFX_PEAK.item * 0.3 * v, vib: [4.6, 7] });
    for (let i = 0; i < 2; i++) tone(T, at + 0.75 + i * 0.12, { wave: 'sine', f0: m2f(86), env: ENV.click, hold: 0.04, peak: SFX_PEAK.chime * 0.35 * v });
  },
  // Grande éclaboussure, deux coups de rame, petit fifre.
  washington(T, at, v) {
    noise(T, at, { filter: 'lowpass', f0: 500, f1: 1500, q: 0.7, env: ENV.whoosh, hold: 0.2, peak: SFX_PEAK.whoosh * v, lp: 2000 });
    for (let i = 0; i < 2; i++) noise(T, at + 0.5 + i * 0.5, { filter: 'bandpass', f0: 420, f1: 900, q: 1, env: ENV.whoosh, hold: 0.06, peak: SFX_PEAK.whoosh * 0.7 * v, lp: 1600 });
    [74, 78, 81].forEach((n, i) => tone(T, at + 0.12 + i * 0.12, { wave: 'toy', f0: m2f(n), env: ENV.toy, hold: i === 2 ? 0.2 : 0.04, peak: SFX_PEAK.chime * 0.5 * v, lp: 2000 }));
  },
  // Pierre qui se pose, deux battements de cœur, puis une nappe claire : le bouclier est levé.
  royal(T, at, v) {
    noise(T, at, { filter: 'lowpass', f0: 700, f1: 220, q: 0.7, env: ENV.thud, hold: 0.03, peak: SFX_PEAK.impact * 0.5 * v });
    for (let i = 0; i < 2; i++) tone(T, at + 0.12 + i * 0.2, { wave: 'sine', f0: 105, f1: 62, glide: 0.08, env: ENV.thud, hold: 0.02, peak: SFX_PEAK.impact * (0.9 - i * 0.25) * v });
    [62, 69, 74].forEach((n, i) => tone(T, at + 0.3 + i * 0.05, { wave: 'soft', f0: m2f(n), env: ENV.pad, hold: 0.35, peak: SFX_PEAK.item * 0.3 * v, lp: 1700 }));
  },
  // Trois foulées, chacune à l'instant de son boost : semelle sourde et petit souffle qui monte.
  sarkozy(T, at, v) {
    for (let i = 0; i < SIG_JOGGING_COUNT; i++) {
      const t = at + i * (SIG_JOGGING_TIME + SIG_JOGGING_GAP);
      tone(T, t, { wave: 'soft', f0: 190 + i * 25, f1: 85, glide: 0.06, env: ENV.thud, hold: 0.02, peak: SFX_PEAK.impact * 0.75 * v, lp: 1200 });
      noise(T, t + 0.03, { filter: 'bandpass', f0: 420 + i * 130, f1: 1100 + i * 160, q: 1, env: ENV.whoosh, hold: 0.14, peak: SFX_PEAK.whoosh * 0.7 * v, lp: 1900 });
    }
  },
  // Démarrage poussif (trois coups), régime qui monte, coup de trompe grave.
  bayrou(T, at, v) {
    for (let i = 0; i < 3; i++) tone(T, at + i * 0.1, { wave: 'purr', f0: 62 + i * 8, f1: 52, glide: 0.06, env: ENV.thud, hold: 0.03, peak: SFX_PEAK.impact * 0.7 * v, lp: 700 });
    tone(T, at + 0.28, { wave: 'purr', f0: 66, f1: 104, glide: 0.8, env: ENV.whoosh, hold: 0.95, peak: SFX_PEAK.item * 0.75 * v, lp: 800, vib: [17, 40] });
    tone(T, at + 0.34, { wave: 'reed', f0: m2f(50), env: ENV.horn, hold: 0.22, peak: SFX_PEAK.item * 0.5 * v, lp: 1000 });
  },
  // Deux notes tenues (le bouclier), et la troisième à l'instant du boost.
  pecresse(T, at, v) {
    tone(T, at, { wave: 'soft', f0: m2f(67), env: ENV.pad, hold: 0.25, peak: SFX_PEAK.item * 0.5 * v, lp: 1600 });
    tone(T, at + 0.3, { wave: 'soft', f0: m2f(71), env: ENV.pad, hold: 0.3, peak: SFX_PEAK.item * 0.5 * v, lp: 1600 });
    const go = at + SIG_TIERS_SHIELD_TIME;
    tone(T, go, { wave: 'toy', f0: m2f(79), env: ENV.toy, hold: 0.18, peak: SFX_PEAK.chime * 0.8 * v, lp: 2000 });
    noise(T, go, { filter: 'bandpass', f0: 380, f1: 1300, q: 0.9, env: ENV.whoosh, hold: 0.4, peak: SFX_PEAK.whoosh * 0.8 * v, lp: 1900 });
  },
  // Les pièces tombent : quatre tintements ronds et égaux, un accord partagé, puis le souffle.
  hamon(T, at, v) {
    const land = at + SIG_REVENU_DROP;
    for (let i = 0; i < 3; i++) tone(T, land + i * 0.07, { wave: 'sine', f0: m2f(79 + (i % 2) * 5), env: ENV.ding, hold: 0.02, peak: SFX_PEAK.chime * 0.5 * v });
    tone(T, land + 0.2, { wave: 'soft', f0: m2f(60), env: ENV.toy, hold: 0.25, peak: SFX_PEAK.item * 0.4 * v, lp: 1500 });
    tone(T, land + 0.2, { wave: 'soft', f0: m2f(67), env: ENV.toy, hold: 0.25, peak: SFX_PEAK.item * 0.35 * v, lp: 1500 });
    noise(T, land, { filter: 'bandpass', f0: 350, f1: 1100, q: 0.9, env: ENV.whoosh, hold: 0.3, peak: SFX_PEAK.whoosh * 0.7 * v, lp: 1800 });
  },
  // Micro reposé, roulettes qui grincent en tournant, porte qui claque.
  dupontaignan(T, at, v) {
    tone(T, at, { wave: 'soft', f0: 210, f1: 120, glide: 0.04, env: ENV.thud, hold: 0.01, peak: SFX_PEAK.impact * 0.7 * v, lp: 1400 });
    noise(T, at + 0.05, { filter: 'bandpass', f0: 400, f1: 1200, q: 0.9, env: ENV.whoosh, hold: 0.25, peak: SFX_PEAK.whoosh * 0.8 * v, lp: 1900 });
    for (let i = 0; i < 2; i++) tone(T, at + 0.16 + i * 0.17, { wave: 'toy', f0: 520 - i * 90, f1: 380 - i * 60, glide: 0.12, env: ENV.toy, hold: 0.05, peak: SFX_PEAK.chime * 0.35 * v, lp: 1600, vib: [13, 60] });
    tone(T, at + 0.62, { wave: 'sine', f0: 130, f1: 58, glide: 0.08, env: ENV.thud, hold: 0.04, peak: SFX_PEAK.impact * 0.9 * v });
  },
  // Clac de la pédale enfoncée, crans qui défilent, souffle qui monte.
  tondelier(T, at, v) {
    tone(T, at, { wave: 'soft', f0: 170, f1: 70, glide: 0.05, env: ENV.thud, hold: 0.02, peak: SFX_PEAK.impact * 0.9 * v, lp: 1100 });
    for (let i = 0; i < 4; i++) tone(T, at + 0.06 + i * 0.055, { wave: 'toy', f0: m2f(67 + i * 3), env: ENV.click, hold: 0.02, peak: SFX_PEAK.chime * 0.4 * v, lp: 1900 });
    noise(T, at + 0.05, { filter: 'bandpass', f0: 320, f1: 1250, q: 0.9, env: ENV.whoosh, hold: 0.45, peak: SFX_PEAK.whoosh * 0.8 * v, lp: 1900 });
  },
  // Deux notes douces qui descendent (on baisse le gaz), puis un petit souffle qui s'éteint.
  joly(T, at, v) {
    [72, 65].forEach((n, i) => tone(T, at + i * 0.13, { wave: 'sine', f0: m2f(n), env: ENV.ding, hold: 0.05, peak: SFX_PEAK.chime * 0.6 * v }));
    tone(T, at + 0.26, { wave: 'soft', f0: m2f(60), f1: m2f(53), glide: 0.35, env: ENV.pad, hold: 0.3, peak: SFX_PEAK.item * 0.4 * v, lp: 1300 });
    noise(T, at + 0.24, { filter: 'lowpass', f0: 1300, f1: 260, q: 0.7, env: ENV.whoosh, hold: 0.25, peak: SFX_PEAK.whoosh * 0.7 * v, lp: 1500 });
  },
  // Deux bêlements chevrotants, clochettes de troupeau.
  bove(T, at, v) {
    [62, 58].forEach((n, i) => tone(T, at + 0.08 + i * 0.34, { wave: 'reed', f0: m2f(n), f1: m2f(n - 2), glide: 0.25, env: ENV.horn, hold: 0.16, peak: SFX_PEAK.item * 0.55 * v, lp: 1500, vib: [11, 60] }));
    [81, 86, 79, 84].forEach((n, i) => tone(T, at + i * 0.16, { wave: 'toy', f0: m2f(n), env: ENV.ding, hold: 0.02, peak: SFX_PEAK.chime * 0.4 * v }));
  },
  // Sonnette de tricycle (deux coups), tampon, papier qui glisse.
  besancenot(T, at, v) {
    for (let i = 0; i < 2; i++) for (const n of [84, 91]) tone(T, at + i * 0.13, { wave: 'sine', f0: m2f(n), env: ENV.ding, hold: 0.03, peak: SFX_PEAK.chime * 0.45 * v });
    noise(T, at + 0.3, { filter: 'bandpass', f0: 700, f1: 1700, q: 0.9, env: ENV.whoosh, hold: 0.12, peak: SFX_PEAK.whoosh * 0.7 * v, lp: 2000 });
    tone(T, at + 0.55, { wave: 'soft', f0: 190, f1: 90, glide: 0.05, env: ENV.thud, hold: 0.02, peak: SFX_PEAK.impact * 0.8 * v, lp: 1200 });
  },
  // Rouleau d'imprimerie (trois tours), crochet qui s'enclenche, corde qui se tend.
  laguiller(T, at, v) {
    for (let i = 0; i < 3; i++) noise(T, at + i * 0.1, { filter: 'bandpass', f0: 520 + i * 80, q: 1.4, env: ENV.click, hold: 0.04, peak: SFX_PEAK.impact * 0.6 * v, lp: 1500 });
    tone(T, at + 0.32, { wave: 'soft', f0: 320, f1: 180, glide: 0.04, env: ENV.thud, hold: 0.01, peak: SFX_PEAK.impact * 0.8 * v, lp: 1500 });
    tone(T, at + 0.36, { wave: 'soft', f0: m2f(48), f1: m2f(60), glide: 0.4, env: ENV.whoosh, hold: 0.3, peak: SFX_PEAK.item * 0.6 * v, lp: 1300 });
  },
  // Crissement court, puis trois crans d'étincelles de plus en plus hauts.
  cope(T, at, v) {
    noise(T, at, { filter: 'bandpass', f0: 1300, f1: 800, q: 2.2, env: ENV.whoosh, hold: 0.12, peak: SFX_PEAK.whoosh * 0.6 * v, lp: 1900 });
    [67, 72, 79].forEach((n, i) => tone(T, at + 0.12 + i * 0.09, { wave: 'soft', f0: m2f(n), f1: m2f(n + 2), glide: 0.05, env: ENV.toy, hold: 0.04, peak: SFX_PEAK.chime * 0.6 * v, lp: 2000 }));
  },
  // Cocon qui s'ouvre : bulles graves, puis deux battements d'ailes et un accord clair.
  hue(T, at, v) {
    for (let i = 0; i < 3; i++) tone(T, at + i * 0.09, { wave: 'sine', f0: 160 + i * 50, f1: 260 + i * 70, glide: 0.07, env: ENV.thud, hold: 0.02, peak: SFX_PEAK.impact * 0.6 * v });
    for (let i = 0; i < 2; i++) noise(T, at + 0.32 + i * 0.17, { filter: 'lowpass', f0: 380, f1: 900, q: 0.8, env: ENV.whoosh, hold: 0.05, peak: SFX_PEAK.whoosh * 0.8 * v, lp: 1400 });
    [60, 67, 76].forEach((n, i) => tone(T, at + 0.34 + i * 0.06, { wave: 'soft', f0: m2f(n), env: ENV.pad, hold: 0.25, peak: SFX_PEAK.item * 0.35 * v, lp: 1700 }));
  },
  // Plume qui gratte le papier, puis deux notes tenues, posées.
  taubira(T, at, v) {
    for (let i = 0; i < 3; i++) noise(T, at + i * 0.1, { filter: 'bandpass', f0: 1500 - i * 150, q: 1.6, env: ENV.click, hold: 0.05, peak: SFX_PEAK.whoosh * 0.5 * v, lp: 2300 });
    [50, 57, 62].forEach((n) => tone(T, at + 0.3, { wave: 'reed', f0: m2f(n), env: ENV.horn, hold: 0.4, peak: SFX_PEAK.item * 0.3 * v, lp: 1300 }));
    tone(T, at + 0.36, { wave: 'sine', f0: m2f(74), env: ENV.ding, hold: 0.06, peak: SFX_PEAK.chime * 0.5 * v });
  },
  // Flûte de pan : quatre tuyaux soufflés, lents (mélodie originale), et un souffle qui s'étale.
  durif(T, at, v) {
    noise(T, at, { filter: 'lowpass', f0: 500, f1: 1200, q: 0.6, env: ENV.whoosh, hold: 0.5, peak: SFX_PEAK.whoosh * 0.6 * v, lp: 1600 });
    [74, 78, 81, 76].forEach((n, i) => {
      tone(T, at + 0.05 + i * 0.17, { wave: 'sine', f0: m2f(n), env: ENV.pad, hold: i === 3 ? 0.4 : 0.08, peak: SFX_PEAK.item * 0.5 * v, vib: [5, 9] });
      noise(T, at + 0.05 + i * 0.17, { filter: 'bandpass', f0: m2f(n), q: 5, env: ENV.click, hold: 0.05, peak: SFX_PEAK.whoosh * 0.5 * v, lp: 2400 });
    });
  },
  // Corne de chalutier, puis un sifflement de boomerang qui part et revient.
  jmlepen(T, at, v) {
    for (const n of [43, 50]) tone(T, at, { wave: 'reed', f0: m2f(n), env: ENV.horn, hold: 0.3, peak: SFX_PEAK.item * 0.5 * v, lp: 900 });
    for (let i = 0; i < 5; i++) noise(T, at + 0.4 + i * 0.11, { filter: 'bandpass', f0: 600 + 260 * (i < 3 ? i : 4 - i), f1: 900 + 260 * (i < 3 ? i : 4 - i), q: 1.6, env: ENV.click, hold: 0.04, peak: SFX_PEAK.whoosh * 0.7 * v, lp: 2000 });
  },
  // Rire de jouet : quatre « ha » qui descendent, puis un coup de trompe.
  coluche(T, at, v) {
    [76, 74, 72, 69].forEach((n, i) => tone(T, at + i * 0.12, { wave: 'toy', f0: m2f(n), f1: m2f(n - 3), glide: 0.07, env: ENV.toy, hold: 0.03, peak: SFX_PEAK.chime * 0.8 * v, lp: 2000 }));
    tone(T, at + 0.54, { wave: 'reed', f0: m2f(55), f1: m2f(62), glide: 0.08, env: ENV.horn, hold: 0.12, peak: SFX_PEAK.item * 0.55 * v, lp: 1400 });
  },
  // Clochette d'huissier (deux coups), puis deux notes posées qui descendent.
  balladur(T, at, v) {
    for (let i = 0; i < 2; i++) tone(T, at + i * 0.16, { wave: 'sine', f0: m2f(88), env: ENV.ding, hold: 0.03, peak: SFX_PEAK.chime * 0.55 * v });
    [62, 57].forEach((n, i) => tone(T, at + 0.36 + i * 0.2, { wave: 'soft', f0: m2f(n), env: ENV.pad, hold: 0.16, peak: SFX_PEAK.item * 0.55 * v, lp: 1500 }));
  },
  // Deux grands coups d'aile, puis un accord ample qui monte.
  degaulle(T, at, v) {
    for (let i = 0; i < 2; i++) noise(T, at + i * 0.26, { filter: 'lowpass', f0: 320, f1: 1000, q: 0.8, env: ENV.whoosh, hold: 0.09, peak: SFX_PEAK.whoosh * 0.9 * v, lp: 1500 });
    [48, 55, 60, 67].forEach((n, i) => tone(T, at + 0.08 + i * 0.1, { wave: 'reed', f0: m2f(n), env: ENV.horn, hold: 0.5 - i * 0.08, peak: SFX_PEAK.item * 0.28 * v, lp: 1500 }));
  },
  // Trois tapes dans la main, et une petite fanfare de fête.
  chirac(T, at, v) {
    for (let i = 0; i < 3; i++) noise(T, at + i * 0.11, { filter: 'bandpass', f0: 1100, q: 1.2, env: ENV.click, hold: 0.02, peak: SFX_PEAK.impact * 0.7 * v, lp: 2200 });
    [60, 64, 67].forEach((n, i) => tone(T, at + 0.34 + i * 0.09, { wave: 'reed', f0: m2f(n), env: ENV.horn, hold: i === 2 ? 0.22 : 0.04, peak: SFX_PEAK.item * 0.5 * v, lp: 1700 }));
  },
  // Accordéon : trois accords à anches désaccordées, en valse (mélodie originale).
  giscard(T, at, v) {
    [[57, 0.16], [64, 0.07], [69, 0.24]].forEach(([n, hold], i) => {
      for (const cents of [-6, 6]) tone(T, at + i * 0.2, { wave: 'reed', f0: m2f(n + cents / 100), env: ENV.pad, hold, peak: SFX_PEAK.item * 0.34 * v, lp: 1900, vib: [6, 12] });
    });
  },
  // Note grave tenue qui s'élève lentement, puis un éclat de verre très doux.
  mitterrand(T, at, v) {
    tone(T, at, { wave: 'soft', f0: m2f(43), f1: m2f(55), glide: 0.9, env: ENV.pad, hold: 0.8, peak: SFX_PEAK.item * 0.7 * v, lp: 1200 });
    tone(T, at, { wave: 'sine', f0: m2f(50), f1: m2f(62), glide: 0.9, env: ENV.pad, hold: 0.8, peak: SFX_PEAK.item * 0.4 * v });
    [86, 93].forEach((n, i) => tone(T, at + 0.75 + i * 0.09, { wave: 'sine', f0: m2f(n), env: ENV.ding, hold: 0.03, peak: SFX_PEAK.chime * 0.35 * v }));
  },
  // Barrière qui claque, tiroir-caisse (deux clochettes), puis des pièces qui tombent.
  trump(T, at, v) {
    tone(T, at, { wave: 'soft', f0: 190, f1: 110, glide: 0.05, env: ENV.thud, hold: 0.02, peak: SFX_PEAK.impact * 0.8 * v, lp: 1200 });
    [91, 96].forEach((n, i) => tone(T, at + 0.14 + i * 0.08, { wave: 'sine', f0: m2f(n), env: ENV.ding, hold: 0.05, peak: SFX_PEAK.chime * 0.6 * v }));
    for (let i = 0; i < 3; i++) tone(T, at + 0.42 + i * 0.09, { wave: 'soft', f0: m2f(84 - i * 3), env: ENV.ding, hold: 0.01, peak: SFX_PEAK.chime * 0.45 * v, lp: 2600 });
  },
};
