/**
 * Pictogrammes des signatures (DESIGN §4.6) : SVG inline 2 couleurs, viewBox 32×32, lisibles à 32 px.
 * Clé = `signature.icon` (src/data/characters.ts). Couleur principale via `currentColor` → grisé en
 * recharge par CSS (`.hud-sig-icon` sans `.ready`).
 */

const A = '#ffd23f'; // couleur d'accent (2e couleur)
const ICONS: Record<string, string> = {
  // Barrière rayée + panneau STOP
  barrier: `<rect x="2" y="16" width="20" height="5" rx="1" fill="currentColor"/><path d="M6 16h4l-4 5H2zM14 16h4l-4 5h-4z" fill="${A}"/><rect x="3" y="21" width="2" height="8" fill="currentColor"/><polygon points="24,6 28,6 31,9 31,13 28,16 24,16 21,13 21,9" fill="${A}"/><rect x="25.5" y="16" width="1.5" height="13" fill="currentColor"/>`,
  // Téléphone + éclair
  phoneFlash: `<rect x="8" y="4" width="14" height="25" rx="3" fill="currentColor"/><rect x="10" y="7" width="10" height="17" fill="#10132a"/><path d="M17 8l-5 8h4l-2 7 6-9h-4z" fill="${A}"/>`,
  // « 49.3 » sur une flèche
  arrow493: `<path d="M2 11h20V5l9 11-9 11v-6H2z" fill="currentColor"/><text x="11" y="19.5" font-size="8.5" font-weight="900" text-anchor="middle" fill="${A}" font-family="system-ui,sans-serif">49.3</text>`,
  // Chronomètre + éclair
  stopwatch: `<circle cx="16" cy="18" r="11" fill="currentColor"/><rect x="13" y="2" width="6" height="4" rx="1" fill="currentColor"/><path d="M17 10l-5 9h4l-2 7 6-10h-4z" fill="${A}"/>`,
  // Sifflet + feu rouge
  whistle: `<path d="M3 14h14a7 7 0 1 1-7 7H3z" fill="currentColor"/><rect x="22" y="2" width="8" height="18" rx="2" fill="#10132a" stroke="currentColor" stroke-width="1.5"/><circle cx="26" cy="7" r="2.6" fill="#ff3b3b"/><circle cx="26" cy="14.5" r="2.6" fill="${A}" opacity=".35"/>`,
  // Tapis rouge déroulé
  carpet: `<path d="M2 26l10-18h8l10 18z" fill="#e1000f"/><circle cx="16" cy="8" r="4" fill="currentColor"/><path d="M5 26h22" stroke="${A}" stroke-width="2"/>`,
  // Silhouette de kart translucide
  hologram: `<path d="M4 22l3-8h14l6 5v3z" fill="currentColor" opacity=".45"/><circle cx="16" cy="10" r="4" fill="currentColor" opacity=".45"/><circle cx="9" cy="24" r="3" fill="${A}"/><circle cx="23" cy="24" r="3" fill="${A}"/><path d="M2 6l4 2M30 6l-4 2" stroke="${A}" stroke-width="1.5"/>`,
  // Cercle de 12 étoiles
  euStars: Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return `<circle cx="${(16 + Math.sin(a) * 11).toFixed(1)}" cy="${(16 - Math.cos(a) * 11).toFixed(1)}" r="2.2" fill="${A}"/>`;
  }).join('') + `<circle cx="16" cy="16" r="6" fill="currentColor"/>`,
  // Cloche à fromage
  cheese: `<path d="M5 22a11 11 0 0 1 22 0z" fill="currentColor" opacity=".8"/><circle cx="16" cy="9" r="2" fill="currentColor"/><path d="M10 22l6-6 6 6z" fill="${A}"/><rect x="3" y="22" width="26" height="3" rx="1" fill="currentColor"/>`,
  // Gros livre en arc
  book: `<path d="M3 26C8 8 20 4 29 8" stroke="${A}" stroke-width="2" stroke-dasharray="3 2" fill="none"/><rect x="18" y="16" width="12" height="13" rx="1" fill="currentColor"/><rect x="20" y="18" width="2" height="9" fill="${A}"/>`,
  // Pupitre + ondes
  lectern: `<path d="M5 12h12l-2 5h-8z" fill="currentColor"/><rect x="9.5" y="17" width="3" height="11" fill="currentColor"/><rect x="5" y="27" width="12" height="2" fill="currentColor"/><path d="M21 8a10 10 0 0 1 0 14M25 5a14 14 0 0 1 0 20" stroke="${A}" stroke-width="2" fill="none"/>`,
  // Mégaphone + barrière
  megaphone: `<path d="M3 8h4l12-5v16L7 14H3z" fill="currentColor"/><rect x="2" y="22" width="28" height="4" fill="${A}"/><rect x="4" y="26" width="2" height="4" fill="currentColor"/><rect x="26" y="26" width="2" height="4" fill="currentColor"/>`,
  // Ceinture noire nouée
  blackBelt: `<rect x="2" y="12" width="28" height="6" rx="1" fill="#111"/><path d="M16 15l-5 13h4l2-6 2 6h4z" fill="#111"/><circle cx="16" cy="15" r="3.5" fill="#111" stroke="currentColor" stroke-width="1.5"/>`,
  // Flèche + bouclier, moitiés rouge et bleue
  arrowShield: `<path d="M16 3l11 4v8c0 7-5 12-11 14C10 27 5 22 5 15V7z" fill="#0066cc"/><path d="M16 3v26C10 27 5 22 5 15V7z" fill="#e53d40"/><path d="M11 19l5-9 5 9h-3v5h-4v-5z" fill="#fff"/>`,
  // Losange des mains
  raute: `<path d="M16 6l10 10-10 10L6 16z" fill="none" stroke="currentColor" stroke-width="3"/><path d="M16 11l5 5-5 5-5-5z" fill="${A}"/>`,
  // Petit avion + caisse
  plane: `<path d="M3 10h18l6-4h2l-3 6 3 2h-2l-4-1H8l-3 3H3l2-4z" fill="currentColor"/><rect x="11" y="20" width="9" height="9" fill="${A}"/><path d="M11 20l9 9M20 20l-9 9" stroke="#7a4b12" stroke-width="1.2"/><path d="M15.5 14v6" stroke="currentColor" stroke-width="1" stroke-dasharray="1.5 1.5"/>`,
  // Courbe qui descend puis remonte
  curve: `<path d="M3 4v24h26" stroke="currentColor" stroke-width="2.5" fill="none"/><path d="M7 7c5 0 5 14 10 14 4 0 5-6 8-10" stroke="${A}" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M20 10l8-4 1 9z" fill="${A}"/>`,
  // Cadre photo vide
  emptyFrame: `<rect x="3" y="5" width="26" height="20" rx="1" fill="none" stroke="${A}" stroke-width="4"/><path d="M12 21c0-5 1.5-6 4-6s4 1 4 6" stroke="currentColor" stroke-width="1.8" stroke-dasharray="2 1.8" fill="none"/><circle cx="16" cy="12" r="2.6" stroke="currentColor" stroke-width="1.8" stroke-dasharray="2 1.8" fill="none"/><path d="M11 25l-3 5M21 25l3 5" stroke="currentColor" stroke-width="2.5"/>`,
  // Maisonnette
  house: `<path d="M16 3L2 15h4v14h20V15h4z" fill="currentColor"/><rect x="22" y="4" width="4" height="7" fill="currentColor"/><rect x="13" y="19" width="6" height="10" fill="${A}"/><rect x="8.5" y="17" width="3" height="4" fill="${A}"/><rect x="20.5" y="17" width="3" height="4" fill="${A}"/>`,
  // Deux croches et une onde
  songNotes: `<path d="M11 6l14-3v17" stroke="currentColor" stroke-width="2.5" fill="none"/><path d="M11 6v17" stroke="currentColor" stroke-width="2.5"/><path d="M11 9.5l14-3" stroke="currentColor" stroke-width="3"/><ellipse cx="8" cy="23" rx="4" ry="3" fill="currentColor"/><ellipse cx="22" cy="20" rx="4" ry="3" fill="currentColor"/><path d="M3 29c4-3 7 2 11 0s7 2 15-1" stroke="${A}" stroke-width="2.2" fill="none"/>`,
  // Lune à cratères et traces de glissade
  moon: `<circle cx="16" cy="12" r="10" fill="currentColor"/><circle cx="12.5" cy="9" r="2.4" fill="#10132a" opacity=".45"/><circle cx="19.5" cy="13" r="3" fill="#10132a" opacity=".45"/><circle cx="13" cy="17" r="1.6" fill="#10132a" opacity=".45"/><path d="M3 26c4-3 6 3 10 0s6 3 10 0 4 1 6 0M7 30.500c3-2 5 2 8 0s5 2 9 0" stroke="${A}" stroke-width="2" fill="none"/>`,
  // Barque et ses rames sur l'eau
  rowboat: `<path d="M3 15h26c-1 6-4 9-8 9H11c-4 0-7-3-8-9z" fill="currentColor"/><path d="M12 5l-7 21M20 5l7 21" stroke="${A}" stroke-width="2.2"/><path d="M2 28c3-2 5 2 8 0s5 2 8 0 5 2 8 0 3 1 4 0" stroke="${A}" stroke-width="2" fill="none"/>`,
  // Cœur dans un bouclier crénelé
  braveHeart: `<path d="M4 4h5v3h4V4h6v3h4V4h5v13c0 6-5 10-12 13C9 27 4 23 4 17z" fill="currentColor"/><path d="M16 24c-5-4-7-6.500-7-9.500a3.600 3.600 0 0 1 7-1.200 3.600 3.600 0 0 1 7 1.200c0 3-2 5.500-7 9.500z" fill="${A}"/>`,
  // Basket et traits de vitesse
  sneaker: `<path d="M9 7l6 2c1 5 5 7 11 8 3 .5 4 2 4 5H9z" fill="currentColor"/><path d="M9 23h21v3H9z" fill="${A}"/><path d="M15 12l4-2M17 15l4-2.500M20 17l3-3" stroke="${A}" stroke-width="1.800"/><path d="M1 11h5M1 16h5M1 21h5" stroke="${A}" stroke-width="2.200"/>`,
  // Tracteur de profil
  tractor: `<path d="M8 5h9v8h9l2 9H8z" fill="currentColor"/><rect x="10.500" y="7.500" width="4.500" height="5" fill="#10132a" opacity=".45"/><path d="M23 13V6" stroke="currentColor" stroke-width="2.500"/><circle cx="10" cy="21" r="8" fill="currentColor" stroke="${A}" stroke-width="2.500"/><circle cx="10" cy="21" r="2.800" fill="${A}"/><circle cx="25" cy="24.500" r="4.500" fill="currentColor" stroke="${A}" stroke-width="2"/>`,
  // Disque en trois tiers : deux pleins, un accentué
  twoThirds: `<path d="M16 16V3a13 13 0 1 0 11.300 19.500z" fill="currentColor"/><path d="M18 14.500V2.500a13 13 0 0 1 10.500 18z" fill="${A}"/><path d="M16 16L4.700 22.500" stroke="#10132a" stroke-width="2" opacity=".6"/>`,
  // Pièce au cœur, et flèches vers tout le monde
  sharedCoin: `<circle cx="16" cy="16" r="9" fill="currentColor"/><path d="M16 21c-3.500-2.800-4.800-4.300-4.800-6.300a2.500 2.500 0 0 1 4.800-.8 2.500 2.500 0 0 1 4.800.8c0 2-1.300 3.500-4.800 6.300z" fill="${A}"/><path d="M16 1l3 4h-6zM16 31l3-4h-6zM1 16l4-3v6zM31 16l-4-3v6z" fill="${A}"/>`,
  // Fauteuil vide et flèche de sortie
  emptyChair: `<path d="M5 4h9v11h6v5H5z" fill="currentColor"/><path d="M12 20v5M5 28l7-3 7 3" stroke="currentColor" stroke-width="2.500" fill="none"/><path d="M19 8h6V4l6 6-6 6v-4h-6z" fill="${A}"/>`,
  // Pédale à nervures et jauge à crans
  pedalReserve: `<path d="M3 26L9 4h10l-4 22z" fill="currentColor"/><path d="M8.500 9h8M7.300 13.500h8M6.200 18h8" stroke="#10132a" stroke-width="2" opacity=".55"/><path d="M2 29h16" stroke="currentColor" stroke-width="2.500"/><path d="M22 27h8M22 22h8M22 17h8" stroke="${A}" stroke-width="3.200"/><path d="M22 12h8M22 7h8" stroke="currentColor" stroke-width="3.200" opacity=".4"/>`,
  // Deux cercles verts autour d'une flamme barrée
  sobriety: `<path d="M16 6c4 4 5 7 4 10a4.200 4.200 0 0 1-8 0c-.600-2 .5-3.500 1.500-4.500.5 1.500 1 2 1.500 2 .5-2.500-.500-4.500 1-7.500z" fill="${A}"/><circle cx="8.500" cy="16" r="6.500" fill="none" stroke="currentColor" stroke-width="2.800"/><circle cx="23.500" cy="16" r="6.500" fill="none" stroke="currentColor" stroke-width="2.800"/><path d="M6 28L26 4" stroke="#ff5a4d" stroke-width="2.600"/>`,
  // Brebis de profil, tête claire
  sheep: `<path d="M9 25v4M13 26v3M20 26v3M24 25v4" stroke="${A}" stroke-width="2.400"/><path d="M8 14a4 4 0 0 1 5-4 5 5 0 0 1 8 0 4.500 4.500 0 0 1 6 5 4.500 4.500 0 0 1-1 8 5 5 0 0 1-7 2 5 5 0 0 1-7 0 5 5 0 0 1-6-4z" fill="currentColor"/><ellipse cx="7" cy="14" rx="4.500" ry="3.600" fill="${A}" transform="rotate(20 7 14)"/><circle cx="6" cy="13" r=".900" fill="#10132a"/><path d="M10 10l3-3" stroke="${A}" stroke-width="2.600" stroke-linecap="round"/>`,
  // Enveloppe cachetée et traits de vitesse
  envelope: `<rect x="8" y="7" width="22" height="17" rx="1.500" fill="currentColor"/><path d="M8.500 8l10.500 9L29.500 8M8.500 23.500l7.500-8M29.500 23.500l-7.500-8" stroke="#10132a" stroke-width="1.800" opacity=".6" fill="none"/><circle cx="19" cy="17.500" r="3.200" fill="${A}"/><path d="M1 11h4M1 16h4M1 21h4" stroke="${A}" stroke-width="2.200"/>`,
  // Deux karts reliés par une chaîne
  tow: `<rect x="1" y="19" width="9" height="6" rx="1.500" fill="currentColor"/><rect x="22" y="19" width="9" height="6" rx="1.500" fill="currentColor"/><circle cx="3.500" cy="27" r="2.200" fill="currentColor"/><circle cx="8" cy="27" r="2.200" fill="currentColor"/><circle cx="24.500" cy="27" r="2.200" fill="currentColor"/><circle cx="29" cy="27" r="2.200" fill="currentColor"/><path d="M10 21.500h12" stroke="${A}" stroke-width="3" stroke-dasharray="3.200 1.400"/><path d="M11 10h9V6l7 6-7 6v-4h-9z" fill="${A}"/>`,
  // Roue et gerbe d'étincelles, ×2
  driftSparks: `<circle cx="10" cy="20" r="8.500" fill="currentColor"/><circle cx="10" cy="20" r="3.400" fill="#10132a" opacity=".5"/><path d="M19 22l10 5M20 17l11-1M17 12l8-8M20 27l5 3" stroke="${A}" stroke-width="2.600" stroke-linecap="round"/><path d="M27 7l1 2.500 2.500 1-2.500 1-1 2.500-1-2.500-2.500-1 2.500-1z" fill="${A}"/>`,
  // Papillon
  butterfly: `<path d="M15 15C11 5 2 4 2 10c0 5 5 7 12 7-6 1-9 4-7 8 2 3 7 0 8-7zM17 15c4-10 13-11 13-5 0 5-5 7-12 7 6 1 9 4 7 8-2 3-7 0-8-7z" fill="currentColor"/><circle cx="7.500" cy="10.500" r="2.300" fill="${A}"/><circle cx="24.500" cy="10.500" r="2.300" fill="${A}"/><path d="M16 10v17" stroke="${A}" stroke-width="2.800" stroke-linecap="round"/><path d="M16 10l-3-6M16 10l3-6" stroke="${A}" stroke-width="1.500"/>`,
  // Plume qui écrit, devant un bouclier esquissé
  quill: `<path d="M28 2C16 3 9 10 8 21l3 1C20 20 27 14 28 2z" fill="currentColor"/><path d="M25 5C17 10 11 17 6 28" stroke="${A}" stroke-width="2" fill="none"/><path d="M3 29h16" stroke="${A}" stroke-width="2.600" stroke-linecap="round"/><path d="M14 13l6 1M11 17.500l6 .500" stroke="#10132a" stroke-width="1.300" opacity=".5"/>`,
  // Flûte de pan et ondes calmes
  peaceWave: `<path d="M9 9v17M13.500 9v14M18 9v11M22.500 9v8" stroke="currentColor" stroke-width="3.600" stroke-linecap="round"/><path d="M7 13.500h18" stroke="${A}" stroke-width="2.600" stroke-linecap="round"/><path d="M19 27c3-1 5.500-3 7-6M23.500 30.500c3-1.500 5-4 6.500-7.500" stroke="${A}" stroke-width="2.200" stroke-linecap="round" fill="none"/>`,
  // Boomerang et flèche de retour
  boomerang: `<path d="M5 26L14 9c1-2 3-2 4 0l3 5.500-3.500 2L16 14 9.500 28c-2 2-5.500.500-4.500-2z" fill="currentColor"/><path d="M17.500 16.500l3.500-2 6 10c1 2.500-2 4-3.800 2.300z" fill="currentColor"/><path d="M20 4c6 0 9.500 5 8.500 11M24.800 13.200l3.600 2.600 2.800-3.400" stroke="${A}" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  // Visage qui rit aux éclats
  laugh: `<circle cx="16" cy="16" r="13" fill="currentColor"/><path d="M7.500 12.500l3.500-3 3.500 3M17.500 12.500l3.500-3 3.500 3" stroke="#10132a" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M7.500 17h17c0 5.500-3.500 9-8.500 9s-8.500-3.500-8.500-9z" fill="#10132a"/><path d="M11 23.500c1.500-2 8.500-2 10 0-1.200 1.600-3 2.500-5 2.500s-3.800-.900-5-2.500z" fill="${A}"/>`,
  // Paume levée dans un panneau rond
  palmStop: `<circle cx="16" cy="16" r="13.500" fill="none" stroke="${A}" stroke-width="2.600"/><path d="M11 25c-1-1-3.500-5-4-6.500-.400-1.500 1.500-2 2.300-.800L11 20V9.500a1.300 1.300 0 0 1 2.600 0V15h.6V7.500a1.300 1.300 0 0 1 2.600 0V15h.6V8.500a1.300 1.300 0 0 1 2.600 0V15.500h.6v-4a1.300 1.300 0 0 1 2.600 0V19c0 3-1 5-2.200 6z" fill="currentColor"/>`,
  // Deux ailes et une flèche vers le haut
  wings: `<path d="M13 22C6 22 2 16 1.500 7c3 2 5 2.500 11.500 4zM19 22c7 0 11-6 11.500-15-3 2-5 2.500-11.500 4z" fill="currentColor"/><path d="M4 12c3 1.500 5.500 2 9 2.500M7 17c2 .800 4 1 6 1M28 12c-3 1.500-5.500 2-9 2.500M25 17c-2 .800-4 1-6 1" stroke="#10132a" stroke-width="1.300" opacity=".5" fill="none"/><path d="M16 29V6M12 10l4-5 4 5" stroke="${A}" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  // Deux mains qui se serrent, deux manches
  handshake: `<path d="M1 9l6-2 4 12-6 3zM31 9l-6-2-4 12 6 3z" fill="${A}"/><path d="M8.500 9l5-1.500 3 1.500 3-1.500 4.500 1.500-2.500 9-4.500 5c-1.500 1.500-3 1.200-4 0l-6-6z" fill="currentColor"/><path d="M16.500 9l-4 4c1.500 2 3.500 1.500 5 0l4.500 4.500M15 19l3 3M12.500 20.500l2.500 2.500" stroke="#10132a" stroke-width="1.500" stroke-linecap="round" fill="none" opacity=".6"/>`,
  // Accordéon ouvert : deux caisses et un soufflet
  accordion: `<rect x="1.500" y="7" width="7" height="18" rx="1.500" fill="currentColor"/><rect x="23.500" y="7" width="7" height="18" rx="1.500" fill="currentColor"/><path d="M9.500 8.500l2.200 2 2.200-2 2.200 2 2.200-2 2.200 2 2-2v15l-2-2-2.200 2-2.200-2-2.200 2-2.200-2-2.200 2z" fill="${A}"/><path d="M11.700 10.500v11M16.100 10.500v11M20.500 10.500v11" stroke="#10132a" stroke-width="1.200" opacity=".5"/><path d="M5 10.500h.010M5 14.200h.010M5 17.800h.010M5 21.500h.010M27 10.500h.010M27 14.200h.010M27 17.800h.010M27 21.500h.010" stroke="#10132a" stroke-width="2.200" stroke-linecap="round"/>`,
  // Pente douce et flèche qui monte
  risingArrow: `<path d="M2 29L30 29V17C22 18 12 22 2 29z" fill="currentColor"/><path d="M3 21C12 19 19 14 26 5.500M18.500 5l8-.500.5 8" stroke="${A}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  // Guichet de péage, barrière levée et grosse pièce
  tollBooth: `<path d="M2 9l7-5 7 5v3H2z" fill="currentColor"/><path d="M3.500 13h11v16h-11z" fill="currentColor"/><rect x="6" y="15" width="6" height="5.500" fill="#10132a" opacity=".5"/><path d="M15 22L27 5.500" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="22.500" r="6.500" fill="${A}"/><circle cx="24" cy="22.500" r="3.600" fill="none" stroke="#10132a" stroke-width="1.400" opacity=".55"/>`,
};

/** SVG inline d'un pictogramme (repli : étoile générique). */
export function signatureIconSvg(icon: string | undefined, size = 32): string {
  const body = (icon && ICONS[icon]) || `<path d="M16 3l4 9 9 1-7 6 2 10-8-5-8 5 2-10-7-6 9-1z" fill="currentColor"/>`;
  return `<svg class="sig-icon" viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">${body}</svg>`;
}

export const SIGNATURE_ICON_IDS: readonly string[] = Object.keys(ICONS);
