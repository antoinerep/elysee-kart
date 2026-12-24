/**
 * Londres, couronnement — les trois théières géantes : à intervalles réguliers, l'une d'elles se penche, siffle, puis verse un
 * filet de thé sur le côté gauche de la route. La flaque glisse un peu, puis sèche.
 *
 * Tout est une fonction du temps de course (`teaPhase`) : même flaque au même instant chez l'hôte, les invités et au ralenti,
 * sans message réseau. Une soucoupe peinte sur la chaussée montre l'endroit en permanence.
 */
import * as THREE from 'three';
import type { GroundHit } from '../../../core/types';
import * as T from '../../../physics/tuning';
import type { BuiltTrack } from '../../TrackBuilder';
import { LON, PropKit, lowDome, placeY, type DirectBatch } from './kit';

/** Abscisse (m) et retard (s) de chaque théière : à gauche, loin de la ligne des bots, des boîtes, pads et pièces. */
export const TEAPOTS: ReadonlyArray<{ s: number; delay: number }> = [{ s: 48, delay: 0 }, { s: 728, delay: 4 }, { s: 1532, delay: 8 }];
/** Latéral (m) de la flaque et de l'axe des théières (au-delà du mur), hauteur du socle, échelle. */
export const TEA_LATERAL = -5.2;
const POT = { out: 2.2, y: 5.2, scale: 0.75 } as const;
/** Bec : distance à l'axe et hauteur au-dessus du socle une fois la théière penchée (m). */
const TILT = 0.62;
const LAND = 0.35;

export interface TeaPhase {
  /** 0 droite, 1 penchée. */
  tilt: number;
  /** Filet : 0 coupé, 1 jusqu'à la route. */
  stream: number;
  /** Taille de la flaque, 0 à 1. */
  puddle: number;
  /** Sifflet : 0 à 1 pendant l'annonce. */
  warn: number;
}

const smooth = (a: number, b: number, v: number): number => {
  const u = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/** État de la théière `i` au temps de course `time` (s). Fonction pure ; écrit dans `out`. */
export function teaPhase(i: number, time: number, out: TeaPhase): TeaPhase {
  const c = Math.max(0, time - TEAPOTS[i].delay) % T.CORONATION_TEA_CYCLE;
  const pour = T.CORONATION_TEA_CYCLE - T.CORONATION_TEA_DRY - T.CORONATION_TEA_POUR;
  const warn = pour - T.CORONATION_TEA_WARNING;
  const stop = pour + T.CORONATION_TEA_POUR;
  out.warn = c > warn && c < stop ? smooth(warn, warn + 0.3, c) : 0;
  out.tilt = smooth(warn, pour, c) * (1 - smooth(stop, stop + 0.8, c));
  out.stream = c < pour || c > stop + 0.15 ? 0 : Math.min(1, (c - pour) / LAND) * (1 - smooth(stop, stop + 0.15, c));
  out.puddle = smooth(pour + LAND, pour + LAND + 0.5, c) * (1 - smooth(stop, T.CORONATION_TEA_CYCLE, c));
  return out;
}

/** Théière de porcelaine à liseré bleu et or, bec vers +z. Base y = 0, rayon ≈ 2. */
function potGeometry(): THREE.BufferGeometry {
  const k = new PropKit();
  const W = 0xfaf8f0;
  const B = 0x2f5ea8;
  k.cyl(0, 0, 0, 1.3, 0.3, 0xf4bb35);
  k.dome(0, 1.6, 0, 2.1, 1.6, W);
  k.prim('dome', 0, 1.6, 0, 2.1, 1.4, 2.1, W, 0, undefined, Math.PI);
  k.cyl(0, 1.42, 0, 2.32, 0.36, B);
  k.cyl(0, 1.78, 0, 2.29, 0.1, 0xf4bb35);
  k.cyl(0, 2.95, 0, 0.95, 0.2, 0xf4bb35);
  k.dome(0, 3.1, 0, 0.85, 0.45, B);
  lowDome(k, 0, 3.7, 0, 0.28, 0.28, 0xc8202c, undefined, true);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    for (let q = 0; q < 5; q++) {
      const b = (q / 5) * Math.PI * 2;
      lowDome(k, Math.sin(a) * 1.8 + Math.cos(a) * Math.cos(b) * 0.2, 2.3 + Math.sin(b) * 0.2, Math.cos(a) * 1.8 - Math.sin(a) * Math.cos(b) * 0.2, 0.15, 0.13, q % 2 ? 0xe8588a : 0xf08ab0, undefined, true);
    }
  }
  k.beam(new THREE.Vector3(0, 1.1, 1.7), new THREE.Vector3(0, 2, 2.7), 0.42, W, true);
  k.beam(new THREE.Vector3(0, 1.9, 2.65), new THREE.Vector3(0, 2.9, 3.1), 0.3, W, true);
  k.prim('cyl6', 0, 2.95, 3.12, 0.36, 0.14, 0.36, 0xf4bb35, 0, undefined, 0.42);
  k.prim('torus', 0, 1.8, -2.15, 1, 1, 2.4, W, Math.PI / 2);
  return k.build();
}
const SPOUT = new THREE.Vector3(0, 3, 3.14);

/** Filet en cloche, de l'origine à (0, −h, d), et vapeur de l'autre lot. */
function streamGeometry(d: number, h: number): THREE.BufferGeometry {
  const k = new PropKit();
  const n = 8;
  const at = (i: number): THREE.Vector3 => {
    const u = i / n;
    return new THREE.Vector3(0, -h * (0.12 * u + 0.88 * u * u), d * u);
  };
  for (let i = 0; i < n; i++) {
    k.beam(at(i), at(i + 1), 0.24 + (i / n) * 0.14, i % 2 ? 0xb8641f : 0xc97a2c, true);
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    k.prim('cone4', Math.sin(a) * 0.7, -h + 0.25, d + Math.cos(a) * 0.7, 0.14, 0.6, 0.14, 0xe0a050, 0, undefined, Math.cos(a) * 0.5, -Math.sin(a) * 0.5);
  }
  return k.build();
}

/** Flaque unité (demi-axes 1 × 1), bord ambré, reflet clair. */
function puddleGeometry(): THREE.BufferGeometry {
  const k = new PropKit();
  const UP = new THREE.Vector3(0, 1, 0);
  const n = 18;
  const rim = (i: number, r: number, y: number): THREE.Vector3 => {
    const a = (i / n) * Math.PI * 2;
    const b = r * (0.95 + 0.05 * Math.sin(a * 5));
    return new THREE.Vector3(Math.sin(a) * b, y, Math.cos(a) * b);
  };
  const [edge, deep, shine] = [0xd98f3a, 0xa8551c, 0xf2c078].map((c) => new THREE.Color(c));
  for (let i = 0; i < n; i++) {
    k.quad(rim(i, 1, 0), rim(i + 1, 1, 0), rim(i + 1, 0.86, 0.02), rim(i, 0.86, 0.02), edge, UP);
    k.batch.tri(rim(i, 0.86, 0.02), rim(i + 1, 0.86, 0.02), new THREE.Vector3(0, 0.02, 0), deep, UP);
  }
  for (const [x, z, w, l] of [[-0.35, 0.3, 0.1, 0.32], [0.3, -0.25, 0.07, 0.24], [0.05, 0.55, 0.05, 0.16]])
    k.quad(new THREE.Vector3(x - w, 0.03, z), new THREE.Vector3(x, 0.03, z + l), new THREE.Vector3(x + w, 0.03, z), new THREE.Vector3(x, 0.03, z - l), shine, UP);
  return k.build();
}

/** Bouffées de vapeur au-dessus du bec, pendant l'annonce. */
function steamGeometry(): THREE.BufferGeometry {
  const k = new PropKit();
  for (const [x, y, z, r] of [[0, 0.5, 0.1, 0.4], [0.35, 1.2, 0.2, 0.55], [-0.3, 1.9, -0.1, 0.7], [0.2, 2.8, 0.1, 0.85]]) lowDome(k, x, y, z, r, r, 0xffffff, undefined, true);
  return k.build();
}

export interface TeaTime {
  pots: THREE.InstancedMesh;
  streams: THREE.InstancedMesh;
  puddles: THREE.InstancedMesh;
  steam: THREE.InstancedMesh;
  centers: ReadonlyArray<{ x: number; y: number; z: number; tx: number; tz: number }>;
  /** (x, z) est-il dans le thé à cet instant ? */
  contains(x: number, z: number): boolean;
  /** Position du thé pour la physique (temps de course). */
  step(raceTime: number): void;
  /** Image. */
  show(raceTime: number, calm: boolean): void;
}

/** Socle et soucoupe peinte dans les lots fixes, puis filets, flaques et effet sur la conduite. */
export function installTea(track: BuiltTrack, k: PropKit, ground: DirectBatch): TeaTime {
  const sp = track.spline;
  const W = track.wallHalfWidth;
  const N = TEAPOTS.length;
  const A = T.CORONATION_TEA_HALF_LENGTH;
  const B = T.CORONATION_TEA_HALF_WIDTH;
  const [p, t, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const material = track.materials.structure;
  const potBase: THREE.Matrix4[] = [];
  const centers = TEAPOTS.map(({ s }) => {
    sp.frameAt(s, p, t, r);
    const c = { x: p.x + r.x * TEA_LATERAL, y: sp.surfaceY(s, TEA_LATERAL), z: p.z + r.z * TEA_LATERAL, tx: t.x, tz: t.z };
    const lat = -(W + POT.out);
    const yaw = Math.atan2(r.x, r.z); // +z vers la route
    const m = placeY(p.x + r.x * lat, -0.1, p.z + r.z * lat, yaw);
    // socle : grosse boîte à thé rayée
    k.cyl(0, 0, 0, 1.55, 0.4, 0xf4bb35, m);
    for (let i = 0; i < 4; i++) k.cyl(0, 0.4 + i * 1.15, 0, 1.35, 1.15, i % 2 ? LON.white : 0xc8202c, m);
    k.cyl(0, 5, 0, 1.55, 0.3, 0xf4bb35, m);
    potBase.push(m.clone().multiply(new THREE.Matrix4().makeTranslation(0, POT.y + 0.1, 0)));
    // soucoupe peinte
    const n = 28;
    const at = (i: number, f: number): THREE.Vector3 => {
      const a = (i / n) * Math.PI * 2;
      const [al, la] = [Math.cos(a) * A * f, TEA_LATERAL + Math.sin(a) * B * f];
      return new THREE.Vector3(p.x + t.x * al + r.x * la, sp.surfaceY(s + al, la) + 0.035, p.z + t.z * al + r.z * la);
    };
    const UP = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) {
      ground.quad(at(i, 1.2), at(i + 1, 1.2), at(i + 1, 1.1), at(i, 1.1), new THREE.Color(0x2f5ea8), UP);
      ground.quad(at(i, 1.1), at(i + 1, 1.1), at(i + 1, 0.98), at(i, 0.98), new THREE.Color(LON.white), UP);
      if (i % 2) ground.quad(at(i, 0.9), at(i + 1, 0.9), at(i + 1, 0.8), at(i, 0.8), new THREE.Color(0x2f5ea8), UP);
    }
    return c;
  });

  // bec, théière penchée (rotation autour de la base avant)
  const pivot = new THREE.Vector3(0, 0.3, 0.9);
  const lean = (a: number, out: THREE.Matrix4): THREE.Matrix4 =>
    out.makeTranslation(pivot.x, pivot.y, pivot.z).multiply(_a.makeRotationX(a)).multiply(_a.makeTranslation(-pivot.x, -pivot.y, -pivot.z));
  const _a = new THREE.Matrix4();
  const _b = new THREE.Matrix4();
  const _s = new THREE.Matrix4();
  const potS = new THREE.Matrix4().makeScale(POT.scale, POT.scale, POT.scale);
  const tip = SPOUT.clone().applyMatrix4(lean(TILT, _b)).multiplyScalar(POT.scale);
  const reach = W + POT.out + TEA_LATERAL - tip.z;
  const drop = POT.y + tip.y;

  const inst = (name: string, g: THREE.BufferGeometry): THREE.InstancedMesh => {
    const m = new THREE.InstancedMesh(g, material, N);
    m.name = `londres:couronnement:the:${name}`;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.userData.bankAware = true;
    return m;
  };
  const pots = inst('pots', potGeometry());
  pots.castShadow = true;
  const streams = inst('filets', streamGeometry(reach, drop));
  const puddles = inst('flaques', puddleGeometry());
  const steam = inst('vapeur', steamGeometry());

  const state: TeaPhase = { tilt: 0, stream: 0, puddle: 0, warn: 0 };
  const show = (time: number, calm: boolean): void => {
    for (let i = 0; i < N; i++) {
      teaPhase(i, time, state);
      const shiver = state.warn > 0 && state.stream === 0 && !calm ? Math.sin(time * 34) * 0.025 * state.warn : 0;
      lean(state.tilt * TILT + shiver, _b);
      pots.setMatrixAt(i, _s.multiplyMatrices(potBase[i], potS).multiply(_b));
      const f = state.stream;
      _b.makeScale(f, f, f).setPosition(tip);
      streams.setMatrixAt(i, _s.multiplyMatrices(potBase[i], _b));
      const v = state.warn * (calm ? 0.8 : 0.8 + 0.2 * Math.sin(time * 9));
      _b.makeScale(v, v, v).setPosition(tip.x, tip.y + 0.1, tip.z);
      steam.setMatrixAt(i, _s.multiplyMatrices(potBase[i], _b));
      const c = centers[i];
      const [w, l] = [B * state.puddle, A * state.puddle];
      // x local : latéral ; z local : le long de la piste
      _s.set(c.tz * w, 0, c.tx * l, c.x, 0, 1, 0, c.y + 0.06, -c.tx * w, 0, c.tz * l, c.z, 0, 0, 0, 1);
      puddles.setMatrixAt(i, _s);
    }
    for (let i = 0; i < all.length; i++) all[i].instanceMatrix.needsUpdate = true;
  };
  const all = [pots, streams, puddles, steam];
  // sphère englobante prise en plein versement, valable tout le temps
  show(T.CORONATION_TEA_CYCLE - T.CORONATION_TEA_DRY - 0.5, true);
  const box = new THREE.Box3();
  for (const c of centers) box.expandByPoint(new THREE.Vector3(c.x, 0, c.z));
  for (const m of all) {
    m.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    m.boundingSphere.radius += 24;
  }
  show(0, true);
  track.decor.add(...all);

  const size = new Float64Array(N);
  let on = true;
  const contains = (x: number, z: number): boolean => {
    if (!on) return false;
    for (let i = 0; i < N; i++) {
      if (size[i] < 0.05) continue;
      const c = centers[i];
      const [dx, dz] = [x - c.x, z - c.z];
      if (dx * dx + dz * dz > A * A) continue;
      const al = (dx * c.tx + dz * c.tz) / (A * size[i]);
      const la = (dz * c.tx - dx * c.tz) / (B * size[i]);
      if (al * al + la * la <= 1) return true;
    }
    return false;
  };
  const step = (time: number): void => {
    for (let i = 0; i < N; i++) size[i] = teaPhase(i, time, state).puddle;
  };
  const base = track.sampleGround.bind(track);
  track.sampleGround = (x: number, z: number): GroundHit | null => {
    const hit = base(x, z);
    if (hit && hit.surface === 'road' && contains(x, z)) {
      hit.surface = 'water';
      hit.grip = T.CORONATION_TEA_GRIP;
      hit.speedMult = T.CORONATION_TEA_SPEED;
    }
    return hit;
  };
  track.stepObstacles = step;
  track.setRoadHazards = (enabled) => {
    on = enabled;
    size.fill(0); // nouvelle course : tout est sec
    streams.visible = puddles.visible = steam.visible = enabled;
  };
  return { pots, streams, puddles, steam, centers, contains, step, show };
}
