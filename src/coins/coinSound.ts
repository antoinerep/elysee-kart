/**
 * Bip de pièce minimal (Web Audio) : AudioEngine n'expose pas de SFX « coin ». On réutilise son contexte et
 * son bus de voix (suit le volume SFX et la coupure du son) ; silencieux si l'audio n'est pas débloqué.
 */
import type { AudioEngine } from '../audio/AudioEngine';

/** `gain` 0..1 ; `loss` = petit glissando descendant (pièces perdues). */
export function playCoinSound(audio: AudioEngine, loss = false, gain = 0.18): void {
  try {
    const ctx = audio.context;
    const out = audio.voiceOutput();
    if (!ctx || !out || ctx.state !== 'running' || audio.isMuted) return;
    const t = ctx.currentTime + 0.005;
    const notes = loss ? [1318.5, 987.8, 659.3] : [987.8, 1318.5];
    const step = loss ? 0.06 : 0.07;
    for (let i = 0; i < notes.length; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(notes[i], t + i * step);
      const t0 = t + i * step;
      const dur = i === notes.length - 1 ? 0.22 : step;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gain, t0 + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g);
      g.connect(out);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
      o.onended = () => {
        o.disconnect();
        g.disconnect();
      };
    }
  } catch {
    /* silencieux */
  }
}
