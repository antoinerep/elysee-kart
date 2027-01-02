/**
 * Fiches des villes (menu, salon, records) : dans le premier téléchargement, sans le code des circuits.
 * Chaque ville réexporte la sienne (`export const meta = cityMeta('lyon')`). Ordre = ordre du menu.
 */
import type { TrackVariantId } from '../core/types';

/**
 * Difficulté d'un circuit, d'après les mesures de `scripts/vignettes.mjs` : facile = chaussée de 18 m, aucun virage serré
 * (rayon < 18 m) et au plus 700° de virages par km ; difficile = moins de 13 m ; très difficile = le vide au bord ; moyen = le reste.
 */
export type TrackLevel = 'easy' | 'medium' | 'hard' | 'veryHard';

export interface TrackMeta {
  id: string;
  name: string;
  city: string;
  country: 'FR' | 'DE' | 'IT' | 'BE' | 'GB';
  /** Milestone de livraison prévu. */
  milestone: 'M1' | 'M3' | 'M4' | 'M7';
  /** Variantes spéciales construites par la ville (`'night'`, `'rain'`, `'strike'`, `'braderie'`, `'hafenfest'`, `'conscrits'`, `'burle'`, `'concert'`, `'carnaval'`, `'acqua'`, `'noel'`, `'couronnement'`, `'ecole'`, `'oldtimer'`, `'sardine'`, `'antique'`, `'fleurs'`, `'dessert'`, `'nuit89'`, `'vernissage'`). Le miroir est implicite. */
  variants?: TrackVariantId[];
  /** Difficulté affichée dans le menu (ajout agent-engine-dev). */
  level: TrackLevel;
  /** Le circuit a une règle de chute (`TrackData.fall`) : le menu montre le réglage « En cas de chute » (ajout agent-engine-dev). */
  fall?: true;
  /** Course simple, contre-la-montre et Coalitions seulement : ni salon en ligne, ni tirage au hasard, ni Relais, ni Conjugaison (`Menus.reserved`, `main.ts`). */
  raceOnly?: true;
}

export const CITY_METAS: TrackMeta[] = [
  { id: 'lyon', name: 'Circuit des Deux Fleuves', city: 'Lyon', country: 'FR', milestone: 'M3', level: 'medium', variants: ['night'] },
  { id: 'hambourg', name: 'Hafen Grand Prix', city: 'Hambourg', country: 'DE', milestone: 'M3', level: 'easy', variants: ['rain', 'hafenfest'] },
  { id: 'monistrol', name: 'Sentiers du Bilhard', city: 'Monistrol-sur-Loire', country: 'FR', milestone: 'M3', level: 'medium', variants: ['conscrits', 'burle'] },
  { id: 'lille', name: 'Pavés du Nord', city: 'Lille', country: 'FR', milestone: 'M3', level: 'medium', variants: ['braderie'] },
  { id: 'paris', name: 'Grand Prix de l\u2019Étoile', city: 'Paris', country: 'FR', milestone: 'M4', level: 'medium', variants: ['strike'] },
  { id: 'rome', name: 'Circuito dei Sette Colli', city: 'Rome', country: 'IT', milestone: 'M4', level: 'medium', variants: ['antique'] },
  { id: 'berlin', name: 'Spree Express', city: 'Berlin', country: 'DE', milestone: 'M4', level: 'easy', variants: ['nuit89'] },
  { id: 'marseille', name: 'Corniche de la Bonne Mère', city: 'Marseille', country: 'FR', milestone: 'M7', level: 'medium', variants: ['sardine'] },
  { id: 'bruxelles', name: 'Rallye de la Grand-Place', city: 'Bruxelles', country: 'BE', milestone: 'M7', level: 'easy', variants: ['fleurs'] },
  { id: 'londres', name: 'Thames Tour', city: 'Londres', country: 'GB', milestone: 'M7', level: 'easy', variants: ['couronnement'] },
  { id: 'venise', name: 'Gran Premio dei Canali', city: 'Venise', country: 'IT', milestone: 'M7', level: 'medium', variants: ['carnaval', 'acqua'] },
  { id: 'repas', name: 'Repas présidentiel', city: 'Palais de l\u2019Élysée', country: 'FR', milestone: 'M7', level: 'medium', variants: ['dessert'] },
  { id: 'chambre', name: 'La Chambre', city: 'Chambre d\u2019enfant', country: 'FR', milestone: 'M7', level: 'medium', variants: ['noel'] },
  { id: 'caventou', name: 'Caventou', city: 'Lille-Sud', country: 'FR', milestone: 'M7', level: 'hard', variants: ['ecole'] },
  { id: 'stadtpark', name: 'Stadtpark', city: 'Hambourg Parc Planétarium', country: 'DE', milestone: 'M7', level: 'hard', variants: ['oldtimer'] },
  { id: 'musee', name: 'Nuit au Lou-vroum', city: 'Musée endormi', country: 'FR', milestone: 'M7', level: 'medium', variants: ['vernissage'] },
  { id: 'stade', name: 'Le Grand Stade', city: 'Soir de match', country: 'FR', milestone: 'M7', level: 'medium', variants: ['concert'] },
  { id: 'saintquentin', name: 'Saint-Quentin', city: 'Rue Mulot', country: 'FR', milestone: 'M7', level: 'hard' },
  { id: 'saintefoy', name: 'Les hauteurs', city: 'Sainte-Foy-lès-Lyon', country: 'FR', milestone: 'M7', level: 'medium' },
  { id: 'marches', name: 'Les Marches du pouvoir', city: 'Le Sommet', country: 'FR', milestone: 'M7', level: 'veryHard', fall: true, raceOnly: true, variants: ['tempete'] },
];

export function cityMeta(id: string): TrackMeta {
  const m = CITY_METAS.find((c) => c.id === id);
  if (!m) throw new Error(`Ville inconnue : ${id}`);
  return m;
}
