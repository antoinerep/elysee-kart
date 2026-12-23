import type { NewsKind } from '../../data/newsLines';

/** Fiche d'un pilote : statut et signature (nom, version courte « Nom — effet », effet chiffré). */
export interface RosterText {
  status: string;
  sig: string;
  short: string;
  description: string;
}

/** Textes longs d'une langue (hors français, dont la source est dans `src/data`). */
export interface Content {
  newsLines: Record<NewsKind, readonly string[]>;
  signatureLines: Readonly<Record<string, readonly string[]>>;
  /** Par circuit : lieu de la ville, puis lieux des zones dans l'ordre de `NEWS_TRACKS`. */
  newsPlaces: Readonly<Record<string, { city: string; zones: readonly string[] }>>;
  /** Fiches des pilotes par id. */
  roster: Readonly<Record<string, RosterText>>;
  /** Textes d'état du jeu en ligne : texte français (`{x}` = morceau variable) → traduction. */
  wire: Readonly<Record<string, string>>;
  /** Sous-titres : réplique française exacte (`VOICE_LINES`) → traduction. */
  subtitles: Readonly<Record<string, string>>;
}
