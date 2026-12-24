/**
 * L'Orchestre du Nouveau Monde en course (Paris, « Jour de grève ») : quand il joue, d'où, à quel niveau, et de combien
 * la musique du circuit s'efface. Le son lui-même est rendu une fois par `orchestraRender.ts`.
 *
 * - Le thème repart de sa **première note** quand un joueur arrive à TRIGGER_M (jamais au hasard d'une boucle).
 * - Un seul buffer lu à la fois (deux pendant la queue de réverbération d'une reprise) : aucun nœud ne s'accumule.
 * - Sortie sur le bus Musique : volume, baisse pendant les répliques, coupure et pause (contexte suspendu) s'appliquent.
 * - Fanfares et chœur des fêtes (`playsTheme`) : ils jouent le thème du circuit, simplement un peu plus fort devant eux.
 * - Circuits sans `track.orchestra` : rien n'est rendu, rien n'est joué, aucun paramètre n'est touché.
 */
import type { TrackOrchestra } from '../../core/types';
import type { AudioEngine, Vec3Like } from '../AudioEngine';
import { clamp } from '../audioMath';
import { CROWD_S, NM_LOOP_S, renderCrowd, renderOrchestra } from './orchestraRender';

/** Distance (m) à laquelle le thème démarre (≈ 4 s avant l'estrade à pleine vitesse), et où il se tait. */
export const TRIGGER_M = 116;
export const RANGE_M = 230;
/** Volume plein jusqu'à ce multiple du rayon de la formation : tout le passage devant l'estrade. */
export const FULL_RADII = 3;
/** Forme de l'atténuation : 1 = linéaire. À 116 m, l'orchestre est à −6 dB : déjà reconnaissable. */
const FALLOFF = 1.15;
/** Niveau de l'orchestre au plus près (avant le bus Musique). */
export const ORCHESTRA_GAIN = 1.25;
/** Derrière l'estrade, l'orchestre joue de dos (× niveau). */
const BEHIND = 0.7;
/** Musique du circuit devant l'estrade (−24 dB) ; elle est tout en bas dès que l'orchestre atteint DUCK_AT. */
export const THEME_DUCK = 0.06;
const DUCK_AT = 0.3;
/** Niveau de l'orchestre pendant un jingle (étoile). */
const JINGLE_DUCK = 0.25;
/** Foule : niveau au plus près, sous l'orchestre. */
export const CROWD_GAIN = 0.075;
/** Vitesse (m/s) qui signale que la course est partie. */
const ROLLING = 2;

/** Niveau (0..1) de l'orchestre à `d` mètres du centre de la formation. */
export function orchestraLevel(d: number, radius: number): number {
  const full = radius * FULL_RADII;
  return Math.pow(1 - clamp((d - full) / Math.max(1, RANGE_M - full), 0, 1), FALLOFF);
}

/** Gain de la musique du circuit quand l'orchestre s'entend au niveau `level`. */
export function themeDuck(level: number): number {
  const x = clamp(level / DUCK_AT, 0, 1);
  return 1 - (1 - THEME_DUCK) * x * x * (3 - 2 * x);
}

/** Fanfares et chœur des fêtes : gain du thème au plus près (+3 dB), et distance (m) où il redevient normal. */
export const BAND_BOOST = 1.41;
export const BAND_RANGE_M = 70;

/** Gain du thème à `d` mètres d'une formation qui le joue elle-même. */
export function bandGain(d: number, radius: number): number {
  const x = 1 - clamp((d - radius) / Math.max(1, BAND_RANGE_M - radius), 0, 1);
  return 1 + (BAND_BOOST - 1) * x * x * (3 - 2 * x);
}

export interface OrchestraKart {
  readonly position: Vec3Like;
  readonly speed: number;
}

export interface OrchestraFrame {
  listener: Vec3Like;
  forward: Vec3Like;
  /** Course en cours, joueur pas encore arrivé. */
  live: boolean;
  /** Jingle de départ en cours : l'orchestre attend qu'il finisse. */
  hold: boolean;
  /** Autre jingle (étoile) : l'orchestre s'efface. */
  jingle: boolean;
}

interface Graph {
  ctx: AudioContext;
  air: BiquadFilterNode;
  stage: GainNode;
  pan: StereoPannerNode | null;
  crowd: GainNode;
}

type Render = () => Promise<AudioBuffer | null>;

export class OrchestraAudio {
  private g: Graph | null = null;
  private orchestra: () => TrackOrchestra | undefined = () => undefined;
  private karts: () => readonly OrchestraKart[] = () => [];
  private locals: () => number = () => 1;
  private music: AudioBuffer | null = null;
  private murmur: AudioBuffer | null = null;
  private asked = false;
  private rolling = false;
  /** Lectures en cours (2 au plus), et instant de la prochaine reprise. */
  private readonly sources: AudioBufferSourceNode[] = [];
  private nextAt = 0;
  private crowdSource: AudioBufferSourceNode | null = null;
  /** Le thème joue-t-il ? */
  playing = false;
  /** Niveau visé (0 = muet) et gain de la musique du circuit, à la dernière frame. */
  level = 0;
  duck = 1;

  constructor(
    private readonly render: Render = renderOrchestra,
    private readonly renderMurmur: Render = renderCrowd,
  ) {}

  setSource(orchestra: (() => TrackOrchestra | undefined) | null, karts: () => readonly OrchestraKart[] = () => [], locals: () => number = () => 1): void {
    this.orchestra = orchestra ?? (() => undefined);
    this.karts = karts;
    this.locals = locals;
  }

  build(ctx: AudioContext, out: AudioNode): void {
    const air = ctx.createBiquadFilter();
    air.type = 'lowpass';
    air.frequency.value = 9000;
    air.Q.value = 0.4;
    const stage = ctx.createGain();
    stage.gain.value = 0;
    const pan = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    air.connect(stage);
    const crowd = ctx.createGain();
    crowd.gain.value = 0;
    if (pan) {
      stage.connect(pan);
      crowd.connect(pan);
      pan.connect(out);
    } else {
      stage.connect(out);
      crowd.connect(out);
    }
    this.g = { ctx, air, stage, pan, crowd };
  }

  /** Nouvelle course ou retour au menu : silence, et le thème attendra de nouveau une arrivée. */
  reset(): void {
    this.rolling = false;
    this.silence(0.05);
  }

  dispose(): void {
    this.reset();
    this.g = null;
  }

  /** Nombre de lectures en cours (diagnostic, tests). */
  get voices(): number {
    return this.sources.length + (this.crowdSource ? 1 : 0);
  }

  /** À chaque frame. Renvoie le gain à appliquer à la musique du circuit (1 = inchangée, plus de 1 devant une fanfare de fête). */
  update(t: number, f: OrchestraFrame): number {
    const o = f.live ? this.orchestra() : undefined;
    const g = this.g;
    if (!o || !g) {
      if (this.voices || this.duck !== 1) this.silence(0.15);
      return this.duck;
    }
    if (!this.asked && !o.playsTheme) this.prepare();

    // Joueur local le plus proche (écran partagé) ; à défaut, l'écouteur.
    const karts = this.karts();
    const n = Math.min(this.locals(), karts.length);
    let d = n ? Infinity : distance(o.position, f.listener);
    for (let i = 0; i < n; i++) {
      d = Math.min(d, distance(o.position, karts[i].position));
      if (Math.abs(karts[i].speed) > ROLLING) this.rolling = true;
    }
    if (o.playsTheme) {
      if (this.voices) this.silence(0.15);
      return (this.duck = bandGain(d, o.radius));
    }

    if (this.playing && d > RANGE_M) this.stopMusic(0.2);
    else if (!this.playing && this.music && this.rolling && !f.hold && d < TRIGGER_M) {
      this.playing = true;
      this.nextAt = t + 0.02;
    }
    if (this.playing && this.music && t > this.nextAt - 0.5) {
      // En retard (onglet figé) : on reprend maintenant, sans rafale.
      const at = Math.max(t + 0.01, this.nextAt);
      this.play(this.music, at);
      this.nextAt = at + NM_LOOP_S;
    }

    // Direction : à gauche ou à droite du regard ; au plus près, l'orchestre remplit l'espace.
    const dx = o.position.x - f.listener.x;
    const dz = o.position.z - f.listener.z;
    const flat = Math.hypot(dx, dz) || 1;
    const near = orchestraLevel(d, o.radius);
    const side = (dz * -f.forward.x + dx * f.forward.z) / flat;
    const back = -(dx * o.facing.x + dz * o.facing.z) / flat;
    const level = near * (back > 0 ? 1 : 1 + (1 - BEHIND) * Math.max(-1, back)) * (f.jingle ? JINGLE_DUCK : 1);
    this.level = this.playing ? level : 0;
    this.duck = this.playing ? themeDuck(near) : 1;
    // Suivi même en silence : la première note part déjà au bon niveau.
    g.stage.gain.setTargetAtTime(level * ORCHESTRA_GAIN, t, 0.09);
    g.air.frequency.setTargetAtTime(2600 + 7400 * near, t, 0.12);
    // `side` > 0 : la source est à gauche (repère Three.js, avant = −Z). À deux, l'image reste presque au centre.
    g.pan?.pan.setTargetAtTime(-side * (n > 1 ? 0.2 : 0.65), t, 0.08);

    if (this.murmur && d < RANGE_M && !this.crowdSource) this.startCrowd(g, this.murmur, t);
    else if (d > RANGE_M + 20 && this.crowdSource) this.stopCrowd(t, 0.3);
    g.crowd.gain.setTargetAtTime(this.crowdSource ? CROWD_GAIN * near : 0, t, 0.2);
    return this.duck;
  }

  /** Rendu lancé dès l'entrée sur le circuit : prêt bien avant le premier passage. */
  private prepare(): void {
    this.asked = true;
    this.render()
      .then((b) => {
        this.music = b;
        return this.renderMurmur();
      })
      .then((b) => {
        this.murmur = b;
      })
      .catch(() => undefined); // pas d'orchestre : la course continue avec sa musique
  }

  private play(buffer: AudioBuffer, at: number): void {
    const g = this.g;
    if (!g) return;
    const s = g.ctx.createBufferSource();
    s.buffer = buffer;
    s.connect(g.air);
    s.onended = () => {
      s.disconnect();
      const i = this.sources.indexOf(s);
      if (i >= 0) this.sources.splice(i, 1);
    };
    s.start(at);
    this.sources.push(s);
  }

  private startCrowd(g: Graph, buffer: AudioBuffer, t: number): void {
    const s = g.ctx.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    s.loopStart = 0;
    s.loopEnd = CROWD_S;
    s.connect(g.crowd);
    s.onended = () => s.disconnect();
    s.start(t);
    this.crowdSource = s;
  }

  private stopCrowd(t: number, tc: number): void {
    this.crowdSource?.stop(t + tc * 7);
    this.crowdSource = null;
  }

  /** Fondu de constante `tc`, puis arrêt des lectures une fois inaudibles. */
  private stopMusic(tc: number): void {
    this.playing = false;
    this.level = 0;
    this.duck = 1;
    const g = this.g;
    if (!g) return;
    const t = g.ctx.currentTime;
    g.stage.gain.setTargetAtTime(0, t, tc);
    for (const s of this.sources) s.stop(t + tc * 7);
  }

  private silence(tc: number): void {
    this.stopMusic(tc);
    const g = this.g;
    if (!g) return;
    g.crowd.gain.setTargetAtTime(0, g.ctx.currentTime, tc);
    this.stopCrowd(g.ctx.currentTime, tc);
  }
}

function distance(a: Vec3Like, b: Vec3Like): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/** Ce que l'orchestre attend du `Game` (typage structurel : pas de dépendance à core/Game). */
export interface OrchestraHost {
  readonly audio: AudioEngine;
  readonly track: { readonly orchestra?: TrackOrchestra };
  readonly race: { readonly karts: readonly OrchestraKart[] };
  readonly localPlayers: number;
}

/** Branche l'orchestre sur une partie (une fois, après la création du Game). */
export function attachOrchestraAudio(host: OrchestraHost): void {
  host.audio.orchestra.setSource(
    () => host.track.orchestra,
    () => host.race.karts,
    () => host.localPlayers,
  );
}
