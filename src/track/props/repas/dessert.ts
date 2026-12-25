/**
 * Repas présidentiel, « Le dessert » — la fête posée sur le banquet : pièce montée géante, chef au bord des larmes, serveurs, chariot,
 * souris qui volent un macaron, cotillons et serpentins du dernier tour, et l'unique effet de jeu, quatre flaques de chantilly.
 * Les plats changés en desserts sont dans `dessertDishes.ts`, les convives dans `convives.ts`.
 *
 * Tout mouvement est une fonction du temps de course (`updateShow`), pause comprise. Personne n'est à portée d'un kart : le personnel
 * est debout sur le parquet, les souris courent derrière le mur de piste. Personnages inventés ; ni alcool, ni marque, ni drapeau.
 */
import * as THREE from 'three';
import type { GroundHit } from '../../../core/types';
import * as T from '../../../physics/tuning';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import { GeometryBatch, createToonMaterial, type BuiltTrack } from '../../TrackBuilder';
import { compactMesh } from '../common/compact';
import { FestaConfetti, releaseAt } from '../venise/carnavalFx';
import { CONVIVE_SCALE } from './convives';
import type { RepasDecor } from './decor';
import { Cake } from './dessertCake';
import { SWEET, macaron, put, rosette } from './dessertDishes';
import { CART, CHEF, CREAM, MOUSE_LANE, WAITERS } from './dessertSite';
import { LOOKS, NECK_Y, SHOULDER_Y, cart as cartGeometry, chefArms, chefBody, chefHead, mouse as mouseGeometry, waiter } from './dessertStaff';
import type { Steps } from '../../../core/steps';

const N = 'repas:dessert:';
const K = CONVIVE_SCALE;
/** Confettis, amandes et sucre de fête. */
const COTILLONS = [SWEET.pink, SWEET.pinkPale, SWEET.lemon, SWEET.pistachio, SWEET.sky, SWEET.lilac, 0xffffff] as const;

const smooth = (u: number): number => {
  const v = Math.max(0, Math.min(1, u));
  return v * v * (3 - 2 * v);
};

// ───────────────────────────── Chantilly ─────────────────────────────

export interface Cream {
  mesh: THREE.Mesh;
  centers: ReadonlyArray<{ s: number; lateral: number; x: number; z: number; tx: number; tz: number }>;
  /** (x, z) est-il dans une flaque présente ? */
  contains(x: number, z: number): boolean;
}

/** Flaques fixes : épaisses, blanches, à bords roses ; glissantes comme les taches qu'elles remplacent. Retirées en Conjugaison. */
export function installCream(track: BuiltTrack): Cream {
  const sp = track.spline;
  const A = T.DESSERT_CREAM_HALF_LENGTH;
  const B = T.DESSERT_CREAM_HALF_WIDTH;
  const [p, t, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const b = new GeometryBatch();
  const UP = new THREE.Vector3(0, 1, 0);
  const [pink, white, shade] = [SWEET.pink, SWEET.cream, SWEET.pinkPale].map((c) => new THREE.Color(c));
  const centers = CREAM.map(({ s, side }) => {
    const lateral = side * T.DESSERT_CREAM_LATERAL;
    sp.frameAt(s, p, t, r);
    const c = { s, lateral, x: p.x + r.x * lateral, z: p.z + r.z * lateral, tx: t.x, tz: t.z };
    const n = 30;
    /** Point de la flaque : `f` fraction du bord (0 à 1), `h` épaisseur. */
    const at = (i: number, f: number, h: number): THREE.Vector3 => {
      const a = (i / n) * Math.PI * 2;
      const q = f * (0.95 + 0.05 * Math.sin(a * 7));
      const [al, la] = [Math.cos(a) * A * q, Math.sin(a) * B * q];
      return new THREE.Vector3(c.x + t.x * al + r.x * la, sp.surfaceY(s + al, lateral + la) + h, c.z + t.z * al + r.z * la);
    };
    const rings: Array<[number, number, THREE.Color]> = [[1, 0.03, pink], [0.86, 0.2, pink], [0.8, 0.3, white], [0.58, 0.3, white], [0.52, 0.36, shade], [0.44, 0.36, white], [0, 0.42, white]];
    for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) b.quad(at(i, rings[k][0], rings[k][1]), at(i + 1, rings[k][0], rings[k][1]), at(i + 1, rings[k + 1][0], rings[k + 1][1]), at(i, rings[k + 1][0], rings[k + 1][1]), rings[k][2], UP);
    // noix de crème sur le bourrelet : l'épaisseur se voit de loin
    for (let i = 0; i < 6; i++) {
      const q = at(i * 5, 0.8, 0.22);
      rosette(b, q.x, q.y, q.z, i % 2 ? 0.42 : 0.55, i % 2 ? SWEET.pinkPale : SWEET.cream);
    }
    return c;
  });
  const mesh = new THREE.Mesh(b.build(), createToonMaterial({ vertexColors: true, emissive: new THREE.Color(0x2a2226) }));
  mesh.name = `${N}chantilly`;
  mesh.receiveShadow = true;
  mesh.userData.bankAware = true;
  compactMesh(mesh);
  track.decor.add(mesh);

  let on = true;
  const contains = (x: number, z: number): boolean => {
    if (!on) return false;
    for (let i = 0; i < centers.length; i++) {
      const c = centers[i];
      const [dx, dz] = [x - c.x, z - c.z];
      if (dx * dx + dz * dz > A * A) continue;
      const al = (dx * c.tx + dz * c.tz) / A;
      const la = (dz * c.tx - dx * c.tz) / B;
      if (al * al + la * la <= 1) return true;
    }
    return false;
  };
  const base = track.sampleGround.bind(track);
  track.sampleGround = (x: number, z: number): GroundHit | null => {
    const hit = base(x, z);
    if (hit && hit.surface === 'road' && contains(x, z)) {
      hit.surface = 'water';
      hit.grip = T.DESSERT_CREAM_GRIP;
      hit.speedMult = T.DESSERT_CREAM_SPEED;
    }
    return hit;
  };
  track.setRoadHazards = (enabled) => {
    on = enabled;
    mesh.visible = enabled;
  };
  return { mesh, centers, contains };
}

// ───────────────────────────── Mouvements (fonctions pures du temps de course) ─────────────────────────────

/** Chariot : abscisse x et cap ; il traverse, fait demi-tour, revient. */
export function cartAt(time: number, out: { x: number; yaw: number }): void {
  const half = CART.period / 2;
  const turn = 3.5;
  const c = ((time % CART.period) + CART.period) % CART.period;
  const back = c >= half;
  const u = back ? c - half : c;
  const k = smooth(u / (half - turn));
  out.x = (back ? 1 - 2 * k : 2 * k - 1) * CART.half;
  out.yaw = (back ? -Math.PI / 2 : Math.PI / 2) + Math.PI * smooth((u - (half - turn)) / turn);
}

const RUN = 5;
const WAIT = 1.6;
/** Souris de la course `i` : place le long de la ligne (0 à 1), sens (±1), allure (0 arrêtée à 1). Elles se figent à mi-chemin. */
export function miceAt(i: number, time: number, out: { u: number; dir: number; pace: number }): void {
  const leg = RUN + WAIT;
  const c = (((time + i * 4.3) % (2 * leg)) + 2 * leg) % (2 * leg);
  const back = c >= leg;
  const w = Math.min(1, (back ? c - leg : c) / RUN);
  // deux élans séparés par un arrêt : « on nous a vues ? »
  const k = w < 0.42 ? 0.5 * smooth(w / 0.42) : w < 0.58 ? 0.5 : 0.5 + 0.5 * smooth((w - 0.58) / 0.42);
  out.u = back ? 1 - k : k;
  out.dir = back ? -1 : 1;
  out.pace = w < 0.42 ? Math.sin((Math.PI * w) / 0.42) : w > 0.58 && w < 1 ? Math.sin((Math.PI * (w - 0.58)) / 0.42) : 0;
}

// ───────────────────────────── Serpentins ─────────────────────────────

/** Lustres hauts d'où se déroulent les serpentins (x, z) et hauteur de départ. */
const ROLLS: ReadonlyArray<readonly [number, number]> = [[0, -205], [-72, -60], [72, -60], [-72, 120], [72, 120]];
const ROLL_TOP = 90;
/** Longueur déroulée (m) : ils s'arrêtent très haut au-dessus de la piste. */
export const STREAMER = 46;

function streamers(): THREE.InstancedMesh {
  const turns = 5;
  const n = turns * 9;
  const pos: number[] = [];
  const at = (i: number, dy: number): number[] => {
    const a = (i / n) * turns * Math.PI * 2;
    return [Math.cos(a) * 1.5, -(i / n) - dy, Math.sin(a) * 1.5];
  };
  for (let i = 0; i < n; i++) pos.push(...at(i, 0), ...at(i + 1, 0), ...at(i + 1, 0.03), ...at(i, 0), ...at(i + 1, 0.03), ...at(i, 0.03));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const per = 7;
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), ROLLS.length * per);
  const c = new THREE.Color();
  for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, c.setHex(COTILLONS[i % COTILLONS.length]));
  mesh.name = `${N}serpentins`;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.userData.bankAware = true;
  return mesh;
}

// ───────────────────────────── Assemblage ─────────────────────────────

export interface DessertInfo {
  cake: Cake;
  cream: Cream;
  chef: THREE.Group;
  waiters: readonly THREE.InstancedMesh[];
  cart: THREE.Mesh;
  mice: THREE.InstancedMesh;
  loot: THREE.InstancedMesh;
  streamers: THREE.InstancedMesh;
  confetti: FestaConfetti;
}

/** Souris par course, écart entre elles (m). */
const CREW = 3;
const GAP = 2.3;

export function* addDessert(track: BuiltTrack, decor: RepasDecor, cream: Cream): Steps<DessertInfo> {
  const mat = createToonMaterial({ vertexColors: true });
  const mesh = (name: string, g: THREE.BufferGeometry): THREE.Mesh => {
    const m = new THREE.Mesh(g, mat);
    m.name = N + name;
    m.userData.bankAware = true;
    compactMesh(m);
    return m;
  };
  const many = (name: string, g: THREE.BufferGeometry, n: number): THREE.InstancedMesh => {
    const m = new THREE.InstancedMesh(g, mat, n);
    m.name = N + name;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.userData.bankAware = true;
    compactMesh(m);
    return m;
  };
  yield;

  const cake = new Cake();
  compactMesh(cake.mesh);

  // Chef : buste fixe, tête et bras articulés
  const chef = new THREE.Group();
  chef.name = `${N}chef`;
  chef.position.set(CHEF.x, 0, CHEF.z);
  chef.scale.setScalar(K);
  chef.rotation.y = 0.8; // entre la pièce montée et les karts qui arrivent du sud
  const head = mesh('chef:tete', chefHead());
  head.position.set(0, NECK_Y, -0.03);
  const arms = mesh('chef:bras', chefArms());
  arms.position.set(0, SHOULDER_Y, -0.04);
  chef.add(mesh('chef:corps', chefBody()), head, arms);
  yield;

  // Serveurs : deux silhouettes, quatre places chacune
  const waiters = [0, 1].map((k) => many(`serveurs:${k}`, waiter(LOOKS[k], k as 0 | 1), WAITERS.length / 2));
  const trolley = mesh('chariot', cartGeometry());
  const mice = many('souris', mouseGeometry(), MOUSE_LANE.length * CREW);
  const loot = many('souris:macaron', (() => {
    const b = new GeometryBatch();
    macaron(b, 0, 0, 0, 3, SWEET.pinkPale);
    put(b, new THREE.TorusGeometry(2.75, 0.3, 4, 14), SWEET.cream, 0, 1.2, 0, Math.PI / 2);
    return b.build();
  })(), MOUSE_LANE.length);
  const rolls = streamers();
  const confetti = new FestaConfetti(`${N}confettis`, COTILLONS);
  confetti.mesh.visible = false;
  track.decor.add(cake.mesh, cake.sparks, chef, ...waiters, trolley, mice, loot, rolls, confetti.mesh);
  yield;

  // Le banquet lui-même, allégé en mémoire
  for (const name of ['repasRoom', 'repasProps', 'repasConvives']) compactMesh(track.decor.getObjectByName(name) as THREE.Mesh);
  yield;

  const [M, Q, E, P, S] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Euler(), new THREE.Vector3(), new THREE.Vector3()];
  const place = (m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, sx: number, sy = sx): void => {
    m.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(pitch, yaw, roll, 'YXZ')), S.set(sx, sy, sx)));
  };
  const cartPose = { x: 0, yaw: 0 };
  const run = { u: 0, dir: 1, pace: 0 };
  let calm = 1;
  let calmAt = -1;
  let last = 0;

  track.updateShow = (time, leadLaps, laps) => {
    const fin = releaseAt(leadLaps, laps);
    if (time >= calmAt || time < calmAt - 2) {
      confetti.calm = reducedMotionActive();
      calm = confetti.calm ? 0.35 : 1;
      calmAt = time + 1;
    }
    // convives et flammes : même horloge ; un saut dans le temps (ralenti, nouvelle course) prend la pose d'un coup
    const dt = time - last;
    last = time;
    decor.update(dt < 0 || dt > 0.5 ? -1 : dt, time);

    cake.show(time, fin, calm);
    // chef : regarde tour à tour les karts et son œuvre, bras qui suivent l'oscillation
    const watch = 0.5 + 0.5 * Math.sin(time * 0.6);
    head.rotation.set(-0.12 - 0.1 * watch, -0.55 + 1.2 * watch, 0.05 * calm * Math.sin(time * 1.9));
    arms.rotation.set(-0.12 - 0.35 * fin + 0.14 * calm * Math.sin(time * 0.85 + 0.6), 0, (0.03 + 0.04 * fin) * calm * Math.sin(time * 7));

    for (let i = 0; i < WAITERS.length; i++) {
      const [x, z] = WAITERS[i];
      const face = Math.abs(x) > 150 ? (x > 0 ? -Math.PI / 2 : Math.PI / 2) : 0;
      // petite courbette toutes les 8 s, chacun son tour
      const c = (time + i * 2.7) % 8;
      const bow = c < 2 ? Math.sin((c / 2) * Math.PI) : 0;
      place(waiters[i % 2], i >> 1, x, 0, z, face + 0.14 * calm * Math.sin(time * 0.5 + i), 0.09 * calm * bow, 0, K);
    }
    for (let k = 0; k < waiters.length; k++) waiters[k].instanceMatrix.needsUpdate = true;

    cartAt(time, cartPose);
    trolley.position.set(cartPose.x, 0, CART.z);
    trolley.rotation.set(0, cartPose.yaw, 0.012 * calm * Math.sin(time * 5));

    for (let l = 0; l < MOUSE_LANE.length; l++) {
      const lane = MOUSE_LANE[l];
      miceAt(l, time, run);
      const x = lane.x0 + (lane.x1 - lane.x0) * run.u;
      const yaw = (run.dir * Math.PI) / 2;
      const step = run.pace * calm;
      for (let i = 0; i < CREW; i++) {
        const hop = Math.abs(Math.sin(time * 9 + i * 1.1)) * 0.5 * step;
        // à l'arrêt, elles guettent à gauche et à droite
        const peek = run.pace === 0 ? 0.6 * calm * Math.sin(time * 4 + i * 2) : 0;
        place(mice, l * CREW + i, x + (i - 1) * GAP, hop, lane.z, yaw + peek, 0.1 * step, 0.08 * step * Math.sin(time * 9 + i), 1);
      }
      place(loot, l, x, 4.7 + 0.25 * step * Math.sin(time * 18), lane.z, 0, 0.05 * step * Math.sin(time * 11), 0.08 * step * Math.sin(time * 9), 1);
    }
    mice.instanceMatrix.needsUpdate = loot.instanceMatrix.needsUpdate = true;

    // dernier tour : cotillons, serpentins qui se déroulent des lustres
    confetti.release = fin;
    confetti.mesh.visible = rolls.visible = fin > 0;
    confetti.tick(time);
    if (fin > 0) {
      const per = rolls.count / ROLLS.length;
      for (let i = 0; i < rolls.count; i++) {
        const [x, z] = ROLLS[Math.floor(i / per)];
        const a = ((i % per) / per) * Math.PI * 2;
        const sway = 0.05 * calm * Math.sin(time * 1.1 + i);
        place(rolls, i, x + Math.cos(a) * 14, ROLL_TOP, z + Math.sin(a) * 14, i, sway, sway, 1, STREAMER * (0.7 + 0.3 * ((i * 0.618) % 1)) * fin);
      }
      rolls.instanceMatrix.needsUpdate = true;
    }
  };
  track.updateShow(0, 0, 3);
  // sphères de visibilité : toute la course de chaque lot
  const [lo, hi] = [new THREE.Vector3(-190, -45, -310), new THREE.Vector3(190, 60, 130)];
  for (const w of waiters) w.boundingSphere = new THREE.Box3(lo, hi).getBoundingSphere(new THREE.Sphere());
  for (const m of [mice, loot]) m.boundingSphere = new THREE.Sphere(new THREE.Vector3(-31, 3, -110), 90);
  return { cake, cream, chef, waiters, cart: trolley, mice, loot, streamers: rolls, confetti };
}
