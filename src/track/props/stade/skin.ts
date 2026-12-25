/** Le Grand Stade — habillage de la chaussée, des bordures et des murets, zone par zone, éclairage compris. */
import * as THREE from 'three';
import type { Steps } from '../../../core/steps';
import type { BuiltTrack } from '../../TrackBuilder';
import { C, filterSteps, lightAt } from './kit';
import { ROAD_HALF_WIDTH, WALL_HALF_WIDTH, zoneAt, type Zone } from './layout';

interface Look {
  /** Deux tons de chaussée, longueur d'un motif (m). */
  readonly road: readonly [number, number];
  readonly len: number;
  readonly kerb: readonly [number, number];
  readonly verge: number;
  readonly wall: number;
}
const LOOKS: Readonly<Record<Zone, Look>> = {
  parvis: { road: [0xb4b6cc, 0xa2a5c0], len: 6, kerb: [0xffffff, 0xff8a2b], verge: 0x7d83ac, wall: 0xc8a8ff },
  tunnel: { road: [0x8d90ac, 0x7e82a0], len: 5, kerb: [0xffffff, 0x8a4fe0], verge: 0x6d708a, wall: 0x7df0c0 },
  pelouse: { road: [0xd87a52, 0xcb6c47], len: 7, kerb: [0xffffff, 0x3f6fe0], verge: 0x3da43f, wall: 0xf4f4ff },
  boite: { road: [0x6a62b8, 0x5a52a6], len: 5, kerb: [0xffffff, 0xff6fb5], verge: 0x4a3f86, wall: 0x7df0c0 },
  tribune: { road: [0xaeb3cc, 0x9ea4c0], len: 6, kerb: [0xffffff, 0x18a3b8], verge: 0x7d86a6, wall: 0xffb36b },
  echarpe: { road: [0x8a4fe0, 0x7df0c0], len: 6, kerb: [0xffffff, 0xff8a2b], verge: 0x5b2fa3, wall: 0xffd23c },
};
/** Éclairage minimal de la chaussée et des bordures : lisibles partout, même entre deux lampes. */
const ROAD_MIN = 0.8;
const KERB_MIN = 0.94;

/** Milieu des sommets extrêmes des triangles commençant en `i` et `j` (plan XZ). */
function pair(pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number, j: number, out: THREE.Vector2): void {
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const s of [i, j])
    for (let k = s; k < s + 3; k++) {
      x0 = Math.min(x0, pos.getX(k));
      x1 = Math.max(x1, pos.getX(k));
      z0 = Math.min(z0, pos.getZ(k));
      z1 = Math.max(z1, pos.getZ(k));
    }
  out.set((x0 + x1) / 2, (z0 + z1) / 2);
}

export function* skinSteps(track: BuiltTrack): Steps<void> {
  const { spline } = track;
  const terrain = track.root.getObjectByName('terrain') as THREE.Mesh;
  const structures = track.root.getObjectByName('structures') as THREE.Mesh;
  structures.castShadow = false; // aucun soleil la nuit, encore moins sous un plafond
  yield* filterSteps(terrain.geometry, (_x, _y, _z, area) => area < 2000);
  yield;
  const probe = new THREE.Vector3();
  const base = new THREE.Color();
  const mid = new THREE.Vector2();
  for (const mesh of [terrain, structures]) {
    const pos = mesh.geometry.getAttribute('position');
    const col = mesh.geometry.getAttribute('color');
    for (let i = 0; i < pos.count; i += 3) {
      if (i % 9000 === 8997) yield;
      // les deux triangles d'une même dalle prennent le même motif : milieu de leur diagonale commune
      const mate = i % 6 === 0 && i + 3 < pos.count ? i + 3 : i;
      if (i % 6 === 0) pair(pos, i, mate, mid);
      const x = mid.x;
      const z = mid.y;
      const zone = zoneAt(x, z);
      const look = LOOKS[zone];
      const p = track.project(probe.set(x, 0, z));
      const s = p.t * spline.length;
      const lat = Math.abs(p.lateral);
      let floor = 0;
      if (mesh === structures) {
        if (lat < WALL_HALF_WIDTH - 0.1) continue; // tremplins : couleurs vives d'origine
        base.copy(C(look.wall));
        floor = 0.8;
      } else if (lat > WALL_HALF_WIDTH + 0.3) base.copy(C(look.verge));
      else if (s < 3.2 && lat < ROAD_HALF_WIDTH) continue; // damier de départ
      else if (lat > ROAD_HALF_WIDTH + 0.05) base.copy(C(look.verge));
      else if (lat > ROAD_HALF_WIDTH - 1.25) {
        base.copy(C(look.kerb[Math.floor(s / 3) % 2]));
        floor = KERB_MIN;
      } else {
        const dash = lat < 0.2 && Math.floor(s / 3) % 2 === 0;
        base.copy(C(dash ? 0xfff6dc : look.road[Math.floor(s / look.len) % 2]));
        floor = ROAD_MIN;
      }
      for (let k = i; k < i + 3; k++) {
        const l = lightAt(pos.getX(k), pos.getY(k), pos.getZ(k), zone);
        col.setXYZ(k, Math.min(1, base.r * Math.max(floor, l.r)), Math.min(1, base.g * Math.max(floor, l.g)), Math.min(1, base.b * Math.max(floor, l.b)));
      }
    }
    col.needsUpdate = true;
    yield;
  }
}
