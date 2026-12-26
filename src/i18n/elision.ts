/**
 * Élision française devant une valeur insérée dans un texte (nom de pilote, pseudo, pouvoir) :
 * « de {who} » → « d’Éric », « que {name} » → « qu’Emmanuel ». Sans dépendance.
 */

/** Prénoms et mots à h muet ; tout autre h est traité comme aspiré (Hollande, Hamon, Hue, pseudo inconnu). */
const H_MUET = /^h(adrien|ector|elene|eloise|enri|enry|enriette|erve|ilaire|ippolyte|omere|onore|orace|ortense|ubert|ugo|ugues|ologramme)(?![a-z])/;

/** Vrai si « de » et « que » s’élident devant ce mot. */
export function elides(word: string): boolean {
  const w = word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  // y : « d’Yves » devant une consonne, « de Yannick » devant une voyelle.
  return /^([aeiou]|œ|æ|y(?![aeiou]))/.test(w) || H_MUET.test(w);
}

const BEFORE_PARAM = /(?<![\p{L}\p{N}])([Dd]|[Qq]u)e \{(\w+)\}/gu;

/** Gabarit dont les « de {x} » et « que {x} » sont élidés selon la valeur de `x` (avant remplacement). */
export function elideTemplate(tpl: string, params: Readonly<Record<string, unknown>>): string {
  return tpl.replace(BEFORE_PARAM, (m, particle: string, name: string) => (elides(String(params[name] ?? '')) ? `${particle}’{${name}}` : m));
}
