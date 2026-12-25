/**
 * Rome, variante « Rome antique » (DESIGN §7.0.0 decies) : la vie du circuit au temps des toges. Ola autour du Colisée,
 * course de chars au cirque, tortue qui se cogne, sénateurs qui votent du pouce, marchands, chat, messager perdu,
 * étendards, bornes en chiffres romains ; pétales, lauriers et trompettes au dernier tour.
 *
 * Décor seulement : tracé, sol, boîtes, raccourci et obstacles sont ceux du circuit normal. Tout le monde est derrière
 * les murs de piste. Mouvements : fonctions pures du temps de course (`updateShow`), pause comprise. Dessin animé bon
 * enfant : ni combat ni châtiment, étendards au laurier, à la louve rieuse ou au soleil.
 */
import * as THREE from 'three';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import { mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { compactMesh } from '../common/compact';
import { splitIntoSectors } from '../common/sectors';
import type { PropKit } from '../londres/kit';
import { FestaConfetti, releaseAt } from '../venise/carnavalFx';
import {
  ChariotRace, TORTOISE, dressObstacles, errandAt, moveTortoise, sleepingCat, trotMaterial,
} from './antiqueCourse';
import { RomanKit, type Act, type Garb, type Roman, type RomanClock } from './antiqueFigures';
import { ANT, honorColumn, PaintedKit } from './antiqueKit';
import { CIRCUS, COLOSSEUM_BALCONIES, COLOSSEUM_TOP } from './antiqueMonuments';
import { AntiqueSigns, BANNER, buildBanners, type AntiqueSign, type BannerSpot } from './antiqueSigns';
import { COLOSSEUM_A, COLOSSEUM_B } from './heroes';
import { placeY } from './kit';
import type { ScooterTraffic } from './scooters';
import { LAND_Y, type CrowdZone, type RomeVille } from './ville';
import type { Steps } from '../../../core/steps';

const N = 'rome:antique:';
const TUNICS = [0xe8804a, 0x4f9ac0, 0xf0c04a, 0x6aa84f, 0xc0504a, 0xf4ead2, 0x9a6ab0, 0x3f9a8c] as const;
const TRIMS = [0xc43c2c, 0x2f6fae, 0xf0b62e, 0x8a3f7a, 0x2f8a80] as const;
const TOGAS = [0xfbf5e6, 0xf6e8c8, 0xf2dcc4] as const;
const HAIRS = [0x2b1d14, 0x5a3b22, 0xc79a54, 0xa8a4a0, 0x8c4a2a] as const;
const SKINS = [0xf0c8a4, 0xd9a37a, 0xa86f4a, 0x7a4b32] as const;
/** Pluie du dernier tour : pétales, puis feuilles de laurier. */
const PETALS = [0xff8fb0, 0xffd0dc, 0xe8304a, 0xffffff, 0xf7c33a, 0x5f9a3c, 0x86bf4a, 0x4f8a34] as const;

/** Étal posé par la ville : un marchand s'y tiendra. */
export interface StallSpot {
  x: number;
  z: number;
  yaw: number;
}

/** Ce que la construction de la ville laisse à la fête. */
export interface AntiqueSite {
  ville: RomeVille;
  colosseum: { x: number; z: number };
  /** Repère du cirque, posé contre le mur de piste. */
  circus: THREE.Matrix4;
  circusLength: number;
  /** Perron de la Curie, +z vers la rue. */
  curia: THREE.Matrix4;
  stalls: readonly StallSpot[];
  /** Mobilier de rue (étals, torches, bancs), dessiné de près seulement. */
  street: PropKit;
  scooters: ScooterTraffic;
  /** Place les passants du circuit normal, une fois le reste posé. */
  strollers(): void;
  /** Abscisse (m, spline) d'une fraction de séquence du tracé. */
  s(tag: string, frac: number, plus?: number): number;
}

export interface AntiqueInfo {
  people: number;
  signs: readonly string[];
  banners: readonly BannerSpot[];
  /** Repère de la tortue (rang de devant à l'origine quand elle touche la colonne). */
  tortoise: THREE.InstancedMesh;
  race: ChariotRace;
  messenger: THREE.Group;
  cat: THREE.Mesh;
  obstacles: readonly THREE.Mesh[];
  petals: FestaConfetti;
  clock: RomanClock;
}

/** N'envoie plus rien à la carte graphique quand la caméra est à plus de `reach` m du centre. Aucune allocation. */
function cullFar(mesh: THREE.Mesh, x: number, z: number, reach: number): void {
  const g = mesh.geometry;
  mesh.onBeforeRender = (_r, _s, camera) => {
    const e = camera.matrixWorld.elements;
    const dx = e[12] - x * mesh.matrixWorld.elements[0]; // miroir : x symétrisé
    const dz = e[14] - z;
    g.drawRange.count = dx * dx + dz * dz > reach * reach ? 0 : Infinity;
  };
  mesh.onAfterRender = () => {
    g.drawRange.count = Infinity;
  };
}

/** Un quart du Colisée tourné à l'opposé de la caméra n'est pas dessiné : le monument le cache. */
function hideBehind(mesh: THREE.InstancedMesh, cx: number, cz: number, angle: number): void {
  const inner = mesh.onBeforeRender;
  const [nx, nz] = [Math.cos(angle), Math.sin(angle)];
  mesh.onBeforeRender = (...args) => {
    inner.apply(mesh, args);
    const e = args[2].matrixWorld.elements;
    const w = mesh.matrixWorld.elements[0];
    const dx = e[12] * w - cx;
    const dz = e[14] - cz;
    if (dx * nx + dz * nz < -0.5 * Math.hypot(dx, dz)) mesh.count = 0;
  };
}

export function* addAntique(track: BuiltTrack, site: AntiqueSite): Steps<AntiqueInfo> {
  const { ville, s: S } = site;
  const sp = track.spline;
  const W = track.wallHalfWidth;
  const L = sp.length;
  const rand = mulberry32(753);
  const pick = <T>(a: readonly T[]): T => a[Math.floor(rand() * a.length) % a.length];
  const clock: RomanClock = { uT: { value: 0 }, uCalm: { value: 1 }, uFin: { value: 0 } };
  const props = site.street;
  const kit = new PaintedKit(props.batch);
  const signs = new AntiqueSigns();
  const banners: BannerSpot[] = [];
  const figures = new RomanKit(clock);
  let people = 0;
  const add = <T extends THREE.Object3D>(o: T): T => {
    o.userData.bankAware = true;
    track.decor.add(o);
    return o;
  };

  // --- Costumes
  const roman = (garb: Garb, x: number, y: number, z: number, yaw: number, act: Act, o: Partial<Roman> = {}): Roman => ({
    x, y, z, yaw, act, phase: rand(), cloth: garb === 'toge' ? pick(TOGAS) : pick(TUNICS), trim: pick(TRIMS), hair: pick(HAIRS), skin: pick(SKINS), scale: 0.95 + rand() * 0.14, ...o,
  });
  const lot = (name: string, list: readonly Roman[], garb: Garb, low = 0.4, view = 150, half?: number): THREE.InstancedMesh | null => {
    if (!list.length) return null;
    const mesh = add(figures.build(`${N}${name}`, list, garb, low, view, half));
    people += list.length;
    return mesh;
  };
  const yawOf = (m: THREE.Matrix4): number => Math.atan2(m.elements[8], m.elements[10]);
  const v = new THREE.Vector3();
  /** Personne à (x, y, z) du repère `m`, tournée de `yaw`. */
  const inFrame = (garb: Garb, m: THREE.Matrix4, x: number, y: number, z: number, yaw: number, act: Act, o: Partial<Roman> = {}): Roman => {
    v.set(x, y, z).applyMatrix4(m);
    return roman(garb, v.x, v.y, v.z, yawOf(m) + yaw, act, o);
  };
  const child = (m: THREE.Matrix4, x: number, y: number, z: number, ry = 0): THREE.Matrix4 => new THREE.Matrix4().multiplyMatrices(m, placeY(x, y, z, ry));

  // --- Panneau de bois sur deux poteaux, étendard sur sa hampe
  const board = (m: THREE.Matrix4, id: AntiqueSign, w: number, y = 2.1): void => {
    const h = signs.add(child(m, 0, y, 0.08), w, id);
    signs.add(child(m, 0, y, -0.08, Math.PI), w, id);
    props.box(0, y - h / 2 - 0.08, 0, w + 0.18, h + 0.16, 0.12, ANT.wood, 0, m);
    for (const x of [-w * 0.38, w * 0.38]) props.box(x, 0, 0, 0.13, y + h / 2 + 0.2, 0.13, ANT.wood, 0, m);
  };
  const standard = (m: THREE.Matrix4, h: number, s: number, motif: number): void => {
    props.cyl(0, 0, -0.1, 0.07, h + 0.15, ANT.wood, m, 6);
    props.box(0, h, -0.02, BANNER.w * s + 0.3, 0.11, 0.11, ANT.gold, 0, m);
    props.prim('cone4', 0, h + 0.32, -0.1, 0.19, 0.4, 0.19, ANT.gold, 0, m);
    v.set(0, h, 0.03).applyMatrix4(m);
    banners.push({ x: v.x, y: v.y, z: v.z, yaw: yawOf(m), s, motif });
  };

  // --- 1. Le Colisée : ola aux balcons, au sommet et sur l'esplanade
  {
    const { x: cx, z: cz } = site.colosseum;
    const arena: Roman[] = [];
    const seat = (a: number, k: number, y: number, scale: number): void => {
      const yaw = Math.atan2(Math.cos(a) / COLOSSEUM_A, Math.sin(a) / COLOSSEUM_B);
      arena.push(roman('tunique', cx + Math.cos(a) * COLOSSEUM_A * k, y, cz + Math.sin(a) * COLOSSEUM_B * k, yaw, 'ola', { phase: a / (Math.PI * 2), scale }));
    };
    const { floors, k, bays } = COLOSSEUM_BALCONIES;
    for (let i = 0; i < bays; i++) for (const y of floors) for (const e of [-0.24, 0.24]) seat(((i + 0.5 + e) / bays) * Math.PI * 2, k, y - 0.1, 1.25);
    for (let i = 0; i < 72; i++) seat(((i + rand() * 0.4) / 72) * Math.PI * 2, 0.975, COLOSSEUM_TOP - 0.1, 1.45);
    // quatre quarts : celui de derrière la caméra n'est pas dessiné
    for (let q = 0; q < 4; q++) {
      const mesh = lot(`foule:arene:${q}`, arena.filter((p) => Math.floor(p.phase * 4) % 4 === q), 'tunique', 0.4, 210, 8);
      if (mesh) hideBehind(mesh, cx, cz, ((q + 0.5) * Math.PI) / 2);
    }
    // étendards des mâts, tournés vers la piste
    for (let i = 0; i < 24; i += 2) {
      const a = ((i + 0.5) / 24) * Math.PI * 2;
      const yaw = Math.atan2(Math.cos(a) / COLOSSEUM_A, Math.sin(a) / COLOSSEUM_B);
      banners.push({ x: cx + Math.cos(a) * COLOSSEUM_A * 1.032, y: 22.9, z: cz + Math.sin(a) * COLOSSEUM_B * 1.032, yaw, s: 2.6, motif: (i / 2) % 3 });
    }
  }

  // --- Entrée du forum : trompettes de part et d'autre du départ
  const horns: Roman[] = [];
  const horn = (s: number, side: 1 | -1, n: number): void => {
    for (let i = 0; i < n; i++) {
      const m = ville.frame(s + i * 1.5, side * (W + 2.3));
      if (ville.dist(m.elements[12], m.elements[14]) < W + 2) continue;
      horns.push(inFrame('tuba', m, 0, 0, 0, 0, 'tuba', { cloth: ANT.red, trim: ANT.gold, scale: 1.08 }));
      ville.reserveDisk(m.elements[12], m.elements[14], 0.8);
    }
  };
  horn(5, 1, 4);
  horn(4, -1, 4);
  horn(S('via', 0.3), -1, 4);
  horn(S('conciliazione', 0.7), 1, 3);
  horn(S('navona', 0.35), -1, 3);
  lot('trompettes', horns, 'tuba', 1, 130);

  // --- 6. Chat endormi, près de la grille
  const cat = new THREE.Mesh(sleepingCat(), track.materials.structure);
  cat.name = `${N}chat`;
  {
    const m = ville.frame(L - 16, -(W + 3.4));
    props.box(0, 0, 0, 3, 1.1, 1.9, ANT.marble, 0, m);
    props.box(0, 1.1, 0, 3.2, 0.16, 2.1, ANT.red, 0, m);
    props.box(0, 1.26, 0, 2.5, 0.14, 1.5, ANT.gold, 0, m);
    signs.add(child(m, 0, 0.58, 0.97), 2.6, 'felem');
    cat.applyMatrix4(child(m, 0, 1.38, 0));
    cat.scale.setScalar(1.2);
    cat.castShadow = true;
    ville.reserveDisk(m.elements[12], m.elements[14], 2);
    yield;
    compactMesh(cat);
    add(cat);
  }

  // --- 3. Cirque : gradins, chars
  const trot = trotMaterial(clock.uT);
  const race = new ChariotRace(site.circus, trot);
  for (const m of [race.chariots, race.donkeys, race.wheels]) add(m);
  {
    const tiers: Roman[] = [];
    const half = site.circusLength / 2 - 3;
    for (let k = 0; k < 3; k++) for (let x = -half + rand(); x < half; x += 2.1 + rand() * 1.5)
      tiers.push(inFrame('tunique', site.circus, x, 1.32 + k * 1.25, CIRCUS.tiers + 1.3 + k * 2.4, Math.PI, rand() < 0.55 ? 'cheer' : 'idle'));
    lot('foule:cirque', tiers, 'tunique', 0.4, 150, 8);
    for (let i = 0; i < 9; i++) standard(child(site.circus, -half + 4 + (i * (half * 2 - 8)) / 8, 7.9, CIRCUS.tiers + 7.4, Math.PI), 4.2, 1.7, i % 3);
    // le nom du cirque au-dessus des gradins, lisible depuis la grille
    const m = child(site.circus, -18, 0, CIRCUS.tiers + 7, Math.PI);
    signs.add(child(m, 0, 9.6, 0.16), 14, 'circus');
    props.box(0, 7.9, 0, 14.5, 3.4, 0.24, ANT.gold, 0, m);
  }

  // --- 4. Sénateurs sur le perron de la Curie : on débat, on vote du pouce
  {
    const m = site.curia;
    const toga = (x: number, z: number, yaw: number, act: Act, o: Partial<Roman> = {}): Roman => inFrame('toge', m, x, 0, z, yaw, act, { trim: ANT.plum, scale: 1.25, ...o });
    const senate: Roman[] = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 8 - 0.5) * 2.4;
      senate.push(toga(Math.sin(a) * 5.6, 3.6 + (1 - Math.cos(a)) * 1.5, -Math.sin(a) * 0.5, 'thumb', { phase: i * 0.137 }));
    }
    for (const [x, z, yaw] of [[-8.4, 5, 0.9], [-7.2, 5.5, -2], [7.4, 5, -1], [8.6, 5.6, -2.2], [-9.6, 6.2, 1.2]] as const) senate.push(toga(x, z, yaw, 'talk'));
    senate.push(inFrame('toge', m, 0, 0.5, 6.3, Math.PI, 'talk', { trim: ANT.red, scale: 1.35, hair: 0xd8d4cc })); // l'orateur, sur sa caisse
    props.box(0, 0, 6.3, 1.1, 0.5, 0.9, ANT.wood, 0, m);
    lot('senateurs', senate, 'toge', 1, 120);
    for (const [x, id, tone] of [[-3.1, 'sic', 0x6fae3f], [3.1, 'non', 0xd9573c]] as const) {
      props.box(x, 0, 6.6, 0.95, 1.05, 0.75, tone, 0, m); // les urnes du vote
      props.box(x, 1.05, 6.6, 1.1, 0.12, 0.9, ANT.gold, 0, m);
      signs.add(child(m, x, 2, 6.6), 1.3, id);
      signs.add(child(m, x, 2, 6.52, Math.PI), 1.3, id);
      props.box(x, 1.4, 6.56, 0.07, 0.3, 0.05, ANT.wood, 0, m);
    }
    const h = signs.add(child(m, 0, 8, 0.42), 6.4, 'curia');
    props.box(0, 8 - h / 2 - 0.12, 0.3, 6.7, h + 0.24, 0.16, ANT.gold, 0, m);
    for (const x of [-7.9, 7.9]) standard(child(m, x, 0, 3), 6.4, 1.9, x < 0 ? 0 : 2);
  }

  // --- 4 bis. La tortue marche droit sur une colonne
  const [bx, bz] = ville.at(S('via', 0.2), -(W + 5.4));
  sp.frameAt(S('via', 0.2), v, new THREE.Vector3(), new THREE.Vector3());
  const tan = sp.project(v).tangent;
  const along = placeY(bx, LAND_Y, bz, Math.atan2(tan.x, tan.z));
  const legion: Roman[] = [];
  for (let r = 0; r < TORTOISE.rows; r++) for (let f = 0; f < TORTOISE.files; f++) legion.push(roman('legion', 0, 0, 0, 0, r === 0 ? 'shield' : 'roof', { cloth: 0xb8382c, trim: r === 0 && f === 1 ? ANT.gold : ANT.red, scale: 1.05 }));
  const tortoise = figures.build(`${N}tortue`, legion, 'legion', 1, 130);
  tortoise.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  honorColumn(kit, child(along, 0, 0, 1.75), 9, ANT.teal);
  moveTortoise(tortoise, along, 0);
  tortoise.computeBoundingSphere();
  tortoise.boundingSphere!.radius += TORTOISE.run + 1.5;
  add(tortoise);
  people += legion.length;
  ville.reserve([[-6.5, -1.9], [3, -1.9], [3, 1.9], [-6.5, 1.9]].map(([z, x]) => {
    v.set(x, 0, z).applyMatrix4(along);
    return [v.x, v.z] as const;
  }));

  // --- Marchands derrière leurs étals
  const merchants = site.stalls.map((p) => roman('tunique', p.x - Math.sin(p.yaw) * 0.72, LAND_Y, p.z - Math.cos(p.yaw) * 0.72, p.yaw, 'talk'));

  // --- 5. Panneaux, bornes, étendards des rues
  const roadside = (s: number, side: 1 | -1, lat: number, turn = 0): THREE.Matrix4 | null => {
    const m = ville.frame(s, side * (W + lat), turn);
    const [x, z] = [m.elements[12], m.elements[14]];
    if (ville.dist(x, z) < W + lat - 0.3 || ville.inWater(x, z, 0.5) || ville.busy(x, z)) return null;
    ville.reserveDisk(x, z, 0.9);
    return m;
  };
  // un quart de tour vers les karts qui arrivent
  const facing = (side: 1 | -1): number => side * -0.75;
  for (const [id, tag, f, side, w] of [
    ['sacra', 'via', 0.09, -1, 3.2], ['forum', 'via', 0.52, -1, 3.2], ['via', 'alley', 0.4, -1, 1.7], ['lata', 'corso', 0.2, 1, 2.6], ['via', 'navonaN', 0.3, 1, 1.7],
    ['tiberis', 'quay', 0.1, 1, 3], ['via', 'conciliazione', 0.4, 1, 1.7], ['via', 'sanpietro', 0.4, -1, 1.7],
  ] as const) for (const d of [0, 2, 4, 6, 8]) {
    const m = roadside(S(tag, f) + d, side, 0.4 + w * 0.42, facing(side));
    if (!m) continue;
    board(m, id, w);
    break;
  }
  // bornes tous les 160 m, à droite ou à défaut à gauche
  for (let i = 0; i < 12; i++) {
    let m: THREE.Matrix4 | null = null;
    for (let d = 0; d < 24 && !m; d += 3) for (const side of [1, -1] as const) m ??= roadside(((i + 0.45) * L) / 12 + d, side, 1.05, facing(side));
    if (!m) continue;
    props.cyl(0, 0, 0, 0.42, 1.75, ANT.marble, m, 8);
    props.prim('cone8', 0, 1.88, 0, 0.47, 0.26, 0.47, ANT.red, 0, m);
    props.box(0, 0, 0, 1, 0.24, 1, ANT.shade, 0, m);
    signs.mile(child(m, 0, 1.02, 0.43), 0.78, i);
  }
  let motif = 0;
  for (const [tag, f0, f1, side, step] of [
    ['colosseo', 0.04, 0.96, -1, 15], ['via', 0.03, 0.97, 1, 24], ['trevi', 0, 1, 1, 12], ['corso', 0.1, 0.95, 1, 18], ['navona', 0, 1, -1, 14], ['navonaW', 0, 1, -1, 14],
    ['quay', 0.04, 0.96, -1, 34], ['conciliazione', 0.1, 0.95, 1, 22], ['sanpietro', 0.05, 0.95, 1, 20], ['circo', 0.06, 0.95, -1, 24],
  ] as const) for (let s = S(tag, f0); s < S(tag, f1); s += step) {
    const m = roadside(s, side, 1.35);
    if (m) standard(m, 4.6, 1.45, motif++ % 3);
  }

  // --- Arche de départ
  {
    const m = ville.frame(0, 0);
    const back = new THREE.Matrix4().makeRotationY(Math.atan2(-sp.tx[0], -sp.tz[0])).setPosition(m.elements[12], 0, m.elements[14]);
    signs.add(child(back, 0, 9.5, 0.75), 17, 'roma');
    signs.add(child(back, 0, 9.5, -0.75, Math.PI), 8, 'ave');
    props.box(0, 8.3, 0, 17.6, 2.4, 1.3, ANT.gold, 0, back);
    for (const x of [-W - 1.3, W + 1.3]) standard(child(back, x, LAND_Y, 0), 6, 1.6, x < 0 ? 0 : 1);
  }

  // --- 5 bis. Le messager et son plan à l'envers
  const messenger = new THREE.Group();
  messenger.name = `${N}messager`;
  const scroll = new AntiqueSigns(signs.map);
  {
    const boy = figures.build(`${N}messager:coureur`, [roman('tunique', 0, 0, 0, 0, 'read', { cloth: 0xf0c04a, trim: ANT.red, scale: 1.12, phase: 0 })], 'tunique', 1, 120);
    boy.boundingSphere!.radius = 6;
    messenger.add(boy);
    people++;
    const plan = new THREE.Matrix4();
    scroll.add(plan, 1.15, 'scroll');
    scroll.add(placeY(0, 0, -0.02, Math.PI), 1.15, 'scroll');
  }
  const sheet = scroll.build(`${N}messager:parchemin`);
  sheet.position.set(0, 1.42, 0.66);
  messenger.add(sheet);
  messenger.scale.setScalar(1.35); // au-dessus du muret, vu de la piste
  add(messenger);
  const errand = { s0: S('colosseo', 0.3), s1: S('colosseo', 0.62), lat: W + 2.5 };
  for (let s = errand.s0 - 1; s <= errand.s1 + 1; s += 1.2) {
    const [x, z] = ville.at(s, errand.lat);
    ville.reserveDisk(x, z, 0.8);
  }

  // --- Passants : mêmes places que le circuit normal, en tunique ou en toge
  {
    const zones: readonly CrowdZone[] = ['colisee', 'centre', 'tibre'];
    site.strollers();
    ville.fans('colisee', S('colosseo', 0.02), S('colosseo', 0.98), -1, 64);
    const { x: cx, z: cz } = site.colosseum;
    // par quartier de 240 m : détail et portée choisis au plus près, rien derrière la caméra
    const blocks = Math.round(L / 240);
    const lots = new Map<string, Roman[]>();
    const sort = (garb: Garb, p: Roman): void => {
      const key = `foule:${garb}:${Math.floor(sp.project(v.set(p.x, 0, p.z)).t * blocks) % blocks}`;
      const list = lots.get(key);
      if (list) list.push(p);
      else lots.set(key, [p]);
    };
    /** Recule quelqu'un collé au muret : bras levés, il ne dépasse pas sur la piste. */
    const aside = (p: { x: number; z: number }): readonly [number, number] => {
      const { lateral, point, tangent } = sp.project(v.set(p.x, 0, p.z));
      const lat = Math.sign(lateral) * Math.max(Math.abs(lateral), W + 0.95);
      return Math.abs(lat) === Math.abs(lateral) ? [p.x, p.z] : [point.x - tangent.z * lat, point.z + tangent.x * lat];
    };
    for (const p of merchants) sort('tunique', p);
    const clear = [[ville.at(S('via', 0.2) - 3, -(W + 3.4)), 7.5], [ville.at(L - 16, -(W + 1.6)), 4]] as [readonly [number, number], number][];
    for (let s = errand.s0; s <= errand.s1; s += 3) clear.push([ville.at(s, W + 2.3), 2.6]);
    yield;
    for (const zone of zones) for (const p of ville.crowds[zone].people) {
      if (clear.some(([[x, z], r]) => Math.hypot(p.x - x, p.z - z) < r)) continue; // place nette devant la tortue, le chat et le messager
      const garb = rand() < 0.4 ? 'toge' : 'tunique';
      const near = Math.hypot(p.x - cx, p.z - cz) < 77 && p.mode !== 'walk';
      const act: Act = near ? 'ola' : p.mode === 'walk' ? 'walk' : p.mode === 'cheer' ? (garb === 'toge' && rand() < 0.4 ? 'thumb' : 'cheer') : rand() < 0.5 ? 'talk' : 'idle';
      const [x, z] = aside(p);
      // promenade raccourcie si elle finit contre un muret
      let range = p.look.range ?? 0;
      const free = (d: number): boolean => ville.dist(x + Math.sin(p.yaw) * d, z + Math.cos(p.yaw) * d) > W + 0.95;
      while (range > 0.3 && !(free(range) && free(-range))) range -= 0.3;
      sort(garb, roman(garb, x, p.y, z, p.yaw, act, { ...(near ? { phase: Math.atan2((p.z - cz) / COLOSSEUM_B, (p.x - cx) / COLOSSEUM_A) / (Math.PI * 2) + 1 } : {}), range }));
    }
    for (const [key, list] of lots) lot(key, list, key.includes('toge') ? 'toge' : 'tunique', 0.4, 150, 12);
  }
  yield;
  const sky = ville.skyline();
  yield;
  if (sky) track.decor.add(sky);

  // --- 2. Obstacles des ruelles : mêmes corps, autres habits
  const dressed = dressObstacles(site.scooters, trot);
  for (const m of dressed.meshes) add(m);
  track.addUpdater(() => dressed.sync());

  // --- Panneaux et étendards
  add(signs.build(`${N}panneaux`));
  add(buildBanners(`${N}etendards`, banners, signs.map, clock.uT, clock.uCalm));

  // --- 6. Dernier tour : pétales et feuilles de laurier
  const petals = new FestaConfetti(`${N}petales`, PETALS);
  {
    const p = petals.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    [[0, 0.09], [0.15, 0.02], [-0.15, -0.02], [0, -0.09]].forEach(([x, y], i) => p.setXYZ(i, x, y, 0));
  }
  petals.mesh.visible = false;
  add(petals.mesh);

  // --- Horloge de course
  const at = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const go = new THREE.Vector3();
  const catY = cat.scale.y;
  let calmAt = -1;
  track.updateShow = (time, leadLaps, laps) => {
    clock.uT.value = time;
    const fin = releaseAt(leadLaps, laps);
    clock.uFin.value = fin;
    if (time >= calmAt || time < calmAt - 2) {
      petals.calm = reducedMotionActive();
      clock.uCalm.value = petals.calm ? 0.35 : 1;
      calmAt = time + 1;
    }
    petals.release = fin;
    petals.mesh.visible = fin > 0;
    petals.tick(time);
    race.update(time);
    moveTortoise(tortoise, along, time);
    errandAt(time, go);
    sp.frameAt(errand.s0 + (errand.s1 - errand.s0) * go.x, at, t, r);
    messenger.position.set(at.x + r.x * errand.lat, LAND_Y, at.z + r.z * errand.lat);
    messenger.rotation.y = Math.atan2(t.x, t.z) + go.y;
    sheet.rotation.set(-0.25, 0, go.z);
    sheet.position.y = 1.42 + 0.04 * Math.sin(time * 8);
    cat.scale.y = catY * (1 + 0.05 * Math.sin(time * 1.5));
  };
  track.updateShow(0, 0, 3);

  // --- Mobilier de rue : par secteur, invisible au-delà de 190 m
  const street = new THREE.Mesh(props.build(), track.materials.structure);
  street.name = `${N}rue`;
  street.castShadow = street.receiveShadow = true;
  track.decor.add(street);
  for (const part of splitIntoSectors(street, 230)) {
    const { center, radius } = part.geometry.boundingSphere!;
    cullFar(part, center.x, center.z, radius + 190);
  }

  return { people, signs: signs.placed, banners, tortoise, race, messenger, cat, obstacles: dressed.meshes, petals, clock };
}
