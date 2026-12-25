/**
 * Nuit au Lou-vroum — le gentleman cambrioleur, dessiné par nous d'après les romans de Maurice Leblanc (domaine public) :
 * haut-de-forme, cape doublée de rouge, monocle, gants blancs. On l'aperçoit quatre fois, chaque fois avec un butin absurde.
 */
import * as THREE from 'three';
import { MU, PropKit, V, type Mats } from './kit';
import { FLOOR_Y, GALLERY, MOAT_Y, TERRACES } from './layout';
import { thiefFrameX } from './rooms';

export type Loot = 'baguette' | 'chronomètre' | 'plante verte' | 'trophée';
const SKIN = 0xf0c9a0;
/** Bleu franc, pas noir : il doit se détacher de la nuit et des boiseries. */
const SUIT = 0x4358a8;

/** Silhouette de 2 m (hors chapeau), face à +Z ; bras droit levé avec le butin, bras gauche ouvrant la cape. */
function figure(loot: Loot): THREE.BufferGeometry {
  const k = new PropKit();
  for (const s of [-1, 1]) {
    k.box(s * 0.16, 0, 0.02, 0.2, 0.9, 0.24, SUIT);
    k.box(s * 0.16, 0, 0.1, 0.22, 0.12, 0.42, MU.black);
  }
  k.prim('cyl8', 0, 1.2, 0, 0.32, 0.72, 0.22, SUIT);
  k.box(0, 0.95, 0.19, 0.26, 0.6, 0.06, MU.white);
  k.prim('box', 0, 1.47, 0.25, 0.3, 0.11, 0.06, MU.velvet);
  k.cyl(0, 1.52, 0, 0.09, 0.14, SKIN, undefined, 6);
  k.prim('dome', 0, 1.8, 0, 0.21, 0.2, 0.21, SKIN);
  k.prim('dome', 0, 1.81, 0, 0.21, 0.2, 0.21, SKIN, 0, undefined, Math.PI);
  k.box(0, 1.74, 0.2, 0.06, 0.09, 0.08, 0xe0ae84);
  // moustache en guidon, regard, monocle et sa chaînette
  for (const s of [-1, 1]) {
    k.prim('box', s * 0.075, 1.705, 0.215, 0.13, 0.035, 0.05, MU.black, 0, undefined, 0, s * 0.35);
    k.box(s * 0.085, 1.81, 0.19, 0.05, 0.055, 0.04, MU.black);
  }
  k.prim('ring', 0.085, 1.84, 0.235, 0.085, 0.085, 1, MU.gold);
  k.beam(V(0.16, 1.8, 0.22), V(0.2, 1.4, 0.22), 0.02, MU.gold);
  // haut-de-forme penché
  k.prim('cyl8', 0.02, 1.95, 0, 0.36, 0.045, 0.36, MU.black, 0, undefined, 0, -0.12);
  k.prim('cyl8', 0.05, 2.2, 0, 0.215, 0.48, 0.215, MU.black, 0, undefined, 0, -0.12);
  k.prim('cyl8', 0.03, 2.01, 0, 0.222, 0.09, 0.222, MU.velvet, 0, undefined, 0, -0.12);
  // cape : dos noir, doublure rouge, col relevé
  const cape = [V(-0.3, 1.52, -0.08), V(0.3, 1.52, -0.08), V(0.95, 0.35, -0.5), V(0.3, 0.12, -0.62), V(-0.35, 0.14, -0.62), V(-1.15, 0.5, -0.4)] as const;
  const inner = cape.map((p) => p.clone().add(V(0, 0, 0.05)));
  for (const [a, b, c] of [[0, 1, 3], [1, 2, 3], [0, 3, 4], [0, 4, 5]] as const) {
    k.batch.tri(cape[a], cape[b], cape[c], new THREE.Color(MU.black), V(0, 1, -30));
    k.batch.tri(inner[a], inner[b], inner[c], new THREE.Color(MU.velvet), V(0, 1, 30));
  }
  for (const s of [-1, 1]) k.prim('box', s * 0.2, 1.62, -0.06, 0.24, 0.3, 0.05, MU.velvet, s * -0.7, undefined, 0, s * -0.25);
  // bras gauche écarté, bras droit levé, gants blancs
  k.beam(V(-0.3, 1.42, 0), V(-0.85, 1.12, 0.05), 0.15, SUIT);
  k.prim('dome', -0.9, 1.05, 0.05, 0.1, 0.16, 0.1, MU.white);
  k.beam(V(0.3, 1.42, 0), V(0.68, 1.78, 0.18), 0.15, SUIT);
  k.prim('dome', 0.72, 1.78, 0.2, 0.1, 0.16, 0.1, MU.white);
  const [x, y, z] = [0.76, 1.95, 0.22];
  if (loot === 'baguette') {
    k.beam(V(x - 0.5, y - 0.35, z), V(x + 0.6, y + 0.75, z), 0.2, 0xd2913e, true);
    for (let i = 0; i < 5; i++) k.prim('box', x - 0.28 + i * 0.17, y - 0.13 + i * 0.17, z + 0.1, 0.05, 0.17, 0.04, 0xf4d596, 0, undefined, 0, 0.2);
  } else if (loot === 'chronomètre') {
    k.prim('cyl8', x, y + 0.36, z, 0.36, 0.12, 0.36, MU.gold, 0, undefined, Math.PI / 2);
    k.prim('circle', x, y + 0.36, z + 0.07, 0.3, 0.3, 1, MU.white);
    k.prim('box', x, y + 0.46, z + 0.08, 0.03, 0.22, 0.01, MU.velvet);
    k.prim('box', x + 0.07, y + 0.36, z + 0.08, 0.16, 0.03, 0.01, MU.black);
    k.box(x, y + 0.72, z, 0.12, 0.14, 0.1, MU.goldDark);
  } else if (loot === 'plante verte') {
    k.prim('cone8', x, y + 0.2, z, 0.3, 0.6, 0.3, 0xc4673a, 0, undefined, Math.PI);
    k.cyl(x, y + 0.24, z, 0.32, 0.12, 0xd87c4a);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const far = 0.35 + (i % 3) * 0.12;
      k.beam(V(x, y + 0.34, z), V(x + far * Math.cos(a), y + 0.85 + (i % 4) * 0.13, z + far * Math.sin(a)), 0.13, i % 2 ? 0x4fae5c : MU.green);
    }
  } else {
    k.box(x, y - 0.1, z, 0.34, 0.16, 0.34, MU.woodDark);
    k.cyl(x, y + 0.06, z, 0.06, 0.24, MU.gold, undefined, 6);
    k.prim('dome', x, y + 0.6, z, 0.3, 0.36, 0.3, MU.gold, 0, undefined, Math.PI);
    k.cyl(x, y + 0.6, z, 0.31, 0.07, MU.goldPale);
    for (const s of [-1, 1]) k.prim('torus', x + s * 0.33, y + 0.45, z, 0.13, 0.13, 0.4, MU.gold);
  }
  return k.batch.build();
}

interface Spot {
  readonly loot: Loot;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly ry: number;
  readonly s: number;
  /** Mouvement : saut (m), balancement (rad), pas de côté (m). */
  readonly hop: number;
  readonly sway: number;
  readonly walk: number;
}
/** Dans l'ordre du tour : le toit devant la lune, le cadre vide, le fond du fossé (face aux karts qui arrivent), à cheval dans la cour. */
export const SPOTS: readonly Spot[] = [
  { loot: 'baguette', x: -57, y: 27.2, z: -61, ry: 0.5, s: 7.5, hop: 0.25, sway: 0.05, walk: 4 },
  { loot: 'chronomètre', x: thiefFrameX(), y: FLOOR_Y + 1.9, z: GALLERY.z0 + 1.1, ry: 0.7, s: 3.2, hop: 0.35, sway: 0.06, walk: 0.8 },
  { loot: 'plante verte', x: -176, y: MOAT_Y + 0.6, z: -110, ry: 0.12, s: 4.4, hop: 0.3, sway: 0.08, walk: 1.5 },
  { loot: 'trophée', x: -101.5, y: TERRACES[0] + 7, z: -20.3, ry: -0.9, s: 3.2, hop: 0.12, sway: 0.1, walk: 0 },
];

export class Thief {
  readonly meshes: THREE.Mesh[];
  constructor(mats: Mats) {
    this.meshes = SPOTS.map((p, i) => {
      const m = new THREE.Mesh(figure(p.loot), mats.toon);
      m.name = `musee:cambrioleur:${i}`;
      m.userData.bankAware = true;
      m.scale.setScalar(p.s);
      return m;
    });
    this.update(0);
  }
  update(time: number): void {
    for (let i = 0; i < SPOTS.length; i++) {
      const p = SPOTS[i];
      const m = this.meshes[i];
      const a = time * 1.7 + i * 2.1;
      m.position.set(p.x + p.walk * Math.sin(a * 0.35), p.y + p.hop * Math.abs(Math.sin(a * 1.4)), p.z);
      m.rotation.set(0, p.ry + 0.25 * Math.sin(a * 0.7), p.sway * Math.sin(a * 1.4));
    }
  }
}
