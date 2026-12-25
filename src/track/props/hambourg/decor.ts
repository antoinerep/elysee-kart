/**
 * Décor du circuit de Hambourg : monuments et engins (Elbphilharmonie, pont mobile, Landungsbrücken, Elbtunnel, port,
 * Köhlbrandbrücke, Michel), puis la ville continue de `ville.ts` : Speicherstadt les pieds dans l'eau, Altstadt, quartier
 * du port, Reeperbahn, et la vie des quais (remorqueurs, cargos, marché aux poissons, passants).
 *
 * Tout ce qui est fixe est fusionné : façades (un maillage par secteur) et décor (versé dans les murs de la piste par
 * `finishMeshes`, cities/hambourg.ts). Restent à part : néons, tablier mobile, cavaliers, conteneurs, arbres, passants,
 * Elbphilharmonie (LOD), horizon.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { beerTable, bike, barge, cart, gasLamp, mast } from '../berlin/street';
import { flowerBed } from '../londres/street';
import { PropKit } from '../londres/kit';
import { makeInstanced } from '../rome/instanced';
import type { XZ } from '../common/occupancy';
import { dropUndersides } from '../common/groundDetail';
import { cullBeyond, splitIntoSectors } from '../common/sectors';
import { treeRound } from '../common/trees';
import { PropKit as BaseKit, placeY, triCountOf, type Rect } from './kit';
import { buildElbphilharmonie } from './elbphilharmonie';
import { addAlleyHintProps, type AlleyStack } from './shortcut';
import { buildAltstadt } from './altstadt';
import { buildHafenfest, type Hafenfest } from './hafenfest';
import { buildHambourgDetails, type HambourgDetails } from './details';
import { bollard, buoy, ferrisWheel, fishCrates, forklift, freighter, lighthouse, quayRail, seal, silos, tug, windjammer } from './street';
import { HAFENCITY, HAFENSTRASSE, KAUFLEUTE, KONTOR, REEPERBAHN, SCHUPPEN, SPEICHER } from './town';
import { HambourgVille, LAND_DROP, MICHEL_GAP, SOL, rect, type CrowdZone } from './ville';
import type { Steps } from '../../../core/steps';

/**
 * Elbphilharmonie : sur l'eau du port, en avant-gauche de la ligne droite de départ (≈ 40° de l'axe,
 * dans le champ de la caméra dès la grille et en fin de Reeperbahn), agrandie pour dominer l'horizon.
 */
export const ELBPHI_PLACE = { x: 134, y: -0.4, z: -112, scale: 1.35, ry: 0.12 } as const;
/** Michel (St. Michaelis), au sud de la Reeperbahn : une trouée dans la rangée de façades le dévoile. */
export const MICHEL_POS = { x: -205, z: -118 } as const;

export const HH = {
  brick: 0xb0503a,
  brickDark: 0x8c3a2c,
  copper: 0x6fb39c,
  copperDark: 0x559a84,
  steel: 0x3f7fb8,
  stone: 0xe6d6b4,
  stoneDark: 0xc0a985,
  window: 0x3b4b58,
  ironGreen: 0x3f7f5f,
  concrete: 0xa7aaa5,
  quay: 0x8f7a66,
  white: 0xf4f6f8,
  red: 0xc8102e,
  containers: [0xd8432f, 0x2e6fb7, 0xf08a24, 0x8a9198, 0x3f8f5a, 0xb8b02f, 0x2f9aa8, 0xe8e4d8],
  neon: [0xff4fa3, 0x33e0ff, 0xffe14d, 0xb05cff, 0x5dff8a, 0xff7a2f],
} as const;

export interface HambourgDecorInput {
  track: BuiltTrack;
  rand: () => number;
  water: Rect[];
  waterY: number;
  deck: { s0: number; length: number };
  alley: { origin: THREE.Vector3; dir: THREE.Vector3; right: THREE.Vector3; length: number; half: number; carrierX: number };
  tunnel: [number, number];
  kohlbrandWater: Rect;
  gantries: Array<{ p: THREE.Vector3; tan: THREE.Vector3; right: THREE.Vector3 }>;
  gantryLegLateral: number;
  carrierCount: number;
  /** Variante sous la pluie : parapluies. */
  rain: boolean;
  /** Variante « Hafengeburtstag » : la fête du port. */
  fest: boolean;
}

export interface HambourgDecorResult {
  /** Pivot du tablier mobile : `rotation.x = −angle` lève l'extrémité. */
  deckPivot: THREE.Object3D;
  carriers: THREE.InstancedMesh;
  neonMaterial: THREE.MeshBasicMaterial;
  elbphilharmonie: THREE.LOD;
  elbphiPosition: THREE.Vector3;
  michelPosition: THREE.Vector3;
  stats: { staticTriangles: number; containers: number; houses: number; blocks: number; elbphiTriangles: number; altstadtHouses: number; trees: number; people: number };
  ville: HambourgVille;
  details: HambourgDetails;
  /** Rathaus du « petit centre » (Rathausmarkt, ligne droite de départ). */
  rathausPosition: THREE.Vector3;
  /** Empreintes des bâtiments du petit centre (tests). */
  /** Fête du port (variante « Hafengeburtstag »), sinon null. */
  fest: Hafenfest | null;
  /** Horizon peint (absent hors navigateur). */
  skyline: THREE.Mesh | null;
  altstadtFootprints: Array<{ kind: string; x: number; z: number; w: number; d: number; ry: number }>;
}

const UP = new THREE.Vector3(0, 1, 0);

export function* buildHambourgDecor(inp: HambourgDecorInput): Steps<HambourgDecorResult> {
  const { track, rand } = inp;
  const spline = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;
  const R = track.roadHalfWidth;
  const G = -LAND_DROP;
  const kit = new PropKit(); // décor statique (matériau structure)
  const neon = new PropKit(); // émissif (néons, lumières)
  // le bassin du Köhlbrand passe visiblement sous le pont
  const water = inp.water.map((r) => (r === inp.kohlbrandWater ? { ...r, x1: -330 } : r));
  yield;
  const ville = new HambourgVille(track, kit, neon, rand, water, inp.waterY, inp.rain ? { share: 0.7, colors: [0xe8412f, 0xf6cf3a, 0x2f8fc0, 0xf7f3e6, 0x3fa06a, 0xe8588a] } : null);
  yield;
  yield* ville.markGround();
  yield;
  const { skin } = ville;

  const fp = new THREE.Vector3();
  const ft = new THREE.Vector3();
  const fr = new THREE.Vector3();
  const sAt = (x: number, z: number): number => spline.project(fp.set(x, 0, z)).t * L;

  // ===================================================================== Elbphilharmonie (départ)
  const elbphiPos = new THREE.Vector3(ELBPHI_PLACE.x, ELBPHI_PLACE.y, ELBPHI_PLACE.z);
  const elbphi = buildElbphilharmonie(track.materials.structure, 340);
  elbphi.object.position.copy(elbphiPos);
  elbphi.object.scale.setScalar(ELBPHI_PLACE.scale);
  elbphi.object.rotation.y = ELBPHI_PLACE.ry;
  {
    // Pointe de HafenCity : môle de quai (dans le repère du bâtiment) + passerelle vers la rive nord.
    const S = ELBPHI_PLACE.scale;
    const m = placeY(elbphiPos.x, 0, elbphiPos.z, ELBPHI_PLACE.ry);
    const top = elbphiPos.y;
    kit.box(2 * S, inp.waterY - 0.3, 0, 76 * S, top - inp.waterY + 0.3, 36 * S, HH.quay, 0, m);
    kit.box(2 * S, top - 0.25, 0, 76 * S + 0.6, 0.3, 36 * S + 0.6, HH.stoneDark, 0, m); // margelle
    for (let k = 0; k < 9; k++) {
      for (const zz of [-18 * S + 0.6, 18 * S - 0.6]) kit.cyl((-34 + k * 8.5) * S, top, zz, 0.22, 1.1, 0x333333, m, 6);
    }
    // Passerelle (côté est, vers la rive à z = −48)
    const shoreZ = -48;
    const px = elbphiPos.x + 30 * S;
    const pz0 = elbphiPos.z + 18 * S - 1;
    kit.box(px, inp.waterY + 0.2, (pz0 + shoreZ + 1) / 2, 9, top - inp.waterY - 0.15, shoreZ + 1 - pz0, HH.stoneDark);
  }

  // ===================================================================== Portique de départ (rouge/blanc hanséatique)
  {
    spline.frameAt(0, fp, ft, fr);
    const m = new THREE.Matrix4().makeBasis(fr.clone().negate(), UP, ft.clone()).setPosition(fp.x, fp.y, fp.z);
    const span = R + 1.8;
    kit.box(-span, 0, 0, 0.9, 8, 0.9, HH.white, 0, m);
    kit.box(span, 0, 0, 0.9, 8, 0.9, HH.white, 0, m);
    kit.box(0, 7.6, 0, 2 * span + 1, 0.9, 0.9, HH.white, 0, m);
    for (let k = 0; k < 6; k++) {
      const w = (2 * span) / 6;
      kit.box(-span + w * (k + 0.5), 5.8, 0, w, 1.7, 0.3, k % 2 === 0 ? HH.red : HH.white, 0, m);
    }
    // Château hanséatique stylisé (3 tours blanches) au centre du bandeau
    kit.box(-1.2, 8.5, 0, 0.7, 1.6, 0.5, HH.white, 0, m);
    kit.box(0, 8.5, 0, 0.9, 2.2, 0.5, HH.white, 0, m);
    kit.box(1.2, 8.5, 0, 0.7, 1.6, 0.5, HH.white, 0, m);
  }

  // ===================================================================== Ponts de fer de la Speicherstadt
  {
    // Passerelles de fer vertes sur les canaux de part et d'autre de la piste
    for (const r of [inp.water[3], inp.water[4]]) {
      if (!r) continue;
      for (const x of [76, 212, 300]) {
        const zc = (r.z0 + r.z1) / 2;
        const half = (r.z1 - r.z0) / 2 + 1.5;
        kit.box(x, -0.2, zc, 5, 0.4, 2 * half, HH.ironGreen);
        for (const sx of [-2.4, 2.4]) {
          const a = new THREE.Vector3(x + sx, 0.2, zc - half);
          const b = new THREE.Vector3(x + sx, 2.6, zc);
          const c = new THREE.Vector3(x + sx, 0.2, zc + half);
          kit.beam(a, b, 0.25, HH.ironGreen);
          kit.beam(b, c, 0.25, HH.ironGreen);
          kit.beam(new THREE.Vector3(x + sx, 1.2, zc - half), new THREE.Vector3(x + sx, 1.2, zc + half), 0.12, HH.ironGreen);
        }
      }
    }
  }

  // Pont fixe sur le 2e canal : arcs de fer verts de chaque côté de la piste.
  {
    const r = inp.water[4];
    if (r) {
      const s = sAt(144, (r.z0 + r.z1) / 2);
      const pts = (lat: number, ds: number, y: number): THREE.Vector3 => {
        spline.frameAt(s + ds, fp, ft, fr);
        return new THREE.Vector3(fp.x + fr.x * lat, fp.y + y, fp.z + fr.z * lat);
      };
      for (const side of [-1, 1]) {
        const lat = side * (W + 0.6);
        const N = 6;
        for (let k = 0; k < N; k++) {
          const a = -9 + (18 * k) / N;
          const b = -9 + (18 * (k + 1)) / N;
          const ya = 0.8 + 3.2 * Math.sin((Math.PI * (a + 9)) / 18);
          const yb = 0.8 + 3.2 * Math.sin((Math.PI * (b + 9)) / 18);
          kit.beam(pts(lat, a, ya), pts(lat, b, yb), 0.35, HH.ironGreen);
          kit.beam(pts(lat, b, yb), pts(lat, b, 0.9), 0.15, HH.ironGreen);
        }
        kit.beam(pts(lat, -9, 0.9), pts(lat, 9, 0.9), 0.2, HH.ironGreen);
      }
      // Tablier visible sous la piste
      spline.frameAt(s, fp, ft, fr);
      kit.box(fp.x, -0.95, fp.z, 2 * W + 1.5, 0.85, 14, 0x55504a, Math.atan2(ft.x, ft.z));
    }
  }

  // ===================================================================== Pont mobile (tablier animé)
  const deckPivot = new THREE.Group();
  deckPivot.name = 'deck-pivot';
  const deckRoot = new THREE.Group();
  deckRoot.name = 'speicherstadt-drawbridge';
  {
    spline.frameAt(inp.deck.s0, fp, ft, fr);
    const left = fr.clone().negate();
    const basis = new THREE.Matrix4().makeBasis(left, UP, ft.clone());
    deckRoot.quaternion.setFromRotationMatrix(basis);
    deckRoot.position.set(fp.x, fp.y, fp.z);
    deckRoot.add(deckPivot);
    const db = new BaseKit();
    const Ld = inp.deck.length;
    const zc = Ld / 2;
    db.box(0, -0.9, zc, 2 * (W + 0.7), 0.9, Ld, 0x4f4a45); // caisson
    db.box(0, 0, zc, 2 * (R - 1.2), 0.04, Ld, 0x4a4f57); // chaussée
    for (const sx of [-1, 1]) {
      for (let k = 0; k < 7; k++) db.box(sx * (R - 0.6), 0.01, 1 + k * 2, 1.2, 0.07, 2, k % 2 === 0 ? HH.red : HH.white);
      db.box(sx * ((R + W + 0.5) / 2), -0.01, zc, W + 0.5 - R, 0.03, Ld, 0x6f6a62);
      // Garde-corps en treillis vert
      db.box(sx * (W + 0.3), 0, zc, 0.3, 0.25, Ld, HH.ironGreen);
      db.box(sx * (W + 0.3), 1.15, zc, 0.3, 0.2, Ld, HH.ironGreen);
      for (let k = 0; k <= 7; k++) db.box(sx * (W + 0.3), 0, (Ld * k) / 7, 0.25, 1.35, 0.25, HH.ironGreen);
      for (let k = 0; k < 7; k++) {
        const a = new THREE.Vector3(sx * (W + 0.3), 0.2, (Ld * k) / 7);
        const b = new THREE.Vector3(sx * (W + 0.3), 1.2, (Ld * (k + 1)) / 7);
        db.beam(k % 2 === 0 ? a : new THREE.Vector3(a.x, 1.2, a.z), k % 2 === 0 ? b : new THREE.Vector3(b.x, 0.2, b.z), 0.12, HH.ironGreen);
      }
    }
    for (let k = 0; k < Ld; k += 3) db.box(0, 0.005, k + 0.75, 0.3, 0.05, 1.5, 0xf2efe6); // ligne centrale
    db.box(0, -0.1, Ld - 0.2, 2 * (R - 1.2), 0.5, 0.4, 0xffd21f); // nez jaune/noir du tremplin
    const deckMesh = new THREE.Mesh(db.build(), track.materials.structure);
    deckMesh.name = 'drawbridge-deck';
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    deckPivot.add(deckMesh);
    // Maisons de treuil (statiques) aux 4 coins + contrepoids
    const m = new THREE.Matrix4().compose(deckRoot.position, deckRoot.quaternion, new THREE.Vector3(1, 1, 1));
    for (const sx of [-1, 1]) {
      for (const z of [-2.5, Ld + 2.5]) {
        kit.box(sx * (W + 3), G - deckRoot.position.y, z, 3.6, 6.8 - G, 3.6, HH.brick, 0, m);
        kit.cone(sx * (W + 3), 6.8, z, 2.9, 3.2, HH.copper, m, true, Math.PI / 4);
        // fenêtres et bandeaux de pierre, côté piste et vers l'arrivée des karts
        const h = m.clone().multiply(placeY(sx * (W + 3), 0, z, 0));
        for (const ry of [Math.PI, -sx * (Math.PI / 2)]) {
          const f = h.clone().multiply(placeY(0, 0, 0, ry));
          for (const dx of [-0.85, 0.85]) skin.panel(f, dx - 0.6, dx + 0.6, 2.6, 5.4, 1.83, 'bogen');
        }
        kit.box(sx * (W + 3), 6.3, z, 3.9, 0.5, 3.9, HH.stone, 0, m);
        kit.box(sx * (W + 3), 1.7, z, 3.8, 0.35, 3.8, HH.stone, 0, m);
      }
      kit.box(sx * (W + 3), 0, Ld / 2, 1.2, 0.8, Ld + 2, HH.ironGreen, 0, m);
    }
    kit.box(0, G, -1.2, 2 * W + 2, -0.3 - G, 1.4, HH.quay, 0, m); // culée
    kit.box(0, G, Ld + 1.2, 2 * W + 2, -0.3 - G, 1.4, HH.quay, 0, m);
  }

  // ===================================================================== Landungsbrücken + Elbe
  {
    const z = 364;
    const x0 = -22;
    const x1 = 98;
    const cx = (x0 + x1) / 2;
    kit.box(cx, G, z, x1 - x0, 10.5, 10, HH.stone);
    kit.box(cx, G, z, x1 - x0 + 0.4, 1.6, 10.4, HH.stoneDark);
    kit.gable(new THREE.Matrix4(), cx, G + 10.5, z, 10.6, 3, x1 - x0, HH.copper, Math.PI / 2);
    for (let x = x0 + 4; x < x1 - 2; x += 6) {
      kit.box(x, G + 1.6, z - 5.06, 3, 4.5, 0.12, HH.window); // arcades
      kit.prim('circle', x, G + 6.1, z - 5.08, 1.5, 1.5, 1, HH.window, Math.PI);
      kit.box(x, G + 7.6, z - 5.06, 2.2, 1.6, 0.12, HH.window);
    }
    for (const [tx, h, big] of [
      [x0 + 3, 19, false],
      [x1 - 3, 19, false],
      [cx + 8, 27, true],
    ] as const) {
      const w = big ? 8 : 7;
      kit.box(tx, G, z, w, h, w, HH.stone);
      kit.box(tx, G + h - 2, z, w + 0.6, 0.8, w + 0.6, HH.stoneDark);
      kit.dome(tx, G + h, z, w * 0.55, w * 0.55, HH.copper);
      kit.cyl(tx, G + h + w * 0.5, z, 0.9, 2.4, HH.copperDark, undefined, 6);
      kit.cone(tx, G + h + w * 0.5 + 2.4, z, 1.1, 2.6, HH.copper);
      if (big) {
        for (const [dx, dz, ry] of [
          [0, -w / 2 - 0.06, Math.PI],
          [w / 2 + 0.06, 0, Math.PI / 2],
          [-w / 2 - 0.06, 0, -Math.PI / 2],
        ] as const) {
          kit.prim('circle', tx + dx, G + h - 4.5, z + dz, 2.2, 2.2, 1, HH.white, ry);
          kit.prim('circle', tx + dx * 1.01, G + h - 4.5, z + dz * 1.01 + (dz === 0 ? 0 : -0.01), 0.3, 0.3, 1, 0x222222, ry);
        }
      }
    }
    // Pontons flottants + passerelles
    const pz = 447;
    skin.panel(placeY(cx + 8, G, z, Math.PI), -5.4, 5.4, 11.2, 13.9, 4.1, 'rundfahrt');
    skin.panel(placeY(cx - 26, G, z, Math.PI), -4.6, 4.6, 8, 10.2, 5.2, 'fischmarkt');
    kit.box(cx, inp.waterY - 0.3, pz, x1 - x0 + 20, 1.2, 9, 0x6c7a72);
    for (let x = x0; x <= x1; x += 30) {
      // fête du port : les grands voiliers sont amarrés entre le quai et les pontons
      if (!inp.fest) kit.beam(new THREE.Vector3(x, 0.2, 425), new THREE.Vector3(x, -0.2, pz - 4.5), 2.2, 0x55606a);
      kit.box(x, inp.waterY + 0.9, pz, 10, 3, 6, HH.stone);
      kit.gable(new THREE.Matrix4(), x, inp.waterY + 3.9, pz, 6.4, 1.8, 10.4, HH.copper, Math.PI / 2);
    }
    // Ferries (Hafenfähren) + porte-conteneurs au loin
    for (const [fx, fz] of [
      [4, 455.2],
      [66, 455.2],
    ] as const) {
      kit.box(fx, inp.waterY - 0.5, fz, 18, 2, 5, HH.white);
      kit.box(fx, inp.waterY + 1.5, fz, 16, 0.6, 5.2, 0x2f7d4f);
      kit.box(fx + 1, inp.waterY + 2.1, fz, 10, 2.2, 4, HH.white);
      kit.box(fx + 1, inp.waterY + 4.3, fz, 10.6, 0.3, 4.6, 0x2f7d4f);
    }
  }

  // ===================================================================== Alter Elbtunnel (section couverte)
  {
    const [ta, tb] = inp.tunnel;
    spline.frameAt(ta, fp, ft, fr);
    const a = fp.clone();
    spline.frameAt(tb, fp, ft, fr);
    const b = fp.clone();
    const dir = b.clone().sub(a);
    const len = dir.length();
    dir.normalize();
    const ry = Math.atan2(dir.x, dir.z);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const m = placeY(mid.x, 0, mid.z, ry); // x local = travers, z local = sens de la course
    const tile = 0xefe6cf;
    const H = 7.4;
    for (const sx of [-1, 1]) {
      kit.box(sx * (W + 1), G, 0, 1.2, H - G, len, tile, 0, m);
      kit.box(sx * (W + 0.42), 1.1, 0, 0.06, 0.35, len, 0x2f5d8a, 0, m); // frise de carreaux bleus
      kit.box(sx * (W + 0.42), 3.6, 0, 0.06, 0.2, len, 0x2f5d8a, 0, m);
    }
    kit.box(0, H, 0, 2 * W + 3.6, 1, len + 0.5, tile, 0, m); // voûte
    kit.box(0, H + 1, 0, 2 * W + 4.4, 0.6, len + 1, HH.stoneDark, 0, m);
    for (let z = -len / 2 + 4; z < len / 2; z += 8) neon.box(0, H - 0.25, z, 1.4, 0.25, 3.2, 0xffe3a0, 0, m);
    for (let z = -len / 2 + 8; z < len / 2; z += 16) {
      for (const sx of [-1, 1]) neon.box(sx * (W + 0.35), 4.6, z, 0.08, 0.6, 2.2, 0xffd27a, 0, m);
    }
    // Bâtiment à coupole de l'entrée (cap −X : l'entrée est en z local = −len/2)
    const ze = -len / 2 - 4;
    for (const sx of [-1, 1]) kit.box(sx * (W + 4), G, ze, 7, 15 - G, 12, HH.stone, 0, m);
    kit.box(0, H, ze, 2 * W + 15, 15 - H, 12, HH.stone, 0, m);
    kit.box(0, H, ze - 6.05, 2 * W - 2, 0.6, 0.1, HH.stoneDark, 0, m);
    {
      // façade d'arrivée : fenêtres cintrées, nom du tunnel, médaillons
      const f = m.clone().multiply(placeY(0, 0, ze - 6, Math.PI));
      skin.panel(f, -7.5, 7.5, 9.6, 13.4, 0.12, 'elbtunnel');
      for (const sx of [-1, 1]) {
        for (const dx of [-2, 0, 2]) skin.panel(f, sx * (W + 4) + dx - 0.8, sx * (W + 4) + dx + 0.8, 2, 5.6, 0.06, 'bogen');
        for (const dx of [-2, 0, 2]) skin.panel(f, sx * (W + 4) + dx - 0.8, sx * (W + 4) + dx + 0.8, 8.4, 12, 0.06, 'bogen');
        kit.prim('circle', sx * 10.2, 11.5, 0.1, 1.5, 1.5, 1, 0x2f7f8f, 0, f);
        kit.prim('circle', sx * 10.2, 11.5, 0.14, 1.1, 1.1, 1, 0xf6cf3a, 0, f);
      }
      kit.box(0, 13.9, 0.1, 2 * W + 15, 0.4, 0.3, HH.white, 0, f);
    }
    kit.box(0, 15, ze, 2 * W + 16, 0.8, 13, HH.stoneDark, 0, m);
    kit.cyl(0, 15.8, ze, 9, 2.2, HH.stone, m);
    kit.dome(0, 18, ze, 9.2, 8, HH.copper, m);
    kit.cyl(0, 25.6, ze, 1.6, 2.6, HH.copperDark, m, 6);
    kit.cone(0, 28.2, ze, 1.9, 2.8, HH.copper, m);
    // Portail de sortie
    const zx = len / 2 + 2;
    for (const sx of [-1, 1]) kit.box(sx * (W + 3), G, zx, 5, 11 - G, 4, HH.stone, 0, m);
    kit.box(0, H, zx, 2 * W + 11, 11 - H, 4, HH.stone, 0, m);
    kit.dome(0, 11, zx, 3, 2.5, HH.copper, m);
  }

  // ===================================================================== Port à conteneurs
  // Portiques (RTG) au-dessus de la chicane
  for (const g of inp.gantries) {
    const P = (lat: number, along: number, y: number): THREE.Vector3 =>
      g.p.clone().addScaledVector(g.right, lat).addScaledVector(g.tan, along).setY(g.p.y + y);
    const lw = inp.gantryLegLateral;
    for (const side of [-1, 1]) {
      for (const along of [-3.5, 3.5]) {
        kit.beam(P(side * lw, along, 0), P(side * lw, along, 13), 1.0, HH.steel);
        kit.beam(P(side * lw, along - 0.8, 0.3), P(side * lw, along + 0.8, 0.3), 1.0, 0x262626);
      }
      kit.beam(P(side * lw, -3.5, 13), P(side * lw, 3.5, 13), 1.1, HH.steel);
      kit.beam(P(side * lw, -3.5, 2.2), P(side * lw, 3.5, 2.2), 0.6, HH.steel);
    }
    for (const along of [-3.5, 3.5]) kit.beam(P(-lw - 0.8, along, 13.6), P(lw + 0.8, along, 13.6), 1.3, 0xd8432f);
    kit.beam(P(-3, 0, 12.6), P(3, 0, 12.6), 2.4, 0xf2b134); // chariot
    kit.beam(P(5, 0, 14.4), P(8, 0, 14.4), 2.6, HH.white); // cabine
  }
  // Grues de quai (STS) le long de l'Elbe
  for (const [i, x] of [-175, -235, -295].entries()) {
    const col = i % 2 === 0 ? 0xd8432f : 0x2e6fb7;
    const z0 = 408;
    const z1 = 422;
    const H = 30;
    for (const dx of [-7, 7]) {
      kit.beam(new THREE.Vector3(x + dx, G, z0), new THREE.Vector3(x + dx, H, z0), 1.2, col);
      kit.beam(new THREE.Vector3(x + dx, G, z1), new THREE.Vector3(x + dx, H, z1), 1.2, col);
      kit.beam(new THREE.Vector3(x + dx, 6, z0), new THREE.Vector3(x + dx, 6, z1), 0.8, col);
      kit.beam(new THREE.Vector3(x + dx, H, z0 - 18), new THREE.Vector3(x + dx, H, z1 + 52), 1.3, col); // flèche
      kit.beam(new THREE.Vector3(x + dx, H, z1), new THREE.Vector3(x + dx, H + 14, (z0 + z1) / 2), 0.9, col);
      kit.beam(new THREE.Vector3(x + dx, H + 14, (z0 + z1) / 2), new THREE.Vector3(x + dx, H, z1 + 50), 0.3, 0xdddddd);
      kit.beam(new THREE.Vector3(x + dx, H + 14, (z0 + z1) / 2), new THREE.Vector3(x + dx, H, z0 - 16), 0.3, 0xdddddd);
    }
    kit.beam(new THREE.Vector3(x - 7.6, H, z0), new THREE.Vector3(x + 7.6, H, z0), 1.2, col);
    kit.beam(new THREE.Vector3(x - 7.6, H, z1), new THREE.Vector3(x + 7.6, H, z1), 1.2, col);
    kit.box(x, H - 3, z1 + 6, 4, 3, 3, HH.white);
  }
  // Sol de l'allée-raccourci (chaussée surélevée, marquage jaune)
  {
    const al = inp.alley;
    const mid = al.origin.clone().addScaledVector(al.dir, al.length / 2);
    const ry = Math.atan2(al.dir.x, al.dir.z);
    const m = placeY(mid.x, 0, mid.z, ry);
    kit.box(0, G, 0, 2 * (al.half + 0.4), al.origin.y - 0.03 - G, al.length, 0x70747a, 0, m);
    for (const sx of [-1, 1]) kit.box(sx * (al.half + 0.1), al.origin.y - 0.03, 0, 0.18, 0.02, al.length, 0xffd21f, 0, m);
    for (let z = -al.length / 2 + 6; z < al.length / 2; z += 12) kit.box(0, al.origin.y - 0.03, z, 0.6, 0.02, 3, HH.white, 0, m);
  }

  // Conteneurs (InstancedMesh, couleur par instance)
  const MAX_CONTAINERS = 900;
  const contGeo = new THREE.BoxGeometry(6.06, 2.59, 2.44);
  contGeo.translate(0, 1.295, 0);
  dropBottomFace(contGeo); // jamais vue : −2 triangles × 1 100 instances
  whiteVertexColors(contGeo);
  const containers = new THREE.InstancedMesh(contGeo, track.materials.structure, MAX_CONTAINERS);
  containers.name = 'containers';
  containers.castShadow = true;
  containers.receiveShadow = true;
  let nCont = 0;
  {
    const obj = new THREE.Object3D();
    const col = new THREE.Color();
    const addStack = (x: number, y: number, z: number, ry: number, h: number): number => {
      let placed = 0;
      for (let k = 0; k < h && nCont < MAX_CONTAINERS; k++, placed++) {
        obj.position.set(x, y + k * 2.6, z);
        obj.rotation.set(0, ry + (rand() - 0.5) * 0.03, 0);
        obj.updateMatrix();
        containers.setMatrixAt(nCont, obj.matrix);
        containers.setColorAt(nCont, col.setHex(HH.containers[Math.floor(rand() * HH.containers.length)]));
        nCont++;
      }
      return placed;
    };
    // Rangées qui forment les murs de l'allée (2–3 de haut), trouée pour le cavalier
    const al = inp.alley;
    const ryA = Math.atan2(al.dir.x, al.dir.z) + Math.PI / 2;
    const firstStack: Partial<Record<'-1' | '1', AlleyStack>> = {};
    for (let u = 3.2; u < al.length - 3; u += 6.3) {
      const cx = al.origin.x + al.dir.x * u;
      if (Math.abs(cx - al.carrierX) < 5.5) continue;
      for (const sv of [-1, 1]) {
        const v = sv * (al.half + 1.35);
        const x = cx + al.right.x * v;
        const z = al.origin.z + al.dir.z * u + al.right.z * v;
        if (Math.abs(spline.lateralOf(x, z)) < W + 3.2) continue;
        const h = addStack(x, al.origin.y - 0.03, z, ryA, 2 + Math.floor(rand() * 2));
        const key = sv < 0 ? '-1' : '1';
        if (!firstStack[key] && u < al.length / 2) firstStack[key] = { x, y: al.origin.y - 0.03, z, u, side: sv < 0 ? -1 : 1, height: h };
      }
    }
    // Indice thématique du raccourci : flèches au pochoir + gyrophare (côté piste : latéral le plus faible)
    {
      const m = al.origin.clone().addScaledVector(al.dir, 40);
      const lm = Math.abs(spline.lateralOf(m.x - al.right.x * 3, m.z - al.right.z * 3));
      const lp = Math.abs(spline.lateralOf(m.x + al.right.x * 3, m.z + al.right.z * 3));
      addAlleyHintProps(kit, neon, al, firstStack, lm < lp ? -1 : 1);
    }
    yield;
    // Parc à conteneurs (lattice avec allées)
    const lots: Array<{ x: number; z: number; d: number }> = [];
    for (let ix = 0; ix < 41; ix++) {
      for (let iz = 0; iz < 76; iz++) {
        if (ix % 4 === 3 || iz % 5 === 4) continue;
        const x = -392 + ix * 6.4;
        const z = 228 + iz * 2.6;
        if (z > 402) continue;
        if (rand() < 0.12) continue;
        if (!ville.clear(x, z, 5)) continue;
        if (z < 244 && ix % 4 !== 0) continue; // quai de chargement des hangars

        const du = (x - al.origin.x) * al.dir.x + (z - al.origin.z) * al.dir.z;
        const dv = (x - al.origin.x) * al.right.x + (z - al.origin.z) * al.right.z;
        if (du > -4 && du < al.length + 4 && Math.abs(dv) < 7.5) continue;
        // fête du port : côté Elbe, le quai est dégagé pour voir la flotte
        if (inp.fest && z > 330 && spline.lateralOf(x, z) < 0) continue;
        lots.push({ x, z, d: ville.dist(x, z) });
      }
    }
    // les piles proches de la piste d'abord : le stock s'épuise au loin
    lots.sort((a, b) => a.d - b.d);
    yield;
    for (const q of lots) addStack(q.x, G, q.z, Math.PI / 2, q.d < 22 ? 1 + Math.floor(rand() * 2) : 1 + Math.floor(rand() * 4));
  }
  containers.count = nCont;
  containers.instanceMatrix.needsUpdate = true;
  if (containers.instanceColor) containers.instanceColor.needsUpdate = true;
  containers.computeBoundingSphere();

  // Cavaliers (straddle carriers) — instances animées par la piste
  const carrierGeo = (() => {
    const ck = new BaseKit();
    const y0 = 0;
    for (const sx of [-1.75, 1.75]) {
      for (const sz of [-2.6, 2.6]) {
        ck.box(sx, y0 + 0.6, sz, 0.45, 7, 0.45, 0xf2b134);
        ck.box(sx, y0, sz, 0.6, 0.9, 1.1, 0x222222);
      }
      ck.box(sx, y0 + 0.5, 0, 0.5, 0.5, 5.6, 0xf2b134);
      ck.box(sx, y0 + 7.4, 0, 0.6, 0.7, 5.9, 0xf2b134);
    }
    ck.box(0, y0 + 7.6, -2.6, 4.1, 0.6, 0.6, 0xf2b134);
    ck.box(0, y0 + 7.6, 2.6, 4.1, 0.6, 0.6, 0xf2b134);
    ck.box(1.2, y0 + 8.1, 2.4, 1.4, 1.6, 1.4, HH.white); // cabine
    ck.box(1.2, y0 + 8.8, 3.12, 1.1, 0.7, 0.05, 0x2a3a4a);
    ck.box(0, y0 + 2.3, 0, 2.44, 2.59, 6.06, 0xd8432f); // conteneur transporté
    ck.box(0, y0 + 9.7, 2.4, 0.3, 0.3, 0.3, 0xff9a1f); // gyrophare
    return ck.build();
  })();
  const carriers = new THREE.InstancedMesh(carrierGeo, track.materials.structure, Math.max(1, inp.carrierCount));
  carriers.name = 'straddle-carriers';
  carriers.castShadow = true;
  carriers.frustumCulled = false;

  // ===================================================================== Köhlbrandbrücke
  {
    const elevated = (s: number): number => {
      spline.frameAt(s, fp, ft, fr);
      return fp.y;
    };
    let sStart = -1;
    let sEnd = -1;
    for (let s = sAt(-415, 280); s < sAt(-415, 20); s += 1) {
      if (elevated(s) > 0.8) {
        if (sStart < 0) sStart = s;
        sEnd = s;
      }
    }
    const P = (s: number, lat: number, dy: number): THREE.Vector3 => {
      spline.frameAt(s, fp, ft, fr);
      return new THREE.Vector3(fp.x + fr.x * lat, fp.y + dy, fp.z + fr.z * lat);
    };
    const step = 3;
    const fascia = new THREE.Color(0x6f8a7a);
    const under = new THREE.Color(0x8d918c);
    for (let s = sStart - 6; s < sEnd + 6; s += step) {
      const s2 = s + step;
      for (const side of [-1, 1]) {
        const lat = side * (W + 0.5);
        spline.frameAt(s, fp, ft, fr);
        const n = fr.clone().multiplyScalar(side);
        kit.quad(P(s, lat, -1.6), P(s2, lat, -1.6), P(s2, lat, 0.01), P(s, lat, 0.01), fascia, n);
      }
      kit.quad(P(s, -W - 0.5, -1.6), P(s2, -W - 0.5, -1.6), P(s2, W + 0.5, -1.6), P(s, W + 0.5, -1.6), under, new THREE.Vector3(0, -1, 0));
    }
    // Piles
    for (let s = sStart + 10; s < sEnd - 4; s += 26) {
      const y = elevated(s);
      for (const lat of [-6.5, 6.5]) {
        const top = P(s, lat, -1.6);
        kit.cyl(top.x, inp.waterY - 0.2, top.z, 1.1, top.y - inp.waterY + 0.2, HH.concrete);
      }
      kit.beam(P(s, -8, -2.2), P(s, 8, -2.2), 1.4, HH.concrete);
      void y;
    }
    // Pylônes en A + haubans en éventail
    const pylonCol = 0x7fa392;
    const cableCol = 0xdfe6e3;
    for (const z of [205, 86]) {
      const s = sAt(-415, z);
      const deckY = elevated(s);
      const apexH = deckY + 34;
      const base = 22;
      const apex = P(s, 0, 34);
      for (const side of [-1, 1]) {
        const foot = P(s, side * base, 0).setY(inp.waterY);
        ville.reserveDisk(foot.x, foot.z, 3);
        kit.beam(foot, apex.clone().setY(apexH - 0.5), 1.8, pylonCol);
        // Haubans vers les deux côtés de la piste
        for (const dir of [-1, 1]) {
          for (let k = 0; k < 6; k++) {
            const top = P(s, side * 0.6, 33 - k * 1.2);
            top.y = apexH - 1 - k * 1.2;
            const anchor = P(s + dir * (14 + k * 12), side * (W + 0.3), 0.9);
            kit.beam(top, anchor, 0.16, cableCol);
          }
        }
      }
      // Traverse sous le tablier
      const ly = deckY - 2.2;
      const latAt = base * (1 - (ly - G) / (apexH - G));
      kit.beam(P(s, -latAt, -2.2), P(s, latAt, -2.2), 1.5, pylonCol);
      kit.box(apex.x, apexH - 1.5, apex.z, 3, 3, 3, pylonCol);
    }
  }

  // ===================================================================== Reeperbahn : guirlandes (les théâtres sont dans la rangée)
  {
    const s0 = sAt(-372, -15);
    const s1 = sAt(-75, -2);
    // Guirlandes lumineuses en travers de la rue
    for (let s = s0 + 20; s < s1 - 10; s += 34) {
      const A = new THREE.Vector3();
      const B = new THREE.Vector3();
      spline.frameAt(s, fp, ft, fr);
      for (const side of [-1, 1]) {
        const x = fp.x + fr.x * side * (W + 1.6);
        const z = fp.z + fr.z * side * (W + 1.6);
        kit.cyl(x, G, z, 0.18, 8.8 - G, 0x2b2730, undefined, 6);
        if (side < 0) A.set(x, 8.6, z);
        else B.set(x, 8.6, z);
      }
      const N = 12;
      for (let i = 1; i < N; i++) {
        const f = i / N;
        const p = A.clone().lerp(B, f);
        p.y -= Math.sin(Math.PI * f) * 1.6;
        neon.box(p.x, p.y - 0.2, p.z, 0.4, 0.4, 0.4, HH.neon[i % HH.neon.length]);
      }
    }
  }

  // ===================================================================== Michel (St. Michaelis)
  const michelPos = new THREE.Vector3(MICHEL_POS.x, G, MICHEL_POS.z);
  {
    const m = placeY(michelPos.x, G, michelPos.z, 0); // tour au sud (+z) face à la Reeperbahn
    // Nef
    kit.box(0, 0, -18, 26, 16, 32, HH.brick, 0, m);
    kit.gable(m, 0, 16, -18, 26.4, 8, 32.4, HH.copper);
    kit.box(0, 0, -18, 34, 11, 12, HH.brick, 0, m); // transept
    kit.gable(m, 0, 11, -18, 12.4, 5, 34.4, HH.copper, Math.PI / 2);
    for (const x of [-13.1, 13.1]) for (const z of [-28, -18, -8]) kit.box(x, 4, z, 0.1, 7, 2.6, HH.window, 0, m);
    // Tour (v2, proportions du réel ≈ 132 m : fût de brique ≈ 55 %, couronne de cuivre ≈ 45 %) :
    // fût de brique à chaînes d'angle claires, étage des horloges (cadrans noir et or, les plus grands
    // d'Allemagne) encore en brique, belvédère octogonal à colonnes, deux lanternes de cuivre, flèche.
    const T = 8; // surélévation du fût par rapport à la v1
    kit.box(0, 0, 3, 11, 34 + T, 11, HH.brick, 0, m);
    for (const cx of [-5.3, 5.3]) for (const cz of [-2.3, 8.3]) kit.box(cx, 0, cz, 0.7, 34 + T, 0.7, HH.stone, 0, m);
    kit.box(0, 22, 3, 11.4, 0.6, 11.4, HH.stone, 0, m);
    kit.box(0, 34 + T, 3, 12, 1.2, 12, HH.stone, 0, m);
    kit.box(0, 35.2 + T, 3, 9.5, 7, 9.5, HH.brickDark, 0, m);
    for (const [dx, dz, ry] of [
      [0, 4.8, 0],
      [0, -4.8, Math.PI],
      [4.8, 0, Math.PI / 2],
      [-4.8, 0, -Math.PI / 2],
    ] as const) {
      kit.prim('circle', dx * 1.002, 38.7 + T, 3 + dz * 1.002, 3.1, 3.1, 1, 0xd9b54a, ry, m);
      kit.prim('circle', dx * 1.004, 38.7 + T, 3 + dz * 1.004, 2.6, 2.6, 1, 0x1f1f24, ry, m);
      kit.box(dx * 1.006, 38.7 + T, 3 + dz * 1.006, Math.abs(dz) > 0 ? 0.25 : 0.05, 1.9, Math.abs(dz) > 0 ? 0.05 : 0.25, 0xd9b54a, 0, m);
    }
    kit.box(0, 42.2 + T, 3, 10.2, 0.8, 10.2, HH.copperDark, 0, m);
    kit.cyl(0, 43 + T, 3, 4, 6, HH.copper, m);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      kit.cyl(Math.cos(a) * 4.1, 43 + T, 3 + Math.sin(a) * 4.1, 0.3, 6, HH.stone, m, 6);
    }
    kit.dome(0, 49 + T, 3, 4.6, 3.2, HH.copper, m);
    kit.cyl(0, 52 + T, 3, 2.2, 4, HH.copper, m);
    kit.dome(0, 56 + T, 3, 2.6, 2, HH.copperDark, m);
    kit.cyl(0, 57.6 + T, 3, 1.1, 3, HH.copper, m);
    kit.cone(0, 60.6 + T, 3, 1.3, 12, HH.copper, m);
    kit.prim('box', 0, 73 + T, 3, 0.7, 0.7, 0.7, 0xd9b54a, Math.PI / 4, m);
    kit.box(0, 73.4 + T, 3, 0.15, 2.4, 0.15, 0xd9b54a, 0, m);
  }

  // =====================================================================================
  // La ville : terrains réservés, puis rangées dans l'ordre de la course
  // =====================================================================================
  const PI = Math.PI;
  const [elbe, , , canal1, canal2] = inp.water;
  ville.reserve(rect(-22, 358, 98, 370)); // Landungsbrücken
  ville.reserve(rect(-116, 304.6, -30, 335.4)); // Elbtunnel et ses portails
  ville.reserve(rect(-34, 298, -18, 342));
  ville.reserve(rect(-121, 300, -113, 340));
  ville.reserve(rect(MICHEL_POS.x - 19, MICHEL_POS.z - 38, MICHEL_POS.x + 19, MICHEL_POS.z + 10));
  spline.frameAt(inp.deck.s0, fp, ft, fr);
  for (const sd of [-1, 1]) for (const d of [-2.5, inp.deck.length + 2.5]) ville.reserveDisk(fp.x + fr.x * sd * (W + 3) + ft.x * d, fp.z + fr.z * sd * (W + 3) + ft.z * d, 2.6);
  for (const x of [-175, -235, -295]) ville.reserve(rect(x - 8.5, 406, x + 8.5, 424));
  const altstadt = buildAltstadt(ville, kit);

  // --- Départ : maisons de marchands côté ville, HafenCity puis entrepôts côté port
  const sStart = sAt(-62, 0) - L;
  ville.row({ s0: sStart, s1: 15.5, side: 1, setback: 3, depth: 12, style: KAUFLEUTE, terrace: true, ends: ['wandPutz', 'freskeKrake'] });
  ville.street([15.9, 28.6], [15.9, 60], 12, [-1, 0], { style: KAUFLEUTE, terrace: true });
  const sMid = sAt(134, 16);
  ville.row({ s0: sAt(73, 0), s1: sMid, side: 1, setback: 3, depth: 12, style: KAUFLEUTE, terrace: true, ends: ['werbungTee', 'wandPutz'] });
  ville.row({ s0: sMid, s1: sAt(150, 88.6), side: 1, setback: 4, depth: 13, style: SPEICHER });
  const sHafen = sAt(95 + 55 * Math.cos((50 * PI) / 180), 55 - 55 * Math.sin((50 * PI) / 180));
  ville.row({ s0: sHafen, s1: sHafen + 27, side: -1, setback: 5, depth: 14, style: HAFENCITY, ends: ['freskeTurm', 'wandZiegel'] });
  ville.row({ s0: sHafen + 27, s1: sAt(150, 89), side: -1, setback: 4, depth: 14, style: SPEICHER });
  yield;

  // --- Speicherstadt : façades plongeant dans les canaux, puis les rues
  const N: XZ = [0, -1];
  const S: XZ = [0, 1];
  for (const [r, n0, s0, n1] of [[canal1, 168.4, 168.4, 131.6], [canal2, 163, 165, 118]] as const) {
    const [zn, zs] = [r.z0 - 0.3, r.z1 + 0.3];
    ville.street([n0, zn], [334, zn], 13.6, N, { style: SPEICHER, force: true });
    ville.street([s0, zs], [334, zs], 13.6, S, { style: SPEICHER, force: true });
    ville.street([n1, zn], [41, zn], 13.6, N, { style: SPEICHER, force: true });
    ville.street([r === canal1 ? 131.6 : 127, zs], [r === canal1 ? 41 : 75, zs], 13.6, S, { style: SPEICHER, force: true });
    ville.street([39.6, r.z0 - 13], [39.6, r.z1 + 13], 13, [-1, 0], { style: SPEICHER, force: true });
  }
  for (const side of [-1, 1] as const) {
    ville.row({ s0: sAt(150, 131), s1: sAt(135, 247), side, setback: 4, depth: 13, style: SPEICHER, terrace: true });
    ville.row({ s0: sAt(150, 286), s1: sAt(105 + 45 * Math.cos(1.05), 275 + 45 * Math.sin(1.05)), side, setback: 4, depth: 12, style: SPEICHER, ends: ['wandZiegel', 'freskeMoewe'] });
  }

  // --- Quartier du port : maisons colorées face aux Landungsbrücken, puis le long de l'Elbtunnel
  ville.row({ s0: sAt(105 + 45 * Math.cos(1.05), 275 + 45 * Math.sin(1.05)) + 0.2, s1: sAt(-17.5, 320), side: 1, setback: 4, depth: 12, style: HAFENSTRASSE, terrace: true, ends: ['werbungTee', 'freskeTurm'] });
  ville.row({ s0: sAt(-35, 320), s1: sAt(-112, 320), side: 1, setback: 8, depth: 12, style: HAFENSTRASSE });

  // --- Port : hangars habités autour du parc
  ville.street([-124, 224], [-392, 224], 13, N, { style: SCHUPPEN });
  ville.street([-122.4, 298], [-122.4, 226], 13, [1, 0], { style: SCHUPPEN });
  ville.row({ s0: sAt(-388, 316), s1: sAt(-415, 256), side: -1, setback: 5, depth: 13, style: SCHUPPEN });
  ville.row({ s0: sAt(-352, 320), s1: sAt(-415, 256), side: 1, setback: 5, depth: 11, style: SCHUPPEN });

  // --- Reeperbahn : théâtres des deux côtés, trouée sur le Michel
  const sKiez = sAt(-415, 42);
  const gap0 = sAt(MICHEL_GAP.x0, -9);
  const gap1 = sAt(MICHEL_GAP.x1, -14);
  ville.row({ s0: sKiez, s1: gap0, side: -1, setback: 5, depth: 13, style: REEPERBAHN, terrace: true, ends: ['freskeTurm', 'freskeMoewe'] });
  yield;
  ville.row({ s0: gap1, s1: sAt(-36, 0), side: -1, setback: 5, depth: 13, style: REEPERBAHN, terrace: true, ends: ['freskeKrake', 'werbungTee'] });
  yield;
  ville.row({ s0: sKiez, s1: sAt(-64, 0), side: 1, setback: 5, depth: 12, style: REEPERBAHN, terrace: true, ends: ['freskeKrake', 'wandZiegel'] });
  for (const [x, away] of [[MICHEL_GAP.x0 - 0.5, -1], [MICHEL_GAP.x1 + 0.5, 1]] as const) ville.street([x, -43], [x, -94], 12, [away, 0], { style: HAFENSTRASSE });
  ville.street([-244, -98], [-244, -156], 13, [-1, 0], { style: KONTOR });
  ville.street([-168, -98], [-168, -156], 13, [1, 0], { style: KONTOR });
  ville.disc(MICHEL_POS.x, MICHEL_POS.z + 16, 14, SOL.place);

  // --- Rues fermées aux deux bouts du pont, silos, puis remplissage
  ville.street([-446, 262], [-446, 240], 13, [-1, 0], { style: SCHUPPEN });
  ville.street([-380, 44], [-380, 68], 12, [1, 0], { style: KONTOR });
  for (const [x, z, n, r, h] of [[-462, 226, 4, 5, 26], [-458, 96, 3, 5, 22]] as const) {
    silos(kit, ville.put(x, z), n, r, h);
    ville.reserve(rect(x - n * r - 2, z - 11, x + n * r + 5, z + 11));
  }
  const blocks = yield* ville.fill();

  // =====================================================================================
  // Vie des quais et des rues
  // =====================================================================================
  const Y = inp.waterY;
  const FLAGS = ['flaggeHH', 'flaggeD'] as const;
  const details = buildHambourgDetails(track, { ville, kit, waterY: Y, rand, fest: inp.fest });

  // --- Promenade du départ : phare, garde-corps, bittes, drapeaux, banc de sable
  ville.path([[41, -39], [92, -39]], 5.4, SOL.sable);
  lighthouse(kit, ville.put(120, -44));
  ville.reserveDisk(120, -44, 3.8);
  quayRail(kit, new THREE.Vector3(-29, G, -47.4), new THREE.Vector3(115, G, -47.4));
  for (let x = -26; x < 116; x += 12) bollard(kit, ville.put(x, -46.2));
  for (const [i, x] of [-24, -10, 4, 18].entries()) {
    mast(kit, skin, ville.put(x, -44), 9, FLAGS[inp.fest ? 0 : i % 2]);
    ville.reserveDisk(x, -44, 0.6);
  }
  if (!inp.fest) for (const x of [-22, -4, 14]) flowerBed(kit, ville.put(x, -30), 6, 1.4, [0xe8486a, 0xf6cf3a, 0xffffff]);
  if (!inp.fest) for (const x of [-22, -4, 14]) ville.reserve(rect(x - 3, -31, x + 3, -29));
  if (!inp.fest) for (const [x, z] of [[-13, -34], [5, -35], [20, -36], [34, -28]] as const) {
    beerTable(kit, ville.put(x, z), 0, 0, [0xc8232c, 0xf6cf3a, 0x2f8a9a][Math.abs(x) % 3]);
    ville.reserveDisk(x, z, 1.4);
  }
  cart(kit, skin, ville.frame(sAt(-22, 0), -(W + 5)), 'eis', 0xf08ab0);
  cart(kit, skin, ville.frame(sAt(104, 1), -(W + 6)), 'brezeln', 0xf2b84a);

  // --- Bassin : voilier-musée, cargo, remorqueurs, bouées
  // (fête du port : grands voiliers à leur place, cf. hafenfest.ts)
  if (!inp.fest) {
    windjammer(kit, placeY(4, Y, -56, PI / 2));
    freighter(kit, placeY(300, Y, -150, -PI / 2 + 0.25), 150, 24, 0x2f5f8a, HH.containers, rand);
    tug(kit, placeY(212, Y, -128, -1.1), 0x24384a, 0xd8343a);
  }
  tug(kit, placeY(66, Y, -130, 1.9), 0x2f6f5a, 0xf2b84a);
  for (const [i, [x, z]] of ([[60, -86], [92, -156], [206, -86], [30, -120]] as const).entries()) if (!inp.fest || z < -150) buoy(kit, placeY(x, Y, z, 0), i % 2 ? 0x2f9a5a : 0xd8343a);

  // --- Canaux : barques amarrées et pontons
  for (const [i, [x, z]] of ([[112, 108.2], [92, 112.4], [186, 107.6], [236, 112.6], [262, 107.8], [96, 268.4], [58, 264.4], [186, 265], [246, 268.2]] as const).entries()) barge(kit, placeY(x, Y + 0.1, z, i % 2 ? PI / 2 : -PI / 2), [0x2f6f5a, 0x23486f, 0xa8382e][i % 3], [0xf6cf3a, 0xf7f3e6, 0x7cc4c0][i % 3], 14, i % 3 === 1);

  // --- Landungsbrücken : quai, pontons, phoques, fête foraine
  quayRail(kit, new THREE.Vector3(-20, G, elbe.z0 - 0.6), new THREE.Vector3(168, G, elbe.z0 - 0.6));
  for (let x = -120; x < 168; x += 24) bollard(kit, ville.put(x, elbe.z0 - 2));
  for (const x of [-14, 24, 90]) seal(kit, placeY(x, Y + 0.9, 443.4, x));
  for (const [i, x] of [-30, 106].entries()) lighthouse(kit, placeY(x, Y + (i ? 0.9 : 0.6), i ? 446 : 440, 0));
  ferrisWheel(kit, ville.put(132, 384, 0.75), neon);
  ville.reserveDisk(132, 384, 10);
  for (let i = 0; i < 7; i++) {
    const x = 106 + i * 8;
    const z = 352 + (i % 2) * 3;
    if (!ville.clear(x, z, 4)) continue;
    // baraques de la fête : toile rayée à quatre pans
    const m = ville.put(x, z, PI);
    const tone = [0xe8503a, 0x2f9ab0, 0xf2b84a, 0x8a5ab0][i % 4];
    kit.box(0, 0, 0, 5, 2.6, 4, i % 2 ? 0xf7f3e6 : tone, 0, m);
    kit.cone(0, 2.6, 0, 4, 2.4, i % 2 ? tone : 0xf7f3e6, m, true, PI / 4);
    kit.face(0, 1, 2.03, 3.8, 1.3, 0x4a2f28, 0, m);
    for (let q = 0; q < 5; q++) kit.box(-1.5 + q * 0.75, 1, 2.05, 0.45, 0.5, 0.2, HH.containers[(q + i) % 7], 0, m);
    ville.reserve(rect(x - 2.6, z - 2.2, x + 2.6, z + 2.2));
  }
  for (let i = 0; i < 9; i++) {
    const [x, z] = [-10 + i * 12, 345.5 + (i % 3) * 1.6];
    if (!ville.clear(x, z, 3)) continue;
    fishCrates(kit, ville.put(x, z, i), [0x2f8fc0, 0xe8503a, 0xf2b84a][i % 3]);
    ville.reserveDisk(x, z, 1.4);
  }
  // Elbe : cargo à quai sous les portiques, vraquier à l'ancre, remorqueurs, bouées
  if (!inp.fest) freighter(kit, placeY(-232, Y, 438.5, PI / 2), 150, 23, 0x23384f, HH.containers, rand);
  freighter(kit, placeY(-60, Y, 575, PI / 2), 120, 20, 0x2f7f6a, null, rand);
  if (!inp.fest) {
    tug(kit, placeY(-122, Y, 446, PI / 2 + 0.2), 0x2f5f8a, 0xf2b84a);
    tug(kit, placeY(134, Y, 452, -PI / 2), 0x24384a, 0xd8343a);
    tug(kit, placeY(-98, Y, 433, -PI / 2), 0x2f6f5a, 0xd8343a);
  }
  for (const [i, [x, z]] of ([[-70, 462], [120, 505], [-20, 512], [-150, 480]] as const).entries()) buoy(kit, placeY(x, Y, z, 0), i % 2 ? 0x2f9a5a : 0xd8343a);
  // bassin du Köhlbrand
  if (!inp.fest) freighter(kit, placeY(-515, Y, 184, PI / 2), 104, 18, 0xa84a38, HH.containers, rand);
  tug(kit, placeY(-374, Y, 178, -PI / 2), 0x24384a, 0xf2b84a);
  tug(kit, placeY(-352, Y, 194, PI / 2), 0x2f6f5a, 0xd8343a);

  // --- Port : chariots, bobines, dockers en gilet fluo
  const HIVIS = [0xff8a1f, 0xd8f03a] as const;
  let lifts = 0;
  for (const [i, [x, z]] of ([[-160, 231], [-205, 233], [-262, 231], [-318, 232], [-366, 231], [-129, 262], [-130, 286], [-150, 416], [-205, 415], [-266, 416], [-330, 414], [-90, 372], [-62, 392]] as const).entries()) {
    if (!ville.clear(x, z, 3)) continue;
    if (i % 3 < 2) forklift(kit, ville.put(x, z, i * 1.9), [0xf2b134, 0xe8603a][i % 2]);
    else fishCrates(kit, ville.put(x, z, i), 0x2f8fc0);
    ville.reserveDisk(x, z, 1.8);
    lifts++;
    for (let q = 0; q < 3; q++) ville.person('hafen', x + 2.6 + q * 0.9, z + (q % 2) * 1.4 - 0.6, i + q * 2, q === 1 ? 'walk' : 'idle', { cloth: HIVIS[(i + q) % 2], pants: 0x23486f, hair: q % 2 ? 0xf6cf3a : 0xf7f3e6, range: 3 });
  }
  void lifts;
  ville.street([-104, 412], [-34, 412], 12, N, { style: SCHUPPEN });
  ville.street([-34, 360], [-104, 360], 12, S, { style: SCHUPPEN });
  yield;

  const fest = inp.fest ? buildHafenfest({ track, ville, kit, neon, waterY: Y, rand }) : null;
  yield;

  // --- Mobilier et passants le long des trottoirs
  const walks: ReadonlyArray<readonly [CrowdZone, number, number, 1 | -1, number, number]> = [
    ['kai', sStart, 15, 1, 1.8, 9], ['kai', sAt(74, 0), sMid, 1, 1.8, 8], ['kai', sHafen, sHafen + 40, -1, 2.6, 6],
    ['speicher', sAt(150, 131), sAt(135, 246), 1, 2, 12], ['speicher', sAt(150, 131), sAt(135, 246), -1, 2, 12],
    ['speicher', sAt(150, 288), sAt(120, 317), 1, 2, 6], ['speicher', sAt(150, 288), sAt(120, 317), -1, 2, 7],
    ['markt', sAt(112, 319), sAt(-14, 320), 1, 2, 16],
    ['kiez', sKiez, gap0, -1, 2.6, 20], ['kiez', gap1, sAt(-38, 0), -1, 2.6, 17], ['kiez', sKiez, sAt(-66, 0), 1, 2.6, 34],
  ];
  yield;
  const BIKES = [0xd8343a, 0x2f8fc0, 0xf2b84a, 0x2f9a6a];
  let lamps = 0;
  for (const [zone, s0, s1, side, lat, n] of walks) {
    for (let s = s0 + 6, i = 0; s < s1 - 3; s += 23, i++) {
      const [x, z] = ville.at(s, side * (W + 1.15));
      if (!ville.clear(x, z, 0.7)) continue;
      gasLamp(kit, ville.put(x, z));
      ville.reserveDisk(x, z, 0.5);
      lamps++;
      const [bx, bz] = ville.at(s + 9, side * (W + 1.5));
      if (i % 3 === 0 && ville.clear(bx, bz, 0.9)) for (let q = 0; q < 2; q++) bike(kit, ville.frame(s + 9 + q * 0.8, side * (W + 1.6), 0.35), BIKES[(i + q) % 4]);
    }
    ville.walkers(zone, ville.kerb(s0 + 1, s1 - 1, side * (W + lat)), n, 0.7);
    ville.fans(zone, s0 + 2, s1 - 2, side, Math.round(n * 0.75));
  }
  void lamps;
  // Rathausmarkt, promenade, marché, fête, parvis du Michel
  ville.walkers('kai', [[20, 20], [58, 22], [54, 52], [24, 54], [20, 24]], 24, 4);
  ville.walkers('kai', [[-28, -22], [40, -23], [112, -24]], 24, 5);
  ville.walkers('kai', [[-28, -43], [36, -43]], 9, 1.5);
  ville.fans('kai', sAt(-30, 0), L - 1, -1, 12);
  ville.fans('kai', 3, sAt(108, 2), -1, 26);
  ville.fans('kai', 17, 61, 1, 16);
  ville.walkers('markt', [[-10, 344], [98, 344]], 30, 2.4);
  ville.walkers('markt', [[-16, 353], [100, 353], [118, 372], [110, 396]], 26, 2.5);
  ville.walkers('markt', [[-10, 418], [100, 418]], 12, 3);
  ville.fans('markt', sAt(118, 318), sAt(-16, 320), -1, 26);
  for (const x of [20, 62]) ville.queue('markt', x, 342, 0.3, 0.95, 5);
  ville.walkers('kiez', [[-205, -34], [-205, -92]], 14, 6);
  ville.fans('kiez', gap0, gap1, -1, 12);
  ville.fans('hafen', sAt(-150, 322), sAt(-330, 322), -1, 12, { cloth: 0xff8a1f, hair: 0xf6cf3a });

  // --- Arbres : promenade, place, quais, rues
  if (!inp.fest) for (let x = -30; x < 40; x += 9) ville.tree(x, -25, 0.95);
  for (let x = 98; x < 116; x += 8) ville.tree(x, -32, 0.95);
  for (const x of [19, 59]) for (let z = 22; z < 58; z += 9) ville.tree(x, z + 4, 0.9);
  for (let x = -14; x < 166; x += 10) ville.tree(x, 376 + (x % 3), 1.1);
  for (let x = -8; x < 166; x += 12) ville.tree(x, 408, 1);
  for (let x = 104; x < 168; x += 10) ville.tree(x, 342, 0.9);
  for (const x of [-216, -194]) for (let z = -36; z > -96; z -= 10) ville.tree(x, z, 0.9);
  for (let i = 0; i < 14; i++) ville.tree(-205 + Math.cos(i * 0.45) * 27, -122 + Math.sin(i * 0.45) * 33, 1.15);
  for (const [s0, s1, side] of [[sAt(98, 322), sAt(-12, 320), 1], [sAt(-300, -11), sAt(-226, -7), 1], [sAt(-180, -18), sAt(-80, -2), 1], [sAt(-35, 320), sAt(-110, 320), 1], [sAt(145, 150), sAt(128, 242), 1], [sAt(145, 150), sAt(128, 242), -1]] as const) for (let s = s0 + 14; s < s1; s += 24) {
    const [x, z] = ville.at(s, side * (W + 2.7));
    ville.tree(x, z, 0.72);
  }
  yield;

  // =====================================================================================
  // Assemblage
  // =====================================================================================
  yield* ville.buildGround([inp.deck.s0 - 0.6, inp.deck.s0 + inp.deck.length + 0.6]);
  const town = ville.blocks.build('hamburgTown');
  skin.mergeInto(town);
  town.userData.bankAware = true;
  town.castShadow = true;
  town.receiveShadow = true;
  track.decor.add(town);
  yield;
  splitIntoSectors(town, 400);

  const mat = track.materials.structure;
  const propsGeo = kit.build();
  yield;
  dropUndersides(propsGeo, (x, z) => (ville.wet(x, z) ? Y : G), 0.4);
  yield;
  const staticMesh = new THREE.Mesh(propsGeo, mat);
  staticMesh.name = 'hamburg-decor';
  const neonMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const neonMesh = new THREE.Mesh(neon.build(), neonMaterial);
  neonMesh.name = 'neon';
  const tint = new THREE.Color();
  const trees = makeInstanced(
    'hamburgTrees',
    treeRound({ trunk: 0x6a4f38, light: 0x8cc452, mid: 0x6fae48, dark: 0x528c3e }),
    mat,
    ville.trees.map((t) => ({ x: t.x, y: G, z: t.z, rotY: rand() * PI * 2, sx: t.s, sy: t.s * (0.95 + rand() * 0.25), sz: t.s, color: tint.setScalar(0.88 + rand() * 0.12).getHex() })),
    true,
  );
  track.decor.add(staticMesh, neonMesh, deckRoot, carriers, containers, trees, elbphi.object);
  yield;

  let people = 0;
  const zones: ReadonlyArray<readonly [CrowdZone, number, number, number]> = [['kai', 40, 0, 230], ['speicher', 140, 215, 190], ['markt', 50, 350, 220], ['hafen', -240, 330, 220], ['kiez', -220, -15, 290]];
  for (const [zone, x, z, far] of zones) {
    const crowd = ville.crowds[zone];
    people += crowd.count;
    const c = crowd.build(`passants:${zone}`);
    track.decor.add(cullBeyond(c.mesh, x, z, far));
    track.addUpdater((_dt, time) => c.update(time));
  }
  yield;
  const horizon = ville.skyline();
  yield;
  if (horizon) track.decor.add(horizon);

  return {
    deckPivot,
    carriers,
    neonMaterial,
    elbphilharmonie: elbphi.object,
    elbphiPosition: elbphiPos,
    michelPosition: michelPos,
    rathausPosition: altstadt.rathaus,
    fest,
    skyline: horizon,
    altstadtFootprints: altstadt.footprints,
    ville,
    details,
    stats: {
      staticTriangles: triCountOf(propsGeo),
      containers: nCont,
      houses: ville.maisons.length,
      blocks,
      elbphiTriangles: elbphi.trianglesHigh,
      altstadtHouses: ville.maisons.filter((m) => m.cell.startsWith('kauf')).length,
      trees: ville.trees.length,
      people,
    },
  };
}

/** Matériau partagé à vertex colors : une géométrie instanciée sans couleurs serait noire. */
function whiteVertexColors(geo: THREE.BufferGeometry): void {
  const n = geo.getAttribute('position').count;
  geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
}

/** Retire la face −Y d'une `BoxGeometry` (groupes Three : +x, −x, +y, −y, +z, −z ; 6 indices chacun). */
function dropBottomFace(geo: THREE.BufferGeometry): void {
  const idx = geo.index;
  if (!idx) return;
  const src = idx.array;
  const out: number[] = [];
  for (let i = 0; i < src.length; i++) if (i < 18 || i >= 24) out.push(src[i]);
  geo.setIndex(out);
  geo.clearGroups();
}
