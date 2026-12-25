/**
 * Tempête (`TrackData.storm`) : karts qui passent dans une tarte ou un nuage de farine encore frais. Fonction pure des
 * marques et des positions : l'hôte juge tous les karts, un invité ses karts prédits, avec le même résultat.
 */
import type { TrackData } from '../core/types';
import type { Kart } from './Kart';
import { KART_RADIUS } from './tuning';

/** Au-dessus de cette hauteur (m), le kart passe par-dessus. */
const CLEAR_HEIGHT = 1.5;

/** `guarded(i)` : le kart i est protégé (le bouclier est consommé par l'appelant). */
export function resolveStorm(track: TrackData, karts: readonly Kart[], guarded: (i: number) => boolean): void {
  const storm = track.storm;
  if (!storm) return;
  for (let m = 0; m < storm.marks.length; m++) {
    const mark = storm.marks[m];
    if (mark.liveIn > 0 || mark.goneIn <= 0) continue;
    const reach = mark.radius + KART_RADIUS * 0.5;
    for (let i = 0; i < karts.length; i++) {
      const k = karts[i];
      const dx = k.position.x - mark.position.x;
      const dz = k.position.z - mark.position.z;
      if (dx * dx + dz * dz > reach * reach || Math.abs(k.position.y - mark.position.y) > CLEAR_HEIGHT) continue;
      if (k.creamTime > 0 || k.flourTime > 0 || k.untouchable || k.protectTime > 0 || k.respawnTime > 0 || guarded(i)) continue;
      k.splat(mark.kind);
    }
  }
}

/** Distances devant le kart (m) où l'on regarde si la rafale va le prendre. */
const GUST_AHEAD = [0, 18, 36] as const;

/** Sens de la rafale annoncée ou en cours pour ce kart : −1 pousse à gauche, 1 à droite, 0 rien à signaler (calme ou abri). */
export function gustSide(track: TrackData, kart: { readonly trackT: number; readonly trackTangent: { x: number; z: number } }): -1 | 0 | 1 {
  const storm = track.storm;
  if (!storm || storm.warn <= 0) return 0;
  let open = false;
  for (let i = 0; i < GUST_AHEAD.length; i++) open ||= storm.exposure(kart.trackT + GUST_AHEAD[i] / track.length) > 0.2;
  if (!open) return 0;
  return storm.dirX * -kart.trackTangent.z + storm.dirZ * kart.trackTangent.x >= 0 ? 1 : -1;
}
