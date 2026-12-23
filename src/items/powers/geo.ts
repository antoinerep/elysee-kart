/** Aides de géométrie des pouvoirs (construites une fois, hors boucle chaude). */
import * as THREE from 'three';
import { mergeColored } from '../itemVisuals';

export interface Part {
  geo: THREE.BufferGeometry;
  color: number;
}

/** Géométrie tournée (Euler XYZ) puis déplacée. */
export function part(geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): Part {
  if (rx || ry || rz) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  geo.translate(x, y, z);
  return { geo, color };
}

export function box(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): Part {
  return part(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz);
}

export const merge = mergeColored;

/**
 * Secteur d'anneau à plat (+Z = avant), rayon extérieur 1, dégradé `inner` → `outer` (couleurs de sommet).
 * `r0` = rayon intérieur (0 : éventail plein) ; `half` = demi-angle (rad).
 */
export function sector(half: number, r0: number, inner: number, outer: number, seg = 14): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const ci = new THREE.Color(inner);
  const co = new THREE.Color(outer);
  const v = (a: number, r: number, c: THREE.Color): void => {
    pos.push(Math.sin(a) * r, 0, Math.cos(a) * r);
    nor.push(0, 1, 0);
    col.push(c.r, c.g, c.b);
  };
  for (let i = 0; i < seg; i++) {
    const a = -half + (2 * half * i) / seg;
    const b = -half + (2 * half * (i + 1)) / seg;
    v(a, r0, ci);
    v(a, 1, co);
    v(b, 1, co);
    if (r0 > 0) {
      v(a, r0, ci);
      v(b, 1, co);
      v(b, r0, ci);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

/** Cible au sol : anneau de rayon 1 et croix centrale (blanc, à teinter). */
export function target(): THREE.BufferGeometry {
  const X = -Math.PI / 2;
  return merge([
    part(new THREE.RingGeometry(0.84, 1, 28), 0xffffff, 0, 0, 0, X),
    part(new THREE.RingGeometry(0.4, 0.5, 20), 0xffffff, 0, 0, 0, X),
    part(new THREE.PlaneGeometry(0.5, 0.09), 0xffffff, 0, 0, 0, X),
    part(new THREE.PlaneGeometry(0.09, 0.5), 0xffffff, 0, 0, 0, X),
  ]);
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Apparition / disparition en douceur : 0 → 1 en `pop` s, puis 1 → 0 sur les `out` dernières secondes. */
export function popScale(age: number, life: number, pop = 0.2, out = 0.3): number {
  const k = Math.min(clamp01(age / pop), clamp01((life - age) / out));
  return Math.max(0.01, k * k * (3 - 2 * k));
}
