/**
 * Moteur audio d'Élysée Kart — 100 % synthétique (Web Audio), aucun fichier externe.
 *
 * Graphe persistant (créé une seule fois au déblocage, jamais par frame) :
 *   music  ─┐ (thème + jingles ; −10 dB pendant une réplique)
 *   sfx    ─┤ (crissement, vent, roulement, SFX ponctuels)
 *   engine ─┼─> master ─> compresseur ─> limiteur ─> destination
 *   voice  ─┘ (moteur joueur 2 osc + bruit filtré, 3 moteurs de bots spatialisés → engine)
 * Les SFX ponctuels créent leurs nœuds et se déconnectent d'eux-mêmes (synth.ts).
 * Volumes par défaut : Musique 70 %, Effets 80 %, Voix 80 %, Moteur 35 % (la musique domine, le moteur reste discret).
 *
 * Budget de polyphonie (MAX_VOICES = 42 sources audibles) :
 *   9 persistantes (moteur 3, drift, vent, roulement, 3 bots) + 16 musique + 10 jingles + 7 SFX.
 *
 * Sans AudioContext (Node, navigateur sans Web Audio) : mode silencieux, toutes les méthodes sont des no-op.
 */
import type { GameEvent, ItemKind, SurfaceType } from '../core/types';
import {
  BOT_ENGINE_LEVEL,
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
  midiToFreq,
} from './audioMath';
import { Music } from './Music';
import { noiseBuffer, noiseBurst, playNote, sweep, type VoiceTarget } from './synth';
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
const PERSISTENT_VOICES = 6 + MAX_BOT_ENGINES;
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
  /** Bus des voix (pilotes / annonceur en mode babillage), suit le volume des effets. */
  voiceGain: GainNode;
  engineGain: GainNode;
  // Moteur du joueur : triangle + scie légèrement désaccordée → passe-bas doux ; + bruit filtré
  engTri: OscillatorNode;
  engSaw: OscillatorNode;
  engFilter: BiquadFilterNode;
  engNoiseFilter: BiquadFilterNode;
  engNoiseGain: GainNode;
  engOut: GainNode;
  // Bruits continus
  driftFilter: BiquadFilterNode;
  driftGain: GainNode;
  windFilter: BiquadFilterNode;
  windGain: GainNode;
  rumbleFilter: BiquadFilterNode;
  rumbleGain: GainNode;
  bumpOsc: OscillatorNode;
  bumpDepth: GainNode;
  bumpAmp: GainNode;
  bots: BotVoice[];
  sfx: VoiceTarget;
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
  /**
   * Voix des pilotes + annonceur (src/audio/Voice.ts). Reçoit déjà tous les événements passés à `onEvent`,
   * la pause, le muet et `update` ; le Game doit seulement fournir le contexte de course
   * (`voice.setContext({ playerId, racers })`) et afficher les sous-titres (`voice.onSubtitle`).
   */
  readonly voice: VoiceEngine;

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
      if (ctx.state !== 'running') {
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

  /** Suspend / reprend tout le son (pause du jeu, onglet caché). */
  setPaused(paused: boolean): void {
    this.voice.setPaused(paused);
    const ctx = this.g?.ctx;
    if (!ctx) return;
    if (paused && ctx.state === 'running') void ctx.suspend().catch(() => undefined);
    else if (!paused && ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  }

  /* ───────────────────────────── Volumes ───────────────────────────── */

  setMasterVolume(v: number): void {
    this.masterVol = clamp(v, 0, 1);
    this.applyVolumes();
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

    const g = this.g;
    if (!g || g.ctx.state !== 'running') return;
    const ctx = g.ctx;
    const t = ctx.currentTime;
    this.musicPlayer?.update();

    // ── Moteur du joueur : pitch lissé, plage modérée, filtre plafonné ; fondu à 0 hors course / à l'arrêt.
    const ratio = player.maxSpeed > 0.01 ? clamp(Math.abs(player.speed) / player.maxSpeed, 0, 1.3) : 0;
    const f = engineFrequency(player.speed, player.maxSpeed, player.throttle);
    setParam(g.engTri.frequency, f, t, ENGINE_PITCH_TC);
    setParam(g.engSaw.frequency, f, t, ENGINE_PITCH_TC);
    setParam(g.engFilter.frequency, engineCutoff(f, player.throttle, player.boosting), t, ENGINE_PITCH_TC);
    setParam(g.engNoiseFilter.frequency, 300 + f * 3, t, ENGINE_PITCH_TC);
    setParam(g.engNoiseGain.gain, 0.06 + 0.1 * clamp(player.throttle, 0, 1), t, 0.1);
    setParam(g.engOut.gain, this.engineTarget, t, ENGINE_FADE_TC);

    // ── Crissement de drift
    const drifting = player.drifting && !player.airborne && ratio > 0.15;
    setParam(g.driftFilter.frequency, driftBandFrequency(player.driftLevel), t, 0.05);
    setParam(g.driftGain.gain, drifting ? 0.07 + 0.025 * clamp(player.driftLevel, 0, 3) : 0, t, drifting ? 0.05 : 0.08);

    // ── Vent en l'air (et un souffle léger en boost)
    const wind = player.airborne ? 0.06 + 0.16 * Math.min(1, ratio) : player.boosting ? 0.04 : 0;
    setParam(g.windGain.gain, wind, t, 0.1);
    setParam(g.windFilter.frequency, 400 + 900 * Math.min(1.3, ratio), t, 0.1);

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
    setParam(g.rumbleGain.gain, player.airborne ? 0 : rp.gain * Math.min(1, ratio * 1.2), t, 0.06);
    setParam(g.bumpOsc.frequency, Math.max(0.5, Math.abs(player.speed) * rp.bumpPerMps), t, 0.1);

    // ── Écouteur 3D
    this.updateListener(ctx, listener, t);
    // ── Bots proches
    this.updateBots(g, t);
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
        setParam(v.gain.gain, 0, t, 0.1);
        v.bot = -1;
        continue;
      }
      const b = list[idx];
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
      setParam(v.filter.frequency, Math.min(f * 4, 900), t);
      const moving = Math.abs(b.speed) > 0.5 ? 1 : 0;
      setParam(v.gain.gain, BOT_ENGINE_LEVEL * botEngineAttenuation(dist) * moving, t, 0.2);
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
    const T = g.sfx;
    const t = g.ctx.currentTime + 0.005;
    const me = this.playerId;
    switch (e.type) {
      case 'miniturbo': {
        const lv = clamp(e.level ?? 1, 1, 3);
        sweep(T, 'sawtooth', t, 0.25 + 0.08 * lv, 0.12, 220 + 90 * lv, 600 + 400 * lv);
        noiseBurst(T, t, 0.3 + 0.1 * lv, 0.1, 'bandpass', 600, 2500 + 800 * lv, 1.2);
        break;
      }
      case 'trick':
        noiseBurst(T, t, 0.35, 0.18, 'bandpass', 350, 2600, 2.5, 0.08);
        sweep(T, 'triangle', t + 0.05, 0.25, 0.08, 500, 1100);
        break;
      case 'landing': {
        const lv = clamp(e.level ?? 1, 0, 1);
        sweep(T, 'sine', t, 0.2, 0.25 + 0.3 * lv, 110, 40);
        noiseBurst(T, t, 0.12, 0.08 + 0.12 * lv, 'lowpass', 900, 200);
        break;
      }
      case 'wallHit': {
        const lv = clamp(e.level ?? 1, 0, 1);
        noiseBurst(T, t, 0.18, 0.15 + 0.25 * lv, 'lowpass', 1800, 300, 1.5);
        sweep(T, 'square', t, 0.12, 0.08 + 0.08 * lv, 140, 70);
        break;
      }
      case 'countdownBeep':
        sweep(T, 'square', t, 0.22, 0.14, 440);
        break;
      case 'countdownGo':
        sweep(T, 'square', t, 0.4, 0.12, 880);
        break;
      case 'menuMove':
        sweep(T, 'square', t, 0.05, 0.06, 1046);
        break;
      case 'menuSelect':
        sweep(T, 'square', t, 0.07, 0.08, 784);
        sweep(T, 'square', t + 0.07, 0.12, 0.08, 1175);
        break;
      case 'countdown': {
        const go = !!e.label && /go|partez|vert|0/i.test(e.label);
        this.onEvent({ type: go ? 'countdownGo' : 'countdownBeep' });
        break;
      }
      case 'itemGet':
        if (e.racerId === me) this.itemDing(T, t);
        break;
      case 'itemUse': {
        const item = e.item ?? itemFromLabel(e.label);
        // Objets « de zone » (Censure, Grève, Référendum) : entendus par tous.
        const global = item === 'censure' || item === 'greve' || item === 'referendum';
        if (e.racerId === me || global) this.itemSound(T, t, item, e.racerId === me ? 1 : 0.6);
        break;
      }
      case 'hit':
        if (e.targetId === me) this.hitSound(T, t);
        else if (e.racerId === me) {
          // « Pok » satisfaisant quand on touche quelqu'un.
          sweep(T, 'square', t, 0.1, 0.1, 660, 990);
          sweep(T, 'square', t + 0.1, 0.15, 0.1, 1320);
        }
        break;
      case 'shieldBlock':
        if (e.racerId === me) this.shieldBlockSound(T, t);
        break;
      case 'signature':
        if (e.racerId === me) this.fanfare(T, t, [67, 72, 76, 79], 0.08, 0.35);
        break;
      case 'boost':
        if (e.racerId === me) {
          noiseBurst(T, t, 0.7, 0.16, 'bandpass', 300, 1600, 1.4, 0.04);
          sweep(T, 'sawtooth', t, 0.5, 0.07, 110, 220);
        }
        break;
      case 'lap':
        if (e.racerId === me) this.fanfare(T, t, [67, 72, 76], 0.09, 0.3);
        break;
      case 'finish':
        // Jingle d'arrivée géré par resolveFinish() (classement stabilisé).
        break;
    }
  }

  private itemDing(T: VoiceTarget, t: number): void {
    playNote(T, 'bell', 84, t, 0.3, 0.7);
    playNote(T, 'bell', 91, t + 0.08, 0.4, 0.6);
  }

  /** Sons d'objets (satiriques, bon enfant). */
  private itemSound(T: VoiceTarget, t: number, item: ItemKind | null, vol: number): void {
    switch (item) {
      case 'tract':
        // Froissement de papier : petits bruits aigus irréguliers.
        for (let i = 0; i < 5; i++) {
          noiseBurst(T, t + i * 0.045 + Math.random() * 0.02, 0.05, 0.12 * vol, 'bandpass', 2500 + Math.random() * 3000, 3500, 1.5);
        }
        break;
      case 'sondageExpress':
        // Sifflement descendant « fiiiou ».
        sweep(T, 'sine', t, 0.45, 0.14 * vol, 2200, 900, 0.01);
        break;
      case 'sondageGuide':
        // Sifflement montant puis « verrouillage » (deux bips).
        sweep(T, 'sine', t, 0.3, 0.13 * vol, 1100, 2300, 0.01);
        sweep(T, 'square', t + 0.32, 0.06, 0.06 * vol, 1760);
        sweep(T, 'square', t + 0.42, 0.06, 0.06 * vol, 1760);
        break;
      case 'coalition':
        // Accord majeur gratté : tout le monde d'accord (pour une fois).
        [60, 64, 67, 72].forEach((m, i) => playNote(T, 'triangle', m, t + i * 0.035, 0.6, 0.9 * vol));
        break;
      case 'bouclier':
        // Nappe douce, ascendante (étoiles d'Europe).
        [65, 69, 72].forEach((m) => sweep(T, 'triangle', t, 1.2, 0.06 * vol, midiToFreq(m), midiToFreq(m + 0.3), 0.25));
        break;
      case 'censure':
        // Coup de marteau de séance ×2, puis gong solennel… et un « boing » qui le rend ridicule.
        noiseBurst(T, t, 0.06, 0.3 * vol, 'bandpass', 900, 700, 3);
        noiseBurst(T, t + 0.14, 0.06, 0.3 * vol, 'bandpass', 900, 700, 3);
        playNote(T, 'bell', 43, t + 0.32, 1.1, 1.0 * vol);
        sweep(T, 'triangle', t + 1.0, 0.35, 0.1 * vol, 420, 140);
        break;
      case 'langueDeBois':
        // « Toc-toc » de bois creux (blocs) puis un petit « blabla » nasal.
        noiseBurst(T, t, 0.04, 0.22 * vol, 'bandpass', 700, 650, 6);
        noiseBurst(T, t + 0.09, 0.04, 0.2 * vol, 'bandpass', 520, 480, 6);
        for (let i = 0; i < 4; i++) sweep(T, 'square', t + 0.2 + i * 0.07, 0.05, 0.04 * vol, 330 + (i % 2) * 60, 300);
        break;
      case 'promesse':
        // Arpège « cadeau » trop beau pour être vrai… qui se dégonfle.
        [72, 76, 79, 84].forEach((m, i) => playNote(T, 'bell', m, t + i * 0.05, 0.25, 0.6 * vol));
        sweep(T, 'triangle', t + 0.3, 0.4, 0.08 * vol, 600, 150);
        break;
      case 'tripleSondage':
        // Trois sifflements montants en cascade.
        for (let i = 0; i < 3; i++) sweep(T, 'sine', t + i * 0.09, 0.18, 0.1 * vol, 900 + i * 300, 1800 + i * 300, 0.01);
        break;
      case 'referendum':
        // Bulletin glissé dans l'urne (froissement) + « ding » de dépouillement.
        noiseBurst(T, t, 0.18, 0.12 * vol, 'bandpass', 3000, 2000, 2);
        playNote(T, 'bell', 79, t + 0.22, 0.5, 0.8 * vol);
        playNote(T, 'bell', 74, t + 0.36, 0.6, 0.7 * vol);
        break;
      case 'greve':
        // Corne de manif (deux tons) + sifflets.
        sweep(T, 'sawtooth', t, 0.35, 0.08 * vol, 311, 311);
        sweep(T, 'sawtooth', t + 0.38, 0.45, 0.08 * vol, 262, 255);
        sweep(T, 'square', t + 0.1, 0.08, 0.05 * vol, 2600, 2900);
        sweep(T, 'square', t + 0.25, 0.08, 0.05 * vol, 2600, 2900);
        break;
      case 'remaniement':
        // Fanfare montante + souffle de réacteur.
        [60, 64, 67, 72, 76].forEach((m, i) => playNote(T, 'pulse', m, t + i * 0.045, 0.3, 0.9 * vol));
        noiseBurst(T, t, 0.8, 0.12 * vol, 'lowpass', 900, 3000);
        break;
      default:
        sweep(T, 'square', t, 0.08, 0.08 * vol, 660);
    }
  }

  private hitSound(T: VoiceTarget, t: number): void {
    sweep(T, 'square', t, 0.4, 0.13, 700, 110);
    noiseBurst(T, t, 0.25, 0.18, 'lowpass', 2500, 300);
    // Petits « tweet-tweet » d'étourdissement.
    sweep(T, 'sine', t + 0.35, 0.08, 0.06, 2000, 2400);
    sweep(T, 'sine', t + 0.47, 0.08, 0.06, 2000, 2400);
  }

  private shieldBlockSound(T: VoiceTarget, t: number): void {
    playNote(T, 'bell', 88, t, 0.4, 0.8);
    noiseBurst(T, t, 0.08, 0.1, 'highpass', 5000);
  }

  private fanfare(T: VoiceTarget, t: number, notes: readonly number[], gap: number, lastLen: number): void {
    for (let i = 0; i < notes.length; i++) {
      const last = i === notes.length - 1;
      playNote(T, 'pulse', notes[i], t + i * gap, last ? lastLen : gap * 0.9, 1);
    }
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
    // Arpège de ramassage de boîte.
    [72, 76, 79, 84].forEach((m, i) => playNote(g.sfx, 'square', m, t + i * 0.04, 0.05, 0.8));
  }

  private endRoulette(ding: boolean): void {
    this.rouletteActive = false;
    const g = this.g;
    if (ding && g && g.ctx.state === 'running') this.itemDing(g.sfx, g.ctx.currentTime + 0.005);
  }

  private updateRoulette(g: Graph, t: number): void {
    if (!this.rouletteActive) return;
    if (t - this.rouletteStart > ROULETTE_MAX) {
      this.rouletteActive = false;
      return;
    }
    // Planifie les tic-tac de la fenêtre courante.
    while (this.rouletteNextTick < t + 0.1) {
      const tic = this.rouletteTickCount++ % 2 === 0;
      sweep(g.sfx, 'square', Math.max(t, this.rouletteNextTick), 0.025, 0.05, tic ? 1568 : 1175);
      this.rouletteNextTick += ROULETTE_TICK;
    }
  }

  /* ───────────────────────────── Construction du graphe ───────────────────────────── */

  private build(ctx: AudioContext): void {
    const budget = new VoiceBudget(MAX_VOICES);
    budget.acquire(PERSISTENT_VOICES);
    const musicBudget = new VoiceBudget(MUSIC_VOICES);
    const sfxBudget = new VoiceBudget(SFX_VOICES);

    // Bus maître → compresseur doux → limiteur (plafond −1 dBFS environ) → sortie.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -2;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    limiter.connect(ctx.destination);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 8;
    comp.ratio.value = 3;
    comp.attack.value = 0.01;
    comp.release.value = 0.25;
    comp.connect(limiter);
    const master = ctx.createGain();
    master.connect(comp);
    const musicGain = ctx.createGain();
    musicGain.connect(master);
    const sfxGain = ctx.createGain();
    sfxGain.connect(master);
    const voiceGain = ctx.createGain();
    voiceGain.connect(master);
    const engineGain = ctx.createGain();
    engineGain.connect(master);

    // Moteur joueur : triangle + scie (+8 cents, plus bas) → passe-bas à résonance faible ; + bruit filtré.
    const engTri = ctx.createOscillator();
    engTri.type = 'triangle';
    engTri.frequency.value = 55;
    const engSaw = ctx.createOscillator();
    engSaw.type = 'sawtooth';
    engSaw.frequency.value = 55;
    engSaw.detune.value = 8;
    const sawGain = ctx.createGain();
    sawGain.gain.value = 0.35;
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 400;
    engFilter.Q.value = 0.9;
    const engOut = ctx.createGain();
    engOut.gain.value = 0;
    engTri.connect(engFilter);
    engSaw.connect(sawGain).connect(engFilter);
    engFilter.connect(engOut).connect(engineGain);

    const noise = noiseBuffer(ctx);
    const loopNoise = (offset: number): AudioBufferSourceNode => {
      const s = ctx.createBufferSource();
      s.buffer = noise;
      s.loop = true;
      s.start(0, offset);
      return s;
    };

    // Souffle du moteur : bruit → passe-bande large qui suit le régime → même sortie que les oscillateurs.
    const engNoiseFilter = ctx.createBiquadFilter();
    engNoiseFilter.type = 'bandpass';
    engNoiseFilter.frequency.value = 450;
    engNoiseFilter.Q.value = 0.8;
    const engNoiseGain = ctx.createGain();
    engNoiseGain.gain.value = 0.06;
    loopNoise(1.3).connect(engNoiseFilter).connect(engNoiseGain).connect(engOut);

    // Drift : bruit → passe-bande serré.
    const driftFilter = ctx.createBiquadFilter();
    driftFilter.type = 'bandpass';
    driftFilter.frequency.value = 900;
    driftFilter.Q.value = 6;
    const driftGain = ctx.createGain();
    driftGain.gain.value = 0;
    loopNoise(0).connect(driftFilter).connect(driftGain).connect(sfxGain);

    // Vent : bruit → passe-bande large.
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 600;
    windFilter.Q.value = 0.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    loopNoise(0.5).connect(windFilter).connect(windGain).connect(sfxGain);

    // Roulement : bruit → filtre par surface → gain → AM « cahots » (pavés, terre).
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = 260;
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.value = 0;
    const bumpAmp = ctx.createGain();
    bumpAmp.gain.value = 1;
    const bumpOsc = ctx.createOscillator();
    bumpOsc.type = 'square';
    bumpOsc.frequency.value = 1;
    const bumpDepth = ctx.createGain();
    bumpDepth.gain.value = 0;
    bumpOsc.connect(bumpDepth).connect(bumpAmp.gain);
    loopNoise(1).connect(rumbleFilter).connect(rumbleGain).connect(bumpAmp).connect(sfxGain);

    // Bots : 3 voix spatialisées.
    const bots: BotVoice[] = [];
    for (let i = 0; i < MAX_BOT_ENGINES; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 60;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 400;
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

    engTri.start();
    engSaw.start();
    bumpOsc.start();

    this.g = {
      ctx,
      master,
      musicGain,
      sfxGain,
      voiceGain,
      engineGain,
      engTri,
      engSaw,
      engFilter,
      engNoiseFilter,
      engNoiseGain,
      engOut,
      driftFilter,
      driftGain,
      windFilter,
      windGain,
      rumbleFilter,
      rumbleGain,
      bumpOsc,
      bumpDepth,
      bumpAmp,
      bots,
      sfx: { ctx, out: sfxGain, budget: sfxBudget },
    };
    this.applyVolumes();
    this.musicPlayer = new Music(ctx, musicGain, musicBudget, new VoiceBudget(JINGLE_VOICES));
    if (this.pendingTheme) {
      this.musicPlayer.play(this.pendingTheme);
      if (this.finalLap) this.musicPlayer.setFinalLap(true);
    }
  }

  /** Libère le contexte audio. */
  dispose(): void {
    this.voice.reset();
    const g = this.g;
    this.g = null;
    this.musicPlayer = null;
    if (g) void g.ctx.close().catch(() => undefined);
  }
}

const NO_BOTS: readonly BotEngineState[] = [];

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
