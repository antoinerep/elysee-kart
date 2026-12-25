/**
 * Venise, variante « Carnaval » (DESIGN §7.0.0 quinquies) : bal costumé et orchestre baroque place Saint-Marc, lanternes en
 * travers de toutes les rues, masques géants sur les façades et en portiques, gondoles fleuries, étals, confettis.
 *
 * Tracé, sol et éléments de jeu sont ceux de Venise ; six tas de confettis sur la chaussée sont le seul effet sur la course.
 * Le décor fixe est derrière les murs ; seuls portiques et guirlandes passent au-dessus de la route, à plus de `OVER_ROAD` m.
 * Il est versé dans les lots de la ville (murs, relief, façades) : aucun appel de dessin de plus. Noms reconnus par le mode
 * Fluide (`render/FluidDecor.ts`). Tirages déterministes : même décor pour tous en ligne.
 */
import * as THREE from 'three';
import type { TrackEnvironment } from '../../../core/types';
import * as T from '../../../physics/tuning';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import { mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { compactMesh } from '../common/compact';
import { cullByRange } from '../common/sectors';
import { installRoadHeaps } from '../lille/braderie';
import { RoadHeaps, type RoadHeapSpec } from '../lille/braderieMoules';
import { ledge } from '../londres/street';
import { createClock, FigureKit, randomLook, type FigureSpec, type Pose } from '../paris/manifFigures';
import { FESTA_COLORS, FestaConfetti, releaseAt } from './carnavalFx';
import { COSTUMES, giantMask, MasqueKit, type Costume, type Dance, type Masque } from './carnavalMasques';
import { PropKit, VEN, placeY } from './kit';
import { VENISE, waterDist } from './layout';
import { stripedAwning } from './street';
import type { VeniseVille } from './ville';
import type { WaterTone } from './water';
import type { Steps } from '../../../core/steps';

/** Hauteur minimale (m) des lanternes et des portiques au-dessus de la route. */
export const OVER_ROAD = 8.1;

/** Début de soirée : ciel doré, ombres mauves. La chaussée garde sa clarté. */
export const CARNAVAL_ENVIRONMENT: TrackEnvironment = {
  skyColor: 0xf6b066, fogColor: 0xe9ae7c, fogNear: 140, fogFar: 700,
  light: { sunColor: 0xffbf73, sunIntensity: 2.35, hemiSky: 0xcdb2e2, hemiGround: 0xd0906a, hemiIntensity: 1.12 },
};
/** Eau du soir : violette au creux, reflets d'or. */
export const CARNAVAL_WATER: WaterTone = { deep: 0x3a4f7a, water: 0x4f7f98, glint: 0xffc67a };

/** Tas sur la chaussée : à côté de la meilleure ligne, loin des tremplins, boîtes, turbos et pièces. */
export const CARNAVAL_HEAPS: readonly RoadHeapSpec[] = [
  { s: 180, lat: 2 },
  { s: 460, lat: -2 },
  { s: 560, lat: -2 },
  { s: 950, lat: 2 },
  { s: 1200, lat: -2 },
  { s: 1290, lat: 2 },
];

const PI = Math.PI;
const GLOW = [0xffc45a, 0xff7a5c, 0xffe08a, 0x7fe0cf, 0xd79bff, 0xff9ac4] as const;
const TONES: Record<Costume, readonly [number, number]> = {
  bauta: [0xa81f38, VEN.gold], medecin: [0x7a2f8f, VEN.gold], dame: [0xe0489a, VEN.gold], soleil: [0xe0642e, 0xffc83a], arlequin: [0xd8342e, 0x2f8fb0],
};
const WOOD = 0x7a5236;

/** Portiques à masque géant : abscisse d'un point monde. */
const PORTICOS: ReadonlyArray<{ at: readonly [number, number]; kind: Costume; sign?: string }> = [
  { at: [6, 0], kind: 'soleil', sign: 'ensCarnevale' },
  { at: [194, VENISE.rivaZ], kind: 'arlequin' },
  { at: [464, 46], kind: 'dame', sign: 'ensBallo' },
  { at: [404, VENISE.northZ], kind: 'medecin' },
  { at: [112, VENISE.northZ], kind: 'bauta' },
  { at: [-113, -44], kind: 'dame' },
];

export interface CarnavalInput {
  track: BuiltTrack;
  /** Lots de la ville : gros décor, petit relief. */
  k: PropKit;
  fine: PropKit;
  ville: VeniseVille;
  waterY: number;
  s: { gap: readonly [number, number]; ford: readonly [number, number]; rialto: readonly [number, number]; bridgeCrests: readonly number[] };
  /** Entrée du raccourci (m) : son panneau reste dégagé. */
  shortcutS: number;
}

export interface CarnavalInfo {
  heaps: RoadHeaps;
  confetti: FestaConfetti;
  people: number;
  dancers: number;
  lanterns: number;
  /** Guirlandes et portiques : abscisse, hauteur libre au-dessus de la chaussée (m). */
  overhead: Array<{ s: number; clear: number; kind: 'lanternes' | 'portique' }>;
  facadeMasks: number;
  stalls: number;
}

/** Étals de la place (x, z, face) : les tables voisines leur laissent la place. */
export const PIAZZA_STALLS: ReadonlyArray<readonly [number, number, number]> = [[-33, -20.4, 0], [14, -20.4, 0], [48, -20.4, 0], [62, -20.4, 0], [-20, 20.4, PI], [10, 20.4, PI], [-40, 20.4, PI]];
/** Estrade de l'orchestre, face à la grille de départ. */
const STAGE = { x: 89, z: -13, yaw: -PI / 2 } as const;

export function* dressCarnaval(o: CarnavalInput): Steps<CarnavalInfo> {
  const { track, k, fine, ville } = o;
  const sp = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;
  const R = track.roadHalfWidth;
  const rand = mulberry32(1094); // première mention du carnaval
  const wrap = (s: number): number => ((s % L) + L) % L;
  const [p, t, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const at = (s: number): void => void sp.frameAt(wrap(s), p, t, r);
  const sAt = (x: number, z: number): number => ville.sAt(x, z);
  const near = (s: number, c: number, d: number): boolean => Math.abs(sp.wrapDelta(s - c)) < d;
  /** Point le plus haut de la chaussée en travers de `s` (dévers compris). */
  const crown = (s: number): number => Math.max(sp.surfaceY(wrap(s), -R), sp.surfaceY(wrap(s), 0), sp.surfaceY(wrap(s), R));
  const overhead: CarnavalInfo['overhead'] = [];
  const pick = <V>(a: readonly V[]): V => a[Math.floor(rand() * a.length) % a.length];

  // =====================================================================================
  // Lanternes, cordons et serpentins : un seul lot lumineux, à deux faces
  // =====================================================================================
  const glow = new PropKit();
  const UP = new THREE.Vector3(0, 1, 0);
  const [a, b, c, d] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const tint = new THREE.Color();
  let lanterns = 0;
  /** Lampion à quatre pans, suspendu en (x, y, z) ; hauteur 1,5 `s`. */
  const lampion = (x: number, y: number, z: number, s: number, hex: number): void => {
    const turn = rand() * PI;
    const rim = (v: THREE.Vector3, j: number): THREE.Vector3 => v.set(x + Math.sin(turn + (j * PI) / 2) * 0.5 * s, y - 0.68 * s, z + Math.cos(turn + (j * PI) / 2) * 0.5 * s);
    for (let i = 0; i < 2; i++)
      for (let q = 0; q < 4; q++) {
        // pans inégalement éclairés : le volume se lit sans lumière
        tint.setHex(hex).multiplyScalar((i ? 0.74 : 1.15) * (q % 2 ? 0.86 : 1));
        glow.batch.tri(rim(a, q), rim(b, q + 1), c.set(x, y - (i ? 1.32 : 0.05) * s, z), tint, UP);
      }
    lanterns++;
  };
  /** Serpentin : ruban vrillé qui pend de (x, y, z). */
  const streamer = (x: number, y: number, z: number, len: number, hex: number): void => {
    const n = 3;
    const turn = rand() * 6.3;
    for (let i = 0; i < n; i++) {
      const P = (v: THREE.Vector3, j: number, w: number): THREE.Vector3 => v.set(x + Math.cos(turn + j * 1.9) * w, y - (len * j) / n, z + Math.sin(turn + j * 1.9) * w);
      tint.setHex(hex).multiplyScalar(i % 2 ? 0.82 : 1);
      glow.quad(P(a, i, 0.16), P(b, i, -0.02), P(c, i + 1, -0.02), P(d, i + 1, 0.16), tint, UP);
    }
  };
  /** Guirlande entre deux points d'attache, flèche `sag`. */
  const string = (from: THREE.Vector3, to: THREE.Vector3, sag: number, every: number, size: number): void => {
    const len = from.distanceTo(to);
    const n = Math.max(3, Math.round(len / every));
    const dir = to.clone().sub(from).normalize();
    const point = (f: number): THREE.Vector3 => from.clone().lerp(to, f).setY(from.y + (to.y - from.y) * f - Math.sin(f * PI) * sag);
    for (let i = 0; i < n; i++) {
      const [u, w] = [point(i / n), point((i + 1) / n)];
      tint.setHex(0x5a3a2c);
      glow.quad(u, w, w.clone().setY(w.y + 0.07), u.clone().setY(u.y + 0.07), tint, UP);
      const m = u.clone().add(w).multiplyScalar(0.5);
      lampion(m.x, m.y + 0.04, m.z, size * (0.9 + rand() * 0.25), GLOW[(i * 2 + overhead.length) % GLOW.length]);
      if (i % 3 === 1) streamer(w.x - dir.x * 0.2, w.y, w.z - dir.z * 0.2, size * (0.9 + rand() * 0.6), pick(FESTA_COLORS));
    }
  };
  /** Point d'attache au-dessus du bord : façade proche, sinon mât planté derrière le mur. */
  const hook = (s: number, side: 1 | -1, y: number): THREE.Vector3 => {
    for (let off = 1.4; off < 6.2; off += 0.4) {
      const [x, z] = ville.at(s, side * (W + off));
      if (waterDist(x, z) < 0) break;
      if (ville.maisons.some((h) => h.h > y && Math.hypot(h.x - x, h.z - z) < h.w / 2 + 1)) return new THREE.Vector3(x, y, z);
    }
    const [x, z] = ville.at(s, side * (W + 0.95));
    const base = Math.min(0, o.waterY - 0.8);
    for (let i = 0; i < 6; i++) fine.cyl(x, base + ((y + 0.5 - base) * i) / 6, z, 0.13, (y + 0.5 - base) / 6, i % 2 ? VEN.white : [VEN.red, VEN.blue, 0x2f7f6a][overhead.length % 3], undefined, 6);
    fine.prim('cone4', x, y + 0.75, z, 0.2, 0.5, 0.2, VEN.gold);
    return new THREE.Vector3(x, y, z);
  };
  const porticoS = PORTICOS.map((q) => sAt(q.at[0], q.at[1]));
  const crossing = (s: number): void => {
    const y = crown(s) + OVER_ROAD + 2.75;
    string(hook(s, -1, y), hook(s, 1, y), 1.5, 3.1, 0.82);
    overhead.push({ s: wrap(s), clear: OVER_ROAD + 2.75 - 1.5 - 1.32 * 0.82 * 1.15, kind: 'lanternes' });
  };
  // place : d'une Procuratie à l'autre
  for (const [i, x] of [-41, -30, -19, -8, 15, 25, 35].entries()) {
    string(new THREE.Vector3(x, 13.4, -23.7), new THREE.Vector3(x + (i % 2 ? 3 : -3), 13.4, 23.7), 2.2, 4, 1);
    overhead.push({ s: sAt(x, 0), clear: 13.4 - 2.2 - 1.6, kind: 'lanternes' });
  }
  yield;
  const [gap0, gap1] = o.s.gap;
  for (let s = sAt(85, 44); s < sAt(-100, -6); s += 27) {
    if (porticoS.some((q) => near(s, q, 11)) || (s > gap0 - 26 && s < gap1 + 46)) continue;
    if (s > o.s.rialto[0] - 6 && s < o.s.rialto[1] + 6) continue;
    crossing(s);
  }

  // =====================================================================================
  // Portiques à masque géant
  // =====================================================================================
  for (const [i, { kind, sign }] of PORTICOS.entries()) {
    const s = porticoS[i];
    at(s);
    const y0 = crown(s);
    const [tone, trim] = TONES[kind];
    // +z vers les karts qui arrivent
    const m = placeY(p.x, y0, p.z, Math.atan2(-t.x, -t.z));
    const X = W + 0.95;
    const base = o.waterY - 0.8 - y0;
    for (const g of [-1, 1]) {
      const h = (10.4 - base) / 6;
      for (let q = 0; q < 6; q++) k.cyl(g * X, base + q * h, 0, 0.36, h, q % 2 ? VEN.white : tone, m, 6);
      k.cyl(g * X, 10.4, 0, 0.55, 0.3, VEN.gold, m, 6);
      const crest = new THREE.Matrix4().multiplyMatrices(m, placeY(g * X, 11.8, 0.1, g * -0.25));
      giantMask(k, crest, COSTUMES[(i + (g > 0 ? 1 : 3)) % 5], 0.8, trim, tone, true);
      // tentures relevées vers les mâts
      const F = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
      for (const z of [0.12, -0.12]) {
        const n = new THREE.Vector3(0, 0, Math.sign(z)).transformDirection(m);
        const [u, w] = [new THREE.Color(tone), new THREE.Color(trim)];
        k.batch.tri(F(g * (X - 0.3), 9.9, z), F(g * (X - 0.3), 5.4, z), F(g * (W + 0.1), 9.9, z), w, n);
        k.quad(F(g * 11.7, 10.3, z), F(g * 5, 10.3, z), F(g * 5, 9.35, z), F(g * 11.7, 8.6, z), u, n);
        k.quad(F(g * 11.7, 8.6, z * 1.1), F(g * 5, 9.35, z * 1.1), F(g * 5, 9.1, z * 1.1), F(g * 11.7, 8.3, z * 1.1), w, n);
      }
    }
    k.box(0, 9.4, 0, 2 * X, 0.9, 0.2, tone, 0, m);
    k.box(0, 10.3, 0, 2 * X, 0.16, 0.34, VEN.gold, 0, m);
    k.box(0, 9.28, 0, 2 * X, 0.13, 0.34, VEN.gold, 0, m);
    if (sign) {
      ville.skin.panel(m, -4.6, 4.6, 8.7, 10.25, 0.22, sign);
      ville.skin.panel(new THREE.Matrix4().multiplyMatrices(m, placeY(0, 0, 0, PI)), -4.6, 4.6, 8.7, 10.25, 0.22, sign);
    }
    giantMask(k, new THREE.Matrix4().multiplyMatrices(m, placeY(0, kind === 'medecin' ? 12.4 : 12.7, 0.3, 0)), kind, 2.1, tone, trim, true);
    overhead.push({ s, clear: 8.3, kind: 'portique' });
  }

  // Rialto : deux masques géants sur le fronton, bannières le long de l'arche
  {
    const s = sAt(VENISE.rialto[0], VENISE.rialto[1]);
    at(s);
    for (const f of [0, PI]) {
      const m = placeY(p.x, sp.surfaceY(s, 0), p.z, Math.atan2(-t.x, -t.z) + f);
      const kind = f ? 'arlequin' : 'dame';
      giantMask(k, new THREE.Matrix4().multiplyMatrices(m, placeY(0, 13.2, 3.4, 0)), kind, 1.9, ...TONES[kind]);
      for (const g of [-1, 1]) {
        giantMask(k, new THREE.Matrix4().multiplyMatrices(m, placeY(g * 8.6, 12.2, 3.4, 0)), g > 0 ? 'soleil' : 'bauta', 1.1, ...TONES[g > 0 ? 'soleil' : 'bauta']);
        ville.skin.panel(m, g * (W + 2.6) - 1.3, g * (W + 2.6) + 1.3, 1.6, 7, 3.05, g > 0 ? 'arlequin1' : 'arlequin2');
      }
      string(new THREE.Vector3(-W - 2, 11.6, 3.7).applyMatrix4(m), new THREE.Vector3(W + 2, 11.6, 3.7).applyMatrix4(m), 1, 3, 0.8);
    }
  }

  // =====================================================================================
  // Façades : masques géants tournés vers les karts, bannières d'Arlequin en drapeau
  // =====================================================================================
  let facadeMasks = 0;
  {
    const front = ville.maisons
      .filter((h) => h.front && ville.dist(h.x, h.z) < W + 13)
      .map((h) => {
        const [x, z] = [h.x + Math.sin(h.yaw) * (h.d / 2), h.z + Math.cos(h.yaw) * (h.d / 2)];
        return { h, x, z, s: sAt(x, z), lat: sp.lateralOf(x, z) };
      })
      .filter((q) => Math.abs(q.lat) < W + 6)
      .sort((u, w) => u.s - w.s);
    yield;
    const last = { '-1': -99, 1: -99 };
    front.forEach(({ h, x, z, s, lat }, i) => {
      const side = lat > 0 ? 1 : -1;
      at(s);
      const [nx, nz] = [Math.sin(h.yaw), Math.cos(h.yaw)];
      const signage = near(s, o.shortcutS - 20, 36);
      if (h.w > 5 && s - last[side] > 38 && !porticoS.some((q) => near(s, q, 9))) {
        last[side] = s;
        const kind = COSTUMES[(facadeMasks * 3 + (side > 0 ? 1 : 0)) % 5];
        const m = placeY(x + nx * 0.95, Math.min(h.h - 2.9, 8.7), z + nz * 0.95, Math.atan2(nx - t.x * 0.6, nz - t.z * 0.6));
        giantMask(k, m, kind, 1.5, ...TONES[kind]);
        fine.beam(new THREE.Vector3(x - nx * 0.2, 9, z - nz * 0.2), new THREE.Vector3(x + nx * 0.9, 9, z + nz * 0.9), 0.14, WOOD);
        facadeMasks++;
      } else if (i % 2 && Math.abs(lat) > W + 1.7 && !signage) {
        const out = Math.min(0.95, Math.abs(lat) - W - 0.85);
        const m = placeY(x + nx * out, 0, z + nz * out, Math.atan2(-t.x, -t.z));
        const cell = i % 4 === 1 ? 'arlequin1' : 'arlequin2';
        ville.skin.panel(m, -0.72, 0.72, 4.5, 8.3, 0.02, cell);
        ville.skin.panel(new THREE.Matrix4().multiplyMatrices(m, placeY(0, 0, 0, PI)), -0.72, 0.72, 4.5, 8.3, 0.02, cell);
        fine.beam(new THREE.Vector3(x - nx * 0.1, 8.36, z - nz * 0.1), new THREE.Vector3(x + nx * (out + 0.8), 8.36, z + nz * (out + 0.8)), 0.1, VEN.gold);
      }
    });
  }

  // =====================================================================================
  // Étals de masques et de beignets
  // =====================================================================================
  const masques: Masque[] = [];
  let hand = 0;
  const costume = (): Costume => COSTUMES[(hand++ * 2) % 5];
  let stalls = 0;
  const stall = (m: THREE.Matrix4): void => {
    const sweet = stalls++ % 2 === 1;
    const tone = sweet ? 0xe0782e : 0x7a2f8f;
    for (const x of [-1.8, 1.8]) for (const z of [-0.5, 0.75]) fine.box(x, 0, z, 0.1, 2.5, 0.1, WOOD, 0, m);
    stripedAwning(fine, new THREE.Matrix4().multiplyMatrices(m, placeY(0, 0.35, -0.3, 0)), -2.1, 2.1, 2.75, tone);
    ledge(fine, m, -1.9, 1.9, 0, 0.85, 0.1, 0.75, sweet ? 0xf4e4c4 : 0x5a2a4a);
    ville.skin.panel(m, -1.75, 1.75, 3.12, 3.7, 0.1, sweet ? 'ensFrittelle' : 'ensMaschere');
    fine.box(0, 3.1, 0, 3.6, 0.64, 0.08, WOOD, 0, m);
    if (sweet) {
      // pyramides de beignets sucrés, marmite
      for (const x of [-1.35, -0.35]) for (const [dx, y, dz] of [[-0.2, 0, 0.1], [0.2, 0, 0.1], [0, 0, -0.18], [0, 0.26, 0]] as const) fine.prim('cone4', x + dx, 1.02 + y, 0.4 + dz, 0.23, 0.32, 0.23, y ? 0xfff2d8 : 0xd98a3a, 0.6, m);
      fine.cyl(1, 0.85, 0.42, 0.42, 0.42, 0x3a3a42, m, 6);
      fine.cyl(1, 1.24, 0.42, 0.36, 0.05, 0xf2b84a, m, 6);
    } else {
      fine.face(0, 0.9, -0.42, 3.5, 1.75, 0x3b2238, 0, m);
      const kind = COSTUMES[(stalls >> 1) % 5];
      giantMask(fine, new THREE.Matrix4().multiplyMatrices(m, placeY(0, 1.75, -0.38, 0)), kind, 0.52, ...TONES[kind]);
      for (const x of [-1.25, 1.25]) for (const y of [1.45, 2.15]) fine.prim('cone4', x, y, -0.3, 0.3, 0.5, 0.18, FESTA_COLORS[Math.round(x + y * 3) % 8], 0.8, m, PI);
      for (const x of [-1.4, -0.7, 0, 0.7, 1.4]) fine.prim('cone4', x, 0.98, 0.45, 0.2, 0.26, 0.24, FESTA_COLORS[Math.round(x / 0.7 + 2)], 0.8, m);
    }
    const v = new THREE.Vector3();
    const yaw = Math.atan2(m.elements[8], m.elements[10]);
    for (const [x, z, turn] of [[0.5, -0.05, 0], [-0.7, 1.65, PI], [0.9, 1.75, PI - 0.4]] as const) {
      v.set(x, 0, z).applyMatrix4(m);
      if (ville.dist(v.x, v.z) > W + 0.9) masques.push({ costume: costume(), x: v.x, y: 0, z: v.z, yaw: yaw + turn, dance: 'salut' });
    }
  };
  for (const [x, z, yaw] of PIAZZA_STALLS) stall(placeY(x, 0, z, yaw));
  for (const x of [228, 296, 360, 402]) stall(ville.frame(sAt(x, VENISE.rivaZ), -(W + 1.75)));
  stall(placeY(VENISE.campiello[0] - 4.5, 0, VENISE.campiello[1] - 12.5, 0.2));
  stall(ville.frame(sAt(-113, -148), W + 1.4));

  // =====================================================================================
  // Bal : couples qui valsent des deux côtés de la grille et devant l'orchestre
  // =====================================================================================
  let dancers = 0;
  const couple = (x: number, z: number, range: number): void => {
    if (ville.dist(x, z) < W + range + 1.6) return;
    const phase = rand();
    for (const [i, role] of ([1, -1] as const).entries()) masques.push({ costume: i ? 'dame' : pick(['bauta', 'soleil', 'arlequin', 'medecin'] as const), x, y: 0, z, yaw: 0, dance: 'valse', range, phase, role });
    dancers += 2;
  };
  for (let x = -44; x < 46; x += 6.8) for (const g of [-1, 1]) if (g > 0 || Math.abs(x + 6) > 4.5) couple(x + rand(), g * 15.5, 0.55);
  for (const [x, z] of [[66.5, -14], [73, -17], [78, -12.5], [82, -7], [95, -3.6], [100, 2.5]] as const) couple(x, z, 0.7);
  // piazzetta, entre le palais et la chaussée
  for (let i = 0; i < 9; i++) masques.push({ costume: costume(), x: 99.2 + (i % 2) * 0.9, y: 0, z: 26 + i * 2.1, yaw: -PI / 2 + rand() - 0.5, dance: i % 3 ? 'fete' : 'salut' });

  // --- Orchestre baroque : estrade à jupe dorée, grand soleil, cinq musiciens à perruque
  const clock = createClock();
  {
    const m = placeY(STAGE.x, 0, STAGE.z, STAGE.yaw);
    const H = 1.1;
    k.box(0, 0, 0, 10, H, 5, 0x7a1f3a, 0, m);
    k.box(0, H - 0.06, 0, 10.2, 0.12, 5.2, VEN.gold, 0, m);
    for (let i = 0; i < 6; i++) k.prim('circle', -4.17 + i * 1.67, H - 0.1, 2.53, 0.8, 0.62, 1, i % 2 ? 0xfff0cc : 0x2f6f8f, 0, m);
    for (const x of [-4.8, 4.8]) {
      for (let q = 0; q < 6; q++) k.cyl(x, H + q, -2.2, 0.16, 1, q % 2 ? VEN.white : 0xa81f38, m, 6);
      k.prim('cone4', x, H + 6.3, -2.2, 0.3, 0.7, 0.3, VEN.gold, 0, m);
    }
    k.box(0, H + 0.4, -2.3, 9.4, 3.9, 0.12, 0x5a2a6a, 0, m);
    for (let i = 0; i < 6; i++) k.face(-3.9 + i * 1.56, H + 0.4, -2.22, 0.78, 3.9, 0x8a1f3a, 0, m);
    ville.skin.panel(m, -3.9, 3.9, H + 4.4, H + 5.7, -2.2, 'ensBallo');
    k.box(0, H + 4.35, -2.3, 8, 1.4, 0.14, WOOD, 0, m);
    giantMask(k, new THREE.Matrix4().multiplyMatrices(m, placeY(0, H + 8, -2.3, 0)), 'soleil', 2, ...TONES.soleil, true);
    const list: FigureSpec[] = [];
    const v = new THREE.Vector3();
    const VIOLIN = 0xa4561f;
    const seat = (x: number, z: number, yaw: number, pose: Pose, cloth: number): THREE.Matrix4 => {
      v.set(x, H, z).applyMatrix4(m);
      list.push({ pose, look: { ...randomLook(rand), cloth, pants: 0xf3ead4, hair: 0xf8f4ea, scale: 1.2 }, x: v.x, y: v.y, z: v.z, yaw: STAGE.yaw + yaw, phase: rand() * 0.15 });
      return new THREE.Matrix4().multiplyMatrices(m, placeY(x, H, z, yaw)).scale(new THREE.Vector3(1.2, 1.2, 1.2));
    };
    for (const [x, z, yaw, cloth] of [[-3.6, 0.6, 0.35, 0x2f6fa8], [-2.1, 0, 0.2, 0xa81f38]] as const) {
      const f = seat(x, z, yaw, 'violin', cloth);
      fine.box(0.18, 1.44, 0.3, 0.2, 0.08, 0.42, VIOLIN, 0.12, f);
      fine.box(0.2, 1.46, 0.62, 0.05, 0.05, 0.34, 0x3a2216, 0.12, f);
    }
    {
      const f = seat(1.9, 0.4, -0.2, 'cello', 0x3f7a4a);
      fine.box(0.06, 0.25, 0.48, 0.52, 0.8, 0.2, VIOLIN, 0, f);
      fine.box(0.06, 1.05, 0.46, 0.07, 0.62, 0.07, 0x3a2216, 0, f);
      const g = seat(3.7, 0.7, -0.4, 'wind', 0xd8a02e);
      fine.box(-0.24, 1.47, 0.27, 0.72, 0.05, 0.05, 0xe8dcc0, 0, g);
    }
    seat(0, 1.5, PI, 'conductor', 0x7a3fa0);
    // clavecin
    fine.box(0, H + 0.75, -1.2, 2.2, 0.3, 1, 0x2f7f6a, 0, m);
    fine.box(0, H + 1.05, -1.7, 2.2, 1, 0.08, VEN.gold, 0, m);
    for (const x of [-0.95, 0.95]) for (const z of [-1.6, -0.8]) fine.box(x, H, z, 0.1, 0.75, 0.1, VEN.gold, 0, m);
    const band = new FigureKit(clock).build('venise:carnaval:orchestre', list, 'stick');
    band.mesh.userData.bankAware = true;
    track.decor.add(band.mesh);
    track.orchestra = { name: 'L\u2019Orchestre des Perruques', position: new THREE.Vector3(STAGE.x, H + 1.4, STAGE.z), facing: new THREE.Vector3(-1, 0, 0), radius: 14, playsTheme: true };
  }

  // =====================================================================================
  // Foule : chaque passant de Venise a mis un masque
  // =====================================================================================
  const crowdClock = createClock();
  const blocked = (x: number, z: number): boolean =>
    (Math.abs(x - STAGE.x) < 3.6 && Math.abs(z - STAGE.z) < 6.2) || PIAZZA_STALLS.some(([sx, sz]) => Math.abs(sx - x) < 2.5 && Math.abs(sz - z) < 1.6) || (Math.abs(z) > 13.2 && Math.abs(z) < 17.8 && x > -48 && x < 48);
  for (const crowd of Object.values(ville.crowds))
    for (const q of crowd.people) {
      if (blocked(q.x, q.z) || ville.dist(q.x, q.z) < W + 1) continue;
      const dance: Dance = q.mode === 'walk' ? 'marche' : q.mode === 'cheer' ? 'fete' : 'salut';
      masques.push({ costume: costume(), x: q.x, y: q.y, z: q.z, yaw: q.yaw, dance, range: Math.min(2, q.look.range ?? 1.5) });
    }
  {
    // tronçons : cinq silhouettes sur la place, deux par tronçon ailleurs (elles changent d'un tronçon à l'autre)
    const CHUNK = 115;
    const kit = new MasqueKit(crowdClock, rand);
    const chunks = new Map<string, Masque[]>();
    for (const f of masques) {
      const s = sAt(f.x, f.z);
      const plaza = f.x > -62 && f.x < 104 && Math.abs(f.z) < 24;
      let key = plaza ? (f.x < 22 ? 'place0' : 'place1') : '';
      if (!plaza) {
        const i = Math.floor(s / CHUNK);
        key = `${i}`;
        if (f.dance !== 'valse') f.costume = COSTUMES[(i * 2 + (COSTUMES.indexOf(f.costume) % 2)) % 5];
      }
      const list = chunks.get(key);
      if (list) list.push(f);
      else chunks.set(key, [f]);
    }
    for (const [key, list] of chunks) track.decor.add(...kit.build(`venise:carnaval:foule:${key}`, list, key.startsWith('place')));
  }

  // =====================================================================================
  // Confettis : tapis, tas de la chaussée, air
  // =====================================================================================
  const carpet = new PropKit();
  const clean = (s: number): boolean => (s > gap0 - 12 && s < gap1 + 4) || (s > o.s.ford[0] - 6 && s < o.s.ford[1] + 6) || track.resolvedRamps.some((q) => near(s, q.s0, q.length + 2));
  const flake = (s: number, lat: number, size: number, long: number): void => {
    at(s);
    const turn = rand() * PI;
    const P = (v: THREE.Vector3, u: number, w: number): THREE.Vector3 => {
      const [x, y] = [Math.cos(turn) * u - Math.sin(turn) * w, Math.sin(turn) * u + Math.cos(turn) * w];
      return v.set(p.x + t.x * x + r.x * (lat + y), sp.surfaceY(wrap(s + x), lat + y) + 0.045, p.z + t.z * x + r.z * (lat + y));
    };
    tint.setHex(long ? pick([0xff4f5e, 0xffc928, 0x35b0f0]) : pick(FESTA_COLORS));
    if (long) {
      // serpentin au sol, en zigzag
      for (let i = 0; i < 3; i++) carpet.quad(P(a, i * long, (i % 2) * 0.35), P(b, (i + 1) * long, ((i + 1) % 2) * 0.35), P(c, (i + 1) * long, ((i + 1) % 2) * 0.35 + 0.1), P(d, i * long, (i % 2) * 0.35 + 0.1), tint, UP);
    } else carpet.batch.tri(P(a, -size, -size * 0.6), P(b, size, -size * 0.6), P(c, 0, size), tint, UP);
  };
  const litter = (s0: number, s1: number, per: number): void => {
    for (let i = 0; i < (s1 - s0) * per; i++) {
      const s = wrap(s0 + rand() * (s1 - s0));
      const long = i % 26 === 0 ? 0.4 + rand() * 0.25 : 0;
      if (clean(s)) continue;
      const edge = rand() < 0.68;
      flake(s, edge ? (rand() < 0.5 ? -1 : 1) * (W - 0.45 - rand() * rand() * 4.6) : (rand() - 0.5) * 2 * R, 0.09 + rand() * 0.08, long);
    }
  };
  litter(-60, sAt(85, 44), 4.2);
  yield;
  litter(sAt(85, 44), L - 60, 2.4);
  // couronne autour de chaque tas : on les voit de plus loin
  for (const h of CARNAVAL_HEAPS) for (let i = 0; i < 32; i++) {
    const [u, w] = [rand() * 6.3, 0.9 + rand() * 0.75];
    flake(h.s + Math.cos(u) * w * 2.2, h.lat + Math.sin(u) * w * 1.4, 0.1 + rand() * 0.09, 0);
  }

  const heaps = new RoadHeaps(sp, CARNAVAL_HEAPS, mulberry32(77), {
    name: 'venise:carnaval:tas', pieces: 90, geometry: paperGeometry, colors: FESTA_COLORS, size: 0.5, double: true,
    halfLength: T.CARNAVAL_HEAP_HALF_LENGTH, halfWidth: T.CARNAVAL_HEAP_HALF_WIDTH, reformDelay: T.CARNAVAL_HEAP_REFORM_DELAY,
  });
  installRoadHeaps(track, heaps, T.CARNAVAL_HEAP_GRIP);
  const confetti = new FestaConfetti();

  // =====================================================================================
  // Maillages et mise à jour
  // =====================================================================================
  const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  yield;
  lampMat.name = 'lanternes';
  for (const [kit, name, mat, cell] of [[glow, 'venise:carnaval:lanternes', lampMat, 36], [carpet, 'venise:carnaval:confettis:tapis', track.materials.structure, 24]] as const) {
    const mesh = new THREE.Mesh(kit.build(), mat);
    mesh.name = name;
    mesh.userData.bankAware = true;
    track.decor.add(mesh);
    const twins = cullByRange(mesh, cell, true).slice(1);
    compactMesh(mesh, ...twins);
  }
  yield;
  track.decor.add(heaps.mesh, confetti.mesh);

  let prefAt = -1;
  track.addUpdater((_dt, time) => {
    confetti.tick(time);
    crowdClock.uT.value = time;
    clock.uT.value = time;
    if (time < prefAt && time > prefAt - 2) return;
    prefAt = time + 1;
    confetti.calm = reducedMotionActive();
    crowdClock.uCalm.value = clock.uCalm.value = confetti.calm ? 0.35 : 1;
  });
  track.updateShow = (_time, leadLaps, laps) => void (confetti.release = releaseAt(leadLaps, laps));
  const floor = (q: THREE.Vector3): number => {
    const pr = sp.project(q);
    const s = pr.t * L;
    return Math.abs(pr.lateral) > W || clean(s) ? NaN : sp.surfaceY(s, pr.lateral);
  };
  track.updateCrowd = (time, karts, n) => {
    heaps.update(time, karts, n, confetti.calm ? 0.5 : 1);
    confetti.kick(time, karts, n, floor);
  };
  return { heaps, confetti, people: masques.length, dancers, lanterns, overhead, facadeMasks, stalls };
}

/** Rond de papier plié en deux (longueur 1 selon z). */
function paperGeometry(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const y = 0.12;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.34, 0, -0.3, 0, y, 0.42, 0, y, -0.42, 0, y, 0.42, 0.34, 0, 0.3, 0, y, -0.42], 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1, 0.82, 0.82, 0.82, 0.82, 0.82, 0.82, 0.82, 0.82, 0.82], 3));
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------------------
// Bateaux
// ---------------------------------------------------------------------------

const BLOOMS = [0xff5a7a, 0xffd35a, 0xffffff, 0xc86bff, 0xff8a3a] as const;

/** Fleurs le long du bordé et fanal de proue ; `rich` : bateau qui navigue, avec deux passagers masqués. */
export function flowerBoat(k: PropKit, m: THREE.Matrix4, rich: boolean, seed: number): void {
  for (let i = 0; i < (rich ? 5 : 3); i++)
    for (const g of [-1, 1]) {
      const z = rich ? -2.6 + i * 1.3 : -1.9 + i * 1.9;
      const w = 0.76 - Math.max(0, z - 1.6) * 0.13;
      if (rich) k.prim('cone4', g * (w - 0.3), 0.66, z, 0.22, 0.36, 0.42, BLOOMS[(i * 2 + seed + (g > 0 ? 1 : 0)) % 5], 0.7, m);
      else ledge(k, m, g * w - 0.18, g * w + 0.18, 0.46, 0.74, z - 0.45, z + 0.45, BLOOMS[(i + seed + (g > 0 ? 1 : 0)) % 5]);
    }
  k.box(0, 0.7, 3.5, 0.07, rich ? 1.9 : 1.3, 0.07, VEN.gold, 0, m);
  const y = rich ? 2.55 : 1.95;
  k.prim('cone4', 0, y + 0.32, 3.5, 0.34, 0.36, 0.34, GLOW[seed % GLOW.length], 0, m);
  k.prim('cone4', 0, y - 0.04, 3.5, 0.34, 0.36, 0.34, GLOW[seed % GLOW.length], 0, m, PI);
  if (!rich) return;
  for (const [x, z, cape, dame] of [[-0.2, 0.5, 0xa81f38, false], [0.24, 1.7, 0x2f6fa8, true]] as const) {
    k.prim('cone4', x, 1.05, z, 0.52, 1.3, 0.42, cape, 0, m);
    k.box(x, 1.55, z, 0.28, 0.34, 0.26, 0xfffaf0, 0, m);
    k.face(x, 1.68, z + 0.135, 0.22, 0.07, VEN.black, 0, m);
    if (dame) k.prim('cone4', x, 1.98, z - 0.05, 0.42, 0.62, 0.16, 0xffd35a, 0, m, PI);
    else k.prim('cone4', x, 1.98, z, 0.46, 0.22, 0.4, VEN.black, 0, m, PI);
  }
}

/** Barque de parade : coque pourpre et or, grand masque à la poupe, arceaux de lanternes, quatre rameurs. */
export function paradeBarge(k: PropKit, m: THREE.Matrix4): void {
  k.box(0, -0.5, -0.3, 2.3, 1.15, 7.4, 0x7a2f8f, 0, m);
  k.prim('box', 0, 0.35, 3.9, 1.5, 0.8, 1.6, 0x7a2f8f, 0, m, -0.45);
  k.box(0, 0.6, -0.3, 2.45, 0.14, 7.5, VEN.gold, 0, m);
  for (let i = 0; i < 5; i++) for (const g of [-1, 1]) k.prim('cone4', g * 1.18, 0.85, -3.2 + i * 1.5, 0.28, 0.36, 0.34, BLOOMS[(i + (g > 0 ? 2 : 0)) % 5], 0.6, m);
  for (const f of [0, PI]) giantMask(k, new THREE.Matrix4().multiplyMatrices(m, placeY(0, 2.2, f ? -3.7 : -3.4, f)), f ? 'arlequin' : 'soleil', 0.8, ...TONES[f ? 'arlequin' : 'soleil']);
  for (const z of [-1.9, 2.2]) {
    for (const g of [-1, 1]) k.box(g * 1.05, 0.7, z, 0.1, 2.1, 0.1, VEN.gold, 0, m);
    k.box(0, 2.8, z, 2.3, 0.1, 0.1, VEN.gold, 0, m);
    for (const [i, x] of [-0.7, 0, 0.7].entries()) {
      k.prim('cone4', x, 2.5, z, 0.26, 0.5, 0.26, GLOW[i], 0, m);
    }
  }
  for (const [i, z] of [-0.9, 0.2, 1.2].entries()) {
    const x = i % 2 ? 0.45 : -0.45;
    k.prim('cone4', x, 1.35, z, 0.5, 1.4, 0.4, [0xa81f38, 0x2f8f7a, 0xe0782e][i], 0, m);
    k.box(x, 1.9, z, 0.3, 0.36, 0.28, 0xfffaf0, 0, m);
    k.face(x, 2.04, z + 0.145, 0.24, 0.07, VEN.black, 0, m);
    k.prim('cone4', x, 2.36, z, 0.46, 0.24, 0.4, VEN.black, 0, m, PI);
    k.beam(new THREE.Vector3(x, 1.4, z + 0.3).applyMatrix4(m), new THREE.Vector3(Math.sign(x) * 1.35, -0.5, z - 0.9).applyMatrix4(m), 0.09, VEN.woodLight);
  }
}
