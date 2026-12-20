/**
 * Circuit de repli MINIMAL (créé par agent-engine-dev car `testTrack.ts` n'existait pas encore).
 * Ovale plat : route, bas-côtés, murs, 1 tremplin, 1 pad de boost. À remplacer par `createTestTrack`
 * d'agent-track-artist (main.ts le prend automatiquement s'il existe).
 */
import * as THREE from 'three';
import type { GroundHit, RampInfo, SurfaceType, TrackData, TrackProjection } from '../core/types';

const SAMPLES = 600;
const ROAD_HALF = 7;
const WALL_HALF = 12;
const RAMP_T0 = 0.2;
const RAMP_LEN = 7; // m
const RAMP_HEIGHT = 1.1;
const PAD_T0 = 0.62;
const PAD_LEN = 5;

export function createFlatTrack(): TrackData {
  const ctrl: THREE.Vector3[] = [];
  // ovale ~ 170 × 90 m (sens anti-horaire vu de dessus)
  const A = 85;
  const B = 45;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    ctrl.push(new THREE.Vector3(A * Math.sign(c) * Math.pow(Math.abs(c), 0.6), 0, B * Math.sign(s) * Math.pow(Math.abs(s), 0.6)));
  }
  const curve = new THREE.CatmullRomCurve3(ctrl, true, 'centripetal');
  const length = curve.getLength();
  const pts: THREE.Vector3[] = curve.getSpacedPoints(SAMPLES).slice(0, SAMPLES);
  const tans: THREE.Vector3[] = pts.map((_, i) => {
    const n = pts[(i + 1) % SAMPLES];
    const p = pts[(i - 1 + SAMPLES) % SAMPLES];
    return new THREE.Vector3().subVectors(n, p).setY(0).normalize();
  });
  const rampLenT = RAMP_LEN / length;
  const padLenT = PAD_LEN / length;

  // ── Requêtes ──
  const proj: TrackProjection = { t: 0, point: new THREE.Vector3(), tangent: new THREE.Vector3(), lateral: 0 };
  let lastIdx = 0;
  function nearest(x: number, z: number): number {
    // recherche locale puis globale si on s'est éloigné
    let best = lastIdx;
    let bestD = Infinity;
    for (let k = -40; k <= 40; k++) {
      const i = (lastIdx + k + SAMPLES) % SAMPLES;
      const d = (pts[i].x - x) ** 2 + (pts[i].z - z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (bestD > 30 * 30) {
      for (let i = 0; i < SAMPLES; i++) {
        const d = (pts[i].x - x) ** 2 + (pts[i].z - z) ** 2;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    }
    lastIdx = best;
    return best;
  }
  function projectXZ(x: number, z: number): TrackProjection {
    const i = nearest(x, z);
    const p = pts[i];
    const tg = tans[i];
    // affinage le long de la tangente
    const along = (x - p.x) * tg.x + (z - p.z) * tg.z;
    proj.point.set(p.x + tg.x * along, 0, p.z + tg.z * along);
    proj.tangent.copy(tg);
    proj.t = (((i + along / (length / SAMPLES)) / SAMPLES) % 1 + 1) % 1;
    // droite du pilote = (-tz, 0, tx)
    proj.lateral = (x - proj.point.x) * -tg.z + (z - proj.point.z) * tg.x;
    return proj;
  }

  const hit: GroundHit = { height: 0, normal: new THREE.Vector3(0, 1, 0), surface: 'road' };
  const rampNormal = new THREE.Vector3();
  function sampleGround(x: number, z: number): GroundHit | null {
    const pr = projectXZ(x, z);
    const lat = Math.abs(pr.lateral);
    let surface: SurfaceType = lat <= ROAD_HALF ? 'road' : 'offroad';
    hit.height = 0;
    hit.normal.set(0, 1, 0);
    const dt = pr.t - RAMP_T0;
    if (lat <= ROAD_HALF - 2 && dt >= 0 && dt <= rampLenT) {
      surface = 'ramp';
      const u = dt / rampLenT;
      hit.height = RAMP_HEIGHT * u;
      const slope = RAMP_HEIGHT / RAMP_LEN;
      rampNormal.copy(pr.tangent).multiplyScalar(-slope).setY(1).normalize();
      hit.normal.copy(rampNormal);
    }
    const dp = pr.t - PAD_T0;
    if (lat <= 3 && dp >= 0 && dp <= padLenT) surface = 'boost';
    hit.surface = surface;
    return hit;
  }

  // ── Visuel ──
  const root = new THREE.Group();
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshLambertMaterial({ color: 0x6fae4a }));
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.02;
  grass.receiveShadow = true;
  root.add(grass);

  function ribbon(halfIn: number, halfOut: number, y0: number, y1: number, color: number, vertical: boolean): THREE.Mesh {
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= SAMPLES; i++) {
      const p = pts[i % SAMPLES];
      const tg = tans[i % SAMPLES];
      const rx = -tg.z;
      const rz = tg.x;
      if (vertical) {
        pos.push(p.x + rx * halfIn, y0, p.z + rz * halfIn, p.x + rx * halfIn, y1, p.z + rz * halfIn);
      } else {
        pos.push(p.x + rx * halfIn, y0, p.z + rz * halfIn, p.x + rx * halfOut, y0, p.z + rz * halfOut);
      }
      if (i < SAMPLES) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
    m.receiveShadow = true;
    return m;
  }
  root.add(ribbon(-ROAD_HALF, ROAD_HALF, 0.01, 0, 0x4a4d57, false));
  root.add(ribbon(ROAD_HALF, ROAD_HALF + 0.6, 0.015, 0, 0xffffff, false));
  root.add(ribbon(-ROAD_HALF - 0.6, -ROAD_HALF, 0.015, 0, 0xef4135, false));
  root.add(ribbon(WALL_HALF, 0, 0, 1.2, 0x0055a4, true));
  root.add(ribbon(-WALL_HALF, 0, 0, 1.2, 0xf2f2f2, true));

  // Tremplin (coin) + pad
  const iR = Math.floor(RAMP_T0 * SAMPLES);
  const rampPos = pts[iR].clone();
  const rampFwd = tans[iR].clone();
  const rampW = (ROAD_HALF - 2) * 2;
  const wedgeGeo = new THREE.BufferGeometry();
  const hw = rampW / 2;
  // prisme : base z∈[0,L], hauteur 0 → H
  const v = [
    -hw, 0, 0, hw, 0, 0, -hw, 0, RAMP_LEN, hw, 0, RAMP_LEN, -hw, RAMP_HEIGHT, RAMP_LEN, hw, RAMP_HEIGHT, RAMP_LEN,
  ];
  wedgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  wedgeGeo.setIndex([0, 4, 1, 1, 4, 5, 2, 3, 4, 3, 5, 4, 0, 2, 4, 1, 5, 3]);
  wedgeGeo.computeVertexNormals();
  const wedge = new THREE.Mesh(wedgeGeo, new THREE.MeshLambertMaterial({ color: 0xffb703, side: THREE.DoubleSide }));
  wedge.position.copy(rampPos);
  wedge.rotation.y = Math.atan2(rampFwd.x, rampFwd.z);
  wedge.castShadow = wedge.receiveShadow = true;
  root.add(wedge);

  const iP = Math.floor(PAD_T0 * SAMPLES);
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(6, PAD_LEN), new THREE.MeshBasicMaterial({ color: 0x7fffd4 }));
  pad.rotation.x = -Math.PI / 2;
  const padHolder = new THREE.Group();
  padHolder.add(pad);
  pad.position.set(0, 0.03, PAD_LEN / 2);
  padHolder.position.copy(pts[iP]);
  padHolder.rotation.y = Math.atan2(tans[iP].x, tans[iP].z);
  root.add(padHolder);

  const start = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 1.2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  start.rotation.x = -Math.PI / 2;
  const startHolder = new THREE.Group();
  startHolder.add(start);
  start.position.y = 0.03;
  startHolder.position.copy(pts[0]);
  startHolder.rotation.y = Math.atan2(tans[0].x, tans[0].z);
  root.add(startHolder);

  const ramps: RampInfo[] = [{ position: rampPos, forward: rampFwd, launchUp: 11 }];
  const spawnIdx = SAMPLES - 8;
  return {
    name: 'Ovale de repli',
    root,
    centerline: curve,
    roadHalfWidth: ROAD_HALF,
    wallHalfWidth: WALL_HALF,
    length,
    spawn: { position: pts[spawnIdx].clone(), forward: tans[spawnIdx].clone() },
    ramps,
    sampleGround,
    project: (p: THREE.Vector3) => projectXZ(p.x, p.z),
    environment: { skyColor: 0x9fd4ff, fogColor: 0xbfe3ff, fogNear: 140, fogFar: 600 },
  };
}
