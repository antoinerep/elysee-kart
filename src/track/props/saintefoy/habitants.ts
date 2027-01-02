/**
 * Sainte-Foy-lès-Lyon : trois habitants inventés qui animent le parcours. Un grand brun mince, derrière les barrières du
 * carrefour en étoile, tend un flacon de correcteur ; un baigneur salue depuis la piscine du jardin du départ ; au balcon,
 * une femme en sweat vert porte un chaton tigré dans sa capuche. Corps figés, un seul bras bouge ; hors de la chaussée, sans choc.
 */
import * as THREE from 'three';
import { t as tr } from '../../../i18n';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import type { BuiltTrack } from '../../TrackBuilder';
import { Mass } from '../caventou/kit';
import { cullBeyond } from '../common/sectors';
import type { Bourg } from './bourg';
import { HOUSE, onFacade } from './depart';
import { turn } from './layout';
import { PISCINE_DEPART } from './plan';

/** Morphologie du baigneur : carrure (1 = moyenne), cheveux, peau, maillot. */
export const BAIGNEUR = { corpulence: 1, cheveux: 0x6a4a30, peau: 0xeeb78f, maillot: 0xf2622e } as const;

/** Le grand brun : trottoir en face de la rue droite. */
const GRAND_BRUN = [-181.2, -228] as const;
/** Au-delà (m), personne n'est dessiné. */
const PORTEE = 170;
const INK = 0x2a211d;
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Figurine : +Z devant, +X à sa gauche, pieds à y = 0. */
class Corps {
  readonly m = new Mass();
  boule(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: number, n = 7, tilt = 0): void {
    const at = new THREE.Matrix4().makeRotationX(tilt).scale(V(rx, ry, rz)).setPosition(x, y, z);
    this.m.add(new THREE.SphereGeometry(1, n, n > 7 ? 5 : n > 6 ? 4 : 3), at, color);
  }
  /** Calotte : chevelure posée sur un crâne, basculée vers l'arrière. */
  calotte(y: number, z: number, rx: number, ry: number, rz: number, color: number, tilt: number, open = 0.56): void {
    const at = new THREE.Matrix4().makeRotationX(tilt).scale(V(rx, ry, rz)).setPosition(0, y, z);
    this.m.add(new THREE.SphereGeometry(1, 8, 3, 0, Math.PI * 2, 0, Math.PI * open), at, color);
  }
  tube(a: THREE.Vector3, b: THREE.Vector3, r: number, color: number, r2 = r, k = 5): void {
    this.m.tube(a, b, r, color, k, r2);
  }
  /** Yeux, sourcils et sourire au centre (x, y), sur une face à `z`, pour une tête de demi-largeur `w`. */
  visage(y: number, z: number, w: number, brow: number, lips = 0x9c3b34): void {
    for (const s of [-1, 1]) {
      this.boule(s * w * 0.42, y, z - 0.012, w * 0.2, w * 0.25, 0.03, 0xffffff, 5);
      this.boule(s * w * 0.4, y - 0.004, z + 0.014, w * 0.1, w * 0.14, 0.016, INK, 4);
      this.tube(V(s * w * 0.2, y + w * 0.4, z), V(s * w * 0.64, y + w * 0.43, z - 0.03), 0.013, brow, 0.01, 3);
    }
    // sourire ouvert : demi-lune et dents
    const q = (dx: number, dy: number, dz: number): THREE.Vector3 => V(dx * w, y - dy * w, z + dz);
    const face = V(0, 0, 1);
    this.m.poly([q(-0.4, 0.5, 0), q(-0.24, 0.74, 0), q(0, 0.82, 0), q(0.24, 0.74, 0), q(0.4, 0.5, 0)], lips, face);
    this.m.poly([q(-0.31, 0.51, 0.004), q(-0.24, 0.62, 0.004), q(0.24, 0.62, 0.004), q(0.31, 0.51, 0.004)], 0xffffff, face);
  }
}

/** Un corps, un bras articulé à l'épaule. */
interface Habitant {
  corps: Corps;
  bras: Corps;
  epaule: THREE.Vector3;
}

function grandBrun(): Habitant {
  const c = new Corps();
  const [skin, pull, jean, hair] = [0xf0c29c, 0x1f9480, 0x3a3f4c, 0x4a2d1a];
  for (const s of [-1, 1]) {
    c.tube(V(s * 0.12, 0.06, 0), V(s * 0.09, 1.02, 0), 0.07, jean, 0.085, 4);
  }
  c.tube(V(0, 0.95, 0), V(0, 1.58, 0), 0.15, pull, 0.2, 7);
  c.boule(0, 1.57, 0, 0.215, 0.1, 0.14, pull);
  c.tube(V(0, 1.6, 0), V(0, 1.8, 0.01), 0.062, skin);
  // tête longue, nez franc, mèche relevée
  c.boule(0, 1.95, 0.02, 0.135, 0.2, 0.15, skin, 8);
  c.boule(0, 1.93, 0.18, 0.026, 0.05, 0.05, 0xe2a67e, 5);
  for (const s of [-1, 1]) c.boule(s * 0.138, 1.94, 0.01, 0.022, 0.045, 0.03, skin, 4);
  c.visage(1.98, 0.158, 0.14, hair);
  c.calotte(1.99, -0.01, 0.158, 0.2, 0.17, hair, -0.35);
  c.boule(0.02, 2.17, 0.08, 0.13, 0.07, 0.1, hair, 6, -0.3);
  // main droite : bouchon et son pinceau
  c.tube(V(-0.2, 1.54, 0), V(-0.42, 1.28, 0.1), 0.052, pull);
  c.tube(V(-0.42, 1.28, 0.1), V(-0.45, 1.56, 0.26), 0.047, pull, 0.04);
  c.boule(-0.45, 1.6, 0.28, 0.055, 0.06, 0.055, skin, 6);
  c.tube(V(-0.45, 1.6, 0.34), V(-0.45, 1.76, 0.34), 0.06, 0x2b6fd0, 0.05);
  c.boule(-0.45, 1.76, 0.34, 0.05, 0.02, 0.05, 0x2b6fd0, 6);
  c.tube(V(-0.45, 1.6, 0.34), V(-0.45, 1.42, 0.34), 0.014, 0xf6f6f4, 0.014, 4);
  c.tube(V(-0.45, 1.42, 0.34), V(-0.45, 1.33, 0.34), 0.03, 0xffffff, 0.012, 5);
  // bras gauche tendu, flacon ouvert bien en vue
  const b = new Corps();
  b.tube(V(0, 0, 0), V(0.3, -0.08, 0.12), 0.052, pull, 0.048);
  b.tube(V(0.3, -0.08, 0.12), V(0.54, 0.06, 0.3), 0.047, pull, 0.04);
  b.boule(0.57, 0.08, 0.32, 0.06, 0.06, 0.06, skin, 6);
  const o = V(0.6, 0.1, 0.38);
  b.tube(o, V(o.x, o.y + 0.24, o.z), 0.105, 0xffffff, 0.105, 7);
  b.tube(V(o.x, o.y + 0.06, o.z), V(o.x, o.y + 0.16, o.z), 0.109, 0x2b6fd0, 0.109, 7);
  b.tube(V(o.x, o.y + 0.24, o.z), V(o.x, o.y + 0.29, o.z), 0.105, 0xffffff, 0.055, 7);
  b.tube(V(o.x, o.y + 0.29, o.z), V(o.x, o.y + 0.35, o.z), 0.055, 0xdfe4ea, 0.055, 7);
  return { corps: c, bras: b, epaule: V(0.19, 1.54, 0) };
}

/** Debout dans l'eau : y = 0 à la surface. */
function baigneur(): Habitant {
  const c = new Corps();
  const { corpulence: k, cheveux, peau, maillot } = BAIGNEUR;
  c.tube(V(0, -0.1, 0), V(0, 0.13, 0), 0.19 * k, maillot, 0.195 * k, 7);
  c.tube(V(0, 0.13, 0), V(0, 0.6, 0), 0.185 * k, peau, 0.22 * k, 7);
  if (k > 1.05) c.boule(0, 0.27, 0.2 * (k - 0.8), 0.17 * k, 0.19, 0.16 * k, peau); // ventre rond
  c.boule(0, 0.59, 0, 0.245 * k, 0.11, 0.17 * k, peau);
  c.tube(V(0, 0.6, 0), V(0, 0.78, 0.01), 0.075, peau);
  c.boule(0, 0.9, 0.02, 0.15 + 0.01 * k, 0.18, 0.155, peau, 8);
  c.boule(0, 0.88, 0.18, 0.028, 0.035, 0.035, 0xdd9f78, 5);
  for (const s of [-1, 1]) c.boule(s * 0.16, 0.89, 0.01, 0.022, 0.04, 0.03, peau, 4);
  c.visage(0.93, 0.158, 0.155, cheveux);
  c.calotte(0.94, 0, 0.172, 0.185, 0.175, cheveux, -0.38);
  // bras droit posé sur l'eau
  c.tube(V(-0.23 * k, 0.58, 0), V(-0.42 * k, 0.28, 0.08), 0.062 * k, peau, 0.055 * k);
  c.tube(V(-0.42 * k, 0.28, 0.08), V(-0.56 * k, 0.05, 0.28), 0.055 * k, peau, 0.045 * k);
  // ondes autour de lui
  for (const [r, g] of [[0.5, 0xd9f3fa], [0.82, 0x9fdcec]] as const)
    c.m.add(new THREE.RingGeometry(r * k, r * k + 0.07, 11, 1), new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0.03, 0), g);
  const b = new Corps();
  b.tube(V(0, 0, 0), V(0.24, 0.16, 0.02), 0.062 * k, peau, 0.055 * k);
  b.tube(V(0.24, 0.16, 0.02), V(0.3, 0.5, 0.04), 0.055 * k, peau, 0.045 * k);
  b.boule(0.31, 0.58, 0.04, 0.07, 0.095, 0.035, peau, 6);
  return { corps: c, bras: b, epaule: V(0.22 * k, 0.6, 0) };
}

function femmeAuChaton(): Habitant {
  const c = new Corps();
  const [skin, sweat, dark, jean, hair] = [0xf4c8a6, 0x22c94a, 0x17963a, 0x40608c, 0x4b2e1e];
  for (const s of [-1, 1]) {
    c.tube(V(s * 0.1, 0.04, 0), V(s * 0.09, 0.86, 0), 0.08, jean, 0.1, 4);
  }
  c.tube(V(0, 0.8, 0), V(0, 1.34, 0), 0.215, sweat, 0.19, 7);
  c.boule(0, 1.34, 0, 0.21, 0.1, 0.15, sweat);
  c.tube(V(0, 1.36, 0), V(0, 1.5, 0.01), 0.06, skin);
  for (const s of [-1, 1]) c.tube(V(s * 0.05, 1.36, 0.15), V(s * 0.06, 1.16, 0.2), 0.012, 0xf4fff4, 0.012, 3);
  // tête ronde, cheveux courts : calotte, frange, nuque dégagée
  c.boule(0, 1.62, 0.02, 0.155, 0.175, 0.155, skin, 8);
  c.boule(0, 1.6, 0.18, 0.022, 0.03, 0.03, 0xe5ac88, 5);
  c.visage(1.64, 0.16, 0.155, hair, 0xc2433f);
  c.calotte(1.645, -0.005, 0.178, 0.185, 0.18, hair, -0.42, 0.6);
  c.boule(-0.05, 1.77, 0.11, 0.12, 0.045, 0.07, hair, 6, 0.5);
  // capuche : poche ouverte dans le dos
  c.boule(0, 1.33, -0.23, 0.215, 0.17, 0.18, sweat, 6);
  c.m.add(new THREE.TorusGeometry(0.17, 0.045, 3, 7), new THREE.Matrix4().makeRotationX(Math.PI / 2 - 0.2).setPosition(0, 1.42, -0.24), dark);
  // le chaton regarde la piste, par-dessus l'épaule gauche
  chaton(c, new THREE.Matrix4().makeRotationY(0.85).setPosition(0.1, 1.56, -0.3));
  // main gauche sur la rambarde
  c.tube(V(0.2, 1.31, 0), V(0.34, 1, 0.12), 0.06, sweat);
  c.tube(V(0.34, 1, 0.12), V(0.27, 0.84, 0.44), 0.056, sweat, 0.048);
  c.boule(0.27, 0.82, 0.48, 0.05, 0.045, 0.06, skin, 5);
  const b = new Corps();
  b.tube(V(0, 0, 0), V(-0.24, 0.05, 0.04), 0.06, sweat);
  b.tube(V(-0.24, 0.05, 0.04), V(-0.3, 0.34, 0.08), 0.056, sweat, 0.048);
  b.boule(-0.31, 0.42, 0.08, 0.055, 0.08, 0.035, skin, 6);
  return { corps: c, bras: b, epaule: V(-0.19, 1.32, 0) };
}

/** Tête de chaton gris tigré et pattes au bord de la capuche ; `at` : centre de la tête, regard vers +Z. */
function chaton(c: Corps, at: THREE.Matrix4): void {
  const [fur, stripe, pale] = [0x9aa0a6, 0x4f555c, 0xe9e7e2];
  const k = new Corps();
  k.boule(0, 0, 0, 0.145, 0.125, 0.12, fur);
  k.boule(0, -0.045, 0.1, 0.06, 0.042, 0.035, pale, 6);
  k.boule(0, -0.025, 0.137, 0.016, 0.012, 0.01, 0xe8808c, 4);
  for (const s of [-1, 1]) {
    k.m.add(new THREE.ConeGeometry(0.055, 0.12, 4), new THREE.Matrix4().makeRotationZ(-s * 0.3).setPosition(s * 0.088, 0.135, 0), fur);
    k.m.add(new THREE.ConeGeometry(0.03, 0.075, 3), new THREE.Matrix4().makeRotationZ(-s * 0.3).setPosition(s * 0.086, 0.13, 0.03), 0xf0a9ae);
    k.boule(s * 0.056, 0.018, 0.104, 0.032, 0.036, 0.018, 0xb9e36a, 5);
    k.boule(s * 0.056, 0.018, 0.12, 0.013, 0.028, 0.01, INK, 4);
    k.tube(V(s * 0.1, -0.03, 0.078), V(s * 0.142, -0.02, 0.02), 0.013, stripe, 0.013, 3);
    k.boule(s * 0.085, -0.115, 0.1, 0.04, 0.035, 0.045, pale, 4);
  }
  for (const x of [-0.045, 0, 0.045]) k.tube(V(x, 0.07, 0.1), V(x * 1.1, 0.118, 0.03), 0.012, stripe, 0.012, 3);
  const g = k.m.build();
  c.m.addColored(g, at);
  g.dispose();
}

/** Bulle peinte, pointe en bas au centre (le miroir la retourne sans la décaler). */
const BULLE = { w: 11.2, h: 6.3 } as const;
function bulle(): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, alphaTest: 0.5 });
  const cv = typeof document === 'undefined' ? null : document.createElement('canvas');
  if (cv) [cv.width, cv.height] = [512, 288];
  const g = cv?.getContext('2d');
  if (cv && g) {
    const forme = (color: string, e: number): void => {
      g.fillStyle = color;
      g.beginPath();
      g.roundRect(4 + e, 4 + e, 504 - 2 * e, 224 - 2 * e, 76 - e);
      g.fill();
      g.beginPath();
      g.moveTo(222 + e, 220 - e);
      g.lineTo(290 - e, 220 - e);
      g.lineTo(256, 284 - e * 2);
      g.fill();
    };
    forme('#22283a', 0);
    forme('#fffef8', 9);
    // la coupe la plus équilibrée en deux lignes, puis le plus grand corps qui tient
    const words = tr('saintefoy.correcteur').split(' ');
    const font = (px: number): string => `bold ${px}px "Arial Rounded MT Bold", Arial, sans-serif`;
    g.font = font(60);
    let lines: readonly string[] = [words.join(' ')];
    let width = Infinity;
    for (let i = 1; i < words.length; i++) {
      const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
      const w = Math.max(g.measureText(two[0]).width, g.measureText(two[1]).width);
      if (w < width) [lines, width] = [two, w];
    }
    const px = Math.min(84, Math.floor((60 * 440) / Math.max(1, width)));
    g.font = font(px);
    g.fillStyle = '#1b2130';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    lines.forEach((l, i) => g.fillText(l, 256, 119 + (i - (lines.length - 1) / 2) * px * 1.12, 450));
    const map = new THREE.CanvasTexture(cv);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    mat.map = map;
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(BULLE.w, BULLE.h), mat);
  m.name = 'saintefoy:bulle';
  return m;
}

/** Pose les trois habitants ; à appeler quand le relief et la maison du départ existent. */
export function buildHabitants(t: Bourg, track: BuiltTrack, mat: THREE.Material): void {
  const poser = (nom: string, h: Habitant, at: THREE.Vector3, yaw: number, taille: number): { group: THREE.Group; bras: THREE.Mesh } => {
    const group = new THREE.Group();
    group.name = `saintefoy:${nom}`;
    group.position.copy(at);
    group.rotation.y = yaw;
    group.scale.setScalar(taille);
    const corps = new THREE.Mesh(h.corps.m.build(), mat);
    const bras = new THREE.Mesh(h.bras.m.build(), mat);
    corps.name = `saintefoy:${nom}:corps`;
    bras.name = `saintefoy:${nom}:bras`;
    bras.position.copy(h.epaule);
    corps.castShadow = true;
    group.add(corps, bras);
    track.decor.add(cullBeyond(group, at.x, at.z, PORTEE));
    return { group, bras };
  };

  // carrefour en étoile, sur le trottoir derrière la barrière : droit devant les karts qui arrivent par la rue droite
  const [hx, hz] = GRAND_BRUN;
  const [vx, vz] = t.at(t.s(turn('carrefour')) - 48, 0);
  const brun = poser('grandbrun', grandBrun(), V(hx, t.ground(hx, hz) + 0.1, hz), Math.atan2(vx - hx, vz - hz), 1.9);
  const b = bulle();
  b.position.y = 2.32 + BULLE.h / 2 / 1.9;
  b.scale.setScalar(1 / 1.9);
  brun.group.add(b);

  // piscine du jardin du départ : tourné vers la grille
  const s0 = t.s(onFacade(HOUSE.w / 2));
  const L = t.spline.length;
  const [gx, gz] = t.at((s0 - 34 + L) % L, 0);
  const cap = Math.atan2(gx - PISCINE_DEPART[0], gz - PISCINE_DEPART[1]);
  const [px, pz] = [PISCINE_DEPART[0] + 1.3 * Math.sin(cap), PISCINE_DEPART[1] + 1.3 * Math.cos(cap)];
  const nageur = poser('baigneur', baigneur(), V(px, t.ground(px, pz) + 0.15, pz), cap, 1.6);

  // balcon : face à la rue, le chaton du côté d'où viennent les karts
  const [bx, bz] = onFacade(3.45, 0.72);
  const [ox, oz] = onFacade(3.45, 1.72);
  const y = t.ground(...onFacade(HOUSE.w / 2)) - 0.1 + HOUSE.floor;
  const femme = poser('balcon', femmeAuChaton(), V(bx, y, bz), Math.atan2(ox - bx, oz - bz), 1.25);

  track.addUpdater((_dt, time) => {
    const still = reducedMotionActive();
    brun.bras.rotation.x = still ? 0 : 0.14 * Math.sin(time * 3.2);
    nageur.bras.rotation.z = still ? 0 : 0.3 * Math.sin(time * 5);
    femme.bras.rotation.z = still ? 0 : 0.22 * Math.sin(time * 4.3);
  });
}
