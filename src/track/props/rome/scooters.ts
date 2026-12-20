/**
 * Rome — scooters des ruelles (DESIGN.md §7.7, signature du circuit) : 4 scooters génériques
 * (sans marque) en va-et-vient le long de la spline, exposés en `movingObstacles`.
 * Un seul InstancedMesh ; `update` sans allocation. La géométrie est produite par GeometryBatch,
 * donc porte un attribut `color` (sinon le matériau à vertex colors l'afficherait en noir).
 *
 * NB (factorisation) : Paris (voitures de l'Étoile) a besoin du même « obstacle mobile sur
 * spline » (DESIGN §10) — ce module mériterait de remonter dans src/track/ en utilitaire commun.
 */
import * as THREE from 'three';
import { GeometryBatch, type TrackSpline } from '../../TrackBuilder';
import { GEO } from './kit';

/** Vitesse des scooters (m/s) — DESIGN.md §7.7 « va-et-vient à 7 m/s ». */
export const SCOOTER_SPEED = 7;
/** Rayon du cylindre de collision (m). */
export const SCOOTER_RADIUS = 0.9;

export interface ScooterRoute {
  /** Abscisses curvilignes (m) des deux bouts du va-et-vient (s0 < s1). */
  s0: number;
  s1: number;
  /** Décalage latéral (m, + à droite du sens de la course). */
  lateral: number;
  /** Phase initiale 0..1 le long du trajet aller-retour. */
  phase: number;
  color: number;
}

const _p = new THREE.Vector3();
const _t = new THREE.Vector3();
const _r = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _one = new THREE.Vector3(1, 1, 1);
const _up = new THREE.Vector3(0, 1, 0);

function part(x: number, y: number, z: number, sx: number, sy: number, sz: number, rz = 0): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rz)),
    new THREE.Vector3(sx, sy, sz),
  );
}

/** Scooter + pilote, avant selon +z, ≈ 1,9 m de long. Blanc = teinté par la couleur d'instance. */
export function scooterGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const dark = 0x2b2b2b;
  b.add(GEO.box, part(0, 0.36, 0, 0.46, 0.22, 1.3), 0xffffff);
  b.add(GEO.box, part(0, 0.62, -0.38, 0.62, 0.46, 0.66), 0xffffff);
  b.add(GEO.box, part(0, 0.78, 0.52, 0.5, 0.86, 0.12), 0xffffff);
  b.add(GEO.box, part(0, 0.36, 0.62, 0.32, 0.4, 0.3), 0xffffff);
  b.add(GEO.box, part(0, 1.22, 0.52, 0.72, 0.07, 0.07), dark);
  b.add(GEO.box, part(0, 1.24, 0.58, 0.16, 0.12, 0.08), 0xfff4c0);
  b.add(GEO.cyl8, part(0, 0.22, 0.66, 0.22, 0.12, 0.22, Math.PI / 2), dark);
  b.add(GEO.cyl8, part(0, 0.22, -0.62, 0.22, 0.12, 0.22, Math.PI / 2), dark);
  b.add(GEO.box, part(0, 0.9, -0.32, 0.4, 0.1, 0.62), 0x6b4a32);
  // pilote
  b.add(GEO.box, part(0, 1.3, -0.22, 0.44, 0.62, 0.28), 0xf2f2f2);
  b.add(GEO.box, part(-0.14, 0.95, 0.08, 0.14, 0.14, 0.5), 0x3c4a66);
  b.add(GEO.box, part(0.14, 0.95, 0.08, 0.14, 0.14, 0.5), 0x3c4a66);
  b.add(GEO.ico, part(0, 1.78, -0.18, 0.22, 0.22, 0.22), 0xffffff);
  b.add(GEO.box, part(0, 1.76, -0.02, 0.26, 0.1, 0.04), 0x223344);
  return b.build();
}

export class ScooterTraffic {
  readonly mesh: THREE.InstancedMesh;
  /** Obstacles exposés au moteur (positions mises à jour par `update`). */
  readonly obstacles: { position: THREE.Vector3; radius: number }[];
  private readonly s: Float64Array;
  private readonly dir: Float64Array;

  constructor(
    private readonly spline: TrackSpline,
    private readonly routes: ReadonlyArray<ScooterRoute>,
    material: THREE.Material,
  ) {
    const n = routes.length;
    this.mesh = new THREE.InstancedMesh(scooterGeometry(), material, n);
    this.mesh.name = 'scooters';
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.s = new Float64Array(n);
    this.dir = new Float64Array(n);
    this.obstacles = routes.map(() => ({ position: new THREE.Vector3(), radius: SCOOTER_RADIUS }));
    const c = new THREE.Color();
    routes.forEach((r, i) => {
      const span = r.s1 - r.s0;
      const ph = ((r.phase % 1) + 1) % 1;
      if (ph < 0.5) {
        this.s[i] = r.s0 + span * ph * 2;
        this.dir[i] = 1;
      } else {
        this.s[i] = r.s1 - span * (ph - 0.5) * 2;
        this.dir[i] = -1;
      }
      this.mesh.setColorAt(i, c.setHex(r.color));
    });
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.update(0);
  }

  /** Abscisse courante (m) du scooter i (tests). */
  sOf(i: number): number {
    return this.s[i];
  }

  /** Avance les scooters (va-et-vient) et met à jour obstacles + instances. Sans allocation. */
  update(dt: number): void {
    const routes = this.routes;
    for (let i = 0; i < routes.length; i++) {
      const r = routes[i];
      let s = this.s[i] + this.dir[i] * SCOOTER_SPEED * dt;
      if (s > r.s1) {
        s = r.s1 - (s - r.s1);
        this.dir[i] = -1;
      } else if (s < r.s0) {
        s = r.s0 + (r.s0 - s);
        this.dir[i] = 1;
      }
      this.s[i] = s;
      this.spline.frameAt(s, _p, _t, _r);
      _p.addScaledVector(_r, r.lateral);
      _p.y = this.spline.surfaceY(s, r.lateral); // chaussée relevée (virages relevés)
      this.obstacles[i].position.copy(_p);
      const d = this.dir[i];
      _q.setFromAxisAngle(_up, Math.atan2(_t.x * d, _t.z * d));
      _m.compose(_p, _q, _one);
      this.mesh.setMatrixAt(i, _m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Couleurs pastel des scooters. */
export const SCOOTER_COLORS = [0x9ed9c3, 0xf3e2b3, 0xa9c8ec, 0xf2b5c4] as const;
