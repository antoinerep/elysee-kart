/**
 * Minuterie dans un Worker : contrairement à `requestAnimationFrame` (arrêté) et à `setInterval` (ralenti à 1 Hz),
 * elle continue quand l'onglet passe en arrière-plan. L'hôte simule la course de tous : sans elle, changer d'onglet
 * après son arrivée figerait la course de ceux qui roulent encore.
 */
import { NET_BACKGROUND_TICK_MS } from '../physics/tuning';

/** Appelle `fn` tant que l'onglet est masqué ; renvoie la fonction d'arrêt. */
export function startBackgroundTicker(fn: () => void): () => void {
  let worker: Worker | null = null;
  const stop = (): void => {
    worker?.terminate();
    worker = null;
  };
  const update = (): void => {
    if (!document.hidden) return stop();
    if (worker) return;
    try {
      const url = URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${NET_BACKGROUND_TICK_MS})`], { type: 'text/javascript' }));
      worker = new Worker(url);
      URL.revokeObjectURL(url);
      worker.onmessage = fn;
    } catch {
      worker = null; // pas de Worker : comportement antérieur
    }
  };
  document.addEventListener('visibilitychange', update);
  update();
  return () => {
    document.removeEventListener('visibilitychange', update);
    stop();
  };
}
