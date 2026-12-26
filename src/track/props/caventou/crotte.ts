/**
 * Caventou — la crotte géante (`common/crotte.ts`) : posée sur le toit de la grande barre, au-dessus du passage, donc en
 * pleine face en traversant le parking. Fondue dans la masse de la ville : aucun maillage de plus.
 */
import type * as THREE from 'three';
import { crotteMatrix, crotteShapes, markCrotte } from '../common/crotte';
import type { Mass } from './kit';
import { ars, TUNNEL } from './layout';

/** Hauteur de la spirale (m). */
const SIZE = 18;

/** `y` : dessus de l'acrotère. Tournée vers les karts, qui longent la barre depuis le nord. */
export function buildCrotte(mass: Mass, root: THREE.Object3D, y: number): void {
  const mid = (TUNNEL.lat0 + TUNNEL.lat1) / 2;
  const [x, z] = ars(TUNNEL.u, mid);
  crotteShapes((g, m, color) => mass.add(g, m, color), crotteMatrix(x, y, z, ars(TUNNEL.u + 1.5, mid - 1)), SIZE);
  markCrotte(root, x, y, z, SIZE);
}
