/**
 * Morceaux du jeu chargés à la demande (`import()`) : un seul téléchargement partagé entre les demandes simultanées,
 * nouveaux essais après un échec, et aucun échec mémorisé (une demande ultérieure repart de zéro).
 */

/** Attentes avant chaque nouvel essai (ms). */
export const CHUNK_RETRY_MS: readonly number[] = [400, 1500];

export interface Lazy<T> {
  /** null tant que le morceau n'est pas chargé. */
  readonly value: T | null;
  /** Rejette après les nouveaux essais (hors ligne, ou fichier retiré par une nouvelle publication). */
  load(): Promise<T>;
}

export function lazy<T>(get: () => Promise<T>, waits: readonly number[] = CHUNK_RETRY_MS): Lazy<T> {
  let value: T | null = null;
  let pending: Promise<T> | null = null;
  const attempt = async (): Promise<T> => {
    for (let i = 0; ; i++) {
      try {
        return (value = await get());
      } catch (err) {
        if (i >= waits.length) throw err;
        await new Promise((r) => setTimeout(r, waits[i]));
      }
    }
  };
  return {
    get value() {
      return value;
    },
    load: () =>
      value !== null
        ? Promise.resolve(value)
        : (pending ??= attempt().finally(() => {
            pending = null;
          })),
  };
}
