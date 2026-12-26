/**
 * Lyon — la crotte géante (demande du PO) : posée sur le toit de l'immeuble peint, au-dessus de l'entrée du tunnel de la
 * Croix-Rousse, donc droit devant au départ et à chaque tour. Une seule spirale qui s'affine, deux gros yeux, un sourire et
 * des mouches. Décor seulement : hors de portée des karts.
 */
import * as THREE from 'three';
import type { Kit } from './kit';

/** Repère : milieu du toit, tourné vers la ligne de départ (+z). `size` = hauteur de la spirale (m). */
export const CROTTE = { x: 40, z: -63, size: 19.5 } as const;

const BROWN = 0x7a4a26;
const LIGHT = 0x9a6436;
const SIDES = 9;
const STEPS = 60;
const TURNS = 3.3;

/** Boudin en spirale conique, unité = hauteur 1, base en y = 0, pointe rabattue sur le côté. */
function coil(): THREE.BufferGeometry {
  const ring = (k: number): THREE.Vector3[] => {
    const u = k / STEPS;
    const a = u * TURNS * Math.PI * 2 + 2.2;
    const tube = (k === 0 ? 0.02 : 0.185) * (1 - u) ** 0.62 + 0.004;
    const far = 0.36 * (1 - u) ** 0.9 + 0.05 * u * u;
    const y = 0.17 + 0.8 * u ** 1.05;
    const out: THREE.Vector3[] = [];
    for (let i = 0; i < SIDES; i++) {
      const b = (i / SIDES) * Math.PI * 2;
      const r = far + Math.cos(b) * tube * 1.12;
      out.push(new THREE.Vector3(Math.cos(a) * r, Math.max(0, y + Math.sin(b) * tube), Math.sin(a) * r));
    }
    return out;
  };
  const pos: number[] = [];
  const push = (...v: THREE.Vector3[]): void => v.forEach((p) => pos.push(p.x, p.y, p.z));
  let prev = ring(0);
  for (let k = 1; k <= STEPS; k++) {
    const next = ring(k);
    for (let i = 0; i < SIDES; i++) {
      const j = (i + 1) % SIDES;
      push(prev[i], prev[j], next[i], prev[j], next[j], next[i]);
    }
    prev = next;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Dessus du toit de l'immeuble peint (19 m de haut, posé sur la colline). */
export const crotteY = (hf: { heightAt(x: number, z: number): number }): number => hf.heightAt(CROTTE.x, CROTTE.z) + 19.4;

export function buildCrotte(kit: Kit, y: number): void {
  const S = CROTTE.size;
  const m = new THREE.Matrix4().makeTranslation(CROTTE.x, y, CROTTE.z);
  const spiral = coil();
  kit.put(spiral, 0, 0, 0, S, S, S, BROWN, 0, m);
  spiral.dispose();
  // comble le milieu, sous les spires
  kit.put(kit.cone8, 0, S * 0.36, 0, S * 0.36, S * 0.72, S * 0.36, LIGHT, 0, m);
  const ball = new THREE.IcosahedronGeometry(1, 1);
  for (const side of [-1, 1]) {
    kit.put(ball, side * S * 0.15, S * 0.5, S * 0.36, S * 0.11, S * 0.14, S * 0.08, 0xffffff, 0, m);
    kit.put(ball, side * S * 0.135, S * 0.49, S * 0.425, S * 0.05, S * 0.065, S * 0.035, 0x1c1d22, 0, m);
  }
  ball.dispose();
  // sourire
  for (let i = -3; i <= 3; i++) {
    const a = (i / 3) * 1.05;
    kit.put(kit.box, Math.sin(a) * S * 0.2, S * (0.33 - Math.cos(a) * 0.11), S * 0.55, S * 0.085, S * 0.045, S * 0.05, 0xfff4e0, 0, m, 0, a);
  }
  // mouches
  for (const [fx, fy, fz] of [[-0.5, 0.85, 0.2], [0.46, 0.98, 0.1], [0.62, 0.6, 0.3], [-0.24, 1.14, 0], [-0.66, 0.5, 0.25]] as const) {
    kit.put(kit.ico, fx * S, fy * S, fz * S, 0.42, 0.34, 0.5, 0x23242a, 0, m);
    for (const w of [-1, 1]) kit.put(kit.box, fx * S + w * 0.5, fy * S + 0.38, fz * S, 0.7, 0.08, 0.4, 0xdfe9f2, 0, m, 0, w * 0.5);
  }
}
