/**
 * Voix des pilotes + annonceur — synthèse vocale parodique, 100 % navigateur, aucun fichier externe.
 *
 * Deux moteurs :
 *  (a) Web Speech API (`speechSynthesis`) : voix système (macOS fr-FR / de-DE / en-US) choisie par profil,
 *      `pitch`/`rate` caricaturaux (src/data/voiceLines.ts → VOICE_PROFILES) ;
 *  (b) « babillage » Web Audio (façon jeux à syllabes) : une syllabe par groupe de voyelles du texte,
 *      oscillateur + 2 formants passe-bande, hauteur/timbre par pilote. Utilisé en mode 'babble' ou en repli
 *      quand speechSynthesis est absent.
 *
 * Gestion : file à priorité (annonceur pour le joueur > pilote du joueur > bots proches > bots lointains),
 * une seule voix à la fois, cooldown global (VOICE_GLOBAL_COOLDOWN) et par pilote (VOICE_SPEAKER_COOLDOWN),
 * musique baissée de 10 dB (gain 0,316) pendant une réplique, arrêt en pause. Les sous-titres (`onSubtitle`) sont émis
 * dans tous les modes, y compris 'off' (lisibilité des pouvoirs demandée par le PO).
 *
 * Sans speechSynthesis ni AudioContext (Node/tests) : file, cooldowns et sous-titres fonctionnent, sans son.
 */
import { elideTemplate } from '../i18n/elision';
import type { GameEvent } from '../core/types';
import { CHARACTERS } from '../data/characters';
import {
  ANNOUNCER_ID,
  ANNOUNCER_LINES,
  DEFAULT_VOICE_PROFILE,
  HIT_LABEL_NAMES,
  VOICE_LINES,
  VOICE_PROFILES,
  type AnnouncerKey,
  type BabbleProfile,
  type VoiceKind,
  type VoiceLang,
  type VoiceProfile,
} from '../data/voiceLines';
import { t } from '../i18n';
import { announcementSubtitle, spokenSubtitle } from '../i18n/lines';

/* ───────────────────────────── Réglages ───────────────────────────── */

export type VoiceMode = 'speech' | 'babble' | 'off';
export const VOICE_MODES: readonly VoiceMode[] = ['speech', 'babble', 'off'];
export const VOICE_MODE_LABELS: Readonly<Record<VoiceMode, string>> = {
  speech: 'Synthèse vocale',
  babble: 'Voix cartoon',
  off: 'Sous-titres seuls',
};
/** Clé localStorage du mode de voix (séparée des préférences de volume). */
export const VOICE_PREFS_KEY = 'elysee-kart.voice';
const DEFAULT_MODE: VoiceMode = 'speech';

/** Écart minimal (s) entre deux débuts de réplique (hors annonceur). */
export const VOICE_GLOBAL_COOLDOWN = 2.5;
/** Écart minimal (s) entre deux répliques d'un même pilote. */
export const VOICE_SPEAKER_COOLDOWN = 6;
/** Gain appliqué à la musique pendant une réplique (−10 dB). */
export const VOICE_DUCK_GAIN = 0.316;
/** Distance (m) au joueur sous laquelle un bot est « proche ». */
export const VOICE_NEAR_DISTANCE = 45;
/** Durée de vie d'une réplique en file (s). */
export const VOICE_QUEUE_TTL = 3;
const MAX_QUEUE = 4;
/** Petit blanc après une réplique de l'annonceur (s). */
const ANNOUNCER_GAP = 0.25;

export const VOICE_PRIORITY = { announcer: 4, player: 3, near: 2, far: 1 } as const;

/** Probabilité de parler selon le moment et la proximité (les signatures expliquent le pouvoir : presque toujours). */
const CHANCE: Record<VoiceKind, { player: number; near: number; far: number }> = {
  signature: { player: 1, near: 1, far: 0.3 },
  overtake: { player: 0.6, near: 0.6, far: 0.1 },
  hit: { player: 0.8, near: 0.5, far: 0.1 },
  win: { player: 1, near: 1, far: 1 },
  /** Il se fait toucher (pilotes qui ont des répliques `hurt`) : jamais quand il est loin. */
  hurt: { player: 0.7, near: 0.5, far: 0 },
  /** Feu vert : le joueur s'il a une réplique, sinon un bot proche. */
  start: { player: 1, near: 0.6, far: 0 },
};

/** Cooldowns (s) propres aux annonces. */
const ANNOUNCE_COOLDOWN: Partial<Record<AnnouncerKey, number>> = {
  miniTurbo: 25,
  hitBy: 1.5,
  hitByNoSource: 1.5,
  blocked: 2,
  missed: 3,
  censureIncoming: 5,
};
/** Chance d'annoncer un mini-turbo violet (rare). */
const MINI_TURBO_CHANCE = 0.5;

function storageOrNull(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadVoiceMode(storage: Pick<Storage, 'getItem'> | null = storageOrNull()): VoiceMode {
  try {
    const raw = storage?.getItem(VOICE_PREFS_KEY);
    if (!raw) return DEFAULT_MODE;
    const p = JSON.parse(raw) as { mode?: unknown };
    return VOICE_MODES.includes(p.mode as VoiceMode) ? (p.mode as VoiceMode) : DEFAULT_MODE;
  } catch {
    return DEFAULT_MODE;
  }
}

export function saveVoiceMode(mode: VoiceMode, storage: Pick<Storage, 'setItem'> | null = storageOrNull()): void {
  try {
    storage?.setItem(VOICE_PREFS_KEY, JSON.stringify({ mode }));
  } catch {
    /* non persisté */
  }
}

/* ───────────────────────────── Contrats ───────────────────────────── */

/** Sous-ensemble de SpeechSynthesisVoice. */
export interface VoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
}

/** Sous-ensemble de SpeechSynthesisUtterance. */
export interface UtteranceLike {
  text: string;
  lang: string;
  voice: VoiceLike | null;
  pitch: number;
  rate: number;
  volume: number;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}

/** Sous-ensemble de SpeechSynthesis. */
export interface SpeechSynthesisLike {
  speak(u: UtteranceLike): void;
  cancel(): void;
  getVoices(): VoiceLike[];
  addEventListener?(type: 'voiceschanged', cb: () => void): void;
}

/** Ce que la voix attend du moteur audio (implémenté par AudioEngine). */
export interface VoiceAudioHost {
  readonly context: AudioContext | null;
  readonly isMuted: boolean;
  /** Bus de sortie des voix (suit le volume des effets), null si pas de graphe. */
  voiceOutput(): AudioNode | null;
  /** Baisse la musique de 10 dB (true) / la rétablit (false). */
  duckMusic(on: boolean): void;
  /** `voice` (optionnel) : volume des voix ; à défaut, celui des effets. */
  getVolumes(): { sfx: number; voice?: number };
}

export interface VoiceRacer {
  id: number;
  isPlayer?: boolean;
  rank?: number;
  character: { id: string; name: string };
  kart?: { readonly position: { readonly x: number; readonly y: number; readonly z: number } };
}

export interface VoiceContext {
  playerId: number;
  racers: readonly VoiceRacer[];
}

/** Événement de mini-turbo (relayé depuis les AudioEvent du joueur). */
export interface MiniTurboVoiceEvent {
  type: 'miniturbo';
  level?: number;
}

export type VoiceInputEvent = GameEvent | MiniTurboVoiceEvent | { type: string; level?: number };

export type SubtitleCallback = (
  speakerName: string,
  text: string,
  durationS: number,
  info: { speakerId: string; racerId: number; kind: string; priority: number },
) => void;

export interface VoiceEngineOptions {
  audio?: VoiceAudioHost | null;
  /** Défaut : globalThis.speechSynthesis (null = forcer l'absence). */
  speech?: SpeechSynthesisLike | null;
  /** Défaut : new SpeechSynthesisUtterance(text). */
  makeUtterance?: ((text: string) => UtteranceLike | null) | null;
  /** Aléa injectable (tests). */
  random?: () => number;
  /** Stockage du mode (défaut localStorage ; null = non persisté). */
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  mode?: VoiceMode;
}

/* ───────────────────────────── Fonctions pures ───────────────────────────── */

export function profileFor(speakerId: string): VoiceProfile {
  return VOICE_PROFILES[speakerId] ?? DEFAULT_VOICE_PROFILE;
}

const FEMALE_NAMES = ['amélie', 'amelie', 'audrey', 'aurélie', 'aurelie', 'marie', 'virginie', 'flo', 'sandy', 'shelley', 'grandma', 'anna', 'helena', 'petra', 'samantha', 'karen', 'victoria'];
const MALE_NAMES = ['thomas', 'jacques', 'nicolas', 'daniel', 'eddy', 'reed', 'rocko', 'grandpa', 'yannick', 'markus', 'martin', 'alex', 'fred'];

/**
 * Choisit la voix système la plus adaptée : langue exacte > même langue (préfixe) ; puis nom préféré
 * (`voiceHints`), puis genre ; null si aucune voix de la langue (le navigateur choisira via `utterance.lang`).
 */
export function pickVoice(voices: readonly VoiceLike[], lang: VoiceLang, profile: Pick<VoiceProfile, 'gender' | 'voiceHints'>): VoiceLike | null {
  const prefix = lang.slice(0, 2).toLowerCase();
  const wantLang = lang.toLowerCase();
  const hints = (profile.voiceHints ?? []).map((h) => h.toLowerCase());
  const genderList = profile.gender === 'f' ? FEMALE_NAMES : MALE_NAMES;
  const otherList = profile.gender === 'f' ? MALE_NAMES : FEMALE_NAMES;
  let best: VoiceLike | null = null;
  let bestScore = -Infinity;
  for (const v of voices) {
    const vl = v.lang.replace('_', '-').toLowerCase();
    if (!vl.startsWith(prefix)) continue;
    const name = v.name.toLowerCase();
    let score = vl === wantLang ? 100 : 60;
    const hi = hints.findIndex((h) => name.startsWith(h));
    if (hi >= 0) score += 40 - hi * 5;
    if (genderList.some((g) => name.startsWith(g))) score += 10;
    else if (otherList.some((g) => name.startsWith(g))) score -= 10;
    if (v.localService) score += 2;
    if (score > bestScore) {
      bestScore = score;
      best = v;
    }
  }
  return best;
}

const VOWELS = 'aeiouyàâäéèêëîïôöùûüœæ';

export function isVowel(ch: string): boolean {
  return VOWELS.includes(ch.toLowerCase());
}

/** Nombre de voyelles du texte. */
export function countVowels(text: string): number {
  let n = 0;
  for (const c of text) if (isVowel(c)) n++;
  return n;
}

/** Formants approximatifs (F1, F2) d'une voyelle (Hz). */
function formants(v: string, next: string): [number, number] {
  const c = v.toLowerCase();
  if (c === 'o' && next === 'u') return [320, 800];
  switch (c) {
    case 'a':
    case 'à':
    case 'â':
    case 'ä':
      return [800, 1250];
    case 'é':
    case 'ê':
    case 'ë':
    case 'è':
      return [480, 1850];
    case 'e':
    case 'œ':
      return [450, 1450];
    case 'i':
    case 'î':
    case 'ï':
    case 'y':
      return [300, 2300];
    case 'o':
    case 'ô':
    case 'ö':
      return [500, 900];
    case 'u':
    case 'ù':
    case 'û':
    case 'ü':
      return [300, 1750];
    default:
      return [600, 1500];
  }
}

export interface BabbleSyllable {
  /** Début (s) depuis le début de la réplique. */
  start: number;
  dur: number;
  /** Hauteur de départ (Hz) et facteur de glissando de fin. */
  f0: number;
  glide: number;
  f1: number;
  f2: number;
}

export interface BabblePlan {
  syllables: BabbleSyllable[];
  duration: number;
}

/**
 * Découpe le texte en syllabes de babillage : une syllabe par groupe de voyelles consécutives,
 * pauses sur la ponctuation, « ! » = accent aigu final, « ? » = intonation montante.
 */
export function planBabble(text: string, profile: BabbleProfile, rnd: () => number = Math.random): BabblePlan {
  const syl: BabbleSyllable[] = [];
  const unit = 1 / Math.max(1, profile.sylRate);
  let cursor = 0;
  let prevVowel = false;
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (isVowel(c)) {
      if (prevVowel) continue;
      prevVowel = true;
      const [f1, f2] = formants(c, (chars[i + 1] ?? '').toLowerCase());
      const dur = unit * (0.75 + 0.5 * rnd());
      const f0 = profile.base * (1 + profile.wobble * 0.35 * (rnd() * 2 - 1));
      syl.push({ start: cursor, dur, f0, glide: 1 - 0.06 * rnd(), f1, f2 });
      cursor += dur;
      continue;
    }
    prevVowel = false;
    const last = syl[syl.length - 1];
    if (c === ' ') cursor += 0.02;
    else if (c === ',' || c === ';' || c === ':') cursor += 0.12;
    else if (c === '.' || c === '…') cursor += 0.2;
    else if (c === '!') {
      cursor += 0.18;
      if (last) {
        last.f0 *= 1.2;
        last.glide = 0.85;
      }
    } else if (c === '?') {
      cursor += 0.2;
      if (last) last.glide = 1.35;
    } else cursor += 0.012; // consonne : petit temps d'articulation
  }
  return { syllables: syl, duration: Math.max(0.2, cursor + 0.05) };
}

/** Durée estimée d'une phrase dite par la synthèse vocale (s). */
export function estimateSpeechDuration(text: string, rate: number): number {
  let letters = 0;
  for (const c of text) if (/[\p{L}\p{N}]/u.test(c)) letters++;
  return 0.35 + letters / (14 * Math.max(0.3, rate));
}

/** Texte prononcé (le sous-titre garde le texte original). */
export function toSpokenText(text: string, lang: VoiceLang): string {
  let s = text.replace(/’/g, "'").replace(/…/g, ', ');
  if (lang === 'fr-FR') s = s.replace(/49\.3/g, 'quarante-neuf trois');
  return s;
}

/** Découpe une phrase en segments (pour varier le débit, ex. Mélenchon). */
export function splitSegments(text: string): string[] {
  const parts = text.split(/(?<=[!?.,;:])\s+/).filter((p) => p.trim().length > 0);
  return parts.length ? parts : [text];
}

/** Remplit un gabarit d'annonce ; élision « de Emmanuel » → « d’Emmanuel », majuscule en tête de phrase (« Autsch! Ein … »). */
export function fillAnnouncement(tpl: string, vars: Record<string, string | number>): string {
  return elideTemplate(tpl, vars)
    .replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''))
    .replace(/(^|[.!?] )(\p{Ll})/gu, (_, before: string, first: string) => before + first.toUpperCase());
}

function characterName(id: string): string {
  if (id === ANNOUNCER_ID) return 'Speaker';
  for (const c of CHARACTERS) if (c.id === id) return c.name;
  return id;
}

/* ───────────────────────────── Moteur ───────────────────────────── */

interface QueuedLine {
  speakerId: string;
  speakerName: string;
  racerId: number;
  kind: string;
  text: string;
  /** Texte affiché (défaut : `text`, traduit). */
  subtitle?: string;
  lang: VoiceLang;
  profile: VoiceProfile;
  priority: number;
  expires: number;
}

export interface PlayedLine {
  speakerId: string;
  text: string;
  kind: string;
  priority: number;
  engine: 'speech' | 'babble' | 'none';
  duration: number;
  at: number;
}

/** Lecture d'une question : un peu plus lente que la parole ordinaire. */
const READ_RATE = 0.9;

export class VoiceEngine {
  private modeValue: VoiceMode;
  private readonly audio: VoiceAudioHost | null;
  private readonly speech: SpeechSynthesisLike | null;
  private readonly makeUtterance: ((text: string) => UtteranceLike | null) | null;
  private readonly rnd: () => number;
  private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  private readonly subs: SubtitleCallback[] = [];
  private readonly queue: QueuedLine[] = [];
  private readonly speakerNext = new Map<string, number>();
  private readonly announceNext = new Map<string, number>();
  private readonly lastText = new Map<string, string>();
  private voices: VoiceLike[] = [];
  private readonly voiceCache = new Map<string, VoiceLike | null>();
  private ctx: VoiceContext | null = null;
  private readonly prevRanks = new Map<number, number>();
  /** Pilotes ayant déjà dit leur réplique `versus` dans cette course. */
  private readonly versusSaid = new Set<number>();
  private lastEvent: unknown = null;
  private time = 0;
  private paused = false;
  /** Mode Conjugaison : ni répliques ni annonces en course, sauf l'arrivée du joueur ; `readAloud` reste permis. */
  quiet = false;
  /** Pilote muet pour l'instant (Grosse Valise ou cage en cours : seul l'annonceur la commente, à l'identique pour tous). */
  muted: (racerId: number) => boolean = () => false;
  /** Les voix du système viennent d'arriver (Chrome les donne après le chargement). */
  onVoices: (() => void) | null = null;
  private busyUntil = 0;
  private currentPriority = 0;
  private nextGlobal = 0;
  private ducked = false;
  private token = 0;
  private babbleOsc: OscillatorNode | null = null;
  /** Dernières répliques jouées (debug / tests), 8 max. */
  readonly history: PlayedLine[] = [];

  constructor(opts: VoiceEngineOptions = {}) {
    this.audio = opts.audio ?? null;
    const g = globalThis as unknown as {
      speechSynthesis?: SpeechSynthesisLike;
      SpeechSynthesisUtterance?: new (text: string) => UtteranceLike;
    };
    this.speech = opts.speech !== undefined ? opts.speech : (g.speechSynthesis ?? null);
    const U = g.SpeechSynthesisUtterance;
    this.makeUtterance = opts.makeUtterance !== undefined ? opts.makeUtterance : U ? (t: string) => new U(t) : null;
    this.rnd = opts.random ?? Math.random;
    this.storage = opts.storage !== undefined ? opts.storage : storageOrNull();
    this.modeValue = opts.mode ?? loadVoiceMode(this.storage);
    this.loadVoices();
    try {
      this.speech?.addEventListener?.('voiceschanged', () => {
        this.loadVoices();
        this.onVoices?.();
      });
    } catch {
      /* navigateur sans événement */
    }
  }

  /* ───────── Réglages ───────── */

  get mode(): VoiceMode {
    return this.modeValue;
  }

  setMode(m: VoiceMode, persist = true): void {
    if (!VOICE_MODES.includes(m)) return;
    this.modeValue = m;
    if (persist) saveVoiceMode(m, this.storage);
    if (m === 'off') this.stopCurrent();
  }

  /** true si la synthèse vocale du navigateur est disponible. */
  get speechAvailable(): boolean {
    return !!this.speech && !!this.makeUtterance;
  }

  /** Moteur effectivement utilisé pour la prochaine réplique. */
  get engine(): 'speech' | 'babble' | 'none' {
    if (this.modeValue === 'off' || this.audio?.isMuted) return 'none';
    if (this.modeValue === 'speech' && this.speechAvailable) return 'speech';
    const ctx = this.audio?.context;
    if (ctx && ctx.state === 'running' && this.audio?.voiceOutput()) return 'babble';
    return 'none';
  }

  get speaking(): boolean {
    return this.time < this.busyUntil;
  }

  get queueLength(): number {
    return this.queue.length;
  }

  /** Abonnement aux sous-titres ; renvoie la fonction de désabonnement. */
  onSubtitle(cb: SubtitleCallback): () => void {
    this.subs.push(cb);
    return () => {
      const i = this.subs.indexOf(cb);
      if (i >= 0) this.subs.splice(i, 1);
    };
  }

  /** Contexte de course (noms des pilotes, positions, rangs). À rappeler à chaque nouvelle course. */
  setContext(ctx: VoiceContext | null): void {
    if (ctx !== this.ctx) this.prevRanks.clear();
    this.ctx = ctx;
  }

  /** Pause : coupe la voix en cours et vide la file. */
  setPaused(p: boolean): void {
    if (p === this.paused) return;
    this.paused = p;
    if (p) {
      this.stopCurrent();
      this.queue.length = 0;
    }
  }

  /**
   * Nouvelle course / retour menu : coupe la voix, vide la file, oublie cooldowns et rangs.
   * Le contexte est conservé (remplacé par le prochain `setContext`) ; `clearContext` pour l'oublier aussi.
   */
  reset(clearContext = false): void {
    this.stopCurrent();
    this.queue.length = 0;
    this.speakerNext.clear();
    this.announceNext.clear();
    this.prevRanks.clear();
    this.versusSaid.clear();
    if (clearContext) this.ctx = null;
    this.nextGlobal = 0;
  }

  /** Coupe immédiatement la réplique en cours. */
  stop(): void {
    this.stopCurrent();
  }

  /** Une voix française est installée : condition de la lecture des questions. */
  get canReadFrench(): boolean {
    if (!this.speechAvailable) return false;
    if (this.voices.length === 0) this.loadVoices();
    return this.voices.some((v) => /^fr\b/i.test(v.lang));
  }

  /**
   * Lit un texte français tout de suite, par-dessus toute réplique, sans sous-titre. Réglage à part : indépendant du mode
   * des voix, mais pas du volume ni de la coupure du son. false = rien n'a été dit.
   */
  readAloud(text: string): boolean {
    if (this.paused || this.audio?.isMuted || !this.canReadFrench) return false;
    this.stopCurrent();
    this.queue.length = 0;
    const profile = { ...profileFor(ANNOUNCER_ID), pitch: 1, rate: READ_RATE, rateJitter: undefined };
    const line: QueuedLine = { speakerId: ANNOUNCER_ID, speakerName: '', racerId: -1, kind: 'question', text, lang: 'fr-FR', profile, priority: VOICE_PRIORITY.announcer, expires: Infinity };
    const duration = this.playSpeech(line, ++this.token);
    this.busyUntil = this.time + duration * 1.6 + 0.6;
    this.currentPriority = line.priority;
    if (!this.ducked) {
      this.ducked = true;
      this.audio?.duckMusic(true);
    }
    this.history.push({ speakerId: ANNOUNCER_ID, text, kind: 'question', priority: line.priority, engine: 'speech', duration, at: this.time });
    if (this.history.length > 8) this.history.shift();
    return true;
  }

  /* ───────── Répliques ───────── */

  /**
   * Met en file une réplique d'un pilote (VOICE_LINES[characterId][kind]).
   * Renvoie false si refusée (cooldown du pilote, mode pause, aucune phrase).
   */
  say(characterId: string, kind: VoiceKind, opts: { racerId?: number; priority?: number } = {}): boolean {
    const lines = VOICE_LINES[characterId]?.[kind];
    if (!lines || lines.length === 0) return false;
    const text = this.pickLine(characterId + ':' + kind, lines, VOICE_LINES[characterId].favourite?.[kind]);
    const lang = VOICE_LINES[characterId]?.lang?.[text] ?? profileFor(characterId).lang;
    return this.sayText(characterId, text, { kind, racerId: opts.racerId ?? -1, priority: opts.priority ?? VOICE_PRIORITY.player, lang });
  }

  /** Met en file une phrase libre d'un locuteur (pilote ou annonceur). `subtitle` : texte affiché, si ce n'est pas celui de `text`. */
  sayText(speakerId: string, text: string, opts: { kind?: string; racerId?: number; priority?: number; lang?: VoiceLang; subtitle?: string } = {}): boolean {
    if (this.paused || !text) return false;
    const isAnnouncer = speakerId === ANNOUNCER_ID;
    if (!isAnnouncer && this.time < (this.speakerNext.get(speakerId) ?? 0)) return false;
    // Une seule réplique en attente par locuteur.
    for (const q of this.queue) if (q.speakerId === speakerId && !isAnnouncer) return false;
    const profile = profileFor(speakerId);
    const racerId = opts.racerId ?? -1;
    const name = this.ctx?.racers.find((r) => r.id === racerId)?.character.name ?? characterName(speakerId);
    const line: QueuedLine = {
      speakerId,
      speakerName: name,
      racerId,
      kind: opts.kind ?? 'line',
      text,
      subtitle: opts.subtitle,
      lang: opts.lang ?? profile.lang,
      profile,
      priority: opts.priority ?? VOICE_PRIORITY.player,
      expires: this.time + VOICE_QUEUE_TTL,
    };
    this.queue.push(line);
    // Tri stable : priorité décroissante, puis ordre d'arrivée.
    this.queue.sort((a, b) => b.priority - a.priority);
    if (this.queue.length > MAX_QUEUE) this.queue.length = MAX_QUEUE;
    return this.queue.includes(line);
  }

  /** Annonce (voix neutre) ; `cooldown` par clé (s). */
  announce(key: AnnouncerKey, vars: Record<string, string | number> = {}, cooldown = ANNOUNCE_COOLDOWN[key] ?? 0): boolean {
    if (this.paused) return false;
    if (this.time < (this.announceNext.get(key) ?? 0)) return false;
    const tpl = this.pickLine('announcer:' + key, ANNOUNCER_LINES[key]);
    const ok = this.sayText(ANNOUNCER_ID, fillAnnouncement(tpl, vars), { kind: 'announce:' + key, priority: VOICE_PRIORITY.announcer, lang: 'fr-FR', subtitle: announcementSubtitle(key, tpl, vars) ?? undefined });
    if (ok && cooldown > 0) this.announceNext.set(key, this.time + cooldown);
    return ok;
  }

  /** `favourite` : part des tirages réservée à la première phrase. */
  private pickLine(key: string, lines: readonly string[], favourite?: number): string {
    if (lines.length === 1) return lines[0];
    if (favourite !== undefined) return this.rnd() < favourite ? lines[0] : lines[1 + Math.min(lines.length - 2, Math.floor(this.rnd() * (lines.length - 1)))];
    const last = this.lastText.get(key);
    let i = Math.min(lines.length - 1, Math.floor(this.rnd() * lines.length));
    if (lines[i] === last) i = (i + 1) % lines.length;
    this.lastText.set(key, lines[i]);
    return lines[i];
  }

  /* ───────── Événements de jeu ───────── */

  /**
   * Traduit un événement de jeu en répliques / annonces. `ctx` (optionnel si `setContext` a été appelé)
   * donne les noms et positions. Le même objet événement relayé deux fois n'est traité qu'une fois.
   */
  onEvent(e: VoiceInputEvent, ctx?: VoiceContext): void {
    if (ctx) this.setContext(ctx);
    if (e === this.lastEvent) return;
    this.lastEvent = e;
    if (this.paused) return;
    if (this.quiet && !(e.type === 'finish' && 'racerId' in e && e.racerId === (this.ctx?.playerId ?? 0))) return;
    if (e.type === 'miniturbo') {
      if ((e as MiniTurboVoiceEvent).level === 3 && this.rnd() < MINI_TURBO_CHANCE) this.announce('miniTurbo');
      return;
    }
    if (!('racerId' in e)) return;
    const ge = e as GameEvent;
    const me = this.ctx?.playerId ?? 0;
    const label = ge.label ?? '';
    switch (ge.type) {
      case 'countdown':
        if (/^go/i.test(label)) this.startLine(me);
        break;
      case 'signature':
        this.racerSays(ge.racerId, 'signature');
        break;
      case 'hit': {
        const src = ge.racerId;
        const tgt = ge.targetId ?? -1;
        if (tgt === me) {
          const what = HIT_LABEL_NAMES[label] ?? (label.replace(/\s*!+\s*$/, '') || 'une attaque');
          const who = src !== me ? this.racerName(src) : null;
          if (who) this.announce('hitBy', { what, who });
          else this.announce('hitByNoSource', { what });
          if (src !== me) this.racerSays(src, 'hit');
        } else this.racerSays(src, 'hit');
        // La cible réagit (seulement si elle a des répliques `hurt` : aucun tirage aléatoire sinon).
        if (tgt >= 0 && tgt !== src) {
          const t = this.racer(tgt);
          if (t && VOICE_LINES[t.character.id]?.hurt?.length) this.racerSays(tgt, 'hurt');
        }
        break;
      }
      case 'shieldBlock':
        if (ge.racerId === me) this.announce('blocked', { what: label || 'Bouclier !' });
        else if (ge.targetId === me) this.announce('missed', { who: this.racerName(ge.racerId) ?? 'la cible' });
        break;
      case 'itemUse':
        if (ge.racerId === me) {
          if (/bouclier/i.test(label)) this.announce('shieldOn');
          else if (/coalition/i.test(label)) this.announce('coalition');
          else if (/censure/i.test(label)) this.announce('censureLaunched');
          else if (/langue de bois/i.test(label)) this.announce('langueDeBois');
          else if (/promesse/i.test(label)) this.announce('promesse');
          else if (/triple sondage : en orbite/i.test(label)) this.announce('tripleSondage');
          else if (/référendum/i.test(label)) this.announce('referendum');
          else if (/grève/i.test(label)) this.announce('greve');
          else if (/remaniement/i.test(label)) this.announce('remaniement');
          else if (/remontada/i.test(label)) this.announce('fusee');
          else if (/immunité/i.test(label)) this.announce('etoile');
          else if (/révolution/i.test(label) && ge.count) this.announce('revolution');
        } else if (/censure/i.test(label) && this.rankOf(me) === 1) this.announce('censureIncoming');
        else if (ge.power === 'coupEtat' && ge.targetId === me) this.announce('coupWarn');
        break;
      case 'boost':
        if (ge.racerId === me && /départ/i.test(label)) this.announce('startBoost');
        else if (ge.racerId === me && ge.power === 'valise') this.announce('jackpot');
        break;
      case 'cage':
        if (ge.racerId !== me) break;
        if (ge.count === 2) this.announce('revolutionCage');
        else if (ge.count === 1 && ge.power !== 'revolution') this.announce('cage');
        break;
      case 'coup':
        if (ge.count === 1 && ge.racerId === me) this.announce('coupWon');
        else if (ge.count === 1 && ge.targetId === me) this.announce('coupLost');
        break;
      case 'lap':
        if (ge.racerId === me) {
          if (/dernier|final/i.test(label)) this.announce('finalLap');
          else {
            const m = /(\d+)/.exec(label);
            if (m && Number(m[1]) > 1) this.announce('lap', { n: m[1] });
          }
        }
        break;
      case 'finish': {
        const rank = this.rankOf(ge.racerId);
        if (ge.racerId === me) {
          if (rank === 1) {
            this.announce('win');
            this.racerSays(me, 'win');
          } else if (rank > 0 && rank <= 3) this.announce('podium', { n: rank });
          else if (rank > 0) this.announce('finish', { n: rank });
        } else if (rank === 1) this.racerSays(ge.racerId, 'win');
        break;
      }
      default:
        break;
    }
  }

  private startLine(me: number): void {
    const p = this.racer(me);
    if (p && VOICE_LINES[p.character.id]?.start?.length) {
      this.racerSays(me, 'start');
      return;
    }
    for (const r of this.ctx?.racers ?? [])
      if (r.id !== me && VOICE_LINES[r.character.id]?.start?.length && this.racerSays(r.id, 'start')) return;
  }

  private racer(id: number): VoiceRacer | null {
    const rs = this.ctx?.racers;
    if (!rs) return null;
    const r = rs[id];
    if (r && r.id === id) return r;
    return rs.find((x) => x.id === id) ?? null;
  }

  private racerName(id: number): string | null {
    return this.racer(id)?.character.name ?? null;
  }

  /** Rang courant d'un pilote (0 si inconnu). */
  rankOf(id: number): number {
    return this.racer(id)?.rank ?? 0;
  }

  /** Priorité d'un pilote : joueur > proche > lointain. */
  priorityOf(racerId: number): number {
    const me = this.ctx?.playerId ?? 0;
    if (racerId === me) return VOICE_PRIORITY.player;
    const r = this.racer(racerId);
    const p = this.racer(me);
    if (!r || !p) return VOICE_PRIORITY.far;
    if (r.kart && p.kart) {
      const dx = r.kart.position.x - p.kart.position.x;
      const dz = r.kart.position.z - p.kart.position.z;
      if (dx * dx + dz * dz <= VOICE_NEAR_DISTANCE * VOICE_NEAR_DISTANCE) return VOICE_PRIORITY.near;
    }
    if (r.rank !== undefined && p.rank !== undefined && Math.abs(r.rank - p.rank) <= 1) return VOICE_PRIORITY.near;
    return VOICE_PRIORITY.far;
  }

  private racerSays(racerId: number, kind: VoiceKind): boolean {
    const r = this.racer(racerId);
    if (!r || this.muted(racerId)) return false;
    const pr = this.priorityOf(racerId);
    const ch = CHANCE[kind];
    const chance = pr === VOICE_PRIORITY.player ? ch.player : pr === VOICE_PRIORITY.near ? ch.near : ch.far;
    if (chance < 1 && this.rnd() >= chance) return false;
    return this.say(r.character.id, kind, { racerId, priority: pr });
  }

  /* ───────── Boucle ───────── */

  /** À appeler à chaque frame. Détecte les dépassements (si contexte avec rangs), dépile la file. */
  update(dt: number, ctx?: VoiceContext): void {
    if (ctx) this.setContext(ctx);
    if (this.paused) return;
    this.time += Math.max(0, Math.min(dt, 0.25));
    if (!this.quiet) this.trackOvertakes();
    if (!this.speaking && this.ducked) {
      this.ducked = false;
      this.audio?.duckMusic(false);
    }
    // Purge des répliques périmées
    for (let i = this.queue.length - 1; i >= 0; i--) if (this.queue[i].expires < this.time) this.queue.splice(i, 1);
    if (this.queue.length === 0) return;
    const head = this.queue[0];
    const isAnn = head.priority >= VOICE_PRIORITY.announcer;
    if (this.speaking) {
      // L'annonceur (joueur) peut couper un bot.
      if (isAnn && this.currentPriority <= VOICE_PRIORITY.near) this.stopCurrent();
      else return;
    }
    if (!isAnn && this.time < this.nextGlobal) return;
    this.queue.shift();
    this.play(head);
  }

  /** Répliques entre deux rivaux précis (`versus`) : une fois par course et par sens, à portée du joueur. */
  private trackVersus(racers: readonly VoiceRacer[]): void {
    for (const r of racers) {
      const versus = VOICE_LINES[r.character.id]?.versus;
      if (!versus || r.rank === undefined || this.versusSaid.has(r.id)) continue;
      const before = this.prevRanks.get(r.id);
      if (before === undefined) continue;
      for (const v of racers) {
        const text = versus[v.character.id];
        const vBefore = this.prevRanks.get(v.id);
        if (!text || v.rank === undefined || vBefore === undefined || before <= vBefore || r.rank >= v.rank) continue;
        const priority = Math.max(this.priorityOf(r.id), this.priorityOf(v.id));
        if (priority >= VOICE_PRIORITY.near && this.sayText(r.character.id, text, { kind: 'overtake', racerId: r.id, priority })) this.versusSaid.add(r.id);
      }
    }
  }

  private trackOvertakes(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.trackVersus(ctx.racers);
    const me = ctx.playerId;
    const p = this.racer(me);
    for (const r of ctx.racers) {
      if (r.rank === undefined) continue;
      const prev = this.prevRanks.get(r.id);
      this.prevRanks.set(r.id, r.rank);
      if (prev === undefined || r.rank >= prev) continue;
      if (r.id === me) this.racerSays(me, 'overtake');
      else if (p?.rank !== undefined && r.rank < p.rank && prev >= p.rank) this.racerSays(r.id, 'overtake');
    }
  }

  private play(line: QueuedLine): void {
    const engine = this.engine;
    const tok = ++this.token;
    let duration: number;
    if (engine === 'speech') {
      duration = this.playSpeech(line, tok);
      // Filet de sécurité si `onend` ne vient jamais (bug Chrome connu).
      this.busyUntil = this.time + duration * 1.6 + 0.6;
    } else if (engine === 'babble') {
      duration = this.playBabble(line);
      this.busyUntil = this.time + duration;
    } else {
      duration = estimateSpeechDuration(line.text, line.profile.rate);
      this.busyUntil = this.time + Math.min(duration, 1.2);
    }
    this.currentPriority = line.priority;
    const isAnn = line.speakerId === ANNOUNCER_ID;
    this.nextGlobal = this.time + (isAnn ? Math.min(VOICE_GLOBAL_COOLDOWN, duration + ANNOUNCER_GAP) : VOICE_GLOBAL_COOLDOWN);
    if (!isAnn) this.speakerNext.set(line.speakerId, this.time + VOICE_SPEAKER_COOLDOWN);
    if (engine !== 'none' && !this.ducked) {
      this.ducked = true;
      this.audio?.duckMusic(true);
    }
    this.history.push({ speakerId: line.speakerId, text: line.text, kind: line.kind, priority: line.priority, engine, duration, at: this.time });
    if (this.history.length > 8) this.history.shift();
    const subtitle = line.subtitle ?? spokenSubtitle(line.speakerId, line.text);
    for (const cb of this.subs) {
      try {
        cb(isAnn ? t('hud.speaker') : line.speakerName, subtitle, duration, { speakerId: line.speakerId, racerId: line.racerId, kind: line.kind, priority: line.priority });
      } catch {
        /* un abonné défaillant ne coupe pas la voix */
      }
    }
  }

  private loadVoices(): void {
    try {
      this.voices = this.speech?.getVoices() ?? [];
    } catch {
      this.voices = [];
    }
    this.voiceCache.clear();
  }

  /** Voix système retenue pour un locuteur et une langue (cache, recalculé à `voiceschanged`). */
  voiceFor(speakerId: string, lang: VoiceLang): VoiceLike | null {
    const key = speakerId + '|' + lang;
    if (this.voiceCache.has(key)) return this.voiceCache.get(key) ?? null;
    if (this.voices.length === 0) this.loadVoices();
    const p = profileFor(speakerId);
    // Langue différente de celle du profil (ex. Merkel en français) : on garde le genre, pas les noms.
    const v = pickVoice(this.voices, lang, lang === p.lang ? p : { gender: p.gender });
    if (this.voices.length > 0) this.voiceCache.set(key, v);
    return v;
  }

  private playSpeech(line: QueuedLine, tok: number): number {
    const sp = this.speech;
    const make = this.makeUtterance;
    const p = line.profile;
    if (!sp || !make) return 0;
    const spoken = toSpokenText(line.text, line.lang);
    const segments = p.rateJitter ? splitSegments(spoken) : [spoken];
    const voice = this.voiceFor(line.speakerId, line.lang);
    const vol = Math.max(0, Math.min(1, this.audio ? (this.audio.getVolumes().voice ?? this.audio.getVolumes().sfx) : 1));
    let total = 0;
    let pending = segments.length;
    const done = (): void => {
      if (tok !== this.token) return;
      if (--pending <= 0) this.busyUntil = Math.min(this.busyUntil, this.time);
    };
    try {
      sp.cancel();
      for (const seg of segments) {
        const u = make(seg);
        if (!u) return estimateSpeechDuration(line.text, p.rate);
        const j = p.rateJitter ? p.rateJitter * (this.rnd() * 2 - 1) : 0;
        const rate = clampN(p.rate * (1 + j), 0.3, 3);
        u.lang = line.lang;
        if (voice) u.voice = voice;
        u.pitch = clampN(p.pitch + (p.rateJitter && seg.includes('!') ? 0.15 : 0), 0, 2);
        u.rate = rate;
        u.volume = vol;
        u.onend = done;
        u.onerror = done;
        sp.speak(u);
        total += estimateSpeechDuration(seg, rate);
      }
    } catch {
      /* synthèse indisponible : sous-titre seul */
    }
    return total;
  }

  private playBabble(line: QueuedLine): number {
    const ctx = this.audio?.context;
    const out = this.audio?.voiceOutput();
    const plan = planBabble(line.text, line.profile.babble, this.rnd);
    if (!ctx || !out) return plan.duration;
    try {
      const t0 = ctx.currentTime + 0.03;
      const osc = ctx.createOscillator();
      osc.type = line.profile.babble.wave;
      const bp1 = ctx.createBiquadFilter();
      bp1.type = 'bandpass';
      bp1.Q.value = 5;
      const bp2 = ctx.createBiquadFilter();
      bp2.type = 'bandpass';
      bp2.Q.value = 8;
      const g2 = ctx.createGain();
      g2.gain.value = 0.55;
      const env = ctx.createGain();
      env.gain.value = 0; // pas d'échantillon parasite avant la 1re syllabe (gain par défaut = 1)
      env.gain.setValueAtTime(0, t0);
      osc.connect(bp1).connect(env);
      osc.connect(bp2).connect(g2).connect(env);
      env.connect(out);
      const peak = 0.9;
      for (const s of plan.syllables) {
        const a = t0 + s.start;
        const b = a + s.dur;
        osc.frequency.setValueAtTime(s.f0, a);
        osc.frequency.linearRampToValueAtTime(s.f0 * s.glide, b);
        bp1.frequency.setValueAtTime(s.f1, a);
        bp2.frequency.setValueAtTime(s.f2, a);
        env.gain.setValueAtTime(0, a);
        env.gain.linearRampToValueAtTime(peak, a + Math.min(0.015, s.dur * 0.2));
        env.gain.linearRampToValueAtTime(peak * 0.6, a + s.dur * 0.65);
        env.gain.linearRampToValueAtTime(0, b);
      }
      osc.start(t0);
      osc.stop(t0 + plan.duration + 0.05);
      osc.onended = () => {
        osc.disconnect();
        bp1.disconnect();
        bp2.disconnect();
        g2.disconnect();
        env.disconnect();
        if (this.babbleOsc === osc) this.babbleOsc = null;
      };
      this.babbleOsc = osc;
    } catch {
      /* graphe indisponible */
    }
    return plan.duration;
  }

  private stopCurrent(): void {
    this.token++;
    try {
      this.speech?.cancel();
    } catch {
      /* ignoré */
    }
    if (this.babbleOsc) {
      try {
        this.babbleOsc.stop();
      } catch {
        /* déjà arrêté */
      }
      this.babbleOsc = null;
    }
    this.busyUntil = this.time;
    this.currentPriority = 0;
    if (this.ducked) {
      this.ducked = false;
      this.audio?.duckMusic(false);
    }
  }
}

function clampN(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
