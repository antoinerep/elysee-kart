/**
 * Manettes — famille reconnue d'après `Gamepad.id` et nom de chaque bouton (lettres et formes simples, aucun logo).
 * Les index du « mapping standard » sont des POSITIONS : 0 = bas, 1 = droite, 2 = gauche, 3 = haut. Sur une manette
 * Nintendo, le bouton du bas s'appelle donc B et celui de droite A (X et Y inversés de même) ; dans les menus, c'est
 * A (à droite) qui valide, comme sur la console. En course, les positions ne changent pas.
 */
export type PadKind = 'xbox' | 'playstation' | 'nintendo' | 'generic';

export interface PadButtons {
  readonly kind: PadKind;
  /** Nom affiché ('' = celui donné par le navigateur). */
  readonly name: string;
  readonly bottom: string;
  readonly right: string;
  readonly left: string;
  readonly top: string;
  readonly l1: string;
  readonly r1: string;
  readonly l2: string;
  readonly r2: string;
  readonly select: string;
  readonly start: string;
  /** Menus : index des boutons qui valident et reviennent. */
  readonly okIndex: 0 | 1;
}

const LETTERS = { bottom: 'A', right: 'B', left: 'X', top: 'Y', l1: 'LB', r1: 'RB', l2: 'LT', r2: 'RT', okIndex: 0 } as const;
const SHAPES = { bottom: '✕', right: '○', left: '□', top: '△', l1: 'L1', r1: 'R1', l2: 'L2', r2: 'R2', okIndex: 0 } as const;

/** Manette inconnue : lettres les plus répandues (celles que le jeu a toujours affichées). */
export const GENERIC_PAD: PadButtons = { kind: 'generic', name: '', ...LETTERS, select: 'Back', start: 'Start' };
const XBOX: PadButtons = { kind: 'xbox', name: 'Xbox', ...LETTERS, select: 'View', start: 'Menu' };
const PS_SHARE: PadButtons = { kind: 'playstation', name: 'PlayStation', ...SHAPES, select: 'Share', start: 'Options' };
const PS_CREATE: PadButtons = { ...PS_SHARE, select: 'Create' };
const SWITCH: PadButtons = {
  kind: 'nintendo', name: 'Nintendo Switch', bottom: 'B', right: 'A', left: 'Y', top: 'X', l1: 'L', r1: 'R', l2: 'ZL', r2: 'ZR', select: '−', start: '+', okIndex: 1,
};

/** Boutons d'une manette. `id` : « … (Vendor: 054c Product: 0ce6) » (Chrome), « 54c-ce6-… » (Firefox), nom seul (Safari). */
export function padButtons(id: string): PadButtons {
  const s = id.toLowerCase();
  const m = /vendor:\s*([0-9a-f]{1,4})\s+product:\s*([0-9a-f]{1,4})/.exec(s) ?? /^([0-9a-f]{1,4})-([0-9a-f]{1,4})-/.exec(s);
  const vendor = m ? parseInt(m[1], 16) : 0;
  const product = m ? parseInt(m[2], 16) : 0;
  // Joy-Con seul, tenu de côté : ses boutons n'ont pas les lettres de la manette complète.
  if (/joy-?con \((l|r)\)/.test(s)) return GENERIC_PAD;
  if (vendor === 0x057e || /nintendo|switch|joy-?con|^pro controller/.test(s)) return SWITCH;
  if (vendor === 0x045e || /xbox|xinput/.test(s)) return XBOX;
  if (vendor === 0x054c || /dualshock|dualsense|playstation|\bps[345]\b|^wireless controller/.test(s))
    return product === 0x0ce6 || product === 0x0df2 || s.includes('dualsense') ? PS_CREATE : PS_SHARE;
  return GENERIC_PAD;
}

/** Nom court pour les messages. */
export function padName(id: string): string {
  return padButtons(id).name || id.replace(/^[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, '').replace(/\s*\(.*$/, '').trim().slice(0, 40);
}

export const okLabel = (p: PadButtons): string => (p.okIndex === 1 ? p.right : p.bottom);
export const backLabel = (p: PadButtons): string => (p.okIndex === 1 ? p.bottom : p.right);

/** Dernière manette utilisée (aide H, écran « Commandes ») ; null tant qu'aucune ne l'a été. */
let shown: PadButtons | null = null;
export function setShownPad(p: PadButtons): void {
  shown = p;
}
export function getShownPad(): PadButtons | null {
  return shown;
}
