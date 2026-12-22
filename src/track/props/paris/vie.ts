/**
 * Paris — la vie dans les rues : placement des passants et des spectateurs (cf. common/crowd.ts) et petits props de
 * scène (chevalet de peintre, trottinettes, guérites, vignes, moulin, statues-jardinières). Repère local des
 * props : y = 0 au sol, +z = vers la chaussée.
 */
import * as THREE from 'three';
import type { GeometryBatch, TrackSpline } from '../../TrackBuilder';
import { Crowd, type CrowdLook, type CrowdMode } from '../common/crowd';
import { PARIS, type ParisKit, frameAt } from './kit';

/** Peuple les trottoirs le long de la piste. */
export class ParisLife {
  readonly crowd: Crowd;
  private readonly p = new THREE.Vector3();
  private readonly t = new THREE.Vector3();
  private readonly r = new THREE.Vector3();

  constructor(
    private readonly spline: TrackSpline,
    private readonly rand: () => number,
    /** Le point (x, z) est-il praticable à pied (hors piste, eau, passage) ? */
    private readonly free: (x: number, z: number) => boolean,
  ) {
    this.crowd = new Crowd(rand);
  }

  /** Une personne à l'abscisse s, latéral `lat`, tournée vers la piste (+ `turn` rad). */
  at(s: number, lat: number, mode: CrowdMode, turn = 0, look: CrowdLook = {}, dy = 0): boolean {
    this.spline.frameAt(s, this.p, this.t, this.r);
    const x = this.p.x + this.r.x * lat;
    const z = this.p.z + this.r.z * lat;
    if (!this.free(x, z)) return false;
    const g = lat >= 0 ? -1 : 1;
    this.crowd.add(x, this.p.y - 0.03 + dy, z, Math.atan2(this.r.x * g, this.r.z * g) + turn, mode, look);
    return true;
  }

  /** `n` spectateurs entre s0 et s1, serrés contre le muret. */
  fans(s0: number, s1: number, side: 1 | -1, n: number, lat = 16.4): void {
    for (let i = 0; i < n; i++) {
      const s = s0 + ((s1 - s0) * (i + this.rand() * 0.8)) / n;
      this.at(s, side * (lat + (i % 2) * 0.9 + this.rand() * 0.3), this.rand() < 0.72 ? 'cheer' : 'idle', (this.rand() - 0.5) * 0.5);
    }
  }

  /** `n` passants : marche le long de la rue ou arrêt, entre les latéraux lat0 et lat1. */
  strollers(s0: number, s1: number, side: 1 | -1, n: number, lat0: number, lat1: number): void {
    for (let i = 0; i < n; i++) {
      const s = s0 + ((s1 - s0) * (i + this.rand())) / n;
      const lat = side * (lat0 + this.rand() * (lat1 - lat0));
      if (this.rand() < 0.7) this.at(s, lat, 'walk', Math.PI / 2, { range: 4 + this.rand() * 5 });
      else {
        // petits groupes qui discutent
        this.at(s, lat, 'idle', this.rand() * 6);
        if (this.rand() < 0.6) this.at(s + 0.9, lat + 0.3, 'idle', this.rand() * 6);
      }
    }
  }
}

/** Peintre de rue : chevalet et toile colorée (le peintre est un passant immobile coiffé d'un béret). */
export function addEasel(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4, tone: number): void {
  for (const s of [-1, 1]) kit.put(b, m, kit.box, s * 0.35, 0.8, 0, 0.06, 1.7, 0.06, 0x8a6a45, 0, -0.12, s * 0.12);
  kit.put(b, m, kit.box, 0, 1.25, 0.08, 1.1, 0.85, 0.05, 0xf6f0e0, 0, -0.12);
  kit.put(b, m, kit.box, 0, 1.15, 0.12, 0.95, 0.35, 0.03, tone, 0, -0.12);
  kit.put(b, m, kit.dome, 0.05, 1.32, 0.12, 0.2, 0.28, 0.03, 0xffffff, 0, -0.12); // un dôme blanc, évidemment
}

/** Trottinettes de location en vrac (sans marque). */
export function addScooters(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4, n: number, rand: () => number): void {
  for (let i = 0; i < n; i++) {
    const f = new THREE.Matrix4().multiplyMatrices(m, frameAt(i * 0.75, 0, 0, (rand() - 0.5) * 0.5));
    const c = [0x39b39b, 0xf0a63a, 0x7a5cc4][i % 3];
    kit.put(b, f, kit.box, 0, 0.14, 0, 0.16, 0.06, 0.95, 0x2a2d33);
    kit.put(b, f, kit.box, 0, 0.62, 0.45, 0.06, 1.05, 0.06, c, 0, -0.16);
    kit.put(b, f, kit.box, 0, 1.12, 0.38, 0.46, 0.05, 0.05, 0x2a2d33);
    for (const z of [-0.45, 0.5]) kit.put(b, f, kit.box, 0, 0.1, z, 0.05, 0.2, 0.2, 0x1a1a1a);
  }
}

/** Guérite tricolore. */
export function addSentryBox(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4): void {
  kit.put(b, m, kit.box, 0, 1.3, -0.45, 1.3, 2.6, 0.2, PARIS.blue);
  kit.put(b, m, kit.box, -0.6, 1.3, 0, 0.16, 2.6, 1, PARIS.white);
  kit.put(b, m, kit.box, 0.6, 1.3, 0, 0.16, 2.6, 1, PARIS.red);
  kit.put(b, m, kit.cone4, 0, 2.95, 0, 1.15, 0.75, 1.0, PARIS.zincDark, Math.PI / 4);
}

/** Carré de vigne : rangs parallèles à x, sur un terrain donné par `h(x, z)` (repère monde). */
export function addVineyard(b: GeometryBatch, kit: ParisKit, x0: number, z0: number, x1: number, z1: number, h: (x: number, z: number) => number, ok: (x: number, z: number) => boolean): number {
  let n = 0;
  const len = 6;
  for (let z = z0; z <= z1; z += 2.6)
    for (let x = x0; x + len <= x1; x += len) {
      const cx = x + len / 2;
      if (!ok(x, z) || !ok(x + len, z)) continue;
      const ya = h(x, z);
      const yb = h(x + len, z);
      const m = frameAt(cx, (ya + yb) / 2, z);
      const rz = Math.atan2(yb - ya, len);
      kit.put(b, m, kit.box, 0, 0.95, 0, len, 0.95, 0.7, n % 3 ? 0x6f9a3f : 0x5f8a37, 0, 0, rz);
      kit.put(b, m, kit.box, -len / 2 + 0.1, 0.8, 0, 0.12, 1.7, 0.12, 0x7a5a3a);
      n++;
    }
  return n;
}

/** Petit moulin à vent de la Butte. */
export function addWindmill(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4): void {
  const body = new THREE.CylinderGeometry(2.1, 3, 9, 8, 1, true).translate(0, 4.5, 0);
  kit.put(b, m, body, 0, 0, 0, 1, 1, 1, 0x8a5a3c);
  body.dispose();
  kit.put(b, m, kit.cyl, 0, 0.9, 0, 3.3, 1.8, 3.3, PARIS.stone);
  kit.put(b, m, kit.cone8, 0, 10.3, 0, 2.6, 2.8, 2.6, 0x5a4334);
  kit.put(b, m, kit.box, 0, 3, 2.75, 1.2, 2.4, 0.2, 0x3f6f5a);
  kit.put(b, m, kit.box, 0, 9.2, 2.6, 0.4, 0.4, 1.8, 0x3a2a20);
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + 0.4;
    const f = new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 9.2, 3.4));
    f.multiply(new THREE.Matrix4().makeRotationZ(a));
    kit.put(b, f, kit.box, 0, 3, 0, 0.16, 6, 0.12, 0x5a4334);
    kit.put(b, f, kit.box, 0.55, 3.6, 0, 1, 4.2, 0.05, 0xf1e8d2);
  }
}

/** Volée d'escalier montant vers −z, `n` marches de 0,45 m, avec rampe centrale (escaliers de la Butte). */
export function addStairs(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4, w: number, n: number, rise = 0.34): void {
  for (let i = 0; i < n; i++) {
    const h = (i + 1) * rise;
    kit.put(b, m, kit.box, 0, h / 2, -(i + 0.5) * 0.8, w, h, 0.82, i % 2 ? 0xd2c6ae : 0xc3b69c);
  }
  const a = new THREE.Vector3(0, 1, 0);
  const c = new THREE.Vector3(0, n * rise + 1, -n * 0.8);
  kit.beam(b, m, a, c, 0.08, PARIS.iron);
  for (const s of [-1, 1]) {
    kit.beam(b, m, new THREE.Vector3((s * w) / 2, 0.6, 0), new THREE.Vector3((s * w) / 2, n * rise + 0.6, -n * 0.8), 0.45, PARIS.stoneShade);
  }
}
