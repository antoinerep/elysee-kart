/**
 * Outils communs aux villes — arbres d'alignement low-poly pour InstancedMesh (base à y = 0, couleurs de sommets,
 * matériau `structure` du circuit). `treeRound` : houppier irrégulier (platane, marronnier) ; `treeClipped` :
 * arbre taillé « en marquise » aux arêtes rabattues ; `topiary` : if taillé en cône.
 */
import * as THREE from 'three';
import { GeometryBatch } from '../../TrackBuilder';

export interface TreeColors {
  trunk: number;
  light: number;
  mid: number;
  dark: number;
}

const DEFAULTS: TreeColors = { trunk: 0x6a4a32, light: 0x6aa348, mid: 0x558f3e, dark: 0x437a35 };

/** Teinte chaque triangle selon son orientation (dessus clair, dessous sombre) : volume lisible sans texture. */
function shadeByFacing(g: THREE.BufferGeometry, c: TreeColors, yFrom: number): void {
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const col = g.getAttribute('color') as THREE.BufferAttribute;
  const light = new THREE.Color(c.light);
  const mid = new THREE.Color(c.mid);
  const dark = new THREE.Color(c.dark);
  for (let i = 0; i + 2 < pos.count; i += 3) {
    if (Math.min(pos.getY(i), pos.getY(i + 1), pos.getY(i + 2)) < yFrom) continue;
    const ny = nor.getY(i);
    const k = ny > 0.45 ? light : ny > -0.2 ? mid : dark;
    for (let j = 0; j < 3; j++) col.setXYZ(i + j, k.r, k.g, k.b);
  }
}

function trunk(b: GeometryBatch, h: number, r: number, color: number): void {
  const g = new THREE.CylinderGeometry(r * 0.75, r, h, 5, 1, true).translate(0, h / 2, 0);
  b.add(g, new THREE.Matrix4(), color);
  g.dispose();
}

/** Houppier rond et bosselé (≈ 30 triangles). Hauteur ≈ 7,5 m, diamètre ≈ 5 m. */
export function treeRound(colors: Partial<TreeColors> = {}): THREE.BufferGeometry {
  const c = { ...DEFAULTS, ...colors };
  const b = new GeometryBatch();
  trunk(b, 3.4, 0.28, c.trunk);
  const ico = new THREE.IcosahedronGeometry(1, 0).toNonIndexed();
  const p = ico.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 1 + 0.16 * Math.sin(x * 7.1 + y * 3.3 + z * 5.7); // même sommet ⇒ même bosse
    p.setXYZ(i, x * k * 2.55, y * k * 2.35 + 5.2, z * k * 2.55);
  }
  ico.computeVertexNormals();
  b.add(ico, new THREE.Matrix4(), c.mid);
  ico.dispose();
  const g = b.build();
  shadeByFacing(g, c, 2.4);
  return g;
}

/** Arbre taillé en rideau, arêtes rabattues (≈ 40 triangles). Emprise 4,4 m, hauteur 7,4 m. */
export function treeClipped(colors: Partial<TreeColors> = {}): THREE.BufferGeometry {
  const c = { ...DEFAULTS, ...colors };
  const b = new GeometryBatch();
  trunk(b, 3.6, 0.26, c.trunk);
  // anneaux carrés aux angles coupés : dessous rentré, flancs légèrement bombés, dessus rabattu
  const ring = (y: number, r: number, cut: number): THREE.Vector3[] => {
    const a = r - cut;
    return ([[a, r], [r, a], [r, -a], [a, -r], [-a, -r], [-r, -a], [-r, a], [-a, r]] as const).map(([x, z]) => new THREE.Vector3(x, y, z));
  };
  const rings = [ring(3.3, 1.75, 0.6), ring(4.2, 2.25, 0.75), ring(6.5, 2.1, 0.75)];
  const col = new THREE.Color(c.mid);
  const mid = new THREE.Vector3();
  for (let k = 0; k + 1 < rings.length; k++)
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      mid.addVectors(rings[k][i], rings[k][j]).setY(k === 0 ? -1.5 : 0);
      b.quad(rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i], col, mid);
    }
  const top = new THREE.Vector3(0, 7.5, 0);
  for (let i = 0; i < 8; i++) b.tri(rings[2][i], rings[2][(i + 1) % 8], top, col, new THREE.Vector3(0, 1, 0));
  const g = b.build();
  shadeByFacing(g, c, 3);
  return g;
}

/** If taillé en cône (≈ 12 triangles), hauteur 3 m : jardins à la française. */
export function topiary(colors: Partial<TreeColors> = {}): THREE.BufferGeometry {
  const c = { ...DEFAULTS, ...colors };
  const b = new GeometryBatch();
  const cone = new THREE.ConeGeometry(0.95, 3, 7, 1, true).translate(0, 1.5, 0);
  b.add(cone, new THREE.Matrix4(), c.dark);
  cone.dispose();
  return b.build();
}
