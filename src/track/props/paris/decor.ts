/**
 * Paris — assemblage du décor le long de la spline : trottoirs/esplanades, Seine, monuments,
 * immeubles haussmanniens, arbres, réverbères, bouquinistes, péniches, pavés de Montmartre.
 *
 * Budget : ~20 draw calls de décor (lots fusionnés + InstancedMesh), cf. tests/unit/track-paris.test.ts.
 */
import * as THREE from 'three';
import { GeometryBatch, createToonMaterial, mulberry32, type BuiltTrack } from '../../TrackBuilder';
import type { LayoutResult } from './layout';
import { PARIS, ParisKit, UP, createOutline, frameAt, parisMaterial } from './kit';
import {
  HAUSS_DEPTH,
  HAUSS_WIDTH,
  carGeometry,
  lampGeometry,
  montmartreHouseGeometry,
  treeGeometry,
} from './instances';
import {
  addAgencyPanelFrame,
  addElysee,
  addFountain,
  addGuichets,
  addIenaStatue,
  addLouvreWing,
  addObelisk,
  addPeniche,
  addPyramid,
  addQuaiBridge,
  addSacreCoeur,
  bouquinisteGeometry,
  buildArcHigh,
  buildArcLow,
} from './monuments';
import { facadeMaterial, facadeModuleGeometry } from './facade';
import { PARIS_PASSAGE, buildPassageDecor, createPassageSigns } from './passage';
import { buildNotreDame } from './notreDame';
import { buildEiffelGeometry, eiffelLatticeMaterial } from './eiffel';
import {
  addBikeStation,
  addBoulangerie,
  addCafeTerrace,
  addKiosk,
  addMetroEntrance,
  addMorrisColumn,
  addWallaceFountain,
  buildBateauMouche,
  davioudBenchGeometry,
} from './street';

/** Contexte de placement : abscisses curvilignes de la spline pour les repères du tracé. */
export interface ParisPlacement {
  track: BuiltTrack;
  layout: LayoutResult;
  /** Abscisse (m, sur la spline) du repère `name` + décalage. */
  s(name: string, offset?: number): number;
  /** Zones sans bâtiments ni arbres en plus (variante « grève » : rue barrée laissée dégagée). */
  exclusions?: Array<{ x: number; z: number; r: number }>;
  /** Raccourci de la Galerie de la Madeleine : axe (monde) et colonnes de fonte. */
  passage?: { path: THREE.Vector3[]; pillars: THREE.Vector3[] };
}

/** Description d'une zone de circulation de l'Étoile, utilisée par `paris.ts`. */
export interface TrafficVisual {
  mesh: THREE.InstancedMesh;
}

/** Seine : polyligne (x, z) de l'axe du fleuve, demi-largeur et niveau de l'eau. */
export const SEINE_PATH: ReadonlyArray<readonly [number, number]> = [
  [290, 275],
  [-60, 275],
  [-140, 252],
  [-210, 250],
  [-290, 237],
  [-420, 228],
  [-640, 228],
];
export const SEINE_HALF_WIDTH = 12;
export const SEINE_Y = -1.6;

const _p = new THREE.Vector3();
const _t = new THREE.Vector3();
const _r = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _sc = new THREE.Vector3();
const _pos = new THREE.Vector3();

/** Repère sur la piste : origine au centre (s) décalée de `lat`, x = droite, z = tangente (ou face à la piste). */
function trackFrame(track: BuiltTrack, s: number, lat: number, mode: 'along' | 'facing' = 'along', yOff = 0): THREE.Matrix4 {
  track.spline.frameAt(s, _p, _t, _r);
  const o = new THREE.Vector3(_p.x + _r.x * lat, _p.y + yOff, _p.z + _r.z * lat);
  const m = new THREE.Matrix4();
  if (mode === 'along') {
    // x = gauche (−right) : (right, up, tangente) est INDIRECT (faces inversées) ; les props posés sont symétriques en x.
    m.makeBasis(_r.clone().negate(), UP, _t.clone());
  } else {
    // +z local vers la piste
    const z = _r.clone().multiplyScalar(lat >= 0 ? -1 : 1);
    const x = new THREE.Vector3().crossVectors(UP, z);
    m.makeBasis(x, UP, z);
  }
  m.setPosition(o);
  return m;
}

/** Ajoute une instance (position, cap, échelle uniforme) dans un InstancedMesh. */
function setInstance(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, yaw: number, sc = 1, sy = sc): void {
  _q.setFromAxisAngle(UP, yaw);
  _m.compose(_pos.set(x, y, z), _q, _sc.set(sc, sy, sc));
  mesh.setMatrixAt(i, _m);
}

export function decorateParis(ctx: ParisPlacement): { traffic: THREE.InstancedMesh } {
  const { track, layout } = ctx;
  const spline = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;
  const R = track.roadHalfWidth;
  const groundY = spline.groundY;
  const kit = new ParisKit();
  const rand = mulberry32(1789);
  const props = new GeometryBatch();
  const ground = new GeometryBatch();
  const water = new GeometryBatch();
  const decal = new GeometryBatch();
  const C = (hex: number): THREE.Color => new THREE.Color(hex);
  const wrap = (s: number): number => ((s % L) + L) % L;
  const centers = layout.centers;

  /** La position (x, z) est-elle hors de toute route (marge en m au-delà des murs) ? */
  const clear = (x: number, z: number, margin: number): boolean => Math.abs(spline.lateralOf(x, z)) >= W + margin;

  // Zones d'exclusion des bâtiments génériques (monuments, places).
  const exclusions: Array<{ x: number; z: number; r: number }> = [...(ctx.exclusions ?? [])];
  const excluded = (x: number, z: number, pad: number): boolean =>
    exclusions.some((e) => (e.x - x) ** 2 + (e.z - z) ** 2 < (e.r + pad) ** 2);
  // Galerie de la Madeleine : aucun immeuble, arbre, réverbère ni mobilier dans le passage et ses bâtiments.
  if (ctx.passage) {
    const pts = ctx.passage.path;
    for (let i = 0; i < pts.length; i += 2) exclusions.push({ x: pts[i].x, z: pts[i].z, r: PARIS_PASSAGE.halfWidth + 5 });
  }

  // -------------------------------------------------------------------------
  // Trottoirs / esplanades : bandes plates au niveau de la route (cachent les talus)
  // -------------------------------------------------------------------------
  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const v3 = new THREE.Vector3();
  const sidewalk = (s0: number, s1: number, side: 1 | -1, width: number, color: number, step = 2): void => {
    const c = C(color);
    const cSkirt = C(PARIS.stoneShade);
    const len = wrap(s1 - s0);
    const n = Math.max(1, Math.ceil(len / step));
    const latIn = side * (W + 0.5);
    const latOut = side * (W + 0.5 + width);
    const corner = (s: number, lat: number, out: THREE.Vector3): THREE.Vector3 => {
      spline.frameAt(s, _p, _t, _r);
      return out.set(_p.x + _r.x * lat, _p.y - 0.03, _p.z + _r.z * lat);
    };
    for (let i = 0; i < n; i++) {
      const sa = s0 + (len * i) / n;
      const sb = s0 + (len * (i + 1)) / n;
      corner(sa, latIn, v0);
      corner(sb, latIn, v1);
      corner(sb, latOut, v2);
      corner(sa, latOut, v3);
      // ne pas recouvrir une autre portion de piste
      const ok = (v: THREE.Vector3): boolean => {
        const pr = track.project(v);
        const ds = Math.abs(spline.wrapDelta(pr.t * L - sa));
        return ds < 40 || Math.abs(pr.lateral) > W + 0.5;
      };
      if (!ok(v2) || !ok(v3)) continue;
      ground.quad(v0, v1, v2, v3, c, UP);
      // jupe verticale au bord extérieur
      const a = v3.clone();
      const b = v2.clone();
      const face = new THREE.Vector3().subVectors(v2, v1).setY(0).normalize();
      ground.quad(a, b, new THREE.Vector3(b.x, groundY - 0.5, b.z), new THREE.Vector3(a.x, groundY - 0.5, a.z), cSkirt, face);
    }
  };

  /** Dalle (boîte) alignée sur la piste à l'abscisse s, de latA à latB, longueur len, dessus à topY. */
  const slab = (s: number, latA: number, latB: number, len: number, topY: number, color: number, batch = ground): void => {
    const lat = (latA + latB) / 2;
    const m = trackFrame(track, s, lat);
    const wx = Math.abs(latB - latA);
    // la base du repère est à la hauteur de la route : on recale en y absolu
    m.elements[13] = 0;
    const h = topY - (groundY - 1);
    kit.put(batch, m, kit.box, 0, groundY - 1 + h / 2, 0, wx, h, len, color);
  };

  // -------------------------------------------------------------------------
  // Seine (eau) + berges
  // -------------------------------------------------------------------------
  {
    const c = C(PARIS.seine);
    for (let i = 0; i < SEINE_PATH.length - 1; i++) {
      const [ax, az] = SEINE_PATH[i];
      const [bx, bz] = SEINE_PATH[i + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const l = Math.hypot(dx, dz);
      const nx = -dz / l;
      const nz = dx / l;
      const hw = SEINE_HALF_WIDTH;
      // prolonge légèrement chaque tronçon pour couvrir les coudes
      const ex = (dx / l) * 6;
      const ez = (dz / l) * 6;
      water.quad(
        v0.set(ax - ex + nx * hw, SEINE_Y, az - ez + nz * hw),
        v1.set(bx + ex + nx * hw, SEINE_Y, bz + ez + nz * hw),
        v2.set(bx + ex - nx * hw, SEINE_Y, bz + ez - nz * hw),
        v3.set(ax - ex - nx * hw, SEINE_Y, az - ez - nz * hw),
        c,
        UP,
      );
    }
  }

  // -------------------------------------------------------------------------
  // 1. Concorde : obélisque, fontaines, chevaux de Marly
  // -------------------------------------------------------------------------
  {
    const s0 = ctx.s('concorde', 28);
    slab(s0, W + 0.5, W + 70, 130, 2.95, PARIS.pave);
    slab(ctx.s('concorde', 40), -(W + 0.5), -(W + 40), 70, 2.95, PARIS.pave);
    const ob = trackFrame(track, s0, W + 22, 'facing', -0.05);
    addObelisk(kit, props, ob);
    for (const off of [-40, 40]) addFountain(kit, props, water, trackFrame(track, wrap(s0 + off), W + 26, 'facing', -0.05));
    for (const side of [-1, 1]) {
      const m = trackFrame(track, ctx.s('concorde', 56), side * (W + 3), 'facing', 0);
      addIenaStatue(kit, props, m);
    }
    exclusions.push({ x: -28, z: -40, r: 75 });
  }

  // -------------------------------------------------------------------------
  // 2. Champs-Élysées : trottoirs larges, arbres taillés en cubes, réverbères, immeubles
  // -------------------------------------------------------------------------
  const treeSpots: Array<[number, number, number, number]> = []; // x, y, z, échelle
  const lampSpots: Array<[number, number, number]> = [];
  const benchSpots: Array<[number, number, number, number]> = []; // x, y, z, cap
  const haussSpots: Array<[number, number, number, number, number, number]> = []; // x, y, z, yaw, teinte, module (0/1 façade A/B, 2 angle)
  const houseSpots: Array<[number, number, number, number, number]> = [];

  const rowAlong = (
    s0: number,
    s1: number,
    side: 1 | -1,
    lat: number,
    step: number,
    fn: (x: number, y: number, z: number, yawToRoad: number, s: number) => void,
  ): void => {
    const len = wrap(s1 - s0);
    const n = Math.floor(len / step);
    for (let i = 0; i <= n; i++) {
      const s = wrap(s0 + i * step);
      spline.frameAt(s, _p, _t, _r);
      const x = _p.x + _r.x * side * lat;
      const z = _p.z + _r.z * side * lat;
      // cap tel que +z local regarde la piste
      const fx = -_r.x * side;
      const fz = -_r.z * side;
      fn(x, _p.y, z, Math.atan2(fx, fz), s);
    }
  };
  const addTrees = (s0: number, s1: number, side: 1 | -1, lat: number, step: number): void =>
    rowAlong(s0, s1, side, lat, step, (x, y, z) => {
      if (clear(x, z, 1.5) && !excluded(x, z, 2)) treeSpots.push([x, y - 0.02, z, 0.9 + rand() * 0.25]);
    });
  const addLamps = (s0: number, s1: number, step: number): void => {
    for (const side of [-1, 1] as const)
      rowAlong(s0, s1, side, W + 1.2, step, (x, y, z) => {
        if (clear(x, z, 0.6) && !excluded(x, z, 0)) lampSpots.push([x, y - 0.02, z]);
      });
  };
  /**
   * Îlot haussmannien continu le long de la piste : modules jointifs (pas = largeur d'un module), façades
   * A/B alternées au hasard, module d'angle à pans coupés à chaque extrémité de rangée (carrefours).
   */
  const addHauss = (s0: number, s1: number, side: 1 | -1, lat: number): void => {
    const row: Array<[number, number, number, number] | null> = [];
    rowAlong(s0, s1, side, lat, HAUSS_WIDTH - 0.15, (x, y, z, yaw) => {
      const hx = Math.cos(yaw) * (HAUSS_WIDTH / 2);
      const hz = -Math.sin(yaw) * (HAUSS_WIDTH / 2);
      const dx = Math.sin(yaw) * (HAUSS_DEPTH / 2);
      const dz = Math.cos(yaw) * (HAUSS_DEPTH / 2);
      const pts: Array<[number, number]> = [
        [x + hx + dx, z + hz + dz],
        [x - hx + dx, z - hz + dz],
        [x + hx - dx, z + hz - dz],
        [x - hx - dx, z - hz - dz],
      ];
      const ok = pts.every(([px, pz]) => clear(px, pz, 1)) && !excluded(x, z, HAUSS_WIDTH / 2);
      row.push(ok ? [x, y - 0.05, z, yaw] : null);
    });
    row.forEach((spot, i) => {
      if (!spot) return;
      const end = i === 0 || i === row.length - 1 || !row[i - 1] || !row[i + 1];
      // une rangée sur deux modules environ : un « immeuble d'angle » en bout d'îlot
      haussSpots.push([spot[0], spot[1], spot[2], spot[3], rand(), end ? 2 : rand() < 0.5 ? 0 : 1]);
    });
  };
  const addHouses = (s0: number, s1: number, side: 1 | -1, lat: number): void =>
    rowAlong(s0, s1, side, lat, 8.6, (x, y, z, yaw) => {
      if (clear(x, z, 4) && !excluded(x, z, 4)) houseSpots.push([x, y - 0.05, z, yaw, rand()]);
    });

  {
    const a = ctx.s('champs', 5);
    const b = ctx.s('etoileIn', -5);
    for (const side of [-1, 1] as const) {
      sidewalk(a, b, side, 40, PARIS.pave);
      addTrees(a, b, side, W + 3, 11);
      addTrees(a, b, side, W + 8, 11);
      addHauss(a, b, side, W + 0.5 + 26 + HAUSS_DEPTH / 2);
    }
    addLamps(ctx.s('concorde', 0), b, 24);
  }

  // -------------------------------------------------------------------------
  // 3. Étoile : place, île centrale, Arc de Triomphe (héros), couronne d'immeubles
  // -------------------------------------------------------------------------
  const etoile = centers.etoile;
  const etoileY = layout.markers.etoile.y;
  const heroes: THREE.Object3D[] = [];
  {
    kit.put(ground, frameAt(etoile.x, 0, etoile.z), kit.cyl12, 0, (etoileY - 0.15 + groundY - 1) / 2, 0, 66, etoileY - 0.15 - (groundY - 1), 66, PARIS.paveDark);
    kit.put(ground, frameAt(etoile.x, 0, etoile.z), kit.cyl12, 0, (etoileY + 0.15 + groundY) / 2, 0, 30, etoileY + 0.15 - groundY, 30, PARIS.stoneShade);
    kit.put(ground, frameAt(etoile.x, etoileY + 0.16, etoile.z), kit.cyl12, 0, 0, 0, 27, 0.04, 27, PARIS.lawn);
    exclusions.push({ x: etoile.x, z: etoile.z, r: 70 });
    // Arc : grande voûte dans l'axe des Champs-Élysées (axe x du monde)
    const arcHigh = buildArcHigh(kit).build();
    const arcLow = buildArcLow(kit).build();
    const mat = track.materials.structure;
    const lod = new THREE.LOD();
    lod.name = 'arcDeTriomphe';
    const hi = new THREE.Group();
    const hiMesh = new THREE.Mesh(arcHigh, mat);
    hiMesh.castShadow = true;
    hi.add(hiMesh, createOutline(arcHigh, 0.12));
    const lo = new THREE.Mesh(arcLow, mat);
    lod.addLevel(hi, 0);
    lod.addLevel(lo, 260);
    lod.position.set(etoile.x, etoileY + 0.15, etoile.z);
    lod.rotation.y = Math.PI / 2;
    heroes.push(lod);
    // couronne d'immeubles (les 12 avenues passent entre eux)
    for (let k = 0; k < 12; k++) {
      const a = ((k + 0.5) / 12) * Math.PI * 2;
      const r = 92;
      const x = etoile.x + Math.cos(a) * r;
      const z = etoile.z + Math.sin(a) * r;
      if (!clear(x, z, 10)) continue;
      haussSpots.push([x, etoileY, z, Math.atan2(-Math.cos(a), -Math.sin(a)), rand(), 2]);
    }
  }

  // -------------------------------------------------------------------------
  // 4. Iéna / Trocadéro
  // -------------------------------------------------------------------------
  {
    const a = ctx.s('iena', 0);
    const b = ctx.s('trocaderoOut', 30);
    for (const side of [-1, 1] as const) {
      addTrees(a, b, side, W + 3, 12);
      addHauss(a, b, side, W + 4 + HAUSS_DEPTH / 2);
    }
    addLamps(a, b, 26);
  }

  // -------------------------------------------------------------------------
  // 5. Pont d'Iéna (statues aux 4 angles) + Tour Eiffel (héros) + Champ-de-Mars
  // -------------------------------------------------------------------------
  {
    const cross = track.project(new THREE.Vector3(-290, 0, 237));
    const sc = cross.t * L;
    for (const off of [-24, 24]) {
      for (const side of [-1, 1]) addIenaStatue(kit, props, trackFrame(track, wrap(sc + off), side * (W + 2.5), 'facing', -0.05));
    }
    addLamps(wrap(sc - 30), wrap(sc + 30), 15);

    const sE = ctx.s('eiffel', 60);
    slab(sE, -(W + 0.5), -(W + 14), 70, -0.05, PARIS.lawn);
    slab(sE, W + 0.5, W + 70, 110, -0.05, PARIS.lawn);
    // allées du Champ-de-Mars
    slab(sE, W + 0.5, W + 70, 8, 0.0, 0xd8c9a3, ground);
    track.spline.frameAt(sE, _p, _t, _r);
    exclusions.push({ x: _p.x + _r.x * 40, z: _p.z + _r.z * 40, r: 50 });
    const eg = buildEiffelGeometry(kit);
    const mat = track.materials.structure;
    const latticeMat = eiffelLatticeMaterial();
    const lod = new THREE.LOD();
    lod.name = 'tourEiffel';
    const mk = (geo: THREE.BufferGeometry, m: THREE.Material, name: string): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.name = name;
      mesh.castShadow = true;
      return mesh;
    };
    const hi = new THREE.Group();
    hi.add(mk(eg.solid, mat, 'eiffelSolid'), createOutline(eg.outline, 0.1), mk(eg.lattice, latticeMat, 'eiffelLattice'));
    const lo = new THREE.Group();
    lo.add(mk(eg.solid, mat, 'eiffelSolid'), mk(eg.lattice, latticeMat, 'eiffelLattice'));
    lod.addLevel(hi, 0);
    lod.addLevel(lo, 380);
    lod.position.set(_p.x, _p.y, _p.z);
    lod.rotation.y = Math.atan2(_t.x, _t.z);
    heroes.push(lod);
    for (const side of [-1, 1] as const) addTrees(wrap(sE + 45), ctx.s('quais', 0), side, W + 4, 10);
  }

  // -------------------------------------------------------------------------
  // 6. Quais : trottoir rive gauche, bouquinistes sur le parapet, péniches, pont-tunnel
  // -------------------------------------------------------------------------
  const bouquinistes: Array<[number, number, number, number]> = [];
  const sTunnel = ctx.s('quais', 35);
  const tunnelLen = 46;
  {
    const b = ctx.s('quaiRamp', 55);
    sidewalk(ctx.s('eiffel', 100), b, 1, 20, PARIS.pave);
    addHauss(ctx.s('eiffel', 100), b, 1, W + 0.5 + 16 + HAUSS_DEPTH / 2);
    addTrees(ctx.s('eiffel', 100), b, 1, W + 4, 10);
    addLamps(ctx.s('eiffel', 110), b, 22);
    // bouquinistes : boîtes vertes sur le parapet côté Seine (gauche), par groupes
    rowAlong(ctx.s('eiffel', 110), ctx.s('notreDame', 0), -1, W + 0.25, 2.3, (x, y, z, yaw, s) => {
      const dT = Math.abs(spline.wrapDelta(s - sTunnel));
      if (dT < tunnelLen / 2 + 4) return;
      if (Math.floor(s / 14) % 4 === 3) return; // trouées
      bouquinistes.push([x, y + 0.9, z, yaw + Math.PI]);
    });
    // péniches amarrées
    for (const off of [30, 75, 125]) {
      const m = trackFrame(track, ctx.s('eiffel', 110 + off), -(W + 8.5), 'along');
      m.elements[13] = SEINE_Y - 0.3;
      const rot = new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeRotationY(Math.PI / 2));
      addPeniche(kit, props, rot, 24 + rand() * 8, [0x2b3a55, 0x6b2b2b, 0x2f4f3a][Math.floor(rand() * 3)]);
    }
    // pont de pierre au-dessus de la voie sur berge (tunnel court)
    addQuaiBridge(kit, props, trackFrame(track, sTunnel, 0, 'along'), W + 0.5, tunnelLen);
  }

  // -------------------------------------------------------------------------
  // 7. Notre-Dame (héros) sur l'île de la Cité : la Seine se divise autour de l'île, la façade
  //    occidentale regarde la boucle du parvis, la nef et la flèche se lisent de profil depuis les quais.
  // -------------------------------------------------------------------------
  {
    const c = centers.notreDame;
    const y = layout.markers.notreDame.y;
    // parvis (île centrale de la boucle)
    kit.put(ground, frameAt(c.x, 0, c.z), kit.cyl12, 0, (y - 0.05 + groundY - 1) / 2, 0, 12, y - 0.05 - (groundY - 1), 12, PARIS.pave);
    // bras de Seine autour de l'île (sous la dalle de l'île) et quais de pierre
    const ix0 = c.x + 42;
    const ix1 = c.x + 160;
    water.quad(
      v0.set(ix0 - 6, SEINE_Y, c.z - 52),
      v1.set(ix1 + 60, SEINE_Y, c.z - 52),
      v2.set(ix1 + 60, SEINE_Y, c.z + 52),
      v3.set(ix0 - 6, SEINE_Y, c.z + 52),
      C(PARIS.seine),
      UP,
    );
    const islandH = y - 0.05 - (groundY - 1);
    kit.put(ground, frameAt((ix0 + ix1) / 2, 0, c.z), kit.box, 0, (y - 0.05 + groundY - 1) / 2, 0, ix1 - ix0, islandH, 62, PARIS.stoneShade);
    kit.put(ground, frameAt(ix1, 0, c.z), kit.cyl12, 0, (y - 0.05 + groundY - 1) / 2, 0, 31, islandH, 31, PARIS.stoneShade);
    // pelouses et allées (square Jean-XXIII à l'est), parvis pavé devant la façade
    kit.put(ground, frameAt(ix0 + 14, y - 0.02, c.z), kit.box, 0, 0, 0, 26, 0.04, 58, PARIS.pave);
    kit.put(ground, frameAt(ix1 + 4, y - 0.02, c.z), kit.cyl12, 0, 0, 0, 26, 0.04, 26, PARIS.lawn);
    for (const dz of [-27, 27]) kit.put(ground, frameAt((ix0 + ix1) / 2 + 10, y - 0.02, c.z + dz), kit.box, 0, 0, 0, ix1 - ix0 - 30, 0.04, 6, PARIS.lawn);
    // passerelle reliant la boucle du parvis à l'île (sur le bras de Seine)
    kit.put(ground, frameAt(c.x + 34, 0, c.z), kit.box, 0, (y - 0.05 + groundY - 1) / 2, 0, 18, islandH, 30, PARIS.stoneShade);
    // la cathédrale (héros : détail + contour + vitraux de près, coque simple de loin)
    const nd = buildNotreDame(kit);
    const lod = new THREE.LOD();
    lod.name = 'notreDame';
    const hi = new THREE.Group();
    const solid = new THREE.Mesh(nd.solid, track.materials.structure);
    solid.name = 'notreDameSolid';
    solid.castShadow = true;
    solid.receiveShadow = true;
    const glassMesh = new THREE.Mesh(nd.glass, new THREE.MeshBasicMaterial({ vertexColors: true }));
    glassMesh.name = 'notreDameGlass';
    hi.add(solid, createOutline(nd.hull, 0.16), glassMesh);
    const lo = new THREE.Mesh(nd.low, track.materials.structure);
    lo.name = 'notreDameLow';
    lod.addLevel(hi, 0);
    lod.addLevel(lo, 420);
    // façade à l'ouest de l'île, regard vers la boucle (−x monde) : rotation −π/2 (repère direct)
    lod.position.set(ix0 + 8, y, c.z);
    lod.rotation.y = -Math.PI / 2;
    heroes.push(lod);
    exclusions.push({ x: (ix0 + ix1) / 2, z: c.z, r: 80 });
    // arbres du square (pointe est) et des quais de l'île
    for (const [dx, dz] of [
      [-6, -14],
      [4, 12],
      [10, -4],
      [-8, 6],
      [16, 10],
      [14, -16],
    ] as const)
      treeSpots.push([ix1 + 6 + dx, y, c.z + dz, 0.85]);
    for (let k = 0; k < 6; k++) for (const dz of [-28, 28]) treeSpots.push([ix0 + 30 + k * 13, y, c.z + dz, 0.8]);
  }

  // -------------------------------------------------------------------------
  // 8. Louvre : cour Napoléon (pyramides), ailes, guichets
  // -------------------------------------------------------------------------
  {
    const y = layout.markers.louvre.y;
    const sMid = ctx.s('slalom2', 19.6);
    const sCour = ctx.s('louvre', 45);
    slab(sCour, W + 0.5, W + 80, 120, y - 0.05, PARIS.pave);
    const pyr = trackFrame(track, sMid, W + 18, 'facing', -0.05);
    pyr.elements[13] = y - 0.05;
    addPyramid(kit, props, water, pyr, 21, 13);
    for (const off of [-22, 22]) {
      const sp = trackFrame(track, wrap(sMid + off), W + 10, 'facing', -0.05);
      sp.elements[13] = y - 0.05;
      addPyramid(kit, props, water, sp, 6, 4);
    }
    const wing = trackFrame(track, sCour, W + 70, 'facing', -0.05);
    wing.elements[13] = y - 0.05;
    addLouvreWing(kit, props, wing, 110);
    const c = centers.notreDame;
    addLouvreWing(kit, props, frameAt(c.x - 8, y - 0.05, c.z - 82, -Math.PI / 2), 44);
    track.spline.frameAt(sCour, _p, _t, _r);
    exclusions.push({ x: _p.x + _r.x * 50, z: _p.z + _r.z * 50, r: 70 });
    const sG = ctx.s('guichets', 15);
    addGuichets(kit, props, trackFrame(track, sG, 0, 'along'), W + 0.5, 30);
    addLamps(ctx.s('louvre', 0), ctx.s('guichets', 0), 20);
  }

  // -------------------------------------------------------------------------
  // 9-10. Montmartre : pavés, maisons étroites, Butte + Sacré-Cœur, escaliers
  // -------------------------------------------------------------------------
  const sCobA = ctx.s('montmartre', 0);
  const sCobB = ctx.s('crest', 12);
  {
    // pavés : damier sur la route (décalque)
    const cA = C(PARIS.pave);
    const cB = C(PARIS.paveDark);
    const len = wrap(sCobB - sCobA);
    const step = 1.5;
    const n = Math.ceil(len / step);
    const cols = 10;
    const span = 2 * (R - 1.2);
    for (let i = 0; i < n; i++) {
      const sa = sCobA + i * step;
      const sb = sa + step;
      for (let k = 0; k < cols; k++) {
        const la = -R + 1.2 + (span * k) / cols;
        const lb = la + span / cols;
        spline.frameAt(sa, _p, _t, _r);
        v0.set(_p.x + _r.x * la, _p.y + 0.04, _p.z + _r.z * la);
        v3.set(_p.x + _r.x * lb, _p.y + 0.04, _p.z + _r.z * lb);
        spline.frameAt(sb, _p, _t, _r);
        v1.set(_p.x + _r.x * la, _p.y + 0.04, _p.z + _r.z * la);
        v2.set(_p.x + _r.x * lb, _p.y + 0.04, _p.z + _r.z * lb);
        decal.quad(v0, v1, v2, v3, (i + k) % 2 === 0 ? cA : cB, UP);
      }
    }
    for (const side of [-1, 1] as const) addHouses(ctx.s('montmartre', 10), ctx.s('mm4', 40), side, W + 5);
    addLamps(sCobA, ctx.s('mm4', 50), 18);

    // Butte : socle herbeux + Sacré-Cœur, tourné vers les jardins (est)
    const h = centers.butte;
    const yTop = layout.markers.crest.y;
    const sc = { x: h.x - 58, z: h.z };
    kit.put(ground, frameAt(sc.x, 0, sc.z), kit.cyl12, 0, (yTop - 0.05 + groundY - 1) / 2, 0, 28, yTop - 0.05 - (groundY - 1), 28, PARIS.lawn);
    kit.put(ground, frameAt(sc.x, yTop - 0.02, sc.z), kit.box, 0, 0, 0, 34, 0.04, 34, PARIS.pave);
    addSacreCoeur(kit, props, frameAt(sc.x - 2, yTop - 0.05, sc.z, Math.PI / 2));
    exclusions.push({ x: sc.x, z: sc.z, r: 34 });
    // Terre-plein de l'épingle (infranchissable, cf. installButteMedian) : muret de pierre, haie taillée,
    // jardinières et réverbères entre les deux branches.
    {
      const x0 = h.x + 2;
      const x1 = h.x + 44;
      const segs = 7;
      for (let k = 0; k < segs; k++) {
        const xa = x0 + ((x1 - x0) * k) / segs;
        const xb = x0 + ((x1 - x0) * (k + 1)) / segs;
        const xm = (xa + xb) / 2;
        const g = track.sampleGround(xm, h.z);
        const y = g ? g.height : yTop;
        const m = frameAt(xm, y, h.z);
        kit.put(props, m, kit.box, 0, 0.45, 0, xb - xa + 0.05, 0.9, 2.0, PARIS.stoneShade);
        kit.put(props, m, kit.box, 0, 0.95, 0, xb - xa + 0.1, 0.12, 2.2, PARIS.stoneLight);
        kit.put(props, m, kit.box, 0, 1.45, 0, xb - xa - 0.4, 0.9, 1.4, PARIS.foliageDark);
      }
    }
    // Descente : maisons puis immeubles, arbres
    for (const side of [-1, 1] as const) {
      addHouses(ctx.s('descent', 20), ctx.s('descent', 90), side, W + 5);
      addHauss(ctx.s('descent', 95), ctx.s('faubourg', 0), side, W + 4 + HAUSS_DEPTH / 2);
      addTrees(ctx.s('descent', 30), ctx.s('faubourg', 0), side, W + 3, 13);
    }
  }

  // -------------------------------------------------------------------------
  // 11. Palais de l'Élysée (côté est) + panneau « Bail de 5 ans à pourvoir »
  // -------------------------------------------------------------------------
  let flagMesh: THREE.Mesh | null = null;
  {
    const y = layout.markers.elysee.y;
    const sP = ctx.s('elysee', 52);
    slab(sP, W + 0.5, W + 75, 90, y - 0.05, PARIS.pave);
    const pal = trackFrame(track, sP, W + 2.2, 'facing', -0.05);
    addElysee(kit, props, pal);
    track.spline.frameAt(sP, _p, _t, _r);
    exclusions.push({ x: _p.x + _r.x * 50, z: _p.z + _r.z * 50, r: 48 });
    const a = ctx.s('elysee', 0);
    const b = ctx.s('royale', 0);
    sidewalk(a, b, -1, 22, PARIS.pave);
    addHauss(a, b, -1, W + 0.5 + 8 + HAUSS_DEPTH / 2);
    addTrees(a, b, -1, W + 3, 12);
    addLamps(a, b, 20);
    // panneau d'agence (bon enfant) devant la grille
    const panel = trackFrame(track, ctx.s('elysee', 36), W + 2.4, 'facing', -0.05);
    addAgencyPanelFrame(kit, props, panel);
    const signMesh = createAgencySign();
    signMesh.matrixAutoUpdate = false;
    signMesh.matrix.multiplyMatrices(panel, new THREE.Matrix4().makeTranslation(0, 3.2, 0.0));
    track.decor.add(signMesh);
    // drapeau tricolore animé sur le toit du palais
    const flag = new GeometryBatch();
    const fm = new THREE.Matrix4();
    const stripes = [PARIS.blue, PARIS.white, PARIS.red];
    for (let k = 0; k < 3; k++) {
      fm.compose(new THREE.Vector3(0.6 + k * 1.2, 0, 0), new THREE.Quaternion(), new THREE.Vector3(1.2, 2.2, 1));
      flag.add(kit.plane, fm, stripes[k]);
    }
    const fMesh = new THREE.Mesh(flag.build(), parisMaterial({ side: THREE.DoubleSide }));
    fMesh.name = 'flag';
    fMesh.position.copy(new THREE.Vector3(0, 22.3, -44).applyMatrix4(pal));
    track.decor.add(fMesh);
    flagMesh = fMesh;
  }

  // -------------------------------------------------------------------------
  // Raccourci : Galerie de la Madeleine (passage couvert à l'angle de la rue Royale)
  // -------------------------------------------------------------------------
  if (ctx.passage) {
    const pd = buildPassageDecor(
      {
        kit,
        path: ctx.passage.path,
        props,
        ground,
        decal,
        groundY,
        onRoad: (x, z, margin) => Math.abs(spline.lateralOf(x, z)) <= R + margin,
      },
      ctx.passage.pillars,
    );
    const signs = createPassageSigns(pd.portals);
    if (signs) track.decor.add(signs);
  }

  // -------------------------------------------------------------------------
  // Détails de rue (retour PO) : cafés-terrasses, kiosques, colonnes Morris, vélos, boulangeries
  // -------------------------------------------------------------------------
  {
    type StreetFn = (m: THREE.Matrix4) => void;
    const spot = (name: string, off: number, side: 1 | -1, lat: number, fn: StreetFn, foot = 3): void => {
      const s = ctx.s(name, off);
      const m = trackFrame(track, s, side * (W + lat), 'facing', -0.03);
      const x = m.elements[12];
      const z = m.elements[14];
      if (!clear(x, z, foot) || excluded(x, z, 0)) return;
      fn(m);
    };
    const cafe: StreetFn = (m) => addCafeTerrace(kit, props, m, 4);
    const kiosk: StreetFn = (m) => addKiosk(kit, props, m);
    const morris: StreetFn = (m) => addMorrisColumn(kit, props, m);
    const bikes: StreetFn = (m) => addBikeStation(kit, props, m, 6);
    const boul: StreetFn = (m) => addBoulangerie(kit, props, m);
    // Champs-Élysées : terrasses entre les rangées d'arbres et les façades
    for (const [off, side] of [
      [40, 1],
      [120, -1],
      [175, 1],
      [250, -1],
    ] as const)
      spot('champs', off, side, 15, cafe, 6);
    for (const [off, side] of [
      [65, -1],
      [215, 1],
    ] as const)
      spot('champs', off, side, 11.5, kiosk);
    for (const [off, side] of [
      [95, 1],
      [160, -1],
      [265, 1],
    ] as const)
      spot('champs', off, side, 5.5, morris);
    spot('champs', 30, -1, 12, bikes, 4);
    // Quais rive gauche : vélos, colonne Morris, kiosque, boulangerie
    spot('eiffel', 125, 1, 10, bikes, 4);
    spot('eiffel', 145, 1, 5.5, morris);
    spot('quais', 80, 1, 11.5, kiosk);
    spot('quais', 100, 1, 12, boul, 5);
    // Élysée (trottoir ouest) : boulangerie, café, Morris
    spot('elysee', 20, -1, 12, boul, 5);
    spot('elysee', 70, -1, 13, cafe, 6);
    spot('elysee', 48, -1, 5.5, morris);
    // Descente de la Butte : café et boulangerie de quartier
    spot('descent', 110, 1, 12, cafe, 6);
    spot('descent', 140, -1, 12, boul, 5);
    // Place du Tertre (sur la Butte, devant le Sacré-Cœur) : terrasse
    {
      const h = centers.butte;
      const yTop = layout.markers.crest.y;
      addCafeTerrace(kit, props, frameAt(h.x - 50, yTop - 0.03, h.z + 18, Math.PI / 2), 3);
      addMorrisColumn(kit, props, frameAt(h.x - 40, yTop - 0.03, h.z - 16));
    }
    // Concorde : kiosque
    spot('concorde', 10, -1, 6, kiosk);
    // Entrées de métro Art nouveau (génériques) et fontaines Wallace
    const metro: StreetFn = (m) => addMetroEntrance(kit, props, m);
    const wallace: StreetFn = (m) => addWallaceFountain(kit, props, m);
    spot('champs', 140, 1, 11.5, metro, 4);
    spot('champs', 200, -1, 11.5, metro, 4);
    spot('elysee', 30, -1, 9, metro, 4);
    spot('quais', 60, 1, 11, metro, 4);
    spot('champs', 80, -1, 5.5, wallace, 1.5);
    spot('eiffel', 160, 1, 6, wallace, 1.5);
    spot('elysee', 58, -1, 5.5, wallace, 1.5);
    // Bancs Davioud entre les arbres (Champs-Élysées, quais, Élysée), tournés vers la chaussée
    const bench = (s0: number, s1: number, side: 1 | -1, lat: number, step: number): void =>
      rowAlong(s0, s1, side, lat, step, (x, y, z, yaw) => {
        if (clear(x, z, 0.8) && !excluded(x, z, 1)) benchSpots.push([x, y - 0.02, z, yaw]);
      });
    for (const side of [-1, 1] as const) bench(ctx.s('champs', 10.5), ctx.s('etoileIn', -10), side, W + 5.5, 33);
    bench(ctx.s('eiffel', 115), ctx.s('quaiRamp', 40), 1, W + 2.6, 27);
    bench(ctx.s('elysee', 0), ctx.s('elysee', 90), -1, W + 2.6, 30);
  }

  // Bateau-mouche : va-et-vient sur la Seine (1 draw call, animé)
  {
    // départ à l'ouest de l'île de la Cité (le bras principal passe sous la boucle du parvis)
    const pts = SEINE_PATH.slice(0, 5).map(([x, z], i) => new THREE.Vector3(i === 0 ? centers.notreDame.x + 30 : x, SEINE_Y + 0.5, z - 4));
    const lens: number[] = [0];
    for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const total = lens[lens.length - 1];
    const boat = new THREE.Mesh(buildBateauMouche(kit), track.materials.structure);
    boat.name = 'bateauMouche';
    boat.castShadow = true;
    track.decor.add(boat);
    const speed = 5;
    const placeBoat = (time: number): void => {
      const cyc = (time * speed) % (2 * total);
      const fwd = cyc < total;
      const d = fwd ? cyc : 2 * total - cyc;
      let i = 1;
      while (i < lens.length - 1 && lens[i] < d) i++;
      const a = pts[i - 1];
      const bb = pts[i];
      const f = (d - lens[i - 1]) / Math.max(1e-6, lens[i] - lens[i - 1]);
      boat.position.lerpVectors(a, bb, f);
      // décalage vers la rive selon le sens (on se croise sans se toucher)
      const dx = bb.x - a.x;
      const dz = bb.z - a.z;
      const l = Math.hypot(dx, dz) || 1;
      boat.position.x += (-dz / l) * (fwd ? 4 : -4);
      boat.position.z += (dx / l) * (fwd ? 4 : -4);
      boat.rotation.y = Math.atan2(-(fwd ? dz : -dz), fwd ? dx : -dx);
    };
    placeBoat(0);
    track.addUpdater((_dt, time) => placeBoat(time));
  }

  // -------------------------------------------------------------------------
  // Meshes fusionnés
  // -------------------------------------------------------------------------
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string, cast: boolean): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    track.decor.add(mesh);
    return mesh;
  };
  add(ground.build(), track.materials.terrain, 'parisGround', false);
  add(props.build(), track.materials.structure, 'parisProps', true);
  add(
    water.build(),
    createToonMaterial({ vertexColors: true, emissive: new THREE.Color(0x1d3a44), emissiveIntensity: 0.6 }),
    'seine',
    false,
  );
  add(
    decal.build(),
    parisMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    'paves',
    false,
  );
  for (const h of heroes) track.decor.add(h);

  // -------------------------------------------------------------------------
  // InstancedMesh : immeubles, maisons, arbres, réverbères, bouquinistes, voitures
  // -------------------------------------------------------------------------
  const mat = track.materials.structure;
  const tint = new THREE.Color();
  const inst = (geo: THREE.BufferGeometry, count: number, name: string, cast: boolean): THREE.InstancedMesh => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, count));
    m.name = name;
    m.castShadow = cast;
    m.receiveShadow = true;
    m.count = count;
    track.decor.add(m);
    return m;
  };
  {
    // Îlots haussmanniens : 3 InstancedMesh (façade A, façade B, angle) sur un matériau à atlas commun.
    const fMat = facadeMaterial();
    for (const kind of [0, 1, 2] as const) {
      const spots = haussSpots.filter((h) => h[5] === kind);
      const m = new THREE.InstancedMesh(facadeModuleGeometry(kind === 1 ? 1 : 0, kind === 2), fMat, Math.max(1, spots.length));
      m.name = kind === 2 ? 'haussmannCorner' : 'haussmann';
      m.receiveShadow = true;
      m.count = spots.length;
      track.decor.add(m);
      spots.forEach(([x, y, z, yaw, r], i) => {
        // continuité de l'îlot dans les courbes : léger recouvrement latéral
        setInstance(m, i, x, y, z, yaw, 1, 1);
        if (kind !== 2) m.setMatrixAt(i, _m.multiply(new THREE.Matrix4().makeScale(1.03, 1, 1)));
        m.setColorAt(i, tint.setHSL(0.1 + r * 0.03, 0.3, 0.9 + r * 0.1));
      });
      finish(m);
    }
  }
  {
    const pastel = [0xf3e2c0, 0xe9c9b0, 0xf6f0e2, 0xd9e3cf, 0xf0d9a6, 0xe6d2d8];
    const m = inst(montmartreHouseGeometry(kit), houseSpots.length, 'montmartreHouses', false);
    houseSpots.forEach(([x, y, z, yaw, r], i) => {
      setInstance(m, i, x, y, z, yaw, 1, 0.9 + r * 0.3);
      m.setColorAt(i, tint.setHex(pastel[Math.floor(r * pastel.length) % pastel.length]));
    });
    finish(m);
  }
  {
    const m = inst(treeGeometry(kit), treeSpots.length, 'trees', true);
    treeSpots.forEach(([x, y, z, sc], i) => setInstance(m, i, x, y, z, 0, sc));
    finish(m);
  }
  {
    const m = inst(davioudBenchGeometry(kit), benchSpots.length, 'davioudBenches', false);
    benchSpots.forEach(([x, y, z, yaw], i) => setInstance(m, i, x, y, z, yaw));
    finish(m);
  }
  {
    const m = inst(lampGeometry(kit), lampSpots.length, 'lamps', false);
    lampSpots.forEach(([x, y, z], i) => setInstance(m, i, x, y, z, 0));
    finish(m);
  }
  {
    const m = inst(bouquinisteGeometry(kit), bouquinistes.length, 'bouquinistes', false);
    bouquinistes.forEach(([x, y, z, yaw], i) => setInstance(m, i, x, y, z, yaw));
    finish(m);
  }
  const traffic = inst(carGeometry(kit), 6, 'etoileTraffic', true);
  {
    const colors = [0xe9e4d8, 0x3d5a80, 0xb23a48, 0x2a2a2a, 0xf2c14e, 0x7a8b99];
    for (let i = 0; i < 6; i++) traffic.setColorAt(i, tint.setHex(colors[i]));
    finish(traffic);
    traffic.frustumCulled = false;
  }

  if (flagMesh) {
    const f = flagMesh;
    track.addUpdater((_dt, time) => {
      f.rotation.y = 0.35 * Math.sin(time * 1.7) + 0.15 * Math.sin(time * 4.3);
    });
  }
  kit.dispose();
  return { traffic };
}

function finish(m: THREE.InstancedMesh): void {
  m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
  m.computeBoundingSphere();
}

/**
 * Affiche d'agence immobilière (clin d'œil bon enfant, DESIGN §7.6). Texte en CanvasTexture si un
 * DOM est disponible ; sinon (tests Node) simple panneau coloré.
 */
function createAgencySign(): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(4, 2.2);
  let mat: THREE.Material;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 280;
    const g = cv.getContext('2d');
    if (g) {
      g.fillStyle = '#fbf8f0';
      g.fillRect(0, 0, 512, 280);
      g.fillStyle = '#c8323c';
      g.fillRect(0, 0, 512, 78);
      g.fillStyle = '#ffffff';
      g.font = 'bold 54px sans-serif';
      g.textAlign = 'center';
      g.fillText('À LOUER', 256, 58);
      g.fillStyle = '#1d2a4a';
      g.font = 'bold 34px sans-serif';
      g.fillText('Bail de 5 ans à pourvoir.', 256, 140);
      g.font = '30px sans-serif';
      g.fillText('Visites en avril-mai 2027.', 256, 192);
      g.fillStyle = '#1d4fbf';
      g.fillRect(0, 250, 171, 30);
      g.fillStyle = '#ffffff';
      g.fillRect(171, 250, 170, 30);
      g.fillStyle = '#e63946';
      g.fillRect(341, 250, 171, 30);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    mat = new THREE.MeshBasicMaterial({ map: tex });
  } else {
    mat = new THREE.MeshBasicMaterial({ color: 0xfbf8f0 });
  }
  const m = new THREE.Mesh(geo, mat);
  m.name = 'agencySign';
  return m;
}
