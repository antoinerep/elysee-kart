/**
 * Médaillons de la minimap : visage cartoon du pilote (même tête que le portrait de la carte, `portraitHead.ts`)
 * dans un disque, bordure couleur du parti,
 * liseré épais pour les joueurs humains locaux. Pré-rendus UNE fois par (pilote, expression, taille, liseré)
 * puis mis en cache : la minimap ne fait qu'un `drawImage` par kart et par frame.
 */
import type { CharacterDef, TeamId } from '../core/types';
import { TEAM_COLORS } from '../physics/tuning';
import { drawTeamChip } from '../render/teamChip';
import { facePortrait, faceSpecFor, mixHex, type FaceExpression } from '../render/characters/faces';
import { driverSpecFor } from '../render/characters/drivers';
import { paintHairBack, paintHead, type HeadView } from './portraitHead';
import { onCustomLookChange } from '../render/characters/customLooks';

/** Diamètre CSS d'un médaillon de rival / de joueur (px). */
export const MEDAL_SIZE = 22;
export const MEDAL_SIZE_PLAYER = 28;
/** Épaisseur CSS de la bordure couleur du parti / du liseré joueur (px). */
const RING = 2.5;
const HALO = 2.5;
export const MEDAL_HALO = HALO;
/** Mode Coalitions : côté de la puce de camp (px CSS), posée en bas du côté de son camp, et marge qu'elle demande. */
const CHIP = 13;
const CHIP_PAD = 4;
/** Rayon de la tête dans le disque, et épaisseur des traits fins (lisibles à 22 px). */
const HEAD_FILL = 0.84;
const BOLD = 1.5;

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
 * `team` (mode Coalitions) : puce à chevron ; bordure blanche pour un bot (son halo est à la couleur du camp), couleur du
 * camp pour un joueur local (son halo reste jaune ou cyan).
 */
export function medallion(ch: CharacterDef, expr: FaceExpression, diameter: number, dpr: number, halo: string | null, team?: TeamId): HTMLCanvasElement | null {
  const key = `${ch.id}|${expr}|${diameter}|${dpr}|${halo ?? ''}|${team ?? ''}`;
  const hit = medalCache.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined') return null;
  const pad = team ? HALO + CHIP_PAD : halo ? HALO : 0.75;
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
  g.fillStyle = team ? (halo === TEAM_COLORS[team] ? '#fff' : TEAM_COLORS[team]) : hex(ch.colors.body);
  g.beginPath();
  g.arc(m, m, r, 0, Math.PI * 2);
  g.fill();

  // Visage recadré en rond
  const ir = r - ring;
  g.save();
  g.beginPath();
  g.arc(m, m, ir, 0, Math.PI * 2);
  g.clip();
  // Fond clair à la couleur du parti : la silhouette de la coiffure se détache.
  g.fillStyle = hex(mixHex(ch.colors.body, 0xffffff, 0.55));
  g.fillRect(m - ir, m - ir, 2 * ir, 2 * ir);
  const spec = driverSpecFor(ch.id);
  const f = faceSpecFor(ch.id);
  const R = ir * HEAD_FILL;
  const head: HeadView = { g, spec, face: f, cx: m, cy: m + ir * 0.1, R, bold: BOLD };
  paintHairBack(head);
  paintHead(head, facePortrait(ch.id, expr));
  if (spec.hat === 'bubble') {
    g.strokeStyle = '#a9dcf2';
    g.lineWidth = ir * 0.14;
    g.beginPath();
    g.arc(m, m, ir * 0.93, Math.PI * 0.8, Math.PI * 2.2);
    g.stroke();
  }
  g.restore();
  if (team) drawTeamChip(g, team, m + (team === 'gauche' ? -1 : 1) * r * 0.86, m + r * 0.72, CHIP * dpr);
  medalCache.set(key, c);
  return c;
}

/** Nombre de médaillons en cache (tests). */
export function medalCacheSize(): number {
  return medalCache.size;
}
