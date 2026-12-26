/**
 * Langues du jeu (français, anglais, allemand) — sans dépendance, utilisable sous Node (tests, scripts).
 *
 * Principe : la langue est choisie UNE fois, avant l'évaluation des modules du jeu (`src/boot.ts`,
 * `src/feedback/boot.ts`). Les constantes de module peuvent donc appeler `t()` : aucune recherche de texte ni
 * allocation dans la boucle chaude. Changer de langue = mémoriser le choix puis recharger la page (écran titre
 * ou Options), jamais pendant une course (cf. `choice.ts`).
 *
 * Le français est embarqué (langue source et repli) ; l'anglais et l'allemand sont des morceaux chargés à la demande.
 */
import { elideTemplate } from './elision';
import { fr } from './fr';
import type { Content } from './content/types';

export type Lang = 'fr' | 'en' | 'de';
/** Langues proposées (sélecteur, détection). */
export const LANGS: readonly Lang[] = ['fr', 'en', 'de'];
export const LANG_NAMES: Readonly<Record<Lang, string>> = { fr: 'Français', en: 'English', de: 'Deutsch' };

export type MessageKey = keyof typeof fr;
export type Messages = Record<MessageKey, string>;

/** Paramètres d'un texte, lus dans le texte français : `{nom}` ou `{n#tour|tours}` (accord selon `n`, sans l'afficher). */
type ParamNames<S extends string> = S extends `${string}{${infer P}}${infer R}` ? (P extends `${infer N}#${string}` ? N : P) | ParamNames<R> : never;
export type ParamsOf<K extends MessageKey> = { [P in ParamNames<(typeof fr)[K]>]: string | number };
type Args<K extends MessageKey> = [ParamNames<(typeof fr)[K]>] extends [never] ? [] : [params: ParamsOf<K>];

const LOCALES: Record<Lang, string> = { fr: 'fr-FR', en: 'en-GB', de: 'de-DE' };

let active: Lang = 'fr';
let dict: Messages = fr;
let extra: Content | null = null;

/** Langue affichée. */
export function getLang(): Lang {
  return active;
}

/** Contenus longs (dépêches, sous-titres) de la langue active ; null en français (textes dans `src/data`). */
export function langContent(): Content | null {
  return extra;
}

/** Installe une langue déjà chargée (démarrage, tests). */
export function setMessages(lang: Lang, messages: Messages = fr, content: Content | null = null): void {
  active = lang;
  dict = messages;
  extra = content;
}

const TOKEN = /\{(\w+)(?:#([^|}]*)\|([^}]*))?\}/g;

/** Pluriel : le français compte 0 et 1 au singulier, l'anglais et l'allemand seulement 1. */
export function isSingular(n: number, lang: Lang = active): boolean {
  return lang === 'fr' ? Math.abs(n) < 2 : Math.abs(n) === 1;
}

export function format(text: string, params: Readonly<Record<string, string | number>> | undefined, lang: Lang = active): string {
  if (!params) return text;
  const source = lang === 'fr' ? elideTemplate(text, params) : text;
  return source.replace(TOKEN, (_m, name: string, one: string | undefined, many: string | undefined) => {
    const v = params[name];
    if (one !== undefined) return isSingular(Number(v), lang) ? one : (many ?? '');
    return typeof v === 'number' ? fmtNumber(v, lang) : String(v);
  });
}

/** Texte `key` dans la langue active. Clé inconnue ou paramètre manquant = erreur de compilation. */
export function t<K extends MessageKey>(key: K, ...args: Args<K>): string {
  return format(dict[key], args[0] as Record<string, string | number> | undefined);
}

/** Nombre lisible, sans séparateur de milliers : « 1,35 » / « 1.35 ». */
export function fmtNumber(n: number, lang: Lang = active): string {
  const s = String(n);
  return lang === 'en' ? s : s.replace('.', ',');
}

/** Nombre à `digits` décimales. */
export function fmtFixed(n: number, digits: number, lang: Lang = active): string {
  const s = n.toFixed(digits);
  return lang === 'en' ? s : s.replace('.', ',');
}

/** Pourcentage : « 40 % » en français et en allemand, « 40% » en anglais. */
export function fmtPercent(n: number | string, lang: Lang = active): string {
  const s = typeof n === 'number' ? fmtNumber(n, lang) : n;
  return lang === 'en' ? `${s}%` : `${s} %`;
}

/** Rang : « 1er », « 2e » / « 1st », « 2nd » / « 1. ». */
export function ordinal(n: number, lang: Lang = active): string {
  if (lang === 'de') return `${n}.`;
  if (lang === 'fr') return n === 1 ? '1er' : `${n}e`;
  const d = n % 100;
  const u = n % 10;
  return `${n}${d >= 11 && d <= 13 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th'}`;
}

export function locale(lang: Lang = active): string {
  return LOCALES[lang];
}

export function fmtDate(d: number | Date): string {
  return new Date(d).toLocaleDateString(locale());
}

export function fmtTimeOfDay(d: number | Date): string {
  return new Date(d).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
}

/** Texte d'une clé calculée (ville, variante…) ; null si elle n'existe pas. */
export function tIf(key: string): string | null {
  return Object.prototype.hasOwnProperty.call(dict, key) ? dict[key as MessageKey] : null;
}

/** Texte français d'une clé : ce que les voix prononcent (identique dans toutes les langues). */
export function tFrench<K extends MessageKey>(key: K, ...args: Args<K>): string {
  return format(fr[key], args[0] as Record<string, string | number> | undefined, 'fr');
}
