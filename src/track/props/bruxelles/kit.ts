/**
 * Bruxelles — palette et utilitaires de modélisation.
 * Réutilise la boîte à outils low-poly de Hambourg (`PropKit`, découpe/recoloration de triangles)
 * et les utilitaires de Berlin (couleurs de sommets blanches, distance à une polyligne).
 */
export { PropKit, filterTriangles, recolorTriangles, triCountOf, placeY } from '../hambourg/kit';
export { whiteVertexColors, distToPolyline } from '../berlin/kit';

/**
 * Palette (docs/research-cities-3.md B2) : pierre claire, or, brique rouge-brun, pavé gris ; ciel
 * gris-laiteux, lumière douce, lampadaires chauds.
 */
export const BXP = {
  asphalt: 0x5d6168,
  cobble: 0x8e8b86,
  cobbleDark: 0x77746f,
  cobbleWarm: 0x9a9184,
  stone: 0xe2d8c3,
  stoneShade: 0xc4b79d,
  stoneDark: 0x9c8f78,
  gothic: 0xcdbb98,
  gothicShade: 0xa8987a,
  gold: 0xe2b23a,
  goldDeep: 0xc28f1c,
  brick: 0x9a4a32,
  brickDark: 0x7a3826,
  brickLight: 0xb4623f,
  slate: 0x4a5560,
  slateDark: 0x39424c,
  window: 0x34404c,
  windowWarm: 0xf3d58a,
  white: 0xf1eee6,
  cream: 0xeee2c6,
  black: 0x24262a,
  silver: 0xd9dee4,
  silverShade: 0xaab3bd,
  glass: 0x9cbfd0,
  glassDark: 0x55717f,
  euBlue: 0x1f3f9a,
  euGold: 0xffcc00,
  beRed: 0xd2232a,
  beYellow: 0xf4c430,
  lawn: 0x6f9e4b,
  lawnDark: 0x5c8a3d,
  hedge: 0x4f7a37,
  trunk: 0x5a4330,
  water: 0x7aa2b8,
  lamp: 0x2d3136,
  fries: 0xf2c04a,
  waffle: 0xd59a44,
  chocolate: 0x5a3220,
} as const;
