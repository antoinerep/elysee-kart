/**
 * Répliques des pilotes : la voix et l'expression d'origine restent telles quelles, seuls les textes affichés
 * (sous-titres, bulles, citations des fiches) sont traduits. Une VRAIE citation garde toujours l'original, suivi de
 * sa traduction signalée comme telle : jamais une traduction présentée comme ses mots.
 */
import { ANNOUNCER_LINES, VERIFIED_QUOTES, VOICE_LINES, VOICE_PROFILES, subtitleFor, type AnnouncerKey } from '../data/voiceLines';
import { format, getLang, langContent, ordinal, t } from './core';
import { eventLabel } from './labels';

/** Slogans et formules réels (statut V ou P de docs/voice-lines.md) repris dans les répliques. */
const REAL_LINES: readonly string[] = [
  'Au nom du peuple !',
  'La France revient !',
  'Et à 80 kilomètres-heure, s’il vous plaît !',
  'Désmicardisé !',
  'Rétablir l’ordre, rétablir l’ordre, rétablir l’ordre !',
  'La République, c’est moi !',
  'La République, c’est moi ! Et le podium aussi !',
  'Ma personne est sacrée !',
  'Je ne regrette rien !',
  'Réveiller l’Europe !',
  'Un bon vin, une bonne viande, un bon fromage !',
  'Le défi des jours heureux !',
  'Ben voyons !',
  'C’est un vieux pays, la France !',
  'Travailleuses, travailleurs !',
  'Travailleuses, travailleurs : on a gagné !',
  'Je traverse la rue, je vous en trouve !',
  'Make our planet great again !',
  'Wir schaffen das !',
  'Das Internet ist für uns alle Neuland !',
  'Alternativlos !',
  'Sie kennen mich !',
  'Germany is back !',
  '… avec moi elle sera pliée en quatre !', // fin du slogan de Coluche (VERIFIED_QUOTES)
];

/** Minuscules, sans ponctuation ni espaces : compare une réplique et sa traduction, ou une citation du document. */
export function bare(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

const real = new Set([...REAL_LINES, ...VERIFIED_QUOTES.map((q) => q.quote)].map(bare));

export function isRealQuote(line: string): boolean {
  return real.has(bare(line));
}

/** Traductions ajoutées en cours de partie (répliques génériques des pilotes perso). */
const extra = new Map<string, string>();
export function addSubtitle(line: string, translated: string): void {
  extra.set(line, translated);
}

function translationOf(line: string): string | null {
  return langContent()?.subtitles[line] ?? extra.get(line) ?? null;
}

/** Texte affiché pour une réplique (sous-titre, émote). */
export function subtitleText(line: string): string {
  const text = translationOf(line);
  if (!text) return line;
  if (!isRealQuote(line) || bare(text) === bare(line)) return text;
  return t('line.translated', { line, text });
}

/** Bulle BD (place réduite) : une vraie citation reste en version originale. */
export function bubbleText(line: string): string {
  const text = translationOf(line);
  return text && (!isRealQuote(line) || bare(text) === bare(line)) ? text : line;
}

/** Réplique entre guillemets (fiches, tableau final) ; pour une vraie citation, seul l'original est entre guillemets. */
export function quoted(line: string): string {
  const text = translationOf(line);
  if (text && isRealQuote(line) && bare(text) !== bare(line)) return t('line.translated', { line: t('line.quote', { text: line }), text });
  return t('line.quote', { text: text ?? line });
}

/**
 * Sous-titre d'une réplique dite par `speakerId` (la voix, elle, ne change pas). Phrase déjà dite dans la langue
 * affichée (Washington en anglais) : telle quelle.
 */
export function spokenSubtitle(speakerId: string, line: string): string {
  const fr = subtitleFor(speakerId, line);
  if (getLang() === 'fr') return fr;
  if (translationOf(line)) return subtitleText(line);
  const spoken = VOICE_LINES[speakerId]?.lang?.[line] ?? VOICE_PROFILES[speakerId]?.lang;
  return spoken?.startsWith(getLang()) ? line : subtitleText(fr);
}

/** Sous-titre d'une annonce dite en français (`spoken` = gabarit tiré dans `ANNOUNCER_LINES`) ; null en français. */
export function announcementSubtitle(key: AnnouncerKey, spoken: string, vars: Readonly<Record<string, string | number>>): string | null {
  const c = langContent();
  if (!c) return null;
  const v: Record<string, string | number> = { ...vars };
  if (typeof vars.what === 'string') v.what = c.hitNames[vars.what] ?? eventLabel(vars.what);
  if (vars.n !== undefined) v.ord = ordinal(Number(vars.n));
  return format(c.announcer[key][(ANNOUNCER_LINES[key] as readonly string[]).indexOf(spoken)], v);
}
