/** Modèles de la Grosse Valise et de la cage dorée : tout est inventé (ni vraie monnaie, ni logo), aucun asset externe. */
import * as THREE from 'three';
import { createToonMaterial } from '../track/TrackBuilder';
import { mergeColored } from './itemVisuals';
import { CAGE_RADIUS, VALISE_NOTES } from './itemTuning';

type Part = { geo: THREE.BufferGeometry; color: number };

const GOLD = 0xffc62e;
const GOLD_DARK = 0xe09a12;
const YELLOW = 0xffd21f;
const BROWN = 0x7a4a1e;
const INK = 0x2a2140;

function at(geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  if (rx || ry || rz) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  geo.translate(x, y, z);
  return geo;
}

/** Barreau rond entre deux points. */
function rod(a: THREE.Vector3, b: THREE.Vector3, r: number): THREE.BufferGeometry {
  const d = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(r, r, d.length(), 5, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
  const c = a.clone().add(b).multiplyScalar(0.5);
  g.translate(c.x, c.y, c.z);
  return g;
}

/** Un sixième de cage à oiseaux ; origine = charnière au bas du pétale, l'axe de la cage est à −Z. */
function petalGeometry(): THREE.BufferGeometry {
  const R = CAGE_RADIUS;
  const parts: Part[] = [];
  const ring = (y: number, w: number, h: number): void => void parts.push({ geo: at(new THREE.BoxGeometry(R * 1.02 * w, h, h), 0, y, R * (w - 1) * 0.5), color: GOLD_DARK });
  ring(0.08, 1, 0.16);
  ring(1.15, 1, 0.09);
  ring(2.15, 1, 0.12);
  for (const x of [-0.5, 0, 0.5]) {
    const px = x * R * 0.86;
    const pts = [new THREE.Vector3(px, 0.05, 0), new THREE.Vector3(px, 2.15, 0), new THREE.Vector3(px * 0.75, 2.72, -R * 0.35), new THREE.Vector3(0, 3.02, -R * 0.96)];
    for (let i = 0; i < 3; i++) parts.push({ geo: rod(pts[i], pts[i + 1], 0.05), color: GOLD });
  }
  return mergeColored(parts);
}

/** Grosse poignée, petit drone qui porte la cage, plancher, perchoir et son oiseau. */
function topGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [
    { geo: at(new THREE.CylinderGeometry(CAGE_RADIUS * 0.96, CAGE_RADIUS * 0.96, 0.06, 18), 0, 0.03, 0), color: GOLD_DARK },
    { geo: at(new THREE.SphereGeometry(0.2, 10, 8), 0, 3.05, 0), color: GOLD_DARK },
    { geo: at(new THREE.TorusGeometry(0.42, 0.09, 6, 16), 0, 3.55, 0), color: GOLD },
    { geo: at(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 5), 0, 4.15, 0), color: INK },
    { geo: at(new THREE.BoxGeometry(0.75, 0.26, 0.75), 0, 4.5, 0), color: 0x4a5578 },
    { geo: at(new THREE.BoxGeometry(2.5, 0.09, 0.14), 0, 4.56, 0, 0, Math.PI / 4), color: 0x4a5578 },
    { geo: at(new THREE.BoxGeometry(2.5, 0.09, 0.14), 0, 4.56, 0, 0, -Math.PI / 4), color: 0x4a5578 },
  ];
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    parts.push({ geo: at(new THREE.CylinderGeometry(0.46, 0.46, 0.04, 12), Math.cos(a) * 1.2, 4.68, Math.sin(a) * 1.2), color: 0xdfe8ff });
  }
  // Perchoir en travers, à l'arrière et en hauteur : l'oiseau regarde la caméra sans cacher le pilote.
  const z = -CAGE_RADIUS * 0.62;
  const y = 2.12;
  parts.push(
    { geo: at(new THREE.CylinderGeometry(0.045, 0.045, CAGE_RADIUS * 1.5, 6), 0, y, z, 0, 0, Math.PI / 2), color: BROWN },
    { geo: at(new THREE.SphereGeometry(0.2, 10, 8), 0.45, y + 0.22, z), color: 0x39c6f0 },
    { geo: at(new THREE.SphereGeometry(0.15, 10, 8), 0.45, y + 0.46, z - 0.05), color: 0x39c6f0 },
    { geo: at(new THREE.ConeGeometry(0.06, 0.14, 6), 0.45, y + 0.45, z - 0.24, -Math.PI / 2), color: 0xff8a1f },
    { geo: at(new THREE.SphereGeometry(0.03, 6, 5), 0.38, y + 0.51, z - 0.18), color: INK },
    { geo: at(new THREE.SphereGeometry(0.03, 6, 5), 0.52, y + 0.51, z - 0.18), color: INK },
    { geo: at(new THREE.BoxGeometry(0.1, 0.06, 0.26), 0.45, y + 0.16, z + 0.22, 0.4), color: 0x1f93c4 },
  );
  return mergeColored(parts);
}

/** Moitié de valise jaune, coins et sangles marron ; `lid` : couvercle, charnière à l'origine. */
function caseGeometry(lid: boolean): THREE.BufferGeometry {
  const zc = lid ? -0.5 : 0;
  const yc = lid ? 0.13 : 0;
  const h = lid ? 0.24 : 0.32;
  const parts: Part[] = [{ geo: at(new THREE.BoxGeometry(1.6, h, 1), 0, yc, zc), color: YELLOW }];
  for (const sx of [-1, 1]) {
    parts.push({ geo: at(new THREE.BoxGeometry(0.16, h + 0.03, 1.03), sx * 0.46, yc, zc), color: BROWN });
    for (const sz of [-1, 1]) parts.push({ geo: at(new THREE.BoxGeometry(0.2, h + 0.05, 0.2), sx * 0.73, yc, zc + sz * 0.43), color: GOLD_DARK });
  }
  if (lid) return mergeColored(parts);
  parts.push({ geo: at(new THREE.TorusGeometry(0.2, 0.05, 5, 10, Math.PI), 0, 0.02, -0.5, -Math.PI / 2), color: BROWN });
  // Trop pleine : des billets de toutes les couleurs dépassent.
  const tints = [0xff8fc7, 0x7fe3b0, 0x8fd0ff, 0xffb066, 0xc9a6ff];
  for (let i = 0; i < 10; i++) {
    const g = at(new THREE.BoxGeometry(0.5, 0.05, 0.3), -0.56 + (i % 5) * 0.28, 0.19 + (i % 3) * 0.045, i < 5 ? -0.32 : 0.12, 0.15 * ((i % 3) - 1), 0.5 * ((i % 4) - 1.5), 0);
    parts.push({ geo: g, color: tints[i % 5] });
  }
  return mergeColored(parts);
}

/** Billet inventé : un grand smiley sur fond uni (la couleur vient de l'instance). */
function noteGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [
    { geo: new THREE.PlaneGeometry(0.86, 0.5), color: 0xffffff },
  ];
  // Les deux faces : les détails sont posés devant et derrière.
  for (const s of [1, -1]) {
    const z = 0.006 * s;
    parts.push({ geo: at(new THREE.CircleGeometry(0.2, 14), 0, 0, z), color: 0xfff6b0 });
    for (const x of [-0.075, 0.075]) parts.push({ geo: at(new THREE.CircleGeometry(0.03, 6), x, 0.06, z * 2), color: INK });
    parts.push({ geo: at(new THREE.RingGeometry(0.085, 0.125, 10, 1, Math.PI, Math.PI), 0, 0, z * 2), color: INK });
    for (const x of [-0.33, 0.33]) parts.push({ geo: at(new THREE.PlaneGeometry(0.06, 0.34), x, 0, z), color: 0xdcd6e8 });
  }
  return mergeColored(parts);
}

export interface SuitcaseMeshes {
  root: THREE.Group;
  cases: THREE.InstancedMesh;
  lids: THREE.InstancedMesh;
  notes: THREE.InstancedMesh;
  petals: THREE.InstancedMesh;
  tops: THREE.InstancedMesh;
  shades: THREE.InstancedMesh;
  /** Nombre d'instances à dessiner ; à zéro, le modèle ne coûte aucun appel de dessin. */
  show(cases: number, notes: number, petals: number, tops: number, shades: number): void;
  dispose(): void;
}

export function createSuitcaseMeshes(racers: number): SuitcaseMeshes {
  const root = new THREE.Group();
  root.name = 'valise';
  const solid = createToonMaterial({ vertexColors: true });
  const paper = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const dark = new THREE.MeshBasicMaterial({ color: 0x120c28, transparent: true, opacity: 0.42, depthWrite: false });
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
  const cases = make(caseGeometry(false), solid, racers, 'valises');
  const lids = make(caseGeometry(true), solid, racers, 'valiseLids');
  const notes = make(noteGeometry(), paper, racers * VALISE_NOTES, 'valiseNotes');
  notes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(racers * VALISE_NOTES * 3).fill(1), 3);
  const petals = make(petalGeometry(), solid, racers * 6, 'cages');
  const tops = make(topGeometry(), solid, racers, 'cageTops');
  const shades = make(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), dark, racers, 'cageShades');
  const all = [cases, lids, notes, petals, tops, shades];
  const set = (m: THREE.InstancedMesh, n: number): void => {
    m.count = n;
    m.visible = n > 0;
    if (n) m.instanceMatrix.needsUpdate = true;
  };
  return {
    root, cases, lids, notes, petals, tops, shades,
    show(nCases, nNotes, nPetals, nTops, nShades) {
      set(cases, nCases);
      set(lids, nCases);
      set(notes, nNotes);
      if (nNotes && notes.instanceColor) notes.instanceColor.needsUpdate = true;
      set(petals, nPetals);
      set(tops, nTops);
      set(shades, nShades);
    },
    dispose() {
      root.parent?.remove(root);
      for (const m of all) m.geometry.dispose();
      for (const m of [solid, paper, dark]) m.dispose();
    },
  };
}
