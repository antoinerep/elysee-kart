/** Décor qui traverse le volume d'un portique, ou le cache dans les derniers mètres : triangles du circuit, animations à t = 0. */
import { Box3, InstancedMesh, Matrix4, Mesh, Sphere, Triangle, Vector3, type Material } from 'three';
import type { TrackData } from '../../../src/core/types';
import { getTrackSampler } from '../../../src/ai/trackSampler';

export interface Zone {
  /** Demi-largeur (m) autour de la ligne centrale, hauteurs au-dessus de la route, abscisses par rapport au portique. */
  half: number;
  low: number;
  high: number;
  before: number;
  after: number;
}

const _m = new Matrix4();
const _w = new Matrix4();
const _s = new Sphere();
const _tri = new Triangle();

/** Pour chaque abscisse, les noms des maillages qui touchent la zone. */
export function decorIn(track: TrackData, at: readonly number[], zone: Zone): string[][] {
  const sampler = getTrackSampler(track);
  track.root.updateMatrixWorld(true);
  const box = new Box3(new Vector3(-zone.half, zone.low, -zone.before), new Vector3(zone.half, zone.high, zone.after));
  const reach = Math.hypot(zone.half, zone.high, Math.max(zone.before, zone.after));
  const frames = at.map((s) => {
    const p = sampler.pointAt(s, 0, new Vector3());
    p.y = track.sampleGround(p.x, p.z)?.height ?? p.y;
    const f = sampler.tangentAt(s, new Vector3());
    // Repère du portique : x à droite, y en haut, z dans le sens de la course.
    const toWorld = new Matrix4().makeBasis(new Vector3(-f.z, 0, f.x), new Vector3(0, 1, 0), f).setPosition(p);
    return { p, inv: toWorld.invert(), hits: new Set<string>() };
  });
  track.root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || !visible(mesh)) return;
    const geo = mesh.geometry;
    const pos = geo.getAttribute('position');
    if (!pos) return;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const inst = mesh as InstancedMesh;
    const count = inst.isInstancedMesh ? inst.count : 1;
    const n = geo.index ? geo.index.count : pos.count;
    const at3 = (i: number): number => (geo.index ? geo.index.getX(i) : i);
    for (let k = 0; k < count; k++) {
      if (inst.isInstancedMesh) {
        inst.getMatrixAt(k, _m);
        _w.multiplyMatrices(mesh.matrixWorld, _m);
      } else _w.copy(mesh.matrixWorld);
      if (_w.determinant() === 0) continue;
      _s.copy(geo.boundingSphere as Sphere).applyMatrix4(_w);
      for (const f of frames) {
        if (_s.center.distanceTo(f.p) > _s.radius + reach) continue;
        _m.multiplyMatrices(f.inv, _w);
        for (let i = 0; i + 2 < n; i += 3) {
          _tri.a.fromBufferAttribute(pos, at3(i)).applyMatrix4(_m);
          _tri.b.fromBufferAttribute(pos, at3(i + 1)).applyMatrix4(_m);
          _tri.c.fromBufferAttribute(pos, at3(i + 2)).applyMatrix4(_m);
          if (box.intersectsTriangle(_tri)) {
            f.hits.add(path(mesh));
            break;
          }
        }
      }
    }
  });
  return frames.map((f) => [...f.hits]);
}

function visible(m: Mesh): boolean {
  if ((m.material as Material).visible === false) return false;
  for (let o: Mesh['parent'] = m; o; o = o.parent) if (!o.visible) return false;
  return true;
}

function path(m: Mesh): string {
  const names: string[] = [];
  for (let o: Mesh['parent'] = m; o; o = o.parent) if (o.name) names.unshift(o.name);
  return names.join('/') || m.uuid;
}
