/** Modèles de la Révolution : cocardes, bonnets et confettis. Procédural, aucun asset externe. */
import * as THREE from 'three';
import { createToonMaterial } from '../track/TrackBuilder';
import { mergeColored } from './itemVisuals';
import { REVOLUTION_CONFETTI, REVOLUTION_CONFETTI_CAGE } from './itemTuning';

type Part = { geo: THREE.BufferGeometry; color: number };

const BLUE = 0x2f5bff;
const WHITE = 0xffffff;
const RED = 0xf03a47;
const RED_DARK = 0xc02236;
const GOLD = 0xffc62e;

/** Disque d'axe Z : les deux faces se ressemblent, la cocarde se lit de partout. */
function disc(r: number, depth: number, x = 0, y = 0, segments = 20): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(r, r, depth, segments).rotateX(Math.PI / 2).translate(x, y, 0);
}

function cockadeGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [];
  for (const [x, color] of [[-0.2, BLUE], [0.2, RED]] as const) {
    parts.push({ geo: new THREE.BoxGeometry(0.26, 0.75, 0.05).rotateZ(x * 1.4).translate(x * 1.3, -0.72, 0), color });
  }
  for (let i = 0; i < 14; i++) {
    const a = (i * Math.PI) / 7;
    parts.push({ geo: disc(0.13, 0.09, Math.cos(a) * 0.56, Math.sin(a) * 0.56, 8), color: RED });
  }
  parts.push({ geo: disc(0.56, 0.12), color: RED }, { geo: disc(0.4, 0.17), color: WHITE }, { geo: disc(0.21, 0.22), color: BLUE });
  return mergeColored(parts);
}

/** Bonnet souple, pointe rabattue vers l'avant, petite cocarde sur chaque côté. */
function capGeometry(): THREE.BufferGeometry {
  const ball = (r: number, y: number, z: number, sy = 1): THREE.BufferGeometry => new THREE.SphereGeometry(r, 12, 9).scale(1, sy, 1).translate(0, y, z);
  const parts: Part[] = [
    { geo: new THREE.CylinderGeometry(0.37, 0.39, 0.16, 14).translate(0, 0.02, 0), color: RED_DARK },
    { geo: ball(0.36, 0.14, 0, 1.05), color: RED },
    { geo: ball(0.27, 0.42, 0.12), color: RED },
    { geo: ball(0.19, 0.5, 0.32), color: RED },
    { geo: ball(0.12, 0.42, 0.47), color: RED },
  ];
  for (const s of [-1, 1]) {
    for (const [r, d, color] of [[0.15, 0.05, RED_DARK], [0.12, 0.08, WHITE], [0.06, 0.11, BLUE]] as const) {
      parts.push({ geo: disc(r, d, 0, 0, 12).rotateY(Math.PI / 2).translate(s * 0.35, 0.18, -0.02), color });
    }
  }
  return mergeColored(parts);
}

export interface RevolutionMeshes {
  root: THREE.Group;
  cockades: THREE.InstancedMesh;
  caps: THREE.InstancedMesh;
  confetti: THREE.InstancedMesh;
  /** Nombre d'instances à dessiner ; à zéro, le modèle ne coûte aucun appel de dessin. */
  show(cockades: number, caps: number, confetti: number): void;
  dispose(): void;
}

export function createRevolutionMeshes(racers: number): RevolutionMeshes {
  const root = new THREE.Group();
  root.name = 'revolution';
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
  const cockades = make(cockadeGeometry(), solid, racers, 'revolutionCockades');
  const caps = make(capGeometry(), solid, racers * 2, 'revolutionCaps');
  // Un seul lanceur à la fois ; au plus la moitié des karts en cage.
  const n = REVOLUTION_CONFETTI + Math.ceil(racers / 2) * REVOLUTION_CONFETTI_CAGE;
  const confetti = make(new THREE.PlaneGeometry(0.26, 0.17), paper, n, 'revolutionConfetti');
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) confetti.setColorAt(i, c.setHex([BLUE, WHITE, RED, GOLD][i % 4]));
  const all = [cockades, caps, confetti];
  const set = (m: THREE.InstancedMesh, count: number): void => {
    m.count = count;
    m.visible = count > 0;
    if (count) m.instanceMatrix.needsUpdate = true;
  };
  return {
    root, cockades, caps, confetti,
    show(a, b, d) {
      set(cockades, a);
      set(caps, b);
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
