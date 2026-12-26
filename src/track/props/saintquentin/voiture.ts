/** Saint-Quentin : voiture garée très légère, sans marque. La teinte d'instance ne marque que la carrosserie blanche. */
import * as THREE from 'three';
import { Mass } from '../caventou/kit';
import { plain } from '../caventou/props';

export function smallCar(): THREE.BufferGeometry {
  const m = new Mass();
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  /** Tronc de pyramide sans dessous : base puis dessus (demi-largeur, z arrière, z avant). */
  const block = (y0: number, b: readonly [number, number, number], y1: number, t: readonly [number, number, number], side: number, top: number): void => {
    const q = (y: number, [w, z0, z1]: readonly [number, number, number]): THREE.Vector3[] => [V(-w, y, z0), V(w, y, z0), V(w, y, z1), V(-w, y, z1)];
    const [lo, hi] = [q(y0, b), q(y1, t)];
    const out = [V(0, 0.2, -1), V(1, 0.2, 0), V(0, 0.2, 1), V(-1, 0.2, 0)];
    for (let i = 0; i < 4; i++) m.poly([lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]], side, out[i]);
    m.poly(hi, top, V(0, 1, 0));
  };
  block(0.3, [0.84, -1.98, 1.98], 0.92, [0.8, -1.88, 1.82], 0xffffff, 0xffffff);
  block(0.92, [0.76, -1.75, 1.0], 1.48, [0.62, -1.4, 0.3], 0x20262c, 0xffffff);
  const quad = (x0: number, x1: number, y0: number, y1: number, z: number, c: number): void => m.poly([V(x0, y0, z), V(x1, y0, z), V(x1, y1, z), V(x0, y1, z)], c, V(0, 0, z));
  quad(-0.8, 0.8, 0.3, 0.46, 2, 0x2a2e33);
  quad(-0.8, 0.8, 0.3, 0.46, -2, 0x2a2e33);
  for (const s of [-1, 1]) {
    quad(s * 0.58 - 0.18, s * 0.58 + 0.18, 0.62, 0.78, 1.93, 0xf6f3df);
    quad(s * 0.66 - 0.12, s * 0.66 + 0.12, 0.6, 0.84, -1.97, 0xb3262a);
    for (const z of [1.25, -1.25]) m.poly(Array.from({ length: 7 }, (_, k) => V(s * 0.87, 0.33 + 0.33 * Math.sin((k * 2 * Math.PI) / 7), z + 0.33 * Math.cos((k * 2 * Math.PI) / 7))), 0x17181b, V(s, 0, 0));
  }
  return plain(m);
}
