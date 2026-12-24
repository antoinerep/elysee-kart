/**
 * La Chambre, variante « Nuit de Noël » (DESIGN §7.0.0 sexies) : la pièce la nuit, neige derrière la vitre, sapin géant et
 * son petit train, cadeaux, guirlandes au-dessus de la route, chaussettes, goûter du bureau, flocons brillants au dernier tour.
 *
 * Tracé, vol, raccourci et éléments de jeu sont ceux de La Chambre ; six cadeaux sur la chaussée sont le seul effet sur la
 * course : choc amorti des chars de Monistrol (`SoftObstacle`), jamais de tête-à-queue. Le décor fixe est versé dans les lots
 * de la chambre. Noms reconnus par le mode Fluide (`render/FluidDecor.ts`). Décor identique pour tous en ligne.
 */
import * as THREE from 'three';
import type { SoftObstacle, TrackEnvironment } from '../../../core/types';
import * as T from '../../../physics/tuning';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import { createToonMaterial, mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { compactMesh } from '../common/compact';
import { PropKit, V, placeY } from './kit';
import { BED, BED_Y, DESK, DESK_Y, DRAWER, ROOM_H } from './layout';
import { NoelFx, partyAt, type Bulb } from './noelFx';
import { CANE, NO, TREE, caneGeometry, giftPaper, giftRibbon, railway, santa, snack, snowman, star, stocking, trainGeometry, tree, treeRadius, treeTiers } from './noelToys';
import { pencil } from './toys';

/** Hauteur minimale (m) des guirlandes au-dessus de la route. */
export const NOEL_OVER_ROAD = 8.1;
/** Nuit bleue ; la chaussée garde sa clarté. */
export const NOEL_ENVIRONMENT: TrackEnvironment = {
  skyColor: 0x18234f, fogColor: 0x26346a, fogNear: 240, fogFar: 1000,
  light: { sunColor: 0xb4c6ff, sunIntensity: 1.35, hemiSky: 0x93a4ea, hemiGround: 0xb88a68, hemiIntensity: 1.3 },
};

/** Sapin et voie du petit train (centre commun). */
export const NOEL_TREE = { x: -40, z: 126 } as const;
export const NOEL_RAIL_RADIUS = 28.5;
const TRAIN_SPEED = 5.5;

/** Cadeaux de la chaussée : à côté de la meilleure ligne, loin des tremplins, boîtes, turbos, pièces et du passage secret. */
export const NOEL_GIFTS: ReadonlyArray<{ s: number; lat: number; paper: number; ribbon: number }> = [
  { s: 305, lat: 1.5, paper: NO.red, ribbon: NO.white },
  { s: 385, lat: -1.5, paper: NO.red, ribbon: NO.gold },
  { s: 890, lat: -1.5, paper: NO.blue, ribbon: NO.white },
  { s: 1008, lat: -1.5, paper: NO.purple, ribbon: NO.gold },
  { s: 1165, lat: 1.5, paper: NO.blue, ribbon: NO.gold },
  { s: 1278, lat: 1.5, paper: NO.red, ribbon: NO.white },
];
const FAR = 1e5;

/** Traversées de guirlandes (m). `crayon` : portée par deux crayons géants, le long de la règle. */
const CROSSINGS: ReadonlyArray<{ s: number; crayon?: true }> = [
  { s: 32 }, { s: 68 }, { s: 112 }, { s: 152 }, { s: 190 }, { s: 298, crayon: true }, { s: 352 }, { s: 394 }, { s: 434 }, { s: 470 },
  { s: 612 }, { s: 652 }, { s: 694 }, { s: 848 }, { s: 886 }, { s: 962 }, { s: 1002 }, { s: 1044 }, { s: 1082 }, { s: 1166 }, { s: 1290 }, { s: 1316 },
];
/** Latéral (m) des sucres d'orge : derrière les murets. */
const POST_LAT = 13.8;
const WARM = [0xffb02e, 0xff3b2e, 0x34d060, 0x3f8cff, 0xffc24a] as const;

/** Cadeaux du décor : x, z, côté (m), cap. Au pied du sapin, puis le long du parcours. */
export const NOEL_PILE: ReadonlyArray<readonly [number, number, number, number]> = [
  [-52, 112, 7, 0.3], [-43, 107.5, 5.4, -0.2], [-34, 109, 8, 0.5], [-26, 115, 6, -0.4], [-22.5, 124, 7, 0.1], [-24, 134, 5, 0.7], [-32, 143, 7.4, 0.2],
  [-44, 145, 6, -0.5], [-54, 140, 7.6, 0.4], [-59, 130, 5.4, -0.1], [-58.5, 120, 6.6, 0.6],
  [-74, 4, 5, 0.3], [-72, 24, 6, -0.4], [-119, 74, 5, 0.5], [-134, 66, 4.6, -0.2], [-172, 60, 8, 0.4], [-171, 96, 7, -0.3], [-104, 141, 5, 0.2],
  [8, 44, 6.5, 0.4], [7, -24, 7.4, -0.3], [-4, -33, 5.4, 0.6], [44, 132, 5, 0.3], [110, 121, 6.4, -0.4], [120, 124, 4.6, 0.5], [148, 118, 7, 0.2],
  [185, 88, 8, -0.5], [182, 44, 5, 0.3], [184, -32, 5, 0.1], [-84, -76, 5, 0.4],
];
const PAPERS = [NO.red, NO.green, NO.blue, NO.gold, NO.purple, NO.pink, NO.white];

/** Appui (m) sous un point du décor : bureau, lit, lit-tiroir ou sol. */
export function noelFloor(x: number, z: number): number {
  const on = (b: typeof BED): boolean => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;
  return on(DESK) ? DESK_Y - 0.2 : on(BED) ? BED_Y - 0.2 : on(DRAWER) ? 6.8 : -0.2;
}

export interface NoelInfo {
  fx: NoelFx;
  train: THREE.Mesh;
  roadGifts: THREE.Mesh;
  /** Cylindres des cadeaux de la chaussée (renvoyés au loin quand ils sont retirés). */
  obstacles: Array<{ position: THREE.Vector3; radius: number; soft: SoftObstacle }>;
  spots: ReadonlyArray<{ x: number; y: number; z: number; s: number; lat: number }>;
  bulbs: readonly Bulb[];
  /** Traversées : abscisse et hauteur libre (m) sous l'ampoule la plus basse. */
  overhead: Array<{ s: number; clear: number }>;
}

/** Papier peint et plafond la nuit : bleu profond, plus chaud près du sapin, de la lampe et de la porte. */
export function nightWalls(geo: THREE.BufferGeometry): void {
  const pos = geo.getAttribute('position');
  const col = geo.getAttribute('color');
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const near = (a: number, b: number, c: number, r: number): number => Math.max(0, 1 - Math.hypot(x - a, (y - b) * 0.8, z - c) / r);
    const warm = Math.min(1, near(NOEL_TREE.x, 40, NOEL_TREE.z, 120) * 0.8 + near(-137, 30, -120, 110) * 0.8 + near(-188, 40, -10, 70) * 0.6);
    const k = 1 - (0.45 * Math.min(ROOM_H, Math.max(0, y))) / ROOM_H;
    col.setXYZ(i, col.getX(i) * k * (0.15 + 0.36 * warm), col.getY(i) * k * (0.175 + 0.15 * warm), col.getZ(i) * k * (0.41 - 0.04 * warm));
  }
}

/** Lueur au sol : ellipse additive, claire au centre et noire au bord. `at(u, v)` : point du sol pour (u, v) dans le disque unité. */
function pool(kit: PropKit, at: (u: number, v: number) => THREE.Vector3, color: number, k: number, n = 14): void {
  const mid = new THREE.Color(color).multiplyScalar(k);
  const soft = new THREE.Color(color).multiplyScalar(k * 0.42);
  const black = new THREE.Color(0, 0, 0);
  const pos: number[] = [];
  const col: number[] = [];
  const put = (p: THREE.Vector3, c: THREE.Color): void => {
    pos.push(p.x, p.y, p.z);
    col.push(c.r, c.g, c.b);
  };
  const c0 = at(0, 0);
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
    const P = (t: number, r: number): THREE.Vector3 => at(Math.cos(t) * r, Math.sin(t) * r);
    const [a1, b1, a2, b2] = [P(a, 0.5), P(b, 0.5), P(a, 1), P(b, 1)];
    put(c0, mid); put(a1, soft); put(b1, soft);
    put(a1, soft); put(a2, black); put(b2, black);
    put(a1, soft); put(b2, black); put(b1, soft);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  POOLS.get(kit)!.push(g);
}
const POOLS = new WeakMap<PropKit, THREE.BufferGeometry[]>();

export interface NoelInput {
  track: BuiltTrack;
  toys: PropKit;
  /** Couleurs pleines, jamais retirées par le mode Fluide (étoile du sapin). */
  glow: PropKit;
  glass: PropKit;
}

export function buildNoel({ track, toys, glow, glass }: NoelInput): NoelInfo {
  const sp = track.spline;
  const L = track.length;
  const p = V(0, 0, 0);
  const t = V(0, 0, 0);
  const r = V(0, 0, 0);
  /** Point à l'abscisse `s`, latéral `lat`, `h` m au-dessus de la chaussée. */
  const at = (s: number, lat: number, h: number): THREE.Vector3 => {
    const q = ((s % L) + L) % L;
    sp.frameAt(q, p, t, r);
    return V(p.x + r.x * lat, sp.surfaceY(q, lat) + h, p.z + r.z * lat);
  };
  const bulbs: Bulb[] = [];
  const bulb = (q: THREE.Vector3, size: number, i: number, color: number = WARM[i % WARM.length]): void => {
    bulbs.push({ x: q.x, y: q.y, z: q.z, size, color, phase: (i % 3) * 2.09 });
  };
  const wire = (pts: readonly THREE.Vector3[]): void => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]];
      toys.quad(V(a.x, a.y - 0.09, a.z), V(b.x, b.y - 0.09, b.z), V(b.x, b.y + 0.09, b.z), V(a.x, a.y + 0.09, a.z), 0x2f8f5a, V(b.z - a.z, 0, a.x - b.x));
    }
  };
  /** Guirlande entre deux points, creux de `sag` m, `n` ampoules. */
  const swag = (a: THREE.Vector3, b: THREE.Vector3, sag: number, n: number, size: number): number => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const q = a.clone().lerp(b, u);
      q.y -= sag * 4 * u * (1 - u);
      pts.push(q);
      if (i > 0 && i < n) bulb(V(q.x, q.y - 0.3, q.z), size, i);
    }
    wire(pts);
    return Math.min(...pts.map((q) => q.y)) - 0.3 - size * 0.2;
  };
  const pools: THREE.BufferGeometry[] = [];
  POOLS.set(glow, pools);

  // ── Guirlandes au-dessus de la route
  const canes: THREE.Matrix4[] = [];
  const overhead: NoelInfo['overhead'] = [];
  for (const { s, crayon } of CROSSINGS) {
    const ends = [-1, 1].map((q) => {
      const foot = at(s, q * POST_LAT, 0);
      const road = Math.max(at(s, q * 11, 0).y, at(s, 0, 0).y);
      const y0 = crayon ? -0.2 : noelFloor(foot.x, foot.z);
      if (crayon) {
        pencil(toys, foot.x, y0, foot.z, 0.95, road + 15 - y0, q < 0 ? NO.red : NO.green);
        return V(foot.x - r.x * q, road + 11.4, foot.z - r.z * q);
      }
      const k = (road + CANE.height - y0) / CANE.height; // le pied est parfois plus bas que la route
      canes.push(placeY(foot.x, y0, foot.z, Math.atan2(r.z * q, -r.x * q)).scale(V(1, k, 1)));
      const tip = 2 * CANE.hook;
      return V(foot.x - r.x * q * tip, y0 + (CANE.height - CANE.hook - 0.5) * k, foot.z - r.z * q * tip);
    });
    const low = swag(ends[0], ends[1], 1.1, 13, 1.5);
    let top = -Infinity;
    for (let lat = -11; lat <= 11; lat += 2) top = Math.max(top, at(s, lat, 0).y);
    overhead.push({ s, clear: low - top });
    pool(glow, (u, v) => at(s + v * 7, u * 8.4, 0.07), 0xffb45c, s > 340 && s < 440 ? 0.07 : 0.2); // la lampe éclaire déjà son virage
  }
  const paint = createToonMaterial({ vertexColors: true });
  const caneMesh = new THREE.InstancedMesh(caneGeometry(), paint, canes.length);
  canes.forEach((m, i) => caneMesh.setMatrixAt(i, m));
  caneMesh.name = 'chambre:noel:sucres';

  // ── Sapin, boules, étoile, train
  const { x: tx, z: tz } = NOEL_TREE;
  tree(toys, tx, tz);
  star(glow, tx, TREE.top + 7, tz, 7.5, -2.75);
  bulbs.push({ x: tx, y: TREE.top + 7, z: tz, size: 30, color: 0x8a6a2c, phase: 0 });
  const balls: Array<{ m: THREE.Matrix4; c: number }> = [];
  const ballTones = [NO.red, NO.gold, NO.blue, NO.pink, NO.white, NO.purple];
  treeTiers().forEach((q, i) => {
    const tips = i > 4 ? 5 : TREE.tips;
    for (let k = 0; k < tips; k++) {
      const a = q.turn + ((Math.round((k * TREE.tips) / tips) * 2 + 1) / (TREE.tips * 2)) * Math.PI * 2;
      const rad = q.r * 0.97;
      const b = 1.75 - i * 0.1;
      balls.push({ m: new THREE.Matrix4().makeScale(b, b, b).setPosition(tx + Math.cos(a) * rad, q.y - 1.5 * (0.4 + q.r / 30) - b * 0.9, tz + Math.sin(a) * rad), c: ballTones[(k * 2 + i) % ballTones.length] });
    }
    // guirlande : une boucle montante par étage, posée sur les branches
    const n = Math.max(9, Math.round(q.r * 1.35));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + i;
      const f = 0.14 + (0.34 * k) / n;
      const rad = treeRadius(q, a, f) + 0.5;
      bulb(V(tx + Math.cos(a) * rad, q.y + q.h * f, tz + Math.sin(a) * rad), 2.9, k, WARM[(k + i) % WARM.length]);
    }
  });
  const ballMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 4), createToonMaterial({ emissive: 0x2a2a2a }), balls.length);
  const c = new THREE.Color();
  balls.forEach((b, i) => {
    ballMesh.setMatrixAt(i, b.m);
    ballMesh.setColorAt(i, c.setHex(b.c));
  });
  ballMesh.name = 'chambre:noel:sapin:boules';
  railway(toys, tx, tz, NOEL_RAIL_RADIUS);
  const train = new THREE.Mesh(trainGeometry(NOEL_RAIL_RADIUS), paint);
  train.name = 'chambre:noel:petitTrain';
  train.position.set(tx, 0, tz);
  pool(glow, (u, v) => V(tx + u * 46, 0.03, tz + v * 38), 0xff9a4a, 0.34, 20);

  // ── Cadeaux du décor (instanciés : papier et ruban teintés séparément)
  const pk = new PropKit();
  giftPaper(pk, NO.white);
  const rk = new PropKit();
  giftRibbon(rk, NO.white);
  const papers = new THREE.InstancedMesh(pk.build(), paint, NOEL_PILE.length);
  const ribbons = new THREE.InstancedMesh(rk.build(), paint, NOEL_PILE.length);
  papers.name = 'chambre:noel:paquets';
  ribbons.name = 'chambre:noel:paquets:rubans';
  const rand = mulberry32(241);
  NOEL_PILE.forEach(([x, z, w, yaw], i) => {
    const m = placeY(x, noelFloor(x, z), z, yaw).scale(V(w, w * (0.75 + rand() * 0.45), w));
    papers.setMatrixAt(i, m);
    ribbons.setMatrixAt(i, m);
    const q = PAPERS[i % PAPERS.length];
    papers.setColorAt(i, c.setHex(q));
    ribbons.setColorAt(i, c.setHex(q === NO.white ? NO.red : q === NO.gold ? NO.redDark : i % 2 ? NO.gold : NO.white));
  });

  // ── Cadeaux de la chaussée
  const gk = new PropKit();
  const obstacles: NoelInfo['obstacles'] = [];
  const spots = NOEL_GIFTS.map(({ s, lat, paper, ribbon }) => {
    const q = at(s, lat, 0);
    const size = T.NOEL_GIFT_SIZE;
    const m = placeY(q.x, q.y - 0.12, q.z, Math.atan2(t.x, t.z) + 0.22).scale(V(size, size, size));
    giftPaper(gk, paper, m);
    giftRibbon(gk, ribbon, m);
    // côté libre : le plus large
    const side = lat > 0 ? -1 : 1;
    obstacles.push({ position: q.clone(), radius: T.NOEL_GIFT_RADIUS, soft: { vx: 0, vz: 0, sx: r.x * side, sz: r.z * side } });
    return { x: q.x, y: q.y, z: q.z, s, lat };
  });
  const roadGifts = new THREE.Mesh(gk.build(), createToonMaterial({ vertexColors: true, emissive: 0x262626 }));
  roadGifts.name = 'chambre:noel:cadeaux';
  // anneau clair au sol : le cadeau se voit de loin
  const rings = new PropKit();
  const ringPools: THREE.BufferGeometry[] = [];
  POOLS.set(rings, ringPools);
  for (const { s, lat } of NOEL_GIFTS) pool(rings, (u, v) => at(s + v * 4.2, lat + u * 3.6, 0.09), 0xfff0c8, 0.62);
  const ringMesh = poolMesh(ringPools, 'chambre:noel:cadeaux:lueur');
  roadGifts.add(ringMesh);

  // ── Chaussettes, jouets, goûter
  const socks = [NO.red, NO.green, NO.blue, NO.gold, NO.purple];
  [-129, -115, -100, -85, -71].forEach((x, i) => stocking(toys, placeY(x, 30.5, 159.8, Math.PI).scale(V(13, 13.5, 13)), socks[i], i % 2 ? NO.gold : NO.white));
  [-131, -120, -108.5, -97, -86].forEach((z, i) => stocking(toys, placeY(174.6, 34, z, -Math.PI / 2).scale(V(11, 11.5, 11)), socks[(i + 2) % 5], i % 2 ? NO.white : NO.gold));
  swag(V(174.4, 36, -137), V(174.4, 36, -80), 1.6, 17, 2.4);
  snowman(toys, placeY(-77.5, 0, 94, -1.9));
  santa(toys, placeY(74, -0.1, 122, Math.PI - 0.7));
  snack(toys, glass, DESK_Y - 0.15, [-157.5, -123], [-146.5, -135.5]);

  // ── Guirlandes des meubles : fenêtre, chant du bureau, étagère, tringle
  for (let i = 0; i < 3; i++) swag(V(-150 + (i * 100) / 3, 93, 158), V(-150 + ((i + 1) * 100) / 3, 93, 158), 6, 9, 3.4);
  for (let i = 0; i < 7; i++) swag(V(-134 + i * 19, DESK_Y - 0.5, -74.6), V(-115 + i * 19, DESK_Y - 0.5, -74.6), 2.4, 7, 1.7);
  for (let i = 0; i < 4; i++) swag(V(36.6, 6.6, -34 + i * 24), V(36.6, 6.6, -10 + i * 24), 1.6, 8, 1.5);
  // reflet de la fenêtre : quatre carreaux de lune sur le tapis
  for (const sx of [-1, 1]) for (const sz of [0, 1]) pool(glow, (u, v) => V(-100 + sx * 13 + u * 13, 0.05, 40 + sz * 30 + v * 15), 0x6f92ff, 0.09, 8);

  // ── Maillages
  const group = track.decor;
  const statics = [caneMesh, ballMesh, papers, ribbons];
  for (const m of statics) m.computeBoundingSphere();
  for (const m of [train, roadGifts]) compactMesh(m);
  for (const m of [...statics, train, roadGifts]) {
    m.castShadow = m !== ribbons && m !== ballMesh;
    m.receiveShadow = true;
    m.userData.bankAware = true;
    group.add(m);
  }
  group.add(poolMesh(pools, 'chambre:noel:lueurs'));
  const fx = new NoelFx(bulbs);
  group.add(fx.lights, fx.snow, fx.paper);
  return { fx, train, roadGifts, obstacles, spots, bulbs, overhead };
}

function poolMesh(parts: readonly THREE.BufferGeometry[], name: string): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'color']) {
    const n = parts.reduce((a, q) => a + q.getAttribute(k).count, 0);
    const out = new Float32Array(n * 3);
    let o = 0;
    for (const q of parts) {
      out.set(q.getAttribute(k).array as Float32Array, o);
      o += q.getAttribute(k).count * 3;
    }
    g.setAttribute(k, new THREE.BufferAttribute(out, 3));
  }
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  m.name = name;
  m.renderOrder = 2;
  m.userData.bankAware = true;
  return m;
}

/** Branche la variante : obstacles, retrait en Conjugaison, animation et dernier tour. Rien n'est alloué par image. */
export function installNoel(track: BuiltTrack & { movingObstacles?: unknown[] }, info: NoelInfo): void {
  const { fx, train, roadGifts, obstacles, spots } = info;
  track.setRoadHazards = (on) => {
    roadGifts.visible = on;
    obstacles.forEach((o, i) => (on ? o.position.set(spots[i].x, spots[i].y, spots[i].z) : o.position.set(FAR, 0, FAR)));
  };
  let calmAt = -1;
  track.addUpdater((_dt, time) => {
    if (time >= calmAt || time < calmAt - 2) {
      fx.calm = reducedMotionActive();
      calmAt = time + 1;
    }
    train.rotation.y = -((time * TRAIN_SPEED) / NOEL_RAIL_RADIUS) % (Math.PI * 2);
    fx.tick(time);
  });
  track.updateShow = (_raceTime, leadLaps, laps) => {
    fx.party = partyAt(leadLaps, laps);
  };
}
