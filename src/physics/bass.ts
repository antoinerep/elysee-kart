/** Vagues de basses (`TrackData.bass`) : ce qu'une vue annonce au joueur. Le contact avec le kart est dans `Kart.bassStep`. */
import type { TrackData } from '../core/types';
import { BASS_SPEED } from './tuning';

/** On n'annonce que ce que le kart va croiser : distance (m) avant la portion touchée. */
const VIEW = 22;
/** « Saute ! » à moins de ce délai (s) du front. */
const NOW = 0.45;

/** 0 : rien ; 1 : vague annoncée devant ce kart ; 2 : elle arrive, c'est le moment de sauter. */
export function bassCue(track: TrackData, kart: { readonly trackT: number; readonly position: { x: number; z: number } }): 0 | 1 | 2 {
  const bass = track.bass;
  if (!bass) return 0;
  for (let i = 0; i < bass.waves.length; i++) {
    const w = bass.waves[i];
    if (w.warn <= 0 || kart.trackT < w.from - VIEW / track.length || kart.trackT > w.to) continue;
    const gap = Math.hypot(kart.position.x - w.x, kart.position.z - w.z) - w.front;
    if (w.front >= 0 && gap < -2) continue; // déjà passée
    return w.front >= 0 && gap < NOW * BASS_SPEED && kart.trackT >= w.from ? 2 : 1;
  }
  return 0;
}
