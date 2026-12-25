/**
 * Rome antique — ce qui bouge : course de chars du cirque (l'un d'eux perd sa roue sans arrêt), tortue de légionnaires
 * qui se cogne, messager au parchemin à l'envers, chat endormi, et l'habillage des quatre obstacles des ruelles. Tout est
 * fonction pure du temps de course ; aucune allocation par image.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeometryBatch, createToonMaterial } from '../../TrackBuilder';
import { ANT } from './antiqueKit';
import { CIRCUS } from './antiqueMonuments';
import { GEO, Kit, placeY } from './kit';
import { scooterGeometry, type ScooterTraffic } from './scooters';

// ------------------------------------------------------------------ matériau des attelages

/** Pattes qui trottent (`aGait.x` : amplitude au sol) et couleur d'écurie (`aGait.y`, `iTeam`). */
export function trotMaterial(uT: { value: number }): THREE.MeshToonMaterial {
  const mat = createToonMaterial({ vertexColors: true });
  mat.name = 'attelages';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = uT;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT;\nattribute vec2 aGait;\nattribute vec3 iTeam;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = mix( vColor.rgb, iTeam, aGait.y );')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += aGait.x * sin( uT * 11.0 );\ntransformed.y += max( 0.0, aGait.x * cos( uT * 11.0 ) ) * 0.5;');
  };
  mat.customProgramCacheKey = () => 'ek-attelages';
  return mat;
}

/** Quatre lots fusionnés : fixe, teinté, pattes avant et arrière en opposition. */
class Rig {
  readonly body = new Kit(new GeometryBatch());
  readonly team = new Kit(new GeometryBatch());
  readonly legs = [new Kit(new GeometryBatch()), new Kit(new GeometryBatch())] as const;

  build(hip = 0.7): THREE.BufferGeometry {
    const parts: THREE.BufferGeometry[] = [];
    for (const [kit, mode] of [[this.body, 0], [this.team, 1], [this.legs[0], 2], [this.legs[1], 3]] as const) {
      if (kit.batch.isEmpty) continue;
      const g = kit.batch.build();
      const y = g.getAttribute('position');
      const gait = new Float32Array(y.count * 2);
      for (let i = 0; i < y.count; i++) {
        if (mode === 1) gait[i * 2 + 1] = 1;
        if (mode > 1) gait[i * 2] = (mode === 2 ? 0.45 : -0.45) * Math.max(0, hip - y.getY(i));
      }
      g.setAttribute('aGait', new THREE.BufferAttribute(gait, 2));
      parts.push(g);
    }
    const g = mergeGeometries(parts, false);
    if (!g) throw new Error('Rome antique : attelage impossible à fusionner');
    return g;
  }
}

/** Âne à grandes oreilles, collier rouge et pompon. Avant selon +z, 1,9 m aux oreilles. */
function donkey(r: Rig, m: THREE.Matrix4, tone: number): void {
  const k = r.body;
  k.put(m, GEO.box, 0, 0.92, 0, 0.46, 0.46, 1.1, tone);
  k.put(m, GEO.box, 0, 0.72, 0, 0.4, 0.12, 0.9, 0xeee2cc);
  k.put(m, GEO.box, 0, 1.2, 0.6, 0.24, 0.6, 0.3, tone, 0, 0.55);
  k.put(m, GEO.box, 0, 1.5, 0.88, 0.28, 0.32, 0.5, tone, 0, 0.3);
  k.put(m, GEO.box, 0, 1.41, 1.13, 0.25, 0.24, 0.2, 0xf6ecd8, 0, 0.3);
  k.put(m, GEO.box, 0, 1.28, 0.44, 0.09, 0.62, 0.12, 0x4a3a34, 0, 0.55);
  for (const s of [-1, 1]) {
    k.put(m, GEO.box, s * 0.13, 1.86, 0.74, 0.09, 0.46, 0.13, tone, 0, -0.2, -s * 0.28);
    k.put(m, GEO.box, s * 0.145, 1.57, 0.98, 0.02, 0.11, 0.1, 0xffffff);
    k.put(m, GEO.box, s * 0.157, 1.56, 1.0, 0.02, 0.07, 0.05, 0x1b1b1f);
    r.legs[s > 0 ? 0 : 1].put(m, GEO.box, s * 0.15, 0.36, 0.42, 0.13, 0.72, 0.14, tone);
    r.legs[s > 0 ? 1 : 0].put(m, GEO.box, s * 0.15, 0.36, -0.42, 0.13, 0.72, 0.14, tone);
  }
  k.put(m, GEO.box, 0, 1.1, 0.42, 0.52, 0.5, 0.12, ANT.red, 0, 0.3);
  k.put(m, GEO.ico, 0, 1.76, 0.82, 0.1, 0.1, 0.1, ANT.gold);
  k.put(m, GEO.box, 0, 0.8, -0.6, 0.07, 0.5, 0.07, 0x4a3a34, 0, 0.25);
}

/** Bonhomme fixe : tunique (couleur, ou teinte d'écurie si `null`), bras en avant si `reach`. */
function rider(r: Rig, m: THREE.Matrix4, x: number, y: number, z: number, s: number, cloth: number | null, reach: boolean, hair = 0x3a2a22): void {
  const q = new THREE.Matrix4().multiplyMatrices(m, placeY(x, y, z, 0, s));
  const k = r.body;
  const c = cloth === null ? r.team : k;
  const tone = cloth ?? 0xffffff;
  for (const e of [-1, 1]) k.put(q, GEO.box, e * 0.11, 0.24, 0, 0.13, 0.48, 0.14, 0xd9a072);
  c.put(q, GEO.cyl6, 0, 0.92, 0, 0.27, 0.98, 0.2, tone);
  k.put(q, GEO.ico, 0, 1.6, 0, 0.2, 0.21, 0.2, 0xe6b48a);
  k.put(q, GEO.box, 0, 1.75, -0.03, 0.36, 0.14, 0.36, hair);
  for (const e of [-1, 1]) {
    k.put(q, GEO.box, e * 0.07, 1.64, 0.18, 0.05, 0.07, 0.03, 0x1b1b1f);
    k.put(q, GEO.box, e * 0.27, reach ? 1.12 : 1.02, reach ? 0.22 : 0, 0.11, 0.56, 0.11, 0xe6b48a, 0, reach ? -1 : 0);
  }
}

const WHEEL_R = 0.62;
/** Roue pleine à rayons peints, axe x. */
function wheel(k: Kit, m: THREE.Matrix4, r: number): void {
  k.put(m, GEO.cyl16, 0, 0, 0, r, 0.12, r, ANT.wood, 0, 0, Math.PI / 2);
  for (const s of [-1, 1]) k.put(m, GEO.cyl16, s * 0.035, 0, 0, r * 0.78, 0.1, r * 0.78, ANT.gold, 0, 0, Math.PI / 2);
  for (let i = 0; i < 3; i++) k.put(m, GEO.box, 0, 0, 0, 0.2, r * 1.6, 0.11, ANT.red, 0, (i * Math.PI) / 3);
}

// ------------------------------------------------------------------ course de chars

/** Demi-longueur droite de l'ovale, vitesse (m/s), âne devant le char (m), roue perdue : durée du cycle (s). */
export const RACE = { straight: 51, speed: 11, lead: 2.5, chariots: 4, wheelCycle: 11, scale: 1.25 } as const;
const LAP = RACE.straight * 4 + Math.PI * 2 * CIRCUS.r;
const LANES = [-1.15, 1.2, -1.05, 1.15] as const;
const STARTS = [0, 9, 62, 74] as const;
/** Char qui perd sa roue. */
export const UNLUCKY = 1;

/** Point de l'ovale à l'abscisse `d`, décalé de `e` vers l'extérieur ; écrit x, z et cap dans `out`. Repère du cirque. */
export function ovalAt(d: number, e: number, out: THREE.Vector3): THREE.Vector3 {
  const H = RACE.straight;
  const arc = Math.PI * CIRCUS.r;
  const r = CIRCUS.r + e;
  let s = ((d % LAP) + LAP) % LAP;
  if (s < 2 * H) return out.set(-H + s, CIRCUS.mid - r, Math.PI / 2);
  s -= 2 * H;
  if (s < arc) {
    const a = s / CIRCUS.r;
    return out.set(H + Math.sin(a) * r, CIRCUS.mid - Math.cos(a) * r, Math.PI / 2 - a);
  }
  s -= arc;
  if (s < 2 * H) return out.set(H - s, CIRCUS.mid + r, -Math.PI / 2);
  const a = (s - 2 * H) / CIRCUS.r;
  return out.set(-H - Math.sin(a) * r, CIRCUS.mid + Math.cos(a) * r, -Math.PI / 2 - a);
}

/** Roue du char malchanceux : 0 en place, 1 au plus loin. */
export function wheelOff(time: number): number {
  const u = (((time / RACE.wheelCycle) % 1) + 1) % 1;
  return u < 0.3 || u > 0.9 ? 0 : Math.sin(((u - 0.3) / 0.6) * Math.PI);
}

const _m = new THREE.Matrix4();
const _n = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _o = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();

export class ChariotRace {
  readonly chariots: THREE.InstancedMesh;
  readonly donkeys: THREE.InstancedMesh;
  readonly wheels: THREE.InstancedMesh;

  /** `frame` : repère du cirque (x le long de la piste, z vers l'extérieur). */
  constructor(private readonly frame: THREE.Matrix4, mat: THREE.Material) {
    const id = new THREE.Matrix4();
    const c = new Rig();
    c.body.put(id, GEO.box, 0, 0.62, -0.05, 1.05, 0.12, 1.15, ANT.wood);
    c.team.put(id, GEO.cyl8, 0, 1.02, 0.12, 0.62, 0.78, 0.5, 0xffffff);
    c.body.put(id, GEO.cyl8, 0, 1.44, 0.12, 0.67, 0.1, 0.55, ANT.gold);
    c.body.put(id, GEO.cyl16, 0, 1.05, 0.6, 0.26, 0.1, 0.26, ANT.gold, 0, Math.PI / 2);
    c.body.put(id, GEO.box, 0, WHEEL_R, -0.05, 1.55, 0.12, 0.12, ANT.dark);
    for (const s of [-1, 1]) c.body.put(id, GEO.box, s * 0.2, 0.75, 1.4, 0.07, 0.07, 1.8, ANT.wood);
    rider(c, id, 0, 0.66, -0.12, 1, null, true);
    const d = new Rig();
    donkey(d, id, 0x9a8f8a);
    const w = new Kit(new GeometryBatch());
    wheel(w, id, WHEEL_R);
    const wg = w.batch.build();
    wg.setAttribute('aGait', new THREE.BufferAttribute(new Float32Array(wg.getAttribute('position').count * 2), 2));
    const n = RACE.chariots;
    const teams = [ANT.red, 0x3f8fd0, 0x4fa03c, 0xfbf0d6].map((h) => new THREE.Color(h));
    this.chariots = this.lot('chars', c.build(), mat, n);
    this.donkeys = this.lot('anes', d.build(), mat, n * 2);
    this.wheels = this.lot('roues', wg, mat, n * 2);
    this.chariots.geometry.setAttribute('iTeam', new THREE.InstancedBufferAttribute(new Float32Array(teams.flatMap((t) => [t.r, t.g, t.b])), 3));
    this.update(0);
  }

  private lot(name: string, g: THREE.BufferGeometry, mat: THREE.Material, n: number): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(g, mat, n);
    mesh.name = `rome:antique:${name}`;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // l'ovale entier, une fois pour toutes
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, CIRCUS.mid).applyMatrix4(this.frame), RACE.straight + CIRCUS.r + 6);
    return mesh;
  }

  /** Pose l'instance `i` à (x, y, z) du repère du cirque : cap, tangage, roulis. */
  private put(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, yaw: number, pitch: number, roll: number): void {
    _q.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ'));
    _m.compose(_o.set(x, y, z), _q, _s.setScalar(RACE.scale));
    mesh.setMatrixAt(i, _n.multiplyMatrices(this.frame, _m));
  }

  update(time: number): void {
    const K = RACE.scale;
    for (let i = 0; i < RACE.chariots; i++) {
      const d = STARTS[i] + time * RACE.speed + 4 * Math.sin(time * 0.31 + i * 2.1);
      const e = LANES[i];
      const off = i === UNLUCKY ? wheelOff(time) : 0;
      const jolt = 0.04 * Math.sin(time * 13 + i);
      const lean = off > 0 ? 0.3 * Math.min(1, off * 5) + 0.05 * Math.sin(time * 17) : 0;
      ovalAt(d, e, _p);
      const [x, z, yaw] = [_p.x, _p.y, _p.z];
      this.put(this.chariots, i, x, jolt * 0.6 - lean * 0.5, z, yaw, jolt, lean);
      const [sx, sz] = [Math.cos(yaw), -Math.sin(yaw)]; // gauche du char
      for (let s = 0; s < 2; s++) {
        const g = s === 0 ? -1 : 1;
        // roue côté arête centrale : celle qui s'échappe devant, puis revient toute seule
        if (g < 0 && off > 0) {
          ovalAt(d + 8 * off, e - 0.95 * K - 0.5 * off, _p);
          this.put(this.wheels, i * 2 + s, _p.x, WHEEL_R * K + 0.35 * Math.abs(Math.sin(time * 6)) * off, _p.y, _p.z, time * 24, 0.35 * off * Math.sin(time * 5));
        } else this.put(this.wheels, i * 2 + s, x + sx * g * 0.76 * K, WHEEL_R * K, z + sz * g * 0.76 * K, yaw, time * 14, 0);
        ovalAt(d + RACE.lead, e, _p);
        const a = _p.z;
        const hop = time * 11 + s * 1.3 + i;
        this.put(this.donkeys, i * 2 + s, _p.x + Math.cos(a) * g * 0.36 * K, 0.09 * Math.abs(Math.sin(hop)), _p.y - Math.sin(a) * g * 0.36 * K, a, 0.09 * Math.sin(hop), 0);
      }
    }
    this.chariots.instanceMatrix.needsUpdate = true;
    this.donkeys.instanceMatrix.needsUpdate = true;
    this.wheels.instanceMatrix.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ habits des obstacles

/** Ramène une géométrie à la boîte exacte du scooter : même place, même encombrement. */
function fitScooter(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const ref = scooterGeometry();
  ref.computeBoundingBox();
  g.computeBoundingBox();
  const [a, b] = [ref.boundingBox!, g.boundingBox!];
  const s = new THREE.Vector3().subVectors(a.max, a.min).divide(new THREE.Vector3().subVectors(b.max, b.min));
  g.applyMatrix4(new THREE.Matrix4().makeScale(s.x, s.y, s.z).setPosition(a.min.x - b.min.x * s.x, a.min.y - b.min.y * s.y, a.min.z - b.min.z * s.z));
  g.boundingBox = null;
  ref.dispose();
  return g;
}

/** Char à âne, litière d'un chat, charrette d'amphores, char à foin. */
function costumes(): THREE.BufferGeometry[] {
  const id = new THREE.Matrix4();
  const cart = (tone: number, load: (k: Kit, r: Rig) => void): THREE.BufferGeometry => {
    const r = new Rig();
    donkey(r, placeY(0, 0, 0.75), tone);
    const k = r.body;
    k.put(id, GEO.box, 0, 0.62, -0.75, 0.78, 0.12, 1.15, ANT.wood);
    for (const s of [-1, 1]) {
      wheel(k, placeY(s * 0.46, 0.46, -0.8), 0.46);
      k.put(id, GEO.box, s * 0.3, 0.72, 0.4, 0.06, 0.06, 1.5, ANT.wood);
    }
    load(k, r);
    return fitScooter(r.build());
  };
  const race = cart(0x9a8f8a, (k, r) => {
    k.put(id, GEO.box, 0, 1, -0.2, 0.8, 0.7, 0.1, ANT.red);
    k.put(id, GEO.cyl16, 0, 1.02, -0.13, 0.2, 0.06, 0.2, ANT.gold, 0, Math.PI / 2);
    for (const s of [-1, 1]) k.put(id, GEO.box, s * 0.38, 0.92, -0.55, 0.08, 0.5, 0.7, ANT.red);
    rider(r, id, 0, 0.66, -0.75, 0.92, ANT.gold, true);
  });
  const jars = cart(0x7a5a48, (k, r) => {
    for (const [x, z, t] of [[-0.2, -0.45, ANT.clay], [0.2, -0.45, 0xb5502f], [-0.2, -0.85, 0xd98a4a], [0.2, -0.85, ANT.clay]] as const) {
      k.put(id, GEO.cone8, x, 0.9, z, 0.19, 0.5, 0.19, t, 0, Math.PI);
      k.put(id, GEO.cone8, x, 1.26, z, 0.19, 0.24, 0.19, t);
      k.put(id, GEO.box, x, 1.4, z, 0.14, 0.16, 0.14, ANT.cream);
    }
    rider(r, id, 0, 0.66, -1.22, 0.86, ANT.teal, false);
  });
  const hay = cart(0xb9a58e, (k, r) => {
    k.put(id, GEO.box, 0, 0.98, -0.75, 0.84, 0.6, 1.15, 0xe6c050);
    k.put(id, GEO.cyl8, 0, 1.28, -0.75, 0.42, 1.12, 0.32, 0xf0d070, 0, Math.PI / 2);
    rider(r, id, 0, 1.08, -0.5, 0.72, ANT.plum, true, 0xe8d090);
  });
  // litière : un chat s'y prélasse, deux sénateurs volontaires la portent
  const r = new Rig();
  const k = r.body;
  rider(r, id, 0, 0, 0.92, 1, 0xfbf0d6, false, 0x9a9a9a);
  rider(r, id, 0, 0, -0.92, 1, 0xfbf0d6, false, 0x6d4527);
  for (const s of [-1, 1]) {
    k.put(id, GEO.box, s * 0.36, 0.78, 0, 0.07, 0.07, 2.2, ANT.gold);
    for (const z of [-0.5, 0.5]) k.put(id, GEO.box, s * 0.31, 1.25, z, 0.05, 0.9, 0.05, ANT.wood);
  }
  k.put(id, GEO.box, 0, 0.82, 0, 0.7, 0.14, 1.15, ANT.plum);
  k.put(id, GEO.box, 0, 1.72, 0, 0.78, 0.09, 1.25, ANT.red);
  k.put(id, GEO.cone4, 0, 1.88, 0, 0.5, 0.26, 0.8, ANT.red, Math.PI / 4);
  k.put(id, GEO.ico, 0, 1, -0.05, 0.22, 0.17, 0.36, 0xe39b4a);
  k.put(id, GEO.ico, 0, 1.1, 0.3, 0.15, 0.14, 0.14, 0xe39b4a);
  for (const s of [-1, 1]) k.put(id, GEO.cone4, s * 0.09, 1.26, 0.3, 0.05, 0.12, 0.04, 0xe39b4a);
  return [race, fitScooter(r.build()), jars, hay];
}

/** Quatre habits qui suivent, image par image, les matrices des obstacles du circuit normal. */
export function dressObstacles(traffic: ScooterTraffic, mat: THREE.Material): { meshes: THREE.Mesh[]; sync(): void } {
  const meshes = costumes().map((g, i) => {
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = `rome:antique:obstacle:${i}`;
    mesh.castShadow = true;
    mesh.matrixAutoUpdate = false;
    return mesh;
  });
  const sync = (): void => {
    for (let i = 0; i < meshes.length; i++) {
      traffic.mesh.getMatrixAt(i, meshes[i].matrix);
      meshes[i].matrixWorldNeedsUpdate = true;
    }
  };
  sync();
  return { meshes, sync };
}

// ------------------------------------------------------------------ tortue

/** Rangs, files, pas (m), recul (m) et durée (s) d'un essai. */
export const TORTOISE = { rows: 4, files: 3, gap: 0.92, run: 2.4, cycle: 8 } as const;

/** Avancée (m, 0 = contre la colonne) et bascule (rad) du rang `row` (0 = devant). */
export function tortoiseAt(time: number, row: number, out: THREE.Vector2): THREE.Vector2 {
  const u = ((((time / TORTOISE.cycle) % 1) + 1) % 1) * TORTOISE.cycle;
  const go = 3.4;
  const back = 5.2;
  if (u < go) return out.set(-TORTOISE.run * (1 - u / go), 0);
  const v = u - go - row * 0.13; // le choc remonte de rang en rang
  const shock = v > 0 ? Math.exp(-2.6 * v) * Math.sin(v * 9) : 0;
  const w = Math.max(0, (u - back) / (TORTOISE.cycle - back));
  return out.set(-TORTOISE.run * w * w * (3 - 2 * w) - 0.22 * Math.max(0, shock), -0.42 * shock);
}

const _v2 = new THREE.Vector2();
export function moveTortoise(mesh: THREE.InstancedMesh, frame: THREE.Matrix4, time: number): void {
  const { rows, files, gap } = TORTOISE;
  for (let r = 0; r < rows; r++) {
    tortoiseAt(time, r, _v2);
    for (let f = 0; f < files; f++) {
      _q.setFromEuler(_e.set(_v2.y, 0, 0.1 * _v2.y * (f - 1), 'YXZ'));
      _m.compose(_o.set((f - (files - 1) / 2) * gap * 0.95, 0, -r * gap + _v2.x), _q, _s.setScalar(1.05));
      mesh.setMatrixAt(r * files + f, _n.multiplyMatrices(frame, _m));
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
}

// ------------------------------------------------------------------ messager et chat

/** Aller, demi-tour perplexe, retour, demi-tour : durées (s). */
export const ERRAND = { run: 9, puzzle: 2.6 } as const;

/** Trajet du messager : part du chemin (0 à 1), cap (0 vers l'avant, π au retour) et tour du parchemin (rad). */
export function errandAt(time: number, out: THREE.Vector3): THREE.Vector3 {
  const { run, puzzle } = ERRAND;
  const half = run + puzzle;
  const u = ((time % (half * 2)) + half * 2) % (half * 2);
  const home = u >= half;
  const v = home ? u - half : u;
  const w = Math.max(0, (v - run) / puzzle);
  const k = w * w * (3 - 2 * w);
  const s = Math.min(1, v / run);
  return out.set(home ? 1 - s : s, (home ? Math.PI : 0) + Math.PI * k, Math.PI * 2 * k);
}

/** Chat de 1,7 m, couronné de lauriers, roulé en boule. Avant selon +x, base y = 0. */
export function sleepingCat(): THREE.BufferGeometry {
  const k = new Kit(new GeometryBatch());
  const id = new THREE.Matrix4();
  const fur = 0xe8953a;
  const dark = 0xb8642a;
  const ball = new THREE.SphereGeometry(1, 10, 6);
  k.put(id, ball, -0.1, 0.42, 0, 0.82, 0.44, 0.56, fur);
  for (const x of [-0.45, -0.12, 0.2]) k.put(id, ball, x, 0.47, 0, 0.09, 0.43 - Math.abs(x + 0.1) * 0.18, 0.53 - Math.abs(x + 0.1) * 0.2, dark);
  k.put(id, ball, 0.7, 0.36, 0.2, 0.36, 0.32, 0.36, fur);
  k.put(id, ball, 0.93, 0.27, 0.32, 0.17, 0.13, 0.17, 0xfff3dc);
  for (const [x, z] of [[0.62, -0.06], [0.52, 0.36]] as const) k.put(id, GEO.cone4, x, 0.76, z, 0.12, 0.26, 0.1, dark);
  for (const [x, z] of [[0.99, 0.08], [0.82, 0.5]] as const) k.put(id, GEO.box, x, 0.43, z, 0.05, 0.035, 0.15, 0x3a2418, 0.5);
  k.put(id, GEO.box, 1.08, 0.33, 0.38, 0.06, 0.05, 0.07, 0xd8686a);
  for (let i = 0; i < 7; i++) {
    const a = 0.4 + i * 0.36;
    k.put(id, ball, -0.15 + Math.cos(a) * 0.86, 0.14, Math.sin(a) * 0.68, 0.16, 0.13, 0.16, i % 2 ? dark : fur);
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    k.put(id, GEO.ico, 0.66 + Math.cos(a) * 0.25, 0.68, 0.2 + Math.sin(a) * 0.25, 0.09, 0.05, 0.06, i % 2 ? ANT.leaf : 0x8cc04f, a);
  }
  ball.dispose();
  return k.batch.build();
}
