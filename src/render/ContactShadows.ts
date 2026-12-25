/**
 * Ombre de contact des karts : une tache douce sous la caisse, en plus de l'ombre portée, qui part de côté et laisse le
 * dessous du kart clair. En l'air elle reste au sol, s'élargit et pâlit. Un seul appel d'affichage pour tous les karts,
 * sans texture. Placée d'après le modèle affiché : suit aussi le replay, la photo et l'opacité propre à chaque vue.
 */
import * as THREE from 'three';

/** Demi-largeur et demi-longueur de la tache (m), bord flou compris. */
const HALF_W = 1.35;
const HALF_L = 1.95;
/** Noirceur au centre, kart posé. */
export const CONTACT_ALPHA = 0.55;
/** Hauteur (m) qui divise la noirceur par deux ; au-delà de `MAX_H`, plus rien. */
const HALF_H = 2.4;
const MAX_H = 14;
/** Élargissement par mètre de hauteur, et au plus. */
const SPREAD = 0.16;
const SPREAD_MAX = 0.9;
/** Au-dessus du sol (m), sous le liseré de camp (0,05). */
const LIFT = 0.03;
/** Distance à la caméra (m) où la tache s'efface. */
const FADE_NEAR = 45;
const FADE_FAR = 70;

export interface Shadowed {
  readonly root: THREE.Object3D;
  readonly opacity: number;
  /** Cap de la caisse par rapport à `root` (dérapage, tête-à-queue). */
  readonly bodyYaw: number;
  /** Sol sous le kart : hauteur, normale, part visible (0 = vide ou inconnu). */
  readonly floorY: number;
  readonly floorUp: THREE.Vector3;
  readonly floorSeen: number;
}

/** Noirceur à la hauteur `h` (m), 0..1. */
export function contactDarkness(h: number): number {
  if (h >= MAX_H) return 0;
  const x = Math.max(0, h) / HALF_H;
  return (1 - Math.max(0, h) / MAX_H) / (1 + x);
}

/** Élargissement à la hauteur `h` (m). */
export function contactSpread(h: number): number {
  return 1 + Math.min(SPREAD_MAX, Math.max(0, h) * SPREAD);
}

const VERTEX = `
attribute float aDark;
varying vec2 vP;
varying float vDark;
void main() {
  vP = position.xz;
  vec4 mv = viewMatrix * ( modelMatrix * ( instanceMatrix * vec4( position, 1.0 ) ) );
  vDark = aDark * ( 1.0 - smoothstep( ${FADE_NEAR.toFixed(1)}, ${FADE_FAR.toFixed(1)}, - mv.z ) );
  // Un peu avancée vers la caméra : une cassure de pente ne la coupe pas.
  mv.xyz *= 1.0 - 0.12 / max( 1.0, length( mv.xyz ) );
  gl_Position = projectionMatrix * mv;
}`;
const FRAGMENT = `
varying vec2 vP;
varying float vDark;
void main() {
  float r = dot( vP, vP );
  float k = max( 0.0, 1.0 - r );
  gl_FragColor = vec4( 0.0, 0.0, 0.0, vDark * k * k * ( 1.0 + 2.0 * r ) );
}`;

const _pos = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();

export class ContactShadows {
  readonly mesh: THREE.InstancedMesh;
  private readonly dark: THREE.InstancedBufferAttribute;
  /** Dernière place calculée de chaque kart (x, y, z, cap) et noirceur sans l'opacité. */
  private readonly last: Float64Array;
  private readonly base: Float32Array;

  constructor(private readonly karts: readonly Shadowed[]) {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    this.dark = new THREE.InstancedBufferAttribute(new Float32Array(karts.length), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aDark', this.dark);
    const mat = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false });
    this.mesh = new THREE.InstancedMesh(g, mat, karts.length);
    this.mesh.name = 'contact-shadows';
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    // Avant les autres transparents : traces, halos et marques au sol passent par-dessus.
    this.mesh.renderOrder = -1;
    this.last = new Float64Array(karts.length * 4).fill(NaN);
    this.base = new Float32Array(karts.length);
  }

  /** À chaque vue, matrices des karts à jour. Rien n'est renvoyé au GPU si rien n'a changé (2e vue, pause). */
  sync(): void {
    if (!this.mesh.visible) return;
    let moved = false;
    let faded = false;
    for (let i = 0; i < this.karts.length; i++) {
      const k = this.karts[i];
      if (k.root.visible) moved = this.place(i, k) || moved;
      const a = k.root.visible ? Math.fround(this.base[i] * k.opacity) : 0;
      if (a !== this.dark.array[i]) {
        this.dark.array[i] = a;
        faded = true;
      }
    }
    if (moved) this.mesh.instanceMatrix.needsUpdate = true;
    if (faded) this.dark.needsUpdate = true;
  }

  private place(i: number, k: Shadowed): boolean {
    const e = k.root.matrixWorld.elements;
    const h = e[13] - k.floorY;
    this.base[i] = CONTACT_ALPHA * contactDarkness(h) * k.floorSeen;
    if (this.base[i] === 0) return false;
    const l = this.last;
    const n = i * 4;
    const yaw = Math.atan2(e[8], e[10]) + k.bodyYaw;
    if (l[n] === e[12] && l[n + 1] === e[13] && l[n + 2] === e[14] && l[n + 3] === yaw) return false;
    l[n] = e[12];
    l[n + 1] = e[13];
    l[n + 2] = e[14];
    l[n + 3] = yaw;
    const s = contactSpread(h);
    _y.copy(k.floorUp);
    _z.set(Math.sin(yaw), 0, Math.cos(yaw));
    _x.crossVectors(_y, _z).normalize();
    _z.crossVectors(_x, _y);
    _pos.set(e[12], k.floorY, e[14]).addScaledVector(_y, LIFT);
    _m.makeBasis(_x.multiplyScalar(HALF_W * s), _y, _z.multiplyScalar(HALF_L * s)).setPosition(_pos);
    this.mesh.setMatrixAt(i, _m);
    return true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
    this.mesh.removeFromParent();
  }
}
