/**
 * Touches clavier par joueur (par `KeyboardEvent.code` = position PHYSIQUE → mêmes doigts en QWERTY et AZERTY).
 * Les libellés affichés suivent la disposition réelle (`navigator.keyboard.getLayoutMap()`, sinon AZERTY
 * supposé sur un navigateur en français) : `keyLabel('KeyQ')` = « A » en AZERTY, « Q » en QWERTY.
 *
 * Disposition 2 joueurs (retour PO « touches plus pratiques à 2 sur le même clavier », pensée MacBook AZERTY) :
 * - aucune touche modificatrice (Maj / Option / Ctrl / Cmd : raccourcis système, Ctrl+W ferme l'onglet,
 *   Maj+Option bloquent d'autres touches sur certains claviers) ;
 * - chaque main reste sur sa zone, toutes les actions sous les doigts sans déplacer la main ;
 * - J1 (main gauche) : Z Q S D + Espace (pouce) drift, A objet, E signature, R replacer (+ X objet, C signature
 *   comme en solo) ;
 * - J2, préréglage « IJKL » (défaut) : I J K L + M drift (auriculaire), U objet, O signature, Y replacer —
 *   miroir exact de J1, touches pleine taille de la rangée de repos. Sur MacBook les flèches sont des
 *   demi-touches collées à Maj/Option : impossible d'y garder drift + objet sans se tordre la main ;
 * - J2, préréglage « flèches » : ← ↑ ↓ → + = drift, : objet, ; signature, ⌫ replacer (+ pavé numérique 0 . 1).
 *
 * Touches globales (pause, aide, minimap, son, graphismes, bandeau info, photo, menus, émotes en ligne) :
 * jamais attribuées à un joueur (`GLOBAL_KEYS`). Réattribution par joueur : écran « Commandes »
 * (src/ui/ControlsScreen.ts), sauvegardée dans localStorage `elysee-kart.keys.v1`.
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

export type KeyAction = keyof KeyBindings;
export type KeyScheme = 'solo' | 'p1' | 'p2';
/** Préréglage du joueur 2 en écran partagé. */
export type P2Preset = 'ijkl' | 'arrows';

/** Actions dans l'ordre d'affichage + libellés. */
export const KEY_ACTIONS: readonly KeyAction[] = ['up', 'down', 'left', 'right', 'drift', 'item', 'signature', 'reset'];
export const KEY_ACTION_LABELS: Record<KeyAction, string> = {
  up: 'Accélérer',
  down: 'Freiner / reculer',
  left: 'Gauche',
  right: 'Droite',
  drift: 'Drift / saut',
  item: 'Objet',
  signature: 'Signature',
  reset: 'Se replacer',
};

export const SOLO_KEYS: KeyBindings = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  drift: ['Space', 'ShiftLeft', 'ShiftRight'],
  item: ['KeyX', 'KeyQ'],
  signature: ['KeyC', 'KeyE'],
  reset: ['KeyR'],
};

export const P1_KEYS: KeyBindings = {
  left: ['KeyA'],
  right: ['KeyD'],
  up: ['KeyW'],
  down: ['KeyS'],
  drift: ['Space'],
  item: ['KeyQ', 'KeyX'],
  signature: ['KeyE', 'KeyC'],
  reset: ['KeyR'],
};

export const P2_KEYS_IJKL: KeyBindings = {
  left: ['KeyJ'],
  right: ['KeyL'],
  up: ['KeyI'],
  down: ['KeyK'],
  drift: ['Semicolon'],
  item: ['KeyU'],
  signature: ['KeyO'],
  reset: ['KeyY'],
};

export const P2_KEYS_ARROWS: KeyBindings = {
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  up: ['ArrowUp'],
  down: ['ArrowDown'],
  drift: ['Slash', 'Numpad0'],
  item: ['Period', 'NumpadDecimal'],
  signature: ['Comma', 'Numpad1'],
  reset: ['Backspace'],
};

export const P2_PRESETS: Record<P2Preset, KeyBindings> = { ijkl: P2_KEYS_IJKL, arrows: P2_KEYS_ARROWS };
export const P2_PRESET_LABELS: Record<P2Preset, string> = { ijkl: 'J2 sur I J K L', arrows: 'J2 aux flèches' };
export const DEFAULT_P2_PRESET: P2Preset = 'ijkl';
/** Préréglage J2 par défaut (compatibilité). */
export const P2_KEYS: KeyBindings = P2_KEYS_IJKL;

/** Touches réservées au jeu : jamais attribuées à un joueur (réattribution refusée). */
export const GLOBAL_KEYS: readonly string[] = [
  'Escape',
  'KeyP',
  'KeyH',
  'KeyN',
  'KeyM',
  'KeyF',
  'KeyG',
  'KeyB',
  'KeyV',
  'Enter',
  'NumpadEnter',
  'Tab',
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
];
const GLOBAL_LABELS: Record<string, string> = {
  Escape: 'pause',
  KeyP: 'pause',
  KeyH: 'aide',
  KeyN: 'minimap',
  KeyM: 'réglages du son',
  KeyF: 'mode photo',
  KeyG: 'graphismes',
  KeyB: 'bandeau info',
  KeyV: 'partage d’écran',
  Enter: 'valider',
  NumpadEnter: 'valider',
  Tab: 'navigateur',
  Digit1: 'émotes en ligne',
  Digit2: 'émotes en ligne',
  Digit3: 'émotes en ligne',
  Digit4: 'émotes en ligne',
};

/** Touche modificatrice / système (interdite : raccourcis du navigateur et de macOS). */
export function isModifierCode(code: string): boolean {
  return /^(Shift|Control|Alt|Meta|OS|CapsLock|Fn)/.test(code) || code === 'ContextMenu';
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
  'Comma',
  'Semicolon',
  'BracketLeft',
  'BracketRight',
  'Numpad0',
  'Numpad1',
  'NumpadDecimal',
]);

/** Une des touches est-elle enfoncée ? */
export function anyHeld(keys: ReadonlySet<string>, codes: readonly string[]): boolean {
  for (let i = 0; i < codes.length; i++) if (keys.has(codes[i])) return true;
  return false;
}

// ───────────────────────── Configuration (préréglage, réattribution, gaz auto) ─────────────────────────

export const KEYS_STORAGE_KEY = 'elysee-kart.keys.v1';

export interface KeyConfig {
  preset: P2Preset;
  p1: KeyBindings;
  p2: KeyBindings;
  /** Gaz automatique par joueur (J1 = solo aussi) : accélère tant que « freiner » n'est pas maintenu. */
  autoGas: [boolean, boolean];
}

function cloneBindings(b: KeyBindings): KeyBindings {
  return {
    left: [...b.left],
    right: [...b.right],
    up: [...b.up],
    down: [...b.down],
    drift: [...b.drift],
    item: [...b.item],
    signature: [...b.signature],
    reset: [...b.reset],
  };
}

export function defaultKeyConfig(preset: P2Preset = DEFAULT_P2_PRESET): KeyConfig {
  return { preset, p1: cloneBindings(P1_KEYS), p2: cloneBindings(P2_PRESETS[preset]), autoGas: [false, false] };
}

function validBindings(v: unknown, fallback: KeyBindings): KeyBindings {
  const out = cloneBindings(fallback);
  if (!v || typeof v !== 'object') return out;
  const o = v as Record<string, unknown>;
  for (const a of KEY_ACTIONS) {
    const list = o[a];
    if (Array.isArray(list) && list.length > 0 && list.every((c) => typeof c === 'string' && c.length > 0 && c.length < 32 && !isModifierCode(c) && !GLOBAL_KEYS.includes(c)))
      (out as Record<KeyAction, readonly string[]>)[a] = list.slice(0, 4) as string[];
  }
  return out;
}

/** Lit une configuration sérialisée (tolérante : valeurs invalides → défaut). */
export function parseKeyConfig(raw: string | null): KeyConfig {
  if (!raw) return defaultKeyConfig();
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    const preset: P2Preset = o.preset === 'arrows' ? 'arrows' : 'ijkl';
    const ag = Array.isArray(o.autoGas) ? o.autoGas : [];
    return {
      preset,
      p1: validBindings(o.p1, P1_KEYS),
      p2: validBindings(o.p2, P2_PRESETS[preset]),
      autoGas: [ag[0] === true, ag[1] === true],
    };
  } catch {
    return defaultKeyConfig();
  }
}

function loadConfig(): KeyConfig {
  try {
    return parseKeyConfig(globalThis.localStorage?.getItem(KEYS_STORAGE_KEY) ?? null);
  } catch {
    return defaultKeyConfig();
  }
}

let config: KeyConfig = loadConfig();
const listeners = new Set<() => void>();

export function getKeyConfig(): KeyConfig {
  return config;
}

/** Remplace la configuration (sauvegarde + notification des abonnés : Input, aides à l'écran). */
export function setKeyConfig(c: KeyConfig): void {
  config = c;
  try {
    globalThis.localStorage?.setItem(KEYS_STORAGE_KEY, JSON.stringify(c));
  } catch {
    /* stockage indisponible */
  }
  notifyKeys();
}

function notifyKeys(): void {
  listeners.forEach((fn) => fn());
}

/** Abonnement aux changements de touches (ou de disposition détectée) ; renvoie la fonction de désabonnement. */
export function onKeysChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Recharge depuis le stockage (tests). */
export function reloadKeyConfig(): KeyConfig {
  config = loadConfig();
  notifyKeys();
  return config;
}

/** Change le préréglage de J2 (ses touches reviennent à celles du préréglage). */
export function withPreset(c: KeyConfig, preset: P2Preset): KeyConfig {
  return { ...c, preset, p2: cloneBindings(P2_PRESETS[preset]) };
}

/** Touches par défaut d'un joueur (0 = J1, 1 = J2) ou des deux (player absent). */
export function withDefaults(c: KeyConfig, player?: 0 | 1): KeyConfig {
  return {
    ...c,
    p1: player === 1 ? c.p1 : cloneBindings(P1_KEYS),
    p2: player === 0 ? c.p2 : cloneBindings(P2_PRESETS[c.preset]),
  };
}

export interface RebindResult {
  config: KeyConfig;
  ok: boolean;
  /** Raison d'un refus (touche réservée / modificatrice). */
  reason?: string;
  /** Conflit résolu : la touche a été retirée de cette action (et l'ancienne touche lui a été donnée si elle n'en avait plus). */
  conflict?: { player: 0 | 1; action: KeyAction };
}

/** Pourquoi une touche ne peut pas être attribuée (null = autorisée). */
export function rejectReason(code: string): string | null {
  if (isModifierCode(code)) return 'touche modificatrice (raccourcis système)';
  if (GLOBAL_KEYS.includes(code)) return `réservée (${GLOBAL_LABELS[code] ?? 'jeu'})`;
  return null;
}

/** Qui utilise déjà `code` (hors `skip`) ? */
export function findConflict(c: KeyConfig, code: string, skip?: { player: 0 | 1; action: KeyAction }): { player: 0 | 1; action: KeyAction } | null {
  for (const p of [0, 1] as const) {
    const b = p === 0 ? c.p1 : c.p2;
    for (const a of KEY_ACTIONS) {
      if (skip && skip.player === p && skip.action === a) continue;
      if (b[a].includes(code)) return { player: p, action: a };
    }
  }
  return null;
}

/**
 * Attribue `code` comme touche UNIQUE de `action` pour `player`. Touche réservée / modificatrice → refus.
 * Conflit (déjà utilisée par une autre action, de ce joueur ou de l'autre) → la touche lui est retirée ;
 * si cette action n'a plus aucune touche, elle reçoit l'ancienne touche principale (échange).
 */
export function rebind(c: KeyConfig, player: 0 | 1, action: KeyAction, code: string): RebindResult {
  const why = rejectReason(code);
  if (why) return { config: c, ok: false, reason: why };
  const p1 = cloneBindings(c.p1) as Record<KeyAction, string[]>;
  const p2 = cloneBindings(c.p2) as Record<KeyAction, string[]>;
  const mine = player === 0 ? p1 : p2;
  const old = mine[action][0];
  const conflict = findConflict(c, code, { player, action });
  if (conflict) {
    const other = conflict.player === 0 ? p1 : p2;
    other[conflict.action] = other[conflict.action].filter((k) => k !== code);
    if (other[conflict.action].length === 0 && old && old !== code) other[conflict.action] = [old];
  }
  mine[action] = [code];
  return { config: { ...c, p1, p2 }, ok: true, conflict: conflict ?? undefined };
}

/** Toutes les collisions de touches entre deux jeux (pour les tests et l'écran Commandes). */
export function collisions(a: KeyBindings, b: KeyBindings): string[] {
  const sb = new Set(allCodes(b));
  return allCodes(a).filter((k) => sb.has(k));
}

/**
 * Touches du solo : les touches de J1 (réattribution comprise) + les touches solo par défaut (flèches, Maj…)
 * qui ne servent pas déjà à une autre action de J1.
 */
export function soloBindings(p1: KeyBindings): KeyBindings {
  const used = new Set(allCodes(p1));
  const out = {} as Record<KeyAction, string[]>;
  for (const a of KEY_ACTIONS) {
    const list = [...p1[a]];
    for (const k of SOLO_KEYS[a]) if (!list.includes(k) && !used.has(k)) list.push(k);
    out[a] = list;
  }
  return out;
}

export function bindingsFor(scheme: KeyScheme, c: KeyConfig = config): KeyBindings {
  return scheme === 'p1' ? c.p1 : scheme === 'p2' ? c.p2 : soloBindings(c.p1);
}

// ───────────────────────── Libellés (disposition réelle) ─────────────────────────

const SPECIAL: Record<string, string> = {
  Space: 'Espace',
  ShiftLeft: 'Maj gauche',
  ShiftRight: 'Maj droite',
  ControlLeft: 'Ctrl',
  ControlRight: 'Ctrl droit',
  AltLeft: 'Option',
  AltRight: 'Option droite',
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Backspace: '⌫',
  Enter: 'Entrée',
  Escape: 'Échap',
  Tab: 'Tab',
  Numpad0: '0 pavé',
  Numpad1: '1 pavé',
  Numpad2: '2 pavé',
  Numpad3: '3 pavé',
  Numpad4: '4 pavé',
  Numpad5: '5 pavé',
  Numpad6: '6 pavé',
  Numpad7: '7 pavé',
  Numpad8: '8 pavé',
  Numpad9: '9 pavé',
  NumpadDecimal: ', pavé',
  NumpadEnter: 'Entrée pavé',
  NumpadAdd: '+ pavé',
  NumpadSubtract: '- pavé',
};

/** Clavier Mac français (AZERTY) : caractère imprimé sur la touche de chaque position physique qui diffère. */
const AZERTY: Record<string, string> = {
  KeyQ: 'A',
  KeyW: 'Z',
  KeyA: 'Q',
  KeyZ: 'W',
  KeyM: ',',
  Semicolon: 'M',
  Comma: ';',
  Period: ':',
  Slash: '=',
  Quote: 'Ù',
  BracketLeft: '^',
  BracketRight: '$',
  Backslash: '`',
  Minus: ')',
  Equal: '-',
  Backquote: '@',
  IntlBackslash: '<',
  Digit1: '&',
  Digit2: 'É',
  Digit3: '"',
  Digit4: "'",
  Digit5: '(',
  Digit6: '§',
  Digit7: 'È',
  Digit8: '!',
  Digit9: 'Ç',
  Digit0: 'À',
};
const QWERTY: Record<string, string> = {
  Semicolon: ';',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
  IntlBackslash: '<',
};

/** Carte position → caractère fournie par le navigateur (Chrome), null sinon. */
let layoutMap: Map<string, string> | null = null;
let azerty = guessAzerty();

function guessAzerty(): boolean {
  const lang = typeof navigator !== 'undefined' ? (navigator.language ?? '') : '';
  return /^fr/i.test(lang);
}

/** Disposition supposée / détectée (tests, écran Commandes). */
export function keyboardLayoutName(): 'azerty' | 'qwerty' | 'détectée' {
  return layoutMap ? 'détectée' : azerty ? 'azerty' : 'qwerty';
}

/** Force la disposition (tests) ; `null` = détection automatique. */
export function setAssumedLayout(l: 'azerty' | 'qwerty' | null, map: Map<string, string> | null = null): void {
  azerty = l === null ? guessAzerty() : l === 'azerty';
  layoutMap = map;
  notifyKeys();
}

interface KeyboardLayoutApi {
  getLayoutMap(): Promise<{ forEach(cb: (value: string, key: string) => void): void }>;
}

/** Détecte la disposition réelle quand le navigateur le permet (Chrome : `navigator.keyboard.getLayoutMap`). */
export async function initKeyboardLayout(): Promise<void> {
  const kb = typeof navigator !== 'undefined' ? (navigator as Navigator & { keyboard?: KeyboardLayoutApi }).keyboard : undefined;
  if (!kb || typeof kb.getLayoutMap !== 'function') return;
  try {
    const m = await kb.getLayoutMap();
    const map = new Map<string, string>();
    m.forEach((v, k) => map.set(k, v));
    if (map.size === 0) return;
    layoutMap = map;
    azerty = map.get('KeyQ') === 'a';
    notifyKeys();
  } catch {
    /* refusé (iframe, contexte non sécurisé) : on garde la supposition */
  }
}

/** Libellé de la touche imprimée à la position `code` selon la disposition. */
export function keyLabel(code: string): string {
  const s = SPECIAL[code];
  if (s) return s;
  const v = layoutMap?.get(code);
  if (v && v.trim()) return v.toUpperCase();
  if (azerty && AZERTY[code]) return AZERTY[code];
  if (QWERTY[code]) return QWERTY[code];
  return code.replace(/^Key|^Digit/, '');
}

/** `<kbd>` des premières touches d'une action (affichage aide / sélection). */
export function kbdList(codes: readonly string[], max = 2): string {
  return codes
    .slice(0, max)
    .map((c) => `<kbd>${keyLabel(c)}</kbd>`)
    .join(' / ');
}

/** Directions d'un jeu de touches en une ligne : « Z Q S D » ou « ↑ ← ↓ → ». */
export function dirsHtml(b: KeyBindings): string {
  return [b.up, b.left, b.down, b.right].map((l) => `<kbd>${keyLabel(l[0] ?? '')}</kbd>`).join('');
}

/** Tableau HTML des commandes d'un joueur en écran partagé (touches réellement attribuées). */
export function splitControlsHtml(player: 0 | 1): string {
  const b = player === 0 ? config.p1 : config.p2;
  const gas = config.autoGas[player] ? ' <small>(gaz auto)</small>' : '';
  return `<table class="split-keys">
<tr><td>Piloter</td><td>${dirsHtml(b)}${gas}</td></tr>
<tr><td>Drift / saut</td><td>${kbdList(b.drift)}</td></tr>
<tr><td>Objet</td><td>${kbdList(b.item)}</td></tr>
<tr><td>Signature</td><td>${kbdList(b.signature)}</td></tr>
<tr><td>Replacer</td><td>${kbdList(b.reset, 1)}</td></tr>
<tr><td>Manette</td><td>${player === 0 ? '1re manette (si 2 branchées)' : '2e manette, ou la seule branchée'}</td></tr>
</table>`;
}

/** Tableau HTML des commandes en solo (aide H, écran titre). */
export function soloControlsHtml(): string {
  const b = soloBindings(config.p1);
  const gas = config.autoGas[0] ? ' <small>(gaz auto activé)</small>' : '';
  return `
<table>
<tr><td>Accélérer</td><td>${kbdList(b.up)}${gas} · manette RT / A</td></tr>
<tr><td>Freiner / reculer</td><td>${kbdList(b.down)} · LT / B</td></tr>
<tr><td>Tourner</td><td>${kbdList(b.left)} · ${kbdList(b.right)} · stick gauche</td></tr>
<tr><td>Saut / Drift</td><td>maintenir ${kbdList(b.drift)} + direction · RB / LB</td></tr>
<tr><td>Figure (en l'air)</td><td>${kbdList(b.drift, 1)} ou une direction · RB/LB ou coup de stick</td></tr>
<tr><td>Objet</td><td>${kbdList(b.item)} · X</td></tr>
<tr><td>Signature</td><td>${kbdList(b.signature)} · Y</td></tr>
<tr><td>Replacer le kart</td><td>${kbdList(b.reset, 1)} · Back / Select</td></tr>
<tr><td>Minimap</td><td><kbd>N</kbd> afficher / masquer</td></tr>
<tr><td>Pause / Aide</td><td><kbd>Échap</kbd> <kbd>P</kbd> / <kbd>H</kbd> · Start</td></tr>
<tr><td>Commandes</td><td>menu « Commandes » (titre ou pause) : réattribuer les touches</td></tr>
</table>`;
}
