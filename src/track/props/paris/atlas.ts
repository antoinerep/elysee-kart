/**
 * Paris — atlas unique des façades « de fond » (ville et Louvre) et des deux enseignes : une seule texture au lieu de
 * quatre. Rangement serré, dessiné à 85 % (18 à 20 px par mètre). Créé une fois, partagé par toutes les variantes.
 */
import { createFacadeAtlas, type FacadeAtlas } from '../common/facadeAtlas';
import { AGENCY_CELL } from './agency';
import { LOUVRE_CELLS } from './louvre';
import { PASSAGE_CELL } from './passage';
import { TOWN_CELLS } from './town';

const SCALE = 0.85;

let atlas: FacadeAtlas | null = null;

export function parisAtlas(): FacadeAtlas {
  const scaled = { ...TOWN_CELLS, ...LOUVRE_CELLS };
  for (const [k, c] of Object.entries(scaled)) scaled[k] = { ...c, w: Math.ceil(c.w * SCALE), h: Math.ceil(c.h * SCALE) };
  return (atlas ??= createFacadeAtlas({ ...scaled, passage: PASSAGE_CELL, agency: AGENCY_CELL }, { width: 1240, height: 938 }));
}
