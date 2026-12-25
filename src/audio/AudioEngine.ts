/**
 * Moteur audio d'Élysée Kart — 100 % synthétique (Web Audio), aucun fichier externe.
 *
 * Graphe persistant (créé une seule fois au déblocage, jamais par frame) :
 *   music, sfx, voice, engine ─> master ─> compresseur de bus doux ─> limiteur ─> écrêteur doux (tanh, −0,5 dBFS) ─> sortie
 *   music, sfx, voice ─(envois)─> petite réverbération courte partagée (convolution générée) ─> master
 * Moteur joueur : onde « purr » (6 harmoniques) + sous-octave sinus + vibrato lent → passe-bas plafonné ; + souffle filtré.
 * Drift : bruit doux passe-bande + passe-bas, modulé (grain de pneu) + tonalité qui monte avec le niveau (bleu/orange/violet).
 * Les SFX ponctuels (sfx.ts) créent leurs nœuds et se déconnectent d'eux-mêmes ; garde-fou par effet (SfxGate).
 * Volumes par défaut : Musique 70 %, Effets 80 %, Voix 80 %, Moteur 35 % (la musique domine, le moteur reste discret).
 *
 * Budget de polyphonie (MAX_VOICES = 64 sources) :
 *   15 persistantes (moteur 4, drift 4, vent, roulement 2, toile, 3 bots) + 16 musique + 10 jingles + 23 SFX.
 * Vol plané : voir glideAudio.ts (`attachGlideAudio(game)`).
 * Orchestre de rue (Paris en grève) : voir orchestra/orchestraAudio.ts (`attachOrchestraAudio(game)`).
 *
 * Sans AudioContext (Node, navigateur sans Web Audio) : mode silencieux, toutes les méthodes sont des no-op.
 */
import { TOLL_PAID, TOLL_PARRIED } from '../coins/Toll';
import type { GameEvent, GlideEvent, ItemKind, SurfaceType } from '../core/types';
import {
  BOT_ENGINE_LEVEL,
  DRIFT_LEVEL_GAIN,
  DRIFT_SCRUB_GAIN,
  DRIFT_TONE_GAIN,
  MASTER_TRIM,
  REVERB_SEND,
  DEFAULT_ENGINE_VOLUME,
  DEFAULT_MUSIC_VOLUME,
  DEFAULT_SFX_VOLUME,
  DEFAULT_VOICE_VOLUME,
  MAX_BOT_ENGINES,
  MAX_VOICES,
  VoiceBudget,
  botEngineAttenuation,
  clamp,
  driftBandFrequency,
  engineCutoff,
  engineFrequency,
  engineTargetGain,
  itemFromLabel,
  rumbleParams,
  volumeToGain,
} from './audioMath';
import { BOOST_WIND_BRIGHT, BOOST_WIND_GAIN_MAX, BOOST_WIND_GAIN_MIN } from '../physics/tuning';
import { GLIDE_ENGINE_DUCK, GlideAudio, type GlideKartState } from './glideAudio';
import { Music } from './Music';
import { SilentGate } from './SilentGate';
import { OrchestraAudio, type OrchestraFrame } from './orchestra/orchestraAudio';
import { POWER_SOUNDS } from './powerSfx';
import { COUP_REFUSED, FUSION_REFUSED, FUSION_WAIT, TRAHISON_REFUSED, REVOLUTION_REFUSED, VALISE_ARMED, VALISE_REFUSED } from '../items/itemTuning';
import { SfxPlayer, periodicWave, softNoiseBuffer, type SfxTarget } from './sfx';
import { driftToneFrequency, reverbImpulse, softClipCurve } from './sfxMath';
import { isThemeId, themeForTrack, type JingleId, type ThemeId } from './themes';
import { VOICE_DUCK_GAIN, VoiceEngine, type VoiceEngineOptions } from './Voice';

export interface Vec3Like {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface ListenerState {
  position: Vec3Like;
  /** Direction de visée (caméra), unitaire de préférence. */
  forward: Vec3Like;
}

export interface PlayerAudioState {
  speed: number;
  maxSpeed: number;
  /** 0..1 */
  throttle: number;
  drifting: boolean;
  /** 0 (pas encore de turbo) .. 3 (violet). */
  driftLevel: number;
  airborne: boolean;
  boosting: boolean;
  /** Force ressentie du turbo (0..1, `boostLevel`) : le vent suit. */
  boostLevel?: number;
  onSurface: SurfaceType | string;
  /** Optionnel : true pendant la roulette d'objet (racer.rouletteTime > 0). Front montant = son de boîte. */
  roulette?: boolean;
}

export interface BotEngineState {
  position: Vec3Like;
  speed: number;
  maxSpeed: number;
}

export type AudioEventType =
  | 'miniturbo'
  | 'trick'
  | 'landing'
  | 'wallHit'
  | 'countdownBeep'
  | 'countdownGo'
  | 'menuMove'
  | 'menuSelect'
  | 'itemBox';

export interface AudioEvent {
  type: AudioEventType;
  /** miniturbo : 1..3 ; landing / wallHit : intensité 0..1 (défaut 1). */
  level?: number;
}

/** GameEvent éventuellement enrichi de l'objet (sinon déduit du libellé). */
export type AudioInputEvent = (GameEvent & { item?: ItemKind }) | AudioEvent;

/** Quotas de voix (somme = MAX_VOICES). */
const PERSISTENT_VOICES = 12 + MAX_BOT_ENGINES;
const MUSIC_VOICES = 16;
const JINGLE_VOICES = 10;
const SFX_VOICES = MAX_VOICES - PERSISTENT_VOICES - MUSIC_VOICES - JINGLE_VOICES;
/** Délai (s) entre l'arrivée du joueur et le choix du jingle (laisse le classement se stabiliser). */
const FINISH_JINGLE_DELAY = 0.15;
/** Lissage du pitch moteur (s) : pas de saut brusque. */
const ENGINE_PITCH_TC = 0.12;
/** Fondu d'entrée / sortie du moteur (s). */
const ENGINE_FADE_TC = 0.25;

/** Constante de temps de lissage des paramètres continus (s). */
const SMOOTH = 0.04;
/** Durée max de la roulette sonore si aucun itemGet n'arrive (s). */
const ROULETTE_MAX = 1.5;
/** Distance (m) au-delà de laquelle le pouvoir d'un rival ne s'entend plus. */
const POWER_HEARD_AT = 60;
const ROULETTE_TICK = 0.075;

interface BotVoice {
  osc: OscillatorNode;
  filter: BiquadFilterNode;
  gain: GainNode;
  panner: PannerNode;
  /** Index du bot actuellement assigné (-1 = libre). */
  bot: number;
}

interface Graph {
  ctx: AudioContext;
  master: GainNode;
  musicGain: GainNode;
  sfxGain: GainNode;
  /** Bus des voix (pilotes / annonceur en mode babillage). */
  voiceGain: GainNode;
  engineGain: GainNode;
  // Moteur du joueur : onde « purr » + sous-octave → passe-bas plafonné ; + souffle filtré
  engOsc: OscillatorNode;
  engSub: OscillatorNode;
  engFilter: BiquadFilterNode;
  engNoiseFilter: BiquadFilterNode;
  engNoiseGain: GainNode;
  engOut: GainNode;
  // Drift : grain de pneu (bruit filtré modulé) + tonalité du niveau
  driftBand: BiquadFilterNode;
  driftTone: OscillatorNode;
  driftToneGain: GainNode;
  driftGain: GainNode;
  // Bruits continus
  windFilter: BiquadFilterNode;
  windGain: GainNode;
  rumbleFilter: BiquadFilterNode;
  rumbleGain: GainNode;
  bumpOsc: OscillatorNode;
  bumpDepth: GainNode;
  bumpAmp: GainNode;
  bots: BotVoice[];
  gates: { engine: SilentGate; drift: SilentGate; wind: SilentGate; rumble: SilentGate; bots: SilentGate[] };
  sfx: SfxTarget;
  player: SfxPlayer;
}

type CtxCtor = new () => AudioContext;

function defaultContextFactory(): AudioContext | null {
  const g = globalThis as unknown as { AudioContext?: CtxCtor; webkitAudioContext?: CtxCtor };
  const C = g.AudioContext ?? g.webkitAudioContext;
  if (!C) return null;
  try {
    return new C();
  } catch {
    return null;
  }
}

/** Délai (ms) avant de suspendre un jeu rendu muet : le fondu de sortie d'abord. */
const MUTE_REST_MS = 250;

function setParam(p: AudioParam, v: number, t: number, tc = SMOOTH): void {
  p.setTargetAtTime(v, t, tc);
}

export interface AudioEngineOptions {
  /** Id du racer joueur (défaut 0). */
  playerId?: number;
  /** Fabrique de contexte (tests / injection). Défaut : AudioContext / webkitAudioContext. */
  contextFactory?: () => AudioContext | null;
  /** Options du moteur de voix (tests : speech/storage/random injectés). */
  voice?: Omit<VoiceEngineOptions, 'audio'>;
}

export class AudioEngine {
  private readonly playerId: number;
  private readonly factory: () => AudioContext | null;
  private g: Graph | null = null;
  private musicPlayer: Music | null = null;
  private masterVol = 0.8;
  private musicVol = DEFAULT_MUSIC_VOLUME;
  private sfxVol = DEFAULT_SFX_VOLUME;
  private voiceVol = DEFAULT_VOICE_VOLUME;
  private engineVol = DEFAULT_ENGINE_VOLUME;
  /** true entre le lancement d'un thème de course et la fin (menus / résultats : moteur muet). */
  private raceActive = false;
  /** Niveau cible courant du moteur joueur (diagnostic / tests). */
  private engineTarget = 0;
  /** Compte à rebours avant le jingle d'arrivée (-1 = rien en attente). */
  private finishTimer = -1;
  /** Rang d'arrivée du joueur (0 = pas encore arrivé). */
  private finishRank = 0;
  private lastJingleId: JingleId | null = null;
  /** Feu vert déjà traité pour la course courante. */
  private goDone = false;
  private muted = false;
  private suspended = false;
  private tabHidden = false;
  private pendingTheme: ThemeId | null = null;
  private finalLap = false;
  private surface = '';
  private botList: readonly BotEngineState[] = [];
  private readonly listenerPos = { x: 0, y: 0, z: 0 };
  private readonly nearest: number[] = new Array<number>(MAX_BOT_ENGINES).fill(-1);
  private rouletteActive = false;
  private rouletteStart = 0;
  private rouletteNextTick = 0;
  private rouletteTickCount = 0;
  private prevRouletteFlag = false;
  private unlockListenersInstalled = false;
  private musicDucked = false;
  /** Niveau de drift à la frame précédente (passage de palier → petite note). */
  private prevDriftLevel = 0;
  /**
   * Voix des pilotes + annonceur (src/audio/Voice.ts). Reçoit déjà tous les événements passés à `onEvent`,
   * la pause, le muet et `update` ; le Game doit seulement fournir le contexte de course
   * (`voice.setContext({ playerId, racers })`) et afficher les sous-titres (`voice.onSubtitle`).
   */
  readonly voice: VoiceEngine;
  /** Sons du vol plané (src/audio/glideAudio.ts). */
  readonly glide = new GlideAudio();
  /** Orchestre de rue spatialisé (src/audio/orchestra/), muet sur les circuits qui n'en ont pas. */
  readonly orchestra = new OrchestraAudio();

  constructor(opts: AudioEngineOptions = {}) {
    this.playerId = opts.playerId ?? 0;
    this.factory = opts.contextFactory ?? defaultContextFactory;
    this.voice = new VoiceEngine({ ...opts.voice, audio: this });
  }

  /** true si le contexte existe et tourne (sinon : silencieux). */
  get ready(): boolean {
    return !!this.g && this.g.ctx.state === 'running';
  }

  get context(): AudioContext | null {
    return this.g?.ctx ?? null;
  }

  get theme(): ThemeId | null {
    return this.musicPlayer?.currentTheme ?? this.pendingTheme;
  }

  get isMuted(): boolean {
    return this.muted;
  }

  /** Silence voulu par le jeu (pause, replay, photo) : src/mobile ne doit pas relancer le contexte. */
  get isPaused(): boolean {
    return this.suspended;
  }

  /**
   * À appeler dans un gestionnaire d'interaction utilisateur (keydown/pointerdown/touchend).
   * Crée le contexte au premier appel, le reprend s'il est suspendu (Safari) et joue un
   * buffer silencieux (déblocage iOS/Safari). Idempotent, ne lève jamais.
   */
  unlock(): Promise<void> {
    try {
      if (!this.g) {
        const ctx = this.factory();
        if (!ctx) return Promise.resolve();
        this.build(ctx);
      }
      const g = this.g;
      if (!g) return Promise.resolve();
      const ctx = g.ctx;
      // Buffer silencieux d'un échantillon : nécessaire à Safari pour « ouvrir » la sortie.
      const b = ctx.createBuffer(1, 1, ctx.sampleRate);
      const s = ctx.createBufferSource();
      s.buffer = b;
      s.connect(ctx.destination);
      s.onended = () => s.disconnect();
      s.start(0);
      if (this.resting) this.applyContext(); // muet : rien à faire tourner, le geste qui rétablit le son le relancera
      else if (ctx.state !== 'running') {
        return ctx.resume().then(
          () => undefined,
          () => undefined,
        );
      }
    } catch {
      /* silencieux */
    }
    return Promise.resolve();
  }

  /**
   * Option pratique : installe des écouteurs (pointerdown, keydown, touchend) qui appellent
   * unlock() jusqu'à ce que le contexte tourne, puis se retirent.
   */
  autoUnlock(target: EventTarget | undefined = (globalThis as { window?: EventTarget }).window): void {
    if (!target || this.unlockListenersInstalled) return;
    this.unlockListenersInstalled = true;
    const events = ['pointerdown', 'keydown', 'touchend', 'mousedown'];
    const handler = (): void => {
      void this.unlock().then(() => {
        if (this.ready) {
          for (const e of events) target.removeEventListener(e, handler, true);
          this.unlockListenersInstalled = false;
        }
      });
    };
    for (const e of events) target.addEventListener(e, handler, true);
  }

  /** Suspend / reprend tout le son (pause du jeu). */
  setPaused(paused: boolean): void {
    this.suspended = paused;
    this.applySuspension();
  }

  /**
   * Onglet ou fenêtre masqués : son suspendu, sans toucher à la pause du jeu. `keepRunning` : onglet masqué d'un hôte
   * en ligne, contexte gardé en marche même muet (voir `Game.onVisibility`).
   */
  setHidden(hidden: boolean, keepRunning = false): void {
    if (hidden === this.tabHidden && keepRunning === this.keepRunning) return;
    this.tabHidden = hidden;
    this.keepRunning = keepRunning;
    this.applySuspension();
  }

  private keepRunning = false;

  /** Rien d'audible : le contexte audio n'a pas à tourner. */
  private get resting(): boolean {
    return this.suspended || this.tabHidden || ((this.muted || this.masterVol <= 0) && !this.keepRunning);
  }

  private applySuspension(): void {
    this.voice.setPaused(this.suspended || this.tabHidden);
    this.applyContext();
  }

  private applyContext(): void {
    const quiet = this.resting;
    const ctx = this.g?.ctx;
    if (!ctx) return;
    if (quiet && ctx.state === 'running')
      void ctx.suspend().then(
        () => {
          // réveil demandé pendant la suspension (onglet quitté puis repris aussitôt)
          if (!this.resting && ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
        },
        () => undefined,
      );
    else if (!quiet && ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  }

  /* ───────────────────────────── Volumes ───────────────────────────── */

  setMasterVolume(v: number): void {
    this.masterVol = clamp(v, 0, 1);
    this.applyVolumes();
    this.restIfSilent();
  }

  setMusicVolume(v: number): void {
    this.musicVol = clamp(v, 0, 1);
    this.applyVolumes();
  }

  setSfxVolume(v: number): void {
    this.sfxVol = clamp(v, 0, 1);
    this.applyVolumes();
  }

  /** Volume des voix (pilotes, annonceur, bips de pièces). */
  setVoiceVolume(v: number): void {
    this.voiceVol = clamp(v, 0, 1);
    this.applyVolumes();
  }

  /** Volume des moteurs (joueur + bots). */
  setEngineVolume(v: number): void {
    this.engineVol = clamp(v, 0, 1);
    this.applyVolumes();
  }

  mute(b: boolean): void {
    this.muted = b;
    if (b) this.voice.stop();
    this.applyVolumes();
    this.restIfSilent();
  }

  /** Son coupé : suspend le contexte après le fondu ; rétabli : le relance aussitôt. */
  private restIfSilent(): void {
    if (this.resting) setTimeout(() => this.applyContext(), MUTE_REST_MS);
    else this.applyContext();
  }

  /** Bus de sortie des voix synthétiques (null tant que le contexte n'existe pas). */
  voiceOutput(): AudioNode | null {
    return this.g?.voiceGain ?? null;
  }

  /** Baisse la musique de 10 dB pendant une réplique (true) / la rétablit (false). */
  duckMusic(on: boolean): void {
    if (on === this.musicDucked) return;
    this.musicDucked = on;
    this.applyVolumes();
  }

  get musicIsDucked(): boolean {
    return this.musicDucked;
  }

  getVolumes(): { master: number; music: number; sfx: number; voice: number; engine: number; muted: boolean } {
    return { master: this.masterVol, music: this.musicVol, sfx: this.sfxVol, voice: this.voiceVol, engine: this.engineVol, muted: this.muted };
  }

  /** Niveau cible du moteur joueur à la dernière frame (0 = muet). */
  get engineLevel(): number {
    return this.engineTarget;
  }

  /** true pendant une course (thème de course lancé, pas encore les résultats). */
  get inRace(): boolean {
    return this.raceActive;
  }

  /** Dernier jingle déclenché (diagnostic / tests). */
  get lastJingle(): JingleId | null {
    return this.lastJingleId;
  }

  private applyVolumes(): void {
    const g = this.g;
    if (!g) return;
    const t = g.ctx.currentTime;
    setParam(g.master.gain, this.muted ? 0 : volumeToGain(this.masterVol), t, 0.03);
    setParam(g.musicGain.gain, volumeToGain(this.musicVol) * (this.musicDucked ? VOICE_DUCK_GAIN : 1), t, this.musicDucked ? 0.05 : 0.15);
    setParam(g.sfxGain.gain, volumeToGain(this.sfxVol), t, 0.03);
    setParam(g.voiceGain.gain, volumeToGain(this.voiceVol), t, 0.03);
    setParam(g.engineGain.gain, volumeToGain(this.engineVol), t, 0.05);
  }

  /* ───────────────────────────── Musique ───────────────────────────── */

  /** Lance un thème : id (`'menu'`, `'campaign'`, `'paris'`…) ou id/nom de circuit (« Hafen Grand Prix » → hamburg). */
  playMusic(themeOrTrack: ThemeId | string): void {
    const id = isThemeId(themeOrTrack) ? themeOrTrack : themeForTrack(themeOrTrack);
    // Changement d'écran (course ↔ menu) : la voix oublie la course précédente.
    this.voice.reset();
    this.orchestra.reset();
    this.pendingTheme = id;
    this.finalLap = false;
    this.finishTimer = -1;
    this.finishRank = 0;
    this.raceActive = id !== 'menu';
    this.goDone = false;
    // Thème de course : attend le feu vert (repli automatique si pas de compte à rebours).
    this.musicPlayer?.play(id, this.raceActive);
  }

  /** Coupe le thème (tableau final) ; si le joueur a fini dans le top 3, enchaîne le jingle du podium. */
  stopMusic(): void {
    this.pendingTheme = null;
    this.raceActive = false;
    this.musicPlayer?.stop();
    if (this.finishTimer >= 0) this.resolveFinish();
    if (this.finishRank >= 1 && this.finishRank <= 3) this.jingle('podium', { queue: true });
    this.finishRank = 0;
  }

  /** Joue un jingle (« start », « victory », « finish », « podium »). */
  jingle(id: JingleId, opts: { matchTheme?: boolean; queue?: boolean } = {}): void {
    this.lastJingleId = id;
    this.musicPlayer?.playJingle(id, opts);
  }

  /** Arrivée du joueur : coupe le thème, fanfare de victoire (1er) ou trombone consolateur. */
  private resolveFinish(): void {
    this.finishTimer = -1;
    const rank = this.voice.rankOf(this.playerId) || 8;
    this.finishRank = rank;
    this.musicPlayer?.stop(0.5);
    this.jingle(rank === 1 ? 'victory' : 'finish');
  }

  /** Dernier tour : tempo +8 %. */
  setFinalLap(on: boolean): void {
    this.finalLap = on;
    this.musicPlayer?.setFinalLap(on);
  }

  /* ───────────────────────────── Moteurs ───────────────────────────── */

  /** Moteurs des bots (référence conservée, relue à chaque update : passer un tableau stable). */
  setBotEngines(list: readonly BotEngineState[]): void {
    this.botList = list;
  }

  /**
   * À appeler à chaque frame de rendu. Met à jour moteur, drift, vent, roulement, bots,
   * écouteur 3D, roulette et planifie la musique.
   */
  update(dt: number, listener: ListenerState, player: PlayerAudioState): void {
    this.voice.update(dt);
    this.listenerPos.x = listener.position.x;
    this.listenerPos.y = listener.position.y;
    this.listenerPos.z = listener.position.z;
    // Roulette pilotée par drapeau (optionnel)
    const flag = !!player.roulette;
    if (flag && !this.prevRouletteFlag) this.startRoulette();
    else if (!flag && this.prevRouletteFlag && this.rouletteActive) this.endRoulette(true);
    this.prevRouletteFlag = flag;
    if (this.finishTimer >= 0) {
      this.finishTimer -= dt;
      if (this.finishTimer < 0) this.resolveFinish();
    }
    this.engineTarget = engineTargetGain(player.speed, player.maxSpeed, player.throttle, this.raceActive);
    // Parachute ouvert : moteur en retrait, vent de la toile au premier plan.
    const gliding = this.raceActive && player.airborne && this.glide.isGliding(0);
    if (gliding) this.engineTarget *= GLIDE_ENGINE_DUCK;

    const g = this.g;
    if (!g || g.ctx.state !== 'running') return;
    const ctx = g.ctx;
    const t = ctx.currentTime;
    this.musicPlayer?.update(this.musicVol > 0);

    // ── Moteur du joueur : pitch lissé, plage modérée, filtre plafonné ; fondu à 0 hors course / à l'arrêt.
    const ratio = player.maxSpeed > 0.01 ? clamp(Math.abs(player.speed) / player.maxSpeed, 0, 1.3) : 0;
    const f = engineFrequency(player.speed, player.maxSpeed, player.throttle);
    if (g.gates.engine.drive(this.engineTarget > 0, t)) {
      setParam(g.engOsc.frequency, f, t, ENGINE_PITCH_TC);
      setParam(g.engSub.frequency, f * 0.5, t, ENGINE_PITCH_TC);
      setParam(g.engFilter.frequency, engineCutoff(f, player.throttle, player.boosting), t, ENGINE_PITCH_TC);
      setParam(g.engNoiseFilter.frequency, 160 + f * 2.2, t, ENGINE_PITCH_TC);
      setParam(g.engNoiseGain.gain, 0.05 + 0.08 * clamp(player.throttle, 0, 1), t, 0.1);
      setParam(g.engOut.gain, this.engineTarget, t, ENGINE_FADE_TC);
    }

    // ── Drift : grain de pneu filtré + tonalité qui monte avec le niveau (bleu, orange, violet)
    const drifting = player.drifting && !player.airborne && ratio > 0.15;
    const lv = drifting ? clamp(Math.round(player.driftLevel), 0, 3) : 0;
    if (g.gates.drift.drive(drifting, t)) {
      setParam(g.driftBand.frequency, driftBandFrequency(lv), t, 0.05);
      const tf = driftToneFrequency(lv);
      if (tf > 0) setParam(g.driftTone.frequency, tf, t, 0.03);
      setParam(g.driftToneGain.gain, tf > 0 ? DRIFT_TONE_GAIN : 0, t, 0.04);
      setParam(g.driftGain.gain, drifting ? DRIFT_SCRUB_GAIN * (1 + DRIFT_LEVEL_GAIN * lv) : 0, t, drifting ? 0.05 : 0.07);
    }
    if (drifting && lv > this.prevDriftLevel && lv >= 1) g.player.driftLevel(t + 0.005, lv);
    this.prevDriftLevel = lv;

    // ── Vent en l'air, et en turbo selon sa force
    const push = player.airborne ? 0 : clamp(player.boostLevel ?? 0, 0, 1);
    const wind = gliding ? 0.04 : player.airborne ? 0.08 + 0.14 * Math.min(1, ratio) : player.boosting || push > 0 ? BOOST_WIND_GAIN_MIN + (BOOST_WIND_GAIN_MAX - BOOST_WIND_GAIN_MIN) * push : 0;
    if (g.gates.wind.drive(wind > 0, t)) {
      setParam(g.windGain.gain, wind, t, 0.12);
      setParam(g.windFilter.frequency, 350 + 650 * Math.min(1.3, ratio) + BOOST_WIND_BRIGHT * push, t, 0.1);
    }

    // ── Roulement selon la surface
    const surf = String(player.onSurface);
    const rp = rumbleParams(surf);
    if (surf !== this.surface) {
      this.surface = surf;
      g.rumbleFilter.type = rp.filter;
      setParam(g.rumbleFilter.Q, rp.q, t, 0.05);
      setParam(g.rumbleFilter.frequency, rp.freq, t, 0.05);
      setParam(g.bumpDepth.gain, rp.bumpDepth * 0.5, t, 0.05);
      setParam(g.bumpAmp.gain, 1 - rp.bumpDepth * 0.5, t, 0.05);
    }
    const rumble = player.airborne ? 0 : rp.gain * Math.min(1, ratio * 1.2);
    if (g.gates.rumble.drive(rumble > 0, t)) {
      setParam(g.rumbleGain.gain, rumble, t, 0.06);
      setParam(g.bumpOsc.frequency, Math.max(0.5, Math.abs(player.speed) * rp.bumpPerMps), t, 0.1);
    }

    // ── Écouteur 3D
    this.updateListener(ctx, listener, t);
    // ── Bots proches
    this.updateBots(g, t);
    // ── Vol plané : hors course ou course figée (J1 sans vitesse ni gaz), tout retombe à zéro
    this.glide.update(t, this.listenerPos, this.raceActive && (player.airborne || player.throttle > 0 || Math.abs(player.speed) > 0.1));
    // ── Orchestre de rue : la musique du circuit s'efface devant lui ; il se tait à l'arrivée du joueur (jingles).
    _orch.listener = this.listenerPos;
    _orch.forward = listener.forward;
    _orch.live = this.raceActive && this.finishTimer < 0 && this.finishRank === 0;
    _orch.jingle = !!this.musicPlayer?.jinglePlaying;
    _orch.hold = _orch.jingle && this.lastJingleId === 'start';
    this.musicPlayer?.setBackground(this.orchestra.update(t, _orch));
    // ── Roulette
    this.updateRoulette(g, t);
  }

  private updateListener(ctx: AudioContext, l: ListenerState, t: number): void {
    const L = ctx.listener;
    const p = l.position;
    const fw = l.forward;
    if (L.positionX) {
      L.positionX.setTargetAtTime(p.x, t, 0.02);
      L.positionY.setTargetAtTime(p.y, t, 0.02);
      L.positionZ.setTargetAtTime(p.z, t, 0.02);
      L.forwardX.setTargetAtTime(fw.x, t, 0.02);
      L.forwardY.setTargetAtTime(fw.y, t, 0.02);
      L.forwardZ.setTargetAtTime(fw.z, t, 0.02);
      L.upX.value = 0;
      L.upY.value = 1;
      L.upZ.value = 0;
    } else {
      // Safari ancien : API dépréciée.
      const legacy = L as unknown as {
        setPosition?(x: number, y: number, z: number): void;
        setOrientation?(x: number, y: number, z: number, ux: number, uy: number, uz: number): void;
      };
      legacy.setPosition?.(p.x, p.y, p.z);
      legacy.setOrientation?.(fw.x, fw.y, fw.z, 0, 1, 0);
    }
  }

  private updateBots(g: Graph, t: number): void {
    const list = this.raceActive ? this.botList : NO_BOTS;
    selectNearest(list, this.listenerPos, this.nearest);
    for (let i = 0; i < g.bots.length; i++) {
      const v = g.bots[i];
      const idx = this.nearest[i];
      const dist = idx >= 0 ? Math.sqrt(_dist[i]) : Infinity;
      if (idx < 0 || dist >= 1e9) {
        if (g.gates.bots[i].drive(false, t)) setParam(v.gain.gain, 0, t, 0.1);
        v.bot = -1;
        continue;
      }
      const b = list[idx];
      const moving = Math.abs(b.speed) > 0.5 ? 1 : 0;
      if (!g.gates.bots[i].drive(moving > 0, t)) {
        v.bot = -1;
        continue;
      }
      const jump = v.bot !== idx;
      v.bot = idx;
      const p = b.position;
      if (v.panner.positionX) {
        if (jump) {
          v.panner.positionX.setValueAtTime(p.x, t);
          v.panner.positionY.setValueAtTime(p.y, t);
          v.panner.positionZ.setValueAtTime(p.z, t);
        } else {
          v.panner.positionX.setTargetAtTime(p.x, t, 0.02);
          v.panner.positionY.setTargetAtTime(p.y, t, 0.02);
          v.panner.positionZ.setTargetAtTime(p.z, t, 0.02);
        }
      } else {
        (v.panner as unknown as { setPosition?(x: number, y: number, z: number): void }).setPosition?.(p.x, p.y, p.z);
      }
      // Légère variation de hauteur par voix pour ne pas sonner à l'unisson.
      const f = engineFrequency(b.speed, b.maxSpeed, 0.7) * (1 + 0.03 * (i - 1));
      setParam(v.osc.frequency, f, t, jump ? 0.005 : ENGINE_PITCH_TC);
      setParam(v.filter.frequency, Math.min(f * 4, 700), t);
      // `botList[i]` est le kart i + 1.
      const duck = this.glide.isGliding(idx + 1) ? GLIDE_ENGINE_DUCK : 1;
      setParam(v.gain.gain, BOT_ENGINE_LEVEL * botEngineAttenuation(dist) * moving * duck, t, 0.2);
    }
  }

  /* ───────────────────────────── Événements ───────────────────────────── */

  /** Déclenche les SFX d'un événement de jeu ou d'interface. Ne lève jamais. */
  onEvent(e: AudioInputEvent): void {
    this.voice.onEvent(e);
    // L'état de la roulette est suivi même en mode silencieux.
    if (e.type === 'itemBox') {
      this.startRoulette();
      return;
    }
    if (e.type === 'itemGet' && 'racerId' in e && e.racerId === this.playerId && this.rouletteActive) {
      this.endRoulette(true);
      return;
    }
    // Feu vert : le thème de course (armé) démarre avec l'appel de clairon, dans sa tonalité.
    if (e.type === 'countdownGo' && this.raceActive && this.musicPlayer?.isArmed !== false && !this.goDone) {
      this.goDone = true;
      this.musicPlayer?.go();
      this.jingle('start', { matchTheme: true });
    }
    if (e.type === 'finish' && 'racerId' in e && e.racerId === this.playerId && this.finishRank === 0 && this.finishTimer < 0) {
      this.finishTimer = FINISH_JINGLE_DELAY;
    }
    // Seul le dernier tour du joueur accélère la musique (pas celui d'un bot).
    if (e.type === 'lap' && 'racerId' in e && e.racerId === this.playerId && e.label && /dernier|final/i.test(e.label)) this.setFinalLap(true);

    const g = this.g;
    if (!g || g.ctx.state !== 'running') return;
    const S = g.player;
    const t = g.ctx.currentTime + 0.005;
    const me = this.playerId;
    switch (e.type) {
      case 'miniturbo':
        S.miniturbo(t, e.level ?? 1);
        break;
      case 'trick':
        S.trick(t);
        break;
      case 'landing':
        S.landing(t, e.level ?? 1);
        break;
      case 'wallHit':
        S.wallHit(t, e.level ?? 1);
        break;
      case 'countdownBeep':
        S.countdownBeep(t);
        break;
      case 'countdownGo':
        S.countdownGo(t);
        break;
      case 'menuMove':
        S.menuMove(t);
        break;
      case 'menuSelect':
        S.menuSelect(t);
        break;
      case 'countdown': {
        const go = !!e.label && /go|partez|vert|0/i.test(e.label);
        this.onEvent({ type: go ? 'countdownGo' : 'countdownBeep' });
        break;
      }
      case 'itemGet':
        if (e.racerId === me) S.itemGet(t);
        break;
      case 'itemUse': {
        const item = e.item ?? itemFromLabel(e.label);
        // Objets « de zone » (Censure, Grève, Référendum, Révolution, Coup d'État) et Fusée : entendus par tous.
        const global = item === 'censure' || item === 'greve' || item === 'referendum' || item === 'revolution' || item === 'coupEtat' || item === 'fusee';
        if (e.racerId === me || global) S.item(t, item, e.racerId === me ? 1 : 0.6);
        if (e.racerId === me && item === 'etoile') this.musicPlayer?.playFeature('immunite');
        break;
      }
      case 'hit':
        if (e.targetId === me) S.hitTaken(t);
        else if (e.racerId === me) S.hitGiven(t);
        break;
      case 'shieldBlock':
        if (e.racerId === me) S.shieldBlock(t);
        break;
      case 'signature':
        this.onSignature(S, t, e.racerId, e.power);
        break;
      case 'boost':
        if (e.racerId === me && e.power === 'valise') S.jackpot(t);
        else if (e.racerId === me && e.label !== VALISE_REFUSED && e.label !== VALISE_ARMED && e.label !== REVOLUTION_REFUSED && e.label !== COUP_REFUSED && e.label !== TRAHISON_REFUSED && e.label !== FUSION_REFUSED && e.label !== FUSION_WAIT) S.boost(t);
        break;
      case 'cage':
        if (e.racerId === me && e.count === 2) S.cageWarn(t);
        else if (e.racerId === me) S.cage(t, e.count === 1);
        break;
      case 'coup':
        if (e.count === 1 && (e.racerId === me || e.targetId === me)) S.coup(t, e.racerId === me);
        break;
      case 'toll':
        if (e.racerId === me && e.count !== TOLL_PARRIED) S.toll(t, e.count === TOLL_PAID);
        break;
      case 'conjugaison':
        if (e.conj === 'ok') S.conjOk(t, e.count ?? 1);
        else if (e.conj === 'ko') S.conjKo(t);
        else if (e.conj === 'abstention') S.conjSkip(t);
        break;
      case 'lap':
        if (e.racerId === me) S.lap(t);
        break;
      case 'finish':
        // Jingle d'arrivée géré par resolveFinish() (classement stabilisé).
        break;
    }
  }

  /** Le sien : à plein volume. Celui d'un kart proche (il vise peut-être le joueur) : atténué par la distance. */
  private onSignature(S: SfxPlayer, t: number, racerId: number, power: string | undefined): void {
    const id = power?.startsWith('sig:') ? power.slice(4) : '';
    if (racerId === this.playerId) {
      S.power(t, id);
      return;
    }
    const p = this.botList[racerId - 1]?.position; // `botList[i]` est le kart i + 1
    if (!p || !(id in POWER_SOUNDS)) return;
    const d = Math.hypot(p.x - this.listenerPos.x, p.z - this.listenerPos.z);
    if (d < POWER_HEARD_AT) S.power(t, id, 0.6 * (1 - d / POWER_HEARD_AT));
  }

  /**
   * Pièce ramassée (`loss` = false) ou perdue (true) : ding cristallin court / trois notes descendantes.
   * Suit le volume des effets et le muet ; no-op si l'audio n'est pas débloqué.
   */
  playCoin(loss = false): void {
    const g = this.g;
    if (!g || g.ctx.state !== 'running' || this.muted) return;
    const t = g.ctx.currentTime + 0.005;
    if (loss) g.player.coinLoss(t);
    else g.player.coin(t);
  }

  /** Tempête : annonce d'une rafale, ou jet reçu. Mêmes règles que `playCoin`. */
  playStorm(kind: 'gust' | 'cream' | 'flour'): void {
    const g = this.g;
    if (!g || g.ctx.state !== 'running' || this.muted) return;
    const at = g.ctx.currentTime + 0.005;
    if (kind === 'gust') g.player.gust(at);
    else g.player.splat(at, kind === 'flour');
  }

  /** Karts lus pour les sons du vol (null : débranché) et nombre de joueurs locaux (premiers karts). */
  setGlideSource(karts: (() => readonly GlideKartState[]) | null, locals?: () => number): void {
    this.glide.setSource(karts, locals);
  }

  /** Événement de vol (`Game.onGlide`). L'objet est réutilisé par l'émetteur : rien n'est conservé. */
  onGlide(e: GlideEvent): void {
    const g = this.g;
    if (!g || g.ctx.state !== 'running' || !this.raceActive || this.muted) return;
    this.glide.onEvent(e, g.player, g.ctx.currentTime + 0.005, this.listenerPos);
  }

  /* ───────────────────────────── Roulette ───────────────────────────── */

  private startRoulette(): void {
    if (this.rouletteActive) return;
    this.rouletteActive = true;
    this.rouletteTickCount = 0;
    const g = this.g;
    if (!g || g.ctx.state !== 'running') {
      this.rouletteStart = g ? g.ctx.currentTime : 0;
      this.rouletteNextTick = this.rouletteStart;
      return;
    }
    const t = g.ctx.currentTime + 0.005;
    this.rouletteStart = t;
    this.rouletteNextTick = t + 0.2;
    g.player.boxOpen(t);
  }

  private endRoulette(ding: boolean): void {
    this.rouletteActive = false;
    const g = this.g;
    if (ding && g && g.ctx.state === 'running') g.player.itemGet(g.ctx.currentTime + 0.005);
  }

  private updateRoulette(g: Graph, t: number): void {
    if (!this.rouletteActive) return;
    if (t - this.rouletteStart > ROULETTE_MAX) {
      this.rouletteActive = false;
      return;
    }
    // Planifie les tic-tac de la fenêtre courante.
    while (this.rouletteNextTick < t + 0.1) {
      g.player.rouletteTick(Math.max(t, this.rouletteNextTick), this.rouletteTickCount++);
      this.rouletteNextTick += ROULETTE_TICK;
    }
  }

  /* ───────────────────────────── Construction du graphe ───────────────────────────── */

  private build(ctx: AudioContext): void {
    const musicBudget = new VoiceBudget(MUSIC_VOICES);
    const sfxBudget = new VoiceBudget(SFX_VOICES);

    // ── Bus maître → compresseur de bus doux → limiteur → écrêteur doux (tanh) → sortie.
    // Les DynamicsCompressor de Web Audio ajoutent un gain de compensation automatique : MASTER_TRIM le reprend.
    let tail: AudioNode = ctx.destination;
    if (typeof ctx.createWaveShaper === 'function') {
      const clip = ctx.createWaveShaper();
      clip.curve = softClipCurve() as Float32Array<ArrayBuffer>;
      clip.oversample = '2x';
      clip.connect(tail);
      tail = clip;
    }
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 3;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;
    limiter.connect(tail);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 12;
    comp.ratio.value = 2;
    comp.attack.value = 0.012;
    comp.release.value = 0.25;
    comp.connect(limiter);
    const trim = ctx.createGain();
    trim.gain.value = MASTER_TRIM;
    trim.connect(comp);
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(trim);
    const musicGain = ctx.createGain();
    musicGain.connect(master);
    const sfxGain = ctx.createGain();
    sfxGain.connect(master);
    const voiceGain = ctx.createGain();
    voiceGain.connect(master);
    const engineGain = ctx.createGain();
    engineGain.connect(master);

    // ── Petite réverbération courte partagée (cohésion) : envois post-volume, retour dans le maître (suit le muet).
    if (typeof ctx.createConvolver === 'function') {
      const conv = ctx.createConvolver();
      conv.normalize = false;
      const [l, r] = reverbImpulse(ctx.sampleRate);
      const ir = ctx.createBuffer(2, l.length, ctx.sampleRate);
      ir.getChannelData(0).set(l);
      ir.getChannelData(1).set(r);
      conv.buffer = ir;
      const ret = ctx.createGain();
      ret.gain.value = 1;
      conv.connect(ret).connect(master);
      const send = (from: GainNode, amount: number): void => {
        const s = ctx.createGain();
        s.gain.value = amount;
        from.connect(s).connect(conv);
      };
      send(sfxGain, REVERB_SEND.sfx);
      send(musicGain, REVERB_SEND.music);
      send(voiceGain, REVERB_SEND.voice);
    }

    const noise = softNoiseBuffer(ctx);
    const loopNoise = (offset: number): AudioBufferSourceNode => {
      const s = ctx.createBufferSource();
      s.buffer = noise;
      s.loop = true;
      s.start(0, offset);
      return s;
    };
    const lfo = (hz: number, depth: number, ...targets: AudioParam[]): OscillatorNode => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = hz;
      const d = ctx.createGain();
      d.gain.value = depth;
      o.connect(d);
      for (const p of targets) d.connect(p);
      o.start();
      return o;
    };

    // ── Moteur joueur : « purr » (6 harmoniques) + sous-octave sinus, vibrato lent → passe-bas doux plafonné.
    const engOsc = ctx.createOscillator();
    engOsc.setPeriodicWave(periodicWave(ctx, 'purr'));
    engOsc.frequency.value = 55;
    const engSub = ctx.createOscillator();
    engSub.type = 'sine';
    engSub.frequency.value = 27.5;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.5;
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 400;
    engFilter.Q.value = 0.5;
    const engOut = ctx.createGain();
    engOut.gain.value = 0;
    engOsc.connect(engFilter);
    engSub.connect(subGain).connect(engFilter);
    engFilter.connect(engOut).connect(engineGain);
    lfo(5.3, 7, engOsc.detune, engSub.detune);
    // Souffle du moteur : bruit doux → passe-bas qui suit le régime.
    const engNoiseFilter = ctx.createBiquadFilter();
    engNoiseFilter.type = 'lowpass';
    engNoiseFilter.frequency.value = 300;
    engNoiseFilter.Q.value = 0.5;
    const engNoiseGain = ctx.createGain();
    engNoiseGain.gain.value = 0.05;
    loopNoise(1.3).connect(engNoiseFilter).connect(engNoiseGain).connect(engOut);

    // ── Drift : grain (bruit → passe-bande large → passe-bas, modulé à 15 Hz) + tonalité du niveau (vibrato).
    const driftBand = ctx.createBiquadFilter();
    driftBand.type = 'bandpass';
    driftBand.frequency.value = driftBandFrequency(0);
    driftBand.Q.value = 1.2;
    const driftLp = ctx.createBiquadFilter();
    driftLp.type = 'lowpass';
    driftLp.frequency.value = 2200;
    driftLp.Q.value = 0.5;
    const driftAm = ctx.createGain();
    driftAm.gain.value = 0.75;
    lfo(15, 0.25, driftAm.gain);
    const driftGain = ctx.createGain();
    driftGain.gain.value = 0;
    loopNoise(0).connect(driftBand).connect(driftLp).connect(driftAm);
    const driftTone = ctx.createOscillator();
    driftTone.setPeriodicWave(periodicWave(ctx, 'soft'));
    driftTone.frequency.value = 330;
    lfo(7, 25, driftTone.detune);
    const driftToneGain = ctx.createGain();
    driftToneGain.gain.value = 0;
    driftTone.connect(driftToneGain).connect(driftAm);
    driftAm.connect(driftGain).connect(sfxGain);

    // ── Vent : bruit doux → passe-bas.
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 500;
    windFilter.Q.value = 0.7;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    const windNoise = loopNoise(0.5);
    windNoise.connect(windFilter).connect(windGain).connect(sfxGain);

    // ── Roulement : bruit → filtre par surface → passe-bas → gain → AM « cahots » (triangle : pas de marches).
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = 260;
    const rumbleLp = ctx.createBiquadFilter();
    rumbleLp.type = 'lowpass';
    rumbleLp.frequency.value = 1600;
    rumbleLp.Q.value = 0.5;
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0;
    const bumpAmp = ctx.createGain();
    bumpAmp.gain.value = 1;
    const bumpOsc = ctx.createOscillator();
    bumpOsc.type = 'triangle';
    bumpOsc.frequency.value = 1;
    const bumpDepth = ctx.createGain();
    bumpDepth.gain.value = 0;
    bumpOsc.connect(bumpDepth).connect(bumpAmp.gain);
    loopNoise(1).connect(rumbleFilter).connect(rumbleLp).connect(rumbleGain).connect(bumpAmp).connect(sfxGain);

    // ── Bots : 3 voix « purr » spatialisées.
    const bots: BotVoice[] = [];
    for (let i = 0; i < MAX_BOT_ENGINES; i++) {
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(periodicWave(ctx, 'purr'));
      osc.frequency.value = 60;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 400;
      filter.Q.value = 0.5;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const panner = ctx.createPanner();
      panner.panningModel = 'equalpower';
      panner.distanceModel = 'inverse';
      panner.refDistance = 5;
      panner.maxDistance = 80;
      panner.rolloffFactor = 1.6;
      osc.connect(filter).connect(gain).connect(panner).connect(engineGain);
      osc.start();
      bots.push({ osc, filter, gain, panner, bot: -1 });
    }

    engOsc.start();
    engSub.start();
    driftTone.start();
    bumpOsc.start();

    const sfx: SfxTarget = { ctx, out: sfxGain, budget: sfxBudget, rnd: Math.random };
    this.glide.build(ctx, windNoise, sfxGain, sfx);
    this.g = {
      ctx,
      master,
      musicGain,
      sfxGain,
      voiceGain,
      engineGain,
      engOsc,
      engSub,
      engFilter,
      engNoiseFilter,
      engNoiseGain,
      engOut,
      driftBand,
      driftTone,
      driftToneGain,
      driftGain,
      windFilter,
      windGain,
      rumbleFilter,
      rumbleGain,
      bumpOsc,
      bumpDepth,
      bumpAmp,
      bots,
      gates: {
        engine: new SilentGate(engOut, engineGain),
        drift: new SilentGate(driftGain, sfxGain),
        wind: new SilentGate(windGain, sfxGain),
        rumble: new SilentGate(bumpAmp, sfxGain),
        bots: bots.map((b) => new SilentGate(b.panner, engineGain)),
      },
      sfx,
      player: new SfxPlayer(sfx),
    };
    this.applyVolumes();
    this.orchestra.build(ctx, musicGain);
    this.musicPlayer = new Music(ctx, musicGain, musicBudget, new VoiceBudget(JINGLE_VOICES));
    if (this.pendingTheme) {
      this.musicPlayer.play(this.pendingTheme);
      if (this.finalLap) this.musicPlayer.setFinalLap(true);
    }
  }

  /** Libère le contexte audio. */
  dispose(): void {
    this.voice.reset();
    this.glide.dispose();
    this.orchestra.dispose();
    const g = this.g;
    this.g = null;
    this.musicPlayer = null;
    if (g) void g.ctx.close().catch(() => undefined);
  }
}

const NO_BOTS: readonly BotEngineState[] = [];
/** Trame de l'orchestre, réutilisée à chaque frame. */
const _orch: OrchestraFrame = { listener: { x: 0, y: 0, z: 0 }, forward: { x: 0, y: 0, z: -1 }, live: false, hold: false, jingle: false };

/**
 * Sélectionne les `out.length` bots les plus proches de `p` (indices dans `list`, -1 si absent).
 * Sans allocation, ordre croissant de distance. Exporté pour les tests.
 */
export function selectNearest(list: readonly { position: Vec3Like }[], p: Vec3Like, out: number[]): number[] {
  const k = out.length;
  for (let i = 0; i < k; i++) out[i] = -1;
  // Distances des élus, stockées dans un petit tableau module (k ≤ MAX_BOT_ENGINES).
  for (let i = 0; i < k; i++) _dist[i] = Infinity;
  for (let j = 0; j < list.length; j++) {
    const q = list[j].position;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const dz = q.z - p.z;
    const d = dx * dx + dy * dy + dz * dz;
    if (d >= _dist[k - 1]) continue;
    let s = k - 1;
    while (s > 0 && _dist[s - 1] > d) {
      _dist[s] = _dist[s - 1];
      out[s] = out[s - 1];
      s--;
    }
    _dist[s] = d;
    out[s] = j;
  }
  return out;
}
const _dist: number[] = [Infinity, Infinity, Infinity, Infinity, Infinity, Infinity, Infinity, Infinity];
