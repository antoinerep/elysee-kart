/**
 * Caventou : petit train régional inventé, deux voitures, sur la voie en service (jamais celle des karts). Il vient de loin,
 * repart au loin et ne dépend que de l'horloge de course : même train chez tous les joueurs, figé en pause. Décor pur,
 * aucune collision. Les feux des deux passages à niveau clignotent à son approche.
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';
import { Face, Mass, PAL, UP } from './kit';
import { LINE, TRAIN_LAT } from './layout';
import { plain } from './props';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Un passage toutes les `period` s, face aux karts (d'ouest en est) ; `car` : longueur d'une voiture (m). */
export const TRAIN = { period: 30, speed: 41, phase: 4, car: 18, half: 1.42, height: 3.7, bogie: 6 } as const;
/** Longueur occupée, du nez à la queue (m). */
const LENGTH = TRAIN.car * 2 + 0.6;
/** Avance de l'allumage des feux (m). */
const WARN = 150;

/** Abscisse du milieu de la rame sur la ligne (m), ou NaN quand elle est hors de la ligne. */
export function trainAt(raceTime: number): number {
  const { period, speed, phase } = TRAIN;
  const tau = (((raceTime + phase) % period) + period) % period;
  const s = LINE.length - LENGTH / 2 - 2 - tau * speed;
  return s > LENGTH / 2 + 2 ? s : NaN;
}

/** Voiture : cabine à l'avant (+Z), bout droit à l'arrière. */
function car(): THREE.BufferGeometry {
  const m = new Mass();
  const { half: w, height: h, car: l } = TRAIN;
  const [z0, z1] = [-l / 2, l / 2 - 1.5];
  const BODY = 0xf1efe8;
  const BLUE = 0x2b7f9c;
  const SUN = 0xf2b52b;
  for (const s of [-1, 1]) {
    const f = Face.on(m, [s * w, z0], [s * w, z1], [s * 9, 0]);
    const n = z1 - z0;
    f.rect(0, n, 0.55, 1.45, 0, BLUE);
    f.rect(0, n, 1.45, 1.62, 0, SUN);
    f.rect(0, n, 1.62, h - 0.35, 0, BODY);
    f.rect(0.8, n - 0.3, 1.8, 2.85, 0.02, 0x26343f);
    for (let k = 1; k < 7; k++) f.rect(0.8 + (k * (n - 1.1)) / 7 - 0.07, 0.8 + (k * (n - 1.1)) / 7 + 0.07, 1.8, 2.85, 0.03, BODY);
    for (const u of [4.2, 11]) {
      f.rect(u, u + 1.5, 0.62, 2.95, 0.04, SUN);
      f.rect(u + 0.15, u + 0.7, 1.75, 2.8, 0.05, 0x26343f);
      f.rect(u + 0.8, u + 1.35, 1.75, 2.8, 0.05, 0x26343f);
    }
    // nez fuyant : flanc
    m.poly([V(s * w, 0.55, z1), V(s * w, h - 0.35, z1), V(s * w * 0.8, h - 0.9, z1 + 0.75), V(s * w * 0.8, 1.5, z1 + 1.5), V(s * w * 0.8, 0.55, z1 + 1.5)], BLUE, V(s, 0, 0.3));
    m.poly([V(s * w, h - 0.35, z0), V(s * w * 0.7, h, z0), V(s * w * 0.7, h, z1), V(s * w, h - 0.35, z1)], 0xc9ced0, V(s, 1, 0));
  }
  m.poly([V(-w * 0.7, h, z0), V(w * 0.7, h, z0), V(w * 0.7, h, z1), V(-w * 0.7, h, z1)], 0xb4bbbf, UP);
  m.poly([V(-w * 0.7, h, z1), V(w * 0.7, h, z1), V(w * 0.8, h - 0.9, z1 + 0.75), V(-w * 0.8, h - 0.9, z1 + 0.75)], BLUE, V(0, 1, 0.4));
  // pare-brise, face, phares
  m.poly([V(-w * 0.8, h - 0.9, z1 + 0.75), V(w * 0.8, h - 0.9, z1 + 0.75), V(w * 0.8, 1.5, z1 + 1.5), V(-w * 0.8, 1.5, z1 + 1.5)], 0x1d2933, V(0, 0.3, 1));
  const f = Face.on(m, [-w * 0.8, z1 + 1.5], [w * 0.8, z1 + 1.5], [0, 40]);
  f.rect(0, w * 1.6, 0.55, 1.5, 0, SUN);
  for (const u of [0.18, w * 1.6 - 0.5]) f.rect(u, u + 0.32, 0.95, 1.22, 0.03, 0xffffff);
  f.rect(0.2, w * 1.6 - 0.2, 0.62, 0.8, 0.02, BLUE);
  Face.on(m, [-w, z0], [w, z0], [0, -40]).rect(0, w * 2, 0.55, h - 0.35, 0, 0x4a545b);
  // dessous, bogies et roues
  for (const z of [-TRAIN.bogie, TRAIN.bogie - 0.6]) {
    m.add(new THREE.BoxGeometry(2.1, 0.4, 3), new THREE.Matrix4().setPosition(0, 0.48, z), PAL.darkGrey);
    for (const x of [-0.75, 0.75]) for (const d of [-0.95, 0.95]) m.add(new THREE.CylinderGeometry(0.4, 0.4, 0.14, 8).rotateZ(Math.PI / 2), new THREE.Matrix4().setPosition(x, 0.54, z + d), 0x2b2e33);
  }
  m.add(new THREE.BoxGeometry(2.4, 0.3, 5), new THREE.Matrix4().setPosition(0, 0.55, 0), 0x3b3f45);
  return plain(m);
}

export class Train {
  readonly mesh: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly a = { x: 0, z: 0, dx: 0, dz: 0 };
  private readonly b = { x: 0, z: 0, dx: 0, dz: 0 };

  /** `lamps` : lampes des passages, première moitié puis seconde moitié en alternance ; `crossings` : leurs abscisses. */
  constructor(
    private readonly lamps: THREE.Mesh,
    private readonly crossings: readonly [number, number],
  ) {
    this.mesh = new THREE.InstancedMesh(car(), createToonMaterial({ vertexColors: true }), 2);
    this.mesh.name = 'caventou:train';
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.show(0);
  }

  /** Appelé à chaque image ; n'alloue rien. */
  show(raceTime: number): void {
    const s = trainAt(raceTime);
    this.mesh.visible = s === s;
    let near = false;
    if (s === s) {
      for (let k = 0; k < 2; k++) {
        // k = 0 : tête, vers l'est (s décroissant) ; k = 1 : queue, retournée
        const c = s + (k ? 1 : -1) * (TRAIN.car / 2 + 0.3);
        LINE.sample(c - TRAIN.bogie, TRAIN_LAT, this.a);
        LINE.sample(c + TRAIN.bogie, TRAIN_LAT, this.b);
        const e = k ? -1 : 1;
        const l = Math.hypot(this.a.x - this.b.x, this.a.z - this.b.z);
        const dx = ((this.a.x - this.b.x) / l) * e;
        const dz = ((this.a.z - this.b.z) / l) * e;
        this.m.set(dz, 0, dx, (this.a.x + this.b.x) / 2, 0, 1, 0, 0, -dx, 0, dz, (this.a.z + this.b.z) / 2, 0, 0, 0, 1);
        this.mesh.setMatrixAt(k, this.m);
      }
      this.mesh.instanceMatrix.needsUpdate = true;
      near = s - WARN < this.crossings[1] && s + LENGTH / 2 + 12 > this.crossings[0];
    }
    this.lamps.visible = near;
    if (near) {
      const n = this.lamps.geometry.getAttribute('position').count / 2;
      this.lamps.geometry.setDrawRange(Math.floor(raceTime * 1.6) % 2 ? n : 0, n);
    }
  }
}
