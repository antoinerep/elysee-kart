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
 * - J2, préréglage « flèches » (MacBook, TOUT à la main droite, sans pavé numérique) : majeur sur ←, annulaire
 *   sur ↑ ↓, auriculaire sur → ; l'index reste libre juste au-dessus des flèches : = drift (`Slash`),
 *   : objet (`Period`), ù signature (`Quote`), M replacer (`Semicolon`) — libellés AZERTY Mac.
 *   (Ancien préréglage : ; signature, ⌫ replacer, pavé 0 . 1 → trop loin ou absent sur un MacBook ; migré.)
 *
 * Mac AZERTY (retour PO « touches pas compatibles avec mon clavier Mac ») :
 * - libellés : `getLayoutMap()` (Chrome) → caractères réellement reçus au clavier (`learnKeyFromEvent`, marche
 *   aussi sous Safari qui n'a pas `getLayoutMap`) → table AZERTY **Mac** ou **PC** selon la plateforme
 *   (Mac : `Slash` = « = », `Equal` = « - », `Digit6` = « § », `Digit8` = « ! », `Backslash` = « ` ») ;
 * - claviers Apple ISO : Chrome et Safari inversent `Backquote` (touche « < » à côté de Maj) et `IntlBackslash`
 *   (touche « @ » à gauche du 1) — pris en compte dans les libellés et le schéma (`macIsoSwap`) ;
 * - touches mortes (^ ¨ ` en AZERTY Mac) : refusées à la réattribution (elles composent avec la touche suivante) ;
 * - disposition détectée par frappe (`keyboardLayoutName`) : QWERTZ / Dvorak / BÉPO… → conseil (`layoutAdvice`).
 *
 * Touches globales (pause, aide, minimap, son, graphismes, bandeau info, photo, menus, émotes en ligne) :
 * jamais attribuées à un joueur (`GLOBAL_KEYS`). Réattribution par joueur : écran « Commandes »
 * (src/ui/ControlsScreen.ts), sauvegardée dans localStorage `elysee-kart.keys.v1`.
 */
import { GENERIC_PAD, getShownPad } from './padLabels';
import { getLang, t } from '../i18n';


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
  up: t('key.up'),
  down: t('key.down'),
  left: t('key.left'),
  right: t('key.right'),
  drift: t('key.drift'),
  item: t('key.item'),
  signature: t('key.signature'),
  reset: t('key.reset'),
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
  drift: ['Slash'],
  item: ['Period'],
  signature: ['Quote'],
  reset: ['Semicolon'],
};

/** Ancien préréglage « flèches » (pavé numérique, ⌫ lointain) : remplacé au chargement s'il n'a pas été modifié. */
const LEGACY_ARROWS: KeyBindings = {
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
export const P2_PRESET_LABELS: Record<P2Preset, string> = { ijkl: t('key.presetIjkl'), arrows: t('key.presetArrows') };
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
  'Digit7',
  'Digit8',
  'Digit9',
  'Digit0',
];
const GLOBAL_LABELS: Record<string, string> = {
  Escape: t('key.g.pause'),
  KeyP: t('key.g.pause'),
  KeyH: t('key.g.help'),
  KeyN: t('key.g.map'),
  KeyM: t('key.g.sound'),
  KeyF: t('key.g.photo'),
  KeyG: t('key.g.gfx'),
  KeyB: t('key.g.news'),
  KeyV: t('key.g.split'),
  Enter: t('key.g.ok'),
  NumpadEnter: t('key.g.ok'),
  Tab: t('key.g.browser'),
  Digit1: t('key.g.emote'),
  Digit2: t('key.g.emote'),
  Digit3: t('key.g.emote'),
  Digit4: t('key.g.emote'),
  Digit7: t('key.g.emote2'),
  Digit8: t('key.g.emote2'),
  Digit9: t('key.g.emote2'),
  Digit0: t('key.g.emote2'),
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

function sameBindings(a: KeyBindings, b: KeyBindings): boolean {
  return KEY_ACTIONS.every((k) => a[k].length === b[k].length && a[k].every((c, i) => c === b[k][i]));
}

/** Ancien préréglage « flèches » jamais modifié → nouveau (MacBook : main droite, sans pavé numérique). */
function migrateP2(b: KeyBindings): KeyBindings {
  return sameBindings(b, LEGACY_ARROWS) ? cloneBindings(P2_KEYS_ARROWS) : b;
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
      p2: migrateP2(validBindings(o.p2, P2_PRESETS[preset])),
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
  if (!code || code === 'Unidentified') return t('key.r.unknown');
  if (isModifierCode(code)) return t('key.r.modifier');
  if (isDeadKey(code)) return t('key.r.dead');
  if (GLOBAL_KEYS.includes(code)) return t('key.r.reserved', { what: GLOBAL_LABELS[code] ?? t('key.g.game') });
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
  Space: t('key.space'),
  ShiftLeft: t('key.shiftL'),
  ShiftRight: t('key.shiftR'),
  ControlLeft: t('key.ctrl'),
  ControlRight: t('key.ctrlR'),
  AltLeft: t('key.alt'),
  AltRight: t('key.altR'),
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Backspace: '⌫',
  Enter: t('key.enter'),
  Escape: t('key.esc'),
  Tab: 'Tab',
  Numpad0: t('key.pad', { k: '0' }),
  Numpad1: t('key.pad', { k: '1' }),
  Numpad2: t('key.pad', { k: '2' }),
  Numpad3: t('key.pad', { k: '3' }),
  Numpad4: t('key.pad', { k: '4' }),
  Numpad5: t('key.pad', { k: '5' }),
  Numpad6: t('key.pad', { k: '6' }),
  Numpad7: t('key.pad', { k: '7' }),
  Numpad8: t('key.pad', { k: '8' }),
  Numpad9: t('key.pad', { k: '9' }),
  NumpadDecimal: t('key.pad', { k: getLang() === 'fr' ? ',' : '.' }),
  NumpadEnter: t('key.pad', { k: t('key.enter') }),
  NumpadAdd: t('key.pad', { k: '+' }),
  NumpadSubtract: t('key.pad', { k: '-' }),
};

/**
 * Clavier Mac français (AZERTY, ISO) : caractère imprimé (sans Maj) à chaque position physique qui diffère du
 * QWERTY. Attention : sur les claviers Apple ISO, Chrome et Safari rapportent `IntlBackslash` pour la touche
 * « @ » (à gauche du 1) et `Backquote` pour la touche « < » (à côté de Maj gauche) — inversion connue.
 */
const AZERTY_MAC: Record<string, string> = {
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
  IntlBackslash: '@',
  Backquote: '<',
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
/** Clavier PC français (AZERTY) : différences avec le Mac (², *, !, =, _…). */
const AZERTY_PC: Record<string, string> = {
  ...AZERTY_MAC,
  Slash: '!',
  Backslash: '*',
  Equal: '=',
  Backquote: '²',
  IntlBackslash: '<',
  Digit6: '-',
  Digit8: '_',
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

/** Disposition reconnue : AZERTY / QWERTY / QWERTZ, ou « autre » (Dvorak, BÉPO, Colemak…). */
export type LayoutName = 'azerty' | 'qwerty' | 'qwertz' | 'autre';
/** D'où vient la disposition : carte du navigateur, touches réellement frappées, ou supposée (langue). */
export type LayoutSource = 'navigateur' | 'frappe' | 'langue';

/** Carte position → caractère fournie par le navigateur (Chrome), null sinon. */
let layoutMap: Map<string, string> | null = null;
/** Caractères réellement reçus (sans Maj / Option / ⌘), appris au fil des frappes (Safari compris). */
const learned = new Map<string, string>();
/** Positions qui ont produit une touche morte (`event.key === 'Dead'`). */
const deadCodes = new Set<string>();
/** Disposition imposée (tests) ; null = supposée d'après la langue du navigateur. */
let forced: 'azerty' | 'qwerty' | null = null;
/** Plateforme imposée (tests) ; null = détection (`navigator`). */
let forcedMac: boolean | null = null;
let detected: LayoutName | null = null;

/** Plateforme Apple (macOS, iPadOS avec clavier) ? */
export function isMacPlatform(): boolean {
  if (forcedMac !== null) return forcedMac;
  if (typeof navigator === 'undefined') return false;
  const n = navigator as Navigator & { userAgentData?: { platform?: string } };
  const p = n.userAgentData?.platform || n.platform || '';
  return /mac|iphone|ipad/i.test(p);
}

/** Plateforme imposée (tests) ; null = détection. */
export function setMacPlatform(v: boolean | null): void {
  forcedMac = v;
  notifyKeys();
}

/** Langue française hors Canada (QWERTY) et Suisse (QWERTZ) → AZERTY supposé. */
function guessAzerty(): boolean {
  const lang = typeof navigator !== 'undefined' ? (navigator.language ?? '') : '';
  return /^fr\b/i.test(lang) && !/^fr-(ca|ch)\b/i.test(lang);
}

const AZ_SWAP: Record<string, string> = { q: 'a', a: 'q', w: 'z', z: 'w', m: ',' };

/** Caractère attendu à la position `code` pour une disposition de référence (undefined = non discriminant). */
function refChar(kind: 'azerty' | 'qwerty' | 'qwertz', code: string): string | undefined {
  if (code === 'Semicolon') return kind === 'azerty' ? 'm' : kind === 'qwerty' ? ';' : undefined;
  if (!/^Key[A-Z]$/.test(code)) return undefined;
  const l = code.slice(3).toLowerCase();
  if (kind === 'azerty') return AZ_SWAP[l] ?? l;
  if (kind === 'qwertz') return l === 'y' ? 'z' : l === 'z' ? 'y' : l;
  return l;
}

/**
 * Reconnaît la disposition d'après des caractères connus (frappes + carte du navigateur) : la seule référence
 * sans désaccord gagne ; aucune → « autre » ; plusieurs (trop peu d'indices, ex. seul S connu) → null.
 */
export function classifyLayout(chars: ReadonlyMap<string, string>): LayoutName | null {
  const ok = layoutCandidates(chars);
  let letters = 0;
  chars.forEach((_v, code) => {
    if (/^Key[A-Z]$/.test(code) || code === 'Semicolon') letters++;
  });
  if (ok.length === 1) return ok[0];
  if (ok.length === 0 && letters > 0) return 'autre';
  return null;
}

/** Dispositions de référence compatibles avec les caractères connus (ordre : QWERTY, AZERTY, QWERTZ). */
function layoutCandidates(chars: ReadonlyMap<string, string>): LayoutName[] {
  const ok: LayoutName[] = [];
  for (const k of ['qwerty', 'azerty', 'qwertz'] as const) {
    let bad = 0;
    chars.forEach((v, code) => {
      const r = refChar(k, code);
      if (r !== undefined && r !== v.toLowerCase()) bad++;
    });
    if (bad === 0) ok.push(k);
  }
  return ok;
}

/** Dispositions encore possibles quand les indices ne suffisent pas à trancher (null = aucun indice). */
let candidates: LayoutName[] | null = null;

function redetect(): void {
  const all = new Map<string, string>();
  layoutMap?.forEach((v, k) => all.set(k, v));
  learned.forEach((v, k) => all.set(k, v));
  detected = classifyLayout(all);
  candidates = detected === null && all.size > 0 ? layoutCandidates(all) : null;
}

function assumedLayout(): 'azerty' | 'qwerty' {
  return forced ?? (guessAzerty() ? 'azerty' : 'qwerty');
}

/**
 * Disposition détectée (carte du navigateur ou frappes) ; indices insuffisants → la supposition (langue) si
 * elle reste possible, sinon la plus courante des dispositions encore possibles (ex. Q tapé « q » : pas AZERTY).
 */
export function keyboardLayoutName(): LayoutName {
  if (detected) return detected;
  const a = assumedLayout();
  if (candidates && candidates.length > 0 && !candidates.includes(a)) return candidates[0];
  return a;
}

/** Source de la disposition affichée. */
export function layoutSource(): LayoutSource {
  if (detected || (candidates && candidates.length > 0 && !candidates.includes(assumedLayout()))) return learned.size > 0 ? 'frappe' : 'navigateur';
  return 'langue';
}

/** Libellé lisible de la disposition (écran Commandes). */
export function layoutDisplayName(): string {
  const l = keyboardLayoutName();
  const name = l === 'autre' ? t('key.lay.unknown') : l.toUpperCase();
  const mac = isMacPlatform() && l !== 'autre' ? ' Mac' : '';
  const src = layoutSource();
  return `${name}${mac} (${src === 'navigateur' ? t('key.lay.browser') : src === 'frappe' ? t('key.lay.typed') : t('key.lay.lang')})`;
}

/**
 * Conseil à afficher si la disposition pose problème (null = rien à signaler) :
 * « warn » = disposition ni AZERTY ni QWERTY ; « info » = disposition seulement supposée (Safari, aucune frappe).
 */
export function layoutAdvice(): { level: 'warn' | 'info'; text: string } | null {
  const l = keyboardLayoutName();
  if (l === 'autre')
    return {
      level: 'warn',
      text: t('key.adv.unknown'),
    };
  if (l === 'qwertz')
    return {
      level: 'warn',
      text: t('key.adv.qwertz'),
    };
  if (layoutSource() === 'langue')
    return { level: 'info', text: t('key.adv.guess', { l: l.toUpperCase() }) };
  return null;
}

/** Force la disposition (tests) ; `null` = détection automatique. Oublie les frappes apprises. */
export function setAssumedLayout(l: 'azerty' | 'qwerty' | null, map: Map<string, string> | null = null): void {
  forced = l;
  layoutMap = map;
  learned.clear();
  deadCodes.clear();
  redetect();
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
    redetect();
    notifyKeys();
  } catch {
    /* refusé (iframe, contexte non sécurisé) : on garde la supposition */
  }
}

/** Champs d'un `KeyboardEvent` utiles à l'apprentissage (objets factices tolérés dans les tests). */
export interface KeyEventLike {
  code?: string;
  key?: string;
  shiftKey?: boolean;
  altKey?: boolean;
  metaKey?: boolean;
  ctrlKey?: boolean;
  getModifierState?: (k: string) => boolean;
}

/**
 * Apprend le caractère réellement produit par une position (`event.key`, pour les LIBELLÉS seulement : les
 * commandes restent sur `event.code`). Ignoré avec Option / ⌘ / Ctrl ; avec Maj ou Verr. Maj, seules les
 * lettres sont apprises (Maj+é = 2 sur un Mac AZERTY). Notifie les abonnés si quelque chose change.
 */
export function learnKeyFromEvent(e: KeyEventLike): void {
  const code = e.code;
  const key = e.key;
  if (!code || typeof key !== 'string' || SPECIAL[code] !== undefined) return;
  if (key === 'Dead') {
    if (!deadCodes.has(code)) {
      deadCodes.add(code);
      notifyKeys();
    }
    return;
  }
  if (e.altKey || e.metaKey || e.ctrlKey) return;
  if ([...key].length !== 1 || !key.trim()) return;
  const ch = key.toLowerCase();
  const letter = ch !== key.toUpperCase();
  const caps = e.shiftKey === true || (typeof e.getModifierState === 'function' && e.getModifierState('CapsLock'));
  if (caps && !letter) return;
  if (learned.get(code) === ch && !deadCodes.has(code)) return;
  // La frappe contredit la carte du navigateur : source de saisie macOS changée depuis → carte périmée.
  const mapped = layoutMap?.get(code);
  if (mapped && mapped.toLowerCase() !== ch) layoutMap = null;
  learned.set(code, ch);
  deadCodes.delete(code);
  redetect();
  notifyKeys();
}

/** Touche morte (accent qui se combine avec la touche suivante) : vue comme telle, ou ^ ¨ ` d'un AZERTY. */
export function isDeadKey(code: string): boolean {
  if (deadCodes.has(code)) return true;
  if (learned.has(code)) return false;
  if (keyboardLayoutName() !== 'azerty') return false;
  return code === 'BracketLeft' || (isMacPlatform() && code === 'Backslash');
}

/**
 * Claviers Apple ISO (AZERTY, QWERTZ, QWERTY britannique…) : `Backquote` et `IntlBackslash` sont inversés par
 * Chrome et Safari → « @ » (à gauche du 1) = `IntlBackslash`, « < » (à côté de Maj) = `Backquote`.
 */
export function macIsoSwap(): boolean {
  if (!isMacPlatform()) return false;
  const l = keyboardLayoutName();
  return l === 'azerty' || l === 'qwertz' || learned.has('IntlBackslash');
}

/** Libellé de la touche imprimée à la position `code` selon la disposition. */
export function keyLabel(code: string): string {
  const s = SPECIAL[code];
  if (s) return s;
  const v = learned.get(code) ?? layoutMap?.get(code);
  if (v && v.trim()) return v.toUpperCase();
  const l = keyboardLayoutName();
  if (l === 'azerty') {
    const t = (isMacPlatform() ? AZERTY_MAC : AZERTY_PC)[code];
    if (t) return t;
  }
  if (l === 'qwertz' && (code === 'KeyY' || code === 'KeyZ')) return code === 'KeyY' ? 'Z' : 'Y';
  if (QWERTY[code]) return QWERTY[code];
  return code.replace(/^Key|^Digit/, '');
}

/** Rôle de chaque touche dans les menus, pour le testeur de touches. */
const MENU_LABELS: Record<string, string> = {
  ArrowUp: t('key.m.up'),
  ArrowDown: t('key.m.down'),
  ArrowLeft: t('key.m.left'),
  ArrowRight: t('key.m.right'),
  KeyW: t('key.m.up'),
  KeyS: t('key.m.down'),
  KeyA: t('key.m.left'),
  KeyD: t('key.m.right'),
  Space: t('key.g.ok'),
  Enter: t('key.g.ok'),
  NumpadEnter: t('key.g.ok'),
  Escape: t('key.m.back'),
  Backspace: 'retour',
};

/** Ce que fait une touche (testeur de touches de l'écran « Commandes »). */
export interface KeyDescription {
  code: string;
  label: string;
  /** Caractère reçu (`event.key`), si fourni. */
  char: string | null;
  /** Actions de pilotage : solo (1 joueur), J1 et J2 (écran partagé / 2 sur un PC en ligne). */
  solo: KeyAction[];
  p1: KeyAction[];
  p2: KeyAction[];
  /** Rôle global (pause, aide, son…) ou null. */
  global: string | null;
  /** Rôle dans les menus ou null. */
  menu: string | null;
  warnings: string[];
}

function actionsOf(b: KeyBindings, code: string): KeyAction[] {
  return KEY_ACTIONS.filter((a) => b[a].includes(code));
}

/** Décrit la touche `code` pour la configuration courante (et le caractère reçu `char`). */
export function describeKey(code: string, char: string | null = null, c: KeyConfig = config): KeyDescription {
  const warnings: string[] = [];
  if (!code || code === 'Unidentified') warnings.push(t('key.w.nopos'));
  else if (/^Meta|^OS/.test(code))
    warnings.push(t('key.w.cmd'));
  else if (/^Control/.test(code)) warnings.push(t('key.w.ctrl'));
  else if (isModifierCode(code)) warnings.push(t('key.w.modifier'));
  if (/^Numpad/.test(code)) warnings.push(t('key.w.numpad'));
  if (code && isDeadKey(code)) warnings.push(t('key.w.dead'));
  return {
    code,
    label: code ? keyLabel(code) : '?',
    char,
    solo: actionsOf(soloBindings(c.p1), code),
    p1: actionsOf(c.p1, code),
    p2: actionsOf(c.p2, code),
    global: GLOBAL_LABELS[code] ?? null,
    menu: MENU_LABELS[code] ?? null,
    warnings,
  };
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
  const gas = config.autoGas[player] ? ` <small>${t('help.autoGas')}</small>` : '';
  return `<table class="split-keys">
<tr><td>${t('help.steerAll')}</td><td>${dirsHtml(b)}${gas}</td></tr>
<tr><td>${t('help.startBoost')}</td><td>${t('help.startBoostHow')}</td></tr>
<tr><td>${t('key.drift')}</td><td>${kbdList(b.drift)}</td></tr>
<tr><td>${t('help.flight')}</td><td>${t('help.flightHow', { drift: kbdList(b.drift, 1), down: kbdList(b.down, 1) })}</td></tr>
<tr><td>${t('key.item')}</td><td>${kbdList(b.item)}</td></tr>
<tr><td>${t('key.signature')}</td><td>${kbdList(b.signature)}</td></tr>
<tr><td>${t('help.reset')}</td><td>${kbdList(b.reset, 1)}</td></tr>
<tr><td>${t('help.pad')}</td><td>${player === 0 ? t('help.pad1') : t('help.pad2')}</td></tr>
</table>`;
}

/** Tableau HTML des commandes en solo (aide H, écran titre). */
export function soloControlsHtml(): string {
  const b = soloBindings(config.p1);
  const gas = config.autoGas[0] ? ` <small>${t('help.autoGasOn')}</small>` : '';
  const p = getShownPad() ?? GENERIC_PAD;
  return `
<table>
<tr><td>${t('key.up')}</td><td>${kbdList(b.up)}${gas} · ${t('help.padKeys', { k: `${p.r2} / ${p.bottom}` })}</td></tr>
<tr><td>${t('key.down')}</td><td>${kbdList(b.down)} · ${p.l2} / ${p.right}</td></tr>
<tr><td>${t('help.startBoost')}</td><td>${t('help.startBoostHow')}</td></tr>
<tr><td>${t('help.turn')}</td><td>${kbdList(b.left)} · ${kbdList(b.right)} · ${t('help.leftStick')}</td></tr>
<tr><td>${t('help.jumpDrift')}</td><td>${t('help.holdDrift', { k: kbdList(b.drift) })} · ${p.r1} / ${p.l1}</td></tr>
<tr><td>${t('help.trick')}</td><td>${t('help.trickHow', { k: kbdList(b.drift, 1), pad: `${p.r1}/${p.l1}` })}</td></tr>
<tr><td>${t('help.glide')}</td><td>${t('help.glideHow', { drift: kbdList(b.drift, 1), down: kbdList(b.down, 1) })}</td></tr>
<tr><td>${t('key.item')}</td><td>${kbdList(b.item)} · ${p.left}</td></tr>
<tr><td>${t('key.signature')}</td><td>${kbdList(b.signature)} · ${p.top}</td></tr>
<tr><td>${t('help.resetKart')}</td><td>${kbdList(b.reset, 1)} · ${p.kind === 'generic' ? 'Back / Select' : p.select}</td></tr>
<tr><td>Minimap</td><td>${t('help.mapHow', { k: `<kbd>${keyLabel('KeyN')}</kbd>` })}</td></tr>
<tr><td>${t('help.pauseHelp')}</td><td><kbd>${t('key.esc')}</kbd> <kbd>${keyLabel('KeyP')}</kbd> / <kbd>${keyLabel('KeyH')}</kbd> · ${p.start}</td></tr>
<tr><td>${t('help.soundGfx')}</td><td><kbd>${keyLabel('KeyM')}</kbd> / <kbd>${keyLabel('KeyG')}</kbd></td></tr>
<tr><td>${t('title.controls')}</td><td>${t('help.controlsHow')}</td></tr>
</table>${adviceHtml()}`;
}

/** Conseil de disposition (clavier non AZERTY / QWERTY) pour les aides à l'écran ; vide sinon. */
export function adviceHtml(): string {
  const a = layoutAdvice();
  return a && a.level === 'warn' ? `<p class="kb-advice">${a.text}</p>` : '';
}

const ARROWS: Readonly<Record<string, 'left' | 'right' | 'up' | 'down'>> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

/** Touche frappée pendant le choix des pilotes à deux : à qui, et pour quoi. `player` -1 : au premier joueur pas encore prêt. */
export interface DuoKey {
  player: -1 | 0 | 1;
  action: 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back';
}

/**
 * Choix des pilotes à deux : chaque joueur se déplace avec SES directions et valide avec SA touche Drift ; ses autres
 * touches n'y font rien. Flèches : au premier joueur pas prêt, sauf si l'un des deux s'en sert pour piloter.
 */
export function duoKey(code: string, p1: KeyBindings, p2: KeyBindings): DuoKey | null {
  for (const player of [0, 1] as const) {
    const b = player === 0 ? p1 : p2;
    for (const action of ['left', 'right', 'up', 'down'] as const) if (b[action].includes(code)) return { player, action };
    if (b.drift.includes(code)) return { player, action: 'confirm' };
  }
  const used = [...allCodes(p1), ...allCodes(p2)];
  if (used.includes(code)) return null;
  if (code === 'Enter' || code === 'NumpadEnter') return { player: -1, action: 'confirm' };
  if (code === 'Escape' || code === 'Backspace') return { player: -1, action: 'back' };
  const dir = ARROWS[code];
  return dir && !used.some((k) => k in ARROWS) ? { player: -1, action: dir } : null;
}

/** Joueur local qui dirige avec les flèches (-1 : aucun). */
export function arrowsPlayer(c: KeyConfig = config): -1 | 0 | 1 {
  const on = (b: KeyBindings): boolean => [...b.left, ...b.right, ...b.up, ...b.down].some((k) => k in ARROWS);
  return on(c.p1) ? 0 : on(c.p2) ? 1 : -1;
}
