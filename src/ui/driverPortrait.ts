/**
 * Portrait en buste d'un pilote pour les cartes de l'écran de choix : visage de `facePortrait` (même peinture qu'en
 * jeu, en cache), coiffure et lunettes de sa `DriverSpec`, épaules à la couleur de sa tenue. Dessin 2D, aucun rendu 3D.
 * Un nouveau pilote n'a rien à faire ici : tout vient de `drivers.ts` et `faces.ts` (nouvelle coupe : ajouter à `CUTS`).
 */
import type { CharacterDef } from '../core/types';
import type { DriverSpec, HairStyle } from '../render/characters/driver';
import { driverSpecFor } from '../render/characters/drivers';
import { paintHeadband, paintTricorne } from './portraitHat';
import { facePortrait, faceSpecFor, mixHex } from '../render/characters/faces';

const SIDE = 128;
const CX = SIDE / 2;
const CY = 63;
const R = 42;
const HEAD_X = R * 0.97;
const HEAD_Y = R * 1.05;

const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

/** Coupe vue de face, en fractions du rayon de la tête (y négatif = vers le haut). */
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
const CUTS: Readonly<Record<HairStyle, Cut>> = {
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

function ellipse(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}

function shoulders(g: CanvasRenderingContext2D, spec: DriverSpec, suit: number): void {
  const w = 47 * (spec.build ?? 1);
  g.fillStyle = hex(suit);
  ellipse(g, CX, SIDE + 14, w, 38);
  g.fill();
  // Encolure, puis cravate.
  g.fillStyle = hex(spec.shirt);
  g.beginPath();
  g.moveTo(CX - 15, 104);
  g.lineTo(CX + 15, 104);
  g.lineTo(CX, SIDE + 6);
  g.fill();
  if (spec.collar === 'tie' && spec.tie !== undefined) {
    g.fillStyle = hex(spec.tie);
    if (spec.tieTilt) {
      g.save();
      g.translate(CX, 108);
      g.fillRect(-5, -2, 10, 7);
      g.rotate(-spec.tieTilt);
      g.fillRect(-4.5, 4, 9, SIDE - 104);
      g.restore();
    } else g.fillRect(CX - 4, 108, 8, SIDE - 108);
  } else if (spec.collar === 'tee') {
    // Encolure ronde : le t-shirt remonte jusqu'au cou.
    g.fillStyle = hex(suit);
    g.fillRect(CX - 16, 103, 32, SIDE - 103);
    g.strokeStyle = hex(spec.shirt);
    g.lineWidth = 5;
    g.beginPath();
    g.ellipse(CX, 103, 15, 9, 0, 0, Math.PI);
    g.stroke();
    g.fillStyle = hex(spec.shirt);
    g.fillRect(CX - 4, 111, 8, SIDE - 111);
  } else if (spec.collar === 'scarf') {
    g.fillStyle = hex(spec.shirt);
    ellipse(g, CX, 107, 21, 8);
    g.fill();
    g.fillStyle = hex(mixHex(spec.shirt, 0x1c3a5c, 0.25));
    ellipse(g, CX + 7, 112, 6, 5);
    g.fill();
  } else if (spec.collar === 'jabot') {
    for (const s of [-1, 1]) {
      // Revers et épaulettes de l'habit
      g.fillStyle = hex(spec.trousers ?? spec.shirt);
      g.beginPath();
      g.moveTo(CX + s * 13, 103);
      g.lineTo(CX + s * 27, 107);
      g.lineTo(CX + s * 17, SIDE);
      g.lineTo(CX + s * 5, SIDE);
      g.fill();
      g.fillStyle = '#f2c14e';
      ellipse(g, CX + s * 43, 115, 9, 5);
      g.fill();
    }
    g.fillStyle = hex(spec.shirt);
    for (let i = 0; i < 3; i++) {
      ellipse(g, CX, 106 + i * 7, 10 - i, 6);
      g.fill();
    }
  }
}

/** Micro-cravate au revers. */
function lapelMic(g: CanvasRenderingContext2D): void {
  g.strokeStyle = '#1a1a1f';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(CX + 18, 117);
  g.quadraticCurveTo(CX + 22, 123, CX + 19, SIDE);
  g.stroke();
  g.fillStyle = '#9aa0aa';
  g.fillRect(CX + 14, 116.5, 8, 2.5);
  g.fillStyle = '#1a1a1f';
  ellipse(g, CX + 18, 113.5, 3, 4);
  g.fill();
}

/** Rouleaux poudrés de chaque côté du visage. */
function rolls(g: CanvasRenderingContext2D, hair: number): void {
  for (const s of [-1, 1])
    for (const [y, r] of [[-2, 9], [13, 8]] as const) {
      g.fillStyle = hex(hair);
      ellipse(g, CX + s * (HEAD_X + 2), CY + y, r, r * 0.9);
      g.fill();
      g.strokeStyle = hex(mixHex(hair, 0x8a8478, 0.6));
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(CX + s * (HEAD_X + 2), CY + y, r * 0.5, 0, Math.PI * 1.6);
      g.stroke();
    }
}

/** Bulle ouverte : arceau autour de la tête, attaches rouges. */
function bubble(g: CanvasRenderingContext2D): void {
  const r = R * 1.27;
  g.fillStyle = '#f4f4f4';
  g.strokeStyle = '#c3cad6';
  g.lineWidth = 1.5;
  ellipse(g, CX, CY + 45, 30, 7);
  g.fill();
  g.stroke();
  g.strokeStyle = '#a9dcf2';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(CX, CY + 1, r, Math.PI * 0.82, Math.PI * 2.18);
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(CX, CY + 1, r, Math.PI * 1.15, Math.PI * 1.36);
  g.stroke();
  g.fillStyle = '#c1440e';
  for (const s of [-1, 1]) {
    ellipse(g, CX + s * r, CY + 2, 4, 6);
    g.fill();
  }
}

function hairFront(g: CanvasRenderingContext2D, cut: Cut, tilt: number): void {
  const rx = HEAD_X + cut.grow * R;
  const ry = HEAD_Y + (cut.grow + cut.top) * R;
  const y = cut.side * R;
  const a = Math.asin(Math.max(-1, Math.min(1, y / ry)));
  const front = cut.front * R;
  const inner = HEAD_X * 0.86;
  const t = tilt * R;
  g.beginPath();
  g.ellipse(CX, CY, rx, ry, 0, Math.PI - a, Math.PI * 2 + a); // d'une tempe à l'autre par le sommet
  g.lineTo(CX + inner, CY + y);
  g.quadraticCurveTo(CX + inner * 0.86, CY + front - t, CX + t * 0.8, CY + front);
  g.quadraticCurveTo(CX - inner * 0.86, CY + front + t, CX - inner, CY + y);
  g.closePath();
  g.fill();
  if (cut.fall === undefined) return;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(CX + s * rx, CY + y - 2);
    g.lineTo(CX + s * inner * 0.92, CY + y - 6);
    g.quadraticCurveTo(CX + s * inner * 0.86, CY + cut.fall * R * 0.6, CX + s * inner * 0.92, CY + cut.fall * R);
    g.quadraticCurveTo(CX + s * rx * 1.04, CY + cut.fall * R + 5, CX + s * rx * 1.05, CY + cut.fall * R * 0.7);
    g.closePath();
    g.fill();
  }
}

function glasses(g: CanvasRenderingContext2D, spec: DriverSpec, eyeGap: number): void {
  const kind = spec.glasses;
  if (!kind) return;
  const ex = (eyeGap / 0.86) * HEAD_X;
  const ey = CY - 1;
  const r = R * 0.235;
  g.lineWidth = kind === 'thin' ? 1.8 : 3;
  g.strokeStyle = hex(spec.glassesColor ?? 0x22222a);
  g.fillStyle = kind === 'sun' ? 'rgba(18,18,24,0.92)' : 'rgba(255,255,255,0.14)';
  g.beginPath();
  for (const s of [-1, 1]) {
    if (kind === 'round') {
      g.moveTo(CX + s * ex + r, ey);
      g.arc(CX + s * ex, ey, r, 0, Math.PI * 2);
    } else g.roundRect(CX + s * ex - r * 1.12, ey - r * 0.75, r * 2.24, r * 1.55, 3);
  }
  g.fill();
  g.moveTo(CX - ex + r, ey - 1);
  g.lineTo(CX + ex - r, ey - 1);
  for (const s of [-1, 1]) {
    g.moveTo(CX + s * (ex + r), ey - 2);
    g.lineTo(CX + s * HEAD_X, ey - 4);
  }
  g.stroke();
}

/** Nouveau canvas (fond transparent) ; null sans DOM. Quelques millisecondes la première fois pour un pilote. */
export function driverPortrait(c: CharacterDef): HTMLCanvasElement | null {
  const face = facePortrait(c.id, 'neutral', SIDE);
  const out = document.createElement('canvas');
  out.width = out.height = SIDE;
  const g = out.getContext('2d');
  if (!g || !face) return null;
  const spec = driverSpecFor(c.id);
  const f = faceSpecFor(c.id);
  const cut = CUTS[spec.hairStyle];
  const shaved = spec.hairStyle === 'shaved';
  const hair = shaved ? mixHex(f.skin, spec.hair, 0.3) : spec.hair;

  // Masse des cheveux derrière la tête.
  if (cut.fall !== undefined) {
    g.fillStyle = hex(mixHex(hair, 0x000000, 0.22));
    ellipse(g, CX, CY + (cut.fall - 0.6) * R * 0.5, HEAD_X + cut.grow * R, HEAD_Y + (cut.fall - 0.6) * R * 0.5);
    g.fill();
  }
  shoulders(g, spec, spec.suit ?? c.colors.driver);
  if (spec.lapelMic) lapelMic(g);
  if (spec.hat === 'bubble') bubble(g);
  // Oreilles et cou.
  g.fillStyle = hex(mixHex(f.skin, 0x000000, 0.1));
  g.fillRect(CX - 11, CY + 32, 22, 16);
  for (const s of [-1, 1]) {
    ellipse(g, CX + s * HEAD_X, CY + 3, 6 * f.ears, 9 * f.ears);
    g.fill();
  }
  g.save();
  ellipse(g, CX, CY, HEAD_X, HEAD_Y);
  g.clip();
  g.drawImage(face, CX - HEAD_X, CY - HEAD_Y, 2 * HEAD_X, 2 * HEAD_Y);
  g.restore();

  g.fillStyle = hex(hair);
  if (cut.lumps) {
    const rx = HEAD_X + cut.grow * R * 0.5;
    const ry = HEAD_Y + cut.grow * R * 0.5;
    for (let i = 0; i < cut.lumps; i++) {
      const a = Math.PI * (1.02 + (0.96 * i) / (cut.lumps - 1));
      ellipse(g, CX + Math.cos(a) * rx, CY + Math.sin(a) * ry, 9, 8);
      g.fill();
    }
  }
  hairFront(g, cut, spec.hairTilt ?? (spec.hairStyle === 'side' ? 0.14 : 0));
  if (!shaved) {
    // Reflet, comme sur les modèles à bandes de couleur.
    g.strokeStyle = 'rgba(255,255,255,0.2)';
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    g.ellipse(CX, CY, HEAD_X * 0.86, HEAD_Y * (0.92 + cut.top), 0, Math.PI * 1.2, Math.PI * 1.42);
    g.stroke();
  }
  if (spec.hairStyle === 'powdered') rolls(g, hair);
  if (spec.hat === 'tricorne') paintTricorne(g, CX, CY, R);
  else if (spec.hat === 'headband') paintHeadband(g, CX, CY, R);
  glasses(g, spec, f.eyeGap);
  return out;
}
