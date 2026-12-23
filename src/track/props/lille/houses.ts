/**
 * Lille v2 — bâti flamand le long du tracé, fusionné en UN maillage (vertex colors, 1 draw call).
 *
 * Chaque quartier a son vocabulaire (docs/research-cities-3.md §C, RESEARCH.md §3.4) :
 *  - `grandplace` : hautes maisons de brique rouge-orangé à bandeaux et encadrements de pierre blanche,
 *    pignons à redents ou baroques « en cloche » (volutes), rez-de-chaussée commerçants à stores rayés ;
 *  - `rang` : façade uniforme répétée (type Rang du Beauregard, place du Théâtre) — gouttereau sur rue,
 *    pilastres de pierre, arcades en plein cintre au rez-de-chaussée, grande lucarne à volutes ;
 *  - `vieux` : Vieux-Lille — maisons étroites enduites de teintes pastel (ou brique), menuiseries
 *    blanches, devantures de boutiques sombres (vert, bleu nuit, bordeaux) à bandeau doré ;
 *  - `brique` : maisons de ville en brique (bow-window à l'étage, linteaux blancs, frise de brique claire).
 *
 * Silhouettes vraies (contours polygonaux extrudés) au lieu de boîtes empilées : ≈ 150 tri/maison.
 */
import * as THREE from 'three';
import { GeometryBatch, mulberry32, type TrackSpline } from '../../TrackBuilder';
import { LILLE } from './kit';
import { FacadeWriter, facadeOutline, gableHalf, type GableKind, type Pt } from './facade';
import { excluded, type Exclusion } from './city';

export type QuarterStyle = 'grandplace' | 'rang' | 'vieux' | 'brique';

export interface HouseZone {
  /** Abscisses curvilignes normalisées [t0, t1] (t1 < t0 ⇒ passe par la ligne). */
  t0: number;
  t1: number;
  /** Côtés : -1 gauche, +1 droite. */
  sides: number[];
  /** Hauteur min/max à la corniche (m). */
  hMin: number;
  hMax: number;
  /** Espace entre maisons (m). */
  gap: number;
  style: QuarterStyle;
  /** Recul de la façade derrière l'alignement habituel (m) : trottoir large, arbres, terrasses. */
  setback?: number;
}

/** Couleurs du bâti (brique rouge-orangé, pierre blanche, badigeons du Vieux-Lille). */
export const HOUSE_COLORS = {
  bricks: [0xb24a32, 0xa8432c, 0xbd5a3a, 0x9c3b28, 0xc2633f],
  stone: 0xf0ead8,
  stoneWarm: 0xe4d8bf,
  pastels: [0xe9c46a, 0xe8b4a8, 0xa9c4d4, 0xbccb9c, 0xf1e3c2, 0xd9957a, 0xcfb8d6],
  shopfronts: [0x2f5d50, 0x283a5c, 0x6b2737, 0x24272d, 0x4d6b3c],
  awnings: [0xc0392b, 0x2f6b45, 0x283a5c, 0xd4a93a],
  glass: 0x2e3946,
  shopGlass: 0x4a6272,
  slate: [0x4a4f57, 0x545a63, 0x3f444c],
  tile: 0x6a4b40,
  door: 0x5a3524,
  lightBrick: 0xd8935e,
  white: 0xf7f3ea,
} as const;

const UP = new THREE.Vector3(0, 1, 0);
const DEPTH = 9;
/** Profondeur sous le sol (talus, dénivelés). */
const BASE = -1.6;

interface HouseSpec {
  style: QuarterStyle;
  w: number;
  h: number;
  rand: () => number;
  /** Rez-de-chaussée commerçant. */
  shop: boolean;
  /** Rangée en retrait, vue d'au moins 15 m : ni croisillons ni harpes d'angle (≈ 60 triangles de moins). */
  plain?: boolean;
}

const pick = <T>(rand: () => number, list: readonly T[]): T => list[Math.floor(rand() * list.length) % list.length];

/** Grille de fenêtres d'une façade : colonnes réparties, étages de 2,9 m au-dessus du rez-de-chaussée. */
function windowGrid(fw: FacadeWriter, w: number, g: number, h: number, frame: number, glass: number, cross: boolean, bands: number | null): void {
  const cols = w < 5.4 ? 2 : w < 7.2 ? 3 : 4;
  const floors = Math.max(1, Math.floor((h - g - 0.5) / 2.9));
  const fh = (h - g - 0.5) / floors;
  const pitch = w / cols;
  const ww = Math.min(1.25, pitch * 0.5);
  for (let f = 0; f < floors; f++) {
    const y0 = g + f * fh;
    if (bands !== null) fw.rect(-w / 2, w / 2, y0 + 0.28, y0 + 0.5, 0.012, bands);
    for (let c = 0; c < cols; c++) {
      const x = -w / 2 + pitch * (c + 0.5);
      fw.window(x, y0 + fh * 0.55, ww, fh * 0.56, 0, frame, glass, cross);
    }
  }
}

/** Rez-de-chaussée : boutique (vitrine, porte, store rayé) ou porte d'entrée + fenêtre. */
function groundFloor(fw: FacadeWriter, s: HouseSpec, g: number, frame: number, shopColor: number): void {
  const { w, rand } = s;
  if (s.shop) {
    fw.rect(-w / 2 + 0.3, w / 2 - 0.3, 0, g - 0.35, 0.03, shopColor);
    fw.rect(-w / 2 + 0.55, w / 2 - 1.6, 0.55, g - 0.95, 0.05, HOUSE_COLORS.shopGlass);
    fw.rect(w / 2 - 1.35, w / 2 - 0.55, 0, g - 0.95, 0.05, HOUSE_COLORS.glass);
    fw.rect(-w / 2 + 0.3, w / 2 - 0.3, g - 0.8, g - 0.5, 0.06, LILLE.gold);
    if (rand() < 0.75) {
      // store banne rayé, incliné vers la rue
      const a = pick(rand, HOUSE_COLORS.awnings);
      const n = 4;
      const x0 = -w / 2 + 0.35;
      const sw = (w - 0.7) / n;
      const yTop = g - 0.45;
      const yLow = g - 1.05;
      const zOut = 0.95;
      for (let k = 0; k < n; k++) {
        const xa = x0 + k * sw;
        const xb = xa + sw;
        const c = k % 2 === 0 ? a : HOUSE_COLORS.white;
        fw.quad([xa, yTop, 0.05], [xb, yTop, 0.05], [xb, yLow, zOut], [xa, yLow, zOut], c, [0, zOut, yTop - yLow]);
        fw.quad([xa, yLow, zOut], [xb, yLow, zOut], [xb, yLow - 0.3, zOut], [xa, yLow - 0.3, zOut], c, [0, 0, 1]);
      }
    }
  } else {
    fw.arch(-w / 2 + 1.3, 0, 1.25, 2.7, 0.03, frame);
    fw.arch(-w / 2 + 1.3, 0, 0.95, 2.5, 0.05, HOUSE_COLORS.door);
    fw.window(w / 2 - 1.6, g * 0.52, Math.min(1.4, w * 0.25), g * 0.42, 0, frame, HOUSE_COLORS.glass, true);
  }
}

/** Corps arrière (flancs + dos, sans façade) : la façade-plaque ferme l'avant. */
function body(fw: FacadeWriter, w: number, top: number, color: number): void {
  fw.box(-w / 2 + 0.02, w / 2 - 0.02, BASE, top, -DEPTH, -0.45, color, 'xXb');
}

function chimney(fw: FacadeWriter, x: number, y: number, z: number, color: number): void {
  fw.box(x - 0.35, x + 0.35, y - 1, y + 1.1, z - 0.35, z + 0.35, color, 'fbxXY');
  fw.box(x - 0.42, x + 0.42, y + 1.1, y + 1.3, z - 0.42, z + 0.42, HOUSE_COLORS.stoneWarm, 'fbxXY');
}

/** Maison à pignon sur rue (redents ou volutes), brique + pierre. */
function gabledHouse(fw: FacadeWriter, s: HouseSpec, kind: GableKind, base: number): void {
  const { w, h, rand } = s;
  const stone = HOUSE_COLORS.stone;
  const gh = kind === 'stepped' ? w * 0.78 : w * 0.72;
  const steps = w < 5.6 ? 3 : 4;
  const outline = facadeOutline(kind, w, BASE, h, gh, steps);
  const volute = kind === 'volute';
  // plaque de façade (épaisseur 0,45 m) : pierre pour les pignons baroques (brique en incrustation)
  fw.poly(outline, 0, volute ? stone : base);
  fw.sides(outline, -0.45, 0, volute ? stone : base, (i) => i === 0);
  body(fw, w, h, base);
  const slate = pick(rand, HOUSE_COLORS.slate);
  fw.roofZ(w - 0.1, h, gh * 0.86, -DEPTH, -0.45, slate, base);
  const g = s.shop ? 3.8 : 3.4;
  if (volute) {
    // brique en incrustation dans le cadre de pierre (pilastres + rives du pignon)
    fw.rect(-w / 2 + 0.38, w / 2 - 0.38, g + 0.25, h - 0.3, 0.012, base);
    fw.poly(facadeOutline('volute', w - 0.9, h - 0.3, h, gh - 0.55), 0.012, base);
    // oculus + fleuron du fronton
    fw.poly(ngon(0, h + gh * 0.42, Math.min(0.55, w * 0.09), 6), 0.024, stone);
    fw.poly(ngon(0, h + gh * 0.42, Math.min(0.42, w * 0.07), 6), 0.03, HOUSE_COLORS.glass);
    fw.poly([[0, h + gh - 0.1], [0.22, h + gh + 0.35], [0, h + gh + 0.85], [-0.22, h + gh + 0.35]], 0.02, LILLE.gold);
    // volutes d'épaule (disques de pierre)
    for (const sx of [-1, 1]) fw.poly(ngon(sx * w * 0.36, h + gh * 0.16, 0.32, 5), 0.03, stone);
  } else {
    // couvertines de pierre blanche sur chaque gradin (parties visibles)
    const half = gableHalf('stepped', w, h, gh, steps);
    for (let i = 1; i + 1 < half.length; i += 2) {
      const [xa, y] = half[i];
      const [xb] = half[i + 1];
      fw.rect(xb, xa, y - 0.22, y + 0.02, 0.012, stone);
      fw.rect(-xa, -xb, y - 0.22, y + 0.02, 0.012, stone);
    }
    const [tx, ty] = half[half.length - 1];
    fw.rect(-tx, tx, ty - 0.22, ty + 0.02, 0.012, stone);
    // baie de pignon
    fw.window(0, h + gh * 0.4, 0.75, Math.min(1.3, gh * 0.3), 0, stone, HOUSE_COLORS.glass, false);
    // chaînes d'angle en pierre (harpes)
    if (!s.plain) for (const sx of [-1, 1]) {
      for (let y = g + 0.4; y < h - 0.6; y += 1.2) fw.rect(sx > 0 ? w / 2 - 0.45 : -w / 2, sx > 0 ? w / 2 : -w / 2 + 0.45, y, y + 0.5, 0.016, stone);
    }
  }
  // bandeaux : soubassement + corniche
  fw.rect(-w / 2, w / 2, g - 0.3, g, 0.02, stone);
  fw.rect(-w / 2, w / 2, h - 0.32, h, 0.02, stone);
  windowGrid(fw, w, g, h - 0.3, stone, HOUSE_COLORS.glass, !s.plain, volute ? null : HOUSE_COLORS.stoneWarm);
  groundFloor(fw, s, g - 0.3, stone, pick(rand, HOUSE_COLORS.shopfronts));
  if (rand() < 0.5) chimney(fw, (rand() - 0.5) * w * 0.3, h + gh * 0.6, -DEPTH * 0.6, base);
}

/** Maison à gouttereau sur rue (toit parallèle à la rue) + lucarne : enduit pastel ou brique. */
function eavesHouse(fw: FacadeWriter, s: HouseSpec, wall: number, trim: number, lucarne: GableKind, rh: number, roof: number): void {
  const { w, h, rand } = s;
  const outline: Pt[] = [
    [-w / 2, BASE],
    [w / 2, BASE],
    [w / 2, h],
    [-w / 2, h],
  ];
  fw.poly(outline, 0, wall);
  fw.sides(outline, -0.45, 0, wall, (i) => i === 0 || i === 2);
  body(fw, w, h, wall);
  // corniche saillante
  fw.box(-w / 2 - 0.05, w / 2 + 0.05, h - 0.35, h, -0.45, 0.32, trim, 'fxXyY');
  fw.roofX(-w / 2, w / 2, h, rh, -DEPTH, 0.32, roof, wall);
  // lucarne au milieu du pan avant
  const lw = Math.min(2.2, w * 0.4);
  const lh = 1.5;
  const zf = -0.35;
  const louter = facadeOutline(lucarne, lw, h - 0.1, h + lh, lucarne === 'pediment' ? 0.7 : 1.3, 3);
  fw.poly(louter, zf, lucarne === 'volute' ? HOUSE_COLORS.stone : wall);
  fw.sides(louter, zf - 1.6, zf, lucarne === 'volute' ? HOUSE_COLORS.stone : wall, (i) => i === 0);
  fw.rect(-lw * 0.28, lw * 0.28, h + 0.15, h + lh - 0.1, zf + 0.02, HOUSE_COLORS.glass);
  const g = s.shop ? 3.8 : 3.4;
  fw.rect(-w / 2, w / 2, g - 0.3, g, 0.02, trim);
  windowGrid(fw, w, g, h - 0.35, trim, HOUSE_COLORS.glass, false, null);
  groundFloor(fw, s, g - 0.3, trim, pick(rand, HOUSE_COLORS.shopfronts));
  if (rand() < 0.6) chimney(fw, w * (rand() < 0.5 ? -0.32 : 0.32), h + rh * 0.8, -DEPTH / 2, wall === trim ? HOUSE_COLORS.bricks[0] : HOUSE_COLORS.bricks[1]);
}

/** Rang (type Beauregard) : module uniforme, pilastres de pierre, arcades au rez-de-chaussée. */
function rangHouse(fw: FacadeWriter, s: HouseSpec): void {
  const { w, h } = s;
  const brick = HOUSE_COLORS.bricks[0];
  const stone = HOUSE_COLORS.stone;
  const outline: Pt[] = [
    [-w / 2, BASE],
    [w / 2, BASE],
    [w / 2, h],
    [-w / 2, h],
  ];
  fw.poly(outline, 0, brick);
  fw.sides(outline, -0.45, 0, brick, (i) => i === 0 || i === 2);
  body(fw, w, h, brick);
  fw.box(-w / 2 - 0.05, w / 2 + 0.05, h - 0.4, h, -0.45, 0.4, stone, 'fxXyY');
  fw.roofX(-w / 2, w / 2, h, 4, -DEPTH, 0.4, HOUSE_COLORS.slate[0], brick);
  // pilastres
  for (const sx of [-1, 1]) fw.rect(sx * (w / 2) - (sx > 0 ? 0.5 : 0), sx * (w / 2) + (sx > 0 ? 0 : 0.5), 0, h - 0.4, 0.015, stone);
  // rez-de-chaussée : soubassement de pierre et 2 arcades
  const g = 4.2;
  fw.rect(-w / 2, w / 2, BASE, g, 0.01, HOUSE_COLORS.stoneWarm);
  for (const x of [-w / 4, w / 4]) {
    fw.arch(x, 0, w * 0.36, g - 0.5, 0.025, stone);
    fw.arch(x, 0, w * 0.3, g - 0.8, 0.04, x < 0 ? HOUSE_COLORS.shopGlass : HOUSE_COLORS.glass);
    fw.poly(ngon(x, g - 0.62, 0.2, 4), 0.05, LILLE.gold);
  }
  fw.rect(-w / 2, w / 2, g, g + 0.3, 0.03, stone);
  // étages : fenêtres à fronton alterné, guirlandes (bandeaux)
  const floors = 2;
  const fh = (h - g - 0.6) / floors;
  for (let f = 0; f < floors; f++) {
    const y0 = g + 0.3 + f * fh;
    fw.rect(-w / 2, w / 2, y0 + 0.2, y0 + 0.38, 0.02, HOUSE_COLORS.stoneWarm);
    for (const x of [-w / 4, w / 4]) {
      fw.window(x, y0 + fh * 0.55, Math.min(1.2, w * 0.17), fh * 0.55, 0, stone, HOUSE_COLORS.glass, true);
      fw.poly(
        [
          [x - 0.9, y0 + fh * 0.87],
          [x + 0.9, y0 + fh * 0.87],
          [x, y0 + fh * 0.87 + (f === 0 ? 0.55 : 0.3)],
        ],
        0.05,
        stone,
      );
    }
  }
  // grande lucarne baroque centrale
  const lw = 2.6;
  const zf = -0.3;
  const louter = facadeOutline('volute', lw, h - 0.1, h + 1.7, 1.6, 3);
  fw.poly(louter, zf, stone);
  fw.sides(louter, zf - 2, zf, stone, (i) => i === 0);
  fw.rect(-0.6, 0.6, h + 0.2, h + 1.5, zf + 0.02, HOUSE_COLORS.glass);
  fw.poly([[0, h + 3.1], [0.18, h + 3.5], [0, h + 3.9], [-0.18, h + 3.5]], zf + 0.02, LILLE.gold);
}

/** Maison de ville en brique : bow-window à l'étage, linteaux blancs, frise de brique claire. */
function briqueHouse(fw: FacadeWriter, s: HouseSpec): void {
  const { w, h, rand } = s;
  // brique rouge surtout, parfois brique sable ou façade chaulée (rues du faubourg)
  const u = rand();
  const brick = u < 0.7 ? pick(rand, HOUSE_COLORS.bricks) : u < 0.85 ? 0xc9a27a : 0xe6dccb;
  const stone = HOUSE_COLORS.stone;
  const kind: GableKind = rand() < 0.45 ? 'stepped' : 'pediment';
  if (kind === 'stepped') {
    gabledHouse(fw, { ...s, shop: rand() < 0.3 }, 'stepped', brick);
  } else {
    eavesHouse(fw, s, brick, stone, 'pediment', 3, HOUSE_COLORS.tile);
  }
  // frise de brique claire sous la corniche + bow-window à l'étage
  fw.rect(-w / 2, w / 2, h - 1.0, h - 0.6, 0.03, HOUSE_COLORS.lightBrick);
  const bw = Math.min(2.6, w * 0.42);
  const bx = w / 2 - bw / 2 - 0.5;
  const y0 = 4.1;
  const y1 = 6.6;
  fw.box(bx - bw / 2, bx + bw / 2, y0, y1, 0, 0.75, brick, 'fxXyY');
  fw.rect(bx - bw / 2 + 0.25, bx + bw / 2 - 0.25, y0 + 0.5, y1 - 0.4, 0.77, HOUSE_COLORS.glass);
  fw.rect(bx - bw / 2, bx + bw / 2, y1 - 0.3, y1, 0.78, stone);
}

/** Polygone régulier (contour) centré en (x, y). */
function ngon(x: number, y: number, r: number, n: number): Pt[] {
  const out: Pt[] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + Math.PI / 2;
    out.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  return out;
}

function buildHouse(fw: FacadeWriter, s: HouseSpec): void {
  const r = s.rand;
  switch (s.style) {
    case 'grandplace': {
      gabledHouse(fw, s, r() < 0.55 ? 'volute' : 'stepped', pick(r, HOUSE_COLORS.bricks));
      break;
    }
    case 'rang':
      rangHouse(fw, s);
      break;
    case 'vieux': {
      const u = r();
      if (u < 0.55) {
        const wall = pick(r, HOUSE_COLORS.pastels);
        eavesHouse(fw, s, wall, HOUSE_COLORS.white, r() < 0.5 ? 'pediment' : 'volute', 3.4, pick(r, HOUSE_COLORS.slate));
      } else if (u < 0.8) {
        gabledHouse(fw, s, 'stepped', pick(r, HOUSE_COLORS.bricks));
      } else {
        gabledHouse(fw, s, 'volute', pick(r, HOUSE_COLORS.bricks));
      }
      break;
    }
    case 'brique':
      briqueHouse(fw, s);
      break;
  }
}

/**
 * Pose les maisons le long de la piste (façade à `W + 1,2` m du centre, tournée vers la route) et
 * les écrit dans `batch`. Rejette les emplacements trop proches d'une autre portion de piste, dans une
 * exclusion ou chevauchant une maison voisine. Retourne le nombre de maisons.
 */
export function addLilleHouses(
  batch: GeometryBatch,
  spline: TrackSpline,
  zones: readonly HouseZone[],
  exclusions: readonly Exclusion[],
  seed: number,
  out?: { styles: Record<QuarterStyle, number> },
  /** Emprise au sol de chaque maison (avant gauche, avant droite, arrière droite, arrière gauche ; vue de la rue) et corniche. */
  onPlaced?: (foot: ReadonlyArray<readonly [number, number]>, top: number) => void,
): number {
  const rand = mulberry32(seed);
  const fw = new FacadeWriter(batch);
  const W = spline.wallHalfWidth;
  const L = spline.length;
  const pnt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  const xAxis = new THREE.Vector3();
  const zAxis = new THREE.Vector3();
  const placed: THREE.Vector3[] = [];
  const m = new THREE.Matrix4();
  let count = 0;
  for (const zone of zones) {
    const s0 = zone.t0 * L;
    const s1 = (zone.t1 < zone.t0 ? zone.t1 + 1 : zone.t1) * L;
    // Rang : hauteur et largeur fixes (façade répétée)
    const rangH = zone.hMin + 0.5 * (zone.hMax - zone.hMin);
    for (const side of zone.sides) {
      let s = s0;
      while (s < s1) {
        const w = zone.style === 'rang' ? 7.2 : zone.style === 'vieux' ? 4.6 + rand() * 2.2 : 5.2 + rand() * 2.6;
        const h = zone.style === 'rang' ? rangH : zone.hMin + rand() * (zone.hMax - zone.hMin);
        const shopRoll = rand();
        const sc = s + w / 2;
        s += w + zone.gap;
        spline.frameAt(sc % L, pnt, tan, right);
        const latC = side * (W + 1.2 + (zone.setback ?? 0) + DEPTH / 2);
        const cx = pnt.x + right.x * latC;
        const cz = pnt.z + right.z * latC;
        if (excluded(exclusions, cx, cz, DEPTH / 2)) continue;
        zAxis.copy(right).multiplyScalar(-side);
        xAxis.crossVectors(UP, zAxis);
        let ok = true;
        for (const [ax, az] of [
          [0, 0],
          [-0.5, 0.5],
          [0.5, 0.5],
          [-0.5, -0.5],
          [0.5, -0.5],
        ]) {
          const qx = cx + xAxis.x * ax * w + zAxis.x * az * DEPTH;
          const qz = cz + xAxis.z * ax * w + zAxis.z * az * DEPTH;
          if (Math.abs(spline.lateralOf(qx, qz)) < W + 0.7) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        let overlap = false;
        for (let i = Math.max(0, placed.length - 40); i < placed.length; i++) {
          const o = placed[i];
          if ((o.x - cx) ** 2 + (o.z - cz) ** 2 < (w * 0.8) ** 2) {
            overlap = true;
            break;
          }
        }
        if (overlap) continue;
        placed.push(new THREE.Vector3(cx, 0, cz));
        onPlaced?.(
          ([[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]] as const).map(
            ([ax, az]) => [cx + xAxis.x * ax * w + zAxis.x * az * DEPTH, cz + xAxis.z * ax * w + zAxis.z * az * DEPTH] as const,
          ),
          h,
        );
        // origine : milieu du pied de façade (z local = vers la route)
        const fx = cx + zAxis.x * (DEPTH / 2);
        const fz = cz + zAxis.z * (DEPTH / 2);
        m.makeBasis(xAxis, UP, zAxis).setPosition(fx, spline.terrainHeight(fx, fz), fz);
        fw.set(m);
        const shop = zone.style === 'grandplace' ? shopRoll < 0.8 : zone.style === 'vieux' ? shopRoll < 0.6 : zone.style === 'rang' ? false : shopRoll < 0.2;
        buildHouse(fw, { style: zone.style, w: w - 0.04, h, rand, shop, plain: (zone.setback ?? 0) > 2 });
        if (out) out.styles[zone.style]++;
        count++;
      }
    }
  }
  return count;
}
