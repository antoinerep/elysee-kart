/**
 * Touches clavier par joueur (par `KeyboardEvent.code` = position physique → QWERTY et AZERTY).
 *
 * - Solo : tout le clavier (flèches ou WASD/ZQSD, Espace/Shift, X/E/Ctrl, C/A-physique).
 * - Écran partagé J1 : ZQSD (positions WASD) + Espace/Shift gauche (drift) + E/X (objet) + A-AZERTY/C (signature) + R.
 * - Écran partagé J2 : flèches + Shift droit / 0 du pavé (drift) + Option droite / « , » du pavé (objet)
 *   + « . » (« : » AZERTY) / « / » (« = » Mac AZERTY) / 1 du pavé (signature) + Retour arrière (replacer).
 *   DESIGN §12.1 prévoyait Ctrl droit pour l'objet de J2 : remplacé par Option droite (Ctrl+W ferme l'onglet).
 *
 * Aucun Ctrl en écran partagé : Ctrl+W (J1 accélère pendant que J2 tire) fermerait l'onglet sans possibilité
 * d'empêcher le navigateur. Les touches globales (Échap, P, H, N, M, Entrée) ne sont attribuées à aucun joueur.
 */

export interface KeyBindings {
  left: readonly string[];
  right: readonly string[];
  up: readonly string[];
  down: readonly string[];
  drift: readonly string[];
  item: readonly string[];
  signature: readonly string[];
  reset: readonly string[];
}

export type KeyScheme = 'solo' | 'p1' | 'p2';

export const SOLO_KEYS: KeyBindings = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  drift: ['Space', 'ShiftLeft', 'ShiftRight'],
  item: ['KeyX', 'KeyE', 'ControlLeft', 'ControlRight'],
  signature: ['KeyC', 'KeyQ'],
  reset: ['KeyR'],
};

export const P1_KEYS: KeyBindings = {
  left: ['KeyA'],
  right: ['KeyD'],
  up: ['KeyW'],
  down: ['KeyS'],
  drift: ['Space', 'ShiftLeft'],
  item: ['KeyE', 'KeyX'],
  signature: ['KeyQ', 'KeyC'],
  reset: ['KeyR'],
};

export const P2_KEYS: KeyBindings = {
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  up: ['ArrowUp'],
  down: ['ArrowDown'],
  drift: ['ShiftRight', 'Numpad0'],
  item: ['AltRight', 'NumpadDecimal'],
  signature: ['Period', 'Slash', 'Numpad1'],
  reset: ['Backspace'],
};

/** Touches réservées au jeu (pause, aide, minimap, son, menus) : jamais attribuées à un joueur en écran partagé. */
export const GLOBAL_KEYS: readonly string[] = ['Escape', 'KeyP', 'KeyH', 'KeyN', 'KeyM', 'KeyF', 'Enter', 'NumpadEnter', 'Tab'];

export function bindingsFor(scheme: KeyScheme): KeyBindings {
  return scheme === 'p1' ? P1_KEYS : scheme === 'p2' ? P2_KEYS : SOLO_KEYS;
}

/** Toutes les touches d'un jeu de commandes. */
export function allCodes(b: KeyBindings): string[] {
  return [...b.left, ...b.right, ...b.up, ...b.down, ...b.drift, ...b.item, ...b.signature, ...b.reset];
}

/** Touches qui doivent bloquer l'action par défaut du navigateur (défilement, recherche rapide, retour…). */
export const PREVENT_CODES: ReadonlySet<string> = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Space',
  'Slash',
  'Quote',
  'Backspace',
  'AltRight',
  'Period',
  'Numpad0',
  'Numpad1',
  'NumpadDecimal',
]);

/** Une des touches est-elle enfoncée ? */
export function anyHeld(keys: ReadonlySet<string>, codes: readonly string[]): boolean {
  for (let i = 0; i < codes.length; i++) if (keys.has(codes[i])) return true;
  return false;
}

const LABELS: Record<string, string> = {
  KeyW: 'W (Z)',
  KeyA: 'A (Q)',
  KeyS: 'S',
  KeyD: 'D',
  KeyQ: 'Q (A)',
  KeyE: 'E',
  KeyX: 'X',
  KeyC: 'C',
  KeyR: 'R',
  Space: 'Espace',
  ShiftLeft: 'Shift gauche',
  ShiftRight: 'Shift droit',
  ControlLeft: 'Ctrl',
  ControlRight: 'Ctrl droit',
  AltRight: 'Option droite',
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Period: '. (: AZERTY)',
  Slash: '/ (= AZERTY)',
  Numpad0: '0 pavé',
  Numpad1: '1 pavé',
  NumpadDecimal: ', pavé',
  Backspace: '⌫',
};

/** Libellé lisible d'un `code` (AZERTY entre parenthèses quand il diffère). */
export function keyLabel(code: string): string {
  return LABELS[code] ?? code.replace(/^Key|^Digit/, '');
}

/** `<kbd>` des premières touches d'une action (affichage aide / sélection). */
export function kbdList(codes: readonly string[], max = 2): string {
  return codes
    .slice(0, max)
    .map((c) => `<kbd>${keyLabel(c)}</kbd>`)
    .join(' / ');
}

/** Tableau HTML des commandes d'un joueur en écran partagé. */
export function splitControlsHtml(player: 0 | 1): string {
  const b = player === 0 ? P1_KEYS : P2_KEYS;
  const dirs = player === 0 ? '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> (<kbd>Z</kbd><kbd>Q</kbd><kbd>S</kbd><kbd>D</kbd> AZERTY)' : '<kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd>';
  return `<table class="split-keys">
<tr><td>Piloter</td><td>${dirs}</td></tr>
<tr><td>Drift / saut</td><td>${kbdList(b.drift)}</td></tr>
<tr><td>Objet</td><td>${kbdList(b.item)}</td></tr>
<tr><td>Signature</td><td>${kbdList(b.signature)}</td></tr>
<tr><td>Replacer</td><td>${kbdList(b.reset, 1)}</td></tr>
<tr><td>Manette</td><td>${player === 0 ? '1re manette (si 2 branchées)' : '2e manette, ou la seule branchée'}</td></tr>
</table>`;
}
