/**
 * Son de pièce : délègue à `AudioEngine.playCoin` (ding cristallin, série montante ; suit le volume SFX
 * et la coupure du son). Silencieux si l'audio n'est pas débloqué.
 */
import type { AudioEngine } from '../audio/AudioEngine';

/** `loss` = petit glissando descendant (pièces perdues). `_gain` conservé pour compatibilité d'appel. */
export function playCoinSound(audio: AudioEngine, loss = false, _gain?: number): void {
  try {
    audio.playCoin(loss);
  } catch {
    /* silencieux */
  }
}
