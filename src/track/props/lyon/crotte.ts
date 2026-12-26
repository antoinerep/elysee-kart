/**
 * Lyon — la crotte géante (`common/crotte.ts`) : posée sur le toit de l'immeuble peint, au-dessus de l'entrée du tunnel de
 * la Croix-Rousse, donc droit devant au départ et à chaque tour. Fondue dans le décor fixe : la nuit, `fete.ts` l'éclaire.
 */
import type * as THREE from 'three';
import { crotteMatrix, crotteShapes, markCrotte } from '../common/crotte';
import type { Kit } from './kit';

/** Milieu du toit, tourné vers la ligne de départ (+z). `size` = hauteur de la spirale (m). */
export const CROTTE = { x: 40, z: -63, size: 19.5 } as const;

type Heights = { heightAt(x: number, z: number): number };

/** Dessus du toit de l'immeuble peint (19 m de haut, posé sur la colline). */
export const crotteY = (hf: Heights): number => hf.heightAt(CROTTE.x, CROTTE.z) + 19.4;

export function buildCrotte(kit: Kit, hf: Heights): void {
  crotteShapes((g, m, color) => kit.put(g, 0, 0, 0, 1, 1, 1, color, 0, m), crotteMatrix(CROTTE.x, crotteY(hf), CROTTE.z, [CROTTE.x, 0]), CROTTE.size);
}

export function markLyonCrotte(root: THREE.Object3D, hf: Heights): void {
  markCrotte(root, CROTTE.x, crotteY(hf), CROTTE.z, CROTTE.size);
}
