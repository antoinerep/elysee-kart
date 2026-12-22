/**
 * Vol plané — transforme les compteurs des karts en événements (`GlideEvent`), une fois par frame. Fonctionne à
 * l'identique hors ligne et en ligne (karts distants compris, via `Kart.syncGlide`). Aucune allocation par frame.
 */
import type { GlideEvent } from './types';
import type { Kart } from '../physics/Kart';

export type GlideListener = (e: GlideEvent) => void;

const FIELDS = 5;

export class GlideWatcher {
  private readonly listeners = new Set<GlideListener>();
  private last = new Int32Array(0);
  private readonly ev: GlideEvent = { type: 'open', racerId: 0, local: false, reason: 'land', aligned: false };

  /** Abonne un consommateur (audio, effets) ; renvoie la fonction de désabonnement. */
  on(fn: GlideListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Nouvelle course : repart des compteurs actuels, sans rien émettre. */
  bind(karts: readonly Kart[]): void {
    this.last = new Int32Array(karts.length * FIELDS);
    for (let i = 0; i < karts.length; i++) this.read(karts[i], i * FIELDS);
  }

  private read(k: Kart, o: number): void {
    this.last[o] = k.glideOpenCount;
    this.last[o + 1] = k.airRingCount;
    this.last[o + 2] = k.glideCrashCount;
    this.last[o + 3] = k.glideCloseCount;
    this.last[o + 4] = k.glideLandCount;
  }

  update(karts: readonly Kart[], locals: number): void {
    const l = this.last;
    for (let i = 0; i < karts.length; i++) {
      const k = karts[i];
      const o = i * FIELDS;
      if (o >= l.length) return;
      const e = this.ev;
      e.racerId = i;
      e.local = i < locals;
      e.reason = k.lastGlideClose;
      e.aligned = k.lastGlideAligned;
      if (k.glideOpenCount !== l[o]) this.emit('open');
      if (k.airRingCount !== l[o + 1]) this.emit('ring');
      if (k.glideCrashCount !== l[o + 2]) this.emit('crash');
      if (k.glideCloseCount !== l[o + 3]) this.emit('close');
      if (k.glideLandCount !== l[o + 4]) this.emit('land');
      this.read(k, o);
    }
  }

  private emit(type: GlideEvent['type']): void {
    this.ev.type = type;
    for (const fn of this.listeners) fn(this.ev);
  }
}
