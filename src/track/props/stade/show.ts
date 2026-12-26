/**
 * Le Grand Stade — le spectacle : le toit s'ouvre, la demi-pelouse se soulève sur ses vérins, puis tout le monde danse.
 * Tout est fonction du seul temps de course (`updateShow`, `stepObstacles`) : identique en ligne, en replay et d'une
 * partie à l'autre. La chaussée ne bouge jamais ; ce qui bouge passe toujours à plus de 5 m au-dessus d'elle.
 */
import * as THREE from 'three';
import type { SoftObstacle } from '../../../core/types';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import { mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { facetBall, rollingCase, TONES, type Concert } from './concert';
import type { Bass } from './bass';
import type { Crowds } from './fans';
import { C, CLUBS, Part, person, frame, PropKit, ST, V, type Mats } from './kit';
import { GOAL, LAWN_LIFT, LAWN_TILT, lawnUp, LID, LID_THICK, PIT_Y, ROOF_SLIDE, roofOpen, SHOW } from './layout';
import { goal } from './pitch';
import { BOARD, boardState, type Board } from './signs';

const CX = (LID.x0 + LID.x1) / 2;
const CZ = (LID.z0 + LID.z1) / 2;
const HX = (LID.x1 - LID.x0) / 2;
const HZ = (LID.z1 - LID.z0) / 2;

/** Vérins : hors de la chaussée de la boîte (contrôlé par `track-stade.test.ts`). */
export const JACKS: ReadonlyArray<readonly [number, number]> = [[-24, -28], [-24, -78], [14, -14], [16, -34], [22, -74], [63, -74], [47, -98], [0, -97]];

/** Obstacles amortis : ballon géant du slalom ouest, tondeuse-robot. Il reste toujours plus de 6 m de libre d'un côté. */
export const BALL_R = 2.2;
export const MOWER_R = 1.5;
export interface Pose {
  x: number;
  z: number;
  vx: number;
  vz: number;
}
const BALL = { x: -42, z: 82, ax: 4.2, az: 11, w: 0.42 };
export function ballAt(time: number, out: Pose): Pose {
  const a = time * BALL.w;
  out.x = BALL.x + BALL.ax * Math.sin(a);
  out.z = BALL.z + BALL.az * Math.sin(2 * a);
  out.vx = BALL.ax * BALL.w * Math.cos(a);
  out.vz = 2 * BALL.az * BALL.w * Math.cos(2 * a);
  return out;
}
const MOWER = { x: -49, z: -26, az: 11, w: 0.3 };
export function mowerAt(time: number, out: Pose): Pose {
  const a = time * MOWER.w;
  out.x = MOWER.x;
  out.z = MOWER.z + MOWER.az * Math.sin(a);
  out.vx = 0;
  out.vz = MOWER.az * MOWER.w * Math.cos(a);
  return out;
}

const plain = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string): THREE.Mesh => {
  const m = new THREE.Mesh(geo, mat);
  m.name = `stade:${name}`;
  m.userData.bankAware = true;
  return m;
};

/** Demi-pelouse : gazon et lignes, tranche lumineuse, treillis et projecteurs dessous ; centrée sur son pivot. */
function lawn(mats: Mats, concert: boolean): THREE.Group {
  const p = new Part('demi-pelouse', 'pelouse');
  const n = 12;
  for (let i = 0; i < n; i++) p.flat(-HX, HX, -HZ + (2 * HZ * i) / n, -HZ + (2 * HZ * (i + 1)) / n, 0, i % 2 ? ST.grass : ST.grassDark);
  p.shell.quad(V(-HX, -LID_THICK, -HZ), V(HX, -LID_THICK, -HZ), V(HX, -LID_THICK, HZ), V(-HX, -LID_THICK, HZ), V(0, -9, 0), C(0x3a3570));
  const side = (ax: number, az: number, bx: number, bz: number): void => p.shell.quad(V(ax, -LID_THICK, az), V(bx, -LID_THICK, bz), V(bx, 0, bz), V(ax, 0, az), V((ax + bx) * 2, 0, (az + bz) * 2), C(0x8a5a3a), undefined, C(ST.grass));
  side(-HX, -HZ, -HX, HZ);
  side(HX, -HZ, HX, HZ);
  side(-HX, -HZ, HX, -HZ);
  side(-HX, HZ, HX, HZ);
  const line = (x0: number, z0: number, x1: number, z1: number): void => p.flat(Math.min(x0, x1) - 0.25, Math.max(x0, x1) + 0.25, Math.min(z0, z1) - 0.25, Math.max(z0, z1) + 0.25, 0.05, ST.line);
  const [lx, lz] = [1 - CX, -112 - CZ];
  line(-HX, HZ - 0.6, HX, HZ - 0.6);
  line(-HX, lz, 62 - CX, lz);
  line(62 - CX, lz, 62 - CX, HZ);
  line(lx - 23, lz, lx - 23, lz + 27);
  line(lx + 23, lz, lx + 23, lz + 27);
  line(lx - 23, lz + 27, lx + 23, lz + 27);
  for (let i = 0; i < 18; i++) {
    const q = (k: number, r: number): THREE.Vector3 => V(lx - r * Math.cos((k / 18) * Math.PI), 0.05, HZ - 0.6 - r * Math.sin((k / 18) * Math.PI));
    p.shell.quad(q(i, 23.7), q(i + 1, 23.7), q(i + 1, 24.3), q(i, 24.3), V(lx, 3, HZ - 12), C(ST.line));
  }
  if (!concert) {
    goal(p, lx, 0, lz + 0.4, 0, 1.1);
    // jardinier imperturbable, qui arrose sa pelouse pendant qu'elle monte
    const m = frame(-26, 0, 34, 0.3, 2.4);
    person(p.solid, m, { shirt: ST.mintDark, pants: 0x3c4a86, hat: ST.yellow });
    p.solid.beam(V(0.4, 1.5, 0.2).applyMatrix4(m), V(0.6, 1.2, 1.3).applyMatrix4(m), 0.45, ST.red);
    p.solid.cyl(0.6, 0.8, 1.6, 0.4, 0.8, ST.red, m);
  }
  // sous-face : poutres et projecteurs de fête
  for (let i = 0; i < 6; i++) p.solid.box(0, -LID_THICK - 0.5, -HZ + 10 + i * 19, 2 * HX - 2, 0.5, 0.7, ST.steelDark);
  for (let i = 0; i < 24; i++) p.glow.prim('dome', -HX + 8 + (i % 6) * 15.6, -LID_THICK - 0.45, -HZ + 10 + Math.floor(i / 6) * 38 * 0.84, 1, 0.7, 1, [ST.pink, 0x4fd8ff, ST.fry, ST.mint][(i + (i >> 2)) % 4], 0, undefined, Math.PI);
  // plafond lumineux de la boîte, en grands carreaux
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) p.pane(V(-HX + (i + 0.5) * (HX / 3), -LID_THICK - 0.04, -HZ + (j + 0.5) * (HZ / 3)), V(0, -1, 0), V(1, 0, 0), HX / 3 - 1.2, HZ / 3 - 1.2, [0x5a3fb8, 0x3a55b0, 0x7a3f9c, 0x3f3a94][(i + j * 2) % 4]);
  // liseré lumineux de la tranche : on voit la pelouse monter de partout
  for (const s of [-1, 1]) {
    p.glow.box(s * (HX + 0.1), -0.55, 0, 0.25, 0.35, 2 * HZ, ST.yellow);
    p.glow.box(0, -0.55, s * (HZ + 0.02), 2 * HX, 0.35, 0.25, ST.yellow);
  }
  // boule à facettes au-dessus de la scène
  const b = V(22 - CX, -4.1, -55 - CZ);
  p.solid.beam(V(b.x, -LID_THICK, b.z), b, 0.16, ST.steel);
  for (let r = 0; r < 6; r++)
    for (let i = 0; i < 10; i++) {
      const [a, e] = [((i + (r % 2) / 2) / 10) * Math.PI * 2, -1.2 + r * 0.48];
      const nrm = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
      p.pane(b.clone().addScaledVector(nrm, 1.5), nrm, V(-nrm.z, 0, nrm.x).normalize(), 0.85 * Math.cos(e) + 0.1, 0.62, [ST.white, ST.cool, ST.pink, 0xb9c4e8][(i * 3 + r) % 4]);
    }
  const g = new THREE.Group();
  g.name = 'stade:demi-pelouse';
  g.userData.bankAware = true;
  g.add(...p.build(mats));
  return g;
}

/** Moitié de toit (l'autre est tournée d'un demi-tour) : panneaux, nervures, lignes de lumière dessous. */
function roofHalf(): { solid: THREE.BufferGeometry; glow: THREE.BufferGeometry } {
  const [k, l] = [new PropKit(), new PropKit()];
  for (let i = 0; i < 10; i++) k.box(35, 51.2, -119 + i * 26, 70, 0.9, 26, i % 2 ? 0x4b5798 : 0x3d4884);
  for (let i = 0; i < 11; i++) k.box(35, 50.6, -132 + i * 26, 70, 0.7, 0.8, ST.steel);
  k.box(0.9, 50.4, -2, 1.8, 1.9, 262, ST.steel);
  for (let i = 0; i < 10; i++) l.box(35, 51, -119 + i * 26, 56, 0.2, 1.1, i % 2 ? ST.cool : ST.lampHot);
  l.box(2.3, 50.9, -2, 0.5, 0.25, 258, ST.yellow);
  return { solid: k.batch.build(), glow: l.batch.build() };
}

/** Mascotte « Huit-Gants », pieuvre gardienne de but. */
function mascot(): THREE.BufferGeometry {
  const k = new PropKit();
  const [skin, dark] = [0xff7a9c, 0xd9547c];
  k.prim('dome', 0, 3.1, 0, 2, 2.5, 1.8, skin);
  k.prim('dome', 0, 3.15, 0, 2, 1.3, 1.8, skin, 0, undefined, Math.PI);
  for (const s of [-1, 1]) {
    k.prim('dome', s * 0.75, 3.7, 1.35, 0.6, 0.7, 0.4, ST.white);
    k.prim('dome', s * 0.75, 3.72, 1.35, 0.6, 0.6, 0.4, ST.white, 0, undefined, Math.PI);
    k.box(s * 0.68, 3.55, 1.72, 0.3, 0.45, 0.12, ST.black);
  }
  k.box(0, 2.75, 1.68, 0.9, 0.22, 0.12, ST.black);
  k.cyl(0, 5.2, 0, 1.35, 0.7, ST.yellow);
  k.box(0, 5.2, 1.3, 1.9, 0.18, 1.2, ST.yellow);
  for (let i = 0; i < 8; i++) {
    const s = i < 4 ? -1 : 1;
    const e = (i % 4) / 3;
    const elbow = V(s * (2.6 + e * 0.5), 1.1 + e * 2.7, 0.5);
    const hand = V(s * (3.4 + Math.sin(e * 3) * 0.9), 0.5 + e * 5, 0.8);
    k.beam(V(s * 0.9, 2.2 + e * 0.8, 0.2), elbow, 0.62, i % 2 ? skin : dark, true);
    k.beam(elbow, hand, 0.5, i % 2 ? skin : dark, true);
    k.prim('box', hand.x, hand.y + 0.2, hand.z, 1.15, 1.2, 0.6, CLUBS[i % 2][i % 4 < 2 ? 0 : 1], 0, undefined, 0, -s * 0.3);
  }
  return k.batch.build();
}

function ballGeo(): THREE.BufferGeometry {
  const k = new PropKit();
  const g = new THREE.IcosahedronGeometry(BALL_R, 2);
  const pos = g.getAttribute('position');
  const patches = new THREE.IcosahedronGeometry(1, 0).getAttribute('position');
  const [c, d] = [new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < pos.count; i += 3) {
    c.set(0, 0, 0);
    for (let j = 0; j < 3; j++) c.add(d.fromBufferAttribute(pos, i + j));
    c.normalize();
    let best = 0;
    for (let j = 0; j < patches.count; j++) best = Math.max(best, c.dot(d.fromBufferAttribute(patches, j).normalize()));
    const col = C(best > 0.93 ? ST.violet : ST.white);
    k.batch.tri(V(pos.getX(i), pos.getY(i), pos.getZ(i)), V(pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1)), V(pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2)), col, c.clone());
  }
  return k.batch.build();
}
function mowerGeo(): THREE.BufferGeometry {
  const k = new PropKit();
  k.box(0, 0.35, 0, 2.4, 0.9, 3, ST.red);
  k.box(0, 1.25, -0.4, 1.9, 0.5, 1.8, ST.yellow);
  for (const x of [-1.25, 1.25]) for (const z of [-0.9, 0.9]) k.prim('cyl8', x, 0.5, z, 0.5, 0.35, 0.5, ST.black, 0, undefined, 0, Math.PI / 2);
  for (const s of [-1, 1]) {
    k.prim('dome', s * 0.5, 1.7, 0.6, 0.34, 0.42, 0.3, ST.white);
    k.box(s * 0.5, 1.78, 0.88, 0.16, 0.2, 0.1, ST.black);
  }
  k.cyl(0, 1.7, -0.9, 0.07, 1.6, ST.steel, undefined, 6);
  k.box(0.45, 2.8, -0.9, 0.9, 0.6, 0.08, ST.fry);
  return k.batch.build();
}

/** Arbitres géants (×2,8) ; le bras au carton est à part. */
const REFS: ReadonlyArray<readonly [number, number, number]> = [[18, 91, 1.16], [-27, 58, -2.4]];
const REF_S = 2.8;
function refArm(): THREE.BufferGeometry {
  const k = new PropKit();
  k.box(0, 0, 0, 0.26, 0.95, 0.28, ST.yellow);
  k.box(0, 0.95, 0, 0.24, 0.25, 0.26, 0xf0c49a);
  k.box(0, 1.15, 0, 0.75, 1, 0.08, ST.red);
  return k.batch.build();
}

/** Confettis : pluie en boucle calculée par la carte graphique. */
const CONFETTI = 420;
function confetti(time: { value: number }): THREE.Mesh {
  const rng = mulberry32(9);
  const pos = new Float32Array(CONFETTI * 9);
  const col = new Float32Array(CONFETTI * 9);
  const seed = new Float32Array(CONFETTI * 12);
  const tones = [ST.violet, ST.mint, ST.orange, ST.teal, ST.fry, ST.pink].map(C);
  for (let i = 0; i < CONFETTI; i++) {
    const c = tones[i % tones.length];
    const s = [-62 + rng() * 124, rng(), -110 + rng() * 215, rng()];
    for (let k = 0; k < 3; k++) {
      pos.set([k === 1 ? 0.55 : 0, k === 2 ? 0.8 : 0, 0], i * 9 + k * 3);
      col.set([c.r, c.g, c.b], i * 9 + k * 3);
      seed.set(s, i * 12 + k * 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uConfT = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uConfT;\nattribute vec4 aSeed;')
      .replace('#include <begin_vertex>', [
        'float ca = uConfT * ( 1.5 + aSeed.w * 2.0 ) + aSeed.y * 40.0;',
        'vec3 transformed = vec3( position.x * cos( ca ) - position.y * sin( ca ), ( position.x * sin( ca ) + position.y * cos( ca ) ) * 0.8, position.y * sin( ca * 0.7 ) );',
        'transformed += vec3( aSeed.x + sin( ca * 0.4 ) * 2.0, 46.0 * ( 1.0 - fract( aSeed.y + uConfT * 0.075 ) ) + 0.3, aSeed.z );',
      ].join('\n'));
  };
  mat.customProgramCacheKey = () => 'ek-stade-confetti';
  const mesh = plain(g, mat, 'confettis');
  mesh.frustumCulled = false;
  mesh.visible = false;
  return mesh;
}

/** Faisceaux des projecteurs, qui balaient une fois le toit ouvert. */
const BEAMS = 8;
function beamGeo(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const [n, len, r] = [8, 62, 5];
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
    pos.push(0, 0, 0, r * Math.cos(a), -len, r * Math.sin(a), r * Math.cos(b), -len, r * Math.sin(b));
    col.push(0.5, 0.5, 0.5, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

export interface Show {
  /** Ouverture du toit et hauteur de la demi-pelouse affichées (tests, captures). */
  readonly state: { roof: number; lawn: number };
}

/** `night` : soir de concert ; ni arbitres ni gardienne, la scène monte avec la pelouse, le ballon et la tondeuse changent d'habit. */
export function installShow(track: BuiltTrack, mats: Mats, crowds: Crowds, board: Board, night?: { readonly concert: Concert; readonly bass: Bass }): Show {
  const state = { roof: -1, lawn: -1 };
  const { decor } = track;
  const lid = lawn(mats, night !== undefined);
  if (night) lid.add(...night.concert.onLid);
  lid.position.set(CX, 0, CZ);
  decor.add(lid);

  const half = roofHalf();
  const roof = [new THREE.InstancedMesh(half.solid, mats.toon, 2), new THREE.InstancedMesh(half.glow, mats.glow, 2)];
  roof.forEach((m, i) => (m.name = i ? 'stade:toit-lueurs' : 'stade:toit-mobile'));

  const [jk, jr] = [new PropKit(), new PropKit()];
  jk.cyl(0, 0, 0, 1.25, 3.4, ST.yellow);
  jk.cyl(0, 3.4, 0, 1.45, 0.5, ST.black);
  jk.cyl(0, 0, 0, 2, 0.5, ST.black);
  jr.cyl(0, 0, 0, 0.75, 1, ST.steel);
  const jackBase = new THREE.InstancedMesh(jk.batch.build(), mats.toon, JACKS.length);
  const jackRod = new THREE.InstancedMesh(jr.batch.build(), mats.toon, JACKS.length);
  jackBase.name = 'stade:verins-pieds';
  jackRod.name = 'stade:verins-tiges';
  const m4 = new THREE.Matrix4();
  JACKS.forEach(([x, z], i) => jackBase.setMatrixAt(i, m4.makeTranslation(x, PIT_Y - 0.1, z)));

  const refs = new PropKit();
  const calls = night ? [] : REFS;
  for (const [x, z, ry] of calls) {
    const m = frame(x, -0.05, z, ry, REF_S);
    person(refs, m, { shirt: ST.yellow, shirt2: ST.black, pants: ST.black });
    refs.beam(V(-0.55, 1.75, 0).applyMatrix4(m), V(-0.75, 0.95, 0.1).applyMatrix4(m), 0.26 * REF_S, ST.yellow);
    refs.prim('cyl6', 0, 1.98, 0.5, 0.09, 0.3, 0.09, ST.red, 0, m, Math.PI / 2);
  }
  const refBodies = plain(refs.batch.build(), mats.toon, 'arbitres');
  const arms = new THREE.InstancedMesh(refArm(), mats.toon, Math.max(1, calls.length));
  arms.name = 'stade:cartons';
  const shoulders = calls.map(([x, z, ry]) => frame(x, -0.05, z, ry, REF_S).multiply(new THREE.Matrix4().makeTranslation(0.6, 1.65, 0)));

  const keeper = plain(mascot(), mats.toon, 'mascotte');
  const ball = night ? plain(facetBall(BALL_R), mats.glow, 'boule') : plain(ballGeo(), mats.toon, 'ballon');
  const mower = night ? plain(rollingCase(), mats.toon, 'caisse') : plain(mowerGeo(), mats.toon, 'tondeuse');
  const clock = { value: 0 };
  const paper = confetti(clock);
  const rays = new THREE.InstancedMesh(beamGeo(), mats.halo.clone(), BEAMS);
  rays.name = 'stade:faisceaux';
  rays.renderOrder = 3;
  const rayMat = rays.material as THREE.MeshBasicMaterial;
  const tones = [ST.violet, ST.mint, ST.orange, 0x4fd8ff, ST.pink, ST.fry, ST.mint, ST.orange];
  const tint = new THREE.Color();
  const next = new THREE.Color();
  for (let i = 0; i < BEAMS; i++) rays.setColorAt(i, tint.setHex(tones[i]));
  for (const m of [...roof, jackBase, jackRod, arms, rays]) {
    m.userData.bankAware = true;
    m.frustumCulled = false;
  }
  if (night) decor.add(...night.concert.fixed);
  else decor.add(refBodies, arms, keeper);
  decor.add(...roof, jackBase, jackRod, ball, mower, paper, rays, board.mesh, ...crowds.meshes);

  // --- Obstacles : positions fixées au pas de simulation
  const pose: Pose = { x: 0, z: 0, vx: 0, vz: 0 };
  const soft = (): SoftObstacle => ({ vx: 0, vz: 0, sx: 0, sz: 0 });
  const obstacles = [
    { position: new THREE.Vector3(), radius: BALL_R, soft: soft() },
    { position: new THREE.Vector3(), radius: MOWER_R, soft: soft() },
  ];
  const paths = [ballAt, mowerAt];
  let rolling = true;
  const step = (time: number): void => {
    for (let i = 0; i < 2; i++) {
      paths[i](time, pose);
      const o = obstacles[i];
      o.position.set(pose.x, rolling ? 0.6 : -500, pose.z);
      o.soft.vx = pose.vx;
      o.soft.vz = pose.vz;
      // glissement vers le côté le plus large
      o.soft.sx = i === 0 && pose.x > BALL.x ? -1 : 1;
      o.soft.sz = 0;
    }
  };
  track.movingObstacles = [...(track.movingObstacles ?? []), ...obstacles];
  const before = track.stepObstacles?.bind(track);
  track.stepObstacles = (time) => {
    before?.(time);
    step(time);
    night?.bass.step(time, rolling);
  };

  track.setRoadHazards = (on) => {
    rolling = ball.visible = mower.visible = on;
    step(0);
    night?.bass.step(0, on);
  };

  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  const [vp, vs] = [new THREE.Vector3(), new THREE.Vector3()];
  const half2 = Math.PI;
  const place = (r: number, l: number): void => {
    if (r !== state.roof) {
      state.roof = r;
      for (const mesh of roof) {
        mesh.setMatrixAt(0, m4.makeTranslation(r * ROOF_SLIDE, 0, 0));
        mesh.setMatrixAt(1, m4.makeRotationY(half2).setPosition(-r * ROOF_SLIDE, 0, -4));
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    if (l === state.lawn) return;
    state.lawn = l;
    const [y, tilt] = [LAWN_LIFT * l, LAWN_TILT * l];
    lid.position.y = y - 0.02;
    lid.rotation.x = -tilt;
    for (let i = 0; i < JACKS.length; i++) {
      const [x, z] = JACKS[i];
      const topY = y + (z - CZ) * Math.sin(tilt) - LID_THICK;
      jackRod.setMatrixAt(i, m4.makeScale(1, topY - PIT_Y - 0.5, 1).setPosition(x, PIT_Y + 0.5, z));
    }
    jackRod.instanceMatrix.needsUpdate = true;
  };
  const visual = (time: number): void => {
    place(roofOpen(time), lawnUp(time));
    board.show(boardState(time));
    crowds.update(time);
    clock.value = time;
    const calm = reducedMotionActive();
    paper.visible = time > SHOW.party && !calm;
    night?.concert.update(time, calm);
    // ballon : roule sans glisser, à peu près
    ballAt(time, pose);
    ball.position.set(pose.x, BALL_R, pose.z);
    ball.rotation.set(pose.z / BALL_R, 0, -pose.x / BALL_R);
    mowerAt(time, pose);
    mower.position.set(pose.x, 0, pose.z);
    mower.rotation.y = pose.vz >= 0 ? 0 : Math.PI;
    if (!night) {
      keeper.position.set(GOAL[0] + 3.2 * Math.sin(time * 1.1), 0.5 + 0.5 * Math.abs(Math.sin(time * 2.2)), GOAL[1] - 0.6);
      keeper.rotation.z = -0.12 * Math.cos(time * 1.1);
      // carton : levé 2,4 s sur 5
      for (let i = 0; i < calls.length; i++) {
        const c = (time + i * 2.1) % 5;
        const up = Math.min(1, Math.max(0, Math.min(c * 3, (3 - c) * 3)));
        arms.setMatrixAt(i, m4.makeRotationFromEuler(e.set(2.5 * (1 - up), 0, -0.15)).premultiply(shoulders[i]));
      }
      arms.instanceMatrix.needsUpdate = true;
    }
    const l = night ? 0.55 + 0.45 * state.lawn : state.lawn;
    rays.visible = l > 0.02;
    if (!rays.visible) return;
    rayMat.opacity = 0.75 * l;
    if (night) {
      const tone = night.concert.lights.tone.value;
      const k = Math.floor(tone);
      for (let i = 0; i < BEAMS; i++) rays.setColorAt(i, tint.setHex(TONES[(i + k) % 4]).lerp(next.setHex(TONES[(i + k + 1) % 4]), tone - k));
      rays.instanceColor!.needsUpdate = true;
    }
    for (let i = 0; i < BEAMS; i++) {
      const s = i % 2 ? 1 : -1;
      const a = calm ? i : time * 0.5 + i * 1.7;
      e.set(0.35 * Math.sin(a), 0, s * (0.55 + 0.3 * Math.cos(a * 0.8)));
      rays.setMatrixAt(i, m4.compose(vp.set(s * 66, 47, -96 + i * 26), q.setFromEuler(e), vs.set(1, 1, 1)));
    }
    rays.instanceMatrix.needsUpdate = true;
  };
  track.updateShow = (time) => visual(Math.max(0, time));
  step(0);
  visual(0);
  return { state };
}
/** Nombre de messages du tableau (tests). */
export const BOARD_COUNT = BOARD.length;
