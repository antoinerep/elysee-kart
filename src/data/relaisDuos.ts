/** Mode Relais (docs/mode-relais.md §6) : les 21 duos de bots, chaque pilote une seule fois. Noms affichés : `ui/relaisTexts.ts`. */
export const RELAIS_DUOS = [
  { id: 'passation', drivers: ['hollande', 'macron'] },
  { id: 'chancellerie', drivers: ['merkel', 'merz'] },
  { id: 'loupsDeMer', drivers: ['philippe', 'washington'] },
  { id: 'selfie', drivers: ['bardella', 'attal'] },
  { id: 'barriereTapis', drivers: ['lepen', 'lisnard'] },
  { id: 'union', drivers: ['melenchon', 'glucksmann'] },
  { id: 'fromagePotager', drivers: ['roussel', 'tondelier'] },
  { id: 'paveTirade', drivers: ['zemmour', 'villepin'] },
  { id: 'piquetMobile', drivers: ['arthaud', 'poutou'] },
  { id: 'judoJogging', drivers: ['riner', 'sarkozy'] },
  { id: 'siffletCarton', drivers: ['retailleau', 'joly'] },
  { id: 'giteCouvert', drivers: ['boutin', 'hamon'] },
  { id: 'exRegionales', drivers: ['royal', 'pecresse'] },
  { id: 'pyrenees', drivers: ['lassalle', 'bayrou'] },
  { id: 'sortieOrbite', drivers: ['cheminade', 'dupontaignan'] },
  { id: 'camarades', drivers: ['laguiller', 'besancenot'] },
  { id: 'moustachePlume', drivers: ['bove', 'taubira'] },
  { id: 'grandEcart', drivers: ['hue', 'cope'] },
  { id: 'cohabitation', drivers: ['mitterrand', 'chirac'] },
  { id: 'bonnesManieres', drivers: ['giscard', 'balladur'] },
  { id: 'histoires', drivers: ['degaulle', 'coluche'] },
] as const satisfies readonly { id: string; drivers: readonly [string, string] }[];

export type RelaisDuoId = (typeof RELAIS_DUOS)[number]['id'];
