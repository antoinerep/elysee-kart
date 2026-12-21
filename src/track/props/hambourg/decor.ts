/**
 * Décor du circuit de Hambourg (palette : brique, vert-de-gris, bleu acier, verre, conteneurs).
 *
 * Draw calls produits ici (hors terrain/structures/pads du TrackBuilder) :
 *   decor statique (1) · eau (1) · néons/lumières (1) · tablier du pont mobile (1) · cavaliers
 *   (1, instancié) · conteneurs (1, instancié) · blocs urbains (1, instancié) · arbres (1, instancié)
 *   · Elbphilharmonie (LOD : 1 maillage + 1 contour).
 */
import * as THREE from 'three';
import { GeometryBatch, type BuiltTrack } from '../../TrackBuilder';
import { PropKit, inRect, placeY, triCountOf, type Rect } from './kit';
import { buildElbphilharmonie } from './elbphilharmonie';
import { addAlleyHintProps, type AlleyStack } from './shortcut';
import { buildAltstadt } from './altstadt';

/**
 * Elbphilharmonie : sur l'eau du port, en avant-gauche de la ligne droite de départ (≈ 40° de l'axe,
 * dans le champ de la caméra dès la grille et en fin de Reeperbahn), agrandie pour dominer l'horizon.
 */
export const ELBPHI_PLACE = { x: 134, y: -0.4, z: -112, scale: 1.35, ry: 0.12 } as const;
/** Michel (St. Michaelis), au sud de la Reeperbahn : une trouée dans la rangée de façades le dévoile. */
export const MICHEL_POS = { x: -205, z: -118 } as const;

export const HH = {
  brick: 0x8e2f23,
  brickDark: 0x6e241b,
  brickLight: 0xa5452f,
  copper: 0x5fa38f,
  copperDark: 0x4a8574,
  steel: 0x46637a,
  stone: 0xc9bfae,
  stoneDark: 0x9e9584,
  window: 0x2a2630,
  ironGreen: 0x3f7f5f,
  concrete: 0xa7aaa5,
  quay: 0x5d564e,
  water: 0x3d6f8e,
  waterLight: 0x4b82a2,
  white: 0xf4f6f8,
  red: 0xc8102e,
  containers: [0xd8432f, 0x2e6fb7, 0xf08a24, 0x8a9198, 0x3f8f5a, 0xb8b02f, 0x7a2f8f],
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
}

export interface HambourgDecorResult {
  /** Pivot du tablier mobile : `rotation.x = −angle` lève l'extrémité. */
  deckPivot: THREE.Object3D;
  carriers: THREE.InstancedMesh;
  neonMaterial: THREE.MeshBasicMaterial;
  elbphilharmonie: THREE.LOD;
  elbphiPosition: THREE.Vector3;
  michelPosition: THREE.Vector3;
  stats: { staticTriangles: number; containers: number; blocks: number; roofs: number; elbphiTriangles: number; altstadtHouses: number };
  /** Rathaus du « petit centre » (Rathausmarkt, ligne droite de départ). */
  rathausPosition: THREE.Vector3;
  /** Empreintes des bâtiments du petit centre (tests). */
  altstadtFootprints: Array<{ kind: string; x: number; z: number; w: number; d: number; ry: number }>;
}

const UP = new THREE.Vector3(0, 1, 0);

export function buildHambourgDecor(inp: HambourgDecorInput): HambourgDecorResult {
  const { track, rand } = inp;
  const spline = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;
  const R = track.roadHalfWidth;
  const G = spline.groundY;
  const kit = new PropKit(); // décor statique (matériau structure)
  const neon = new PropKit(); // émissif (néons, lumières)

  const inWater = (x: number, z: number, m = 0): boolean => inp.water.some((r) => inRect(r, x, z, m));
  const clear = (x: number, z: number, margin: number): boolean => Math.abs(spline.lateralOf(x, z)) >= W + margin && !inWater(x, z, 1);
  /** Empreinte w × d centrée en (x, z), orientée ry : tous les coins + centre dégagés. */
  const footprintClear = (x: number, z: number, w: number, d: number, ry: number, margin: number): boolean => {
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    for (const [a, b] of [
      [0, 0],
      [-w / 2, -d / 2],
      [w / 2, -d / 2],
      [w / 2, d / 2],
      [-w / 2, d / 2],
    ]) {
      // x local = (cos, 0, −sin), z local = (sin, 0, cos)
      const px = x + a * c + b * s;
      const pz = z - a * s + b * c;
      if (!clear(px, pz, margin)) return false;
    }
    return true;
  };

  const fp = new THREE.Vector3();
  const ft = new THREE.Vector3();
  const fr = new THREE.Vector3();
  const sAt = (x: number, z: number): number => spline.project(fp.set(x, 0, z)).t * L;
  /** Repère au bord de piste : origine à `lat`, +Z local tourné vers la piste. */
  const frameFacing = (s: number, lat: number): { m: THREE.Matrix4; x: number; z: number; ry: number } => {
    spline.frameAt(s, fp, ft, fr);
    const x = fp.x + fr.x * lat;
    const z = fp.z + fr.z * lat;
    const sg = lat >= 0 ? -1 : 1;
    const ry = Math.atan2(fr.x * sg, fr.z * sg);
    return { m: placeY(x, G, z, ry), x, z, ry };
  };

  // ===================================================================== Eau + quais
  const waterBatch = new GeometryBatch();
  {
    const c1 = new THREE.Color(HH.water);
    const c2 = new THREE.Color(HH.waterLight);
    const y = inp.waterY;
    for (const r of inp.water) {
      // Découpage en bandes (reflets alternés) pour un peu de relief toon.
      const big = r.x1 - r.x0 > 200 && r.z1 - r.z0 > 200;
      const n = big ? 6 : 1;
      for (let k = 0; k < n; k++) {
        const z0 = r.z0 + ((r.z1 - r.z0) * k) / n;
        const z1 = r.z0 + ((r.z1 - r.z0) * (k + 1)) / n;
        waterBatch.quad(
          new THREE.Vector3(r.x0, y, z0),
          new THREE.Vector3(r.x1, y, z0),
          new THREE.Vector3(r.x1, y, z1),
          new THREE.Vector3(r.x0, y, z1),
          k % 2 === 0 ? c1 : c2,
          UP,
        );
      }
      // Murs de quai (liseré sombre au bord de l'eau)
      const t = 0.8;
      const h = 0.75;
      kit.box((r.x0 + r.x1) / 2, G, r.z0 - t / 2, r.x1 - r.x0 + 2 * t, h, t, HH.quay);
      kit.box((r.x0 + r.x1) / 2, G, r.z1 + t / 2, r.x1 - r.x0 + 2 * t, h, t, HH.quay);
      kit.box(r.x0 - t / 2, G, (r.z0 + r.z1) / 2, t, h, r.z1 - r.z0, HH.quay);
      kit.box(r.x1 + t / 2, G, (r.z0 + r.z1) / 2, t, h, r.z1 - r.z0, HH.quay);
    }
  }
  const waterMesh = new THREE.Mesh(waterBatch.build(), track.materials.terrain);
  waterMesh.name = 'water';
  waterMesh.receiveShadow = true;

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
    kit.box(2 * S, G - 1, 0, 76 * S, top - G + 1, 36 * S, HH.quay, 0, m);
    kit.box(2 * S, top - 0.25, 0, 76 * S + 0.6, 0.3, 36 * S + 0.6, HH.stoneDark, 0, m); // margelle
    for (let k = 0; k < 9; k++) {
      for (const zz of [-18 * S + 0.6, 18 * S - 0.6]) kit.cyl((-34 + k * 8.5) * S, top, zz, 0.22, 1.1, 0x333333, m, 6);
    }
    // Passerelle (côté est, vers la rive à z = −48)
    const shoreZ = inp.water.reduce((z, r) => (inRect(r, elbphiPos.x, elbphiPos.z) ? r.z1 : z), -48);
    const px = elbphiPos.x + 30 * S;
    const pz0 = elbphiPos.z + 18 * S - 1;
    kit.box(px, G, (pz0 + shoreZ + 1) / 2, 9, top - G, shoreZ + 1 - pz0, HH.stoneDark);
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

  // ===================================================================== Speicherstadt
  const warehouse = (m: THREE.Matrix4, len: number, depth: number, h: number, variant: number): void => {
    const body = variant % 3 === 0 ? HH.brickDark : variant % 3 === 1 ? HH.brick : HH.brickLight;
    kit.box(0, 0, 0, len, h, depth, body, 0, m);
    kit.box(0, 0, 0, len + 0.3, 2.4, depth + 0.3, HH.brickDark, 0, m); // socle
    kit.box(0, h, 0, len + 0.4, 0.5, depth + 0.4, HH.stoneDark, 0, m); // corniche
    // Bandes de fenêtres + pilastres sur les deux façades longues
    const floors = Math.max(3, Math.floor((h - 3) / 3.2));
    for (const side of [-1, 1]) {
      const zf = side * (depth / 2 + 0.05);
      for (let f = 0; f < floors; f++) kit.face(0, 3.2 + f * 3.2, zf + side * 0.02, len - 1.6, 1.3, HH.window, side > 0 ? 0 : Math.PI, m);
      const nP = Math.max(3, Math.round(len / 4.5));
      for (let k = 0; k <= nP; k++) kit.box(-len / 2 + 0.4 + ((len - 0.8) * k) / nP, 2.4, zf + side * 0.06, 0.7, h - 2.4, 0.14, body, 0, m);
    }
    // Toit cuivre vert-de-gris + pignons néogothiques à redans côté piste + tourelles
    kit.gable(m, 0, h + 0.5, 0, depth, 4.2, len, HH.copper, Math.PI / 2);
    const gables = len > 22 ? [-len / 4, len / 4] : [0];
    for (const gx of gables) {
      kit.box(gx, h + 0.5, depth / 2 - 0.6, 6, 2.2, 1.2, body, 0, m);
      kit.box(gx, h + 2.7, depth / 2 - 0.6, 3.8, 1.8, 1.2, body, 0, m);
      kit.box(gx, h + 4.5, depth / 2 - 0.6, 1.6, 1.6, 1.2, body, 0, m);
    }
    for (const tx of [-len / 2 + 0.8, len / 2 - 0.8]) {
      kit.cyl(tx, h, depth / 2 - 0.8, 0.8, 3.2, body, m, 6);
      kit.cone(tx, h + 3.2, depth / 2 - 0.8, 1.1, 3.4, HH.copper, m);
    }
  };
  let warehouses = 0;
  {
    // Rangées le long de la piste (cap +Z puis S)
    const s0 = sAt(150, 45);
    const s1 = sAt(140, 300);
    for (const side of [-1, 1]) {
      for (let s = s0; s < s1; s += 31) {
        const depth = 14;
        const len = 26;
        const lat = side * (W + 4 + depth / 2);
        const f = frameFacing(s, lat);
        if (!footprintClear(f.x, f.z, len, depth, f.ry, 2.5)) continue;
        warehouse(f.m, len, depth, 15 + Math.floor(rand() * 3) * 2, warehouses++);
      }
    }
    // Rives des canaux (façades sur l'eau)
    for (const [zc, ry] of [
      [93, Math.PI],
      [127, 0],
      [251, Math.PI],
      [282, 0],
    ] as const) {
      for (let x = 190; x < 380; x += 29) {
        if (!footprintClear(x, zc, 26, 14, ry, 3)) continue;
        warehouse(placeY(x, G, zc, ry), 26, 14, 16 + Math.floor(rand() * 3) * 2, warehouses++);
      }
    }
    // Rangée intérieure face aux canaux
    for (let z = 130; z < 250; z += 30) {
      if (!footprintClear(80, z, 26, 14, Math.PI / 2, 3)) continue;
      warehouse(placeY(80, G, z, Math.PI / 2), 26, 14, 17, warehouses++);
    }
    // Passerelles de fer vertes sur les canaux (côté est)
    for (const r of [inp.water[3], inp.water[4]]) {
      if (!r) continue;
      for (const x of [230, 320]) {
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
      kit.box(fp.x, -1.2, fp.z, 2 * W + 1.5, 1.15, 14, 0x55504a, Math.atan2(ft.x, ft.z));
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
    const db = new PropKit();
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
    kit.box(cx, inp.waterY - 0.3, pz, x1 - x0 + 20, 1.2, 9, 0x6c7a72);
    for (let x = x0; x <= x1; x += 30) {
      kit.beam(new THREE.Vector3(x, 0.2, 425), new THREE.Vector3(x, -0.2, pz - 4.5), 2.2, 0x55606a);
      kit.box(x, inp.waterY + 0.9, pz, 10, 3, 6, HH.stone);
      kit.gable(new THREE.Matrix4(), x, inp.waterY + 3.9, pz, 6.4, 1.8, 10.4, HH.copper, Math.PI / 2);
    }
    // Ferries (Hafenfähren) + porte-conteneurs au loin
    for (const [fx, fz] of [
      [10, 470],
      [75, 476],
    ] as const) {
      kit.box(fx, inp.waterY - 0.5, fz, 18, 2, 5, HH.white);
      kit.box(fx, inp.waterY + 1.5, fz, 16, 0.6, 5.2, 0x2f7d4f);
      kit.box(fx + 1, inp.waterY + 2.1, fz, 10, 2.2, 4, HH.white);
      kit.box(fx + 1, inp.waterY + 4.3, fz, 10.6, 0.3, 4.6, 0x2f7d4f);
    }
    {
      const sx = -260;
      const sz = 560;
      kit.box(sx, inp.waterY - 2, sz, 190, 9, 30, 0x24364d);
      kit.box(sx - 80, inp.waterY + 7, sz, 14, 18, 24, HH.white);
      for (let k = 0; k < 10; k++) {
        const col = HH.containers[k % HH.containers.length];
        kit.box(sx - 60 + k * 15, inp.waterY + 7, sz, 13, 5 + (k % 3) * 2.6, 26, col);
      }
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
    kit.box(0, G, 0, 2 * (al.half + 0.4), al.origin.y - 0.03 - G, al.length, 0x4f5560, 0, m);
    for (const sx of [-1, 1]) kit.box(sx * (al.half + 0.1), al.origin.y - 0.03, 0, 0.18, 0.02, al.length, 0xffd21f, 0, m);
    for (let z = -al.length / 2 + 6; z < al.length / 2; z += 12) kit.box(0, al.origin.y - 0.03, z, 0.6, 0.02, 3, HH.white, 0, m);
  }

  // Conteneurs (InstancedMesh, couleur par instance)
  const MAX_CONTAINERS = 1100;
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
    // Parc à conteneurs (lattice avec allées)
    for (let ix = 0; ix < 46; ix++) {
      for (let iz = 0; iz < 76; iz++) {
        if (ix % 4 === 3 || iz % 5 === 4) continue;
        const x = -392 + ix * 6.4;
        const z = 228 + iz * 2.6;
        if (z > 420) continue;
        if (rand() < 0.12) continue;
        if (!clear(x, z, 5)) continue;
        const du = (x - al.origin.x) * al.dir.x + (z - al.origin.z) * al.dir.z;
        const dv = (x - al.origin.x) * al.right.x + (z - al.origin.z) * al.right.z;
        if (du > -4 && du < al.length + 4 && Math.abs(dv) < 7.5) continue;
        addStack(x, terrainY(spline, x, z), z, Math.PI / 2, 1 + Math.floor(rand() * 4));
      }
    }
  }
  containers.count = nCont;
  containers.instanceMatrix.needsUpdate = true;
  if (containers.instanceColor) containers.instanceColor.needsUpdate = true;
  containers.computeBoundingSphere();

  // Cavaliers (straddle carriers) — instances animées par la piste
  const carrierGeo = (() => {
    const ck = new PropKit();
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
        kit.cyl(top.x, G, top.z, 1.1, top.y - G, HH.concrete);
      }
      kit.beam(P(s, -8, -2.2), P(s, 8, -2.2), 1.4, HH.concrete);
      void y;
    }
    // Pylônes en A + haubans en éventail
    const pylonCol = 0x6f8a7a;
    const cableCol = 0xdfe6e3;
    for (const z of [205, 86]) {
      const s = sAt(-415, z);
      const deckY = elevated(s);
      const apexH = deckY + 34;
      const base = 22;
      const apex = P(s, 0, 34);
      for (const side of [-1, 1]) {
        const foot = P(s, side * base, 0).setY(G);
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

  // ===================================================================== Reeperbahn
  {
    const s0 = sAt(-372, -15);
    const s1 = sAt(-75, -2);
    const facade = [0x5b4a6b, 0x7a5c48, 0x4b5d6b, 0x8e2f23, 0x6b6b5b, 0x3f4a5a, 0x7a3b4f];
    let k = 0;
    for (const side of [-1, 1]) {
      let s = s0;
      while (s < s1) {
        const len = 13 + rand() * 6;
        const depth = 12;
        const h = 10 + Math.floor(rand() * 4) * 2.4;
        const lat = side * (W + 3 + depth / 2);
        const f = frameFacing(s + len / 2, lat);
        s += len + 1.2;
        if (!footprintClear(f.x, f.z, len, depth, f.ry, 2)) continue;
        if (f.z < -5 && Math.abs(f.x - MICHEL_POS.x) < 20) continue; // trouée sur le Michel
        const col = facade[k++ % facade.length];
        kit.box(0, 0, 0, len, h - G, depth, col, 0, f.m);
        kit.box(0, h - G, 0, len + 0.4, 0.6, depth + 0.4, 0x2b2730, 0, f.m);
        // Fenêtres éclairées (chaudes)
        const floors = Math.floor((h - 3) / 3);
        for (let fl = 0; fl < floors; fl++) {
          for (let wx = -len / 2 + 1.8; wx < len / 2 - 1; wx += 2.8) {
            if (rand() < 0.45) neon.face(wx, -G + 3.4 + fl * 3, depth / 2 + 0.04, 1.2, 1.4, 0xffd27a, 0, f.m);
          }
        }
        // Enseignes néon génériques (sans texte)
        const nc = HH.neon[Math.floor(rand() * HH.neon.length)];
        const nc2 = HH.neon[Math.floor(rand() * HH.neon.length)];
        const kind = Math.floor(rand() * 4);
        const sy = -G + 1.2;
        const z = depth / 2 + 0.1;
        if (kind === 0) {
          neon.prim('ring', -len / 4, sy + 2.6, z, 1.4, 1.4, 1.4, nc, 0, f.m);
          neon.prim('ring', -len / 4, sy + 2.6, z, 0.8, 0.8, 0.8, nc2, 0, f.m);
          neon.box(len / 6, sy + 1.6, z, len / 3, 0.25, 0.1, nc2, 0, f.m);
        } else if (kind === 1) {
          const w = len * 0.6;
          neon.box(0, sy + 1.4, z, w, 0.22, 0.1, nc, 0, f.m);
          neon.box(0, sy + 3.6, z, w, 0.22, 0.1, nc, 0, f.m);
          neon.box(-w / 2, sy + 1.4, z, 0.22, 2.4, 0.1, nc, 0, f.m);
          neon.box(w / 2, sy + 1.4, z, 0.22, 2.4, 0.1, nc, 0, f.m);
          for (let b = 0; b < 5; b++) neon.box(-w / 2 + 1 + b * ((w - 2) / 4), sy + 1.9, z, 0.5, 0.5 + ((b * 7) % 4) * 0.35, 0.1, nc2, 0, f.m);
        } else if (kind === 2) {
          // Enseigne « drapeau » perpendiculaire à la façade
          neon.box(len / 2 - 1.5, sy + 1.5, z + 0.7, 0.3, 5, 1.4, nc, 0, f.m);
          neon.box(len / 2 - 1.5, sy + 1.2, z + 0.7, 0.4, 0.25, 1.6, nc2, 0, f.m);
          neon.prim('cone4', -len / 5, sy + 3, z, 1.3, 0.2, 1.3, nc2, 0, f.m, Math.PI / 2);
        } else {
          for (let b = 0; b < 4; b++) neon.prim('box', -len / 3 + b * 1.6, sy + 1.9 + (b % 2) * 0.8, z, 1.0, 1.0, 0.1, b % 2 === 0 ? nc : nc2, 0, f.m, 0, Math.PI / 4);
          neon.prim('ring', len / 4, sy + 2.8, z, 1.1, 1.1, 1.1, nc, 0, f.m);
        }
        // Auvent
        kit.box(0, -G + 3.6, depth / 2 + 0.9, len * 0.8, 0.25, 1.8, 0x262229, 0, f.m);
      }
    }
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

  // ===================================================================== Petit centre (Altstadt + Rathausmarkt)
  const altstadt = buildAltstadt({ track, kit, rand });
  const inZone = (x: number, z: number, w: number, d: number): boolean =>
    altstadt.zones.some((r) => x + w / 2 > r.x0 && x - w / 2 < r.x1 && z + d / 2 > r.z0 && z - d / 2 < r.z1);

  // ===================================================================== Blocs urbains (instanciés)
  // v2 : palette hanséatique (brique, clinker, enduit blanc), bandeaux de fenêtres intégrés à la géométrie,
  // toits en croupe (cuivre vert-de-gris, ardoise, tuile) en InstancedMesh ; HafenCity (bord du port) en
  // volumes clairs à toit plat ; la couronne lointaine reste en silhouettes simples (boîtes).
  const MAX_BLOCKS = 200;
  const blocks = new THREE.InstancedMesh(buildBlockGeometry(), track.materials.structure, MAX_BLOCKS);
  blocks.name = 'city-blocks';
  blocks.castShadow = true;
  blocks.receiveShadow = true;
  const roofs = new THREE.InstancedMesh(buildHipRoofGeometry(), track.materials.structure, MAX_BLOCKS);
  roofs.name = 'city-roofs';
  roofs.castShadow = true;
  const MAX_SKYLINE = 90;
  const skylineGeo = new THREE.BoxGeometry(1, 1, 1);
  skylineGeo.translate(0, 0.5, 0);
  dropBottomFace(skylineGeo);
  whiteVertexColors(skylineGeo);
  const skyline = new THREE.InstancedMesh(skylineGeo, track.materials.structure, MAX_SKYLINE);
  skyline.name = 'city-skyline';
  let nBlocks = 0;
  let nRoofs = 0;
  let nSkyline = 0;
  {
    const obj = new THREE.Object3D();
    const col = new THREE.Color();
    const brick = [0x8e2f23, 0xa5452f, 0x6e241b, 0x7a3326, 0x96402c];
    const plaster = [0xebe7de, 0xddd0b4, 0xcfd5d0];
    const modern = [0xdfe4e8, 0xbac6ce, 0x9fb0bb, 0xeef0f1];
    const roofCols = [HH.copper, HH.copperDark, HH.copper, 0x4b4f5a, 0x9b3d2b, 0x5a4038];
    const skyCols = [0x8e2f23, 0xa5452f, 0x6e241b, 0xd9d4c7, 0xb9c4cc, 0x9aa7b0, 0x7a3326];
    const avoid = [
      { x: michelPos.x, z: michelPos.z - 8, r: 34 },
      { x: elbphiPos.x, z: elbphiPos.z, r: 70 },
    ];
    const put = (mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry: number, c: number): void => {
      obj.position.set(x, y, z);
      obj.rotation.set(0, ry, 0);
      obj.scale.set(sx, sy, sz);
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
      mesh.setColorAt(i, col.setHex(c));
    };
    // Intérieur de la boucle (Altstadt / Neustadt) et quartiers autour
    for (let x = -360; x <= 260; x += 24) {
      for (let z = -200; z <= 300; z += 24) {
        const jx = x + (rand() - 0.5) * 6;
        const jz = z + (rand() - 0.5) * 6;
        const w = 12 + rand() * 8;
        const d = 12 + rand() * 8;
        const h = 8 + rand() * 18;
        const pick = rand();
        if (avoid.some((a) => Math.hypot(a.x - jx, a.z - jz) < a.r)) continue;
        if (jx < -100 && jz > 215) continue; // parc à conteneurs
        if (inZone(jx, jz, w, d)) continue; // petit centre
        if (!footprintClear(jx, jz, w, d, 0, 16)) continue;
        if (rand() < 0.25 || nBlocks >= MAX_BLOCKS) continue;
        // Quai de l'Elbphilharmonie (entre la ligne droite et le port) : dégagé, la vue file sur le bâtiment.
        if (jz < -8 && jx > 30) continue;
        // Perspective dégagée de la Reeperbahn vers le Michel (rue dans l'axe du clocher).
        if (Math.abs(jx - michelPos.x) < 14 + w / 2 && jz < -8 && jz > michelPos.z) continue;
        const hafenCity = jz < -30 && jx > -60;
        if (hafenCity) {
          put(blocks, nBlocks++, jx, G, jz, w, h, d, 0, modern[Math.floor(pick * modern.length)]);
          continue;
        }
        const c = pick < 0.68 ? brick[Math.floor((pick / 0.68) * brick.length)] : plaster[Math.floor(((pick - 0.68) / 0.32) * plaster.length)];
        put(blocks, nBlocks++, jx, G, jz, w, h, d, 0, c);
        // Toit en croupe, faîtage selon le grand côté
        const rh = Math.min(w, d) * 0.42;
        const along = d >= w;
        put(roofs, nRoofs++, jx, G + h, jz, (along ? w : d) + 0.6, rh, (along ? d : w) + 0.6, along ? 0 : Math.PI / 2, roofCols[Math.floor(rand() * roofCols.length)]);
      }
    }
    // Couronne lointaine (silhouette de la ville au nord/ouest/est)
    for (let i = 0; i < 90 && nSkyline < MAX_SKYLINE; i++) {
      const a = (i / 90) * Math.PI * 2;
      const r = 640 + rand() * 160;
      const x = -130 + Math.cos(a) * r;
      const z = 150 + Math.sin(a) * r;
      const w = 24 + rand() * 30;
      const d = 20 + rand() * 24;
      const h = 18 + rand() * 50;
      const c = skyCols[Math.floor(rand() * skyCols.length)];
      if (inWater(x, z, 30)) continue;
      put(skyline, nSkyline++, x, G, z, w, h, d, 0, c);
    }
  }
  for (const [mesh, n] of [
    [blocks, nBlocks],
    [roofs, nRoofs],
    [skyline, nSkyline],
  ] as const) {
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }

  // ===================================================================== Arbres (tilleuls ronds, instanciés)
  const treeGeo = (() => {
    const tb = new GeometryBatch();
    const id = new THREE.Matrix4();
    const trunk = new THREE.CylinderGeometry(0.25, 0.35, 2.4, 5);
    const crown = new THREE.IcosahedronGeometry(2.2, 0);
    tb.add(trunk, id.makeTranslation(0, 1.2, 0), 0x6b4a2f);
    tb.add(crown, id.makeTranslation(0, 4, 0), 0x4f8f45);
    trunk.dispose();
    crown.dispose();
    return tb.build();
  })();
  const MAX_TREES = 90;
  const trees = new THREE.InstancedMesh(treeGeo, track.materials.structure, MAX_TREES);
  trees.name = 'trees';
  let nTrees = 0;
  {
    const obj = new THREE.Object3D();
    const spots: Array<[number, number, number]> = [];
    // Parvis du Michel
    for (let i = 0; i < 18; i++) spots.push([michelPos.x + (rand() - 0.5) * 70, michelPos.z + 30 + rand() * 18, 1]);
    // Promenade des Landungsbrücken et parcs intérieurs
    for (let x = -40; x < 110; x += 9) spots.push([x, 350, 0.9]);
    for (let i = 0; i < 60; i++) {
      const x = -250 + rand() * 330;
      const z = 60 + rand() * 150;
      if (!inZone(x, z, 6, 6)) spots.push([x, z, 1.1]);
    }
    spots.push(...altstadt.treeSpots);
    for (const [x, z, sc] of spots) {
      if (nTrees >= MAX_TREES) break;
      if (!clear(x, z, 4)) continue;
      const s = sc * (0.8 + rand() * 0.5);
      obj.position.set(x, terrainY(spline, x, z), z);
      obj.rotation.set(0, rand() * Math.PI * 2, 0);
      obj.scale.set(s, s, s);
      obj.updateMatrix();
      trees.setMatrixAt(nTrees++, obj.matrix);
    }
  }
  trees.count = nTrees;
  trees.instanceMatrix.needsUpdate = true;
  trees.computeBoundingSphere();

  // ===================================================================== Assemblage
  const staticMesh = new THREE.Mesh(kit.build(), track.materials.structure);
  staticMesh.name = 'hamburg-decor';
  staticMesh.castShadow = true;
  staticMesh.receiveShadow = true;
  const neonMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const neonMesh = new THREE.Mesh(neon.build(), neonMaterial);
  neonMesh.name = 'neon';
  track.decor.add(staticMesh, waterMesh, neonMesh, deckRoot, carriers, containers, blocks, roofs, skyline, trees, elbphi.object);

  return {
    deckPivot,
    carriers,
    neonMaterial,
    elbphilharmonie: elbphi.object,
    elbphiPosition: elbphiPos,
    michelPosition: michelPos,
    rathausPosition: altstadt.rathaus,
    altstadtFootprints: altstadt.footprints,
    stats: {
      staticTriangles: triCountOf(staticMesh.geometry),
      containers: nCont,
      blocks: nBlocks + nSkyline,
      roofs: nRoofs,
      elbphiTriangles: elbphi.trianglesHigh,
      altstadtHouses: altstadt.houses,
    },
  };
}

/** Hauteur du terrain visuel (piste, talus ou sol). */
function terrainY(spline: BuiltTrack['spline'], x: number, z: number): number {
  return spline.terrainHeight(x, z);
}

/** Matériau partagé à vertex colors : une géométrie instanciée sans couleurs serait noire. */
function whiteVertexColors(geo: THREE.BufferGeometry): void {
  const n = geo.getAttribute('position').count;
  geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
}

/**
 * Bloc urbain unitaire (base à y = 0, 1 × 1 × 1, sans face inférieure) avec 3 bandeaux de fenêtres sombres
 * sur chaque face (couleurs de sommet ; la couleur d'instance les teinte). 34 triangles.
 */
function buildBlockGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const white = new THREE.Color(0xffffff);
  const dark = new THREE.Color(0x3a3640);
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  b.quad(V(-0.5, 1, -0.5), V(0.5, 1, -0.5), V(0.5, 1, 0.5), V(-0.5, 1, 0.5), white, UP);
  // 4 faces : normale n, axe horizontal t (n × Y)
  for (const [nx, nz] of [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ] as const) {
    const n = V(nx, 0, nz);
    const tx = -nz;
    const tz = nx;
    const P = (a: number, y: number, off: number): THREE.Vector3 => V(nx * (0.5 + off) + tx * a, y, nz * (0.5 + off) + tz * a);
    b.quad(P(-0.5, 0, 0), P(0.5, 0, 0), P(0.5, 1, 0), P(-0.5, 1, 0), white, n);
    for (const y of [0.3, 0.53, 0.76]) b.quad(P(-0.42, y, 0.004), P(0.42, y, 0.004), P(0.42, y + 0.1, 0.004), P(-0.42, y + 0.1, 0.004), dark, n);
  }
  return b.build();
}

/** Toit en croupe unitaire (base 1 × 1 à y = 0, faîtage de hauteur 1 selon z local). 6 triangles. */
function buildHipRoofGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const c = new THREE.Color(0xffffff);
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  const a0 = V(-0.5, 0, -0.5);
  const a1 = V(0.5, 0, -0.5);
  const a2 = V(0.5, 0, 0.5);
  const a3 = V(-0.5, 0, 0.5);
  const r0 = V(0, 1, -0.22);
  const r1 = V(0, 1, 0.22);
  b.quad(a1, a2, r1, r0, c, V(1, 1, 0));
  b.quad(a3, a0, r0, r1, c, V(-1, 1, 0));
  b.tri(a0, a1, r0, c, V(0, 1, -1));
  b.tri(a2, a3, r1, c, V(0, 1, 1));
  return b.build();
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
