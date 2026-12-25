/**
 * Les Marches du pouvoir — repères de conduite (panneaux, bornes, drapeaux), mer de nuages, et assemblage du décor :
 * viaduc (`viaduct.ts`), palais (`palace.ts`), étages et gags (`landmarks.ts`), écriteaux (`texts.ts`), ciel (`sky.ts`).
 * Panneaux, bornes et drapeaux servent à jouer : hors du groupe `decor`, le mode Fluide ne les retire jamais.
 */
import * as THREE from 'three';
import { GeometryBatch, createToonMaterial, mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { splitIntoSectors } from '../common/sectors';
import { buildFlock } from './flock';
import { Kit, sinkInHaze } from './kit';
import { buildLandmarks } from './landmarks';
import { buildGallery, buildPalace } from './palace';
import { MA } from './road';
import { buildSky } from './sky';
import { Boards } from './texts';
import { buildViaduct } from './viaduct';
import { PENDULUMS, PLANK, type MarchesLayout } from './layout';

/** Niveau de la mer de nuages : toujours 6 m au moins sous la route, volutes comprises. */
export const CLOUD_SEA_Y = -14;
export const CLOUD_PUFF_MAX = 5;
const FLAG_MAST = 5.2;
const FLAG_LOW = 1.5;
const FLAG_HIGH = 4;
/** Durée du lever d'un drapeau (s). */
const FLAG_RISE = 0.7;

const C = (hex: number): THREE.Color => new THREE.Color(hex);
const navy = C(MA.navy);
const white = C(MA.white);
const gold = C(MA.gold);
const post = C(0x5b6480);

type Sign = 'left' | 'right' | 'jump' | 'fly' | 'narrow' | 'swing' | 'plank';
type Poly = ReadonlyArray<readonly [number, number]>;
/** Dessins blancs sur fond bleu nuit, dans un panneau de 3,2 × 2,4 m (x vers la droite du pilote, y vers le haut). */
const SYMBOLS: Record<Exclude<Sign, 'left' | 'right'>, readonly Poly[]> = {
  // Deux bords, un trou, une flèche qui passe par-dessus.
  jump: [
    [[-1.35, -0.9], [-0.5, -0.9], [-0.5, -0.45], [-1.35, -0.45]],
    [[0.5, -0.9], [1.35, -0.9], [1.35, -0.45], [0.5, -0.45]],
    [[-1.15, -0.2], [-0.85, -0.2], [-0.25, 0.5], [-0.4, 0.8]],
    [[-0.4, 0.8], [-0.25, 0.5], [0.25, 0.5], [0.4, 0.8]],
    [[0.4, 0.8], [0.25, 0.5], [0.55, 0.2], [0.8, 0.4]],
    [[0.3, 0.05], [1.05, -0.3], [1.05, 0.65]],
  ],
  // Parachute.
  fly: [
    [[-1.1, 0.1], [-0.75, 0.7], [0, 0.95], [0.75, 0.7], [1.1, 0.1]],
    [[-1.0, 0.05], [-0.85, 0.05], [0, -0.7], [-0.08, -0.8]],
    [[1.0, 0.05], [0.85, 0.05], [0, -0.7], [0.08, -0.8]],
    [[-0.3, -0.95], [0.3, -0.95], [0.3, -0.6], [-0.3, -0.6]],
  ],
  // Un poids au bout d'une tige, et les deux sens du mouvement.
  swing: [
    [[-0.7, 0.8], [0.7, 0.8], [0.7, 1], [-0.7, 1]],
    [[-0.1, -0.1], [0.1, -0.1], [0.1, 0.8], [-0.1, 0.8]],
    [[-0.4, -0.35], [0, -0.85], [0.4, -0.35], [0, 0.1]],
    [[-0.7, 0.0], [-0.7, -0.8], [-1.3, -0.4]],
    [[0.7, 0.0], [0.7, -0.8], [1.3, -0.4]],
  ],
  // Deux bords, une planche mince entre les deux, une flèche.
  plank: [
    [[-1.35, -0.95], [1.35, -0.95], [1.35, -0.6], [-1.35, -0.6]],
    [[-1.35, 0.6], [1.35, 0.6], [1.35, 0.95], [-1.35, 0.95]],
    [[-0.18, -0.6], [0.18, -0.6], [0.18, 0.05], [-0.18, 0.05]],
    [[-0.5, 0.05], [0.5, 0.05], [0, 0.5]],
  ],
  // Les bords se rapprochent.
  narrow: [
    [[-1.2, -0.95], [-0.9, -0.95], [-0.9, -0.3], [-1.2, -0.3]],
    [[-1.2, -0.3], [-0.9, -0.3], [-0.25, 0.3], [-0.55, 0.3]],
    [[-0.55, 0.3], [-0.25, 0.3], [-0.25, 0.95], [-0.55, 0.95]],
    [[1.2, -0.95], [0.9, -0.95], [0.9, -0.3], [1.2, -0.3]],
    [[1.2, -0.3], [0.9, -0.3], [0.25, 0.3], [0.55, 0.3]],
    [[0.55, 0.3], [0.25, 0.3], [0.25, 0.95], [0.55, 0.95]],
  ],
};
const arrow = (d: number): readonly Poly[] => [
  [[-0.55 * d, 0.95], [0.15 * d, 0.95], [0.75 * d, 0], [0.05 * d, 0]],
  [[-0.55 * d, -0.95], [0.15 * d, -0.95], [0.75 * d, 0], [0.05 * d, 0]],
];

export interface MarchesDecor {
  showFlags(reached: number): void;
  update(dt: number): void;
}

/** `flags` : abscisses des drapeaux (m). */
export function buildMarchesDecor(track: BuiltTrack, lay: MarchesLayout, flags: readonly number[]): MarchesDecor {
  const spline = track.spline;
  const fly = lay.gaps[lay.gaps.length - 1];
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);

  // ------------------------------------------------------------------ Panneaux
  const signs = new GeometryBatch();
  const box = new THREE.BoxGeometry(1, 1, 1);
  /** Panneau au bord de la route, tourné vers le pilote qui se trouve `back` m plus tôt. */
  const sign = (kind: Sign, s: number, lat: number, back: number): void => {
    spline.frameAt(s - back, p, t, r);
    const eye = p.clone();
    spline.frameAt(s, p, t, r);
    const c = p.clone().addScaledVector(r, lat);
    const n = eye.sub(c).setY(0).normalize(); // vers le pilote
    const right = new THREE.Vector3(n.z, 0, -n.x); // sa droite
    c.y += 2.5;
    const put = (x: number, y: number, z: number): THREE.Vector3 => c.clone().addScaledVector(right, x).addScaledVector(n, z).setY(c.y + y);
    const poly = (pts: Poly, z: number, col: THREE.Color): void => {
      const v = pts.map(([x, y]) => put(x, y, z));
      for (let i = 2; i < v.length; i++) signs.tri(v[0], v[i - 1], v[i], col, n);
    };
    const back3 = n.clone().negate();
    const rect = (w: number, h: number): Poly => [[-w, -h], [w, -h], [w, h], [-w, h]];
    poly(rect(1.7, 1.3), 0, white);
    poly(rect(1.55, 1.15), 0.03, navy);
    signs.quad(put(-1.7, -1.3, -0.02), put(1.7, -1.3, -0.02), put(1.7, 1.3, -0.02), put(-1.7, 1.3, -0.02), post, back3);
    for (const poly2 of kind === 'left' ? arrow(-1) : kind === 'right' ? arrow(1) : SYMBOLS[kind]) poly(poly2, 0.06, kind === 'fly' ? gold : white);
    // Mât accroché à la tranche de la route.
    q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, new THREE.Vector3(0, 1, 0), n));
    signs.add(box, m.compose(put(0, -2.4, -0.12), q, new THREE.Vector3(0.2, 2.4, 0.2)), post);
    spline.frameAt(s, p, t, r);
    const sg = Math.sign(lat);
    const w = Math.max(0.2, Math.abs(lat) - lay.half(s));
    q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(r.clone(), new THREE.Vector3(0, 1, 0), t.clone().negate()));
    signs.add(box, m.compose(p.clone().addScaledVector(r, sg * (lay.half(s) + w / 2)).setY(p.y - 0.8), q, new THREE.Vector3(w + 0.2, 0.25, 0.25)), post);
  };
  for (const v of lay.turns) {
    const kind = v.side < 0 ? 'left' : 'right';
    const inSafe = v.from < lay.voidFrom - 20 || v.from > fly.end;
    const len = v.to - v.from;
    const count = len < 26 ? 2 : Math.max(3, Math.round(len / 11));
    for (let i = 0; i < count; i++) {
      const s = v.from + (len * (i + 0.6)) / count;
      sign(kind, s, -v.side * (inSafe ? track.wallHalfWidth + 2.4 : lay.half(s) + 2.6), 26);
    }
  }
  lay.gaps.forEach((g) => {
    const s = g.foot - (g !== fly ? 32 : 14);
    for (const sg of [-1, 1]) sign(g !== fly ? 'jump' : 'fly', s, sg * (lay.half(s) + 2.3), 20);
  });
  const narrow = lay.turns[8].to - 6;
  sign('narrow', narrow, lay.half(narrow) + 2.6, 18);
  // Balanciers : annoncés 34 m avant le premier.
  const swing = lay.sAt(PENDULUMS[0].at) - 34;
  sign('swing', swing, lay.half(swing) + 2.3, 18);
  // Planche : panneau juste après l'entrée, pour ne pas la cacher.
  const plank = lay.sAt([PLANK.x - 5, 20]);
  sign('plank', plank, lay.half(plank) + 2.3, 26);

  // ------------------------------------------------------------------ Drapeaux : lignes et mâts fixes, toiles animées
  const bases: { pos: THREE.Vector3; out: THREE.Vector3; quat: THREE.Quaternion }[] = [];
  for (const s of flags) {
    for (let c = 0; c < 2; c++) {
      const cols = 10;
      for (let i = 0; i < cols; i++) {
        const h = lay.half(s) - 0.6;
        const a = -h + (2 * h * i) / cols;
        const at = (d: number, lat: number): THREE.Vector3 => {
          spline.frameAt(s + d, p, t, r);
          return p.clone().addScaledVector(r, lat).setY(p.y + 0.05);
        };
        const w = (2 * h) / cols;
        signs.quad(at(c * 0.9, a), at((c + 1) * 0.9, a), at((c + 1) * 0.9, a + w), at(c * 0.9, a + w), (i + c) % 2 ? white : navy, new THREE.Vector3(0, 1, 0));
      }
    }
    for (const sg of [-1, 1]) {
      spline.frameAt(s, p, t, r);
      const lat = sg * (lay.half(s) + 0.7);
      const pos = p.clone().addScaledVector(r, lat);
      const out = r.clone().multiplyScalar(sg);
      q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(out, new THREE.Vector3(0, 1, 0), out.clone().cross(new THREE.Vector3(0, 1, 0))));
      bases.push({ pos, out, quat: q.clone() });
      signs.add(box, m.compose(pos.clone().setY(pos.y + FLAG_MAST / 2 - 0.6), q, new THREE.Vector3(0.18, FLAG_MAST + 1.2, 0.18)), white);
      signs.add(box, m.compose(pos.clone().addScaledVector(out, -0.35).setY(pos.y - 0.8), q, new THREE.Vector3(0.9, 0.3, 0.3)), post);
      signs.add(box, m.compose(pos.clone().setY(pos.y + FLAG_MAST + 0.1), q, new THREE.Vector3(0.4, 0.4, 0.4)), gold);
    }
  }
  const signMesh = new THREE.Mesh(signs.build(), track.materials.structure);
  signMesh.name = 'marches:panneaux';
  signMesh.castShadow = true;
  track.root.add(signMesh);
  box.dispose();

  // Toile à deux pointes, accrochée en x = 0.
  const cloth = new THREE.BufferGeometry();
  const P: Poly = [[0, -0.9], [2.9, -0.9], [2.1, 0], [2.9, 0.9], [0, 0.9]];
  const tris = [[0, 1, 2], [0, 2, 4], [2, 3, 4]].flat().flatMap((i) => [P[i][0], P[i][1], 0]);
  cloth.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
  cloth.computeVertexNormals();
  const clothMesh = new THREE.InstancedMesh(cloth, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), bases.length);
  clothMesh.name = 'marches:drapeaux';
  const down = C(0x8d97b3);
  const level = flags.map(() => 0);
  let want = 0;
  const col = new THREE.Color();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const place = (): void => {
    for (let i = 0; i < bases.length; i++) {
      const f = level[i >> 1];
      const b = bases[i];
      const e = f * f * (3 - 2 * f);
      pos.copy(b.pos);
      pos.y += FLAG_LOW + (FLAG_HIGH - FLAG_LOW) * e;
      scale.set(0.16 + 0.84 * e, 0.75 + 0.35 * e, 1); // roulé contre le mât, puis déployé : la forme change aussi
      clothMesh.setMatrixAt(i, m.compose(pos, b.quat, scale));
      clothMesh.setColorAt(i, col.copy(down).lerp(gold, e));
    }
    clothMesh.instanceMatrix.needsUpdate = true;
    if (clothMesh.instanceColor) clothMesh.instanceColor.needsUpdate = true;
  };
  place();
  clothMesh.computeBoundingSphere();
  if (clothMesh.boundingSphere) clothMesh.boundingSphere.radius += 6;
  track.root.add(clothMesh);

  // ------------------------------------------------------------------ Bornes claires, juste hors de la route
  const studs: THREE.Matrix4[] = [];
  for (let s = lay.voidFrom; s < fly.lip; s += 5) {
    if (lay.ground(s) < 0 || lay.ground(s + 1) < 0) continue;
    spline.frameAt(s, p, t, r);
    for (const sg of [-1, 1]) studs.push(new THREE.Matrix4().compose(p.clone().addScaledVector(r, sg * (lay.half(s) + 0.22)).setY(p.y - 0.1), new THREE.Quaternion(), one));
  }
  const stud = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.2, 0.7, 6), createToonMaterial({ color: 0xffffff }), studs.length);
  studs.forEach((x, i) => stud.setMatrixAt(i, x));
  stud.name = 'marches:bornes';
  track.root.add(stud);

  // ------------------------------------------------------------------ Architecture, palais, repères, ciel
  const floor = CLOUD_SEA_Y - 2;
  const solid = track.materials.structure;
  const bridge = new Kit();
  buildViaduct(bridge, spline, lay, floor);
  const palace = new Kit();
  buildPalace(palace, floor);
  const gallery = new Kit();
  buildGallery(gallery, floor);
  const props = new Kit();
  const boards = new Boards();
  const marks = buildLandmarks(props, boards, track, lay, floor);
  const stone = [bridge.mesh('marches:viaduc', solid), palace.mesh('marches:palais', solid), gallery.mesh('marches:galerie', solid), props.mesh('marches:reperes', solid)];
  for (const mesh of stone) sinkInHaze(mesh.geometry, CLOUD_SEA_Y, CLOUD_SEA_Y + 17);
  track.decor.add(buildSky(), ...stone, boards.build(), ...marks.meshes, buildFlock(track));
  // Découpé : ce qui est derrière la caméra n'est pas dessiné.
  splitIntoSectors(stone[0], 120);
  splitIntoSectors(stone[3], 120);

  // ------------------------------------------------------------------ Mer de nuages
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xa3c6e6 }));
  sea.position.set(-45, CLOUD_SEA_Y, 80);
  sea.name = 'marches:mer';

  const rnd = mulberry32(1958);
  // Moutonnement : des paquets de trois ou quatre boules, plus hautes au milieu.
  const puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), createToonMaterial({ color: 0xe3eef9 }), 200);
  let [cx, cz, size, i0] = [0, 0, 0, 0];
  for (let i = 0; i < puffs.count; i++) {
    const near = i < 156;
    if (i % 4 === 0) {
      cx = -45 + (rnd() - 0.5) * (near ? 360 : 900);
      cz = 70 + (rnd() - 0.5) * (near ? 420 : 900);
      size = (near ? 6 : 13) + rnd() * 6;
      i0 = rnd() * 6.28;
    }
    const k = i % 4;
    const d = k ? size * (0.75 + rnd() * 0.45) : 0;
    const w = size * (k ? 0.5 + rnd() * 0.25 : 1);
    const a = i0 + k * 2.2;
    const high = (k ? 0.45 + rnd() * 0.3 : 0.85 + rnd() * 0.15) * (CLOUD_PUFF_MAX + 0.4);
    puffs.setMatrixAt(i, m.compose(new THREE.Vector3(cx + Math.cos(a) * d, CLOUD_SEA_Y - 0.5, cz + Math.sin(a) * d * 0.8), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28), new THREE.Vector3(w, high, w * 0.8)));
  }
  puffs.name = 'marches:clouds';
  track.decor.add(sea, puffs);

  return {
    showFlags(reached) {
      want = reached;
    },
    update(dt) {
      let moved = false;
      for (let i = 0; i < level.length; i++) {
        const to = i < want ? 1 : 0;
        if (level[i] === to) continue;
        level[i] = to > level[i] ? Math.min(1, level[i] + dt / FLAG_RISE) : Math.max(0, level[i] - dt / FLAG_RISE);
        moved = true;
      }
      if (moved) place();
    },
  };
}
