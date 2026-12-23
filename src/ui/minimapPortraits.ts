/**
 * Médaillons de la minimap : visage cartoon du pilote (portrait `facePortrait`, même rendu qu'en jeu) recadré
 * en rond, coiffure (couleur / coupe de `DRIVER_SPECS`) et lunettes en surimpression, bordure couleur du parti,
 * liseré épais pour les joueurs humains locaux. Pré-rendus UNE fois par (pilote, expression, taille, liseré)
 * puis mis en cache : la minimap ne fait qu'un `drawImage` par kart et par frame.
 */
import type { CharacterDef } from '../core/types';
import { facePortrait, faceSpecFor, type FaceExpression } from '../render/characters/faces';
import { driverSpecFor } from '../render/characters/drivers';
import { paintHeadband, paintTricorne } from './portraitHat';
import { onCustomLookChange } from '../render/characters/customLooks';

/** Diamètre CSS d'un médaillon de rival / de joueur (px). */
export const MEDAL_SIZE = 22;
export const MEDAL_SIZE_PLAYER = 28;
/** Épaisseur CSS de la bordure couleur du parti / du liseré joueur (px). */
const RING = 2.5;
const HALO = 2.5;

const medalCache = new Map<string, HTMLCanvasElement>();
// Pilote perso modifié (Atelier) : ses médaillons sont repeints au prochain affichage.
onCustomLookChange((id) => {
  for (const k of [...medalCache.keys()]) if (k.startsWith(id + '|')) medalCache.delete(k);
});
/** Nombre de médaillons construits depuis le chargement (tests : construits une seule fois). */
export let medalBuilds = 0;

function hex(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}

/**
 * Médaillon (canvas carré de côté `Math.ceil((d + 2 × halo) × dpr)`), ou null sans DOM.
 * `halo` = couleur du liseré des joueurs humains locaux (null pour les autres).
 */
export function medallion(ch: CharacterDef, expr: FaceExpression, diameter: number, dpr: number, halo: string | null): HTMLCanvasElement | null {
  const key = `${ch.id}|${expr}|${diameter}|${dpr}|${halo ?? ''}`;
  const hit = medalCache.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined') return null;
  const pad = halo ? HALO : 0.75;
  const side = Math.ceil((diameter + 2 * pad) * dpr);
  const c = document.createElement('canvas');
  c.width = side;
  c.height = side;
  const g = c.getContext('2d');
  if (!g) return null;
  medalBuilds++;
  const m = side / 2;
  const r = (diameter / 2) * dpr;
  const ring = RING * dpr;

  // Liseré joueur (blanc / couleur J1-J2) + ombre légère
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.beginPath();
  g.arc(m, m + 0.6 * dpr, r + (halo ? HALO * dpr : 0.75 * dpr), 0, Math.PI * 2);
  g.fill();
  if (halo) {
    g.fillStyle = halo;
    g.beginPath();
    g.arc(m, m, r + HALO * dpr, 0, Math.PI * 2);
    g.fill();
  }
  // Bordure couleur du parti
  g.fillStyle = hex(ch.colors.body);
  g.beginPath();
  g.arc(m, m, r, 0, Math.PI * 2);
  g.fill();

  // Visage recadré en rond
  const ir = r - ring;
  g.save();
  g.beginPath();
  g.arc(m, m, ir, 0, Math.PI * 2);
  g.clip();
  const face = facePortrait(ch.id, expr);
  if (face) g.drawImage(face, m - ir, m - ir, 2 * ir, 2 * ir);
  else {
    g.fillStyle = hex(faceSpecFor(ch.id).skin);
    g.fillRect(m - ir, m - ir, 2 * ir, 2 * ir);
  }
  paintHairAndGlasses(g, ch.id, m, m, ir);
  g.restore();
  medalCache.set(key, c);
  return c;
}

/** Coiffure (calotte) et lunettes simplifiées par-dessus le visage, dans un disque de rayon `R` centré (cx, cy). */
function paintHairAndGlasses(g: CanvasRenderingContext2D, id: string, cx: number, cy: number, R: number): void {
  const d = driverSpecFor(id);
  const f = faceSpecFor(id);
  const style = d.hairStyle;
  g.fillStyle = hex(d.hair);
  // Hauteur de la frange (fraction du rayon sous le centre… négatif = au-dessus)
  let fringe = -0.5;
  if (style === 'shaved') fringe = -0.92;
  else if (style === 'receding' || style === 'highForehead') fringe = -0.72;
  else if (style === 'bob' || style === 'long' || style === 'tousled') fringe = -0.42;
  if (style === 'shaved') {
    g.globalAlpha = 0.5;
  }
  const tilt = (d.hairTilt ?? 0) * R;
  g.beginPath();
  g.moveTo(cx - R * 1.1, cy - R * 1.1);
  g.lineTo(cx + R * 1.1, cy - R * 1.1);
  g.lineTo(cx + R * 1.1, cy + fringe * R * 0.6 - tilt);
  g.quadraticCurveTo(cx, cy + fringe * R + R * 0.12, cx - R * 1.1, cy + fringe * R * 0.6 + tilt);
  g.closePath();
  g.fill();
  if (style === 'bob' || style === 'long') {
    // Mèches latérales
    const low = style === 'long' ? 1.1 : 0.55;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(cx + s * R * 1.1, cy - R * 0.4);
      g.lineTo(cx + s * R * 0.72, cy - R * 0.4);
      g.quadraticCurveTo(cx + s * R * 0.62, cy + R * low * 0.5, cx + s * R * 0.78, cy + R * low);
      g.lineTo(cx + s * R * 1.1, cy + R * low);
      g.closePath();
      g.fill();
    }
  }
  g.globalAlpha = 1;
  if (style === 'powdered')
    for (const s of [-1, 1])
      for (const y of [0.05, 0.42]) {
        g.beginPath();
        g.arc(cx + s * R * 0.9, cy + y * R, R * 0.2, 0, Math.PI * 2);
        g.fill();
      }
  if (d.hat === 'tricorne') paintTricorne(g, cx, cy + R * 0.12, R * 0.8);
  else if (d.hat === 'headband') paintHeadband(g, cx, cy, R * 1.08);
  else if (d.hat === 'bubble') {
    g.strokeStyle = '#a9dcf2';
    g.lineWidth = R * 0.16;
    g.beginPath();
    g.arc(cx, cy, R * 0.92, Math.PI * 0.8, Math.PI * 2.2);
    g.stroke();
  }
  if (d.glasses) {
    // Yeux : (±eyeGap, ~0.08) en unités de sphère ; portrait = ±0.86 unité sur le rayon.
    const ex = (f.eyeGap / 0.86) * R;
    const ey = cy - ((0.08 - 0.06) / 0.86) * R;
    const lr = R * 0.2;
    g.lineWidth = Math.max(1, R * 0.07);
    g.strokeStyle = d.glasses === 'sun' ? '#111' : '#2a2a2a';
    g.fillStyle = 'rgba(20,20,20,0.85)';
    for (const s of [-1, 1]) {
      g.beginPath();
      if (d.glasses === 'rect') g.rect(cx + s * ex - lr, ey - lr * 0.7, 2 * lr, 1.4 * lr);
      else g.arc(cx + s * ex, ey, lr, 0, Math.PI * 2);
      if (d.glasses === 'sun') g.fill();
      g.stroke();
    }
    g.beginPath();
    g.moveTo(cx - ex + lr, ey);
    g.lineTo(cx + ex - lr, ey);
    g.stroke();
  }
}

/** Nombre de médaillons en cache (tests). */
export function medalCacheSize(): number {
  return medalCache.size;
}
