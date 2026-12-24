/**
 * Tête d'un pilote vue de face, commune au portrait de la carte (`driverPortrait`) et au médaillon de la minimap
 * (`minimapPortraits`) : forme du crâne et coiffure projetées depuis celles de la 3D (`headPoint`, `hair.ts`), visage
 * de `facePortrait`, nez, oreilles, lunettes, coiffe. Dessin 2D, hors boucle chaude.
 */
import * as THREE from 'three';
import type { DriverSpec, HairStyle } from '../render/characters/driver';
import { mixHex, type FaceSpec } from '../render/characters/faces';
import { HAIR_SHAPES, hairCoversEars, hairlineAt, hairVolumeAt, strandPath, type HairShape } from '../render/characters/hair';
import { HEAD_CY, HEAD_R, headPoint } from '../render/characters/head';
import { paintFedora, paintHeadband, paintTricorne } from './portraitHat';

const PI = Math.PI;
const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

/** Coupe simple vue de face, en fractions du rayon de la tête (y négatif = vers le haut). */
interface Cut {
  /** Racine des cheveux au milieu du front. */
  front: number;
  /** Bas des tempes. */
  side: number;
  /** Épaisseur autour du crâne, et volume en plus au sommet. */
  grow: number;
  top: number;
  /** Longueur des mèches de côté (absent = cheveux courts). */
  fall?: number;
  /** Touffes arrondies sur le pourtour. */
  lumps?: number;
}
/** Coupes sans forme dans `HAIR_SHAPES` (partagées avec l'Atelier). */
const CUTS: Readonly<Partial<Record<HairStyle, Cut>>> = {
  short: { front: -0.6, side: -0.12, grow: 0.06, top: 0.03 },
  side: { front: -0.56, side: -0.12, grow: 0.07, top: 0.08 },
  swept: { front: -0.68, side: -0.05, grow: 0.12, top: 0.16 },
  sweptFlat: { front: -0.68, side: -0.12, grow: 0.05, top: 0.03 },
  bob: { front: -0.42, side: 0, grow: 0.12, top: 0.04, fall: 0.62 },
  long: { front: -0.48, side: 0, grow: 0.12, top: 0.04, fall: 1.15 },
  tousled: { front: -0.55, side: -0.1, grow: 0.07, top: 0.06, lumps: 5 },
  wavy: { front: -0.58, side: 0, grow: 0.1, top: 0.08, lumps: 8 },
  shaved: { front: -0.62, side: -0.2, grow: 0.01, top: 0 },
  receding: { front: -1, side: -0.05, grow: 0.05, top: -0.04 },
  highForehead: { front: -0.84, side: -0.12, grow: 0.05, top: 0.02 },
  crop: { front: -0.5, side: 0.12, grow: 0.11, top: 0.12 },
  powdered: { front: -0.68, side: -0.1, grow: 0.08, top: 0.06 },
};

/** Tête à peindre : centre du crâne (cx, cy) et rayon `R` (px) ; `bold` épaissit les traits des petits médaillons. */
export interface HeadView {
  g: CanvasRenderingContext2D;
  spec: DriverSpec;
  face: FaceSpec;
  cx: number;
  cy: number;
  R: number;
  bold: number;
}

const _p = new THREE.Vector3();

/** Projette une direction (θ depuis le sommet, φ depuis le front) gonflée de `infl` : [x, y] en pixels. */
function project(v: HeadView, th: number, ph: number, infl: number): [number, number] {
  const s = Math.sin(th);
  headPoint(v.face.shape, s * Math.sin(ph), Math.cos(th), s * Math.cos(ph), _p, infl);
  return [v.cx + (_p.x / HEAD_R) * v.R * 0.97, v.cy - ((_p.y - HEAD_CY) / HEAD_R) * v.R];
}

function ellipse(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, PI * 2);
}

function polygon(g: CanvasRenderingContext2D, pts: readonly (readonly [number, number])[]): void {
  g.beginPath();
  for (const [i, [x, y]] of pts.entries()) if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  g.closePath();
}

/** Contour des cheveux vus de face : pourtour du crâne de gauche à droite, puis implantation de droite à gauche. */
function hairOutline(v: HeadView, h: HairShape): [number, number][] {
  const pts: [number, number][] = [];
  const N = 44;
  for (const s of [-1, 1]) {
    const ph = (s * PI) / 2;
    const end = hairlineAt(h, ph);
    for (let i = 0; i <= N; i++) {
      const th = end * (s < 0 ? 1 - i / N : i / N);
      pts.push(project(v, th, ph, hairVolumeAt(h, th, ph)));
    }
  }
  for (let i = 0; i <= 60; i++) {
    const ph = PI / 2 - (PI * i) / 60;
    const th = hairlineAt(h, ph);
    pts.push(project(v, th, ph, hairVolumeAt(h, th, ph)));
  }
  return pts;
}

/** Couronne de cheveux (dessus du crâne nu) : une touffe de chaque côté, au-dessus des oreilles. */
function sideHair(v: HeadView, h: HairShape, from: number): void {
  const { g, spec, R } = v;
  for (const s of [-1, 1]) {
    const pts: [number, number][] = [];
    const side = (s * PI) / 2;
    const end = hairlineAt(h, side);
    for (let i = 0; i <= 14; i++) {
      const th = from + ((end - from) * i) / 14;
      pts.push(project(v, th, side, hairVolumeAt(h, th, side) * Math.min(1, i / 3)));
    }
    for (let deg = 90; deg >= 54; deg -= 4) {
      const ph = (s * deg * PI) / 180;
      const th = Math.max(from, hairlineAt(h, ph));
      pts.push(project(v, th, ph, hairVolumeAt(h, th, ph)));
    }
    g.fillStyle = hex(spec.hairSide ?? spec.hair);
    polygon(g, pts);
    g.fill();
    g.save();
    g.clip();
    g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      g.globalAlpha = 0.4;
      g.strokeStyle = hex(mixHex(spec.hair, i % 2 ? 0xffffff : 0x000000, 0.4));
      g.lineWidth = 0.03 * R * v.bold;
      const ph = (s * (60 + i * 6) * PI) / 180;
      const th = Math.max(from, hairlineAt(h, ph));
      const [x0, y0] = project(v, th * 0.96, ph, 0.05);
      const [x1, y1] = project(v, from + 0.05, side, 0.05);
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(x0, (y0 + y1) / 2, x1, y1);
      g.stroke();
    }
    g.restore();
  }
}

/** Nattes plaquées : tresses claires et raies sombres, du front vers le sommet. */
function braidLines(v: HeadView, h: HairShape): void {
  const { g, spec, R } = v;
  g.lineCap = 'round';
  for (let deg = -85, i = 0; deg <= 85; deg += 10, i++) {
    const ph = (deg * PI) / 180;
    const end = hairlineAt(h, ph);
    for (const [c, w, dash] of [[mixHex(spec.hair, 0x000000, 0.55), 0.035, false], [mixHex(spec.hair, 0xffffff, 0.3), 0.055, true]] as const) {
      g.globalAlpha = dash ? 0.75 : 0.9;
      g.strokeStyle = hex(c);
      g.lineWidth = w * R * v.bold;
      if (dash) g.setLineDash([0.05 * R, 0.075 * R]);
      g.beginPath();
      for (let j = 0; j <= 8; j++) {
        const th = end * (0.98 - 0.115 * j);
        const [x, y] = project(v, th, ph + (dash ? 0.085 : 0), hairVolumeAt(h, th, ph) * 0.9);
        if (j) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
      g.setLineDash([]);
    }
  }
}

function shapedHair(v: HeadView, h: HairShape): void {
  const { g, spec, cx, cy, R } = v;
  if (h.from) {
    sideHair(v, h, h.from * PI);
    return;
  }
  const hair = spec.hair;
  const out = hairOutline(v, h);
  g.fillStyle = hex(hair);
  if (h.curls) {
    // Boucles sur le pourtour et le long du front.
    const flat = h.curls === 'sides';
    for (let i = 4; i < 86; i += 6) {
      if (flat && Math.abs(i - 45) < 14) continue;
      ellipse(g, cx + (out[i][0] - cx) * 0.95, cy + (out[i][1] - cy) * 0.95, R * 0.16, R * 0.15);
      g.fill();
    }
    for (let i = 100; i < out.length - 10 && !flat; i += 8) {
      ellipse(g, out[i][0], out[i][1] - R * 0.05, R * 0.11, R * 0.1);
      g.fill();
    }
  }
  polygon(g, out);
  g.fill();
  if (h.kick) {
    // Pointes en virgule, tournées vers le haut
    for (const s of [-1, 1]) {
      const ph = (s * PI) / 2;
      const end = hairlineAt(h, ph);
      const [x, y] = project(v, end, ph, hairVolumeAt(h, end, ph));
      g.beginPath();
      g.moveTo(x - s * R * 0.12, y - R * 0.55);
      g.quadraticCurveTo(x - s * R * 0.08, y - R * 0.2, x + s * R * 0.3, y - R * 0.34);
      g.quadraticCurveTo(x + s * R * 0.12, y + R * 0.08, x - s * R * 0.3, y + R * 0.02);
      g.closePath();
      g.fill();
    }
    polygon(g, out);
  }
  g.save();
  g.clip();
  if (spec.hairTop !== undefined) {
    for (const [a, r] of [[0.5, 0.86], [1, 0.74]] as const) {
      g.globalAlpha = a;
      g.fillStyle = hex(spec.hairTop);
      ellipse(g, cx, cy - R * 0.95 * v.face.shape.h, R * r, R * r * 0.62);
      g.fill();
    }
  }
  if (spec.hairSide !== undefined) {
    g.fillStyle = hex(spec.hairSide);
    for (const s of [-1, 1])
      for (const r of [0.62, 0.5, 0.38]) {
        g.globalAlpha = 0.45;
        ellipse(g, cx + s * R * 1.08 * v.face.shape.w, cy - R * 0.12, R * r * 0.62, R * r * 1.25);
        g.fill();
      }
  }
  // Mèches, de la racine vers le sommet.
  g.lineCap = 'round';
  const step = h.fine ? 9 : 12;
  if (h.rows) braidLines(v, h);
  else for (let deg = -84, i = 0; deg <= 84; deg += step, i++) {
    const light = i % 3 === 1;
    g.globalAlpha = h.fine ? 0.22 : light ? 0.3 : 0.4;
    g.strokeStyle = hex(light ? mixHex(hair, 0xffffff, 0.45) : mixHex(hair, 0x000000, 0.4));
    g.lineWidth = (h.fine ? 0.018 : 0.034) * R * v.bold;
    const ph0 = (deg * PI) / 180;
    g.beginPath();
    for (let j = 0; j <= 10; j++) {
      const t = 0.94 - 0.07 * j;
      const ph = Math.max(-1.55, Math.min(1.55, ph0 + (h.sweep ?? 0) * (1 - t) * 1.6 + (h.wave ?? 0) * 3 * Math.sin(j * 1.3 + i)));
      const th = hairlineAt(h, ph0) * t;
      const [x, y] = project(v, th, ph, hairVolumeAt(h, th, ph) * 0.9);
      if (j) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.stroke();
  }
  g.restore();
}

/** Pans lisses devant les épaules (les mêmes qu'en 3D). */
function strands(v: HeadView, length: number): void {
  const { g, spec, cx, cy, R } = v;
  const k = R / HEAD_R;
  for (const s of [-1, 1]) {
    const path = strandPath(length, s, v.face.shape.w);
    const side = (d: number): [number, number][] => path.map(([x, y, , rx]) => [cx + (x + d * rx) * k, cy - y * k]);
    g.fillStyle = hex(spec.hair);
    polygon(g, [...side(-1), ...side(1).reverse()]);
    g.fill();
    for (const [d, c, a] of [[-0.35, 0x000000, 0.35], [0.35, 0xffffff, 0.2]] as const) {
      g.strokeStyle = hex(mixHex(spec.hair, c, a));
      g.lineWidth = 0.03 * R * v.bold;
      g.lineCap = 'round';
      g.beginPath();
      for (const [i, [x, y]] of side(d).entries()) if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      g.stroke();
    }
  }
}

function cutHair(v: HeadView, cut: Cut, hx: number, hy: number): void {
  const { g, spec, face, cx, cy, R } = v;
  const shaved = spec.hairStyle === 'shaved';
  const hair = shaved ? mixHex(face.skin, spec.hair, 0.3) : spec.hair;
  g.fillStyle = hex(hair);
  if (cut.lumps) {
    const rx = hx + cut.grow * R * 0.5;
    const ry = hy + cut.grow * R * 0.5;
    for (let i = 0; i < cut.lumps; i++) {
      const a = PI * (1.02 + (0.96 * i) / (cut.lumps - 1));
      ellipse(g, cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, R * 0.214, R * 0.19);
      g.fill();
    }
  }
  const rx = hx + cut.grow * R;
  const ry = hy + (cut.grow + cut.top) * R;
  const y = cut.side * R;
  const a = Math.asin(Math.max(-1, Math.min(1, y / ry)));
  const front = cut.front * hy;
  const inner = hx * 0.86;
  const t = (spec.hairTilt ?? (spec.hairStyle === 'side' ? 0.14 : 0)) * R;
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, 0, PI - a, PI * 2 + a); // d'une tempe à l'autre par le sommet
  g.lineTo(cx + inner, cy + y);
  g.quadraticCurveTo(cx + inner * 0.86, cy + front - t, cx + t * 0.8, cy + front);
  g.quadraticCurveTo(cx - inner * 0.86, cy + front + t, cx - inner, cy + y);
  g.closePath();
  g.fill();
  if (cut.fall !== undefined)
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(cx + s * rx, cy + y - R * 0.05);
      g.lineTo(cx + s * inner * 0.92, cy + y - R * 0.14);
      g.quadraticCurveTo(cx + s * inner * 0.86, cy + cut.fall * R * 0.6, cx + s * inner * 0.92, cy + cut.fall * R);
      g.quadraticCurveTo(cx + s * rx * 1.04, cy + cut.fall * R + R * 0.12, cx + s * rx * 1.05, cy + cut.fall * R * 0.7);
      g.closePath();
      g.fill();
    }
  if (shaved) return;
  // Reflet, comme sur les modèles à bandes de couleur.
  g.strokeStyle = 'rgba(255,255,255,0.2)';
  g.lineWidth = R * 0.095;
  g.lineCap = 'round';
  g.beginPath();
  g.ellipse(cx, cy, hx * 0.86, hy * (0.92 + cut.top), 0, PI * 1.2, PI * 1.42);
  g.stroke();
}

/** Rouleaux poudrés de chaque côté du visage. */
function rolls(v: HeadView, hx: number): void {
  const { g, cx, cy, R, spec } = v;
  for (const s of [-1, 1])
    for (const [y, r] of [[-0.05, 0.21], [0.31, 0.19]] as const) {
      const x = cx + s * (hx + R * 0.05);
      g.fillStyle = hex(spec.hair);
      ellipse(g, x, cy + y * R, r * R, r * R * 0.9);
      g.fill();
      g.strokeStyle = hex(mixHex(spec.hair, 0x8a8478, 0.6));
      g.lineWidth = R * 0.038;
      g.beginPath();
      g.arc(x, cy + y * R, r * R * 0.5, 0, PI * 1.6);
      g.stroke();
    }
}

/** Long nez vu de face : arête claire bordée d'une ombre, puis le bout et les ailes. */
function ridgeNose(v: HeadView): void {
  const { g, face, cx, cy, R } = v;
  const w = R * 0.105 * face.nose.w;
  const top = cy - R * 0.13 * face.shape.h;
  const y = cy + R * (0.12 + 0.07 * face.nose.l) * face.shape.h;
  const ink = hex(mixHex(face.skin, 0x3a1a0c, 0.42));
  g.fillStyle = hex(mixHex(face.skin, 0xc86a50, 0.16));
  g.beginPath();
  g.moveTo(cx - w * 0.38, top);
  g.lineTo(cx + w * 0.38, top);
  g.quadraticCurveTo(cx + w * 0.42, y - w, cx + w, y);
  g.quadraticCurveTo(cx + w * 0.8, y + w * 0.75, cx, y + w * 0.8);
  g.quadraticCurveTo(cx - w * 0.8, y + w * 0.75, cx - w, y);
  g.quadraticCurveTo(cx - w * 0.42, y - w, cx - w * 0.38, top);
  g.fill();
  g.strokeStyle = ink;
  g.lineWidth = R * 0.034 * v.bold;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(cx + w * 0.38, top);
  g.quadraticCurveTo(cx + w * 0.42, y - w, cx + w, y);
  g.quadraticCurveTo(cx + w * 0.8, y + w * 0.75, cx, y + w * 0.8);
  g.quadraticCurveTo(cx - w * 0.8, y + w * 0.75, cx - w, y);
  g.stroke();
}

function nose(v: HeadView): void {
  if (v.face.nose.ridge) return ridgeNose(v);
  const { g, face, cx, cy, R } = v;
  const w = R * 0.105 * face.nose.w;
  const y = cy + R * (0.16 + 0.07 * face.nose.l) * face.shape.h;
  g.fillStyle = hex(mixHex(face.skin, 0xc86a50, 0.16));
  ellipse(g, cx, y, w, w * 0.78);
  g.fill();
  g.strokeStyle = hex(mixHex(face.skin, 0x3a1a0c, 0.42));
  g.lineWidth = R * 0.034 * v.bold;
  g.lineCap = 'round';
  g.beginPath();
  g.ellipse(cx, y, w, w * 0.78, 0, PI * 0.12, PI * 0.88);
  g.stroke();
}

function glasses(v: HeadView, hx: number, hy: number): void {
  const { g, spec, face, cx, cy, R } = v;
  const kind = spec.glasses;
  if (!kind) return;
  const up = spec.glassesUp === true;
  const ex = (face.eyeGap / 0.86) * hx * (up ? 0.85 : 1);
  const ey = cy - hy * ((up ? 0.74 : 0.023) - (spec.glassesDrop ?? 0));
  const fine = kind === 'thin' || kind === 'roundThin';
  const round = kind === 'round' || kind === 'roundThin';
  const r = R * (round ? 0.232 * (spec.glassesScale ?? 1) : 0.235);
  g.lineCap = 'round';
  g.lineWidth = R * (fine ? 0.04 : spec.glassesDrop ? 0.075 : 0.058) * v.bold;
  g.strokeStyle = hex(spec.glassesColor ?? 0x22222a);
  g.fillStyle = kind === 'sun' ? 'rgba(18,18,24,0.92)' : up ? 'rgba(225,235,245,0.55)' : 'rgba(255,255,255,0.14)';
  g.beginPath();
  for (const s of [-1, 1]) {
    if (round) {
      g.moveTo(cx + s * ex + r * 1.08, ey);
      g.ellipse(cx + s * ex, ey, r * 1.08, r * 0.94, 0, 0, PI * 2);
    } else g.roundRect(cx + s * ex - r * 1.12, ey - r * (up ? 0.5 : 0.75), r * 2.24, r * (up ? 1 : 1.55), R * (fine ? 0.11 : 0.07));
  }
  g.fill();
  g.moveTo(cx - ex + r, ey - R * 0.024);
  g.lineTo(cx + ex - r, ey - R * 0.024);
  for (const s of [-1, 1]) {
    g.moveTo(cx + s * (ex + r), ey - R * 0.048);
    g.lineTo(cx + s * hx * (up ? 0.82 : 1), ey + R * (up ? 0.14 : -0.095));
  }
  g.stroke();
}

/** Cheveux derrière la tête et le cou (à peindre avant les épaules). */
export function paintHairBack(v: HeadView): void {
  const { g, spec, cx, cy, R } = v;
  const dark = hex(mixHex(spec.hair, 0x000000, 0.22));
  const h = HAIR_SHAPES[spec.hairStyle];
  if (h) {
    if (hairlineAt(h, PI) < 0.64 * PI) return;
    // Côté droit de la tempe à la pointe, bord arrière, puis côté gauche en remontant.
    const pts: [number, number][] = [];
    const edge = (s: number, t: number): void => {
      const end = hairlineAt(h, (s * PI) / 2);
      const th = end * t;
      pts.push(project(v, th, (s * PI) / 2, hairVolumeAt(h, th, (s * PI) / 2)));
    };
    for (let i = 0; i <= 12; i++) edge(1, 0.6 + (0.4 * i) / 12);
    for (let i = 1; i < 40; i++) {
      const ph = PI / 2 + (PI * i) / 40;
      const w = ph > PI ? ph - 2 * PI : ph;
      const th = hairlineAt(h, w);
      pts.push(project(v, th, w, hairVolumeAt(h, th, w)));
    }
    for (let i = 12; i >= 0; i--) edge(-1, 0.6 + (0.4 * i) / 12);
    g.fillStyle = dark;
    polygon(g, pts);
    g.fill();
    return;
  }
  const fall = CUTS[spec.hairStyle]?.fall;
  if (fall === undefined) return;
  g.fillStyle = dark;
  const extra = (fall - 0.6) * R * 0.5;
  ellipse(g, cx, cy + extra, R * 1.09, R * 1.05 + extra);
  g.fill();
}

/** Oreilles, visage, cheveux, coiffe (sauf la bulle) et lunettes. `face` = image de `facePortrait`. */
export function paintHead(v: HeadView, face: CanvasImageSource | null): void {
  const { g, spec, cx, cy, R } = v;
  const hx = R * 0.97 * v.face.shape.w;
  const hy = R * v.face.shape.h;
  g.fillStyle = hex(mixHex(v.face.skin, 0x000000, 0.1));
  for (const s of hairCoversEars(spec.hairStyle) ? [] : [-1, 1]) {
    ellipse(g, cx + s * hx, cy + R * 0.05, R * 0.143 * v.face.ears, R * 0.214 * v.face.ears);
    g.fill();
  }
  if (v.face.doubleChin) {
    const y = cy + hy * v.face.shape.chin;
    g.fillStyle = hex(mixHex(v.face.skin, 0x000000, 0.06));
    ellipse(g, cx, y - R * 0.05, R * 0.5, R * 0.17 * v.face.doubleChin);
    g.fill();
    g.strokeStyle = hex(mixHex(v.face.skin, 0x3a1a0c, 0.4));
    g.lineWidth = R * 0.03 * v.bold;
    g.beginPath();
    g.ellipse(cx, y - R * 0.05, R * 0.5, R * 0.17 * v.face.doubleChin, 0, PI * 0.12, PI * 0.88);
    g.stroke();
  }
  const skull: [number, number][] = [];
  for (let i = 0; i < 64; i++) skull.push(i < 32 ? project(v, (PI * i) / 32, PI / 2, 0) : project(v, (PI * (64 - i)) / 32, -PI / 2, 0));
  g.save();
  polygon(g, skull);
  g.clip();
  g.fillStyle = hex(v.face.skin);
  g.fillRect(cx - R * 1.4, cy - R * 1.4, R * 2.8, R * 2.8);
  if (face) g.drawImage(face, cx - hx, cy - hy, 2 * hx, 2 * hy);
  g.restore();
  nose(v);

  const shape = HAIR_SHAPES[spec.hairStyle];
  const cut = CUTS[spec.hairStyle];
  if (shape?.strands) strands(v, shape.strands);
  if (shape) shapedHair(v, shape);
  else if (cut) cutHair(v, cut, hx, hy);
  if (spec.hairStyle === 'powdered') rolls(v, hx);
  if (spec.hat === 'tricorne') paintTricorne(g, cx, cy, R);
  else if (spec.hat === 'headband') paintHeadband(g, cx, cy, R);
  else if (spec.hat === 'fedora') paintFedora(g, cx, cy, R);
  glasses(v, hx, hy);
}
