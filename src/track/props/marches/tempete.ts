/**
 * Les Marches du pouvoir, « Tempête au sommet » — habillage : ciel d'orage, pluie, flaques, manches à air, tracts qui volent,
 * loges de spectateurs inventés, tartes et sachets de farine. Ce qui se joue (rafales, jets, flaques) est dans `storm.ts`.
 * Les dangers et leurs annonces sont hors du groupe `decor` : le mode Fluide ne les retire jamais. Maillages ajoutés : 12.
 */
import * as THREE from 'three';
import type { GroundHit } from '../../../core/types';
import * as T from '../../../physics/tuning';
import { GeometryBatch, mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { createRain, tintVertexColors } from '../../variants/weather';
import { Kit, PA } from './kit';
import type { MarchesLayout } from './layout';
import { buildStorm, inPuddle, onPlank, type Storm } from './storm';

const SKY = 0x76869b;
const FOG = 0x8796a8;
const CREAM = 0xfff3dc;
const FLOUR = 0xffffff;
const CRUST = 0xd9963f;
const CHERRY = 0xe2354a;
/** Loge : écart de son bord à la route, plancher au-dessus de la route, épaule du lanceur (m). */
const BOX_GAP = 0.7;
const BOX_HALF = 1.5;
const FLOOR_Y = 0.35;
const SHOULDER: readonly [number, number, number] = [0.42, FLOOR_Y + 1.62, 0.25];
const ARM = 0.95;

const C = (hex: number): THREE.Color => new THREE.Color(hex);
const UP = new THREE.Vector3(0, 1, 0);

/** Couleurs des manteaux : [manteau, chapeau, peau]. */
const PEOPLE: ReadonlyArray<readonly [number, number, number]> = [
  [0xe0603f, 0x2f6f78, 0xe2a988], [0x3f7fb5, 0xf2b632, 0x8d5a3c], [0x5c9a5a, 0xa92f45, 0xf0c3a0], [0x8a5aa8, 0xefe3cc, 0xb97a55],
  [0xf2b632, 0x3b5479, 0x6f4630], [0xd2588a, 0x4f8a5c, 0xe8b594],
];

/** Adulte debout derrière la rambarde ; `throws` : sans bras droit (dessiné à part). */
function spectator(k: Kit, x: number, z: number, who: number, throws: boolean): void {
  const [coat, hat, skin] = PEOPLE[who % PEOPLE.length];
  const y = FLOOR_Y;
  k.cyl(x, y, z, 0.3, 1.05, coat, 0.85, 6);
  k.cyl(x, y + 0.95, z, 0.29, 0.72, coat, 0.9, 6);
  k.ball(x, y + 1.98, z, 0.23, 0.28, 0.25, skin);
  k.cyl(x, y + 2.12, z, 0.38, 0.05, hat, 1, 8);
  k.cyl(x, y + 2.16, z, 0.25, 0.22, hat, 0.85, 8);
  k.box(x, y + 1.88, z + 0.24, 0.16, 0.05, 0.05, PA.mouth);
  k.bar([x - 0.3, y + 1.6, z], [x - 0.42, y + 1.05, z + 0.42], 0.1, coat, 0.9, 5);
  if (!throws) k.bar([x + 0.3, y + 1.6, z], [x + 0.5, y + 2.25, z + 0.2], 0.1, coat, 0.9, 5);
}

/** Loge : balcon à rambarde et auvent rayé, deux spectateurs, un pied qui descend dans les nuages. */
function lodge(k: Kit, i: number, flour: boolean): void {
  const w = BOX_HALF;
  const stripe = flour ? 0x3f7fb5 : 0xe07a9a;
  k.box(0, FLOOR_Y - 0.25, 0, 2 * w, 0.25, 2.2, PA.stone);
  k.box(0, FLOOR_Y - 0.65, 0, 1.4, 0.4, 1.2, PA.stoneShade);
  k.cyl(0, -13, 0, 0.45, 12.7, PA.stoneDark, 0.8, 6);
  k.bar([0, -0.6, 0.6], [0, -1.6, 2.4], 0.18, PA.goldDark, 1, 5);
  k.box(0, FLOOR_Y, 1.02, 2 * w, 0.8, 0.1, PA.velvet);
  k.box(0, FLOOR_Y + 0.8, 1.02, 2 * w + 0.1, 0.1, 0.2, PA.gold);
  for (const s of [-1, 1]) {
    k.box(s * w, FLOOR_Y, 0, 0.1, 0.85, 2.1, PA.velvet);
    k.bar([s * w, FLOOR_Y, -0.95], [s * w, FLOOR_Y + 3.1, -0.95], 0.06, PA.gold, 1, 5);
    k.bar([s * w, FLOOR_Y, 0.95], [s * w, FLOOR_Y + 2.75, 0.95], 0.06, PA.gold, 1, 5);
  }
  for (let q = 0; q < 6; q++) {
    const c = q % 2 ? 0xffffff : stripe;
    k.put(new THREE.BoxGeometry(1, 1, 1), -w + (q + 0.5) * (w / 3), FLOOR_Y + 2.95, 0, w / 3, 0.07, 2.4, c, 0.16);
    k.box(-w + (q + 0.5) * (w / 3), FLOOR_Y + 2.45, 1.18, w / 3, 0.32, 0.04, c);
  }
  // Réserve de tartes ou de sachets sur la rambarde.
  for (const s of [0, 1]) {
    if (flour) k.box(-1.15 + s * 0.42, FLOOR_Y + 0.9, 1.02, 0.28, 0.34, 0.2, PA.paper);
    else {
      k.cyl(-1.15 + s * 0.45, FLOOR_Y + 0.9, 1.02, 0.17, 0.08, CRUST, 1.2, 8);
      k.ball(-1.15 + s * 0.45, FLOOR_Y + 1.01, 1.02, 0.17, 0.09, 0.17, CREAM);
    }
  }
  spectator(k, 0.15, 0.2, i, true);
  spectator(k, -0.85, -0.15, i + 3, false);
}

function pie(): THREE.BufferGeometry {
  const k = new Kit();
  k.cyl(0, -0.12, 0, 0.36, 0.16, CRUST, 1.25, 10);
  k.ball(0, 0.08, 0, 0.4, 0.2, 0.4, CREAM);
  k.ball(0, 0.27, 0, 0.09, 0.09, 0.09, CHERRY);
  return k.batch.build();
}

function bag(): THREE.BufferGeometry {
  const k = new Kit();
  k.box(0, -0.3, 0, 0.46, 0.5, 0.32, PA.paper);
  k.box(0, -0.12, 0, 0.48, 0.16, 0.34, 0x3f7fb5);
  k.box(0, 0.2, 0, 0.36, 0.14, 0.14, PA.stoneShade);
  return k.batch.build();
}

/** Marque au sol, rayon 1 : cible jaune et bleu nuit, lisible sur le tapis rouge comme sur les bandes blanches. */
function target(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const [dark, bright] = [C(0x14224d), C(0xffd23f)];
  const at = (a: number, r: number): THREE.Vector3 => new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
  const K = 24;
  for (const [r0, r1, c] of [[0.86, 1, dark], [0.68, 0.86, bright], [0.6, 0.68, dark], [0, 0.16, bright]] as const)
    for (let i = 0; i < K; i++) {
      const [a, e] = [(i * 2 * Math.PI) / K, ((i + 1) * 2 * Math.PI) / K];
      if (r0 > 0) b.quad(at(a, r0), at(e, r0), at(e, r1), at(a, r1), c, UP);
      else b.tri(at(0, 0), at(a, r1), at(e, r1), c, UP);
    }
  return b.build();
}

/** Éclaboussure plate à lobes, rayon 1. */
function splash(rim: number, heart: number, dots: number): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const K = 27;
  const at = (a: number, k: number, y: number): THREE.Vector3 => new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(k * (0.86 + 0.14 * Math.cos(a * 9))).setY(y);
  for (let i = 0; i < K; i++) {
    const [a, e] = [(i * 2 * Math.PI) / K, ((i + 1) * 2 * Math.PI) / K];
    b.tri(at(0, 0, 0), at(a, 1, 0), at(e, 1, 0), C(rim), UP);
    b.tri(at(0, 0, 0.012), at(a, 0.72, 0.012), at(e, 0.72, 0.012), C(heart), UP);
  }
  for (let i = 0; i < dots; i++) {
    const p = at(i * 2.1 + 0.4, 0.45, 0.03);
    for (let q = 0; q < 6; q++) b.tri(p, p.clone().add(at(q * 1.047, 0.1, 0)), p.clone().add(at((q + 1) * 1.047, 0.1, 0)), C(CHERRY), UP);
  }
  return b.build();
}

/** Tracts et feuilles dans une boîte autour de la caméra, poussés par la rafale annoncée ; taille nulle par temps calme. */
function buildPapers(): { mesh: THREE.InstancedMesh; drift: THREE.Vector3; size: { value: number } } {
  const count = 110;
  const drift = new THREE.Vector3();
  const size = { value: 0 };
  const time = drift; // le même vecteur sert d'horloge de rotation
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDrift = { value: time };
    sh.uniforms.uSize = size;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uDrift;\nuniform float uSize;').replace(
      '#include <project_vertex>',
      `vec3 seed = instanceMatrix[3].xyz;
      vec3 box = vec3(46.0, 11.0, 46.0);
      float turn = seed.x * 9.0 + (uDrift.x + uDrift.z) * 0.35 + uDrift.y * 2.0;
      vec3 wp = seed + vec3(uDrift.x, sin(turn * 0.6) * 0.8, uDrift.z) * (0.8 + 0.4 * fract(seed.z * 0.71));
      vec3 origin = cameraPosition - box * vec3(0.5, 0.42, 0.5);
      wp = origin + mod(wp - origin, box);
      vec3 q = transformed * uSize;
      q = vec3(q.x * cos(turn) - q.y * sin(turn), q.x * sin(turn) + q.y * cos(turn), q.z);
      q = vec3(q.x, q.y * cos(turn * 0.7) - q.z * sin(turn * 0.7), q.y * sin(turn * 0.7) + q.z * cos(turn * 0.7));
      // Jamais devant l'objectif : rien à moins de 5 m.
      q *= smoothstep(5.0, 8.0, distance(wp, cameraPosition));
      vec4 mvPosition = viewMatrix * vec4(wp + q, 1.0);
      gl_Position = projectionMatrix * mvPosition;`,
    );
  };
  mat.customProgramCacheKey = () => 'ek-marches-tracts';
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34, 0.46), mat, count);
  mesh.name = 'marches:tempete:tracts';
  mesh.frustumCulled = false;
  const rnd = mulberry32(77);
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    mesh.setMatrixAt(i, m.makeTranslation(rnd() * 46, rnd() * 11, rnd() * 46));
    mesh.setColorAt(i, C([0xfbf6e8, 0xfbf6e8, 0xf2b632, 0xc9772e, 0x7fa05a][i % 5]));
  }
  return { mesh, drift, size };
}

export function applyTempete(track: BuiltTrack, lay: MarchesLayout): Storm {
  const spline = track.spline;
  const storm = buildStorm(spline, lay);
  track.variant = 'tempete';
  track.name = `${track.name} (tempête)`;
  track.environment = {
    skyColor: SKY,
    fogColor: FOG,
    fogNear: 90,
    fogFar: 620,
    light: { sunColor: 0xd8e0ea, sunIntensity: 1.5, hemiSky: 0xb4c0ce, hemiGround: 0x6e7888, hemiIntensity: 1.5 },
  };

  // ── Ambiance : ciel et nuages d'orage, route mouillée (les bandes blanches du bord restent claires).
  track.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if (m.name === 'marches:ciel') tintVertexColors(m, [0.3, 0.33, 0.4], [0.03, 0.035, 0.045]);
    else if (m.name === 'terrain') tintVertexColors(m, [0.8, 0.83, 0.92]);
    else if (m.name === 'marches:mer') (m.material as THREE.MeshBasicMaterial).color.setHex(0x64758a);
    else if (m.name === 'marches:clouds') (m.material as THREE.MeshToonMaterial).color.setHex(0x8f9db0);
  });

  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const sc = new THREE.Vector3();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);

  // ── Loges, au bord de la route et tournées vers elle.
  const kit = new Kit();
  const seats = storm.posts.map((post, i) => {
    spline.frameAt(post.s, p, t, r);
    const off = post.side * (lay.half(post.s) + BOX_GAP + 1.1);
    const pos = p.clone().addScaledVector(r, off);
    const yaw = Math.atan2(-post.side * r.x, -post.side * r.z);
    kit.place(pos.x, pos.y, pos.z, yaw);
    lodge(kit, i, post.kind === 'flour');
    const base = kit.at.clone();
    return { base, yaw, slot: storm.posts.slice(0, i).filter((o) => o.kind === post.kind).length };
  });
  const lodges = kit.mesh('marches:tempete:loges', track.materials.structure);
  lodges.castShadow = true;

  const inst = (name: string, g: THREE.BufferGeometry, mat: THREE.Material, n: number): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(g, mat, n);
    mesh.name = `marches:tempete:${name}`;
    mesh.frustumCulled = false;
    for (let i = 0; i < n; i++) mesh.setMatrixAt(i, zero);
    track.root.add(mesh);
    return mesh;
  };
  const solid = track.materials.structure;
  const flat = (order: number): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order });
  const armKit = new Kit();
  armKit.bar([0, 0, 0], [0, ARM, 0], 0.1, 0xffffff, 0.9, 5);
  armKit.ball(0, ARM, 0, 0.13, 0.13, 0.13, 0xe2a988);
  const n = storm.posts.length;
  const of = (kind: string): number => storm.posts.filter((o) => o.kind === kind).length;
  const arms = inst('bras', armKit.batch.build(), solid, n);
  storm.posts.forEach((_, i) => arms.setColorAt(i, C(PEOPLE[i % PEOPLE.length][0])));
  const things = { cream: inst('tartes', pie(), solid, of('cream')), flour: inst('sachets', bag(), solid, of('flour')) };
  const spots = inst('marques', target(), flat(4), n);
  const rings = inst('anneaux', new THREE.RingGeometry(0.93, 1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), n);
  const splats = { cream: inst('creme', splash(0xf3d9ae, CREAM, 4), flat(4), of('cream')), flour: inst('farine', splash(0xe3e6ee, FLOUR, 0), flat(4), of('flour')) };
  const dust = inst('nuages', new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xf4f6fa }), of('flour') * 3);

  // ── Manches à air, une toutes les 45 m environ là où la rafale peut souffler, plus une au départ.
  const sock = new Kit();
  for (let i = 0; i < 5; i++) {
    const [a, b] = [0.36 - i * 0.045, 0.36 - (i + 1) * 0.045];
    sock.bar([0, 0, i * 0.5], [0, 0, (i + 1) * 0.5], a, i % 2 ? 0xffffff : 0xe8542e, b / a, 8);
  }
  const masts = new Kit();
  const socks: THREE.Vector3[] = [];
  let last = -99;
  let side = 1;
  for (let s = 20; s < lay.slideEnd; s += 3) {
    if (s > 23 && (storm.exposure(s / lay.length) < 0.4 || s - last < 42)) continue;
    if (storm.posts.some((o) => Math.abs(o.s - s) < 7)) continue;
    last = s;
    side = -side;
    spline.frameAt(s, p, t, r);
    p.addScaledVector(r, side * (lay.half(s) + 1));
    masts.place(p.x, p.y, p.z);
    masts.cyl(0, -1.5, 0, 0.12, 5.9, 0xffffff, 0.7, 6);
    masts.ball(0, 4.5, 0, 0.17, 0.17, 0.17, PA.gold);
    masts.bar([0, -0.7, 0], [-side * r.x * 1.3, -0.9, -side * r.z * 1.3], 0.1, PA.stoneDark, 1, 5);
    socks.push(new THREE.Vector3(p.x, p.y + 4.1, p.z));
  }
  const mastMesh = masts.mesh('marches:tempete:mats', solid);
  const cloth = inst('manches', sock.batch.build(), solid, socks.length);
  track.root.add(lodges, mastMesh);

  // ── Flaques : reflet du ciel, liseré clair.
  const wet = new GeometryBatch();
  for (const d of storm.puddles) {
    const at = (a: number, k: number): THREE.Vector3 => {
      const wob = 1 + 0.08 * Math.sin(a * 3 + d.x);
      const u = Math.cos(a) * T.STORM_PUDDLE_HALF_LENGTH * k * wob;
      const v = Math.sin(a) * T.STORM_PUDDLE_HALF_WIDTH * k * wob;
      const [x, z] = [d.x + d.dx * u - d.dz * v, d.z + d.dz * u + d.dx * v];
      return new THREE.Vector3(x, (track.sampleGround(x, z)?.height ?? 0) + 0.04, z);
    };
    for (let i = 0; i < 16; i++) {
      const [a, b] = [(i * Math.PI) / 8, ((i + 1) * Math.PI) / 8];
      wet.quad(at(a, 0.84), at(b, 0.84), at(b, 1), at(a, 1), C(0xdcebf7), UP);
      wet.quad(at(a, 0.45), at(b, 0.45), at(b, 0.84), at(a, 0.84), C(0x5f86ab), UP);
      wet.tri(at(0, 0), at(a, 0.45), at(b, 0.45), C(0x86abcb), UP);
    }
  }
  const pools = new THREE.Mesh(wet.build(), flat(2));
  pools.name = 'marches:tempete:flaques';
  track.root.add(pools);

  const rain = createRain({ count: 1500, color: 0xdde7f1, opacity: 0.4 });
  const papers = buildPapers();
  track.decor.add(rain.mesh, papers.mesh);

  // ── Sol : adhérence de la pluie et glisse, flaques ; tremplins et planche gardent celle du sec.
  const base = track.sampleGround;
  const out: GroundHit = { height: 0, normal: new THREE.Vector3(0, 1, 0), surface: 'road', grip: 1, slide: 0, speedMult: 1 };
  track.sampleGround = (x: number, z: number): GroundHit | null => {
    const h = base(x, z);
    if (!h) return null;
    out.height = h.height;
    out.normal.copy(h.normal);
    out.surface = h.surface;
    out.speedMult = h.speedMult ?? 1;
    const dry = h.surface === 'ramp' || onPlank(x, z);
    const pool = !dry && inPuddle(storm.puddles, x, z);
    out.grip = (h.grip ?? 1) * (dry ? 1 : (pool ? T.STORM_PUDDLE_GRIP : 1) * T.VARIANT_RAIN_GRIP_MULT);
    out.slide = dry ? 0 : pool ? T.STORM_PUDDLE_SLIDE : T.STORM_SLIDE;
    return out;
  };

  const swing = track.stepObstacles;
  track.stepObstacles = (raceTime: number): void => {
    swing?.(raceTime);
    storm.step(raceTime);
  };
  track.storm = storm;

  // ── Dessin, une fois par image.
  const hand = new THREE.Vector3();
  let blow = 0;
  track.addUpdater((dt, time) => {
    rain.update(time);
    // Manches à air et tracts : ils se lèvent dès l'annonce.
    blow += ((storm.warn > 0 ? 0.45 + 0.55 * Math.max(storm.warn, storm.force) : 0) - blow) * Math.min(1, dt * 5);
    papers.size.value = blow < 0.05 ? 0 : blow;
    papers.drift.x += storm.dirX * blow * 15 * dt;
    papers.drift.z += storm.dirZ * blow * 15 * dt;
    papers.drift.y = time % 1000;
    papers.mesh.visible = blow > 0.05;
    const yaw = Math.atan2(storm.dirX, storm.dirZ);
    for (let i = 0; i < socks.length; i++) {
      e.set(1.35 * (1 - blow) + 0.09 * blow * Math.sin(time * 9 + i), yaw + 0.12 * blow * Math.sin(time * 6 + i * 2), 0, 'YXZ');
      cloth.setMatrixAt(i, m.compose(socks[i], q.setFromEuler(e), sc.set(1, 1, 1)));
    }
    cloth.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < n; i++) {
      const post = storm.posts[i];
      const mark = storm.marks[i];
      const seat = seats[i];
      const w = storm.swing[i];
      const j = seat.slot;
      // Bras : au repos vers l'avant, armé loin en arrière, puis lancé.
      const lean = w <= 0 ? 0.9 : w < 1 ? 0.9 - 2.1 * Math.min(1, w * 1.6) : w < 2 ? Math.min(1.5, -1.2 + (w - 1) * 12) : 1.5 - (w - 2);
      e.set(lean, 0, 0);
      m.compose(p.set(SHOULDER[0], SHOULDER[1], SHOULDER[2]), q.setFromEuler(e), sc.set(1, 1, 1)).premultiply(seat.base);
      arms.setMatrixAt(i, m);
      hand.set(0, ARM + 0.25, 0).applyMatrix4(m);
      const ground = mark.position.y + 0.06;
      // Tarte ou sachet : dans la main pendant l'élan, puis en cloche.
      const thing = things[post.kind];
      if (w > 0 && w < 2) {
        const f = Math.max(0, w - 1);
        p.lerpVectors(hand, mark.position, f);
        p.y += 3 * f * (1 - f) * 2;
        e.set(f * 5, seat.yaw, f * 2);
        thing.setMatrixAt(j, m.compose(p, q.setFromEuler(e), sc.setScalar(1.35)));
      } else thing.setMatrixAt(j, zero);
      // Marque fixe, et anneau qui se referme dessus jusqu'à l'impact : ni l'une ni l'autre ne clignote.
      q.identity();
      if (mark.liveIn > 0 && mark.liveIn < Infinity) {
        const lead = T.STORM_THROW_WINDUP + T.STORM_THROW_FLIGHT;
        spots.setMatrixAt(i, m.compose(p.copy(mark.position).setY(ground), q, sc.setScalar(mark.radius * Math.min(1, (lead - mark.liveIn) * 6))));
        rings.setMatrixAt(i, m.compose(p, q, sc.setScalar(mark.radius * (1 + 0.9 * (mark.liveIn / lead)))));
      } else {
        spots.setMatrixAt(i, zero);
        rings.setMatrixAt(i, zero);
      }
      const a = storm.since[i];
      const left = mark.goneIn;
      if (a >= 0 && left > -0.3) {
        const s = mark.radius * Math.min(1, 0.4 + a * 6) * (left > 0 ? 1 : 1 + left / 0.3);
        splats[post.kind].setMatrixAt(j, m.compose(p.copy(mark.position).setY(ground), q, sc.set(s, 1, s)));
      } else splats[post.kind].setMatrixAt(j, zero);
      if (post.kind === 'flour')
        for (let d = 0; d < 3; d++) {
          const f = a / 0.9;
          if (a < 0 || f >= 1) {
            dust.setMatrixAt(j * 3 + d, zero);
            continue;
          }
          const s = 0.75 * Math.sin(Math.PI * Math.sqrt(f)) + 0.01;
          p.set(mark.position.x + Math.cos(d * 2.1 + i) * f * 1.1, ground + 0.3 + f * 1.3, mark.position.z + Math.sin(d * 2.1 + i) * f * 1.1);
          dust.setMatrixAt(j * 3 + d, m.compose(p, q, sc.setScalar(s)));
        }
    }
    for (const mesh of [arms, things.cream, things.flour, spots, rings, splats.cream, splats.flour, dust]) mesh.instanceMatrix.needsUpdate = true;
  });
  return storm;
}
