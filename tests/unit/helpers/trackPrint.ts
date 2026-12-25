/**
 * Empreinte d'un circuit : tracé, sol, objets, sommets, matériaux et, dans un navigateur, pixels des textures peintes.
 * Une ligne par élément : `diff` dit lequel a changé. Sert à comparer deux façons de construire le même circuit.
 */
import * as THREE from 'three';
import type { TrackData } from '../../../src/core/types';

const buf = new DataView(new ArrayBuffer(8));

function hash(values: ArrayLike<number>): string {
  let h = 0x811c9dc5;
  const mix = (v: number): void => {
    h = Math.imul(h ^ v, 0x01000193);
  };
  for (let i = 0; i < values.length; i++) {
    buf.setFloat64(0, values[i]);
    mix(buf.getInt32(0));
    mix(buf.getInt32(4));
    h ^= h >>> 15;
  }
  return `${values.length}:${(h >>> 0).toString(16)}`;
}

const vec = (v: THREE.Vector3): number[] => [v.x, v.y, v.z];

function paint(t: THREE.Texture | null | undefined): string {
  if (!t) return '-';
  const img = t.image as { width?: number; height?: number; data?: ArrayLike<number>; getContext?: (k: '2d') => CanvasRenderingContext2D | null } | null;
  if (img?.data) return hash(img.data);
  const g = img?.getContext?.('2d');
  return g ? hash(g.getImageData(0, 0, img!.width!, img!.height!).data) : `${img?.width ?? 0}x${img?.height ?? 0}`;
}

export function trackPrint(t: TrackData): string[] {
  const out: string[] = [];
  const line = (name: string, v: ArrayLike<number> | string | number | undefined): void => void out.push(`${name} ${v === undefined ? '-' : typeof v === 'object' ? hash(v) : v}`);
  line('nom', `${t.name} ${t.variant ?? ''}`);
  line('longueur', t.length);
  line('largeurs', [t.roadHalfWidth, t.wallHalfWidth]);
  line('tracé', t.centerline.points.flatMap(vec));
  line('départ', [...vec(t.spawn.position), ...vec(t.spawn.forward)]);
  for (const k of ['ramps', 'shortcuts', 'hardShortcuts', 'environment', 'checkpoints', 'gridSlots', 'itemBoxes', 'airCoins', 'airRings'] as const)
    line(k, JSON.stringify(t[k], (_, v: unknown) => (v instanceof THREE.Object3D || typeof v === 'function' ? undefined : v))?.split('').map((c) => c.charCodeAt(0)));
  line('obstacles', t.movingObstacles?.flatMap((o) => [...vec(o.position), o.radius]));
  // sol sous une grille autour de la piste
  const ground: number[] = [];
  const p = new THREE.Vector3();
  for (let i = 0; i < 400; i++) {
    t.centerline.getPoint(i / 400, p);
    for (const [dx, dz] of [[0, 0], [7, 3], [-5, 9], [-14, -8], [22, -17]]) {
      const g = t.sampleGround(p.x + dx, p.z + dz);
      ground.push(...(g ? [g.height, ...vec(g.normal)] : [-999]));
    }
  }
  line('sol', ground);
  t.root.updateMatrixWorld(true);
  let k = 0;
  t.root.traverse((o) => {
    const id = `${k++} ${o.type} ${o.name}`;
    line(`${id} place`, o.matrixWorld.elements);
    line(`${id} état`, `${o.visible} ${o.castShadow} ${o.receiveShadow} ${o.renderOrder} ${o.frustumCulled} ${Object.keys(o.userData).join()}`);
    const m = o as THREE.InstancedMesh;
    if (!m.geometry) return;
    for (const [name, a] of Object.entries(m.geometry.attributes)) line(`${id} ${name} ${a.itemSize} ${a.normalized}`, (a as THREE.BufferAttribute).array);
    if (m.geometry.index) line(`${id} index`, m.geometry.index.array);
    line(`${id} portée`, `${JSON.stringify(m.geometry.groups)} ${m.geometry.drawRange.start} ${m.geometry.drawRange.count}`);
    if (m.isInstancedMesh) {
      line(`${id} exemplaires`, m.instanceMatrix.array);
      line(`${id} teintes`, m.instanceColor?.array);
    }
    for (const mat of [m.material].flat() as THREE.MeshToonMaterial[])
      line(`${id} matière`, `${mat.type} ${mat.name} ${mat.color?.getHex()} ${mat.side} ${mat.transparent} ${mat.opacity} ${mat.vertexColors} ${paint(mat.map)} ${paint(mat.gradientMap)} ${paint(mat.emissiveMap)}`);
  });
  return out;
}

/** Lignes qui diffèrent (dix au plus). */
export function diff(a: readonly string[], b: readonly string[]): string[] {
  const out = a.length === b.length ? [] : [`${a.length} éléments contre ${b.length}`];
  for (let i = 0; i < Math.min(a.length, b.length) && out.length < 10; i++) if (a[i] !== b[i]) out.push(`${a[i]} | ${b[i]}`);
  return out;
}
