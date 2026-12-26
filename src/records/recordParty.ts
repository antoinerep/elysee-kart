/** Annonce d'un record : l'enregistrement ne change pas, seule la fête dépend du résultat. */

/** Places qui méritent la grande annonce même sans temps à battre. */
export const PARTY_RANKS = 3;

/**
 * Grande annonce : un temps déjà enregistré vient d'être battu, ou le joueur finit dans les trois premiers. Sinon, mention
 * discrète. `previous` : record d'avant la course (null = aucun). `rank` : place à l'arrivée (Infinity = encore en course).
 */
export function celebratesRecord(previous: number | null, rank: number): boolean {
  return previous !== null || rank <= PARTY_RANKS;
}
