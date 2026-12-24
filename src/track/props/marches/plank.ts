/**
 * Les Marches du pouvoir — la planche : 3 m de large au-dessus du vide, elle coupe l'épingle 1.
 * Physique et dessin partagent `PLANK`. Entre les deux routes, `project` suit la planche : l'abscisse avance sans saut du
 * bras 2 au bras 3, donc les portes, le classement et la chute restent justes.
 */
import * as THREE from 'three';
import type { GroundHit, TrackProjection } from '../../../core/types';
import type { BuiltTrack, GeometryBatch, TrackSpline } from '../../TrackBuilder';
import { PLANK, type MarchesLayout } from './layout';

/** Bout de la planche au bord de chaque route, avec un léger recouvrement (m). */
const OVERLAP = 0.3;
/** Au-delà de cette distance de l'axe (m), on n'est plus « le long » de la planche. */
const REACH = 3.5;

interface Ends {
  sa: number;
  sb: number;
  za: number;
  zb: number;
  ya: number;
  yb: number;
}
function ends(spline: TrackSpline, lay: MarchesLayout): Ends {
  const sa = lay.sAt([PLANK.x, PLANK.from]);
  const sb = lay.sAt([PLANK.x, PLANK.to]);
  return { sa, sb, za: PLANK.from - lay.half(sa), zb: PLANK.to + lay.half(sb), ya: spline.baseY(sa), yb: spline.baseY(sb) };
}

/** Pose la planche dans `sampleGround` et `project` ; `road` : le sol de la route seule. */
export function installPlank(track: BuiltTrack, lay: MarchesLayout, road: (x: number, z: number) => GroundHit | null): void {
  const { sa, sb, za, zb, ya, yb } = ends(track.spline, lay);
  const run = za - zb;
  const along = (z: number): number => Math.min(1, Math.max(0, (za - z) / run));
  const hit: GroundHit = { height: 0, normal: new THREE.Vector3(0, run, yb - ya).normalize(), surface: 'road', grip: 1, speedMult: 1 };
  const proj: TrackProjection = { t: 0, point: new THREE.Vector3(), tangent: new THREE.Vector3(0, 0, -1), lateral: 0 };
  const base = track.project;
  track.sampleGround = (x, z) => {
    const g = road(x, z);
    if (g || Math.abs(x - PLANK.x) > PLANK.half || z > za + OVERLAP || z < zb - OVERLAP) return g;
    hit.height = ya + (yb - ya) * along(z);
    return hit;
  };
  track.project = (p) => {
    if (Math.abs(p.x - PLANK.x) > REACH || p.z >= za || p.z <= zb) return base(p);
    const f = along(p.z);
    proj.t = (sa + (sb - sa) * f) / lay.length;
    proj.point.set(PLANK.x, ya + (yb - ya) * f, p.z);
    proj.lateral = p.x - PLANK.x; // cap au nord : la droite est à l'est
    return proj;
  };
}

/** Dessin : lattes claires et foncées, tranche sombre, liseré doré de chaque côté. */
export function buildPlank(deck: GeometryBatch, spline: TrackSpline, lay: MarchesLayout): void {
  const { za, zb, ya, yb } = ends(spline, lay);
  const C = (hex: number): THREE.Color => new THREE.Color(hex);
  const [light, dark, edge, side] = [C(0xe3b878), C(0xb9854a), C(0xffffff), C(0x3a3150)];
  const n = 14;
  const h = PLANK.half;
  const up = new THREE.Vector3(0, 1, 0);
  const at = (x: number, i: number, dy: number): THREE.Vector3 => new THREE.Vector3(PLANK.x + x, ya + ((yb - ya) * i) / n + dy, za + ((zb - za) * i) / n);
  for (let i = 0; i < n; i++) {
    deck.quad(at(-h, i, 0.03), at(-h, i + 1, 0.03), at(h, i + 1, 0.03), at(h, i, 0.03), i % 2 ? dark : light, up);
    deck.quad(at(-h, i, -0.4), at(-h, i + 1, -0.4), at(h, i + 1, -0.4), at(h, i, -0.4), side, new THREE.Vector3(0, -1, 0));
    for (const sg of [-1, 1]) {
      deck.quad(at(sg * h, i, 0.05), at(sg * h, i + 1, 0.05), at(sg * (h - 0.22), i + 1, 0.05), at(sg * (h - 0.22), i, 0.05), edge, up);
      deck.quad(at(sg * h, i, -0.4), at(sg * h, i + 1, -0.4), at(sg * h, i + 1, 0.05), at(sg * h, i, 0.05), side, new THREE.Vector3(sg, 0, 0));
    }
  }
}
