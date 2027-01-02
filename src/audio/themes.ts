/**
 * Bande-son d'Élysée Kart : types, registre et « compilateur » des partitions.
 * Les partitions elles-mêmes (données lisibles) sont dans `src/audio/score/*.ts` :
 * un fichier par ville + les jingles. La musique du menu a son propre lecteur (`menu/MenuMusic.ts`, `score/menu.ts`).
 *
 * ── Notation ──────────────────────────────────────────────────────────────────
 * Mélodie / contre-chant : jetons séparés par des espaces ; un jeton = `meter.unit` pas.
 *  - entier : degré de la gamme du thème (0 = tonique, 7 = octave pour une gamme à 7 notes, négatif autorisé)
 *    suivi de `b` ou `#` : note altérée d'un demi-ton (note bleue, note de passage)
 *  - `_`    : prolonge la note précédente d'un jeton
 *  - `.`    : silence
 *  - `|`    : barre de mesure (ignorée, aide à la lecture)
 * Accords : un degré par mesure (triade diatonique construite sur la gamme du thème).
 * Basse (un caractère par pas, motif répété à chaque mesure) :
 *  R fondamentale · T tierce · F quinte · O octave · L quinte grave · `-` tenue · `.` silence
 * Accompagnement (« comp », stabs d'accord tierce + quinte) : `x` coup, `X` accent, `-` tenue, `.` silence.
 * Batterie (un caractère par pas) : `x` coup, `X` accent, `.` silence.
 *
 * Forme : liste ordonnée de sections ; la boucle reprend à `form[loopFrom]` (l'intro ne joue qu'une fois).
 * Dernier tour : saut au début de la section `finale` (refrain), tempo +8 %, transposition +1 demi-ton ;
 * un thème peut aller plus loin (`finalLap` : tempo, batterie, écho ou doublure de la mélodie).
 *
 * Toutes les mélodies sont originales.
 */
import { degreeToMidi } from './audioMath';
import { BANQUET } from './score/banquet';
import { BERLIN } from './score/berlin';
import { BRADERIE } from './score/braderie';
import { CAMPAIGN } from './score/campaign';
import { CHAMBRE } from './score/chambre';
import { MUSEE } from './score/musee';
import { STADE } from './score/stade';
import { SAINTEFOY } from './score/saintefoy';
import { SAINTQUENTIN } from './score/saintquentin';
import { BURLE } from './score/burle';
import { CONCERT } from './score/concert';
import { CONSCRITS } from './score/conscrits';
import { ECOLE } from './score/ecole';
import { HAFENFEST } from './score/hafenfest';
import { HAMBURG } from './score/hamburg';
import { JINGLES } from './score/jingles';
import { LILLE } from './score/lille';
import { LYON } from './score/lyon';
import { MONISTROL } from './score/monistrol';
import { ACQUA } from './score/acqua';
import { VERNISSAGE } from './score/vernissage';
import { OLDTIMER } from './score/oldtimer';
export { METER_12_8, METER_3_4, METER_4_4, SCALES } from './score/common';
import { PARIS } from './score/paris';
import { ROME } from './score/rome';

/** Thèmes du séquenceur (courses). */
export type ScoreId = 'campaign' | 'lyon' | 'hamburg' | 'monistrol' | 'lille' | 'paris' | 'rome' | 'berlin' | 'banquet' | 'chambre' | 'musee' | 'stade' | 'saintquentin' | 'saintefoy' | 'braderie' | 'hafenfest' | 'conscrits' | 'burle' | 'concert' | 'ecole' | 'oldtimer' | 'vernissage' | 'acqua';
/** Tout ce que `playMusic` sait lancer : un thème de course, ou la musique du menu. */
export type ThemeId = ScoreId | 'menu';
export type JingleId = 'start' | 'victory' | 'finish' | 'podium' | 'immunite';

export type InstrumentId =
  | 'square'
  | 'pulse'
  | 'triangle'
  | 'saw'
  | 'accordion'
  | 'mandolin'
  | 'barrel'
  | 'hurdy'
  | 'bell'
  | 'flute'
  | 'brass'
  | 'cabrette'
  | 'synth'
  | 'tuba'
  | 'synthbass'
  | 'guitar'
  | 'clarinet'
  | 'musicbox'
  | 'xylo'
  | 'toypiano'
  | 'roundbass'
  | 'cornet'
  | 'trombone'
  | 'choir'
  | 'metallo'
  | 'recorder'
  | 'schoolbell'
  | 'upright'
  | 'piano'
  | 'muted'
  | 'drone';

export type Part = 'lead' | 'counter' | 'comp' | 'bass' | 'drone' | 'kick' | 'snare' | 'hat' | 'crash';
export type DrumPart = 'kick' | 'snare' | 'hat' | 'crash';
/** Timbre des percussions : batterie d'arcade (défaut), tambours jouets (mats et doux), batterie de rue (grosse caisse, tambour, cymbales à main),
 * cour d'école (`snare` = claquements de mains, `hat` = claves) ou balais de jazz (`snare` = balai frotté, `hat` = cymbale ride). */
export type DrumKit = 'arcade' | 'toy' | 'street' | 'school' | 'brushes';

export interface Meter {
  /** Pas (doubles croches en binaire, croches en 12/8) par mesure. */
  stepsPerBar: 12 | 16;
  /** Pas par temps (le BPM compte des temps). */
  stepsPerBeat: 3 | 4;
  /** Pas par jeton de mélodie. */
  unit: 1 | 2;
}


export interface DrumBar {
  kick: string;
  snare: string;
  hat: string;
}

export interface SectionDef {
  name: string;
  role: 'intro' | 'verse' | 'chorus' | 'bridge';
  /** Degré de l'accord, une valeur par mesure (le nombre de mesures de la section). */
  chords: readonly number[];
  /** Instruments propres à la section (défaut : ceux du thème). */
  instruments?: Partial<ThemeDef['instruments']>;
  /** Mélodie (absente = la mélodie se tait). */
  melody?: string;
  /** Contre-chant (optionnel). */
  counter?: string;
  bass: string;
  /** Basse écrite note à note (même notation que la mélodie, 0 = tonique deux octaves plus bas) ; remplace le motif `bass`. */
  walk?: string;
  comp: string;
  drums: DrumBar;
  /** Batterie de la dernière mesure de la section (roulement de transition). */
  fill?: DrumBar;
}

export interface ThemeDef {
  id: ScoreId;
  title: string;
  /** Ambiance / couleur locale (documentation). */
  mood: string;
  bpm: number;
  /** Tonique (MIDI). */
  root: number;
  scale: readonly number[];
  meter: Meter;
  instruments: { lead: InstrumentId; counter: InstrumentId; comp: InstrumentId; bass: InstrumentId };
  /** Décalages d'octave (demi-tons) par rapport à la tonique. Basse : toujours une octave sous la tonique. */
  octaves: { lead: number; counter: number; comp: number };
  sections: readonly SectionDef[];
  form: readonly string[];
  /** Index dans `form` où reprend la boucle. */
  loopFrom: number;
  /** Section où l'on saute au dernier tour (le refrain). */
  finale: string;
  /** Retard des croches « en l'air » (fraction de pas ; 0 = droit, ~0.6 = ternaire). */
  swing: number;
  /** Bourdon tonique + quinte tenu sur chaque mesure (vielle, cabrette). */
  drone: boolean;
  /** Trémolo du bus mélodie (accordéon, orgue) : fréquence (Hz) et profondeur 0..1. */
  tremolo: { rate: number; depth: number };
  mix: { lead: number; counter: number; comp: number; bass: number; drums: number };
  /** Jeu de percussions (défaut : 'arcade'). */
  kit?: DrumKit;
  /** Accords d'accompagnement : tierce + quinte (défaut) ou couleur swing, tierce + sixte (I, IV) ou septième (les autres). */
  voicing?: 'triad' | 'swing';
  /** Dernier tour propre au thème, en plus de la transposition et du saut à `finale`. */
  finalLap?: {
    /** Multiplicateur de tempo (défaut : FINAL_LAP_TEMPO). */
    tempo: number;
    /** Batterie de toutes les mesures, sauf les roulements. */
    drums: DrumBar;
    /** Instrument qui répète chaque note de la mélodie un jeton plus tard, dans les trous. */
    echo?: InstrumentId;
    /** Instrument qui double la mélodie à l'octave grave. */
    double?: InstrumentId;
  };
}

/** Jingle : quelques mesures jouées une fois, par-dessus (ou à la place de) la musique. */
export interface JingleDef {
  id: JingleId;
  title: string;
  bpm: number;
  root: number;
  scale: readonly number[];
  meter: Meter;
  /** Voix mélodiques (même notation que les mélodies). */
  voices: readonly { instrument: InstrumentId; octave: number; notes: string; velocity: number }[];
  /** Batterie sur toute la durée (une chaîne par instrument, un caractère par pas). */
  drums: { kick?: string; snare?: string; hat?: string; crash?: string };
}


export const THEMES: Readonly<Record<ScoreId, ThemeDef>> = {
  campaign: CAMPAIGN,
  lyon: LYON,
  hamburg: HAMBURG,
  monistrol: MONISTROL,
  lille: LILLE,
  paris: PARIS,
  rome: ROME,
  berlin: BERLIN,
  banquet: BANQUET,
  chambre: CHAMBRE,
  musee: MUSEE,
  stade: STADE,
  saintquentin: SAINTQUENTIN,
  saintefoy: SAINTEFOY,
  braderie: BRADERIE,
  hafenfest: HAFENFEST,
  conscrits: CONSCRITS,
  burle: BURLE,
  concert: CONCERT,
  ecole: ECOLE,
  oldtimer: OLDTIMER,
  vernissage: VERNISSAGE,
  acqua: ACQUA,
};

export { JINGLES };

export const THEME_IDS: readonly ThemeId[] = ['menu', 'campaign', 'lyon', 'hamburg', 'monistrol', 'lille', 'paris', 'rome', 'berlin', 'banquet', 'chambre', 'musee', 'stade', 'saintquentin', 'saintefoy', 'braderie', 'hafenfest', 'conscrits', 'burle', 'concert', 'ecole', 'oldtimer', 'vernissage', 'acqua'];
export function isThemeId(s: string): s is ThemeId {
  return (THEME_IDS as readonly string[]).includes(s);
}

/** Thème associé à un circuit (id de registre, variante comprise : `lille:braderie` ; nom de ville ou nom de circuit). Défaut : circuit d'essai. */
export function themeForTrack(idOrName: string | undefined): ScoreId {
  const s = (idOrName ?? '').toLowerCase();
  for (const fete of ['braderie', 'hafenfest', 'conscrits', 'burle', 'concert', 'ecole', 'oldtimer', 'vernissage', 'acqua'] as const) if (s.endsWith(`:${fete}`)) return fete;
  if (s.includes('saintefoy') || s.includes('sainte-foy') || s === 'les hauteurs') return 'saintefoy'; // toujours avant Lyon (« lès-Lyon »)
  if (s.includes('lyon') || s.includes('deux fleuves')) return 'lyon';
  if (s.includes('musee') || s.includes('musée') || s.includes('lou-vroum')) return 'musee';
  if (s.includes('saintquentin') || s.includes('saint-quentin') || s.includes('rue mulot')) return 'saintquentin';
  if (s === 'stade' || s.startsWith('stade:') || s.includes('grand stade')) return 'stade';
  if (s.includes('chambre')) return 'chambre'; // toujours avant Hambourg (« c-hamb-re »)
  if (s.includes('hamb') || s.includes('hafen') || s.includes('stadtpark')) return 'hamburg';
  if (s.includes('monistrol') || s.includes('bilhard') || s.includes('velay')) return 'monistrol';
  if (s.includes('lille') || s.includes('nord') || s.includes('caventou')) return 'lille';
  if (s.includes('paris') || s.includes('étoile') || s.includes('etoile')) return 'paris';
  if (s.includes('rome') || s.includes('colli')) return 'rome';
  if (s.includes('berlin') || s.includes('spree')) return 'berlin';
  if (s.includes('repas') || s.includes('banquet')) return 'banquet';
  return 'campaign';
}

/* ───────────────────────────── Parsing ───────────────────────────── */

export interface MelodyNote {
  degree: number;
  /** Altération en demi-tons (absente = note de la gamme). */
  alter?: number;
  /** Durée en jetons. */
  len: number;
}

/** Mélodie → tableau indexé par jeton (null = pas de début de note). */
export function parseMelody(src: string): (MelodyNote | null)[] {
  const tokens = src.split(/\s+/).filter((t) => t.length > 0 && t !== '|');
  const out: (MelodyNote | null)[] = [];
  let last: MelodyNote | null = null;
  for (const t of tokens) {
    if (t === '_') {
      if (last) last.len++;
      out.push(null);
    } else if (t === '.') {
      last = null;
      out.push(null);
    } else {
      if (!/^-?\d+[b#]?$/.test(t)) throw new Error(`Jeton de mélodie invalide : « ${t} »`);
      last = { degree: Number.parseInt(t, 10), len: 1 };
      if (t.endsWith('b')) last.alter = -1;
      else if (t.endsWith('#')) last.alter = 1;
      out.push(last);
    }
  }
  return out;
}

/** Nombre de jetons de mélodie attendus pour `bars` mesures. */
export function tokensPerBar(m: Meter): number {
  return m.stepsPerBar / m.unit;
}

/* ───────────────────────────── Compilation ───────────────────────────── */

/** Partition aplatie (calculée une fois par thème) : lecture O(1) et sans allocation pendant le jeu. */
export interface CompiledTheme {
  readonly theme: ThemeDef;
  /** Nombre total de pas de la forme (intro comprise). */
  readonly totalSteps: number;
  /** Premier pas de la boucle (après l'intro). */
  readonly loopStart: number;
  /** Premier pas de la section `finale` (dernier tour). */
  readonly finaleStart: number;
  /** Par mesure : index de section, degré d'accord, dernière mesure de section ? */
  readonly barSection: Int16Array;
  readonly barChord: Int16Array;
  readonly barIsLast: Uint8Array;
  /** Par pas : note MIDI (-1 = rien) et durée en pas. */
  readonly leadMidi: Int16Array;
  readonly leadLen: Int16Array;
  readonly counterMidi: Int16Array;
  readonly counterLen: Int16Array;
  readonly walkMidi: Int16Array;
  readonly walkLen: Int16Array;
}

function fillVoice(
  def: ThemeDef,
  src: string | undefined,
  octave: number,
  bars: number,
  stepOffset: number,
  midi: Int16Array,
  len: Int16Array,
): void {
  if (!src) return;
  const mel = parseMelody(src);
  const tpb = tokensPerBar(def.meter);
  const n = Math.min(mel.length, bars * tpb);
  for (let i = 0; i < n; i++) {
    const note = mel[i];
    if (!note) continue;
    const s = stepOffset + i * def.meter.unit;
    midi[s] = degreeToMidi(def.root, def.scale, note.degree) + (note.alter ?? 0) + octave;
    len[s] = note.len * def.meter.unit;
  }
}

const _compiled = new Map<ScoreId, CompiledTheme>();

export function compileTheme(def: ThemeDef): CompiledTheme {
  const cached = _compiled.get(def.id);
  if (cached && cached.theme === def) return cached;
  const spb = def.meter.stepsPerBar;
  const byName = new Map(def.sections.map((s, i) => [s.name, i] as const));
  let bars = 0;
  for (const name of def.form) {
    const s = def.sections[byName.get(name) ?? -1];
    if (!s) throw new Error(`Thème ${def.id} : section inconnue « ${name} »`);
    bars += s.chords.length;
  }
  const total = bars * spb;
  const barSection = new Int16Array(bars);
  const barChord = new Int16Array(bars);
  const barIsLast = new Uint8Array(bars);
  const leadMidi = new Int16Array(total).fill(-1);
  const leadLen = new Int16Array(total);
  const counterMidi = new Int16Array(total).fill(-1);
  const counterLen = new Int16Array(total);
  const walkMidi = new Int16Array(total).fill(-1);
  const walkLen = new Int16Array(total);
  let bar = 0;
  let loopStart = 0;
  let finaleStart = -1;
  def.form.forEach((name, fi) => {
    const si = byName.get(name) as number;
    const s = def.sections[si];
    if (fi === def.loopFrom) loopStart = bar * spb;
    if (name === def.finale && finaleStart < 0 && fi >= def.loopFrom) finaleStart = bar * spb;
    fillVoice(def, s.melody, def.octaves.lead, s.chords.length, bar * spb, leadMidi, leadLen);
    fillVoice(def, s.counter, def.octaves.counter, s.chords.length, bar * spb, counterMidi, counterLen);
    fillVoice(def, s.walk, -24, s.chords.length, bar * spb, walkMidi, walkLen);
    for (let b = 0; b < s.chords.length; b++) {
      barSection[bar] = si;
      barChord[bar] = s.chords[b];
      barIsLast[bar] = b === s.chords.length - 1 ? 1 : 0;
      bar++;
    }
  });
  const c: CompiledTheme = {
    theme: def,
    totalSteps: total,
    loopStart,
    finaleStart: finaleStart < 0 ? loopStart : finaleStart,
    barSection,
    barChord,
    barIsLast,
    leadMidi,
    leadLen,
    counterMidi,
    counterLen,
    walkMidi,
    walkLen,
  };
  _compiled.set(def.id, c);
  return c;
}

/** Nombre de pas d'une boucle complète (hors intro). */
export function loopSteps(theme: ThemeDef): number {
  const c = compileTheme(theme);
  return c.totalSteps - c.loopStart;
}

/** Durée d'une boucle (s) au tempo nominal. */
export function loopSeconds(theme: ThemeDef): number {
  return (loopSteps(theme) * 60) / (theme.bpm * theme.meter.stepsPerBeat);
}

/** Position suivante dans la forme (reboucle sur `loopStart`). */
export function nextPosition(c: CompiledTheme, pos: number): number {
  const n = pos + 1;
  return n >= c.totalSteps ? c.loopStart : n;
}

/* ───────────────────────────── Rendu pas → notes ───────────────────────────── */

export interface NoteEvent {
  part: Part;
  instrument: InstrumentId;
  midi: number;
  /** Durée en pas. */
  steps: number;
  /** 0..1 (mix inclus). */
  velocity: number;
  /** Décalage de swing en fraction de pas. */
  offset: number;
}

/** Pool d'événements réutilisés (zéro allocation par pas). */
const POOL: NoteEvent[] = Array.from({ length: 16 }, () => ({
  part: 'lead' as Part,
  instrument: 'square' as InstrumentId,
  midi: 0,
  steps: 1,
  velocity: 1,
  offset: 0,
}));

let _k = 0;
let _out: NoteEvent[] = [];
let _offset = 0;
function push(part: Part, instrument: InstrumentId, midi: number, steps: number, velocity: number): void {
  const e = POOL[_k++];
  e.part = part;
  e.instrument = instrument;
  e.midi = midi;
  e.steps = steps;
  e.velocity = velocity;
  e.offset = _offset;
  _out.push(e);
}

/** Longueur d'une note de motif : 1 + nombre de `-` qui suivent dans la mesure. */
function patternLen(p: string, i: number): number {
  let n = 1;
  while (i + n < p.length && p[i + n] === '-') n++;
  return n;
}

/** Ramène `midi` dans l'octave [lo, lo + 12). */
function wrapInto(midi: number, lo: number): number {
  let m = midi;
  while (m < lo) m += 12;
  while (m >= lo + 12) m -= 12;
  return m;
}

/**
 * Notes à déclencher à la position `pos` de la forme (0..totalSteps-1, positions hors bornes ramenées
 * dans la boucle). `transpose` en demi-tons (dernier tour : +1) ; `last` : habillage de dernier tour du thème. Écrit dans `out` (vidé d'abord) des
 * objets du pool interne : à consommer immédiatement.
 */
export function themeStepNotes(theme: ThemeDef, pos: number, out: NoteEvent[], transpose = 0, last = false): NoteEvent[] {
  out.length = 0;
  const c = compileTheme(theme);
  let s = pos;
  if (s < 0 || s >= c.totalSteps) {
    const L = c.totalSteps - c.loopStart;
    s = c.loopStart + ((((s - c.loopStart) % L) + L) % L);
  }
  const spb = theme.meter.stepsPerBar;
  const bar = Math.floor(s / spb);
  const inBar = s - bar * spb;
  const sec = theme.sections[c.barSection[bar]];
  const chord = c.barChord[bar];
  const hot = last ? theme.finalLap : undefined;
  const drums = c.barIsLast[bar] && sec.fill ? sec.fill : (hot?.drums ?? sec.drums);
  const half = theme.meter.unit === 2;
  // Swing : la croche « en l'air » (binaire : pas ≡ 2 mod 4) est retardée ; doubles croches impaires à moitié.
  _offset = half ? (inBar % 4 === 2 ? theme.swing : inBar % 2 === 1 ? theme.swing * 0.5 : 0) : 0;
  _k = 0;
  _out = out;
  const root = theme.root + transpose;
  const ins = theme.instruments;
  const own = sec.instruments;
  const mix = theme.mix;

  if (c.leadMidi[s] >= 0) push('lead', own?.lead ?? ins.lead, c.leadMidi[s] + transpose, c.leadLen[s], mix.lead);
  if (hot?.double && c.leadMidi[s] >= 0) push('counter', hot.double, c.leadMidi[s] + transpose - 12, c.leadLen[s], mix.lead * 0.45);
  const before = s - theme.meter.unit;
  if (hot?.echo && inBar >= theme.meter.unit && c.leadMidi[s] < 0 && c.leadMidi[before] >= 0) {
    push('counter', hot.echo, c.leadMidi[before] + transpose, theme.meter.unit, mix.lead * 0.4);
  }
  if (c.counterMidi[s] >= 0) push('counter', own?.counter ?? ins.counter, c.counterMidi[s] + transpose, c.counterLen[s], mix.counter);

  // Accompagnement : tierce + quinte de l'accord, voicing resserré autour de la tonique + octave comp.
  const cp = sec.comp[inBar];
  if (cp === 'x' || cp === 'X') {
    const lo = root + theme.octaves.comp;
    const len = patternLen(sec.comp, inBar);
    const top = theme.voicing !== 'swing' ? 4 : chord % 7 === 0 || chord % 7 === 3 ? 5 : 6;
    const v = mix.comp * (cp === 'X' ? 1 : 0.75);
    push('comp', own?.comp ?? ins.comp, wrapInto(degreeToMidi(root, theme.scale, chord + 2), lo), len, v);
    push('comp', own?.comp ?? ins.comp, wrapInto(degreeToMidi(root, theme.scale, chord + top), lo), len, v);
  }

  // Basse
  const b = sec.bass[inBar];
  if (sec.walk) {
    if (c.walkMidi[s] >= 0) push('bass', own?.bass ?? ins.bass, c.walkMidi[s] + transpose, c.walkLen[s], mix.bass);
  } else if (b === 'R' || b === 'T' || b === 'F' || b === 'O' || b === 'L') {
    const deg = b === 'T' ? chord + 2 : b === 'F' ? chord + 4 : b === 'L' ? chord - 3 : chord;
    let midi = wrapInto(degreeToMidi(root, theme.scale, deg), root - 12);
    if (b === 'O') midi += 12;
    if (b === 'L' && midi > wrapInto(degreeToMidi(root, theme.scale, chord), root - 12)) midi -= 12;
    push('bass', own?.bass ?? ins.bass, midi, patternLen(sec.bass, inBar), mix.bass);
  }

  // Bourdon (tonique grave + quinte), une fois par mesure, légèrement plus long que la mesure (pas de trou).
  if (theme.drone && inBar === 0) {
    push('drone', 'drone', root - 12, spb + 1, 0.5);
    push('drone', 'drone', root - 5, spb + 1, 0.35);
  }

  // Batterie
  const kk = drums.kick[inBar];
  if (kk === 'x' || kk === 'X') push('kick', 'square', 0, 1, mix.drums * (kk === 'X' ? 1 : 0.8));
  const sn = drums.snare[inBar];
  if (sn === 'x' || sn === 'X') push('snare', 'square', 0, 1, mix.drums * (sn === 'X' ? 1 : 0.6));
  const hh = drums.hat[inBar];
  if (hh === 'x' || hh === 'X') push('hat', 'square', 0, 1, mix.drums * (hh === 'X' ? 0.9 : 0.55));
  // Cymbale au début de chaque refrain.
  if (inBar === 0 && sec.role === 'chorus' && (bar === 0 || c.barSection[bar - 1] !== c.barSection[bar])) {
    push('crash', 'square', 0, 1, mix.drums * 0.8);
  }
  return out;
}

/* ───────────────────────────── Jingles ───────────────────────────── */

/** Note de jingle aplatie (temps en pas depuis le début). */
export interface JingleNote {
  step: number;
  part: Part;
  instrument: InstrumentId;
  midi: number;
  steps: number;
  velocity: number;
}

const _jingles = new Map<JingleId, { notes: JingleNote[]; steps: number }>();

/** Jingle aplati et trié par pas (calculé une fois). */
export function compileJingle(def: JingleDef): { notes: JingleNote[]; steps: number } {
  const hit = _jingles.get(def.id);
  if (hit) return hit;
  const notes: JingleNote[] = [];
  let steps = 0;
  for (const v of def.voices) {
    const mel = parseMelody(v.notes);
    steps = Math.max(steps, mel.length * def.meter.unit);
    mel.forEach((n, i) => {
      if (!n) return;
      notes.push({
        step: i * def.meter.unit,
        part: 'lead',
        instrument: v.instrument,
        midi: degreeToMidi(def.root, def.scale, n.degree) + v.octave,
        steps: n.len * def.meter.unit,
        velocity: v.velocity,
      });
    });
  }
  for (const part of ['kick', 'snare', 'hat', 'crash'] as const) {
    const p = def.drums[part];
    if (!p) continue;
    steps = Math.max(steps, p.length);
    for (let i = 0; i < p.length; i++) {
      if (p[i] === 'x' || p[i] === 'X') notes.push({ step: i, part, instrument: 'square', midi: 0, steps: 1, velocity: p[i] === 'X' ? 1 : 0.7 });
    }
  }
  notes.sort((a, b) => a.step - b.step);
  const r = { notes, steps };
  _jingles.set(def.id, r);
  return r;
}

/** Durée d'un jingle (s). */
export function jingleSeconds(def: JingleDef): number {
  return (compileJingle(def).steps * 60) / (def.bpm * def.meter.stepsPerBeat);
}
