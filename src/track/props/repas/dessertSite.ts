/** Repas présidentiel, « Le dessert » — places de la pièce montée, du chef, des serveurs, du chariot, des souris et de la chantilly. */

/** Pièce montée : centre (m), rayon du plat, rayon du premier étage, hauteur du gâteau. */
export const CAKE_SITE = { x: 54, z: -138, r: 20, base: 16.5, h: 82 } as const;
/** Miroir du mur sud où elle se reflète, pour ceux qui roulent vers le sud. */
export const SOUTH_MIRROR = { x: 10, y0: -8, w: 92, h: 122 } as const;
/** Miroir du mur ouest, pour ceux qui franchissent le vide. */
export const WEST_MIRROR = { z: 160, y0: -8, w: 92, h: 122 } as const;
/** Chef pâtissier, debout dans le vide du U à côté de son œuvre. */
export const CHEF = { x: 0, z: -122 } as const;
/** Serveurs debout sur le parquet, derrière les convives (x, z) ; ils regardent la table. */
export const WAITERS: ReadonlyArray<readonly [number, number]> = [[178, 0], [-178, 0], [178, 118], [-178, 118], [178, -128], [-178, -128], [-62, -302], [36, -302]];
/** Chariot des desserts : va-et-vient au bout de la table (m, s). */
export const CART = { z: 296, half: 118, period: 46 } as const;
/** Courses des souris : une ligne droite sur la nappe, derrière le mur de piste. */
export const MOUSE_LANE: ReadonlyArray<{ x0: number; x1: number; z: number }> = [{ x0: -48, x1: 12, z: -179 }, { x0: -74, x1: -14, z: -40 }];
/** Flaques de chantilly : abscisse (m) et côté (− gauche, + droite). Lignes droites, loin des sauts, boîtes, pads et verres. */
export const CREAM: ReadonlyArray<{ s: number; side: 1 | -1 }> = [{ s: 52, side: 1 }, { s: 703, side: -1 }, { s: 976, side: 1 }, { s: 1348, side: 1 }];
