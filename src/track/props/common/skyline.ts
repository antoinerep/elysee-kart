/**
 * Outils communs aux villes — horizon : une ou plusieurs couronnes verticales (≈ 100 triangles, 1 draw call au
 * total) portant une silhouette de toits peinte par le code. Les couronnes, à des distances différentes, glissent
 * l'une devant l'autre quand on roule : la ville semble continuer au loin.
 *
 * `layers` : du plus loin au plus près. Chaque couche dessine sa bande : `paint(g, w, h, rand)` (canvas transparent,
 * sol en bas), répétée `repeat` fois autour du circuit ; dessiner de façon à ce que les bords se raccordent.
 */
import * as THREE from 'three';
import { mulberry32 } from '../../TrackBuilder';

export interface SkylineLayer {
  radius: number;
  /** Bas et haut de la bande (m). */
  y0: number;
  y1: number;
  repeat: number;
  paint(g: CanvasRenderingContext2D, w: number, h: number, rand: () => number): void;
}

const W = 2048;
const ROW = 128;

export function createSkyline(cx: number, cz: number, layers: ReadonlyArray<SkylineLayer>, seed = 7): THREE.Mesh | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = ROW * layers.length;
  const g = cv.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  const pos: number[] = [];
  const uv: number[] = [];
  const rand = mulberry32(seed);
  layers.forEach((l, i) => {
    g.save();
    g.translate(0, i * ROW);
    g.beginPath();
    g.rect(0, 0, W, ROW);
    g.clip();
    l.paint(g, W, ROW, rand);
    g.restore();
    const v1 = 1 - (i + 0.02) / layers.length;
    const v0 = 1 - (i + 0.99) / layers.length;
    const seg = 48;
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      const b = ((k + 1) / seg) * Math.PI * 2;
      const A = [cx + Math.cos(a) * l.radius, cz + Math.sin(a) * l.radius];
      const B = [cx + Math.cos(b) * l.radius, cz + Math.sin(b) * l.radius];
      const u0 = (k / seg) * l.repeat;
      const u1 = ((k + 1) / seg) * l.repeat;
      // face tournée vers le centre
      pos.push(A[0], l.y0, A[1], B[0], l.y0, B[1], B[0], l.y1, B[1], A[0], l.y0, A[1], B[0], l.y1, B[1], A[0], l.y1, A[1]);
      uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
    }
  });
  // DataTexture (et non CanvasTexture) : la variante miroir retourne les textures canvas quad par quad, ce qui
  // casserait la continuité de la silhouette.
  const img = g.getImageData(0, 0, W, ROW * layers.length);
  const data = new Uint8Array(img.data.length);
  const rows = ROW * layers.length;
  for (let y = 0; y < rows; y++) data.set(img.data.subarray((rows - 1 - y) * W * 4, (rows - y) * W * 4), y * W * 4);
  // sous les pixels vides, on recopie la couleur de la silhouette (sinon liseré noir au filtrage)
  for (let x = 0; x < W; x++) {
    let last = -1;
    for (let y = 0; y < rows; y++) {
      const o = (y * W + x) * 4;
      if (data[o + 3] > 200) last = o;
      else if (last >= 0) data.copyWithin(o, last, last + 3);
    }
  }
  const tex = new THREE.DataTexture(data, W, rows, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, fog: false, side: THREE.DoubleSide }));
  mesh.name = 'skyline';
  mesh.userData.bankAware = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = 10; // après la ville : le test de profondeur écarte ce qui est caché
  return mesh;
}
