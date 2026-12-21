/**
 * Aide au choix du mode daltonien (panneau Accessibilité → « M'aider à choisir », src/ui/ColorBlindPicker.ts).
 * Module pur : textes des cartes, paires du test rapide, suggestion, et dessin canvas d'un échantillon du jeu
 * (feux, jauge de drift, familles d'objets, karts J1 / J2). Aucun accès DOM au chargement.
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

/** Ordre d'affichage des cartes (2 × 2). */
export const CVD_CARD_ORDER: readonly ColorBlindMode[] = ['off', 'protanopia', 'deuteranopia', 'tritanopia'];

export interface CvdCardText {
  /** Nom simple. */
  name: string;
  /** Surnom entre guillemets (« rouge faible »…), vide pour Normal. */
  nick: string;
  /** Phrase descriptive, compréhensible par un enfant. */
  desc: string;
}

export const CVD_CARD_TEXTS: Record<ColorBlindMode, CvdCardText> = {
  off: { name: 'Normal', nick: '', desc: 'Je vois bien la différence entre le rouge, le vert, le bleu et le jaune.' },
  protanopia: { name: 'Protanopie', nick: 'rouge faible', desc: 'Le rouge et le vert se ressemblent, et le rouge paraît sombre, presque marron.' },
  deuteranopia: { name: 'Deutéranopie', nick: 'vert faible', desc: 'Le rouge et le vert se ressemblent, mais le rouge reste clair. C’est le cas le plus courant.' },
  tritanopia: { name: 'Tritanopie', nick: 'bleu faible', desc: 'Le bleu et le vert se ressemblent, le jaune paraît rose ou gris. C’est très rare.' },
};

export const CVD_HELP_INSTRUCTION =
  'Regarde l’image « Normal ». Deux couleurs te semblent pareilles ? Choisis l’image où ces deux couleurs sont pareilles aussi. ' +
  'Toutes les couleurs sont bien différentes ? Garde « Normal ».';

export const CVD_TEST_DISCLAIMER = 'Ceci n’est pas un test médical : en cas de doute, demande à un ophtalmologiste.';

export interface CvdTestPair {
  mode: Exclude<ColorBlindMode, 'off'>;
  a: string;
  b: string;
}

/**
 * Une paire par type, prise sur une ligne de confusion : écart perçu ΔE < 3 pour le type visé (simulation de Machado
 * sévérité 1.0), > 40 pour les deux autres types et > 60 en vision normale (cf. tests/unit/accessibility.test.ts).
 */
export const CVD_TEST_PAIRS: readonly CvdTestPair[] = [
  { mode: 'protanopia', a: '#ff0066', b: '#336666' },
  { mode: 'deuteranopia', a: '#ff0044', b: '#66aa33' },
  { mode: 'tritanopia', a: '#ff5500', b: '#ff1177' },
];

export type CvdAnswer = 'yes' | 'no' | null;

export interface CvdSuggestion {
  /** Mode suggéré, `null` = pas encore de réponse. */
  mode: ColorBlindMode | null;
  text: string;
}

/**
 * Suggestion à partir des réponses « ces deux couleurs te paraissent identiques ? » (même ordre que `CVD_TEST_PAIRS`).
 * Une seule paire confondue → son mode ; plusieurs → la première (ordre deutéranopie > protanopie > tritanopie,
 * du plus au moins fréquent) ; aucune → Normal.
 */
export function suggestCvdMode(answers: readonly CvdAnswer[]): CvdSuggestion {
  if (answers.every((a) => a === null)) return { mode: null, text: '' };
  const same = CVD_TEST_PAIRS.filter((_, i) => answers[i] === 'yes').map((p) => p.mode);
  const unanswered = answers.filter((a) => a === null).length;
  if (same.length === 0) {
    return unanswered > 0
      ? { mode: null, text: 'Réponds aux autres paires…' }
      : { mode: 'off', text: 'Tu vois toutes les paires différentes : garde « Normal ».' };
  }
  const pref: readonly ColorBlindMode[] = ['deuteranopia', 'protanopia', 'tritanopia'];
  const mode = pref.find((m) => same.includes(m as CvdTestPair['mode'])) ?? 'off';
  const t = CVD_CARD_TEXTS[mode];
  const extra = same.length > 1 ? ' Compare aussi avec les autres images.' : '';
  return { mode, text: `Essaie « ${t.name} » (${t.nick}).${extra}` };
}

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
  kart(ctx, 70, 98, pl[0], 'J1', hints ? 'circle' : null);
  kart(ctx, 160, 98, pl[1], 'J2', hints ? 'square' : null);
}
