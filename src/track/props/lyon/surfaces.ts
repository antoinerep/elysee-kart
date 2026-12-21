/**
 * Lyon — surfaces spéciales et raccourci, implémentés en enveloppant `sampleGround` / `project`
 * du BuiltTrack (TrackBuilder ne gère qu'une surface 'road' uniforme et un couloir unique) :
 *  - pavés du Vieux-Lyon ('cobbles', grip 0.8, vmax 0.95) sur une plage d'abscisse ;
 *  - flaques des berges du Rhône ('water', grip 0.7) sur des ellipses (s, lat) ;
 *  - traboule : second couloir rectiligne (8 m de large, pilier central) qui coupe l'intérieur de la
 *    courbe du Vieux-Lyon. Dans ce couloir, `project` renvoie un repère local dont le latéral est
 *    décalé pour que la butée de mur du Kart (|lat| ≤ wallHalfWidth − rayon) tombe sur les murs de
 *    la traboule, et un t interpolé entre les deux bouches (les portes de checkpoint restent franchies).
 * Zéro allocation dans les requêtes.
 */
import * as THREE from 'three';
import type { GroundHit, TrackProjection } from '../../../core/types';
import { KART_RADIUS } from '../../../physics/tuning';
import type { BuiltTrack, TrackSpline } from '../../TrackBuilder';
import {
  COBBLES,
  COBBLE_GRIP,
  COBBLE_SPEED,
  PUDDLES,
  PUDDLE_GRIP,
  PUDDLE_SPEED,
  TRABOULE,
} from './layout';

/** Géométrie de la traboule (couloir rectiligne entre deux bouches situées à droite de la piste). */
export class Traboule {
  readonly a = new THREE.Vector3();
  readonly b = new THREE.Vector3();
  /** Direction unitaire horizontale A → B. */
  readonly dir = new THREE.Vector3();
  readonly right = new THREE.Vector3();
  readonly len: number;
  readonly tA: number;
  readonly tB: number;
  /** Demi-largeur physique (murs). */
  readonly halfWidth: number = TRABOULE.halfWidth;
  /** Longueur du tracé principal remplacée par la traboule (m). */
  readonly mainLength: number;
  /** Position du pilier central. */
  readonly pillar = new THREE.Vector3();
  readonly pillarRadius = 0.55;
  /** v0.3 — Dalles à chevrons (surface 'boost') : abscisses u de début et de fin. */
  readonly padU0: number;
  readonly padU1: number;
  /** Dalles à chevrons d'entrée (retour PO, docs/SHORTCUTS.md) : abscisses u de début et de fin. */
  readonly entryPadU0: number;
  readonly entryPadU1: number;
  /** Résultats de `locate`. */
  u = 0;
  v = 0;
  private readonly minX: number;
  private readonly maxX: number;
  private readonly minZ: number;
  private readonly maxZ: number;

  constructor(readonly spline: TrackSpline) {
    const L = spline.length;
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    spline.frameAt(TRABOULE.sA, p, t, r);
    this.a.copy(p).addScaledVector(r, TRABOULE.mouthLat);
    spline.frameAt(TRABOULE.sB, p, t, r);
    this.b.copy(p).addScaledVector(r, TRABOULE.mouthLat);
    this.dir.subVectors(this.b, this.a).setY(0);
    this.len = this.dir.length();
    this.dir.normalize();
    this.right.set(-this.dir.z, 0, this.dir.x);
    this.tA = TRABOULE.sA / L;
    this.tB = TRABOULE.sB / L;
    this.mainLength = TRABOULE.sB - TRABOULE.sA;
    this.pillar.lerpVectors(this.a, this.b, 0.5);
    this.padU0 = this.len * TRABOULE.padU;
    this.padU1 = this.padU0 + TRABOULE.padLen;
    this.entryPadU0 = this.len * TRABOULE.entryPadU;
    this.entryPadU1 = this.entryPadU0 + TRABOULE.padLen;
    const m = 10;
    this.minX = Math.min(this.a.x, this.b.x) - m;
    this.maxX = Math.max(this.a.x, this.b.x) + m;
    this.minZ = Math.min(this.a.z, this.b.z) - m;
    this.maxZ = Math.max(this.a.z, this.b.z) + m;
  }

  /** Coordonnées locales (u le long de l'axe depuis A, v latéral + à droite). */
  locate(x: number, z: number): void {
    const dx = x - this.a.x;
    const dz = z - this.a.z;
    this.u = dx * this.dir.x + dz * this.dir.z;
    this.v = dx * this.right.x + dz * this.right.z;
  }

  inBounds(x: number, z: number): boolean {
    return x >= this.minX && x <= this.maxX && z >= this.minZ && z <= this.maxZ;
  }

  /**
   * Le point (x,z), de latéral `mainLat` sur la piste principale, est-il « dans » la traboule ?
   *  - dans l'ouverture (|v| ≤ demi-largeur − 0.5) : dès qu'on quitte la chaussée (mainLat > route) ;
   *  - plus loin de l'axe : seulement au-delà du mur principal, d'autant plus loin que |v| est grand
   *    (évite d'« aspirer » un kart qui longe le mur à côté de l'ouverture).
   */
  captures(x: number, z: number, mainLat: number, roadHalf: number, wallLimit: number): boolean {
    if (!this.inBounds(x, z)) return false;
    this.locate(x, z);
    if (this.u < 0 || this.u > this.len) return false;
    const av = Math.abs(this.v);
    const inner = this.halfWidth - 0.5;
    if (av <= inner) return mainLat > roadHalf;
    if (av <= this.halfWidth + 3) return mainLat > wallLimit + (av - inner);
    return false;
  }

  floorY(u: number): number {
    const k = Math.min(1, Math.max(0, u / this.len));
    return this.a.y + (this.b.y - this.a.y) * k;
  }
}

/** v0.3 — vmax sur les dalles de la traboule (les pavés du Vieux-Lyon : COBBLE_SPEED). */
export const TRABOULE_FLAGSTONE_SPEED = 1;

/** Ellipses de flaques résolues dans le repère de piste. */
interface ResolvedPuddle {
  s: number;
  lat: number;
  a: number;
  b: number;
}

/**
 * Remplace `sampleGround` et `project` du circuit par des versions qui gèrent pavés, flaques et traboule.
 */
export function installLyonSurfaces(track: BuiltTrack, trab: Traboule): void {
  const spline = track.spline;
  const L = spline.length;
  const R = spline.roadHalfWidth;
  const wallLimit = spline.wallHalfWidth - KART_RADIUS;
  /** Décalage du latéral rapporté dans la traboule : |v| = demi-largeur − rayon ⇔ |lat| = wallLimit. */
  const latOffset = wallLimit - (trab.halfWidth - KART_RADIUS);
  const puddles: ResolvedPuddle[] = PUDDLES.map((p) => ({ ...p }));
  const tmp = new THREE.Vector3();

  const hit: GroundHit = { height: 0, normal: new THREE.Vector3(0, 1, 0), surface: 'cobbles', grip: COBBLE_GRIP, speedMult: COBBLE_SPEED };
  const proj: TrackProjection = { t: 0, point: new THREE.Vector3(), tangent: new THREE.Vector3(0, 0, 1), lateral: 0 };

  const sampleGround = (x: number, z: number): GroundHit | null => {
    const pr = spline.project(tmp.set(x, 0, z));
    const s = pr.t * L;
    const lat = pr.lateral;
    if (trab.captures(x, z, lat, R, wallLimit)) {
      hit.height = trab.floorY(trab.u);
      hit.normal.set(0, 1, 0);
      if ((trab.u >= trab.padU0 && trab.u <= trab.padU1) || (trab.u >= trab.entryPadU0 && trab.u <= trab.entryPadU1)) {
        hit.surface = 'boost';
        hit.grip = 1;
        hit.speedMult = 1;
        return hit;
      }
      // Dalles de la traboule : glissantes comme les pavés (grip réduit) mais roulantes (pas de perte de vmax)
      hit.surface = 'cobbles';
      hit.grip = COBBLE_GRIP;
      hit.speedMult = TRABOULE_FLAGSTONE_SPEED;
      return hit;
    }
    const g = spline.sampleGround(x, z);
    if (!g) return null;
    // grip/speedMult déjà réécrits par TrackSpline.sampleGround (bonus de dévers) : on les module (×).
    if (g.surface !== 'road') return g;
    if (s >= COBBLES.s0 && s <= COBBLES.s1) {
      g.surface = 'cobbles';
      g.grip = (g.grip ?? 1) * COBBLE_GRIP;
      g.speedMult = (g.speedMult ?? 1) * COBBLE_SPEED;
      return g;
    }
    for (let i = 0; i < puddles.length; i++) {
      const p = puddles[i];
      const ds = spline.wrapDelta(s - p.s) / p.a;
      const dl = (lat - p.lat) / p.b;
      if (ds * ds + dl * dl <= 1) {
        g.surface = 'water';
        g.grip = (g.grip ?? 1) * PUDDLE_GRIP;
        g.speedMult = (g.speedMult ?? 1) * PUDDLE_SPEED;
        return g;
      }
    }
    return g;
  };

  const project = (p: THREE.Vector3): TrackProjection => {
    const pr = spline.project(p);
    if (!trab.captures(p.x, p.z, pr.lateral, R, wallLimit)) return pr;
    const v = trab.v;
    const latRep = v + (v >= 0 ? latOffset : -latOffset);
    proj.t = trab.tA + (trab.tB - trab.tA) * (trab.u / trab.len);
    proj.tangent.copy(trab.dir);
    proj.point.set(p.x - trab.right.x * latRep, trab.floorY(trab.u), p.z - trab.right.z * latRep);
    proj.lateral = latRep;
    return proj;
  };

  track.sampleGround = sampleGround;
  track.project = project;
}
