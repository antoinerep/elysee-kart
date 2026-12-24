/**
 * Modèles 3D stylisés des 44 pilotes et de leurs karts (M3.6, DESIGN §4.2 / §8).
 *
 * Hiérarchie (identique à render/KartModel) :
 *   root (au sol, orienté par yaw/normale)
 *   └─ body (suspension, dérive, wobble)
 *      └─ trickPivot (y = 0.55, rotations de figure)
 *         └─ chassis (y = -0.55)
 *            ├─ sprung (caisse sur ses suspensions, voir render/KartMotion : les roues restent au sol)
 *            │  ├─ kart mesh (pièces fixes fusionnées, 1 draw)
 *            │  ├─ driver (Group à l'assise) ─ driver mesh (1 draw) + head (Group, pivot du cou)
 *            │  │     └─ head-look (pivot du regard) ─ head mesh (crâne, cheveux, nez, oreilles, lunettes : 1 draw) + face mesh (visage peint : 1 draw)
 *            │  └─ ancres FX : exhaustL/R
 *            ├─ 4 pivots de roue (y = 0.32) → tire mesh (géométrie partagée ; les avant = frontWheels)
 *            └─ ancres FX : rearWheelL/R
 *
 * Draw calls hors roues : 4 (7 avec contour : kart, corps, tête ; le visage n'a pas de contour propre).
 * Le kart avance selon +Z local. Expressions du visage : `CharacterKart.face.setExpression(...)`.
 */
import * as THREE from 'three';
import type { CharacterDef } from '../../core/types';
import { characterMaterial, characterWheelGeometry, makeOutline, PartBuilder, triangleCount } from './builder';
import { buildDriverBody, NECK_Y, SEAT } from './driver';
import { buildDriverHead } from './head';
import { faceSpecFor, FaceRig } from './faces';
import { ACCESSORY_BUILDERS, driverSpecFor } from './drivers';
import { baseChassis, characterShape, KART_ACCESSORY_BUILDERS, KART_HULLS, KART_REAR_WHEELS, KART_WHEELS, kartBuilderFor } from './karts';
import { customLook, onCustomLookChange } from './customLooks';

export { characterShape, KART_ACCESSORY_BUILDERS } from './karts';
export { ACCESSORY_BUILDERS, DRIVER_SPECS } from './drivers';
export { FACE_SPECS, FaceRig, faceAtlas, type FaceExpression } from './faces';
export { registerCustomLook, unregisterCustomLook, customLook, lookRevision, type CustomLook } from './customLooks';

export interface CharacterKartOptions {
  /** Contour « inverted hull » (+3 draw calls). Défaut : false (bots) ; true conseillé pour le joueur. */
  outline?: boolean;
  /** Ombres portées du kart et du pilote. Défaut : true. */
  castShadow?: boolean;
}

export interface CharacterKart {
  root: THREE.Group;
  /** Meshes de pneus (rotation autour de X local = roulement). Ordre : AvG, AvD, ArG, ArD. */
  wheels: THREE.Object3D[];
  /** Pivots des roues avant (rotation Y = braquage). */
  frontWheels: THREE.Object3D[];
  /** Pilote (origine à l'assise). */
  driver: THREE.Group;
  /** Tête (origine au pivot du cou : dodelinement « bobblehead », regard — voir render/HeadLook). */
  head: THREE.Object3D;
  /** Pivot du regard (enfant de `head`, même origine) piloté par render/HeadLook. */
  headLook: THREE.Object3D;
  /** Visage peint de cette instance (expressions neutre / rire / aïe par décalage d'UV). */
  face: FaceRig;
  /** Groupes intermédiaires pour l'animation (mêmes rôles que dans KartModel). */
  body: THREE.Group;
  trickPivot: THREE.Group;
  /** Caisse et pilote, mobiles au-dessus des roues. */
  sprung: THREE.Group;
  /** Ancres d'effets (repère châssis). */
  anchors: { rearWheelL: THREE.Object3D; rearWheelR: THREE.Object3D; exhaustL: THREE.Object3D; exhaustR: THREE.Object3D };
  /** Triangles totaux (kart + pilote + 4 roues, hors contour). */
  triangles: number;
  /** Draw calls hors roues (contour inclus si activé). */
  drawCalls: number;
}

interface CachedGeometries {
  kart: THREE.BufferGeometry;
  driver: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  face: THREE.BufferGeometry;
}

const cache = new Map<string, CachedGeometries>();

function cacheKey(def: CharacterDef): string {
  const c = def.colors;
  return `${def.id}|${def.kartShape}|${c.body}|${c.accent}|${c.driver}|${(def.accessories ?? []).join(',')}`;
}

// Pilote perso (Atelier) modifié ou supprimé : ses géométries en cache sont libérées et reconstruites au besoin.
onCustomLookChange((id) => {
  for (const [k, g] of [...cache.entries()]) {
    if (!k.startsWith(id + '|')) continue;
    g.kart.dispose();
    g.driver.dispose();
    g.head.dispose();
    g.face.dispose();
    cache.delete(k);
  }
});

function geometriesFor(def: CharacterDef): CachedGeometries {
  const key = cacheKey(def);
  const hit = cache.get(key);
  if (hit) return hit;
  const S = characterShape(def.kartShape);
  const spec = driverSpecFor(def.id);
  const faceSpec = faceSpecFor(def.id);

  const kb = new PartBuilder();
  // Pilote perso : la carrosserie de l'Atelier fournit aussi plancher, siège, volant et échappements.
  if (!customLook(def.id)) baseChassis(kb, S, !KART_HULLS.has(def.id));
  kartBuilderFor(def.id)(kb, S, def.colors);
  // Accessoires de carrosserie (DESIGN §4.2) : éolienne démontée sur le toit (Le Pen).
  for (const a of def.accessories ?? []) KART_ACCESSORY_BUILDERS[a]?.(kb, S, def.colors);

  const db = new PartBuilder();
  const suit = spec.suit ?? def.colors.driver;
  buildDriverBody(db, spec, suit, faceSpec.skin);
  // Accessoires purement visuels (DESIGN §10) : bracelet (Le Pen), judogi / ceinture / médailles (Riner).
  // Le bracelet en dernier : il se masque en raccourcissant le dessin (`plainCount`).
  for (const a of def.accessories ?? []) if (a !== 'bracelet') ACCESSORY_BUILDERS[a]?.(db, spec, suit);
  const plain = db.vertexCount;
  if (def.accessories?.includes('bracelet')) ACCESSORY_BUILDERS.bracelet?.(db, spec, suit);

  const hg = buildDriverHead(spec, faceSpec);

  const geos: CachedGeometries = { kart: kb.build(), driver: db.build(), head: hg.head, face: hg.face };
  if (def.accessories?.includes('bracelet')) geos.driver.userData.plainCount = plain;
  cache.set(key, geos);
  return geos;
}

/** Libère les géométries mises en cache (changement de course / écran). */
export function clearCharacterGeometryCache(): void {
  for (const g of cache.values()) {
    g.kart.dispose();
    g.driver.dispose();
    g.head.dispose();
    g.face.dispose();
  }
  cache.clear();
}

function mesh(geo: THREE.BufferGeometry, name: string, shadow: boolean, outline: boolean): THREE.Mesh {
  const m = new THREE.Mesh(geo, characterMaterial());
  m.name = name;
  m.castShadow = shadow;
  if (outline) m.add(makeOutline(m));
  return m;
}

/** Construit le kart personnalisé + pilote bobblehead d'un personnage. */
export function buildCharacterKart(def: CharacterDef, opts: CharacterKartOptions = {}): CharacterKart {
  const outline = opts.outline ?? false;
  const shadow = opts.castShadow ?? true;
  const S = characterShape(def.kartShape);
  const geos = geometriesFor(def);

  const root = new THREE.Group();
  root.name = `kart-${def.id}`;
  const body = new THREE.Group();
  const trickPivot = new THREE.Group();
  trickPivot.position.y = 0.55;
  const chassis = new THREE.Group();
  chassis.position.y = -0.55;
  root.add(body);
  body.add(trickPivot);
  trickPivot.add(chassis);

  const sprung = new THREE.Group();
  sprung.name = 'sprung';
  chassis.add(sprung);
  sprung.add(mesh(geos.kart, 'kart-body', shadow, outline));

  const driver = new THREE.Group();
  driver.name = 'driver';
  driver.position.set(SEAT.x, SEAT.y, SEAT.z);
  driver.add(mesh(geos.driver, 'driver-body', shadow, outline));
  const head = new THREE.Group();
  head.name = 'head';
  head.position.y = NECK_Y + (driverSpecFor(def.id).tall ?? 0);
  // Pivot du regard (render/HeadLook) : enfant de `head`, au cou ; `head` garde le dodelinement.
  const headLook = new THREE.Group();
  headLook.name = 'head-look';
  head.add(headLook);
  headLook.add(mesh(geos.head, 'driver-head', shadow, outline));
  const face = new FaceRig(def.id);
  const faceMesh = new THREE.Mesh(geos.face, face.material);
  faceMesh.name = 'driver-face';
  faceMesh.castShadow = shadow;
  headLook.add(faceMesh);
  driver.add(head);
  sprung.add(driver);

  const wg = characterWheelGeometry(customLook(def.id)?.wheel ?? KART_WHEELS[def.id] ?? 0);
  const rear = KART_REAR_WHEELS[def.id] ?? 1.25;
  const wheels: THREE.Object3D[] = [];
  const frontWheels: THREE.Object3D[] = [];
  const wheelPos: [number, number, boolean][] = [
    [S.trackF, S.axleF, true],
    [-S.trackF, S.axleF, true],
    [S.trackR, S.axleR, false],
    [-S.trackR, S.axleR, false],
  ];
  for (const [x, z, front] of wheelPos) {
    const pivot = new THREE.Group();
    pivot.position.set(x, front ? 0.32 : 0.32 * Math.max(1, rear / 1.25), z);
    chassis.add(pivot);
    const tire = new THREE.Mesh(wg, characterMaterial());
    tire.name = 'wheel';
    if (!front) tire.scale.set(1.1, rear, rear);
    pivot.add(tire);
    wheels.push(tire);
    if (front) frontWheels.push(pivot);
  }

  const hl = S.length / 2;
  const anchors = {
    rearWheelL: new THREE.Object3D(),
    rearWheelR: new THREE.Object3D(),
    exhaustL: new THREE.Object3D(),
    exhaustR: new THREE.Object3D(),
  };
  anchors.rearWheelL.position.set(S.trackR, 0.05, S.axleR);
  anchors.rearWheelR.position.set(-S.trackR, 0.05, S.axleR);
  anchors.exhaustL.position.set(0.32, 0.45, -hl - 0.4);
  anchors.exhaustR.position.set(-0.32, 0.45, -hl - 0.4);
  chassis.add(anchors.rearWheelL, anchors.rearWheelR);
  sprung.add(anchors.exhaustL, anchors.exhaustR);

  const triangles =
    triangleCount(geos.kart) + triangleCount(geos.driver) + triangleCount(geos.head) + triangleCount(geos.face) + 4 * triangleCount(wg);
  return { root, wheels, frontWheels, driver, head, headLook, face, body, trickPivot, sprung, anchors, triangles, drawCalls: outline ? 7 : 4 };
}

/**
 * Les pilotes alignés côte à côte (écran de sélection), face caméra = +Z, centrés sur l'origine.
 * Chaque kart est nommé `lineup-<id>` (userData.characterId = id).
 */
export function buildRosterLineup(defs: readonly CharacterDef[], spacing = 2.6, opts: CharacterKartOptions = { outline: true }): THREE.Group {
  const group = new THREE.Group();
  group.name = 'roster-lineup';
  const x0 = -((defs.length - 1) * spacing) / 2;
  defs.forEach((def, i) => {
    const k = buildCharacterKart(def, opts);
    k.root.name = `lineup-${def.id}`;
    k.root.userData.characterId = def.id;
    k.root.position.set(x0 + i * spacing, 0, 0);
    group.add(k.root);
  });
  return group;
}
