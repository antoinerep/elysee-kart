/**
 * « Vernissage » — les invités : adultes inventés, tenues de gala caricaturales (robe et chapeau démesurés, queue-de-pie,
 * robe-cube, fourreau à collerette), jus de fruits à la main. Un maillage par salle, balancé par la carte graphique.
 */
import * as THREE from 'three';
import { mulberry32 } from '../../../core/rng';
import { createToonMaterial } from '../../TrackBuilder';
import { MU, PropKit, V, frame } from './kit';

const BALL = new THREE.SphereGeometry(1, 5, 3);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
/** Petite boule à facettes (20 triangles). */
export function ball(k: PropKit, m: THREE.Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number): void {
  k.batch.add(BALL, _m.compose(_p.set(x, y, z), _q.identity(), _s.set(rx, ry, rz)).premultiply(m), color);
}

const SKINS = [0xf3c9a2, 0xdba478, 0xa86f48, 0x7b4b30, 0xf0d2b4];
const HAIRS = [0x3a2418, 0xd9d6d2, 0xc9793a, 0x1f1c22, 0xe8c25a, 0x8f8a94];
const DRESS = [0xff7a4d, 0x2fb7a8, 0x8a4fc0, 0xffc93c, 0x3f7fe0, 0xf06aa6, 0x7cc04a];
export type Outfit = 'robe' | 'queue-de-pie' | 'cube' | 'fourreau';
const OUTFITS: readonly Outfit[] = ['robe', 'queue-de-pie', 'cube', 'fourreau', 'queue-de-pie'];

export interface Look {
  readonly outfit: Outfit;
  readonly skin: number;
  readonly hair: number;
  readonly hue: number;
  readonly hue2: number;
  /** Bras droit : verre de jus, applaudissement ou bras levés. */
  readonly pose: 'verre' | 'bravo' | 'extase';
}
/** Un invité debout en y = 0, tourné vers +Z, haut d'environ 1,95 m. */
export function guest(k: PropKit, m: THREE.Matrix4, l: Look): void {
  const { hue, hue2, skin } = l;
  const sleeve = l.outfit === 'queue-de-pie' ? 0x23253a : l.outfit === 'robe' ? skin : hue;
  let head = 1.78;
  if (l.outfit === 'robe') {
    k.cone(0, 0, 0, 0.82, 1.35, hue, m);
    k.box(0, 0.98, 0, 0.44, 0.5, 0.32, hue2, 0, m);
    k.cyl(0, 1.96, 0, 0.78, 0.07, hue2, m, 6);
    k.cyl(0, 2.02, 0, 0.27, 0.26, hue, m, 6);
    k.prim('cone4', 0.34, 2.4, -0.1, 0.14, 0.95, 0.06, 0xffffff, 0, m, -0.3, -0.5);
  } else if (l.outfit === 'queue-de-pie') {
    k.box(0, 0, 0, 0.46, 0.85, 0.28, 0x23253a, 0, m);
    k.cyl(0, 0.8, 0, 0.33, 0.75, 0x23253a, m, 6);
    k.face(0, 1.2, 0.34, 0.3, 0.66, 0xffffff, 0, m);
    k.box(0, 1.44, 0.33, 0.36, 0.14, 0.08, hue, 0, m);
    ball(k, m, 0, 1.93, -0.05, 0.25, 0.17, 0.25, l.hair);
    k.face(0, 1.74, 0.235, 0.34, 0.07, l.hair, 0, m);
  } else if (l.outfit === 'cube') {
    k.box(0, 0, 0, 0.3, 0.55, 0.2, skin, 0, m);
    k.box(0, 0.5, 0, 1, 1, 0.8, hue, 0, m);
    k.box(0, 0.86, 0, 1.03, 0.26, 0.83, hue2, 0, m);
    k.box(0, 1.84, -0.06, 0.52, 0.46, 0.44, l.hair, 0, m);
  } else {
    k.cyl(0, 0, 0, 0.3, 1.45, hue, m, 6);
    k.cone(0, 0, 0, 0.5, 0.45, hue2, m);
    k.cyl(0, 1.48, 0, 0.6, 0.06, 0xffffff, m, 6);
    ball(k, m, 0, 1.96, -0.04, 0.25, 0.2, 0.25, l.hair);
    ball(k, m, 0, 2.28, -0.04, 0.17, 0.2, 0.17, l.hair);
    k.box(0, 1.79, 0.2, 0.36, 0.11, 0.05, MU.black, 0, m); // grosses lunettes rondes
    head = 1.76;
  }
  ball(k, m, 0, head, 0, 0.22, 0.26, 0.22, skin);
  if (l.outfit !== 'fourreau') for (const s of [-1, 1]) k.face(s * 0.09, head + 0.03, 0.225, 0.06, 0.09, MU.black, 0, m);
  k.face(0, head - 0.1, 0.222, 0.14, 0.05, 0xb5443c, 0, m);
  const arm = (s: number, rx: number, rz: number, y: number, z: number): void => k.prim('box', s * 0.42, y, z, 0.13, 0.62, 0.13, sleeve, 0, m, rx, rz);
  if (l.pose === 'extase') for (const s of [-1, 1]) arm(s, -0.2, s * -0.5, 1.72, 0.08);
  else if (l.pose === 'bravo') for (const s of [-1, 1]) arm(s, -1.2, s * 0.6, 1.3, 0.3);
  else {
    arm(-1, 0.1, -0.35, 1.12, 0);
    arm(1, -1.1, 0, 1.28, 0.28);
    k.box(0.42, 1.36, 0.56, 0.15, 0.24, 0.15, 0xff9b2e, 0, m);
  }
}

/** Foule d'une salle. */
export class Crowd {
  readonly kit = new PropKit();
  readonly spots: { x: number; z: number }[] = [];
  private readonly rng: () => number;
  constructor(readonly name: string, seed: number) {
    this.rng = mulberry32(seed);
  }
  add(x: number, y: number, z: number, ry: number, pose?: Look['pose'], s = 1.28): void {
    const r = this.rng;
    const pick = <T>(a: readonly T[]): T => a[Math.floor(r() * a.length)];
    const hue = pick(DRESS);
    guest(this.kit, frame(x, y, z, ry + (r() - 0.5) * 0.5, s * (0.93 + r() * 0.14)), {
      outfit: OUTFITS[this.spots.length % OUTFITS.length],
      skin: pick(SKINS),
      hair: pick(HAIRS),
      hue,
      hue2: pick(DRESS.filter((d) => d !== hue)),
      pose: pose ?? pick(['verre', 'verre', 'bravo', 'extase'] as const),
    });
    this.spots.push({ x, z });
  }
  mesh(mat: THREE.Material): THREE.Mesh {
    const m = new THREE.Mesh(this.kit.batch.build(), mat);
    m.name = `musee:invites:${this.name}`;
    return m;
  }
}

/** Matière des invités : ils se dandinent sur place. `sway` : amplitude (0 : immobiles). */
export function crowdMaterial(): { material: THREE.MeshToonMaterial; time: { value: number }; sway: { value: number } } {
  const material = createToonMaterial({ vertexColors: true });
  const time = { value: 0 };
  const sway = { value: 1 };
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time;
    sh.uniforms.uSway = sway;
    sh.vertexShader = `uniform float uTime;\nuniform float uSway;\n${sh.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nfloat ph = position.x * 0.45 + position.z * 0.45;\ntransformed.y += uSway * 0.13 * abs(sin(uTime * 3.6 + ph));\ntransformed.x += uSway * 0.05 * sin(uTime * 2.4 + ph);',
    );
  };
  material.customProgramCacheKey = () => 'musee-invites';
  return { material, time, sway };
}
export { V };
