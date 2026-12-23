/** Noms affichés à partir d'identifiants (circuits, variantes, catégories) : les données du jeu gardent leurs identifiants. */
import type { CharacterDef } from '../core/types';
import { langContent, t, tIf } from './core';
import type { RosterText } from './content/types';

export function cityName(trackId: string, fallback: string): string {
  return tIf(`city.${trackId}`) ?? fallback;
}

export function trackName(trackId: string, fallback: string): string {
  return tIf(`track.${trackId}`) ?? fallback;
}

export function variantName(id: string, fallback: string): string {
  return tIf(`variant.${id}`) ?? fallback;
}

/** Gabarit d'un pilote (« lourd » reste l'identifiant de `CharacterDef.category`). */
export function categoryName(id: string): string {
  return tIf(`cat.${id}`) ?? id;
}

/** « J1 » / « P1 » / « S1 » (indice 0 ou 1). */
export function playerTag(i: number): string {
  return i === 0 ? t('player.short1') : t('player.short2');
}

/** Nom complet d'un circuit joint à un retour (`id` vide = hors circuit). */
export function trackLabel(id: string, fallback: string): string {
  return id ? trackName(id, fallback) : t('fb.general');
}

/**
 * Fiche d'un pilote dans la langue affichée. `CharacterDef` reste en français : le nom de la signature sert aussi de
 * libellé d'événement en ligne.
 */
const rosterText = (id: string): RosterText | undefined => langContent()?.roster[id];

export function characterStatus(c: CharacterDef): string {
  return rosterText(c.id)?.status ?? c.status;
}

export function sigName(c: CharacterDef): string {
  return rosterText(c.signature.id)?.sig ?? c.signature.name;
}

export function sigShort(c: CharacterDef): string {
  return rosterText(c.signature.id)?.short ?? c.signature.short ?? c.signature.name;
}

export function sigDescription(c: CharacterDef): string {
  return rosterText(c.signature.id)?.description ?? c.signature.description;
}

/** Nom d'un raccourci (dépêches) ; absent de la table = nom propre gardé tel quel. */
export function shortcutName(name: string): string {
  return langContent()?.shortcuts[name] ?? name;
}
