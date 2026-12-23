/**
 * Replay instantané : enregistrement continu (tampon circulaire 10 s, 30 Hz, 8 karts + événements), invite
 * « R : revoir » après l'arrivée ou un gros coup reçu (culbute, Ippon, Douane), lecture avec caméras cinématiques
 * et ralenti, et mode photo (`photo`). Branché par `core/Game` (pas de simulation pendant le replay / la photo).
 *
 * Debug / tests : `__game.game.replay` (`playing`, `t`, `clip`, `buffer.count`, `photo.lastPngSize`…).
 */
import * as THREE from 'three';
import type { GameEvent, RacerState, TrackData } from '../core/types';
import type { KartModel } from '../render/KartModel';
import { KartFx, type Particles } from '../fx/Particles';
import { EV_FINISH, EV_HIT, EV_ITEM, EV_SHIELD, EV_SIGNATURE, REPLAY_HZ, REPLAY_MAX_KARTS, ReplayBuffer } from './ReplayBuffer';
import { ReplayKartView, writeSample, type ReplaySource } from './ReplayKartView';
import { ReplayDirector, type ShotKind } from './ReplayDirector';
import { ReplayOverlay } from './ReplayOverlay';
import { PhotoMode, type PhotoHost } from './PhotoMode';
import { t } from '../i18n';

export type ReplayKind = 'finish' | 'hit' | 'last';

/** Réglages du replay (présentation). */
export const REPLAY = {
  PROMPT_TIME: 3,
  /** Enregistrement prolongé après l'arrivée du joueur, puis tampon figé (le replay de l'arrivée reste dispo). */
  FINISH_TAIL: 2.2,
  HIT_BEFORE: 4,
  HIT_AFTER: 2,
  FINISH_BEFORE: 8,
  MIN_CLIP: 1.2,
  /** Au-delà, les particules d'un kart ne sont pas émises en replay (m). */
  FX_FAR: 70,
} as const;

/** Gros coups qui proposent un replay : culbute, Ippon (Riner), Douane (Le Pen). */
export function isBigHit(e: GameEvent): boolean {
  return e.type === 'hit' && (e.effect?.kind === 'spinout' || e.power === 'sig:riner' || e.power === 'sig:lepen');
}

export interface ReplayRaceView {
  readonly karts: readonly ReplaySource[];
  readonly racers: readonly RacerState[];
}

export interface ReplayFrameContext {
  models: KartModel[];
  renderPos: THREE.Vector3[];
  particles: Particles;
  camera: THREE.PerspectiveCamera;
  track: TrackData;
}

export class ReplaySystem {
  readonly buffer = new ReplayBuffer();
  readonly director = new ReplayDirector();
  readonly overlay: ReplayOverlay;
  readonly photo: PhotoMode;
  readonly views: ReplayKartView[] = [];
  private readonly fx: KartFx[] = [];
  /** Horloge de simulation (s) : avance à chaque pas fixe enregistré. */
  simTime = 0;
  private nextSample = 0;
  /** Temps au-delà duquel l'enregistrement s'arrête (NaN = jamais). */
  private freezeAt = NaN;
  /** Replay en cours. */
  playing = false;
  kind: ReplayKind = 'last';
  /** Temps courant du replay. */
  t = 0;
  private prevT = 0;
  /** Bornes du clip en cours [start, end] et moment clé (lecture / tests). */
  readonly clip = { start: 0, end: 0, key: NaN };
  /** Nombre de replays lancés / terminés (tests). */
  started = 0;
  finished = 0;
  private offerKind: ReplayKind = 'last';
  private readonly ups = 1 / REPLAY_HZ;

  constructor(hudRoot: HTMLElement, host: PhotoHost) {
    this.overlay = new ReplayOverlay(hudRoot);
    this.photo = new PhotoMode(this.overlay.root, host);
    for (let i = 0; i < REPLAY_MAX_KARTS; i++) {
      this.views.push(new ReplayKartView());
      this.fx.push(new KartFx());
    }
  }

  /** Nouvelle course : vide le tampon. */
  bind(kartCount: number): void {
    this.buffer.clear(kartCount);
    this.simTime = 0;
    this.nextSample = 0;
    this.freezeAt = NaN;
    this.playing = false;
    this.overlay.hidePrompt();
  }

  /** Après chaque pas fixe de la course. */
  step(dt: number, race: ReplayRaceView): void {
    this.simTime += dt;
    if (this.simTime < this.nextSample) return;
    if (this.simTime > this.freezeAt) return;
    this.nextSample += this.ups;
    if (this.nextSample < this.simTime) this.nextSample = this.simTime + this.ups;
    const b = this.buffer;
    const slot = b.beginFrame(this.simTime);
    const n = Math.min(b.kartCount, race.karts.length);
    for (let i = 0; i < n; i++) writeSample(b.data, b.offset(slot, i), race.karts[i], race.racers[i]?.shieldTime ?? 0);
  }

  /** Événements de course (drainés par le Game) : effets rejoués + fin d'enregistrement après l'arrivée. */
  onEvent(e: GameEvent): void {
    const b = this.buffer;
    const t = this.simTime;
    switch (e.type) {
      case 'hit':
        b.pushEvent(t, EV_HIT, e.racerId, e.targetId ?? -1);
        break;
      case 'itemUse':
        b.pushEvent(t, EV_ITEM, e.racerId, -1);
        break;
      case 'signature':
        b.pushEvent(t, EV_SIGNATURE, e.racerId, -1);
        break;
      case 'shieldBlock':
        b.pushEvent(t, EV_SHIELD, e.racerId, -1);
        break;
      case 'finish':
        b.pushEvent(t, EV_FINISH, e.racerId, e.racerId);
        if (e.racerId === 0) this.freezeAt = t + REPLAY.FINISH_TAIL;
        break;
    }
  }

  /** Propose « R : revoir » pendant PROMPT_TIME s. */
  offer(kind: ReplayKind): void {
    this.offerKind = kind;
    this.overlay.showPrompt(kind === 'hit' ? t('replay.watchHit') : t('replay.watchFinish'), REPLAY.PROMPT_TIME);
  }

  get promptActive(): boolean {
    return this.overlay.promptActive;
  }

  get promptKind(): ReplayKind {
    return this.offerKind;
  }

  /** Le joueur a-t-il franchi la ligne (replay d'arrivée disponible) ? */
  get hasFinish(): boolean {
    return Number.isFinite(this.buffer.lastEventTime(EV_FINISH, 0));
  }

  /** Calcule le clip d'un type de replay ; false si trop court. */
  private computeClip(kind: ReplayKind): boolean {
    const b = this.buffer;
    if (b.count < 2) return false;
    const oldest = b.oldestTime;
    const newest = b.newestTime;
    const c = this.clip;
    let key = NaN;
    if (kind === 'hit') key = b.lastEventTime(EV_HIT, 0);
    else if (kind === 'finish') key = b.lastEventTime(EV_FINISH, 0);
    if (!Number.isFinite(key) || key < oldest) {
      if (kind !== 'last') return this.computeClip('last');
      const fin = b.lastEventTime(EV_FINISH, 0);
      const hit = b.lastEventTime(EV_HIT, 0);
      key = Number.isFinite(fin) && fin >= oldest ? fin : Number.isFinite(hit) && hit >= oldest ? hit : NaN;
      c.start = Math.max(oldest, newest - 10);
      c.end = newest;
    } else if (kind === 'hit') {
      c.start = Math.max(oldest, key - REPLAY.HIT_BEFORE);
      c.end = Math.min(newest, key + REPLAY.HIT_AFTER);
    } else {
      c.start = Math.max(oldest, key - REPLAY.FINISH_BEFORE);
      c.end = newest;
    }
    c.key = key;
    this.kind = kind;
    return c.end - c.start >= REPLAY.MIN_CLIP;
  }

  /** Lance un replay (le Game suspend la simulation). */
  start(kind: ReplayKind, ctx: ReplayFrameContext): boolean {
    if (this.playing || !this.computeClip(kind)) return false;
    const c = this.clip;
    const keyShot: ShotKind = this.kind === 'hit' ? 'orbit' : 'trackside';
    this.director.begin(c.start, c.end, c.key, 0, keyShot);
    this.t = c.start;
    this.prevT = c.start;
    this.playing = true;
    this.started++;
    // compteurs d'effets synchronisés sur le début du clip (pas de burst parasite)
    for (let i = 0; i < this.buffer.kartCount; i++) {
      const v = this.views[i];
      this.buffer.sample(c.start, i, v.sample);
      v.apply(0);
      this.fx[i].sync(v);
      ctx.models[i]?.setOpacity(1);
    }
    this.overlay.showCinema(true, this.kind === 'hit' ? t('replay.bestHit') : this.kind === 'finish' ? t('replay.finishLine') : t('replay.last10'));
    return true;
  }

  stop(): void {
    if (!this.playing) return;
    this.playing = false;
    this.finished++;
    this.overlay.showCinema(false);
    this.overlay.setSlowMo(false);
  }

  /**
   * Une frame de replay (dt réel) : avance le temps (ralenti), pose les karts, rejoue les effets, place la caméra.
   * Renvoie false quand le clip est terminé.
   */
  frame(dt: number, ctx: ReplayFrameContext): boolean {
    if (!this.playing) return false;
    const scale = this.director.updateScale(this.t, dt);
    this.overlay.setSlowMo(scale < 0.7);
    const rdt = dt * scale;
    this.prevT = this.t;
    this.t = Math.min(this.clip.end, this.t + rdt);
    const b = this.buffer;
    const cam = ctx.camera.position;
    for (let i = 0; i < b.kartCount && i < ctx.models.length; i++) {
      const v = this.views[i];
      b.sample(this.t, i, v.sample);
      v.apply(rdt);
      const rp = ctx.renderPos[i];
      rp.copy(v.position);
      const m = ctx.models[i];
      m.update(v, rp, v.yaw, rdt);
      const d = rp.distanceTo(cam);
      if (rdt > 0 && d < REPLAY.FX_FAR) ctx.particles.emitFor(rdt, v, m, this.fx[i], d < 35 ? 1 : 0.4);
    }
    this.playEvents(ctx.particles);
    ctx.particles.update(rdt);
    this.director.update(ctx.camera, b, ctx.track, this.t, dt);
    return this.t < this.clip.end;
  }

  /** Effets visuels des événements de ]prevT, t]. */
  private playEvents(p: Particles): void {
    const b = this.buffer;
    for (let i = 0; i < b.evCount; i++) {
      const s = b.eventSlot(i);
      const et = b.evTime[s];
      if (et <= this.prevT || et > this.t) continue;
      const type = b.evType[s];
      const who = type === EV_HIT ? b.evTarget[s] : b.evRacer[s];
      const v = who >= 0 && who < b.kartCount ? this.views[who] : null;
      if (!v) continue;
      if (type === EV_HIT) p.burstAt(v.position, 30, 0xffd23f, 7);
      else if (type === EV_ITEM) p.burstAt(v.position, 12, 0xffffff, 3);
      else if (type === EV_SIGNATURE) p.burstAt(v.position, 40, 0xc04bff, 6);
      else if (type === EV_SHIELD) p.burstAt(v.position, 24, 0x3fa9ff, 5);
      else if (type === EV_FINISH) {
        p.burstAt(v.position, 50, 0xffd23f, 8);
        p.burstAt(v.position, 30, 0x3fa9ff, 6);
      }
    }
  }
}
