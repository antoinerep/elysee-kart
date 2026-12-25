/** Nuit au Lou-vroum — sculptures (inventées par nous d'après des types anciens), toutes drapées, en primitives. */
import * as THREE from 'three';
import { MU, V, frame, type PropKit } from './kit';

/** Statue ailée sur sa proue de navire : sans tête ni bras, drapé au vent, face à +Z local. Hauteur ≈ 13·s. */
export function victory(k: PropKit, m: THREE.Matrix4): void {
  // proue : coque effilée vers l'avant, étrave relevée
  k.box(0, 0, 0, 6.4, 0.9, 8, MU.marbleDark, 0, m);
  k.box(0, 0.9, -0.6, 3.8, 2, 5.6, MU.marbleDark, 0, m);
  for (const s of [-1, 1]) k.prim('box', s * 0.95, 1.9, 2.9, 0.6, 2, 4, MU.marbleDark, -s * 0.45, m);
  k.prim('box', 0, 2.4, 4.3, 0.5, 2.6, 0.9, MU.marbleShade, 0, m, 0.35);
  k.box(0, 2.9, -0.3, 2.6, 0.5, 3.4, MU.marbleShade, 0, m);
  // jambe avancée, robe plaquée par le vent, traîne qui flotte derrière
  k.prim('cone8', 0, 6.1, -0.1, 1.75, 5.6, 1.35, MU.marble, 0, m, 0.08);
  k.prim('box', 0.45, 4.9, 0.95, 0.75, 3.2, 0.8, MU.marble, 0, m, -0.28);
  k.prim('box', -0.5, 4.8, 0.55, 0.65, 3, 0.7, MU.marble, 0, m, 0.05);
  for (let i = 0; i < 4; i++) k.prim('box', 0.9 - i * 0.6, 4.6 - (i % 2) * 0.3, -1.5 - i * 0.2, 0.3, 3, 1.5, i % 2 ? MU.marbleShade : MU.marble, 0.25 - i * 0.16, m, 0.42);
  // taille, buste penché en avant, encolure (la tête manque : c'est à cela qu'on la reconnaît)
  k.prim('cyl8', 0, 7.7, 0.15, 0.78, 1.3, 0.62, MU.marble, 0, m, 0.1);
  k.prim('box', 0, 7.15, 0.2, 1.75, 0.3, 1.45, MU.marbleShade, 0, m, 0.1);
  k.prim('cyl8', 0, 8.8, 0.32, 1.02, 1.3, 0.72, MU.marble, 0, m, 0.14);
  k.prim('dome', 0, 9.4, 0.4, 1.05, 0.45, 0.75, MU.marble, 0, m, 0.14);
  k.prim('cyl6', 0, 9.85, 0.45, 0.3, 0.5, 0.3, MU.marbleShade, 0, m, 0.2);
  k.prim('box', 0.1, 8.6, 1, 0.22, 2.2, 0.16, MU.marbleShade, 0, m, 0.14, 0.6);
  // ailes : longues plumes en éventail, relevées et rejetées en arrière
  for (const s of [-1, 1]) {
    k.prim('box', s * 1.9, 9.6, -0.7, 2.6, 0.9, 0.5, MU.marble, s * 0.4, m, 0, s * 0.5);
    for (let i = 0; i < 8; i++) {
      const u = i / 7;
      const root = V(s * (1.1 + u * 2), 9 + u * 1.5, -0.6 - u * 0.7);
      const tip = V(s * (2.6 + u * 3.6), 9.2 + u * 4.6, -2.6 - u * 1.5);
      k.beam(root.applyMatrix4(m), tip.applyMatrix4(m), 0.95, i % 2 ? MU.marble : MU.marbleShade);
    }
  }
}

/** Socle et buste. `hat` : pour les gags. */
export function bust(k: PropKit, m: THREE.Matrix4, h = 2.4, tone: number = MU.marble): void {
  k.box(0, 0, 0, 1.3, 0.3, 1.3, MU.marbleDark, 0, m);
  k.box(0, 0.3, 0, 0.95, h - 0.3, 0.95, MU.stoneShade, 0, m);
  k.box(0, h, 0, 1.2, 0.2, 1.2, MU.marbleDark, 0, m);
  k.prim('dome', 0, h + 0.2, 0, 0.72, 0.85, 0.45, tone, 0, m);
  k.cyl(0, h + 0.8, 0, 0.2, 0.5, tone, m, 6);
  k.prim('dome', 0, h + 1.55, 0, 0.36, 0.5, 0.4, tone, 0, m);
  k.prim('dome', 0, h + 1.56, 0, 0.36, 0.4, 0.4, tone, 0, m, Math.PI);
  k.prim('box', 0, h + 1.5, 0.4, 0.1, 0.22, 0.14, tone, 0, m);
}

/** Statue en toge. `phone` : bras tendu, téléphone brillant (gag de la salle bleue). Regard vers +Z. */
export function toga(k: PropKit, m: THREE.Matrix4, phone: boolean, glow?: PropKit, tone: number = MU.marble): void {
  k.box(0, 0, 0, 1.7, 0.5, 1.7, MU.marbleDark, 0, m);
  k.prim('cone8', 0, 2.1, 0, 0.95, 3.8, 0.8, tone, 0, m);
  k.prim('cyl8', 0, 2.8, 0, 0.62, 1.2, 0.45, tone, 0, m);
  k.prim('box', 0.1, 2.7, 0.35, 0.3, 1.9, 0.3, MU.marbleShade, 0, m, 0, 0.5);
  k.prim('dome', 0, 3.35, 0, 0.72, 0.3, 0.46, tone, 0, m);
  k.cyl(0, 3.5, 0, 0.17, 0.35, tone, m, 6);
  k.prim('dome', 0, 4, 0, 0.34, 0.44, 0.38, tone, 0, m);
  k.prim('dome', 0, 4.01, 0, 0.34, 0.36, 0.38, tone, 0, m, Math.PI);
  k.prim('box', -0.72, 2.7, 0.05, 0.26, 1.3, 0.28, tone, 0, m, 0, -0.18);
  if (!phone) {
    k.prim('box', 0.8, 3.3, 0.2, 0.26, 1.2, 0.28, tone, 0, m, 0.3, 0.9);
    return;
  }
  k.prim('box', 0.66, 3.55, 0.65, 0.24, 0.24, 1.35, tone, 0, m, -0.45);
  k.prim('box', 0.62, 4.05, 1.3, 0.5, 0.8, 0.07, MU.black, 0, m);
  glow?.prim('plane', 0.62, 4.05, 1.25, 0.42, 0.7, 1, MU.cool, Math.PI, m);
}

/** Cheval cabré sur socle (cour des sculptures), tourné vers +Z local. */
export function horse(k: PropKit, m: THREE.Matrix4): void {
  k.box(0, 0, 0, 3, 2.6, 5.4, MU.stoneShade, 0, m);
  k.box(0, 2.6, 0, 3.4, 0.35, 5.8, MU.marbleDark, 0, m);
  const c = MU.marble;
  // tronc cabré : croupe, ventre, poitrail
  k.prim('dome', 0, 4.9, -1.2, 1.05, 1.15, 1.15, c, 0, m);
  k.prim('dome', 0, 4.95, -1.2, 1.05, 0.95, 1.1, c, 0, m, Math.PI);
  k.prim('cyl8', 0, 5.75, -0.2, 0.92, 2.6, 0.95, c, 0, m, 0.75);
  k.prim('dome', 0, 6.5, 0.65, 0.98, 1, 1, c, 0, m, 0.75);
  // encolure, tête, crinière, queue
  k.prim('cone8', 0, 7.8, 1.25, 0.8, 3, 0.95, c, 0, m, 0.35);
  k.prim('box', 0, 8.75, 2.2, 0.6, 0.75, 1, c, 0, m, 0.55);
  k.prim('box', 0, 8.4, 2.85, 0.46, 0.5, 1, c, 0, m, 0.55);
  k.prim('box', 0, 8, 0.75, 0.2, 2.6, 0.6, MU.marbleShade, 0, m, 0.35);
  k.prim('box', 0, 4.4, -2.5, 0.36, 2.6, 0.5, MU.marbleShade, 0, m, 0.35);
  for (const s of [-1, 1]) {
    k.prim('cone4', s * 0.2, 9.35, 1.75, 0.16, 0.6, 0.16, c, 0, m);
    k.prim('box', s * 0.6, 4.2, -0.9, 0.5, 1.5, 0.75, c, 0, m, -0.5);
    k.prim('box', s * 0.6, 3.4, -0.95, 0.3, 1.2, 0.34, c, 0, m, 0.35);
    k.prim('box', s * 0.55, 6.3 + s * 0.2, 1.9, 0.36, 0.4, 1.4, c, 0, m, -0.35);
    k.prim('box', s * 0.55, 6 + s * 0.2, 2.55, 0.28, 1.2, 0.3, c, 0, m, 0.35);
  }
}

/** Sphinx souriant (couché, coiffe rayée). */
export function sphinx(k: PropKit, m: THREE.Matrix4): void {
  k.box(0, 0, 0, 3.2, 0.9, 7, MU.stoneDark, 0, m);
  k.box(0, 0.9, -0.8, 2.1, 1.7, 4.6, 0xd9a878, 0, m);
  for (const s of [-1, 1]) k.box(s * 0.75, 0.9, 2.2, 0.6, 0.6, 2.4, 0xd9a878, 0, m);
  k.box(0, 2.2, 1.2, 1.9, 1.3, 0.9, 0xc99462, 0, m);
  k.prim('box', 0, 3.4, 1.35, 1.1, 1.4, 1, 0xe0b283, 0, m);
  k.box(0, 3.9, 1.2, 1.7, 0.45, 1.2, MU.navyLight, 0, m);
  for (const s of [-1, 1]) {
    k.box(s * 0.78, 2.6, 1.2, 0.32, 1.5, 0.9, MU.gold, 0, m);
    k.box(s * 0.25, 3.5, 1.86, 0.22, 0.14, 0.05, MU.black, 0, m);
  }
  k.box(0, 3, 1.86, 0.5, 0.1, 0.05, 0x8f3b30, 0, m);
}

/** Vase géant à frises. */
export function vase(k: PropKit, m: THREE.Matrix4): void {
  k.box(0, 0, 0, 1.6, 0.8, 1.6, MU.marbleDark, 0, m);
  k.cyl(0, 0.8, 0, 0.45, 0.3, MU.woodDark, m);
  k.prim('dome', 0, 2, 0, 1, 0.95, 1, 0xc56a3a, 0, m, Math.PI);
  k.cyl(0, 2, 0, 1, 0.5, MU.black, m);
  k.prim('dome', 0, 2.5, 0, 1, 0.75, 1, 0xc56a3a, 0, m);
  k.cyl(0, 3.1, 0, 0.4, 0.6, MU.black, m);
  k.cyl(0, 3.7, 0, 0.65, 0.15, 0xc56a3a, m);
}

/** Colonne à chapiteau. */
export function column(k: PropKit, x: number, y: number, z: number, h: number, r: number, color: number = MU.marble, cap: number = MU.gold): void {
  k.box(x, y, z, r * 2.7, 0.6, r * 2.7, MU.marbleDark);
  k.cyl(x, y + 0.6, z, r, h - 1.8, color);
  k.cyl(x, y + h - 1.2, z, r * 1.2, 0.5, cap);
  k.box(x, y + h - 0.7, z, r * 2.9, 0.7, r * 2.9, cap);
}
export const facing = (from: readonly [number, number], to: readonly [number, number]): number => Math.atan2(to[0] - from[0], to[1] - from[1]);
export { V, frame };
