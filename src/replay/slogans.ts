/**
 * Mode photo — slogans d'« affiche de campagne » : « VOTEZ <PILOTE> » + une tirade de kart bon enfant.
 * Satire légère (jamais de contenu haineux) ; la réplique du pilote est parfois reprise.
 */

export const TIRADES: readonly string[] = [
  'Le changement, c’est dans le prochain virage !',
  'Un drift d’avance sur le programme',
  'Plus rapide qu’une réforme des retraites',
  'Ni à gauche, ni à droite : à fond !',
  'Le mini-turbo pour tous',
  'Promis, pas de 49.3 dans les chicanes',
  'Ensemble, prenons la corde !',
  'Un kart, une voix, zéro frein',
  'La vitesse, c’est maintenant',
  'Le seul programme qui tient ses virages',
  'Pour une France qui dérape… avec style',
  'Mes adversaires ? Dans mon rétroviseur',
  'Je ne lâcherai rien (sauf des tracts)',
  'Le pouvoir d’achat… de mini-turbos',
  'Une majorité absolue au premier tour de piste',
  'Ma ligne politique ? La trajectoire idéale',
];

export interface SloganParts {
  title: string;
  tirade: string;
}

/**
 * Slogan pour `name` : `index` choisit la tirade (aléatoire si absent) ; la réplique du pilote (`catchphrase`)
 * est utilisée pour l'index 0 mod (TIRADES.length + 1) quand elle existe.
 */
export function makeSlogan(name: string, catchphrase?: string | null, index?: number): SloganParts {
  const n = TIRADES.length + (catchphrase ? 1 : 0);
  const i = index === undefined ? Math.floor(Math.random() * n) : ((index % n) + n) % n;
  const tirade = catchphrase && i === TIRADES.length ? catchphrase : TIRADES[i % TIRADES.length];
  return { title: `VOTEZ ${name.toUpperCase()}`, tirade };
}

/** Texte complet « VOTEZ X — tirade ». */
export function sloganText(p: SloganParts): string {
  return `${p.title} — ${p.tirade}`;
}
