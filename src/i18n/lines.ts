/**
 * Répliques des pilotes : la voix et l'expression d'origine restent telles quelles, seuls les textes affichés
 * (sous-titres, bulles, citations des fiches) sont traduits. Une VRAIE citation garde toujours l'original, suivi de
 * sa traduction signalée comme telle : jamais une traduction présentée comme ses mots.
 */
import { VERIFIED_QUOTES } from '../data/voiceLines';
import { langContent, t } from './core';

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
