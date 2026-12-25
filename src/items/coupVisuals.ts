/** Modèles du Coup d'État : fauteuil doré à écharpe, tabouret, confettis. Procédural, aucun asset externe. */
import * as THREE from 'three';
import { createToonMaterial } from '../track/TrackBuilder';
import { mergeColored } from './itemVisuals';
import { COUP_CONFETTI } from './itemTuning';

type Part = { geo: THREE.BufferGeometry; color: number };

const GOLD = 0xffc62e;
const GOLD_DARK = 0xd9942a;
const VELVET = 0xc4274a;
const BLUE = 0x2f5bff;
const WHITE = 0xffffff;
const RED = 0xf03a47;
const WOOD = 0xb9793f;

const box = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const ball = (r: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.SphereGeometry(r, 10, 8).translate(x, y, z);

/** Fauteuil face à +Z, assise à y ≈ 0 : cadre doré, velours, écharpe tricolore en travers du dossier. */
function seatGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [
    { geo: box(1.3, 0.2, 1.1, 0, -0.1, 0), color: GOLD },
    { geo: box(1.06, 0.2, 0.92, 0, 0.08, 0.04), color: VELVET },
    { geo: box(1.3, 1.35, 0.18, 0, 0.66, -0.52), color: GOLD },
    { geo: new THREE.CylinderGeometry(0.65, 0.65, 0.18, 20, 1, false, 0, Math.PI).rotateX(-Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 1.32, -0.52), color: GOLD },
    { geo: box(1, 1.15, 0.08, 0, 0.72, -0.42), color: VELVET },
    { geo: ball(0.17, 0, 2.02, -0.52), color: GOLD_DARK },
  ];
  for (const s of [-1, 1]) {
    parts.push(
      { geo: box(0.2, 0.16, 1, s * 0.62, 0.5, 0), color: GOLD },
      { geo: box(0.14, 0.5, 0.16, s * 0.62, 0.22, 0.4), color: GOLD_DARK },
      { geo: ball(0.15, s * 0.62, 0.52, 0.52), color: GOLD_DARK },
      { geo: ball(0.14, s * 0.62, 1.42, -0.52), color: GOLD_DARK },
      { geo: box(0.16, 0.42, 0.16, s * 0.54, -0.38, 0.42), color: GOLD_DARK },
      { geo: box(0.16, 0.42, 0.16, s * 0.54, -0.38, -0.44), color: GOLD_DARK },
    );
  }
  // Écharpe : trois bandes en biais, devant et derrière le dossier, et un nœud sur le côté.
  for (const [i, color] of [BLUE, WHITE, RED].entries()) {
    const o = (i - 1) * 0.15;
    for (const z of [-0.355, -0.63]) parts.push({ geo: new THREE.BoxGeometry(1.72, 0.15, 0.05).translate(0, o, 0).rotateZ(z > -0.5 ? 0.72 : -0.72).translate(0, 0.74, z), color });
    parts.push({ geo: box(0.13, 0.55, 0.06, 0.66 + o * 0.9, 0.02, -0.66), color });
  }
  return mergeColored(parts);
}

/** Petit tabouret à trois pieds. */
function stoolGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [
    { geo: new THREE.CylinderGeometry(0.52, 0.48, 0.16, 16), color: WOOD },
    { geo: new THREE.CylinderGeometry(0.4, 0.4, 0.05, 16).translate(0, 0.1, 0), color: 0xe0a86a },
  ];
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    parts.push({ geo: new THREE.CylinderGeometry(0.07, 0.06, 0.75, 8).rotateX(0.22).translate(0, -0.42, 0.32).rotateY(a), color: 0x8a5528 });
  }
  return mergeColored(parts);
}

export interface CoupMeshes {
  root: THREE.Group;
  seats: THREE.InstancedMesh;
  stools: THREE.InstancedMesh;
  confetti: THREE.InstancedMesh;
  /** Nombre d'instances à dessiner ; à zéro, le modèle ne coûte aucun appel de dessin. */
  show(seats: number, stools: number, confetti: number): void;
  dispose(): void;
}

export function createCoupMeshes(): CoupMeshes {
  const root = new THREE.Group();
  root.name = 'coupEtat';
  const solid = createToonMaterial({ vertexColors: true });
  const paper = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const make = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number, name: string): THREE.InstancedMesh => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.name = name;
    m.count = 0;
    m.visible = false;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(m);
    return m;
  };
  const seats = make(seatGeometry(), solid, 2, 'coupSeats');
  const stools = make(stoolGeometry(), solid, 1, 'coupStools');
  const confetti = make(new THREE.PlaneGeometry(0.26, 0.17), paper, COUP_CONFETTI, 'coupConfetti');
  const c = new THREE.Color();
  for (let i = 0; i < COUP_CONFETTI; i++) confetti.setColorAt(i, c.setHex([BLUE, WHITE, RED, GOLD][i % 4]));
  const all = [seats, stools, confetti];
  const set = (m: THREE.InstancedMesh, count: number): void => {
    m.count = count;
    m.visible = count > 0;
    if (count) m.instanceMatrix.needsUpdate = true;
  };
  return {
    root, seats, stools, confetti,
    show(a, b, d) {
      set(seats, a);
      set(stools, b);
      set(confetti, d);
    },
    dispose() {
      root.parent?.remove(root);
      for (const m of all) m.geometry.dispose();
      solid.dispose();
      paper.dispose();
    },
  };
}
