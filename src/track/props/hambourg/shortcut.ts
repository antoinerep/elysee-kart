/**
 * Hambourg — indice thématique de l'allée-raccourci (v0.3, retour PO « des indices pour les trouver ») :
 *  - grande flèche blanche peinte au pochoir (pointillés de pochoir) sur la face des premiers
 *    conteneurs qui bordent l'allée, pointant vers l'intérieur de l'allée ;
 *  - gyrophare orange sur mât au sommet de la première pile (lot émissif des néons : il clignote
 *    avec la pulsation du matériau néon) + feu de balisage côté opposé.
 * Tout est fusionné dans les lots existants (décor statique + néons) : 0 draw call de plus.
 */
import * as THREE from 'three';
import type { PropKit } from './kit';

/** Une pile de conteneurs bordant l'allée (centre au sol, côté v, hauteur en conteneurs). */
export interface AlleyStack {
  x: number;
  y: number;
  z: number;
  u: number;
  side: -1 | 1;
  height: number;
}

export interface AlleyFrame {
  origin: THREE.Vector3;
  dir: THREE.Vector3;
  right: THREE.Vector3;
  half: number;
}

const STENCIL = 0xf4f6f8;
const CONT_LEN = 6.06;
const CONT_H = 2.59;
const CONT_W = 2.44;

/**
 * Flèche « pochoir » (barres interrompues, comme une peinture au pochoir) dans le plan d'une face.
 * `c` : centre de la flèche ; `along` : direction de la pointe (dans le plan) ; `n` : normale de la face.
 */
function stencilArrow(kit: PropKit, c: THREE.Vector3, along: THREE.Vector3, n: THREE.Vector3, len: number, thick: number): void {
  const yaw = Math.atan2(n.x, n.z);
  // repère : X local = along (horizontal), Z local = n
  const shaftSegs = 3;
  const shaft = len * 0.62;
  const seg = shaft / shaftSegs;
  for (let k = 0; k < shaftSegs; k++) {
    const o = -len / 2 + seg * (k + 0.5);
    const p = c.clone().addScaledVector(along, o);
    kit.prim('box', p.x, p.y, p.z, seg * 0.82, thick, 0.03, STENCIL, yaw);
  }
  // Pointe : deux barres en V (pochoir) inclinées à ±40°
  const tip = c.clone().addScaledVector(along, len / 2);
  const armLen = len * 0.42;
  for (const s of [-1, 1]) {
    const mid = tip.clone().addScaledVector(along, -Math.cos(0.7) * armLen * 0.5);
    mid.y += s * Math.sin(0.7) * armLen * 0.5;
    // rotation dans le plan de la face : autour de la normale
    const sign = along.dot(new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))) >= 0 ? 1 : -1;
    kit.prim('box', mid.x, mid.y, mid.z, armLen, thick, 0.03, STENCIL, yaw, undefined, 0, -s * sign * 0.7);
  }
}

/**
 * Pose l'indice : `first` = première pile de chaque côté (sens de l'allée), `toward` = côté (v) où se
 * trouve la piste principale (les flèches y sont visibles depuis la chicane).
 */
export function addAlleyHintProps(kit: PropKit, neon: PropKit, al: AlleyFrame, first: Partial<Record<'-1' | '1', AlleyStack>>, toward: -1 | 1): void {
  const back = al.dir.clone().negate();
  // 1. Face d'extrémité (tournée vers les karts qui arrivent) de la première pile de chaque côté :
  //    flèche qui pointe vers l'axe de l'allée.
  for (const key of ['-1', '1'] as const) {
    const st = first[key];
    if (!st) continue;
    const c = new THREE.Vector3(st.x, st.y + CONT_H * 0.5, st.z).addScaledVector(back, CONT_LEN / 2 + 0.03);
    const intoAlley = al.right.clone().multiplyScalar(-st.side);
    stencilArrow(kit, c, intoAlley, back, CONT_W * 0.78, 0.26);
  }
  // 2. Grande flèche sur le flanc tourné vers la piste principale (pile du côté `toward`) : vers l'allée.
  const side = first[String(toward) as '-1' | '1'];
  if (side) {
    const n = al.right.clone().multiplyScalar(side.side);
    const c = new THREE.Vector3(side.x, side.y + CONT_H * 0.5, side.z).addScaledVector(n, CONT_W / 2 + 0.03);
    stencilArrow(kit, c, al.dir, n, CONT_LEN * 0.8, 0.42);
    // bandeau « ABKÜRZUNG » stylisé : pavés de lettres au pochoir
    for (let k = 0; k < 7; k++) {
      const p = c.clone().addScaledVector(al.dir, -CONT_LEN * 0.36 + k * 0.62);
      p.y += CONT_H * 0.5 + 0.05 + 0.4;
      if (side.height < 2) break;
      kit.prim('box', p.x, p.y, p.z, 0.36, 0.5, 0.03, STENCIL, Math.atan2(n.x, n.z));
    }
  }
  // 3. Gyrophare orange sur mât, sur la première pile la plus proche de l'entrée
  const stacks = [first['-1'], first['1']].filter((s): s is AlleyStack => !!s).sort((a, b) => a.u - b.u);
  const top = stacks[0];
  if (top) {
    const y = top.y + top.height * 2.6;
    const p = new THREE.Vector3(top.x, y, top.z).addScaledVector(back, CONT_LEN / 2 - 0.6);
    kit.box(p.x, p.y, p.z, 0.5, 0.25, 0.5, 0x2b2b2b);
    kit.cyl(p.x, p.y + 0.25, p.z, 0.08, 1.6, 0x8d949b);
    kit.cyl(p.x, p.y + 1.85, p.z, 0.32, 0.12, 0x2b2b2b);
    neon.prim('cyl8', p.x, p.y + 2.2, p.z, 0.28, 0.55, 0.28, 0xff8a00);
    neon.prim('dome', p.x, p.y + 2.47, p.z, 0.28, 0.22, 0.28, 0xffb347);
    // bandes de balisage jaune/noir sur l'arête de la pile
    for (let k = 0; k < 4; k++) {
      const q = new THREE.Vector3(top.x, top.y + 0.35 + k * 0.6, top.z).addScaledVector(back, CONT_LEN / 2 + 0.04).addScaledVector(al.right, -top.side * (CONT_W / 2 - 0.15));
      kit.prim('box', q.x, q.y, q.z, 0.3, 0.3, 0.03, k % 2 === 0 ? 0xffd21f : 0x1b1b1b, Math.atan2(back.x, back.z));
    }
  }
  // 4. Feu orange à l'autre pile (balise basse, clignote avec les néons)
  const other = stacks[1];
  if (other) {
    const p = new THREE.Vector3(other.x, other.y + other.height * 2.6, other.z).addScaledVector(back, CONT_LEN / 2 - 0.5);
    neon.prim('box', p.x, p.y + 0.18, p.z, 0.36, 0.36, 0.36, 0xff8a00);
  }
}
