/**
 * Variante « Miroir » générique (tous les circuits, y compris ceux ajoutés plus tard) : symétrie X.
 *
 * Le circuit d'origine est construit tel quel puis enveloppé :
 *  - visuel : `root` = groupe d'échelle (−1, 1, 1) contenant la racine d'origine. Three.js inverse l'ordre des
 *    faces (frontFace) quand le déterminant de la matrice monde est négatif, et la matrice normale (inverse
 *    transposée) symétrise les normales : winding, éclairage et ombres restent corrects ;
 *  - textes : les maillages texturés par un canvas (panneaux, affiches, atlas) voient leurs UV inversées en u
 *    triangle par triangle (chaque quad garde sa région d'atlas) → lecture normale ; les sprites (toujours
 *    face caméra) ne sont pas inversés par Three ;
 *  - gameplay : ligne centrale, spawn, grille, tremplins, boîtes, raccourcis, obstacles mobiles symétrisés ;
 *    `sampleGround` / `project` / `touchShortcuts` interrogent le circuit d'origine au point symétrique
 *    (latéral et normales inversés). Les t (checkpoints, pièces) sont identiques : l'abscisse curviligne est
 *    invariante par symétrie, la longueur aussi.
 */
import * as THREE from 'three';
import type { GroundHit, HardShortcut, ShortcutInfo, TrackData, TrackProjection } from '../../core/types';

/** Circuit miroir + accès au circuit d'origine (tests, debug). */
export interface MirroredTrack extends TrackData {
  mirrorOf: TrackData;
}

const mx = (v: THREE.Vector3): THREE.Vector3 => new THREE.Vector3(-v.x, v.y, v.z);

/** Inverse u dans chaque triangle (u' = umin + umax − u) d'une géométrie (clonée, non indexée). */
export function flipTriangleU(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const uv = g.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (!uv) return g;
  for (let i = 0; i + 2 < uv.count; i += 3) {
    const a = uv.getX(i);
    const b = uv.getX(i + 1);
    const c = uv.getX(i + 2);
    const s = Math.min(a, b, c) + Math.max(a, b, c);
    uv.setX(i, s - a);
    uv.setX(i + 1, s - b);
    uv.setX(i + 2, s - c);
  }
  uv.needsUpdate = true;
  return g;
}

function hasCanvasMap(mat: THREE.Material | THREE.Material[]): boolean {
  const list = Array.isArray(mat) ? mat : [mat];
  return list.some((m) => {
    const map = (m as THREE.MeshBasicMaterial).map;
    return !!map && ((map as THREE.CanvasTexture).isCanvasTexture === true || map.userData.text === true || (typeof HTMLCanvasElement !== 'undefined' && map.image instanceof HTMLCanvasElement));
  });
}

/** Ré-symétrise localement les textes (maillages à texture canvas). Renvoie le nombre de maillages corrigés. */
export function unmirrorTexts(root: THREE.Object3D): number {
  let n = 0;
  const done = new Map<THREE.BufferGeometry, THREE.BufferGeometry>(); // géométries partagées : retournées une fois
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (o as THREE.Sprite).isSprite) return;
    if (!hasCanvasMap(m.material)) return;
    const flipped = done.get(m.geometry) ?? flipTriangleU(m.geometry);
    done.set(m.geometry, flipped);
    m.geometry = flipped;
    n++;
  });
  return n;
}

/** Raccourci fou retourné : chemin symétrique, côtés échangés ; ouverture partagée avec l'original. */
function mirrorHard(h: HardShortcut): HardShortcut {
  return {
    name: h.name,
    kind: h.kind,
    entryT: h.entryT,
    exitT: h.exitT,
    returnT: h.returnT,
    path: h.path.map(mx),
    length: h.length,
    halfWidth: h.halfWidth,
    failFrom: h.failFrom,
    failTo: h.failTo,
    get open() {
      return h.open;
    },
    setOpen: (open) => h.setOpen(open),
    locate: (x, z, out) => {
      if (!h.locate(-x, z, out)) return false;
      out.v = -out.v;
      return true;
    },
  };
}

export function mirrorTrack(base: TrackData): MirroredTrack {
  // --- Visuel
  const root = new THREE.Group();
  root.name = `mirror:${base.root.name}`;
  root.scale.set(-1, 1, 1);
  root.add(base.root);
  const textCount = unmirrorTexts(base.root);
  root.userData.mirroredTexts = textCount;

  // --- Ligne centrale (même type de spline ⇒ même longueur, mêmes t)
  const src = base.centerline;
  const centerline = new THREE.CatmullRomCurve3(src.points.map(mx), src.closed, src.curveType, src.tension);
  centerline.arcLengthDivisions = src.arcLengthDivisions;

  // --- Requêtes (objets réutilisés : zéro allocation)
  const q = new THREE.Vector3();
  const hit: GroundHit = { height: 0, normal: new THREE.Vector3(0, 1, 0), surface: 'road', grip: 1, speedMult: 1 };
  const proj: TrackProjection = { t: 0, point: new THREE.Vector3(), tangent: new THREE.Vector3(0, 0, 1), lateral: 0 };
  const home = new THREE.Vector3();
  const sampleGround = (x: number, z: number): GroundHit | null => {
    const h = base.sampleGround(-x, z);
    if (!h) return null;
    hit.height = h.height;
    hit.normal.set(-h.normal.x, h.normal.y, h.normal.z);
    hit.surface = h.surface;
    hit.grip = h.grip ?? 1;
    hit.speedMult = h.speedMult ?? 1;
    hit.launchUp = h.launchUp;
    return hit;
  };
  const project = (p: THREE.Vector3): TrackProjection => {
    const r = base.project(q.set(-p.x, p.y, p.z));
    proj.t = r.t;
    proj.point.set(-r.point.x, r.point.y, r.point.z);
    proj.tangent.set(-r.tangent.x, r.tangent.y, r.tangent.z);
    proj.lateral = -r.lateral;
    proj.home = r.home ? home.set(-r.home.x, r.home.y, r.home.z) : undefined;
    return proj;
  };

  // --- Obstacles mobiles : copies symétriques mises à jour après l'update d'origine
  const srcObs = base.movingObstacles;
  const movingObstacles = srcObs?.map((o) => ({ position: mx(o.position), radius: o.radius, ...(o.soft ? { soft: { ...o.soft } } : {}), ...(o.freeLat === undefined ? {} : { freeLat: -o.freeLat }) }));
  const syncObstacles = (): void => {
    if (!srcObs || !movingObstacles) return;
    for (let i = 0; i < srcObs.length && i < movingObstacles.length; i++) {
      const s = srcObs[i].position;
      movingObstacles[i].position.set(-s.x, s.y, s.z);
      movingObstacles[i].radius = srcObs[i].radius;
      const a = srcObs[i].soft;
      const b = movingObstacles[i].soft;
      if (a && b) {
        b.vx = -a.vx;
        b.vz = a.vz;
        b.sx = -a.sx;
        b.sz = a.sz;
      }
    }
  };

  const shortcuts: ShortcutInfo[] | undefined = base.shortcuts?.map((s) => ({
    name: s.name,
    entryT: s.entryT,
    exitT: s.exitT,
    entry: mx(s.entry),
    exit: mx(s.exit),
    path: s.path.map(mx),
    botChance: s.botChance,
  }));

  const out: MirroredTrack = {
    name: `${base.name} (miroir)`,
    root,
    centerline,
    roadHalfWidth: base.roadHalfWidth,
    wallHalfWidth: base.wallHalfWidth,
    length: base.length,
    spawn: { position: mx(base.spawn.position), forward: mx(base.spawn.forward) },
    ramps: base.ramps.map((r) => ({ position: mx(r.position), forward: mx(r.forward), launchUp: r.launchUp, ...(r.glide ? { glide: { ...r.glide } } : {}) })),
    sampleGround,
    project,
    environment: base.environment,
    variant: 'mirror',
    mirrorOf: base,
  };
  // Tremplins dynamiques (ex. pont levant de Hambourg : objet mis à jour par l'origine) → resynchronisés.
  const syncRamps = (): void => {
    for (let i = 0; i < base.ramps.length && i < out.ramps.length; i++) {
      const a = base.ramps[i];
      const b = out.ramps[i];
      b.position.set(-a.position.x, a.position.y, a.position.z);
      b.forward.set(-a.forward.x, a.forward.y, a.forward.z);
      b.launchUp = a.launchUp;
      b.glide = a.glide; // vol plané : les paramètres t sont invariants par symétrie
    }
  };
  if (base.airRings) out.airRings = base.airRings.map((r) => ({ position: mx(r.position), forward: mx(r.forward), radius: r.radius }));
  if (base.airCoins) out.airCoins = base.airCoins.map(mx);
  if (base.itemBoxes) out.itemBoxes = base.itemBoxes.map(mx);
  if (base.checkpoints) out.checkpoints = base.checkpoints.slice();
  if (base.gridSlots) out.gridSlots = base.gridSlots.map((g) => ({ position: mx(g.position), forward: mx(g.forward) }));
  // Route sans barrière, règle de chute, objets : fonctions de `t`, invariantes par symétrie.
  if (base.halfWidthAt) out.halfWidthAt = base.halfWidthAt.bind(base);
  if (base.fall) out.fall = base.fall;
  if (base.allowedItems) out.allowedItems = base.allowedItems;
  if (base.signatures !== undefined) out.signatures = base.signatures;
  if (shortcuts) out.shortcuts = shortcuts;
  if (base.hardShortcuts) out.hardShortcuts = base.hardShortcuts.map(mirrorHard);
  if (movingObstacles) out.movingObstacles = movingObstacles;
  if (base.touchShortcuts) {
    const touch = base.touchShortcuts.bind(base);
    out.touchShortcuts = (p: THREE.Vector3): number => touch(q.set(-p.x, p.y, p.z));
  }
  if (base.orchestra) out.orchestra = { ...base.orchestra, position: mx(base.orchestra.position), facing: mx(base.orchestra.facing) };
  if (base.updateCrowd) {
    const crowd = base.updateCrowd.bind(base);
    const pts: THREE.Vector3[] = [];
    out.updateCrowd = (raceTime: number, karts: readonly THREE.Vector3[], count: number): void => {
      const n = Math.min(count, karts.length);
      while (pts.length < n) pts.push(new THREE.Vector3()); // une fois, au premier appel
      for (let i = 0; i < n; i++) pts[i].set(-karts[i].x, karts[i].y, karts[i].z);
      crowd(raceTime, pts, n);
    };
  }
  if (base.updateShow) out.updateShow = base.updateShow.bind(base);
  if (base.setRoadHazards) {
    const set = base.setRoadHazards.bind(base);
    out.setRoadHazards = (on: boolean): void => {
      set(on);
      syncObstacles();
    };
  }
  if (base.toll) {
    const toll = base.toll;
    out.toll = {
      t: toll.t,
      from: -toll.to,
      to: -toll.from,
      pay: -toll.pay,
      free: -toll.free,
      get enabled() {
        return toll.enabled;
      },
      react: (result, at) => toll.react(result, at, true),
    };
  }
  if (base.stepObstacles) {
    const step = base.stepObstacles.bind(base);
    out.stepObstacles = (raceTime: number): void => {
      step(raceTime);
      syncObstacles();
    };
  }
  out.update = (dt: number, time: number): void => {
    base.update?.(dt, time);
    syncObstacles();
    syncRamps();
  };
  return out;
}
