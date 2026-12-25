/**
 * Paris — atlas unique des façades « de fond » (ville et Louvre) et des deux enseignes : une seule texture au lieu de
 * quatre. Rangement serré, dessiné à 85 % (18 à 20 px par mètre). Commun à tout le circuit,
 * redessiné pour le suivant (`sharedTexture`).
 */
import { sharedTexture } from '../../../core/trackMemory';
import { createFacadeAtlas, type FacadeAtlas } from '../common/facadeAtlas';
import { AGENCY_CELL } from './agency';
import { DOUANE_CELLS } from './douane';
import { LOUVRE_CELLS } from './louvre';
import { PASSAGE_CELL } from './passage';
import { TOWN_CELLS } from './town';

const SCALE = 0.85;

function draw(): FacadeAtlas {
  const scaled = { ...TOWN_CELLS, ...LOUVRE_CELLS };
  for (const [k, c] of Object.entries(scaled)) scaled[k] = { ...c, w: Math.ceil(c.w * SCALE), h: Math.ceil(c.h * SCALE) };
  return createFacadeAtlas({ ...scaled, passage: PASSAGE_CELL, agency: AGENCY_CELL, ...DOUANE_CELLS }, { width: 1276, height: 938 });
}

export const parisAtlas = sharedTexture(draw, (a) => a.texture);
