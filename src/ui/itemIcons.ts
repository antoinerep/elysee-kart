/**
 * v0.7 — Pictogrammes des objets communs (DESIGN §5.4) : SVG inline, viewBox 48×48, lisibles à 48 px.
 * Règles : une silhouette simple et forte par objet, remplie de la couleur de famille, contour sombre épais,
 * détails blancs, aucun texte. Source unique pour le HUD (slot + roulette), l'écran « Pouvoirs », les bandeaux
 * et la fiche « Nouvel objet ».
 */
import type { ItemKind } from '../core/types';
import { TEAM_COLORS } from '../physics/tuning';

/** Familles d'objets : une couleur chacune (lisibilité §1, A8). */
export type PowerFamily = 'piege' | 'projectile' | 'boost' | 'defense' | 'special';

/** Couleurs de famille : offensif rouge (tir) / cramoisi (zone), défense bleu, boost ambre, piège violet. */
export const FAMILY_COLORS: Record<PowerFamily, string> = {
  piege: '#b05cff',
  projectile: '#ff4b4b',
  boost: '#ffb000',
  defense: '#3fa9ff',
  special: '#ff2f7a',
};

export const ITEM_FAMILY: Record<ItemKind, PowerFamily> = {
  tract: 'piege',
  promesse: 'piege',
  sondageExpress: 'projectile',
  sondageGuide: 'projectile',
  tripleSondage: 'projectile',
  censure: 'special',
  referendum: 'special',
  greve: 'special',
  coalition: 'boost',
  remaniement: 'boost',
  fusee: 'boost',
  valise: 'boost',
  revolution: 'special',
  coupEtat: 'special',
  etoile: 'defense',
  bouclier: 'defense',
  langueDeBois: 'defense',
  trahison: 'defense',
  fusion: 'boost',
};

/** Contour sombre commun et blanc des détails. */
const K = '#10132a';
const W = '#ffffff';
const O = `stroke="${K}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;

/** Trait épais à contour (tracé sombre large + tracé couleur par-dessus). */
function bar(d: string, c: string, w: number): string {
  return `<path d="${d}" fill="none" stroke="${K}" stroke-width="${w + 5}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

/** Camembert de sondage (part détachée) centré en (cx, cy), rayon r. */
function pie(cx: number, cy: number, r: number, c: string): string {
  const a0 = -Math.PI / 2;
  const a1 = a0 + Math.PI * 0.55;
  const x0 = cx + Math.cos(a0) * r;
  const y0 = cy + Math.sin(a0) * r;
  const x1 = cx + Math.cos(a1) * r;
  const y1 = cy + Math.sin(a1) * r;
  const off = r * 0.22;
  const mx = Math.cos((a0 + a1) / 2) * off;
  const my = Math.sin((a0 + a1) / 2) * off;
  const f = (v: number): string => v.toFixed(1);
  return (
    `<path d="M${f(cx)} ${f(cy)}L${f(x1)} ${f(y1)}A${r} ${r} 0 1 1 ${f(x0)} ${f(y0)}Z" fill="${c}" ${O}/>` +
    `<path d="M${f(cx + mx)} ${f(cy + my)}L${f(x0 + mx)} ${f(y0 + my)}A${r} ${r} 0 0 1 ${f(x1 + mx)} ${f(y1 + my)}Z" fill="${W}" ${O}/>`
  );
}

/** Pastille de pari : flèche verte vers le haut (gagné) ou cage rouge (perdu) ; la forme suffit, sans la couleur. */
function chance(cx: number, cy: number, r: number, win: boolean): string {
  const u = r / 10;
  const p = (x: number, y: number): string => `${(cx + x * u).toFixed(1)} ${(cy + y * u).toFixed(1)}`;
  const w = (2.6 * u).toFixed(1);
  return win
    ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#0f8a4a" stroke="${K}" stroke-width="${w}"/><path d="M${p(0, -7)}L${p(6.5, 0.5)}H${(cx + 2.6 * u).toFixed(1)}V${(cy + 6.5 * u).toFixed(1)}H${(cx - 2.6 * u).toFixed(1)}V${(cy + 0.5 * u).toFixed(1)}H${(cx - 6.5 * u).toFixed(1)}Z" fill="${W}"/>`
    : `<rect x="${(cx - r).toFixed(1)}" y="${(cy - r).toFixed(1)}" width="${2 * r}" height="${2 * r}" rx="${(3 * u).toFixed(1)}" fill="#d8232f" stroke="${K}" stroke-width="${w}"/>` +
        `<path d="M${p(-6, 6)}V${(cy - 1 * u).toFixed(1)}A${6 * u} ${6 * u} 0 0 1 ${p(6, -1)}V${(cy + 6 * u).toFixed(1)}ZM${p(-2, 6)}V${(cy - 6 * u).toFixed(1)}M${p(2, 6)}V${(cy - 6 * u).toFixed(1)}" fill="none" stroke="${W}" stroke-width="${(2 * u).toFixed(1)}" stroke-linejoin="round"/>`;
}

/** Les trois pastilles de la Grosse Valise en main : 2 flèches et 1 cage, ou 3 flèches quand elle est sûre. */
export function suitcaseOddsSvg(sure: boolean): string {
  return `<svg viewBox="0 0 72 24" aria-hidden="true">${chance(12, 12, 10, true)}${chance(36, 12, 10, true)}${chance(60, 12, 10, sure)}</svg>`;
}

/** Valise en main : sans les petites pastilles du pictogramme, le HUD affiche les grandes. */
export function suitcaseHeldSvg(): string {
  return `<svg class="item-icon" viewBox="0 0 48 48" width="1em" height="1em" style="display:inline-block;overflow:visible" aria-hidden="true">${CASE('#ffd21f')}</svg>`;
}

/** Valise ouverte, un billet à smiley qui dépasse. */
const CASE = (c: string): string =>
  `<path d="M7 17L12 3h24l5 14z" fill="${c}" ${O}/><path d="M12.500 14l3-7h17l3 7z" fill="#8a5a1c"/>` +
  `<rect x="13" y="3" width="22" height="15" rx="2" transform="rotate(-8 24 11)" fill="#9ff0c8" stroke="${K}" stroke-width="2.4"/><circle cx="24" cy="10.500" r="5.500" fill="#fff6b0" stroke="${K}" stroke-width="1.600"/><path d="M22 9.200v.8M26 9v.8M21.300 11.800c1.400 2 4 2 5.400 0" fill="none" stroke="${K}" stroke-width="1.600" stroke-linecap="round"/>` +
  `<rect x="4" y="17" width="40" height="15" rx="3" fill="${c}" ${O}/><path d="M13 18.500v12M35 18.500v12" stroke="#8a5a1c" stroke-width="4"/><path d="M20 21h8v4h-8z" fill="${W}" stroke="${K}" stroke-width="1.800"/>`;

const ICONS: Record<ItemKind, (c: string) => string> = {
  // Piège : feuille de tract inclinée + volute de glissade.
  tract: (c) =>
    `<path d="M6 40c8 4 22 4 36-2" fill="none" ${O}/><path d="M6 40c8 4 22 4 36-2" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round"/>` +
    `<path d="M12 8l24 4-4 24-24-4z" fill="${c}" ${O}/><path d="M15 15l16 3M14 21l16 3M13 27l10 2" stroke="${W}" stroke-width="2.6" stroke-linecap="round"/>`,
  // Piège : fausse boîte « ? » fêlée (le point d'interrogation est un tracé, pas du texte).
  promesse: (c) =>
    `<path d="M24 5l17 8v20l-17 9-17-9V13z" fill="${c}" ${O}/><path d="M7 13l17 8 17-8M24 21v21" fill="none" stroke="${K}" stroke-width="2"/>` +
    `<path d="M11 20c0-4 7-4 7 0 0 3-4 3-4 6" fill="none" stroke="${W}" stroke-width="3" stroke-linecap="round"/><circle cx="14" cy="31" r="1.8" fill="${W}"/>` +
    `<path d="M30 22l4 6-3 3 4 6" fill="none" stroke="${W}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  // Projectile : camembert lancé (traits de vitesse).
  sondageExpress: (c) =>
    `<path d="M3 17h10M1 25h11M3 33h10" stroke="${K}" stroke-width="3.4" stroke-linecap="round"/>` + pie(30, 25, 14, c),
  // Projectile : camembert dans un viseur (il traque le kart devant).
  sondageGuide: (c) =>
    `<circle cx="24" cy="24" r="20" fill="none" stroke="${K}" stroke-width="3"/><path d="M24 1v9M24 38v9M1 24h9M38 24h9" stroke="${K}" stroke-width="3.4" stroke-linecap="round"/>` +
    pie(24, 24, 11, c),
  // Projectile : trois camemberts en orbite.
  tripleSondage: (c) =>
    `<ellipse cx="24" cy="25" rx="20" ry="13" fill="none" stroke="${K}" stroke-width="2.5" stroke-dasharray="4 3"/>` +
    pie(24, 13, 8, c) +
    pie(11, 32, 8, c) +
    pie(37, 32, 8, c),
  // Offensif zone : marteau de séance qui frappe.
  censure: (c) =>
    `<rect x="4" y="38" width="24" height="7" rx="2" fill="${c}" ${O}/>` +
    bar('M22 20L41 39', '#f2c48d', 4) +
    `<rect x="4" y="11" width="26" height="14" rx="3" transform="rotate(-45 17 18)" fill="${c}" ${O}/>` +
    `<rect x="12.5" y="11" width="4" height="14" transform="rotate(-45 17 18)" fill="${W}"/>` +
    `<path d="M3 33l-1 3M8 35l-3 3" stroke="${K}" stroke-width="2.5" stroke-linecap="round"/>`,
  // Offensif zone : urne + bulletin qui tombe.
  referendum: (c) =>
    `<path d="M17 3h14v14H17z" fill="${W}" ${O}/><path d="M24 7v6M21 10l3 3 3-3" fill="none" stroke="${K}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M7 19h34v24H7z" fill="${c}" ${O}/><rect x="15" y="17.5" width="18" height="4" rx="1.5" fill="${K}"/><path d="M14 31h20" stroke="${W}" stroke-width="3" stroke-linecap="round"/>`,
  // Offensif zone : pancarte « pause » (tout s'arrête devant).
  greve: (c) =>
    `<path d="M24 30v16" stroke="${K}" stroke-width="7" stroke-linecap="round"/><path d="M24 30v16" stroke="#c68642" stroke-width="3" stroke-linecap="round"/>` +
    `<rect x="5" y="4" width="38" height="28" rx="4" fill="${c}" ${O}/><rect x="15" y="10" width="6" height="16" rx="1.5" fill="${W}"/><rect x="27" y="10" width="6" height="16" rx="1.5" fill="${W}"/>`,
  // Boost : trois flèches qui fusionnent en une.
  coalition: (c) =>
    bar('M9 43L24 28M39 43L24 28M24 44V18', c, 7) +
    `<path d="M24 3l14 16H10z" fill="${c}" ${O}/>` +
    `<path d="M24 22v18" stroke="${W}" stroke-width="2.4" stroke-linecap="round"/>`,
  // Boost : flèches tournantes (on rebat les cartes) + éclair.
  remaniement: (c) =>
    `<path d="M40 22A16 16 0 0 0 11 13" fill="none" stroke="${K}" stroke-width="8" stroke-linecap="round"/><path d="M40 22A16 16 0 0 0 11 13" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"/>` +
    `<path d="M5 8l8 0 0 9z" fill="${c}" ${O}/>` +
    `<path d="M8 26A16 16 0 0 0 37 35" fill="none" stroke="${K}" stroke-width="8" stroke-linecap="round"/><path d="M8 26A16 16 0 0 0 37 35" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"/>` +
    `<path d="M43 40l-8 0 0-9z" fill="${c}" ${O}/>` +
    `<path d="M27 12l-9 13h6l-3 11 10-14h-6z" fill="${W}" stroke="${K}" stroke-width="2" stroke-linejoin="round"/>`,
  // Boost : fusée qui remonte vers le haut à droite, bandes claires, flamme.
  fusee: (c) =>
    `<g transform="rotate(45 24 24)"><path d="M18 36l6 13 6-13z" fill="#ff5a2a" ${O}/>` +
    `<path d="M15 24L6 35v6l10-5zM33 24l9 11v6l-10-5z" fill="#2f6bff" ${O}/>` +
    `<path d="M24-3c7 6 10 14 10 22 0 7-2 12-4 17H18c-2-5-4-10-4-17 0-8 3-16 10-22z" fill="${c}" ${O}/>` +
    `<path d="M24-3c4 3.5 6.5 7.5 8 12H16c1.5-4.5 4-8.5 8-12z" fill="#ff3b3b" ${O}/><circle cx="24" cy="20" r="5" fill="${W}" stroke="${K}" stroke-width="2.6"/></g>`,
  // Boost risqué : valise ouverte, et sous elle le pari (2 flèches, 1 cage).
  valise: () => CASE('#ffd21f') + chance(9, 40, 6.6, true) + chance(24, 40, 6.6, true) + chance(39, 40, 6.6, false),
  // Offensif zone, très rare : le podium à l'envers sous une cage dorée.
  revolution: (c) =>
    `<circle cx="24" cy="3" r="3.600" fill="none" stroke="${K}" stroke-width="5.600"/><circle cx="24" cy="3" r="3.600" fill="none" stroke="#ffc62e" stroke-width="2.600"/>` +
    `<path d="M7 27V20A17 13.500 0 0 1 41 20V27Z" fill="#2b3160" ${O}/>` +
    `<path d="M7.500 27V20A16.500 13 0 0 1 40.500 20V27M15.500 27V10.500M24 27V7.500M32.500 27V10.500M8 18.500H40" fill="none" stroke="#ffc62e" stroke-width="2.800"/><path d="M4 28h40" stroke="${K}" stroke-width="7.400" stroke-linecap="round"/><path d="M4 28h40" stroke="#ffc62e" stroke-width="3.200" stroke-linecap="round"/>` +
    `<path d="M4 33.500h40v6H32v8H17v-4.500H4z" fill="${c}" ${O}/><path d="M17 34v9M32 34v6" stroke="${K}" stroke-width="2.200"/>` +
    `<path d="M22.500 38.200l2.500-1.700v8" fill="none" stroke="${W}" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>`,
  // Offensif zone, très rare : un fauteuil doré entre deux flèches qui se croisent (monter, descendre).
  coupEtat: (c) =>
    `<path d="M8 45V14M40 3v31" fill="none" stroke="${K}" stroke-width="10.500"/><path d="M1 17L8 5l7 12zM33 31l7 12 7-12z" fill="${c}" ${O}/><path d="M8 43.500V15M40 4.500V33" stroke="${c}" stroke-width="5.500"/>` +
    `<path d="M15 25V13a9 9 0 0 1 18 0V25z" fill="#ffc62e" ${O}/><path d="M18.500 25V14a5.500 5.500 0 0 1 11 0V25z" fill="#c4274a"/>` +
    `<path d="M16 38v5M32 38v5" stroke="${K}" stroke-width="6.500" stroke-linecap="round"/><path d="M16 38v5M32 38v5" stroke="#ffc62e" stroke-width="2.800" stroke-linecap="round"/>` +
    `<path d="M12 23.500h5v7h14v-7h5v15H12z" fill="#ffc62e" ${O}/><path d="M17 28h14v4H17z" fill="#c4274a"/>`,
  // Défense : grande étoile qui porte l'écharpe tricolore (l'immunité), éclats autour.
  etoile: () =>
    `<path d="M24 2l6.6 14 15.4 2-11.3 10.6L37.6 44 24 36.4 10.4 44l2.9-15.4L2 18l15.4-2z" fill="#ffd23f" ${O}/>` +
    `<path d="M15 19l18 15" stroke="${K}" stroke-width="11"/><path d="M16.5 16.8l18 15" stroke="#2f6bff" stroke-width="3"/><path d="M15 19l18 15" stroke="${W}" stroke-width="3"/><path d="M13.5 21.2l18 15" stroke="#ff3b3b" stroke-width="3"/>` +
    `<path d="M5 4v7M1.5 7.5h7M43 38v7M39.5 41.5h7" stroke="${W}" stroke-width="2.6" stroke-linecap="round"/>`,
  // Défense, Coalitions : veste à deux faces (framboise ‹, indigo ›), une flèche tourne au-dessus.
  trahison: () =>
    `<path d="M15 13L4 19v13h7v13h13V18z" fill="${TEAM_COLORS.gauche}" ${O}/><path d="M33 13l11 6v13h-7v13H24V18z" fill="${TEAM_COLORS.droite}" ${O}/>` +
    `<path d="M15 13l9 13 9-13" fill="${W}" ${O}/>` +
    `<path d="M19.500 30l-4.500 4 4.500 4M28.500 30l4.500 4-4.500 4" fill="none" stroke="${W}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` +
    bar('M12 8.500C17 2 30 2 34 6.500', '#ffd23f', 3) + `<path d="M29.500 9.500l10 2-1.500-10z" fill="#ffd23f" ${O}/>`,
  // Boost : deux karts (de profil, ouverts, toutes roues dehors) attachés par un gros nœud.
  fusion: (c) =>
    `<path d="M2 37v-6h5l3-6h6l1 6h4v6zM27 37v-6h5l3-6h6l1 6h4v6z" fill="${c}" ${O}/>` +
    `<path d="M20 34h8" stroke="#ff5fa2" stroke-width="5"/>` +
    [7, 17, 32, 42].map((x) => `<circle cx="${x}" cy="38" r="4.500" fill="${K}" stroke="${W}" stroke-width="1.800"/>`).join('') +
    `<path d="M24 14L9 5v18zM24 14l15-9v18z" fill="#ff5fa2" ${O}/><circle cx="24" cy="14" r="4.500" fill="#ffd23f" ${O}/>`,
  // Défense : bouclier frappé d'un cercle d'étoiles.
  bouclier: (c) =>
    `<path d="M24 3l18 6v12c0 12-8 20-18 24C14 41 6 33 6 21V9z" fill="${c}" ${O}/>` +
    Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      return `<circle cx="${(24 + Math.sin(a) * 9).toFixed(1)}" cy="${(22 - Math.cos(a) * 9).toFixed(1)}" r="2.2" fill="#ffd23f"/>`;
    }).join(''),
  // Défense : bulle de parole en planches de bois + flèche de renvoi.
  langueDeBois: (c) =>
    `<path d="M5 8h38v24H22l-9 9v-9H5z" fill="${c}" ${O}/>` +
    `<path d="M8 16h32M8 24h32" stroke="${K}" stroke-width="1.6" opacity=".45"/>` +
    `<path d="M15 14h14a6 6 0 0 1 0 12h-7" fill="none" stroke="${W}" stroke-width="4" stroke-linecap="round"/><path d="M19 9l-5 5 5 5" fill="none" stroke="${W}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
};

/**
 * SVG inline du pictogramme d'un objet, à la couleur de sa famille.
 * `size` : pixels, ou une longueur CSS (ex. `'1em'` : suit la `font-size` du conteneur, cas du slot HUD).
 */
export function itemIconSvg(kind: ItemKind | string | null | undefined, size: number | string = 48): string {
  const k = kind && kind in ICONS ? (kind as ItemKind) : null;
  const body = k
    ? (shapeOutlines ? familyShapeSvg(ITEM_FAMILY[k]) : '') + ICONS[k](FAMILY_COLORS[ITEM_FAMILY[k]])
    : `<circle cx="24" cy="24" r="18" fill="#888" stroke="${K}" stroke-width="3"/>`;
  return `<svg class="item-icon" viewBox="0 0 48 48" width="${size}" height="${size}" style="display:inline-block;vertical-align:middle;overflow:visible;filter:drop-shadow(0 0 1.2px rgba(255,255,255,.95)) drop-shadow(0 2px 0 rgba(0,0,0,.35))" aria-hidden="true">${body}</svg>`;
}

/** Objets dotés d'un pictogramme (tous les `ItemKind`). */
export const ITEM_ICON_KINDS: readonly ItemKind[] = Object.keys(ICONS) as ItemKind[];

// ───────────── Accessibilité : forme de contour par famille (indice non coloré, mode daltonien) ─────────────

/** Forme de contour par famille : rond (projectile), triangle (piège), losange (boost), carré (défense), hexagone (spécial). */
export const FAMILY_SHAPE_PATHS: Record<PowerFamily, string> = {
  projectile: 'M24 -1a25 25 0 1 0 0.01 0z',
  piege: 'M24 -3L51 46H-3z',
  boost: 'M24 -3L51 24 24 51-3 24z',
  defense: 'M-1 -1H49V49H-1z',
  special: 'M11 -1H37L50 24 37 49H11L-2 24z',
};

let shapeOutlines = false;

/** Active / coupe les formes de contour derrière les pictogrammes (panneau Accessibilité). */
export function setItemShapeOutlines(v: boolean): void {
  shapeOutlines = v;
}

export function itemShapeOutlines(): boolean {
  return shapeOutlines;
}

/** Forme de contour d'une famille (fond sombre + liseré blanc épais), dessinée derrière le pictogramme. */
export function familyShapeSvg(f: PowerFamily): string {
  return `<path class="fam-shape fam-${f}" d="${FAMILY_SHAPE_PATHS[f]}" fill="rgba(16,19,42,.55)" stroke="${W}" stroke-width="3" stroke-linejoin="round"/>`;
}
