/**
 * Atelier — nom libre d'un pilote perso (le SEUL texte libre) :
 * - alphabet restreint `NAME_ALPHABET` (lettres, accents français, chiffres, espace, - ' . ! ? &) : encodable sur
 *   7 bits par caractère, aucun emoji ni caractère de contrôle ;
 * - 1..CUSTOM_NAME_MAX caractères après nettoyage (espaces multiples réduits) ;
 * - gros mots, insultes et termes haineux refusés : filtre commun `src/text/wordFilter.ts` ;
 * - noms réservés : les personnalités du roster (un pilote perso est un personnage FICTIF, jamais une personne réelle).
 */
import { hasBadWord } from '../text/wordFilter';
import { CUSTOM_NAME_MAX } from '../physics/tuning';
import { t } from '../i18n';

/** Alphabet du nom ; l'indice 0 est réservé (fin de chaîne) dans l'encodage. */
export const NAME_ALPHABET =
  " ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-'.!?&àâäçéèêëîïôöùûüÿœæÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŸŒÆñÑß";

/** Nom par défaut (aussi utilisé quand un code importé porte un nom refusé). */
export const DEFAULT_CUSTOM_NAME = t('menu.customDriver');

/** Personnalités réelles du jeu : refusées comme nom de pilote perso (forme normalisée, nom de famille). */
const RESERVED_NAMES: readonly string[] = [
  'lepen', 'bardella', 'edouardphilippe', 'attal', 'retailleau', 'lisnard', 'melenchon', 'glucksmann',
  'roussel', 'zemmour', 'villepin', 'arthaud', 'riner', 'macron', 'merkel', 'merz',
  'hollande', 'poutou', 'boutin', 'lassalle', 'cheminade', 'washington',
  'segoleneroyal', 'sarkozy', 'bayrou', 'pecresse', 'dupontaignan', 'tondelier',
  'besancenot', 'laguiller', 'taubira',
  'coluche', 'balladur', 'degaulle', 'chirac', 'giscard', 'mitterrand',
  'donaldtrump',
];
/** Idem, mais comparés mot à mot : « Hamon » est aussi au milieu de « Chamonix », « Joly » est un nom courant, « Trump » commence « Trumpet ». */
const RESERVED_WORDS: readonly string[] = ['hamon', 'joly', 'bove', 'cope', 'hue', 'durif', 'trump'];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', '$': 's', '!': 'i' };

/** Minuscules sans accents, « leet » → lettres ; garde les espaces comme séparateurs de mots. */
function normalizeWords(s: string): string[] {
  const base = s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss');
  let out = '';
  for (const ch of base) out += LEET[ch] ?? (/[a-z]/.test(ch) ? ch : ' ');
  return out.split(/\s+/).filter((w) => w.length > 0);
}

/**
 * Nettoie une saisie : retire les caractères hors alphabet (’ → '), réduit les espaces, coupe à
 * CUSTOM_NAME_MAX caractères. Ne vérifie pas les mots interdits (voir `checkCustomName`).
 */
export function sanitizeCustomName(raw: string): string {
  let s = '';
  for (const ch of raw.replace(/[’`´]/g, "'").normalize('NFC')) if (NAME_ALPHABET.includes(ch)) s += ch;
  s = s.replace(/\s+/g, ' ').replace(/^ /, '');
  return [...s].slice(0, CUSTOM_NAME_MAX).join('');
}

export type NameProblem = 'empty' | 'tooLong' | 'charset' | 'banned' | 'reserved';

/** Message affiché pour chaque refus. */
export const NAME_PROBLEM_LABELS: Readonly<Record<NameProblem, string>> = {
  empty: t('name.empty'),
  tooLong: t('name.long', { n: CUSTOM_NAME_MAX }),
  charset: t('name.chars'),
  banned: t('name.banned'),
  reserved: t('name.real'),
};

/** Vérifie un nom (déjà nettoyé ou non) : null si accepté, sinon la raison du refus. */
export function checkCustomName(name: string): NameProblem | null {
  const t = name.trim();
  if (t.length === 0) return 'empty';
  const chars = [...t];
  if (chars.length > CUSTOM_NAME_MAX) return 'tooLong';
  for (const ch of chars) if (!NAME_ALPHABET.includes(ch)) return 'charset';
  const words = normalizeWords(t);
  const joined = words.join('');
  if (hasBadWord(t)) return 'banned';
  for (const w of words) if (RESERVED_WORDS.includes(w)) return 'reserved';
  for (const r of RESERVED_NAMES) if (joined.includes(r)) return 'reserved';
  return null;
}

/** true si le nom est acceptable tel quel. */
export function isCustomNameAllowed(name: string): boolean {
  return checkCustomName(name) === null;
}
