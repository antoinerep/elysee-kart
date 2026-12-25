/**
 * Outils partagés des modèles pilotes + karts (M3.6) :
 * - matériaux toon partagés (gradient 3 tons, couleurs de sommet) + matériau de contour « inverted hull » ;
 * - `PartBuilder` : accumule des primitives colorées puis les fusionne en UNE géométrie (1 draw call) ;
 * - géométrie de roue partagée.
 * Indépendant de render/KartModel.ts (en cours d'évolution) ; mêmes conventions d'échelle/orientation.
 * Code de construction uniquement (hors boucle chaude) : les allocations y sont acceptables.
 */
import * as THREE from 'three';
import { RimToonMaterial } from '../rimLight';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const DARK = 0x1a1a1f;
export const METAL = 0x9aa0aa;
export const CHROME = 0xd6dbe2;
export const SKIN = 0xf0c8a0;
export const WHITE = 0xf4f4f4;
export const GOLD = 0xf2c14e;
export const FR_BLUE = 0x0055a4;
export const FR_RED = 0xef4135;

let gradient: THREE.DataTexture | null = null;
/** Gradient 3 tons (NearestFilter) partagé. */
export function characterGradient(): THREE.DataTexture {
  if (!gradient) {
    gradient = new THREE.DataTexture(new Uint8Array([70, 160, 255]), 3, 1, THREE.RedFormat);
    gradient.minFilter = THREE.NearestFilter;
    gradient.magFilter = THREE.NearestFilter;
    gradient.generateMipmaps = false;
    gradient.needsUpdate = true;
  }
  return gradient;
}

let toonVC: THREE.MeshToonMaterial | null = null;
/** Matériau toon à couleurs de sommet partagé (portiques, accessoires). */
export function characterMaterial(): THREE.MeshToonMaterial {
  if (!toonVC) toonVC = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: characterGradient() });
  return toonVC;
}

let kartMat: RimToonMaterial | null = null;
/** Le même, avec le liseré clair (`rimLight.ts`) : karts et pilotes seulement. */
export function kartMaterial(): THREE.MeshToonMaterial {
  if (!kartMat) kartMat = new RimToonMaterial({ vertexColors: true, gradientMap: characterGradient() });
  return kartMat;
}

let outlineMat: THREE.MeshBasicMaterial | null = null;
/** Contour « inverted hull » : faces arrière noires d'une copie légèrement agrandie. */
export function outlineMaterial(): THREE.MeshBasicMaterial {
  if (!outlineMat) outlineMat = new THREE.MeshBasicMaterial({ color: 0x0b0b10, side: THREE.BackSide });
  return outlineMat;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _c = new THREE.Color();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _dir = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);

/** Accumulateur de pièces → une seule BufferGeometry (position, normal, color). */
export class PartBuilder {
  private readonly parts: THREE.BufferGeometry[] = [];

  /** Ajoute `geo` (consommée) colorée, transformée par position / rotation Euler XYZ / échelle. */
  add(geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): void {
    _q.setFromEuler(_e.set(rx, ry, rz));
    _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    this.addMatrix(geo, color, _m);
  }

  addMatrix(geo: THREE.BufferGeometry, color: number, m: THREE.Matrix4): void {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.clearGroups();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    g.applyMatrix4(m);
    const n = g.getAttribute('position').count;
    const col = new Float32Array(n * 3);
    _c.setHex(color);
    for (let i = 0; i < n; i++) {
      col[i * 3] = _c.r;
      col[i * 3 + 1] = _c.g;
      col[i * 3 + 2] = _c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts.push(g);
    geo.dispose();
  }

  /** Ajoute une géométrie déjà colorée (attributs position, normal, color ; consommée telle quelle). */
  addRaw(geo: THREE.BufferGeometry): void {
    const g = geo.index ? geo.toNonIndexed() : geo;
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'color') g.deleteAttribute(name);
    g.clearGroups();
    this.parts.push(g);
    if (g !== geo) geo.dispose();
  }

  // ── Raccourcis ──
  box(c: number, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): void {
    this.add(new THREE.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz);
  }

  /** Sphère low-poly (ellipsoïde via sx/sy/sz). */
  sphere(c: number, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ws = 8, hs = 6): void {
    this.add(new THREE.SphereGeometry(r, ws, hs), c, x, y, z, 0, 0, 0, sx, sy, sz);
  }

  cyl(c: number, rt: number, rb: number, h: number, seg: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): void {
    this.add(new THREE.CylinderGeometry(rt, rb, h, seg), c, x, y, z, rx, ry, rz);
  }

  cone(c: number, r: number, h: number, seg: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): void {
    this.add(new THREE.ConeGeometry(r, h, seg), c, x, y, z, rx, ry, rz);
  }

  torus(c: number, R: number, r: number, radial: number, tubular: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): void {
    this.add(new THREE.TorusGeometry(R, r, radial, tubular), c, x, y, z, rx, ry, rz);
  }

  /** Cylindre (membre, tube) tendu entre deux points. */
  limb(c: number, r: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, seg = 6): void {
    _a.set(ax, ay, az);
    _b.set(bx, by, bz);
    _dir.subVectors(_b, _a);
    const len = _dir.length();
    _q.setFromUnitVectors(Y, _dir.normalize());
    _m.compose(_p.addVectors(_a, _b).multiplyScalar(0.5), _q, _s.set(1, 1, 1));
    this.addMatrix(new THREE.CylinderGeometry(r, r, len, seg, 1), c, _m);
  }

  /** Étoile à 5 branches extrudée (dans le plan XY, épaisseur selon Z), orientée par rx/ry/rz. */
  star(c: number, R: number, depth: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): void {
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? R : R * 0.45;
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
    g.translate(0, 0, -depth / 2);
    this.add(g, c, x, y, z, rx, ry, rz);
  }

  /** Petite étoile bon marché (octaèdre aplati, 8 triangles). */
  sparkle(c: number, r: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): void {
    this.add(new THREE.OctahedronGeometry(r, 0), c, x, y, z, rx, ry, rz, 1, 1, 0.35);
  }

  get empty(): boolean {
    return this.parts.length === 0;
  }

  /** Sommets ajoutés jusqu'ici (la fusion garde l'ordre). */
  get vertexCount(): number {
    return this.parts.reduce((n, p) => n + p.getAttribute('position').count, 0);
  }

  build(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts.length = 0;
    if (!merged) throw new Error('characters : fusion de géométrie impossible');
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    return merged;
  }
}

const wheelGeos: (THREE.BufferGeometry | null)[] = [null, null, null, null, null];
/**
 * Roue partagée par tous les karts (pneu 10 pans + moyeu). Axe de rotation = X local.
 * `kind` : 0 = standard, 1 = larges (pneu large, moyeu sombre), 2 = jantes dorées à rayons (Atelier), 3 = roue de charrette en bois,
 * 4 = tracteur (crampons, voile crème).
 * Une géométrie par type, partagée : toujours 1 draw call par roue.
 */
export function characterWheelGeometry(kind = 0): THREE.BufferGeometry {
  const k = kind === 1 || kind === 2 || kind === 3 || kind === 4 ? kind : 0;
  let g = wheelGeos[k];
  if (!g) {
    const b = new PartBuilder();
    if (k === 0) {
      b.add(new THREE.CylinderGeometry(0.32, 0.32, 0.28, 10), DARK, 0, 0, 0, 0, 0, Math.PI / 2);
      b.add(new THREE.CylinderGeometry(0.15, 0.15, 0.3, 6), METAL, 0, 0, 0, 0, 0, Math.PI / 2);
    } else if (k === 1) {
      b.add(new THREE.CylinderGeometry(0.33, 0.33, 0.4, 10), DARK, 0, 0, 0, 0, 0, Math.PI / 2);
      b.add(new THREE.CylinderGeometry(0.19, 0.19, 0.42, 6), 0x3a3d44, 0, 0, 0, 0, 0, Math.PI / 2);
      b.add(new THREE.CylinderGeometry(0.06, 0.06, 0.44, 6), CHROME, 0, 0, 0, 0, 0, Math.PI / 2);
    } else if (k === 3) {
      // Ajourée : cerclage sombre, jante et six rayons de bois, moyeu doré
      b.torus(DARK, 0.285, 0.04, 3, 12, 0, 0, 0, 0, Math.PI / 2, 0);
      b.add(new THREE.TorusGeometry(0.235, 0.045, 3, 12), 0xa8743c, 0, 0, 0, 0, Math.PI / 2, 0, 1, 1, 1.7);
      for (let i = 0; i < 3; i++) b.box(0xc28d4f, 0.07, 0.48, 0.05, 0, 0, 0, (i * Math.PI) / 3);
      b.add(new THREE.CylinderGeometry(0.075, 0.075, 0.26, 6), GOLD, 0, 0, 0, 0, 0, Math.PI / 2);
    } else if (k === 4) {
      // Pneu à crampons, voile crème creux, moyeu orange
      b.add(new THREE.CylinderGeometry(0.295, 0.295, 0.27, 12), DARK, 0, 0, 0, 0, 0, Math.PI / 2);
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5;
        b.box(0x2b2b32, 0.28, 0.05, 0.06, 0, Math.cos(a) * 0.295, Math.sin(a) * 0.295, a);
      }
      b.add(new THREE.CylinderGeometry(0.19, 0.19, 0.285, 10), 0xfff3c4, 0, 0, 0, 0, 0, Math.PI / 2);
      b.add(new THREE.CylinderGeometry(0.08, 0.08, 0.32, 6), 0xe0601a, 0, 0, 0, 0, 0, Math.PI / 2);
    } else {
      b.add(new THREE.CylinderGeometry(0.31, 0.31, 0.24, 12), DARK, 0, 0, 0, 0, 0, Math.PI / 2);
      b.add(new THREE.CylinderGeometry(0.22, 0.22, 0.26, 10), GOLD, 0, 0, 0, 0, 0, Math.PI / 2);
      b.add(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 6), CHROME, 0, 0, 0, 0, 0, Math.PI / 2);
      // Rayons chromés (dans le plan YZ, légèrement saillants) : tournent avec la roue autour de X
      for (let i = 0; i < 3; i++) b.add(new THREE.BoxGeometry(0.28, 0.42, 0.035), CHROME, 0, 0, 0, (i * Math.PI) / 3, 0, 0);
    }
    g = b.build();
    wheelGeos[k] = g;
  }
  return g;
}

/** Nombre de triangles d'une géométrie (indexée ou non). */
export function triangleCount(g: THREE.BufferGeometry): number {
  return g.index ? g.index.count / 3 : g.getAttribute('position').count / 3;
}

/** Crée le maillage de contour d'un maillage (copie BackSide agrandie autour du centre de sa boîte). */
export function makeOutline(mesh: THREE.Mesh, thickness = 0.03): THREE.Mesh {
  const g = mesh.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  const bb = g.boundingBox as THREE.Box3;
  const center = bb.getCenter(new THREE.Vector3());
  const size = bb.getSize(new THREE.Vector3());
  const o = new THREE.Mesh(g, outlineMaterial());
  // Échelle par axe : épaisseur ≈ constante (thickness) sur chaque face de la boîte englobante.
  o.scale.set(1 + (2 * thickness) / Math.max(size.x, 0.1), 1 + (2 * thickness) / Math.max(size.y, 0.1), 1 + (2 * thickness) / Math.max(size.z, 0.1));
  o.position.set(center.x * (1 - o.scale.x), center.y * (1 - o.scale.y), center.z * (1 - o.scale.z));
  o.castShadow = false;
  o.receiveShadow = false;
  o.name = `${mesh.name}-outline`;
  return o;
}
