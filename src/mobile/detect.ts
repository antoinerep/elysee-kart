/** Détection du mode mobile : écran tactile « grossier », ou forçage via `?mobile=1` (et `?mobile=0` pour désactiver). */

interface DetectEnv {
  matchMedia?: (q: string) => { matches: boolean };
  navigator?: { maxTouchPoints?: number };
  location?: { search: string };
}

function env(): DetectEnv {
  return (typeof window !== 'undefined' ? window : {}) as DetectEnv;
}

/** Appareil tactile principal (pointeur grossier) ? */
export function isTouchDevice(e: DetectEnv = env()): boolean {
  const coarse = !!e.matchMedia?.('(pointer: coarse)').matches;
  const touchPoints = (e.navigator?.maxTouchPoints ?? 0) > 0;
  // Mac à trackpad : maxTouchPoints = 0. Écran tactile d'un PC avec souris : pointer fine + hover → pas mobile.
  return coarse || (touchPoints && !e.matchMedia?.('(hover: hover) and (pointer: fine)').matches);
}

/** Valeur du paramètre `?mobile=` : true (1/on), false (0/off), null (absent). */
export function mobileParam(search: string): boolean | null {
  const v = new URLSearchParams(search).get('mobile');
  if (v === null) return null;
  return !(v === '0' || v === 'false' || v === 'off');
}

/** Mode mobile actif : forçage par URL prioritaire, sinon détection. */
export function shouldUseMobile(e: DetectEnv = env()): boolean {
  const forced = mobileParam(e.location?.search ?? '');
  return forced ?? isTouchDevice(e);
}

interface PlatformEnv {
  navigator?: { userAgent?: string; platform?: string; maxTouchPoints?: number; standalone?: boolean };
  matchMedia?: (q: string) => { matches: boolean };
}

function penv(): PlatformEnv {
  return (typeof window !== 'undefined' ? window : {}) as PlatformEnv;
}

/** iPhone / iPod (pas iPad : iPadOS a une vraie API Fullscreen préfixée). */
export function isIPhone(e: PlatformEnv = penv()): boolean {
  return /iPhone|iPod/.test(e.navigator?.userAgent ?? '');
}

/** iOS / iPadOS (iPadOS 13+ se présente comme un Mac, mais avec écran tactile). */
export function isIOS(e: PlatformEnv = penv()): boolean {
  const ua = e.navigator?.userAgent ?? '';
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (e.navigator?.maxTouchPoints ?? 0) > 1);
}

/** Lancé depuis l'écran d'accueil (PWA) : `navigator.standalone` (iOS) ou display-mode standalone/fullscreen. */
export function isStandalone(e: PlatformEnv = penv()): boolean {
  if (e.navigator?.standalone === true) return true;
  return !!(e.matchMedia?.('(display-mode: standalone)').matches || e.matchMedia?.('(display-mode: fullscreen)').matches);
}
