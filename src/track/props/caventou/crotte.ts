/**
 * Caventou — la crotte géante (demande du PO) : posée sur le toit de la grande barre, au-dessus du passage, donc en pleine
 * face en traversant le parking. Une seule spirale qui s'affine, deux gros yeux, un sourire et des mouches. Décor
 * seulement : hors de portée des karts.
 */
import * as THREE from 'three';
import type { Mass } from './kit';
import { ars, TUNNEL } from './layout';

/** Hauteur de la spirale (m). */
export const CROTTE_SIZE = 18;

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

/** `y` : dessus de l'acrotère. Tournée vers les karts, qui longent la barre depuis le nord. */
export function buildCrotte(mass: Mass, y: number): void {
  const S = CROTTE_SIZE;
  const mid = (TUNNEL.lat0 + TUNNEL.lat1) / 2;
  const [x, z] = ars(TUNNEL.u, mid);
  const [tx, tz] = ars(TUNNEL.u + 1.5, mid - 1);
  const root = new THREE.Matrix4().makeRotationY(Math.atan2(tx - x, tz - z)).setPosition(x, y, z);
  const m = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const roll = new THREE.Euler();
  const put = (g: THREE.BufferGeometry, px: number, py: number, pz: number, sx: number, sy: number, sz: number, color: number, rz = 0): void =>
    mass.add(g, m.compose(at.set(px, py, pz), turn.setFromEuler(roll.set(0, 0, rz)), size.set(sx, sy, sz)).premultiply(root), color);
  const spiral = coil();
  const cone = new THREE.ConeGeometry(1, 1, 8);
  const ball = new THREE.IcosahedronGeometry(1, 1);
  const fly = new THREE.IcosahedronGeometry(1, 0);
  const box = new THREE.BoxGeometry(1, 1, 1);
  put(spiral, 0, 0, 0, S, S, S, BROWN);
  // comble le milieu, sous les spires
  put(cone, 0, S * 0.36, 0, S * 0.36, S * 0.72, S * 0.36, LIGHT);
  for (const side of [-1, 1]) {
    put(ball, side * S * 0.15, S * 0.5, S * 0.36, S * 0.11, S * 0.14, S * 0.08, 0xffffff);
    put(ball, side * S * 0.135, S * 0.49, S * 0.425, S * 0.05, S * 0.065, S * 0.035, 0x1c1d22);
  }
  // sourire
  for (let i = -3; i <= 3; i++) {
    const a = (i / 3) * 1.05;
    put(box, Math.sin(a) * S * 0.2, S * (0.33 - Math.cos(a) * 0.11), S * 0.55, S * 0.085, S * 0.045, S * 0.05, 0xfff4e0, a);
  }
  // mouches
  for (const [fx, fy, fz] of [[-0.5, 0.85, 0.2], [0.46, 0.98, 0.1], [0.62, 0.6, 0.3], [-0.24, 1.14, 0], [-0.66, 0.5, 0.25]] as const) {
    put(fly, fx * S, fy * S, fz * S, 0.42, 0.34, 0.5, 0x23242a);
    for (const w of [-1, 1]) put(box, fx * S + w * 0.5, fy * S + 0.38, fz * S, 0.7, 0.08, 0.4, 0xdfe9f2, w * 0.5);
  }
  for (const g of [spiral, cone, ball, fly, box]) g.dispose();
}
