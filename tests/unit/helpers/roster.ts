/**
 * Adversaires figés des courses jugées sur un seuil : sans eux, `RaceManager` les tire parmi tous les pilotes, et
 * l'arrivée d'un nouveau pilote change les courses d'un test qui n'a rien à voir avec lui.
 */

/** Pilotes présents au 25/12/2026, figés : ne pas compléter quand un pilote arrive. */
const POOL = [
  'lepen', 'philippe', 'attal', 'retailleau', 'melenchon', 'glucksmann', 'macron', 'merkel',
  'bardella', 'lisnard', 'roussel', 'zemmour', 'villepin', 'arthaud', 'riner', 'merz',
] as const;

/** `n` adversaires de `player`, la liste tournant d'une course `q` à l'autre. */
export function fixedOpponents(player: string, q = 0, n = 7): string[] {
  const others = POOL.filter((id) => id !== player);
  return Array.from({ length: Math.min(n, others.length) }, (_, i) => others[(i + q * 3) % others.length]);
}
