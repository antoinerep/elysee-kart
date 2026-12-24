/**
 * Sons du vol plané « Parachute doré » (DESIGN §15) — 100 % Web Audio, même palette que `sfx.ts`.
 *
 * - Continu (recalculé à chaque frame depuis l'état des karts, donc jamais bloqué) : vent dans la toile du joueur local
 *   (timbre selon vitesse et posture), vent spatialisé et discret du parachute adverse le plus proche.
 * - Ponctuel (événements `Game.onGlide`) : ouverture, fermeture, anneau (note qui monte à chaque anneau du vol),
 *   atterrissage aligné ou raté, vol raté ; ceux des adversaires proches passent par de petits panoramiques partagés.
 * - Tout sort sur le bus Effets : volume « Effets », coupure générale et pause (contexte suspendu) s'appliquent.
 *
 * Branchement (une fois, après la création du Game) : `attachGlideAudio(game)`.
 */
import type { GlideEvent } from '../core/types';
import type { AudioEngine, Vec3Like } from './AudioEngine';
import { clamp } from './audioMath';
import type { SfxPlayer, SfxTarget } from './sfx';
import { SilentGate } from './SilentGate';

/** Niveau du moteur en vol (× niveau au sol) : le vent prend le dessus. */
export const GLIDE_ENGINE_DUCK = 0.35;
/** Portée (m) des sons de vol des adversaires, et leur niveau face à ceux du joueur. */
export const GLIDE_REMOTE_RANGE = 45;
export const GLIDE_REMOTE_LEVEL = 0.4;
/** Vent du parachute adverse le plus proche, au contact (avant bus Effets). */
export const GLIDE_REMOTE_WIND = 0.09;
/** Durée (s) de montée du vent après l'ouverture. */
export const GLIDE_WIND_RISE = 0.5;
/** Battement de la toile (Hz). */
export const GLIDE_FLUTTER_HZ = 6.5;
/** Panoramiques partagés par les sons ponctuels des adversaires. */
export const GLIDE_REMOTE_PANNERS = 3;

/** État d'un kart lu par l'audio (fourni par `physics/Kart`). */
export interface GlideKartState {
  readonly position: Vec3Like;
  readonly speed: number;
  readonly vmax: number;
  readonly gliding: boolean;
  readonly glideTime: number;
  readonly glidePitch: number;
}

export interface GlideWind {
  gain: number;
  freq: number;
  /** Profondeur du battement de la toile (0..1). */
  flutter: number;
}

/**
 * Vent dans la toile. Piqué (pitch 1) : plus fort, plus aigu, tendu. Redressé (−1) : plus grave, plus doux, la toile bat.
 * Écrit dans `out` (zéro allocation).
 */
export function glideWind(speedRatio: number, pitch: number, open: number, out: GlideWind): GlideWind {
  const r = clamp(speedRatio, 0, 1.3);
  const p = clamp(pitch, -1, 1);
  const rise = clamp(open / GLIDE_WIND_RISE, 0, 1);
  out.gain = (0.1 + 0.09 * r + (p > 0 ? 0.08 : 0.04) * p) * rise;
  out.freq = 330 + 330 * r + (p > 0 ? 480 : 190) * p;
  out.flutter = p < 0 ? 0.18 - 0.27 * p : 0.18 * (1 - 0.7 * p);
  return out;
}

const _wind: GlideWind = { gain: 0, freq: 500, flutter: 0 };
const NO_KARTS: readonly GlideKartState[] = [];

function setPosition(p: PannerNode, at: Vec3Like, t: number, jump: boolean): void {
  if (!p.positionX) {
    (p as unknown as { setPosition?(x: number, y: number, z: number): void }).setPosition?.(at.x, at.y, at.z);
  } else if (jump) {
    p.positionX.setValueAtTime(at.x, t);
    p.positionY.setValueAtTime(at.y, t);
    p.positionZ.setValueAtTime(at.z, t);
  } else {
    p.positionX.setTargetAtTime(at.x, t, 0.02);
    p.positionY.setTargetAtTime(at.y, t, 0.02);
    p.positionZ.setTargetAtTime(at.z, t, 0.02);
  }
}

interface GlideGraph {
  windFilter: BiquadFilterNode;
  windGain: GainNode;
  flutterDepth: GainNode;
  farFilter: BiquadFilterNode;
  farGain: GainNode;
  farPanner: PannerNode;
  windGate: SilentGate;
  farGate: SilentGate;
  /** Cibles des sons ponctuels adverses (une par panoramique). */
  far: { panner: PannerNode; target: SfxTarget }[];
}

/** Voix de vol d'un `AudioEngine`. Sources persistantes ajoutées : une seule (battement de la toile). */
export class GlideAudio {
  private g: GlideGraph | null = null;
  private karts: () => readonly GlideKartState[] = () => NO_KARTS;
  private locals: () => number = () => 1;
  /** Anneaux du vol en cours, par kart. */
  private readonly rings = new Map<number, number>();
  private farKart = -1;
  private nextFar = 0;
  /** Niveaux visés à la dernière frame (diagnostic, tests). */
  windLevel = 0;
  farLevel = 0;

  setSource(karts: (() => readonly GlideKartState[]) | null, locals: () => number = () => 1): void {
    this.karts = karts ?? (() => NO_KARTS);
    this.locals = locals;
    this.rings.clear();
  }

  /** Construit les nœuds persistants. `noise` : source de bruit déjà lancée, partagée avec le vent des sauts. */
  build(ctx: AudioContext, noise: AudioNode, out: AudioNode, sfx: SfxTarget): void {
    const filter = (): BiquadFilterNode => {
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 500;
      f.Q.value = 0.8;
      return f;
    };
    const panner = (): PannerNode => {
      const p = ctx.createPanner();
      p.panningModel = 'equalpower';
      p.distanceModel = 'inverse';
      p.refDistance = 6;
      p.maxDistance = 80;
      p.rolloffFactor = 1.2;
      return p;
    };
    const silent = (): GainNode => {
      const g = ctx.createGain();
      g.gain.value = 0;
      return g;
    };
    const windFilter = filter();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1900;
    lp.Q.value = 0.5;
    const flutter = ctx.createGain();
    flutter.gain.value = 0.85;
    const windGain = silent();
    noise.connect(windFilter).connect(lp).connect(flutter).connect(windGain).connect(out);
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = GLIDE_FLUTTER_HZ;
    const flutterDepth = silent();
    lfo.connect(flutterDepth).connect(flutter.gain);
    lfo.start();
    const farFilter = filter();
    const farGain = silent();
    const farPanner = panner();
    noise.connect(farFilter).connect(farGain).connect(farPanner).connect(out);
    const far: GlideGraph['far'] = [];
    for (let i = 0; i < GLIDE_REMOTE_PANNERS; i++) {
      const p = panner();
      p.connect(out);
      far.push({ panner: p, target: { ctx: sfx.ctx, out: p, budget: sfx.budget, rnd: sfx.rnd } });
    }
    this.g = { windFilter, windGain, flutterDepth, farFilter, farGain, farPanner, far, windGate: new SilentGate(windGain, out), farGate: new SilentGate(farPanner, out) };
  }

  dispose(): void {
    this.g = null;
  }

  /** Le parachute du kart `i` est-il ouvert ? */
  isGliding(i: number): boolean {
    return !!this.karts()[i]?.gliding;
  }

  /**
   * Vent continu, à chaque frame. `live` : la course tourne (sinon tout retombe à zéro).
   */
  update(t: number, listener: Vec3Like, live: boolean): void {
    const karts = live ? this.karts() : NO_KARTS;
    const n = Math.min(this.locals(), karts.length);
    let own: GlideKartState | null = null;
    for (let i = 0; i < n; i++) if (karts[i].gliding && (!own || karts[i].speed > own.speed)) own = karts[i];
    let far = -1;
    let best = GLIDE_REMOTE_RANGE * GLIDE_REMOTE_RANGE;
    for (let i = n; i < karts.length; i++) {
      if (!karts[i].gliding) continue;
      const d = dist2(karts[i].position, listener);
      if (d < best) {
        best = d;
        far = i;
      }
    }
    this.windLevel = own ? glideWind(own.speed / Math.max(1, own.vmax), own.glidePitch, own.glideTime, _wind).gain : 0;
    const g = this.g;
    if (g?.windGate.drive(own !== null, t)) {
      g.windGain.gain.setTargetAtTime(this.windLevel, t, own ? 0.08 : 0.05);
      if (own) {
        g.windFilter.frequency.setTargetAtTime(_wind.freq, t, 0.08);
        g.flutterDepth.gain.setTargetAtTime(_wind.flutter, t, 0.1);
      }
    }
    const farOn = g?.farGate.drive(far >= 0, t) ?? false;
    if (far >= 0) {
      const k = karts[far];
      glideWind(k.speed / Math.max(1, k.vmax), k.glidePitch, k.glideTime, _wind);
      this.farLevel = GLIDE_REMOTE_WIND * (1 - Math.sqrt(best) / GLIDE_REMOTE_RANGE) * Math.min(1, _wind.gain / 0.15);
      if (g) {
        setPosition(g.farPanner, k.position, t, far !== this.farKart);
        g.farFilter.frequency.setTargetAtTime(_wind.freq * 0.85, t, 0.1);
      }
    } else this.farLevel = 0;
    this.farKart = far;
    if (farOn) g?.farGain.gain.setTargetAtTime(this.farLevel, t, 0.08);
  }

  /** Son ponctuel d'un événement de vol. */
  onEvent(e: GlideEvent, S: SfxPlayer, t: number, listener: Vec3Like): void {
    const id = e.racerId;
    if (e.type === 'open') this.rings.set(id, 0);
    let step = 0;
    if (e.type === 'ring') {
      step = this.rings.get(id) ?? 0;
      this.rings.set(id, step + 1);
    }
    let T: SfxTarget | undefined;
    let vol = 1;
    if (!e.local) {
      const k = this.karts()[id];
      const g = this.g;
      // Adversaires : seulement les gestes reconnaissables, de près.
      if (!k || !g || e.type === 'close' || e.type === 'crash' || (e.type === 'land' && !e.aligned)) return;
      const d = Math.sqrt(dist2(k.position, listener));
      if (d >= GLIDE_REMOTE_RANGE) return;
      vol = GLIDE_REMOTE_LEVEL * (1 - d / GLIDE_REMOTE_RANGE);
      const slot = g.far[this.nextFar];
      this.nextFar = (this.nextFar + 1) % g.far.length;
      setPosition(slot.panner, k.position, t, true);
      T = slot.target;
    }
    switch (e.type) {
      case 'open':
        S.glideOpen(t, vol, T);
        break;
      case 'close':
        // Replacement : le son du vol raté suffit ; correction réseau : muette.
        if (e.reason !== 'respawn' && e.reason !== 'sync') S.glideClose(t);
        break;
      case 'ring':
        S.airRing(t, step, vol, T);
        break;
      case 'land':
        if (e.aligned) S.glideLand(t, vol, T);
        else S.glideMiss(t);
        break;
      case 'crash':
        S.glideCrash(t);
        break;
    }
  }
}

function dist2(a: Vec3Like, b: Vec3Like): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
}

/** Ce que l'audio du vol attend du `Game` (typage structurel : pas de dépendance à core/Game). */
export interface GlideAudioHost {
  readonly audio: AudioEngine;
  readonly race: { readonly karts: readonly GlideKartState[] };
  readonly localPlayers: number;
  onGlide(fn: (e: GlideEvent) => void): () => void;
}

/** Branche les sons du vol sur une partie. Renvoie la fonction de débranchement. */
export function attachGlideAudio(host: GlideAudioHost): () => void {
  host.audio.setGlideSource(
    () => host.race.karts,
    () => host.localPlayers,
  );
  const off = host.onGlide((e) => host.audio.onGlide(e));
  return () => {
    off();
    host.audio.setGlideSource(null);
  };
}
