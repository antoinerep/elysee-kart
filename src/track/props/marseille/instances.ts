/**
 * Marseille — géométries des props répétés (InstancedMesh) : platanes, pins parasols, palmiers, cyprès, voiliers,
 * pointus (coque « neutre », teintée par `instanceColor`), et vol de mouettes animé dans le vertex shader.
 */
import * as THREE from 'three';
import { GeometryBatch } from '../../TrackBuilder';
import { MRS } from './kit';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL6 = new THREE.CylinderGeometry(1, 1, 1, 6);
const CONE6 = new THREE.ConeGeometry(1, 1, 6, 1, true);
const CONE4 = new THREE.ConeGeometry(1, 1, 4);
const ICO = new THREE.IcosahedronGeometry(1, 0);

function put(b: GeometryBatch, g: THREE.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, ry = 0, rx = 0, rz = 0): void {
  _e.set(rx, ry, rz, 'YXZ');
  _q.setFromEuler(_e);
  _m.compose(new THREE.Vector3(x, y, z), _q, new THREE.Vector3(sx, sy, sz));
  b.add(g, _m, color);
}

/** Platane : tronc clair tacheté, houppier arrondi. */
export function planeTreeGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  put(b, CYL6, 0, 2.2, 0, 0.35, 5.4, 0.35, 0xbfb59a);
  put(b, ICO, 0, 6.6, 0, 3.4, 2.8, 3.4, 0x6f9a3e);
  put(b, ICO, 1.2, 7.6, -0.6, 2.2, 1.9, 2.2, 0x7fa84a);
  return b.build();
}

/** Pin parasol : tronc fourchu et incliné, couronne en coussins plats. */
export function umbrellaPineGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  put(b, BOX, 0.5, 2.6, 0, 0.42, 5.6, 0.42, MRS.trunk, 0, 0, -0.18);
  put(b, BOX, 1.7, 5.6, 0.2, 0.26, 2.2, 0.26, MRS.trunk, 0, 0, -0.75);
  put(b, CYL6, 0.9, 6.7, 0, 2.9, 1.1, 2.6, 0x5c8238, 0.4);
  put(b, CONE6, 2.9, 6.5, 0.5, 2.1, 0.9, 2.1, 0x5c8238, 1.1);
  put(b, CONE6, 2.9, 5.75, 0.5, 2.1, -0.6, 2.1, 0x466a2d, 1.1);
  put(b, CONE4, 1, 7.6, 0, 2.3, 0.8, 2.1, 0x6f9744, Math.PI / 8);
  return b.build();
}

/** Palmier : stipe écailleux et neuf palmes retombantes à deux faces. */
export function palmGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  put(b, CYL6, 0, 3.4, 0, 0.26, 6.8, 0.26, 0x9a7c58);
  put(b, CYL6, 0, 6.7, 0, 0.42, 0.7, 0.42, 0xb8834a);
  const c = [new THREE.Color(0x6a9a42), new THREE.Color(0x558236)];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const n = new THREE.Vector3(-d.z, 0, d.x);
    const P = (r: number, y: number, w: number): THREE.Vector3 => new THREE.Vector3(d.x * r + n.x * w, y, d.z * r + n.z * w);
    const up = new THREE.Vector3(0, 1, 0);
    const down = new THREE.Vector3(0, -1, 0);
    for (const f of [up, down]) {
      b.quad(P(0.2, 6.9, -0.12), P(1.7, 7.7, -0.42), P(1.7, 7.7, 0.42), P(0.2, 6.9, 0.12), c[i % 2], f);
      b.tri(P(1.7, 7.7, -0.42), P(3.3 - (i % 3) * 0.3, 6.2 - (i % 2) * 0.5, 0), P(1.7, 7.7, 0.42), c[i % 2], f);
    }
  }
  return b.build();
}

/** Cyprès de Provence. */
export function cypressGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  put(b, CYL6, 0, 0.5, 0, 0.2, 1, 0.2, MRS.trunk);
  put(b, CONE6, 0, 4.6, 0, 1.05, 8, 1.05, 0x3f6638);
  put(b, CONE6, 0, 3, 0, 1.2, 4.6, 1.2, 0x4b7640, 0.5);
  return b.build();
}

/** Voilier au mouillage : coque blanche, pont, mât (≈ 11 m) et voile ferlée. Proue vers +z. */
export function sailboatGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  put(b, BOX, 0, -0.2, 0, 2.6, 1.4, 7.5, MRS.white);
  put(b, CONE4, 0, -0.2, 4.6, 1.85, 1.8, 1.4, MRS.white, Math.PI / 4, Math.PI / 2);
  put(b, BOX, 0, 0.65, -0.8, 1.8, 0.5, 2.6, 0xd9d2c0);
  put(b, BOX, 0, 5.8, 0.6, 0.14, 11.5, 0.14, 0xe8ecef);
  put(b, BOX, 0, 1.6, -0.9, 0.32, 0.32, 3.0, 0x2c4f7c);
  return b.build();
}

/** Pointu (barque marseillaise) : coque effilée aux deux bouts (teinte d'instance), liston blanc, capian, bancs. Proue vers +z. */
export function pointuGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const white = new THREE.Color(0xffffff);
  const rim = new THREE.Color(0xfaf6ea);
  const wood = new THREE.Color(0xb98a56);
  // demi-largeurs et tonture le long de la coque
  const st = [[-3.1, 0.08, 0.95], [-1.7, 0.85, 0.62], [0, 1.08, 0.5], [1.7, 0.85, 0.66], [3.3, 0.06, 1.15]] as const;
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  const up = V(0, 1, 0);
  for (let i = 0; i + 1 < st.length; i++) {
    const [z0, w0, y0] = st[i];
    const [z1, w1, y1] = st[i + 1];
    for (const s of [-1, 1]) {
      const out = V(s, 0.1, 0);
      b.quad(V(s * w0 * 0.6, -0.4, z0 * 0.94), V(s * w1 * 0.6, -0.4, z1 * 0.94), V(s * w1, y1 - 0.2, z1), V(s * w0, y0 - 0.2, z0), white, out);
      b.quad(V(s * w0, y0 - 0.2, z0), V(s * w1, y1 - 0.2, z1), V(s * (w1 + 0.05), y1, z1), V(s * (w0 + 0.05), y0, z0), rim, out);
    }
    b.quad(V(-w0, y0 - 0.16, z0), V(w0, y0 - 0.16, z0), V(w1, y1 - 0.16, z1), V(-w1, y1 - 0.16, z1), wood, up);
  }
  put(b, BOX, 0, 1.35, 3.3, 0.12, 0.7, 0.12, 0xf0f0f0);
  put(b, BOX, 0, 0.75, 0.5, 1, 0.65, 1.3, 0xe9e3d3);
  for (const z of [-1.5, -0.6]) put(b, BOX, 0, 0.5, z, 1.7, 0.08, 0.28, 0xf6efe0);
  put(b, BOX, 0, 1.9, -0.1, 0.08, 2.6, 0.08, 0xc8a878);
  return b.build();
}

/** Cercle de vol d'une mouette : centre, altitude, rayon. */
export type GullOrbit = readonly [number, number, number, number];

/**
 * Mouettes : un seul maillage (6 triangles par oiseau). Orbite et battement d'ailes sont calculés dans le vertex
 * shader depuis un uniforme de temps : aucun calcul ni allocation par image. Matériau réservé à ce maillage.
 */
export function buildGulls(orbits: ReadonlyArray<GullOrbit>, perOrbit: number, rand: () => number): { mesh: THREE.Mesh; update(time: number): void } {
  const pos: number[] = [];
  const col: number[] = [];
  const orbit: number[] = [];
  const phase: number[] = [];
  // [x, y, z, gris] : corps puis deux ailes en deux pans
  const T: ReadonlyArray<readonly [number, number, number, number]> = [
    [-0.13, 0, -0.5, 1], [0.13, 0, -0.5, 1], [0, 0.05, 0.6, 1],
    [0, 0.12, -0.45, 1], [-0.13, 0, 0.1, 0.9], [0.13, 0, 0.1, 0.9],
    [0.05, 0, 0.25, 1], [0.05, 0, -0.2, 1], [0.85, 0, 0.1, 0.8],
    [0.85, 0, 0.1, 0.8], [0.05, 0, -0.2, 0.9], [1.55, 0, -0.25, 0.25],
    [-0.05, 0, 0.25, 1], [-0.85, 0, 0.1, 0.8], [-0.05, 0, -0.2, 1],
    [-0.85, 0, 0.1, 0.8], [-1.55, 0, -0.25, 0.25], [-0.05, 0, -0.2, 0.9],
  ];
  const box = new THREE.Box3();
  for (const [x, y, z, r] of orbits) {
    box.expandByPoint(new THREE.Vector3(x - r - 6, y - 5, z - r - 6)).expandByPoint(new THREE.Vector3(x + r + 6, y + 9, z + r + 6));
    for (let i = 0; i < perOrbit; i++) {
      const rr = r * (0.7 + rand() * 0.4);
      const yy = y + rand() * 5;
      const ph = rand() * Math.PI * 2;
      const sp = (7 + rand() * 3) / rr;
      for (const [a, b, c, g] of T) {
        pos.push(a, b, c);
        col.push(g, g, g);
        orbit.push(x, yy, z, rr);
        phase.push(ph, sp);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aOrbit', new THREE.Float32BufferAttribute(orbit, 4));
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 2));
  g.boundingBox = box;
  g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  const time = { value: 0 };
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uGullT = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uGullT;\nattribute vec4 aOrbit;\nattribute vec2 aPhase;')
      .replace('#include <begin_vertex>', [
        'float ga = aPhase.x + uGullT * aPhase.y;',
        'float glide = smoothstep( -0.2, 0.5, sin( uGullT * 0.7 + aPhase.x * 3.0 ) );',
        'vec3 gp = position;',
        'gp.y += abs( position.x ) * ( 0.22 + 0.5 * glide * sin( uGullT * 9.0 + aPhase.x * 5.0 ) );',
        'gp.y += gp.x * 0.35;', // incliné vers l'intérieur du virage
        'float gc = cos( ga ), gs = sin( ga );',
        'vec3 transformed = vec3( aOrbit.x + aOrbit.w * gc + gp.x * gc - gp.z * gs, aOrbit.y + gp.y + sin( ga * 2.0 ) * 1.2, aOrbit.z + aOrbit.w * gs + gp.x * gs + gp.z * gc );',
      ].join('\n'));
  };
  mat.customProgramCacheKey = () => 'ek-gulls';
  mat.name = 'gulls';
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'marseille:gulls';
  return { mesh, update: (t) => void (time.value = t) };
}
