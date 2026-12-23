/**
 * Repérage des plantages : un téléphone à court de mémoire tue la page sans prévenir (ni `pagehide`, ni erreur). Une
 * marque est posée pendant la course et retirée à toute sortie normale ; la retrouver au démarrage trahit un arrêt brutal.
 */
export const RUN_KEY = 'elysee-kart.run';
/** Au-delà (ms), la marque ne dit plus rien : batterie vide, appareil éteint, autre onglet. */
export const RUN_FRESH_MS = 120_000;
/** Rythme de mise à jour de la marque (ms). */
const RUN_BEAT_MS = 3000;

export interface RunMark {
  track: string;
  mode: string;
  at: number;
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Course interrompue brutalement lors de la visite précédente, ou null. Efface la marque. */
export function takeCrash(store: Store, now: number): RunMark | null {
  try {
    const raw = store.getItem(RUN_KEY);
    store.removeItem(RUN_KEY);
    const m = raw ? (JSON.parse(raw) as Partial<RunMark>) : null;
    if (!m || typeof m.track !== 'string' || typeof m.mode !== 'string' || typeof m.at !== 'number') return null;
    const age = now - m.at;
    return age >= 0 && age < RUN_FRESH_MS ? { track: m.track, mode: m.mode, at: m.at } : null;
  } catch {
    return null; // stockage refusé ou marque illisible
  }
}

/** Tient la marque à jour ; `run` renvoie la course en cours, ou null dans les menus. */
export function watchRun(store: Store, run: () => Omit<RunMark, 'at'> | null): void {
  const clear = (): void => {
    try {
      store.removeItem(RUN_KEY);
    } catch {
      /* stockage refusé */
    }
  };
  const beat = (): void => {
    const r = document.hidden ? null : run(); // en arrière-plan, le système peut fermer la page : ce n'est pas un plantage
    if (!r) return clear();
    try {
      store.setItem(RUN_KEY, JSON.stringify({ ...r, at: Date.now() }));
    } catch {
      /* stockage plein ou refusé */
    }
  };
  setInterval(beat, RUN_BEAT_MS);
  addEventListener('pagehide', clear);
  document.addEventListener('visibilitychange', beat);
}
