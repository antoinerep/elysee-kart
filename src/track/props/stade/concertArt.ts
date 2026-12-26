/**
 * Soir de concert — textes des écriteaux et du tableau, dessins des écrans géants. Groupe, morceaux et stands inventés :
 * ni artiste, ni chanson, ni marque réels.
 */
import * as THREE from 'three';
import type { BoardLine, Sign, SignId } from './signs';

const S = (text: string, bg: string, fg: string): Sign => ({ text, bg, fg });
/** Mêmes emplacements que les soirs de match. */
export const CONCERT_SIGNS: Readonly<Record<SignId, Sign>> = {
  stade: S('LE GRAND STADE', '#141c44', '#fff6da'),
  vestiaires: S('ENTRÉE DES ARTISTES', '#5b2fa3', '#7df0c0'),
  sortie: S('SORTIE APRÈS LE RAPPEL', '#a3266f', '#fff6da'),
  friterie: S('FRITERIE DU REFRAIN', '#ffc93f', '#c3202e'),
  pantoufles: S('LES AMENDEMENTS', '#ff5fb5', '#1a1c2c'),
  moustaches: S('CE SOIR : TOUT HAUT', '#4fd8ff', '#1a1c2c'),
  boite: S('SOUS LA SCÈNE : ÇA VIBRE', '#1a1c2c', '#ff6fb5'),
  montante: S('ATTENTION, SCÈNE MONTANTE', '#ffd23c', '#1a1c2c'),
  chaussettes: S('BOUCHONS D’OREILLES. PARDON ?', '#ff8a2b', '#1a1c2c'),
  matelas: S('TOILETTES : 3 CHANSONS D’ATTENTE', '#0f6f84', '#ffe6a8'),
  lacets: S('TRIANGLE CHERCHE SOLO', '#f4f4ff', '#5b2fa3'),
  sifflets: S('ICI, 3 TONNES DE BASSES', '#1a1c2c', '#7df0c0'),
  bancs: S('ROADIE AU REPOS : NE PAS BRANCHER', '#3fb98c', '#10253a'),
  plier: S('CÂBLE : NE PAS TIRER. MERCI ROBERT', '#e5404a', '#ffffff'),
  echarpes: S('BÂTONS LUMINEUX À DEUX BOUTS', '#ff6fb5', '#1a1c2c'),
  toit: S('PLAY-BACK INTERDIT, MÊME AU PUBLIC', '#2b3a80', '#ffd23c'),
};

/** Même déroulé que le tableau du match (toit à 19 s, levée à 30 s, boucle à partir du sixième message). */
export const CONCERT_BOARD: readonly BoardLine[] = [
  [0, 'LES AMENDEMENTS', 'ce soir, et toute la nuit s’ils s’écoutent'],
  [11, 'UN, DEUX… UN, DEUX…', 'le trois est encore en coulisses'],
  [19, 'LE TOIT S’OUVRE !', 'les notes aiguës avaient besoin de place'],
  [30, 'LA SCÈNE SE LÈVE !', 'le batteur aussi, il est ravi'],
  [57, 'TOUT LE MONDE DANSE !', 'même le monsieur des câbles'],
  [70, 'AU CLAVIER : L’ISOLOIR', 'il joue, mais ne dira pas quoi'],
  [82, 'HUIT-GANTS, 8 INSTRUMENTS', 'elle a déjà fait toutes les répétitions'],
  [94, 'RAPPEL ? RAPPEL !', 'amendé, puis adopté'],
];

/** Écran géant : images de 512 × 256, sur deux colonnes ; une image toutes les deux mesures. */
export const SCREENS = 8;
const [FW, FH] = [512, 256];
type Ctx = CanvasRenderingContext2D;
const INK = '#1a1c2c';
const BG: ReadonlyArray<readonly [string, string]> = [['#ff5fb5', '#5b2fa3'], ['#ffc93f', '#ff6a3c'], ['#4fd8ff', '#2b4fc0'], ['#7df0c0', '#1f8a86'], ['#b98cff', '#4a2fa8'], ['#ff9a4a', '#c7348a'], ['#5b2fa3', '#1a1c4c'], ['#ff5fb5', '#ffc93f']];

function blob(g: Ctx, x: number, y: number, rx: number, ry: number, fill: string): void {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = INK;
  g.stroke();
}
function text(g: Ctx, s: string, x: number, y: number, w: number, size: number, fill: string): void {
  let px = size;
  do g.font = `900 ${px}px "Arial Black", Arial, sans-serif`;
  while (g.measureText(s).width > w && --px > 12);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = px * 0.2;
  g.strokeStyle = INK;
  g.strokeText(s, x, y);
  g.fillStyle = fill;
  g.fillText(s, x, y);
}
/** Gros plan d'un musicien : visage rond, lunettes à paillettes, coiffure et nom de scène. */
function portrait(g: Ctx, skin: string, hair: string, suit: string, glass: string, style: number, name: string, part: string): void {
  const [cx, cy] = [150, 132];
  g.fillStyle = suit;
  g.beginPath();
  g.moveTo(28, FH);
  g.quadraticCurveTo(cx, 170, 272, FH);
  g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(cx - 26, 206);
  g.lineTo(cx + 26, 206);
  g.lineTo(cx, FH);
  g.fill();
  g.fillStyle = glass;
  g.fillRect(cx - 8, 208, 16, 48);
  if (style === 0) for (let i = 0; i < 7; i++) blob(g, cx - 66 + i * 22, 58 - 16 * Math.sin((i / 6) * Math.PI), 24, 26, hair);
  if (style === 1) blob(g, cx, 66, 84, 44, hair);
  if (style === 2) for (const s of [-1, 1]) blob(g, cx + s * 72, 104, 26, 54, hair);
  blob(g, cx, cy, 70, 78, skin);
  if (style === 3) for (let i = 0; i < 5; i++) blob(g, cx - 44 + i * 22, 56 - (i % 2) * 14, 9, 26, hair);
  if (style === 2) blob(g, cx, 62, 50, 20, hair);
  for (const s of [-1, 1]) blob(g, cx + s * 32, 122, 27, 21, glass);
  g.fillStyle = '#ffffff';
  for (const s of [-1, 1]) g.fillRect(cx + s * 32 - 14, 112, 12, 6);
  g.beginPath();
  g.arc(cx, 158, 28, 0.1, Math.PI - 0.1);
  g.closePath();
  g.fillStyle = '#ffffff';
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = INK;
  g.stroke();
  text(g, name, 386, 104, 226, 60, '#ffffff');
  text(g, part, 386, 168, 226, 34, '#ffe9a0');
}
function octopus(g: Ctx): void {
  for (let i = 0; i < 8; i++) {
    const s = i < 4 ? -1 : 1;
    g.beginPath();
    g.moveTo(150 + s * 30, 170);
    g.quadraticCurveTo(150 + s * (90 + (i % 4) * 8), 120 + (i % 4) * 36, 150 + s * 122, 40 + (i % 4) * 58);
    g.lineWidth = 26;
    g.strokeStyle = INK;
    g.stroke();
    g.lineWidth = 15;
    g.strokeStyle = '#ff7a9c';
    g.stroke();
    blob(g, 150 + s * 122, 40 + (i % 4) * 58, 17, 17, ['#7df0c0', '#ffc93f', '#4fd8ff', '#b98cff'][i % 4]);
  }
  blob(g, 150, 118, 64, 76, '#ff7a9c');
  for (const s of [-1, 1]) {
    blob(g, 150 + s * 25, 112, 19, 23, '#ffffff');
    blob(g, 150 + s * 22, 116, 6, 9, INK);
  }
  text(g, 'HUIT-GANTS', 392, 104, 224, 52, '#ffffff');
  text(g, 'à tout le reste', 392, 168, 224, 34, '#ffe9a0');
}
const FRAMES: ReadonlyArray<(g: Ctx) => void> = [
  (g) => {
    text(g, 'LES', 256, 62, 200, 58, '#ffffff');
    text(g, 'AMENDEMENTS', 256, 144, 480, 90, '#ffe14a');
    text(g, 'tournée des stades montants', 256, 216, 440, 34, '#ffffff');
  },
  (g) => portrait(g, '#f0c49a', '#ff5fb5', '#5b2fa3', '#4fd8ff', 0, 'GILDA', 'guitare-pupitre'),
  (g) => portrait(g, '#8a5a3a', '#1a1c2c', '#18a3b8', '#ffc93f', 1, 'BASILE', 'basse-urne'),
  octopus,
  (g) => portrait(g, '#d9a37a', '#ff8a2b', '#e5404a', '#7df0c0', 2, 'TIMÉA', 'tampons encreurs'),
  (g) => portrait(g, '#f6d7bb', '#7df0c0', '#3c4a86', '#ff5fb5', 3, 'ANONYME', 'clavier-isoloir'),
  (g) => {
    text(g, 'PLUS HAUT,', 256, 88, 470, 78, '#ffffff');
    text(g, 'LES BRAS !', 256, 176, 470, 78, '#7df0c0');
  },
  (g) => {
    for (let i = 0; i < 9; i++) {
      const h = 60 + 120 * Math.abs(Math.sin(i * 1.3 + 0.6));
      g.fillStyle = INK;
      g.fillRect(24 + i * 53, FH - 24 - h, 42, h);
      g.fillStyle = i % 2 ? '#ffffff' : '#ffe14a';
      g.fillRect(29 + i * 53, FH - 19 - h, 32, h - 10);
    }
    text(g, 'MOTION DE DANSE', 256, 66, 470, 60, '#ffffff');
  },
];
/** Propre à chaque circuit : son décalage (`offset`) choisit l'image. */
export function screenAtlas(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = FW * 2;
  cv.height = FH * (SCREENS / 2);
  const g = cv.getContext('2d');
  if (!g) return null;
  FRAMES.forEach((draw, i) => {
    g.save();
    g.translate((i % 2) * FW, Math.floor(i / 2) * FH);
    g.beginPath();
    g.rect(0, 0, FW, FH);
    g.clip();
    const fill = g.createLinearGradient(0, 0, FW, FH);
    fill.addColorStop(0, BG[i][0]);
    fill.addColorStop(1, BG[i][1]);
    g.fillStyle = fill;
    g.fillRect(0, 0, FW, FH);
    g.fillStyle = 'rgba(255, 255, 255, 0.13)';
    for (let k = 0; k < 6; k++) {
      g.beginPath();
      g.moveTo(256, 300);
      g.lineTo(-120 + k * 150, -40);
      g.lineTo(-60 + k * 150, -40);
      g.fill();
    }
    draw(g);
    g.restore();
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
