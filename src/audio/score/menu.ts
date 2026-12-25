/**
 * Musique du menu : deux propositions, une seule jouée. Pour passer à l'autre, changer `MENU_CHOICE` (rien d'autre).
 *  - `cafe`   : « Un allongé, s'il vous plaît » (café du coin, piano feutré, guitare, contrebasse, balais, accordéon) ;
 *  - `jardin` : « Les chaises vertes » (jardin public, harpe, pizzicatos, clarinette, flûte).
 */
import type { MenuPiece } from '../menu/menuArranger';
import { CAFE } from './menuCafe';
import { JARDIN } from './menuJardin';

export const MENU_PIECES: Readonly<Record<MenuPiece['id'], MenuPiece>> = { cafe: CAFE, jardin: JARDIN };

export const MENU_CHOICE: MenuPiece['id'] = 'cafe';
