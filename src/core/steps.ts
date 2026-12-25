/**
 * Travail long découpé : chaque `yield` est un endroit où l'on peut rendre la main au jeu, ou s'arrêter pour de bon. Entre deux
 * étapes, la démo du menu ou une autre construction peut tourner : ne jamais garder une valeur dans un vecteur temporaire
 * de module, ni laisser un réglage de module modifié, de part et d'autre d'un `yield`.
 */
export type Steps<T> = Generator<void, T>;

/** Les mêmes étapes ; `done` reçoit leur durée cumulée (ms), sans le temps passé ailleurs entre deux étapes. */
export function* timedSteps<T>(steps: Steps<T>, done: (ms: number) => void): Steps<T> {
  for (let ms = 0; ; ) {
    const t0 = performance.now();
    const r = steps.next();
    ms += performance.now() - t0;
    if (r.done) {
      done(ms);
      return r.value;
    }
    yield;
  }
}

/** Déroule une construction d'une traite. */
export function runSteps<T>(steps: Steps<T>): T {
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}
