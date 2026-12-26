/** Nuit au Lou-vroum — habillage de la chaussée, des bordures et des murets, salle par salle, éclairage compris. */
import * as THREE from 'three';
import type { Steps } from '../../../core/steps';
import type { BuiltTrack } from '../../TrackBuilder';
import { C, filterSteps, lightAt, roomAt, withLight, type RoomId } from './kit';
import { ROAD_HALF_WIDTH, WALL_HALF_WIDTH } from './layout';

interface Look {
  /** Deux tons de chaussée, longueur d'un motif (m). */
  readonly road: readonly [number, number];
  readonly len: number;
  readonly kerb: readonly [number, number];
  readonly verge: number;
  readonly wall: number;
}
const LOOKS: Readonly<Record<RoomId, Look>> = {
  esplanade: { road: [0xb9b6b4, 0xa9a7a8], len: 6, kerb: [0xffffff, 0xffc23d], verge: 0x8d92a8, wall: 0xd9cfb8 },
  hall: { road: [0xe6dcc6, 0xcfc3aa], len: 5, kerb: [0xffffff, 0xd8433a], verge: 0x8f7f62, wall: 0xf0e6d0 },
  escalier: { road: [0xc2414a, 0xa83039], len: 1.8, kerb: [0xffffff, 0xf0b93a], verge: 0xbfb298, wall: 0xf0e6d0 },
  doree: { road: [0xb5713a, 0xa5642f], len: 2.4, kerb: [0xffffff, 0xf0b93a], verge: 0x8a5228, wall: 0xf0b93a },
  salon: { road: [0xc48a4d, 0xb67c42], len: 2.4, kerb: [0xffffff, 0xf0b93a], verge: 0x8e5a30, wall: 0xf0b93a },
  galerie: { road: [0xd19a5c, 0xc28b4f], len: 2.4, kerb: [0xffffff, 0xd8433a], verge: 0xa06c3a, wall: 0xf0e6d0 },
  bleue: { road: [0xd0a877, 0xc09868], len: 2.4, kerb: [0xffffff, 0x4f8cff], verge: 0x86684a, wall: 0x6f9bff },
  fosse: { road: [0xb7a68a, 0xa8977c], len: 3, kerb: [0xffffff, 0xff9a3d], verge: 0x7d6e58, wall: 0xc9b897 },
  donjon: { road: [0xb7a68a, 0xa8977c], len: 3, kerb: [0xffffff, 0xff9a3d], verge: 0x7d6e58, wall: 0xc9b897 },
  cour: { road: [0xe4e2de, 0xd2d1d2], len: 4, kerb: [0xffffff, 0x35b0a5], verge: 0xa9aebb, wall: 0xf3ede0 },
  passage: { road: [0xcabda5, 0xb9ac94], len: 4, kerb: [0xffffff, 0xffc23d], verge: 0x968a75, wall: 0xe6d9bd },
};
const CARPET = [0xe2394c, 0xd42f43] as const;
const GILT = [0xffffff, 0xffc845] as const;
const LACE = [0xffffff, 0xff8fa3] as const;
/** « Vernissage » : tapis rouge partout où l'on défile, parquet blond et pierre claire ailleurs. */
const GALA: Readonly<Record<RoomId, Look>> = {
  esplanade: { road: CARPET, len: 3, kerb: GILT, verge: 0xe3dccb, wall: 0xfff6e2 },
  hall: { road: CARPET, len: 3, kerb: GILT, verge: 0xe9dcc0, wall: 0xfff6e2 },
  escalier: { road: CARPET, len: 1.8, kerb: GILT, verge: 0xe8ddc6, wall: 0xfff6e2 },
  doree: { road: CARPET, len: 3, kerb: GILT, verge: 0xd9a35c, wall: 0xffd76a },
  salon: { road: [0xe0b277, 0xd5a468], len: 2.4, kerb: LACE, verge: 0xe0b77c, wall: 0xfff1d6 },
  galerie: { road: CARPET, len: 3, kerb: GILT, verge: 0xe6c591, wall: 0xffffff },
  bleue: { road: [0xe3bf88, 0xd8b177], len: 2.4, kerb: [0xffffff, 0x4fa3ff], verge: 0xe2c79c, wall: 0xffffff },
  fosse: { road: [0xb9d6d2, 0xaac9c6], len: 3, kerb: [0xffffff, 0xff9a5c], verge: 0xdccba6, wall: 0xfff3d8 },
  donjon: { road: [0xb9d6d2, 0xaac9c6], len: 3, kerb: [0xffffff, 0xff9a5c], verge: 0xdccba6, wall: 0xfff3d8 },
  cour: { road: CARPET, len: 3, kerb: GILT, verge: 0xe6e6e2, wall: 0xffffff },
  passage: { road: CARPET, len: 3, kerb: GILT, verge: 0xe3d7be, wall: 0xfff6e2 },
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

export function* skinSteps(track: BuiltTrack, day = false): Steps<void> {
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
      const room = roomAt(x, z);
      const look = (day ? GALA : LOOKS)[room];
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
        const l = day ? withLight(true, () => lightAt(0, 0, room)) : lightAt(pos.getX(k), pos.getZ(k), room);
        col.setXYZ(k, Math.min(1, base.r * Math.max(floor, l.r)), Math.min(1, base.g * Math.max(floor, l.g)), Math.min(1, base.b * Math.max(floor, l.b)));
      }
    }
    col.needsUpdate = true;
    yield;
  }
}
