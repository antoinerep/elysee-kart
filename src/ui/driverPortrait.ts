/**
 * Portrait en buste d'un pilote pour les cartes de l'écran de choix : visage de `facePortrait` (même peinture qu'en
 * jeu, en cache), coiffure et lunettes de sa `DriverSpec` (`portraitHead.ts`), épaules à la couleur de sa tenue.
 * Dessin 2D, aucun rendu 3D. Un nouveau pilote n'a rien à faire ici : tout vient de `drivers.ts`, `faces.ts` et `hair.ts`.
 */
import type { CharacterDef } from '../core/types';
import type { DriverSpec } from '../render/characters/driver';
import { driverSpecFor } from '../render/characters/drivers';
import { paintHairBack, paintHead, type HeadView } from './portraitHead';
import { facePortrait, faceSpecFor, mixHex } from '../render/characters/faces';

const SIDE = 128;
const CX = SIDE / 2;
const CY = 63;
const R = 42;
const CHIN_Y = 106;

const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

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
  } else if (spec.collar === 'bib') {
    // T-shirt jusqu'au cou, bretelles et bavette rayée.
    g.fillStyle = hex(suit);
    g.fillRect(CX - 16, 103, 32, SIDE - 103);
    g.strokeStyle = hex(mixHex(suit, 0x000000, 0.18));
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(CX, 103, 15, 8, 0, 0, Math.PI);
    g.stroke();
    g.fillStyle = hex(spec.shirt);
    g.fillRect(CX - 20, 118, 40, SIDE - 118);
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(CX + s * 25, 104);
      g.lineTo(CX + s * 32, 106);
      g.lineTo(CX + s * 20, 121);
      g.lineTo(CX + s * 12, 121);
      g.fill();
    }
    g.fillStyle = '#f4f4f4';
    for (let i = -3; i <= 3; i++) g.fillRect(CX + i * 5.4 - 0.7, 118, 1.4, SIDE - 118);
    g.fillStyle = '#f2c14e';
    for (const s of [-1, 1]) {
      ellipse(g, CX + s * 16, 120, 2.6, 2.6);
      g.fill();
    }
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

/** Écharpe tricolore, de l'épaule droite (gauche de l'image) vers la hanche. */
function sash(g: CanvasRenderingContext2D): void {
  g.lineCap = 'butt';
  g.lineWidth = 4.2;
  for (const [i, color] of ['#0055a4', '#f4f4f4', '#ef4135'].entries()) {
    const d = (i - 1) * 4;
    g.strokeStyle = color;
    g.beginPath();
    g.moveTo(CX - 34 + d * 0.8, 105 - d * 0.6);
    g.lineTo(CX - 2 + d * 0.8, SIDE + 4 - d * 0.6);
    g.stroke();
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

/** Nouveau canvas (fond transparent) ; null sans DOM. Quelques millisecondes la première fois pour un pilote. */
export function driverPortrait(c: CharacterDef): HTMLCanvasElement | null {
  const face = facePortrait(c.id, 'neutral', SIDE);
  const out = document.createElement('canvas');
  out.width = out.height = SIDE;
  const g = out.getContext('2d');
  if (!g || !face) return null;
  const spec = driverSpecFor(c.id);
  const f = faceSpecFor(c.id);
  // Menton toujours à la même hauteur, au-dessus du col.
  const cy = Math.max(62, CHIN_Y - R * f.shape.h * f.shape.chin);
  const head: HeadView = { g, spec, face: f, cx: CX, cy, R, bold: 1 };

  paintHairBack(head);
  shoulders(g, spec, spec.suit ?? c.colors.driver);
  if (spec.sash) sash(g);
  if (spec.lapelMic) lapelMic(g);
  if (spec.hat === 'bubble') bubble(g);
  // Cou.
  g.fillStyle = hex(mixHex(f.skin, 0x000000, 0.1));
  g.fillRect(CX - 11, CY + 32, 22, 16);
  paintHead(head, face);
  return out;
}
