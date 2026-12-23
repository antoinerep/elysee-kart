/**
 * Densité des messages du HUD (Graphismes, touche G) — retour PO « les bandeaux gênent la vue » :
 * - `full`    : messages complets (bandeaux 2 lignes, fiche détaillée, journal, sous-titres, bandeau info) ;
 * - `compact` : défaut — bandeaux icône + 1 ligne, fiche réduite, fondus rapides ;
 * - `minimum` : position, tour, chrono, objet seulement (pas de bandeaux, journal, sous-titres, ticker, popups).
 * Dans tous les modes, aucun texte persistant dans la zone de vision protégée (`PROTECTED_ZONE`).
 * La classe `msg-<mode>` est posée sur la racine du HUD ; persistance localStorage.
 */
import { t } from '../i18n';

export type HudMessages = 'full' | 'compact' | 'minimum';
export const HUD_MESSAGES_ORDER: readonly HudMessages[] = ['full', 'compact', 'minimum'];
export const HUD_MESSAGES_LABELS: Record<HudMessages, string> = { full: t('gfx.messages.full'), compact: t('gfx.messages.compact'), minimum: t('gfx.messages.minimum') };
export const HUD_MESSAGES_KEY = 'elysee-kart.hudMessages';

/**
 * Zone de vision protégée (fractions de la vue de CHAQUE joueur) : là où sont la route et le kart.
 * Aucun texte persistant ne doit s'y afficher (popups ≤ 1 s exceptés, placés au-dessus).
 */
export const PROTECTED_ZONE = { x0: 1 / 3, x1: 2 / 3, y0: 0.2, y1: 0.75 } as const;

/** Rectangle (px) intersecte-t-il la zone protégée d'une vue `vw × vh` placée en (`ox`, `oy`) ? */
export function intersectsProtectedZone(
  r: { left: number; top: number; right: number; bottom: number },
  view: { x: number; y: number; w: number; h: number },
): boolean {
  if (r.right - r.left <= 0 || r.bottom - r.top <= 0) return false;
  const zx0 = view.x + view.w * PROTECTED_ZONE.x0;
  const zx1 = view.x + view.w * PROTECTED_ZONE.x1;
  const zy0 = view.y + view.h * PROTECTED_ZONE.y0;
  const zy1 = view.y + view.h * PROTECTED_ZONE.y1;
  return r.left < zx1 && r.right > zx0 && r.top < zy1 && r.bottom > zy0;
}

function load(): HudMessages {
  try {
    const v = globalThis.localStorage?.getItem(HUD_MESSAGES_KEY);
    return v === 'full' || v === 'compact' || v === 'minimum' ? v : 'compact';
  } catch {
    return 'compact';
  }
}

let current: HudMessages = load();
const listeners = new Set<(m: HudMessages) => void>();

export function getHudMessages(): HudMessages {
  return current;
}

export function setHudMessages(m: HudMessages): void {
  current = m;
  try {
    globalThis.localStorage?.setItem(HUD_MESSAGES_KEY, m);
  } catch {
    /* stockage indisponible */
  }
  listeners.forEach((fn) => fn(m));
}

export function nextHudMessages(m: HudMessages = current): HudMessages {
  return HUD_MESSAGES_ORDER[(HUD_MESSAGES_ORDER.indexOf(m) + 1) % HUD_MESSAGES_ORDER.length];
}

/** Abonnement aux changements ; renvoie la fonction de désabonnement. */
export function onHudMessagesChange(fn: (m: HudMessages) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Recharge depuis le stockage (tests). */
export function reloadHudMessages(): HudMessages {
  current = load();
  return current;
}
