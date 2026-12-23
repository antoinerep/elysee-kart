/**
 * Hambourg sous la pluie (variante `'rain'`) : ciel gris, brouillard dense, lumière diffuse, sol et
 * structures assombris (mouillés), pluie instanciée autour de la caméra, flaques supplémentaires sur la
 * chaussée (surface 'water' : grip et vmax réduits) et grip ×VARIANT_RAIN_GRIP_MULT sur tout le circuit.
 * Draw calls ajoutés : 2 (pluie + flaques).
 */
import * as THREE from 'three';
import type { GroundHit } from '../../../core/types';
import { VARIANT_RAIN_GRIP_MULT, VARIANT_RAIN_PUDDLE_GRIP, VARIANT_RAIN_PUDDLE_SPEED } from '../../../physics/tuning';
import type { BuiltTrack } from '../../TrackBuilder';
import { createRain, tintVertexColors } from '../../variants/weather';

export interface RainPuddle {
  x: number;
  z: number;
  /** Axe long (tangente de la piste). */
  dx: number;
  dz: number;
  a: number;
  b: number;
}

export interface HambourgRainInfo {
  puddles: RainPuddle[];
  gripMult: number;
}

/** Abscisses (fraction du tour) et latéraux des flaques ajoutées (évitent tremplins, pads et pont levant). */
const PUDDLE_SLOTS: ReadonlyArray<readonly [number, number]> = [
  [0.035, -4.5],
  [0.09, 4],
  [0.16, -3.5],
  [0.23, 4.5],
  [0.3, -4],
  [0.37, 3],
  [0.45, -4.5],
  [0.52, 4],
  [0.62, -3.5],
  [0.7, 4.5],
  [0.78, -4],
  [0.86, 3.5],
  [0.93, -4.5],
];

export function applyHambourgRain(track: BuiltTrack): HambourgRainInfo {
  const spline = track.spline;
  const L = track.length;
  const R = track.roadHalfWidth;
  track.variant = 'rain';
  track.name = `${track.name} (pluie)`;
  track.environment = {
    skyColor: 0x8794a1,
    fogColor: 0x8b97a2,
    fogNear: 60,
    fogFar: 430,
    light: { sunColor: 0xd5dde6, sunIntensity: 1.35, hemiSky: 0xaab6c2, hemiGround: 0x59606a, hemiIntensity: 1.35 },
  };

  // --- Sol mouillé : chaussée et sols plus sombres et bleutés, structures un peu assombries
  track.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh) return;
    if (m.name === 'terrain') tintVertexColors(m, [0.8, 0.85, 0.94], [0, 0.003, 0.012]);
    else if (m.name === 'structures') tintVertexColors(m, [0.84, 0.87, 0.92]);
    else if (m.name === 'hamburgTown') tintVertexColors(m, [0.84, 0.88, 0.93]);
    // l'horizon peint ignore le brouillard : on le grise
    else if (m.name === 'skyline') (m.material as THREE.MeshBasicMaterial).color.setHex(0x7d8791);
  });

  // --- Flaques : évitent les tremplins (dont le pont levant) et les pads
  const avoid: number[] = [];
  const tmp = new THREE.Vector3();
  for (const r of track.ramps) avoid.push(track.project(tmp.copy(r.position)).t * L);
  for (const p of track.boostPads) avoid.push(p.s0);
  const deck = (track as BuiltTrack & { features?: { deck?: { s0: number; length: number } } }).features?.deck;
  const puddles: RainPuddle[] = [];
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  for (const [f, lat] of PUDDLE_SLOTS) {
    let s = f * L;
    for (let tries = 0; tries < 6; tries++) {
      const nearRamp = avoid.some((a) => Math.abs(spline.wrapDelta(s - a)) < 22);
      const onDeck = deck ? spline.wrapDelta(s - deck.s0) > -12 && spline.wrapDelta(s - deck.s0) < deck.length + 12 : false;
      if (!nearRamp && !onDeck) break;
      s += 15;
    }
    spline.frameAt(s, p, t, r);
    const l = Math.max(-(R - 2.5), Math.min(R - 2.5, lat));
    puddles.push({ x: p.x + r.x * l, z: p.z + r.z * l, dx: t.x, dz: t.z, a: 3.2, b: 1.7 });
  }

  // Visuel : ellipses (centre sombre « reflet du ciel » + liseré clair), légèrement au-dessus de la route
  const pos: number[] = [];
  const col: number[] = [];
  const cIn = new THREE.Color(0x5d7084);
  const cOut = new THREE.Color(0x9db2c4);
  const seg = 14;
  for (const pd of puddles) {
    const h = (track.sampleGround(pd.x, pd.z)?.height ?? 0) + 0.045;
    const rx = -pd.dz;
    const rz = pd.dx;
    const P = (k: number, sc: number): number[] => {
      const a = (k / seg) * Math.PI * 2;
      const wob = 1 + 0.12 * Math.sin(a * 3 + pd.x);
      const u = Math.cos(a) * pd.a * sc * wob;
      const v = Math.sin(a) * pd.b * sc * wob;
      return [pd.x + pd.dx * u + rx * v, h, pd.z + pd.dz * u + rz * v];
    };
    for (let k = 0; k < seg; k++) {
      // anneau extérieur (liseré) puis disque intérieur ; triangles orientés vers +Y
      const tris: Array<[number[], number[], number[], THREE.Color]> = [
        [P(k, 0.8), P(k, 1), P(k + 1, 1), cOut],
        [P(k, 0.8), P(k + 1, 1), P(k + 1, 0.8), cOut],
        [[pd.x, h, pd.z], P(k, 0.8), P(k + 1, 0.8), cIn],
      ];
      for (const [a, b, c, cc] of tris) {
        const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
        const order = ny >= 0 ? [a, b, c] : [a, c, b];
        for (const q of order) {
          pos.push(q[0], q[1], q[2]);
          col.push(cc.r, cc.g, cc.b);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const puddleMat = new THREE.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const puddleMesh = new THREE.Mesh(geo, puddleMat);
  puddleMesh.name = 'rain:puddles';

  // --- Pluie
  const rain = createRain({ count: 1800, color: 0xd0dbe6, opacity: 0.42 });
  track.decor.add(puddleMesh, rain.mesh);
  track.addUpdater((_dt, time) => {
    rain.update(time);
    // Reflets : léger scintillement des flaques
    puddleMat.color.setScalar(0.92 + 0.08 * Math.sin(time * 2.1));
  });

  // --- Requête de sol : flaques + grip réduit partout (objet de sortie dédié : pas de cumul d'un appel à l'autre)
  const base = track.sampleGround;
  const out: GroundHit = { height: 0, normal: new THREE.Vector3(0, 1, 0), surface: 'road', grip: 1, speedMult: 1 };
  track.sampleGround = (x: number, z: number): GroundHit | null => {
    const h = base(x, z);
    if (!h) return null;
    out.height = h.height;
    out.normal.copy(h.normal);
    out.surface = h.surface;
    let grip = h.grip ?? 1;
    let speed = h.speedMult ?? 1;
    if (h.surface === 'road' || h.surface === 'cobbles') {
      for (let i = 0; i < puddles.length; i++) {
        const pd = puddles[i];
        const ox = x - pd.x;
        const oz = z - pd.z;
        if (ox * ox + oz * oz > pd.a * pd.a) continue;
        const u = (ox * pd.dx + oz * pd.dz) / pd.a;
        const v = (ox * -pd.dz + oz * pd.dx) / pd.b;
        if (u * u + v * v <= 1) {
          out.surface = 'water';
          grip = Math.min(grip, VARIANT_RAIN_PUDDLE_GRIP);
          speed = Math.min(speed, VARIANT_RAIN_PUDDLE_SPEED);
          break;
        }
      }
    }
    out.grip = grip * VARIANT_RAIN_GRIP_MULT;
    out.speedMult = speed;
    return out;
  };
  return { puddles, gripMult: VARIANT_RAIN_GRIP_MULT };
}
