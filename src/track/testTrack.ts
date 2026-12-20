/**
 * Circuit d'essai — « Rond-point de la République » (Milestone 1).
 *
 * Tracé fermé ≈ 1 000 m (sens de la course depuis t = 0, ligne de départ) :
 *  - t 0.93 → 0.23 : longue ligne droite de départ (cap +X), tremplin 1 (t 0.10), pad (t 0.04)
 *  - t 0.25 → 0.34 : épingle serrée ~180° (R ≈ 28 m) pour tester le drift, pad en sortie (t 0.345)
 *  - t 0.36 → 0.52 : enchaînement gauche/droite vers la ligne opposée
 *  - t 0.52 → 0.58 : montée douce (≤ 9 %) jusqu'à y = 6 m, tremplin 2 (t 0.525)
 *  - t 0.58 → 0.70 : chicane en S sur le plateau, puis descente, pad (t 0.72)
 *  - t 0.72 → 0.93 : grand virage large et rapide (R ≈ 50–80 m) qui ramène sur la ligne droite
 * Décor « campagne électorale » : panneaux d'affichage colorés (sans texte), arbres et
 * immeubles en InstancedMesh, mairie stylisée avec drapeau tricolore au centre.
 */
import * as THREE from 'three';
import type { TrackData } from '../core/types';
import { GeometryBatch, buildTrack, createToonMaterial, mulberry32, type BuiltTrack } from './TrackBuilder';
import { buildShortcutHints, installShortcutCorridor, installShortcutHints } from './shortcutHints';

/** Arc de cercle échantillonné (points de contrôle réguliers pour une courbure propre). */
function arc(
  cx: number,
  cz: number,
  r: number,
  a0: number,
  a1: number,
  n: number,
  y = 0,
): Array<[number, number, number]> {
  const out: Array<[number, number, number]> = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    out.push([cx + r * Math.cos(a), y, cz + r * Math.sin(a)]);
  }
  return out;
}

export const TEST_TRACK_POINTS: ReadonlyArray<readonly [number, number, number]> = [
  // Ligne droite de départ (cap +X)
  [-120, 0, -40],
  [-20, 0, -40],
  [70, 0, -40],
  [110, 0, -40],
  // Épingle serrée
  ...arc(130, -12, 28, -90, 90, 6),
  // Retour et virage vers le nord
  [100, 0, 16],
  ...arc(100, 46, 30, -90, -180, 3).slice(1),
  [70, 0, 70],
  [68, 0, 95],
  [52, 0, 120],
  // Ligne opposée (cap -X) avec montée
  [30, 0, 130],
  [0, 1.5, 130],
  [-30, 4, 130],
  // Chicane en S sur le plateau
  [-62, 5.8, 138],
  [-102, 5.8, 122],
  [-140, 5.3, 130],
  // Descente puis grand virage rapide
  [-170, 3.5, 130],
  [-210, 1.5, 110],
  [-232, 0.5, 65],
  [-226, 0, 10],
  [-190, 0, -30],
];

const ROAD_HALF_WIDTH = 9;
const WALL_HALF_WIDTH = 16;

/** Valeurs t (paramètre normalisé) des éléments de gameplay — exportées pour les tests. */
export const TEST_TRACK_RAMPS_T = [0.1, 0.525] as const;
export const TEST_TRACK_PADS = [
  { t: 0.04, lateral: 4 },
  { t: 0.345, lateral: 0 },
  { t: 0.72, lateral: -3 },
] as const;

/**
 * M2 — Rangées de boîtes à objets (DESIGN.md §5) :
 *  - t 0.07  : ligne droite de départ, 22 m après le pad 1 et 30 m avant le tremplin 1 ;
 *  - t 0.215 : fin de ligne droite, après la zone d'atterrissage du tremplin 1, ~35 m avant l'épingle ;
 *  - t 0.962 : dernière ligne droite, juste devant la grille (dernier slot à t ≈ 0.974).
 */
export const TEST_TRACK_ITEM_ROWS = [
  { t: 0.07, count: 4 },
  { t: 0.215, count: 5 },
  { t: 0.962, count: 4 },
] as const;

/**
 * M2 — Portes de checkpoint (14). Seule zone où deux portions de piste sont proches : la
 * ligne droite de départ (t 0.15–0.23, z = −40) et la sortie de l'épingle (t 0.36–0.40, z = 16),
 * séparées de ~56 m. Les 3 portes 0.25 / 0.295 / 0.34 (entrée, apex, sortie de l'épingle) sont
 * toutes sautées par un raccourci à travers l'herbe. Chicane : une porte à chaque apex (0.615, 0.66).
 */
export const TEST_TRACK_CHECKPOINTS = [
  0, 0.08, 0.16, 0.25, 0.295, 0.34, 0.42, 0.5, 0.57, 0.615, 0.66, 0.75, 0.86, 0.93,
] as const;

/**
 * Raccourci « Chemin de l'épingle » : sentier de terre étroit (6 m entre bottes de paille) qui coupe
 * l'intérieur de l'épingle, de la fin de la ligne droite (t ≈ 0.225) à la sortie (t ≈ 0.362).
 * Surface 'dirt' (vmax ×0.85, grip ×0.8), deux virages serrés, saute le pad de sortie d'épingle.
 * Les portes 0.25 / 0.295 / 0.34 restent franchies (t interpolé dans le couloir).
 * Gain mesuré (pilote d'essai, tests/unit/track-shortcuts.test.ts) ≈ 1.3–1.6 s.
 */
export const TEST_TRACK_SHORTCUT = {
  controlPoints: [
    [105, -31],
    [116, -24],
    [122, -12],
    [116, 0],
    [105, 7],
  ] as ReadonlyArray<readonly [number, number]>,
  halfWidth: 3,
  grip: 0.8,
  speedMult: 0.85,
} as const;

/** Axe du raccourci (points tous les ~3 m, y = terrain). */
export function testShortcutPath(track: BuiltTrack): THREE.Vector3[] {
  const curve = new THREE.CatmullRomCurve3(
    TEST_TRACK_SHORTCUT.controlPoints.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'centripetal',
  );
  const pts = curve.getSpacedPoints(Math.ceil(curve.getLength() / 3));
  for (const p of pts) p.y = track.spline.terrainHeight(p.x, p.z);
  return pts;
}

// Palettes du décor (vives, limitées)
const POSTER_COLORS = [0x1d4fbf, 0xe63946, 0xffc300, 0x2a9d8f, 0x8e44ad, 0xf77f00, 0x00a6ed, 0xff5d8f];
const BUILDING_COLORS = [0xf2e8d5, 0xe8d3b0, 0xd9c2a3, 0xc9d6df, 0xf0c9a8, 0xbfc8d6];

const HALL_POS = new THREE.Vector3(-80, 0, 45);

export function createTestTrack(): TrackData {
  const track = buildTrack({
    name: "Circuit d'essai — Rond-point de la République",
    controlPoints: TEST_TRACK_POINTS,
    roadHalfWidth: ROAD_HALF_WIDTH,
    wallHalfWidth: WALL_HALF_WIDTH,
    ramps: TEST_TRACK_RAMPS_T.map((t, i) => ({ t, lateral: 0, halfWidth: 4.5, length: 6, height: i === 0 ? 1.4 : 1.8, launchUp: i === 0 ? 11 : 16 })), // DESIGN.md : RAMP_LAUNCH_UP_SMALL/BIG
    boostPads: TEST_TRACK_PADS.map((p) => ({ t: p.t, lateral: p.lateral, length: 8, halfWidth: 2 })),
    itemBoxRows: TEST_TRACK_ITEM_ROWS.map((r) => ({ ...r })),
    checkpoints: [...TEST_TRACK_CHECKPOINTS],
    environment: { skyColor: 0x8fd3ff, fogColor: 0xcde8ff, fogNear: 160, fogFar: 700 },
  });
  const path = testShortcutPath(track);
  addDecor(track, path);
  const corridor = installShortcutCorridor(track, {
    path,
    halfWidth: TEST_TRACK_SHORTCUT.halfWidth,
    entryT: track.project(path[0]).t,
    exitT: track.project(path[path.length - 1]).t,
    surface: 'dirt',
    grip: TEST_TRACK_SHORTCUT.grip,
    speedMult: TEST_TRACK_SHORTCUT.speedMult,
  });
  const hints = buildShortcutHints(track, {
    entryT: corridor.baseProject(path[0]).t,
    exitT: corridor.baseProject(path[path.length - 1]).t,
    side: 'right',
    entryLateral: track.roadHalfWidth,
    pathPoints: path,
    theme: 'test',
    corridor,
    dirtWidth: 2 * TEST_TRACK_SHORTCUT.halfWidth,
  });
  installShortcutHints(track, [hints]);
  return track;
}

// ---------------------------------------------------------------------------
// Décor
// ---------------------------------------------------------------------------

const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3(1, 1, 1);
const _p = new THREE.Vector3();
const _e = new THREE.Euler();

/** Prisme de toit (section triangulaire dans XY, extrudé selon z), base à y = 0. */
function addGable(batch: GeometryBatch, m: THREE.Matrix4, w: number, h: number, d: number, color: number): void {
  const c = new THREE.Color(color);
  const P = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
  const D = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).transformDirection(m);
  const hw = w / 2;
  const hd = d / 2;
  // pignons
  batch.tri(P(-hw, 0, hd), P(hw, 0, hd), P(0, h, hd), c, D(0, 0, 1));
  batch.tri(P(-hw, 0, -hd), P(hw, 0, -hd), P(0, h, -hd), c, D(0, 0, -1));
  // pans
  batch.quad(P(-hw, 0, -hd), P(-hw, 0, hd), P(0, h, hd), P(0, h, -hd), c, D(-h, hw, 0));
  batch.quad(P(hw, 0, -hd), P(hw, 0, hd), P(0, h, hd), P(0, h, -hd), c, D(h, hw, 0));
}

function addDecor(track: BuiltTrack, shortcut: THREE.Vector3[]): void {
  const spline = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;
  const R = track.roadHalfWidth;
  const rand = mulberry32(2027);
  const props = new GeometryBatch();

  const box = new THREE.BoxGeometry(1, 1, 1);
  const plane = new THREE.PlaneGeometry(1, 1);
  const circle = new THREE.CircleGeometry(1, 12);
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 8);

  /** Ajoute une primitive dans un repère parent `parent` (position locale, échelle, rotY). */
  const put = (
    parent: THREE.Matrix4,
    geo: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    color: number,
    rotY = 0,
  ): void => {
    _e.set(0, rotY, 0);
    _q.setFromEuler(_e);
    _m2.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    _m.multiplyMatrices(parent, _m2);
    props.add(geo, _m, color);
  };

  const pnt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  const frame = new THREE.Matrix4();
  const xAxis = new THREE.Vector3();
  const zAxis = new THREE.Vector3();
  const upV = new THREE.Vector3(0, 1, 0);

  // --- Rangées de panneaux électoraux (posters colorés sans texte)
  const boardRows: Array<{ t: number; side: number; count: number }> = [
    { t: 0.025, side: 1, count: 6 },
    { t: 0.16, side: -1, count: 6 },
    { t: 0.44, side: 1, count: 5 },
    { t: 0.555, side: -1, count: 6 },
    { t: 0.8, side: 1, count: 6 },
    { t: 0.9, side: -1, count: 5 },
  ];
  const boardSpots: THREE.Vector3[] = [];
  for (const row of boardRows) {
    for (let k = 0; k < row.count; k++) {
      const s = row.t * L + (k - (row.count - 1) / 2) * 3;
      spline.frameAt(s, pnt, tan, right);
      const lat = row.side * (W + 5);
      const x = pnt.x + right.x * lat;
      const z = pnt.z + right.z * lat;
      const y = spline.terrainHeight(x, z);
      // face vers la piste : z local = -side·right ; x = up × z
      zAxis.copy(right).multiplyScalar(-row.side);
      xAxis.crossVectors(upV, zAxis);
      frame.makeBasis(xAxis, upV, zAxis).setPosition(x, y, z);
      const col = POSTER_COLORS[Math.floor(rand() * POSTER_COLORS.length)];
      const accent = POSTER_COLORS[Math.floor(rand() * POSTER_COLORS.length)];
      put(frame, box, -1.1, 1.5, 0, 0.12, 3, 0.12, 0x8d949b);
      put(frame, box, 1.1, 1.5, 0, 0.12, 3, 0.12, 0x8d949b);
      put(frame, box, 0, 2.2, 0, 2.5, 1.9, 0.08, 0xb8bec4);
      put(frame, plane, 0, 2.2, 0.05, 2.2, 1.6, 1, col);
      put(frame, plane, 0, 1.72, 0.06, 1.8, 0.3, 1, 0xffffff);
      put(frame, circle, -0.5, 2.5, 0.06, 0.38, 0.38, 1, accent === col ? 0xffffff : accent);
      put(frame, plane, 0.45, 2.55, 0.06, 0.9, 0.18, 1, 0xffffff);
      put(frame, plane, 0.45, 2.3, 0.06, 0.9, 0.12, 1, 0xffffff);
      put(frame, plane, 0, 3.0, 0.06, 0.45, 0.25, 1, 0xffffff);
      boardSpots.push(new THREE.Vector3(x, y, z));
    }
  }

  // --- Portique de départ (bannière tricolore, sans texte)
  {
    spline.frameAt(0, pnt, tan, right);
    // x = right, z = -tangent (faces visibles par les karts qui arrivent)
    zAxis.copy(tan).multiplyScalar(-1);
    frame.makeBasis(right, upV, zAxis).setPosition(pnt.x, pnt.y, pnt.z);
    const span = R + 1.8;
    put(frame, box, -span, 3.5, 0, 0.8, 7, 0.8, 0xdde2e8);
    put(frame, box, span, 3.5, 0, 0.8, 7, 0.8, 0xdde2e8);
    put(frame, box, 0, 7.2, 0, 2 * span + 0.8, 0.8, 0.8, 0xdde2e8);
    const bw = (2 * span) / 3;
    put(frame, box, -bw, 6.0, 0, bw, 1.6, 0.3, 0x1d4fbf);
    put(frame, box, 0, 6.0, 0, bw, 1.6, 0.3, 0xf8f8f8);
    put(frame, box, bw, 6.0, 0, bw, 1.6, 0.3, 0xe63946);
  }

  // --- Mairie stylisée (façade vers la ligne de départ, -Z)
  const hallY = spline.terrainHeight(HALL_POS.x, HALL_POS.z);
  const hall = new THREE.Matrix4().compose(
    new THREE.Vector3(HALL_POS.x, hallY, HALL_POS.z),
    new THREE.Quaternion().setFromAxisAngle(upV, Math.PI),
    new THREE.Vector3(1, 1, 1),
  );
  put(hall, box, 0, 0.1, 6, 64, 0.4, 44, 0xcfc8ba); // parvis
  put(hall, box, 0, 5, 0, 40, 10, 14, 0xf3e3c3); // corps
  put(hall, box, 0, 10.2, 0, 40.6, 0.5, 14.6, 0xe0cfa8); // corniche
  {
    const roof = new THREE.Matrix4().multiplyMatrices(
      hall,
      new THREE.Matrix4().compose(
        new THREE.Vector3(0, 10.4, 0),
        new THREE.Quaternion().setFromAxisAngle(upV, Math.PI / 2),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    addGable(props, roof, 14, 4.2, 40, 0x4d5b7c);
  }
  put(hall, box, 0, 6.5, 1, 12, 13, 16, 0xfaf0dc); // pavillon central
  {
    const ped = new THREE.Matrix4().multiplyMatrices(hall, new THREE.Matrix4().makeTranslation(0, 13, 1));
    addGable(props, ped, 12.4, 3, 16.4, 0x4d5b7c);
  }
  put(hall, box, 0, 18.5, 1, 5, 7, 5, 0xfaf0dc); // tour de l'horloge
  {
    const cone = new THREE.ConeGeometry(3.8, 4.5, 4);
    put(hall, cone, 0, 24.25, 1, 1, 1, 1, 0x4d5b7c, Math.PI / 4);
    cone.dispose();
  }
  put(hall, circle, 0, 19, 3.56, 1.6, 1.6, 1, 0xffffff); // horloge
  put(hall, circle, 0, 19, 3.58, 0.25, 0.25, 1, 0x222222);
  put(hall, box, 0, 19.6, 3.59, 0.15, 1.2, 0.02, 0x222222);
  for (const cx of [-4.5, -1.5, 1.5, 4.5]) put(hall, cyl, cx, 3.6, 9.6, 0.45, 7.2, 0.45, 0xffffff); // colonnes
  put(hall, box, 0, 7.6, 9.6, 12.5, 0.8, 2.2, 0xf3e3c3); // entablement
  put(hall, box, 0, 0.45, 11.2, 14, 0.5, 3, 0xe6e0d4); // marches
  for (const wy of [3.2, 7.4]) {
    for (const wx of [-17, -13.5, -10, 10, 13.5, 17]) put(hall, box, wx, wy, 7.05, 2, 2.8, 0.2, 0x26407a);
  }
  put(hall, cyl, 0, 29.5, 1, 0.12, 6, 0.12, 0xdddddd); // mât

  // Drapeau tricolore (mesh séparé, ondule via update)
  {
    const flag = new GeometryBatch();
    const fm = new THREE.Matrix4();
    const stripes = [0x1d4fbf, 0xf8f8f8, 0xe63946];
    for (let k = 0; k < 3; k++) {
      fm.compose(new THREE.Vector3(0.6 + k * 1.2, 0, 0), new THREE.Quaternion(), new THREE.Vector3(1.2, 2.2, 1));
      flag.add(plane, fm, stripes[k]);
    }
    const flagMat = createToonMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const flagMesh = new THREE.Mesh(flag.build(), flagMat);
    flagMesh.name = 'flag';
    flagMesh.castShadow = true;
    const pole = new THREE.Vector3(0, 31.3, 1).applyMatrix4(hall);
    flagMesh.position.copy(pole);
    track.decor.add(flagMesh);
    track.addUpdater((_dt, time) => {
      flagMesh.rotation.y = 0.35 * Math.sin(time * 1.7) + 0.15 * Math.sin(time * 4.3);
    });
  }

  // --- Bottes de paille le long du chemin de l'épingle (bordures du raccourci, hors bande des murs)
  {
    const d = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (let i = 1; i < shortcut.length - 1; i++) {
      d.subVectors(shortcut[i + 1], shortcut[i - 1]).setY(0).normalize();
      n.set(-d.z, 0, d.x);
      for (const sd of [-1, 1]) {
        const x = shortcut[i].x + n.x * sd * (TEST_TRACK_SHORTCUT.halfWidth + 0.7);
        const z = shortcut[i].z + n.z * sd * (TEST_TRACK_SHORTCUT.halfWidth + 0.7);
        if (Math.abs(spline.lateralOf(x, z)) < W + 1.2) continue;
        frame.makeBasis(n, upV, d.clone().negate()).setPosition(x, spline.terrainHeight(x, z), z);
        put(frame, box, 0, 0.45, 0, 1.0, 0.9, 2.2, i % 2 === 0 ? 0xe2c35a : 0xd3b04a);
        put(frame, box, 0, 0.45, 0.6, 1.02, 0.92, 0.08, 0xa8862e);
      }
    }
  }

  const propsMesh = new THREE.Mesh(props.build(), track.materials.structure);
  propsMesh.name = 'props';
  propsMesh.castShadow = true;
  propsMesh.receiveShadow = true;
  track.decor.add(propsMesh);

  // --- Arbres low-poly (InstancedMesh)
  {
    const tb = new GeometryBatch();
    const id = new THREE.Matrix4();
    const trunk = new THREE.CylinderGeometry(0.25, 0.35, 2.2, 6);
    const coneA = new THREE.ConeGeometry(1.8, 3.6, 7);
    const coneB = new THREE.ConeGeometry(1.3, 2.6, 7);
    tb.add(trunk, id.makeTranslation(0, 1.1, 0), 0x7a4a2a);
    tb.add(coneA, id.makeTranslation(0, 3.6, 0), 0x2f8f3a);
    tb.add(coneB, id.makeTranslation(0, 5.2, 0), 0x45a84d);
    trunk.dispose();
    coneA.dispose();
    coneB.dispose();
    const maxTrees = 170;
    const trees = new THREE.InstancedMesh(tb.build(), track.materials.structure, maxTrees);
    trees.name = 'trees';
    trees.castShadow = true;
    let count = 0;
    for (let attempt = 0; attempt < 3000 && count < maxTrees; attempt++) {
      const x = -320 + rand() * 580;
      const z = -140 + rand() * 380;
      if (Math.abs(x - HALL_POS.x) < 38 && Math.abs(z - HALL_POS.z) < 30) continue;
      if (Math.abs(spline.lateralOf(x, z)) < W + 6) continue;
      if (shortcut.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 64)) continue;
      let nearBoard = false;
      for (const b of boardSpots) {
        if ((b.x - x) ** 2 + (b.z - z) ** 2 < 25) {
          nearBoard = true;
          break;
        }
      }
      if (nearBoard) continue;
      const y = spline.terrainHeight(x, z);
      const sc = 0.8 + rand() * 0.7;
      _e.set(0, rand() * Math.PI * 2, 0);
      _q.setFromEuler(_e);
      _m.compose(_p.set(x, y, z), _q, _s.set(sc, sc * (0.85 + rand() * 0.4), sc));
      trees.setMatrixAt(count++, _m);
    }
    trees.count = count;
    trees.instanceMatrix.needsUpdate = true;
    trees.computeBoundingSphere();
    track.decor.add(trees);
  }

  // --- Immeubles cubiques en arrière-plan (InstancedMesh, couleurs par instance)
  {
    const bg = new GeometryBatch();
    bg.add(box, new THREE.Matrix4().makeTranslation(0, 0.5, 0), 0xffffff);
    const n = 44;
    const blds = new THREE.InstancedMesh(bg.build(), track.materials.structure, n);
    blds.name = 'buildings';
    blds.castShadow = false;
    blds.receiveShadow = false;
    const cx = -37;
    const cz = 50;
    const col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand() * 0.08;
      const r = 360 + rand() * 120;
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      const w = 22 + rand() * 26;
      const h = 14 + rand() * 50;
      const d = 18 + rand() * 22;
      _e.set(0, -a, 0);
      _q.setFromEuler(_e);
      _m.compose(_p.set(x, track.spline.groundY, z), _q, _s.set(w, h, d));
      blds.setMatrixAt(i, _m);
      blds.setColorAt(i, col.setHex(BUILDING_COLORS[i % BUILDING_COLORS.length]));
    }
    blds.instanceMatrix.needsUpdate = true;
    if (blds.instanceColor) blds.instanceColor.needsUpdate = true;
    blds.computeBoundingSphere();
    track.decor.add(blds);
  }

  box.dispose();
  plane.dispose();
  circle.dispose();
  cyl.dispose();
}
