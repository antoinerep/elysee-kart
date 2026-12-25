/**
 * Péage au bord de la piste (`TrackData.toll`, « La douane du canal » à Paris) : un kart qui franchit le portique sur la voie
 * payante donne TOLL_PRICE pièces ; s'il n'en a pas assez (on ne lui prend rien), le douanier l'arrose et il s'arrête un instant. Même règle pour tous.
 * Une fois arrosé, le kart est tranquille TOLL_IMMUNITY_TIME s, et son passage suivant est offert : jamais arrosé deux fois de suite.
 * Décidé par `RaceManager.step`, donc par l'hôte seul en ligne ; l'invité reçoit l'événement `toll`. Zéro allocation par pas
 * (hors événement).
 */
import type { ItemSystemApi, RacerState, TrackData } from '../core/types';
import type { Kart } from '../physics/Kart';
import * as T from '../physics/tuning';

/** `count` de l'événement `toll`. */
export const TOLL_WET = 0;
export const TOLL_PAID = 1;
/** Jet d'eau arrêté par une protection (elle a déjà son annonce). */
export const TOLL_PARRIED = 2;

export interface TollHost {
  /** Prend `n` pièces au kart `id` ; faux s'il ne les a pas. */
  pay(id: number, n: number): boolean;
  /** Protections du kart (bouclier, intouchable…), consommées au besoin. */
  guard: ItemSystemApi['guardToll'];
  emit(id: number, result: number): void;
  /** Kart accroché derrière un autre (Fusion) : l'attelage passe une seule fois, celui de devant paie. */
  towed?(index: number): boolean;
}

/** Arrêt du kart arrosé ; `late` : temps (s) déjà écoulé chez l'hôte (invité en ligne). */
export function sprayKart(kart: Kart, late = 0): void {
  if (kart.untouchable || kart.protectTime > 0) return;
  kart.velocity.x *= T.TOLL_SPRAY_KEEP;
  kart.velocity.z *= T.TOLL_SPRAY_KEEP;
  kart.speed *= T.TOLL_SPRAY_KEEP;
  kart.cancelBoost();
  if (T.TOLL_SPRAY_TIME > late) kart.applySlow(T.TOLL_SPRAY_TIME - late, T.TOLL_SPRAY_SLOW);
}

export class TollSystem {
  /** Distance signée (m) au portique au pas précédent. */
  private readonly last: Float64Array;
  private readonly immune: Float64Array;
  /** Prochain passage offert. */
  private readonly free: Uint8Array;

  constructor(
    private readonly track: TrackData,
    private readonly racers: readonly RacerState[],
    private readonly karts: readonly Kart[],
    private readonly host: TollHost,
  ) {
    this.last = new Float64Array(karts.length).fill(Infinity);
    this.immune = new Float64Array(karts.length);
    this.free = new Uint8Array(karts.length);
  }

  step(dt: number): void {
    const toll = this.track.toll;
    if (!toll?.enabled) return;
    for (let i = 0; i < this.karts.length; i++) {
      const k = this.karts[i];
      if (this.immune[i] > 0) this.immune[i] = Math.max(0, this.immune[i] - dt);
      let d = k.trackT - toll.t;
      d = (d - Math.round(d)) * this.track.length;
      const before = this.last[i];
      this.last[i] = d;
      // Franchi dans le bon sens, en roulant : ni replacement, ni échange de places.
      if (!(before < 0 && d >= 0 && d - before < T.TOLL_STEP_MAX)) continue;
      const lat = this.track.project(k.position).lateral;
      if (lat < toll.from || lat > toll.to) continue;
      this.cross(i, k);
    }
  }

  private cross(i: number, k: Kart): void {
    if (this.racers[i].finished || this.immune[i] > 0 || k.respawnTime > 0 || k.protectTime > 0 || k.untouchable || k.glideFlight || this.host.towed?.(i)) return;
    if (this.host.pay(i, T.TOLL_PRICE)) {
      this.free[i] = 0;
      this.immune[i] = T.TOLL_IMMUNITY_TIME;
      this.host.emit(i, TOLL_PAID);
      return;
    }
    if (this.free[i]) {
      this.free[i] = 0;
      return;
    }
    const guard = this.host.guard?.(this.racers[i].id) ?? 'none';
    if (guard === 'ignored') return;
    this.immune[i] = T.TOLL_IMMUNITY_TIME;
    if (guard === 'none') {
      this.free[i] = 1;
      sprayKart(k);
    }
    this.host.emit(i, guard === 'none' ? TOLL_WET : TOLL_PARRIED);
  }
}
