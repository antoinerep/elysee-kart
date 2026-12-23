/**
 * Aide au choix du mode daltonien (panneau Accessibilité → « M'aider à choisir », src/ui/ColorBlindPicker.ts).
 * Module pur : textes de l'écran, accès direct aux 4 modes, et dessin canvas d'un échantillon du jeu
 * (feux, jauge de drift, familles d'objets, karts J1 / J2) pour l'aperçu du mode proposé.
 * Les planches numérotées et le diagnostic sont dans src/ui/cvdPlates.ts. Aucun accès DOM au chargement.
 */
import {
  DRIFT_CHEVRONS,
  DRIFT_PALETTES,
  FAMILY_KEYS,
  FAMILY_PALETTES,
  FAMILY_SHAPES,
  PLAYER_PALETTES,
  hexNum,
  type ColorBlindMode,
} from './a11yPrefs';
import { t } from '../i18n';
import { playerTag } from '../i18n/names';

/** Accès direct aux modes (« je connais déjà mon mode »), dans l'ordre affiché. */
export const CVD_MODE_ORDER: readonly ColorBlindMode[] = ['off', 'protanopia', 'deuteranopia', 'tritanopia'];

/** Nom savant, affiché en petit sous le nom simple. */
export const CVD_MODE_SCIENCE: Record<ColorBlindMode, string> = {
  off: t('cvd.science.off'),
  protanopia: t('cvd.science.protanopia'),
  deuteranopia: t('cvd.science.deuteranopia'),
  tritanopia: t('cvd.science.tritanopia'),
};

export const CVD_QUESTION = t('cvd.question');

export const CVD_TEST_DISCLAIMER = t('cvd.disclaimer');

// ───────────────────────────── Échantillon dessiné ─────────────────────────────

/** Taille logique de l'échantillon (px CSS). */
export const CVD_SAMPLE_W = 240;
export const CVD_SAMPLE_H = 120;

/** Couleurs des feux (cf. `.hud-lights` de style.css). */
const LIGHT_RED = '#ff2a2a';
const LIGHT_GREEN = '#2aff6a';

type Shape = (typeof FAMILY_SHAPES)[keyof typeof FAMILY_SHAPES];

function shapePath(ctx: CanvasRenderingContext2D, shape: Shape, x: number, y: number, r: number): void {
  ctx.beginPath();
  if (shape === 'circle') {
    ctx.arc(x, y, r, 0, Math.PI * 2);
  } else if (shape === 'square') {
    ctx.rect(x - r * 0.88, y - r * 0.88, r * 1.76, r * 1.76);
  } else {
    const n = shape === 'triangle' ? 3 : shape === 'diamond' ? 4 : 6;
    const rr = shape === 'triangle' ? r * 1.2 : r * 1.08;
    const a0 = shape === 'hexagon' ? 0 : -Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i * Math.PI * 2) / n;
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr + (shape === 'triangle' ? r * 0.2 : 0);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string): void {
  ctx.font = `900 ${size}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = color === '#ffffff' ? '#000000' : '#ffffff';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function kart(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, tag: string, marker: 'circle' | 'square' | null): void {
  ctx.fillStyle = '#111111';
  for (const dx of [-15, 11]) for (const dy of [-1, 13]) ctx.fillRect(x + dx, y + dy - 4, 6, 6);
  roundRect(ctx, x - 16, y - 4, 34, 14, 4);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#000000';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + 1, y - 6, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#f1c9a5';
  ctx.fill();
  ctx.stroke();
  if (marker) {
    shapePath(ctx, marker, x + 30, y - 10, 6);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
  label(ctx, tag, x + 1, y - 19, 10, '#ffffff');
}

/**
 * Dessine l'échantillon du jeu dans `ctx` (repère logique `CVD_SAMPLE_W` × `CVD_SAMPLE_H`, l'appelant gère l'échelle).
 * `palette` = palette du mode (couleurs adaptées) ; `hints` = indices non colorés (numéros des feux + GO blanc,
 * chevrons de drift, formes des familles, repères J1 rond / J2 carré), comme en jeu quand le mode est actif.
 */
export function drawCvdSample(ctx: CanvasRenderingContext2D, palette: ColorBlindMode, hints: boolean): void {
  const W = CVD_SAMPLE_W;
  const H = CVD_SAMPLE_H;
  ctx.fillStyle = '#1a1f45';
  ctx.fillRect(0, 0, W, H);
  // Herbe + route.
  ctx.fillStyle = '#3ea94a';
  ctx.fillRect(0, 80, W, H - 80);
  ctx.fillStyle = '#5b606e';
  ctx.fillRect(0, 88, W, 26);
  ctx.fillStyle = '#ffffff';
  for (let x = 6; x < W; x += 28) ctx.fillRect(x, 100, 14, 2);

  // Feux : 3 rouges + le vert du départ (mode daltonien : 3 · 2 · 1 + GO blanc).
  roundRect(ctx, 6, 6, 104, 32, 10);
  ctx.fillStyle = '#10132a';
  ctx.fill();
  for (let i = 0; i < 4; i++) {
    const cx = 21 + i * 25;
    const go = i === 3;
    ctx.beginPath();
    ctx.arc(cx, 22, 10, 0, Math.PI * 2);
    ctx.fillStyle = go ? (hints ? '#ffffff' : LIGHT_GREEN) : LIGHT_RED;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#000000';
    ctx.stroke();
    if (hints) {
      ctx.font = `900 ${go ? 9 : 12}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = go ? '#10132a' : '#ffffff';
      ctx.fillText(go ? 'GO' : String(3 - i), cx, 22.5);
    }
  }

  // Jauge de drift : niveaux 1 · 2 · 3.
  const drift = DRIFT_PALETTES[palette];
  roundRect(ctx, 116, 8, 118, 28, 8);
  ctx.fillStyle = '#10132a';
  ctx.fill();
  if (hints) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
  for (let l = 1; l <= 3; l++) {
    const x = 120 + (l - 1) * 38;
    roundRect(ctx, x, 12, 34, 20, 5);
    ctx.fillStyle = hexNum(drift[l]);
    ctx.fill();
    if (hints) label(ctx, DRIFT_CHEVRONS[l], x + 17, 21.5, 14, '#000000');
  }

  // Familles d'objets.
  const fam = FAMILY_PALETTES[palette];
  FAMILY_KEYS.forEach((k, i) => {
    const x = 28 + i * 46;
    shapePath(ctx, hints ? FAMILY_SHAPES[k] : 'circle', x, 58, 11);
    ctx.fillStyle = fam[k];
    ctx.fill();
    ctx.lineWidth = hints ? 2.5 : 1.5;
    ctx.strokeStyle = hints ? '#ffffff' : '#000000';
    ctx.stroke();
  });

  // Karts J1 / J2.
  const pl = PLAYER_PALETTES[palette];
  kart(ctx, 70, 98, pl[0], playerTag(0), hints ? 'circle' : null);
  kart(ctx, 160, 98, pl[1], playerTag(1), hints ? 'square' : null);
}
