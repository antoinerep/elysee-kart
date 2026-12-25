/**
 * Paris — « La douane du canal » (DESIGN §7.6.1) : péage des quais, entre la Tour Eiffel et le pont-tunnel. Portique à deux
 * voies (payante à gauche ; à droite, passage libre : ouverture étroite entre un fût et une barrière baissée, puis un fût en travers), guérite, petite écluse et douanier inventé à pistolet à eau.
 * Règle du jeu : `src/coins/Toll.ts`. Absent de la variante « jour de grève » (le cortège tient la rue).
 * Repère local : origine au milieu de la chaussée sous le portique, x = sens de la course, y = haut, z = droite.
 */
import * as THREE from 'three';
import type { TrackToll } from '../../../core/types';
import { TOLL_BAR_RADIUS, TOLL_BAR_SLANT, TOLL_BLOCK_AFTER, TOLL_BLOCK_OFFSET, TOLL_DRUM_RADIUS, TOLL_GATE_WIDTH } from '../../../physics/tuning';
import { TOLL_PAID } from '../../../coins/Toll';
import { GeometryBatch, type BuiltTrack } from '../../TrackBuilder';
import type { AtlasCell } from '../common/facadeAtlas';
import { buildSigns, type SignSpec } from './agency';
import { PARIS, ParisKit, UP, frameAt } from './kit';

export const DOUANE = {
  /** Portique : distance (m) après le repère `eiffel` (pads sous la tour à 56, pont-tunnel à 182). */
  at: 138,
  /** Latéral (m) de la limite entre les deux voies, et milieu du passage libre. */
  split: 4.8,
  free: 4.8 + TOLL_DRUM_RADIUS + TOLL_GATE_WIDTH / 2,
  /** Ligne des bots sur la voie payante. */
  pay: 0.5,
  /** Fût avant le portique, douanier et guérite après (m) : on le voit agir en face de soi. */
  drumX: -6,
  officerX: 17,
  officerLat: -11,
} as const;

const BLUE = 0x2456b8;
const NAVY = 0x1b2f5e;
const SIGN_Y = 6.4;

export const DOUANE_CELLS: Record<string, AtlasCell> = {
  douane: {
    w: 330, h: 62, mw: 330, mh: 62,
    paint: (p) => {
      p.rect(0, 0, 330, 62, '#f8f8f8');
      p.rect(3, 3, 327, 59, '#2456b8');
      p.text('DOUANE DU CANAL', 165, 42, 25, 300, '#ffffff', 'bold', 'sans-serif');
      p.text('Passage : 5 pièces', 165, 17, 20, 300, '#ffd84d', 'bold', 'sans-serif');
    },
  },
  libre: {
    w: 124, h: 62, mw: 124, mh: 62,
    paint: (p) => {
      p.rect(0, 0, 124, 62, '#f8f8f8');
      p.rect(3, 3, 121, 59, '#2f8f4a');
      p.text('PASSAGE', 62, 42, 22, 108, '#ffffff', 'bold', 'sans-serif');
      p.text('LIBRE', 62, 19, 22, 108, '#ffffff', 'bold', 'sans-serif');
    },
  },
  merci: {
    w: 100, h: 50, mw: 100, mh: 50,
    paint: (p) => {
      p.rect(0, 0, 100, 50, '#2456b8');
      p.rect(4, 4, 96, 46, '#ffffff');
      p.text('MERCI !', 50, 25, 24, 86, '#2456b8', 'bold', 'sans-serif');
    },
  },
};

/** Repère du portique à l'abscisse `s`. */
export function douaneFrame(track: BuiltTrack, s: number): THREE.Matrix4 {
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  track.spline.frameAt(s, p, t, r);
  t.y = 0;
  return new THREE.Matrix4().makeBasis(t.normalize(), UP, r).setPosition(p);
}

const at = (m: THREE.Matrix4, x: number, y: number, z: number, yaw = 0): THREE.Matrix4 => new THREE.Matrix4().multiplyMatrices(m, frameAt(x, y, z, yaw));

/** Décor fixe, fondu dans les props, les marquages et les enseignes de Paris : aucun dessin en plus. */
export function addDouaneDecor(kit: ParisKit, props: GeometryBatch, decal: GeometryBatch, signs: SignSpec[], f: THREE.Matrix4, wall: number, road: number): void {
  const { box, cyl, cone4 } = kit;
  const D = DOUANE;
  // portique : deux mâts hors des murs, poutre rayée
  const post = wall + 0.9;
  for (const z of [-post, post]) {
    kit.put(props, f, box, 0, 3.6, z, 0.7, 8.4, 0.7, PARIS.white);
    kit.put(props, f, box, 0, 1, z, 0.9, 2, 0.9, BLUE);
  }
  const n = 7;
  for (let i = 0; i < n; i++) kit.put(props, f, box, 0, 7.75, -post + ((i + 0.5) * 2 * post) / n, 0.5, 0.45, (2 * post) / n, i % 2 ? BLUE : PARIS.white);
  const pay = (D.split - road) / 2;
  signs.push({ cell: 'douane', w: 13.4, h: 2.5, at: at(f, -0.35, SIGN_Y, pay, -Math.PI / 2) });
  signs.push({ cell: 'libre', w: 5, h: 2.5, at: at(f, -0.35, SIGN_Y, D.free + 0.5, -Math.PI / 2) });
  kit.put(props, f, box, -0.1, SIGN_Y, pay, 0.3, 2.7, 13.6, NAVY);
  kit.put(props, f, box, -0.1, SIGN_Y, D.free + 0.5, 0.3, 2.7, 5.2, NAVY);

  // guérite, marchepied et barrière levée
  const g = at(f, D.officerX + 3.4, 0, D.officerLat - 2.3);
  kit.put(props, g, box, 0, 1.7, 0, 2.4, 3.4, 2.2, BLUE);
  kit.put(props, g, box, 0, 0.5, 0, 2.5, 0.35, 2.3, PARIS.white);
  kit.put(props, g, box, 0, 2.2, 0, 2.46, 1, 1.5, PARIS.window);
  kit.put(props, g, box, 0, 2.2, 0, 1.6, 1, 2.26, PARIS.window);
  kit.put(props, g, cone4, 0, 4, 0, 2.1, 1.2, 2.1, PARIS.zinc, Math.PI / 4);
  kit.put(props, g, box, 0, 5.1, 0, 0.1, 1.8, 0.1, PARIS.white);
  for (const [k, c] of [BLUE, PARIS.white, PARIS.red].entries()) kit.put(props, g, box, 0.25 + k * 0.4, 5.6, 0, 0.4, 0.8, 0.06, c);
  kit.put(props, f, cyl, D.officerX, 0.2, D.officerLat, 1.3, 0.4, 1.3, PARIS.stoneShade);
  kit.put(props, f, box, D.officerX + 5.6, 0.7, D.officerLat + 0.4, 0.6, 1.4, 0.6, NAVY);
  for (let k = 0; k < 4; k++) {
    const u = 0.65 + k * 1.5;
    kit.put(props, f, box, D.officerX + 5.6, 1.3 + u * 0.97, D.officerLat + 0.4 + u * 0.26, 0.22, 1.52, 0.22, k % 2 ? PARIS.red : PARIS.white, 0, 0.26);
  }

  // écluse : deux bajoyers, portes en V et leurs volants, au bord de l'eau
  const e = at(f, D.officerX - 9, 0, -wall - 1);
  for (const x of [-4.5, 4.5]) {
    kit.put(props, e, box, x, 0, -4, 1.8, 3.4, 9, PARIS.stoneShade);
    kit.put(props, e, box, x, 1.8, -4, 2.1, 0.25, 9.3, PARIS.stoneLight);
    kit.put(props, e, box, x, 2.5, -1.2, 0.18, 1.2, 0.18, PARIS.iron);
    kit.put(props, e, cyl, x, 3, -1.2, 0.75, 0.12, 0.75, PARIS.red, 0, Math.PI / 2);
    const s = Math.sign(x);
    kit.put(props, e, box, s * 1.9, 0.2, -4.6, 4, 3, 0.35, PARIS.bouquiniste, s * 0.3);
    kit.put(props, e, box, s * 1.9, 1.8, -4.6, 4.2, 0.2, 0.7, PARIS.white, s * 0.3);
  }

  // marquages : ligne de péage, zébras devant le fût, flèches vertes du passage libre
  const c = new THREE.Color();
  const P = (x: number, z: number): THREE.Vector3 => new THREE.Vector3(x, 0.03, z).applyMatrix4(f);
  const paint = (x0: number, z0: number, x1: number, z1: number, hex: number, skew = 0): void =>
    decal.quad(P(x0, z0), P(x1, z0), P(x1 + skew, z1), P(x0 + skew, z1), c.setHex(hex), UP);
  const cells = 12;
  const w = (D.split + road) / cells;
  for (let i = 0; i < cells; i++) for (const r of [0, 1]) paint(-0.6 + r * 0.6, -road + i * w, r * 0.6, -road + (i + 1) * w, (i + r) % 2 ? 0x2456b8 : 0xf8f8f8);
  for (let i = 0; i < 8; i++) {
    const x = D.drumX - 1.5 - i * 2.4;
    const h = 0.55 * (1 - i / 9);
    paint(x - 1.2, D.split - h, x, D.split + h, 0xffc93c, 0.5);
  }
  for (const x of [-22, -13, -3]) {
    const z = D.free;
    decal.tri(P(x + 1.6, z), P(x, z - 0.9), P(x, z + 0.9), c.setHex(0x3fbf62), UP);
    paint(x - 2, z - 0.32, x, z + 0.32, 0x3fbf62);
  }
}

/** Douanier de fantaisie, un seul maillage : uniforme bleu, casquette, grosse moustache, pistolet à eau de jouet. Regarde vers +z. */
function officerGeometry(kit: ParisKit): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const I = new THREE.Matrix4();
  const round = new THREE.SphereGeometry(1, 8, 6);
  const ball = new THREE.IcosahedronGeometry(1, 0);
  const { box, cyl } = kit;
  const skin = 0xe3a77c;
  const hair = 0x5a3420;
  for (const s of [-1, 1]) {
    kit.put(b, I, box, s * 0.3, 0.12, 0.1, 0.42, 0.24, 0.75, 0x20222a);
    kit.put(b, I, cyl, s * 0.28, 0.65, 0, 0.25, 1, 0.25, NAVY);
    kit.put(b, I, box, s * 0.68, 2.12, 0, 0.42, 0.12, 0.45, PARIS.gold); // épaulettes
    kit.put(b, I, ball, s * 0.2, 2.86, 0.5, 0.09, 0.12, 0.06, 0x1a1a1a);
    kit.put(b, I, box, s * 0.21, 3.03, 0.5, 0.26, 0.06, 0.08, hair, 0, 0, s * -0.15);
    kit.put(b, I, ball, s * 0.27, 2.5, 0.54, 0.38, 0.17, 0.18, hair, 0, 0, s * -0.25); // moustache
    kit.put(b, I, ball, s * 0.62, 2.58, 0.46, 0.13, 0.12, 0.1, hair);
  }
  kit.put(b, I, round, 0, 1.6, 0.05, 0.68, 0.8, 0.58, BLUE);
  kit.put(b, I, cyl, 0, 1.18, 0.04, 0.63, 0.16, 0.56, PARIS.white);
  kit.put(b, I, box, 0, 1.18, 0.6, 0.24, 0.2, 0.08, PARIS.gold);
  for (const y of [1.5, 1.75, 2]) kit.put(b, I, ball, 0, y, 0.6 - (y - 1.5) * 0.25, 0.06, 0.06, 0.06, PARIS.gold);
  kit.put(b, I, round, 0, 2.75, 0, 0.55, 0.58, 0.52, skin);
  kit.put(b, I, ball, 0, 2.68, 0.56, 0.13, 0.13, 0.14, 0xd98a66);
  // casquette
  kit.put(b, I, cyl, 0, 3.15, 0, 0.56, 0.24, 0.55, NAVY);
  kit.put(b, I, cyl, 0, 3.36, 0.02, 0.74, 0.22, 0.7, BLUE);
  kit.put(b, I, box, 0, 3.07, 0.6, 0.85, 0.07, 0.45, 0x20222a, 0, 0.2);
  kit.put(b, I, ball, 0, 3.22, 0.56, 0.12, 0.12, 0.05, PARIS.gold);
  // bras tendus et pistolet à eau : corps orange, réservoir jaune, embout vert
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  kit.beam(b, I, V(-0.72, 1.98, 0.05), V(-0.12, 1.72, 0.85), 0.27, BLUE);
  kit.beam(b, I, V(0.72, 1.98, 0.05), V(0.14, 1.74, 1.2), 0.27, BLUE);
  kit.put(b, I, ball, -0.1, 1.7, 0.92, 0.17, 0.17, 0.17, PARIS.white);
  kit.put(b, I, ball, 0.12, 1.72, 1.28, 0.17, 0.17, 0.17, PARIS.white);
  kit.put(b, I, box, 0, 1.9, 1.25, 0.32, 0.36, 1.5, 0xff7a1a);
  kit.put(b, I, box, 0, 1.62, 0.85, 0.24, 0.5, 0.26, 0xff7a1a, 0, 0.25);
  kit.put(b, I, cyl, 0, 2.28, 1.1, 0.25, 0.9, 0.25, 0xffe14a, 0, Math.PI / 2);
  kit.put(b, I, cyl, 0, 1.94, 2.15, 0.13, 0.4, 0.13, 0x35d07a, 0, Math.PI / 2);
  round.dispose();
  ball.dispose();
  return b.build();
}

/** Taille du douanier (la figure fait 3,5 m avant échelle : même exagération que les pilotes, lisible depuis la tour). */
const SCALE = 1.35;
const DROPS = 12;
/** Durée (s) du jet, du panneau « Merci » et du retour au repos. */
const JET_TIME = 0.75;
const THANKS_TIME = 1.3;

/** Douanier, jet, panneau et fût ; pose `track.toll` et complète `setRoadHazards`. */
export function installDouane(track: BuiltTrack & { movingObstacles: { position: THREE.Vector3; radius: number }[] }, s: number): void {
  const D = DOUANE;
  const f = douaneFrame(track, s);
  const kit = new ParisKit();
  const local = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(f);
  const mat = track.materials.structure;
  const mesh = (geo: THREE.BufferGeometry, name: string): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = true;
    track.decor.add(m);
    return m;
  };

  const officer = mesh(officerGeometry(kit), 'douanier');
  const base = local(D.officerX, 0.4, D.officerLat);
  officer.position.copy(base);
  officer.scale.setScalar(SCALE);
  const rest = local(-10, 0.4, 0).sub(base);
  const restYaw = Math.atan2(rest.x, rest.z);
  officer.rotation.y = restYaw;

  // Obstacles du passage libre, un seul maillage : fût de séparation, barrière baissée jusqu'au mur, fût en travers de la sortie.
  const blocks = new GeometryBatch();
  const solid: { position: THREE.Vector3; radius: number }[] = [];
  const R = TOLL_DRUM_RADIUS;
  for (const [x, z] of [[D.drumX, D.split], [TOLL_BLOCK_AFTER, D.free + TOLL_BLOCK_OFFSET]] as const) {
    kit.put(blocks, f, kit.cyl, x, 0.8, z, R, 1.6, R, 0xff7a1a);
    kit.put(blocks, f, kit.cyl, x, 0.95, z, R * 1.04, 0.45, R * 1.04, PARIS.white);
    kit.put(blocks, f, kit.box, x, 1.8, z, 0.3, 0.4, 0.3, 0xffc93c);
    solid.push({ position: local(x, 0, z), radius: R });
  }
  const tip = D.split + R + TOLL_GATE_WIDTH;
  const bar = track.wallHalfWidth - tip;
  kit.put(blocks, f, kit.box, D.drumX, 0.6, tip + 0.3, 0.5, 1.2, 0.5, BLUE);
  const stripes = 6;
  for (let k = 0; k < stripes; k++) {
    const u = ((k + 0.5) * bar) / stripes;
    kit.put(blocks, f, kit.box, D.drumX - u * TOLL_BAR_SLANT, 1.3, tip + u, 0.4, 0.45, (bar / stripes) * Math.hypot(1, TOLL_BAR_SLANT), k % 2 ? PARIS.white : PARIS.red, -Math.atan(TOLL_BAR_SLANT));
  }
  for (let z = tip + TOLL_BAR_RADIUS; z < track.wallHalfWidth; z += (TOLL_BAR_RADIUS * 1.6) / Math.hypot(1, TOLL_BAR_SLANT)) solid.push({ position: local(D.drumX - (z - tip) * TOLL_BAR_SLANT, 0, z), radius: TOLL_BAR_RADIUS });
  const drum = mesh(blocks.build(), 'douane:fut');
  const groundY = solid.map((o) => o.position.y);
  kit.dispose();

  const thanks = buildSigns([{ cell: 'merci', w: 3.4, h: 1.7, at: new THREE.Matrix4() }]);
  thanks.name = 'douane:merci';
  thanks.position.copy(base).y += 5.9;
  thanks.rotation.y = restYaw;
  thanks.visible = false;
  track.decor.add(thanks);

  const drop = new THREE.OctahedronGeometry(1, 0);
  drop.setAttribute('color', new THREE.BufferAttribute(new Float32Array(drop.attributes.position.count * 3).fill(1), 3));
  const jet = new THREE.InstancedMesh(drop, new THREE.MeshBasicMaterial({ color: 0x8fdcff }), DROPS);
  jet.name = 'douane:jet';
  jet.frustumCulled = false;
  jet.visible = false;
  track.decor.add(jet);

  track.movingObstacles.push(...solid, { position: local(D.officerX + 1.6, 0, D.officerLat - 1.2), radius: 2 });

  // ── Animation ──
  let left = 0;
  let mode = -1;
  let target: THREE.Vector3 | null = null;
  let flip = 1;
  let yaw = restYaw;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const from = new THREE.Vector3();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  track.addUpdater((dt, time) => {
    if (left > 0) left -= dt;
    const busy = left > 0 && target !== null;
    const spraying = busy && mode !== TOLL_PAID;
    let want = restYaw;
    if (busy && target) want = Math.atan2(target.x * flip - base.x, target.z - base.z);
    yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * Math.min(1, dt * 14);
    officer.rotation.y = yaw;
    officer.position.y = base.y + (busy && mode === TOLL_PAID ? 0.5 * Math.abs(Math.sin(left * 9)) : 0.04 * Math.sin(time * 2.4));
    thanks.visible = busy && mode === TOLL_PAID;
    jet.visible = spraying;
    if (!spraying || !target) return;
    from.set(Math.sin(yaw) * 2.4 * SCALE, 1.94 * SCALE, Math.cos(yaw) * 2.4 * SCALE).add(base);
    for (let i = 0; i < DROPS; i++) {
      const u = (i / DROPS + time * 1.9) % 1;
      p.set(target.x * flip, target.y + 0.9, target.z);
      p.lerpVectors(from, p, u);
      p.y += 3.2 * u * (1 - u);
      m.compose(p, q, sc.setScalar(0.2 + 0.32 * u));
      jet.setMatrixAt(i, m);
    }
    jet.instanceMatrix.needsUpdate = true;
  });

  let enabled = true;
  const toll: TrackToll = {
    t: s / track.length,
    from: -track.wallHalfWidth,
    to: D.split,
    pay: D.pay,
    free: D.free,
    get enabled() {
      return enabled;
    },
    react: (result, kart, flipX = false) => {
      mode = result;
      target = kart;
      flip = flipX ? -1 : 1;
      left = result === TOLL_PAID ? THANKS_TIME : JET_TIME;
    },
  };
  track.toll = toll;
  const before = track.setRoadHazards?.bind(track);
  track.setRoadHazards = (on) => {
    before?.(on);
    enabled = on;
    left = 0;
    // sans péage actif, rien de solide sur la chaussée
    drum.visible = on;
    for (let i = 0; i < solid.length; i++) solid[i].position.y = groundY[i] - (on ? 0 : 1000);
  };
}
