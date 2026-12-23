/**
 * Entrées joueur : clavier (par `event.code` → marche en QWERTY et AZERTY) + Gamepad API.
 *
 * Clavier : Flèches ou W/A/S/D physiques (= Z/Q/S/D en AZERTY) ; Espace ou Shift = saut/drift ;
 * en l'air : Espace (front montant) ou nouvel appui sur une direction = figure ; X ou A (AZERTY) = objet ;
 * C ou E = objet signature (M2) ; R = replacer le kart.
 * macOS : une touche frappée avec ⌘ est ignorée (raccourci système) et le relâchement de ⌘ relâche tout
 * (macOS n'envoie plus les keyup pendant que ⌘ est enfoncée) ; perte de focus, onglet masqué, menu
 * contextuel (Ctrl+clic) → tout est relâché (`releaseAll`). Les caractères reçus servent uniquement aux
 * libellés (`learnKeyFromEvent`) : les commandes restent sur `event.code`.
 * Manette (mapping standard) : stick gauche (deadzone 0.15), RT/A = accélère, LT/B = frein,
 * RB/LB = drift (en l'air → figure), X = objet, Y = signature (M2), Back/Select = replacer le kart
 * (déplacé de Y en M2), flick du stick en l'air = figure, Start = pause.
 * Menus : flèches/WASD, Entrée/Espace = valider, Échap/Retour arrière = retour ; manette croix/stick, A, B, Start.
 * Tactile (mobile) : `src/mobile/TouchControls` écrit dans `input.touch` (source fusionnée comme la manette :
 * direction de plus grande amplitude, max des pédales, OU des boutons) et pousse figures/pause via
 * `pushTrick()` / `pushPause()`. La source tactile pilote toujours le joueur 1.
 * Écran partagé (`setPlayerCount(2)`) : une source par joueur (`getInput(i)`), touches de `keyBindings.ts`
 * (J1 = ZQSD + Espace…, J2 = IJKL ou flèches selon le préréglage, réattribuables) ; manettes : 2 branchées → 1re = J1,
 * 2e = J2 ; une seule → J2. Option « gaz automatique » par joueur (accélère tant que « freiner » n'est pas maintenu).
 */
import type { KartInput, TrickKind } from './types';
import { GLIDE_STICK_RATIO, GLIDE_STICK_THRESHOLD } from '../physics/tuning';
import { anyHeld, bindingsFor, getKeyConfig, isModifierCode, learnKeyFromEvent, onKeysChange, PREVENT_CODES, type KeyBindings, type KeyScheme } from './keyBindings';

const DEADZONE = 0.15;
const FLICK_LOW = 0.5;
const FLICK_HIGH = 0.8;

type Dir = 'left' | 'right' | 'up' | 'down';

/** Action de navigation dans les menus. */
export type MenuAction = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back';

const KEY_DIR: Record<string, Dir> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
};
const PREVENT = PREVENT_CODES;
/** Nombre maximal de joueurs locaux (écran partagé). */
export const MAX_LOCAL_PLAYERS = 2;

/** État d'une source tactile (mutée en place par les contrôles tactiles, lue par `poll()`). */
export interface TouchInputState {
  /** false = source ignorée (pas d'écran tactile, ou contrôles masqués). */
  active: boolean;
  steer: number;
  throttle: number;
  brake: number;
  drift: boolean;
  useItem: boolean;
  useSignature: boolean;
}

export function createTouchState(): TouchInputState {
  return { active: false, steer: 0, throttle: 0, brake: 0, drift: false, useItem: false, useSignature: false };
}

/**
 * Fusionne la source tactile dans `out` (déjà rempli par clavier/manette), sans allocation :
 * la direction de plus grande amplitude gagne, pédales = max, boutons = OU.
 */
export function fuseTouchInput(out: KartInput, t: TouchInputState): KartInput {
  if (!t.active) return out;
  if (Math.abs(t.steer) > Math.abs(out.steer)) out.steer = Math.max(-1, Math.min(1, t.steer));
  out.throttle = Math.max(out.throttle, t.throttle);
  out.brake = Math.max(out.brake, t.brake);
  out.drift = out.drift || t.drift;
  out.useItem = out.useItem || t.useItem;
  out.useSignature = (out.useSignature ?? false) || t.useSignature;
  return out;
}

function dirToTrick(d: Dir): TrickKind {
  switch (d) {
    case 'left':
      return 'rollLeft';
    case 'right':
      return 'rollRight';
    case 'up':
      return 'frontflip';
    case 'down':
      return 'backflip';
  }
}

/** Stick en vol plané : 1 = piquer (vers l'avant, y < 0), −1 = se redresser, 0 = neutre. */
export function glideStick(x: number, y: number): -1 | 0 | 1 {
  const m = Math.abs(y);
  if (m < GLIDE_STICK_THRESHOLD || m < Math.abs(x) * GLIDE_STICK_RATIO) return 0;
  return y < 0 ? 1 : -1;
}

/** État d'entrée d'un joueur local (clavier + manette assignée). */
interface PlayerSlot {
  scheme: KeyScheme;
  keys: KeyBindings;
  readonly out: KartInput;
  airborne: boolean;
  /** Parachute ouvert : aucune figure, stick avant / arrière = piquer / se redresser. */
  gliding: boolean;
  pendingTrick: TrickKind | null;
  /** Index Gamepad API assigné (null = aucune). */
  pad: number | null;
  /** Gaz automatique (clavier) : throttle = 1 sauf si « freiner » est maintenu. */
  autoGas: boolean;
  prevPadButtons: boolean[];
  prevStickMag: number;
  prevPadDrift: boolean;
  resetEdge: boolean;
}

function makeSlot(scheme: KeyScheme): PlayerSlot {
  return {
    scheme,
    keys: bindingsFor(scheme),
    out: { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false, useSignature: false },
    airborne: false,
    gliding: false,
    pendingTrick: null,
    pad: null,
    autoGas: false,
    prevPadButtons: [],
    prevStickMag: 0,
    prevPadDrift: false,
    resetEdge: false,
  };
}

export class Input {
  private readonly keys = new Set<string>();
  /** Sources par joueur local (index 0 = J1). */
  private readonly slots: PlayerSlot[] = [makeSlot('solo'), makeSlot('p2')];
  private playerCount = 1;
  /** Suspend le gaz automatique (compte à rebours : sinon « calé » à chaque départ). Posé par le Game. */
  autoGasSuspended = false;
  /** Fronts montants « système » (consommés par le Game). */
  private startEdge = false;
  private pauseEdge = false;
  private helpEdge = false;
  private minimapEdge = false;
  /** Touche F : mode photo (src/replay). */
  private photoEdge = false;
  /** File d'actions de menu (vidée par le Game à chaque frame). */
  private readonly menuQueue: MenuAction[] = [];
  /** Navigation au stick, par index de manette. */
  private readonly prevNavX: number[] = [];
  private readonly prevNavY: number[] = [];
  /** Boutons précédents des manettes non assignées (navigation de menu seulement). */
  private readonly prevMenuButtons: boolean[][] = [];
  private readonly connectedPads: number[] = [];

  private gamepadIndex: number | null = null;
  gamepadName = '';
  /** Source tactile (inactive par défaut) — pilote le joueur 1. */
  readonly touch: TouchInputState = createTouchState();
  private prevTouchDrift = false;

  /** Appelé à chaque changement de connexion manette. */
  onGamepadChange: ((connected: boolean, name: string) => void) | null = null;

  constructor(target: Window = window) {
    this.refreshBindings();
    // Réattribution (écran Commandes) : prise en compte immédiate, même en course.
    onKeysChange(() => this.refreshBindings());
    target.addEventListener('keydown', (e) => this.onKeyDown(e));
    target.addEventListener('keyup', (e) => {
      const code = (e as KeyboardEvent).code;
      this.keys.delete(code);
      // macOS : les keyup des touches relâchées pendant que ⌘ était enfoncée ne viennent jamais.
      if (code === 'MetaLeft' || code === 'MetaRight' || code === 'OSLeft' || code === 'OSRight') this.releaseAll();
    });
    const release = (): void => this.releaseAll();
    target.addEventListener('blur', release);
    target.addEventListener('pagehide', release);
    target.addEventListener('contextmenu', release);
    const doc = (target as { document?: Document }).document;
    doc?.addEventListener?.('visibilitychange', () => {
      if (doc.visibilityState === 'hidden') this.releaseAll();
    });
    target.addEventListener('gamepadconnected', (e) => {
      const ge = e as GamepadEvent;
      this.gamepadIndex = ge.gamepad.index;
      this.gamepadName = ge.gamepad.id;
      this.onGamepadChange?.(true, ge.gamepad.id);
    });
    target.addEventListener('gamepaddisconnected', (e) => {
      const ge = e as GamepadEvent;
      if (ge.gamepad.index === this.gamepadIndex) {
        this.gamepadIndex = null;
        this.gamepadName = '';
        this.onGamepadChange?.(false, ge.gamepad.id);
      }
    });
  }

  /** Relâche toutes les touches (perte de focus, onglet masqué, ⌘ relâchée, menu contextuel). */
  releaseAll(): void {
    this.keys.clear();
  }

  get gamepadConnected(): boolean {
    return this.gamepadIndex !== null;
  }

  /** Nombre de joueurs locaux (1 = solo, 2 = écran partagé). */
  get players(): number {
    return this.playerCount;
  }

  /** 1 = solo (tout le clavier pour J1) ; 2 = écran partagé (J1 à gauche du clavier, J2 flèches). */
  setPlayerCount(n: number): void {
    const c = Math.max(1, Math.min(MAX_LOCAL_PLAYERS, Math.floor(n)));
    this.playerCount = c;
    this.slots[0].scheme = c === 1 ? 'solo' : 'p1';
    this.refreshBindings();
    for (const s of this.slots) {
      s.pendingTrick = null;
      s.resetEdge = false;
    }
  }

  /** Relit les touches et le gaz automatique de chaque joueur (configuration courante). */
  refreshBindings(): void {
    const cfg = getKeyConfig();
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      s.keys = bindingsFor(s.scheme, cfg);
      s.autoGas = cfg.autoGas[i] ?? false;
    }
  }

  /** Jeu de touches du joueur `i` (affichage). */
  keyBindings(i = 0): KeyBindings {
    return (this.slots[i] ?? this.slots[0]).keys;
  }

  /** Index de manette assigné au joueur `i` (null = clavier seul). */
  padOf(i: number): number | null {
    return this.slots[i]?.pad ?? null;
  }

  /** Le Game indique si le kart du joueur `i` est en l'air (les directions/drift deviennent des figures). */
  setAirborne(v: boolean, i = 0): void {
    const s = this.slots[i];
    if (s) s.airborne = v;
  }

  /** Parachute ouvert (ou vol terminé) : directions et drift ne lancent plus de figure. */
  setGliding(v: boolean, i = 0): void {
    const s = this.slots[i];
    if (!s) return;
    s.gliding = v;
    if (v) s.pendingTrick = null;
  }

  private heldDir(s: PlayerSlot): Dir | null {
    const b = s.keys;
    const l = anyHeld(this.keys, b.left);
    const r = anyHeld(this.keys, b.right);
    if (l && !r) return 'left';
    if (r && !l) return 'right';
    if (anyHeld(this.keys, b.down)) return 'down';
    return null;
  }

  private keyDir(b: KeyBindings, code: string): Dir | null {
    if (b.left.includes(code)) return 'left';
    if (b.right.includes(code)) return 'right';
    if (b.up.includes(code)) return 'up';
    if (b.down.includes(code)) return 'down';
    return null;
  }

  /** La touche sert-elle à un joueur actif (hors lettres : leur action par défaut est inoffensive) ? */
  private boundNonLetter(code: string): boolean {
    if (code.startsWith('Key')) return false;
    for (let i = 0; i < this.playerCount; i++) {
      const b = this.slots[i].keys;
      if (b.drift.includes(code) || b.item.includes(code) || b.signature.includes(code) || b.reset.includes(code)) return true;
      if (b.left.includes(code) || b.right.includes(code) || b.up.includes(code) || b.down.includes(code)) return true;
    }
    return false;
  }

  private onKeyDown(e: KeyboardEvent): void {
    // Saisie de texte (code de salon, pseudo…) : le jeu n'intercepte rien.
    const t = e.target as { tagName?: string; isContentEditable?: boolean } | null | undefined;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    learnKeyFromEvent(e);
    // Position inconnue (composition IME, touche exotique) ou raccourci ⌘ (keyup jamais reçu sur macOS) : ignoré.
    if (!e.code || e.code === 'Unidentified' || (e.metaKey && !isModifierCode(e.code))) return;
    if (!e.metaKey && !e.ctrlKey && (PREVENT.has(e.code) || this.boundNonLetter(e.code))) e.preventDefault();
    const fresh = !this.keys.has(e.code) && !e.repeat;
    this.keys.add(e.code);
    if (!fresh) return;
    if (e.code === 'Enter' || e.code === 'NumpadEnter') this.startEdge = true;
    if (e.code === 'Escape' || e.code === 'KeyP') this.pauseEdge = true;
    if (e.code === 'KeyH') this.helpEdge = true;
    if (e.code === 'KeyN') this.minimapEdge = true;
    if (e.code === 'KeyF') this.photoEdge = true;
    if (e.code in KEY_DIR) this.pushMenu(KEY_DIR[e.code]);
    else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') this.pushMenu('confirm');
    else if (e.code === 'Escape' || e.code === 'Backspace') this.pushMenu('back');
    for (let i = 0; i < this.playerCount; i++) {
      const s = this.slots[i];
      const b = s.keys;
      if (b.reset.includes(e.code)) s.resetEdge = true;
      if (!s.airborne || s.gliding) continue;
      if (b.drift.includes(e.code)) {
        const d = this.heldDir(s);
        s.pendingTrick = d ? dirToTrick(d) : 'frontflip';
      } else {
        const d = this.keyDir(b, e.code);
        if (d) s.pendingTrick = dirToTrick(d);
      }
    }
  }

  private pushMenu(a: MenuAction): void {
    if (this.menuQueue.length < 16) this.menuQueue.push(a);
  }

  /** Prochaine action de menu (ou null). */
  nextMenuAction(): MenuAction | null {
    return this.menuQueue.shift() ?? null;
  }

  clearMenuActions(): void {
    this.menuQueue.length = 0;
  }

  /** Vide tous les fronts « système » (changement d'écran). */
  clearEdges(): void {
    this.startEdge = this.pauseEdge = this.helpEdge = this.minimapEdge = this.photoEdge = false;
    for (const s of this.slots) s.resetEdge = false;
    this.menuQueue.length = 0;
  }

  consumeStart(): boolean {
    const v = this.startEdge;
    this.startEdge = false;
    return v;
  }
  consumePause(): boolean {
    const v = this.pauseEdge;
    this.pauseEdge = false;
    return v;
  }
  /** Replacer le kart du joueur `i` (R pour J1 / solo, ⌫ pour J2, Back/Select manette). */
  consumeReset(i = 0): boolean {
    const s = this.slots[i];
    if (!s) return false;
    const v = s.resetEdge;
    s.resetEdge = false;
    return v;
  }
  /** Bouton tactile « se replacer » : même effet que R pour J1. */
  pushReset(): void {
    const s = this.slots[0];
    if (s) s.resetEdge = true;
  }
  consumeHelp(): boolean {
    const v = this.helpEdge;
    this.helpEdge = false;
    return v;
  }
  /** Touche F : mode photo. */
  consumePhoto(): boolean {
    const v = this.photoEdge;
    this.photoEdge = false;
    return v;
  }
  /** Touche N : affiche/masque la minimap. */
  consumeMinimap(): boolean {
    const v = this.minimapEdge;
    this.minimapEdge = false;
    return v;
  }

  /** Figure demandée par une source externe (geste tactile, joueur 1) ; ignorée au sol. */
  pushTrick(kind: TrickKind): void {
    const s = this.slots[0];
    if (s.airborne && !s.gliding) s.pendingTrick = kind;
  }

  /** Pause demandée par une source externe (bouton tactile). */
  pushPause(): void {
    this.pauseEdge = true;
  }

  /** Action de menu poussée par une source externe. */
  pushMenuAction(a: MenuAction): void {
    this.pushMenu(a);
  }

  /** La figure en attente du joueur `i` a été transmise à au moins un pas de simulation. */
  consumeTrick(i = 0): void {
    const s = this.slots[i];
    if (s) s.pendingTrick = null;
  }

  private padPressed(pad: Gamepad, i: number): boolean {
    const b = pad.buttons[i];
    return b !== undefined && (b.pressed || b.value > 0.5);
  }
  private padValue(pad: Gamepad, i: number): number {
    const b = pad.buttons[i];
    return b === undefined ? 0 : Math.max(b.value, b.pressed ? 1 : 0);
  }

  /** Assigne les manettes connectées : solo → 1re ; 2 joueurs → 1re/2e, ou la seule → J2. */
  private assignPads(pads: readonly (Gamepad | null)[]): void {
    const list = this.connectedPads;
    list.length = 0;
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (p && p.connected) list.push(p.index);
    }
    if (list.length > 0 && this.gamepadIndex !== list[0] && (this.gamepadIndex === null || !list.includes(this.gamepadIndex))) {
      const p = pads[list[0]];
      this.gamepadIndex = list[0];
      this.gamepadName = p?.id ?? '';
      this.onGamepadChange?.(true, this.gamepadName);
    }
    const s0 = this.slots[0];
    const s1 = this.slots[1];
    if (this.playerCount === 1) {
      s0.pad = this.gamepadIndex !== null && list.includes(this.gamepadIndex) ? this.gamepadIndex : (list[0] ?? null);
      s1.pad = null;
    } else if (list.length >= 2) {
      s0.pad = list[0];
      s1.pad = list[1];
    } else {
      s0.pad = null;
      s1.pad = list[0] ?? null;
    }
  }

  /** Lit le clavier + la manette d'un joueur dans `s.out`. */
  private readSlot(s: PlayerSlot, pads: readonly (Gamepad | null)[]): void {
    const k = this.keys;
    const b = s.keys;
    const left = anyHeld(k, b.left);
    const right = anyHeld(k, b.right);
    let steer = (right ? 1 : 0) - (left ? 1 : 0);
    let brake = anyHeld(k, b.down) ? 1 : 0;
    let throttle = anyHeld(k, b.up) || (s.autoGas && !this.autoGasSuspended && brake === 0) ? 1 : 0;
    let drift = anyHeld(k, b.drift);
    let useItem = anyHeld(k, b.item);
    let useSignature = anyHeld(k, b.signature);

    const pad = s.pad !== null ? (pads[s.pad] ?? null) : null;
    if (pad) {
      let sx = pad.axes[0] ?? 0;
      let sy = pad.axes[1] ?? 0;
      const mag = Math.hypot(sx, sy);
      if (mag < DEADZONE) {
        sx = 0;
        sy = 0;
      } else {
        const scale = (mag - DEADZONE) / (1 - DEADZONE) / mag;
        sx *= scale;
        sy *= scale;
      }
      // D-pad (12 haut, 13 bas, 14 gauche, 15 droite)
      if (this.padPressed(pad, 14)) sx = -1;
      if (this.padPressed(pad, 15)) sx = 1;
      if (Math.abs(sx) > Math.abs(steer)) steer = Math.max(-1, Math.min(1, sx));
      throttle = Math.max(throttle, this.padValue(pad, 7), this.padPressed(pad, 0) ? 1 : 0);
      brake = Math.max(brake, this.padValue(pad, 6), this.padPressed(pad, 1) ? 1 : 0);
      const padDrift = this.padPressed(pad, 4) || this.padPressed(pad, 5);
      drift = drift || padDrift;
      useItem = useItem || this.padPressed(pad, 2);
      useSignature = useSignature || this.padPressed(pad, 3);

      const prev = s.prevPadButtons;
      if (this.padPressed(pad, 8) && !prev[8]) s.resetEdge = true;
      this.padMenu(pad, prev, sx, sy);

      if (s.gliding) {
        // Stick (ou croix) vertical franc → mêmes booléens que Drift / Frein ; tourner à fond ne déclenche rien.
        const y = this.padPressed(pad, 12) ? -1 : this.padPressed(pad, 13) ? 1 : sy;
        const pitch = glideStick(sx, y);
        if (pitch > 0) drift = true;
        else if (pitch < 0) brake = 1;
        s.prevStickMag = 1; // pas de figure par le stick resté incliné à l'atterrissage
      } else if (s.airborne) {
        const rawMag = Math.hypot(sx, sy);
        if (padDrift && !s.prevPadDrift) {
          s.pendingTrick =
            Math.abs(sx) > 0.5 ? (sx < 0 ? 'rollLeft' : 'rollRight') : sy < -0.5 ? 'frontflip' : sy > 0.5 ? 'backflip' : 'frontflip';
        } else if (rawMag > FLICK_HIGH && s.prevStickMag < FLICK_LOW) {
          s.pendingTrick =
            Math.abs(sx) >= Math.abs(sy) ? (sx < 0 ? 'rollLeft' : 'rollRight') : sy < 0 ? 'frontflip' : 'backflip';
        }
        s.prevStickMag = rawMag;
      } else {
        s.prevStickMag = Math.hypot(sx, sy);
      }
      s.prevPadDrift = padDrift;
      for (let i = 0; i < pad.buttons.length; i++) prev[i] = this.padPressed(pad, i);
    }

    const o = s.out;
    o.steer = steer;
    o.throttle = throttle;
    o.brake = brake;
    o.drift = drift;
    o.useItem = useItem;
    o.useSignature = useSignature;
    o.trick = s.pendingTrick !== null;
    o.trickDir = s.pendingTrick ?? undefined;
  }

  /** Fronts système + navigation de menu d'une manette (`prev` = boutons du pas précédent, mis à jour par l'appelant). */
  private padMenu(pad: Gamepad, prev: boolean[], sx: number, sy: number): void {
    const edge = (i: number): boolean => this.padPressed(pad, i) && !prev[i];
    if (edge(0) || edge(9)) this.startEdge = true;
    if (edge(9)) this.pauseEdge = true;
    if (edge(0) || edge(9)) this.pushMenu('confirm');
    if (edge(1)) this.pushMenu('back');
    if (edge(12)) this.pushMenu('up');
    if (edge(13)) this.pushMenu('down');
    if (edge(14)) this.pushMenu('left');
    if (edge(15)) this.pushMenu('right');
    const pi = pad.index;
    const px = this.prevNavX[pi] ?? 0;
    const py = this.prevNavY[pi] ?? 0;
    const nx = Math.abs(sx) > 0.6 ? Math.sign(sx) : Math.abs(sx) < 0.4 ? 0 : px;
    const ny = Math.abs(sy) > 0.6 ? Math.sign(sy) : Math.abs(sy) < 0.4 ? 0 : py;
    if (nx !== 0 && nx !== px) this.pushMenu(nx < 0 ? 'left' : 'right');
    if (ny !== 0 && ny !== py) this.pushMenu(ny < 0 ? 'up' : 'down');
    this.prevNavX[pi] = nx;
    this.prevNavY[pi] = ny;
  }

  /**
   * Lit clavier + manettes de TOUS les joueurs locaux et renvoie l'input du joueur 1 (objet réutilisé).
   * À appeler une fois par frame ; `getInput(i)` donne ensuite celui des autres joueurs.
   */
  poll(): KartInput {
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    this.assignPads(pads);
    for (let i = 0; i < this.playerCount; i++) this.readSlot(this.slots[i], pads);
    // Manettes non assignées : navigation de menu seulement (ex. 2e manette en solo).
    for (let j = 0; j < this.connectedPads.length; j++) {
      const idx = this.connectedPads[j];
      let assigned = false;
      for (let i = 0; i < this.playerCount; i++) if (this.slots[i].pad === idx) assigned = true;
      if (assigned) continue;
      const pad = pads[idx];
      if (!pad) continue;
      const prev = (this.prevMenuButtons[idx] ??= []);
      this.padMenu(pad, prev, pad.axes[0] ?? 0, pad.axes[1] ?? 0);
      for (let i = 0; i < pad.buttons.length; i++) prev[i] = this.padPressed(pad, i);
    }

    const s0 = this.slots[0];
    const t = this.touch;
    if (t.active) {
      // Appui Drift en l'air = figure (direction du joystick, avant par défaut), comme RB à la manette.
      if (s0.airborne && !s0.gliding && t.drift && !this.prevTouchDrift && s0.pendingTrick === null) {
        s0.pendingTrick = t.steer < -0.5 ? 'rollLeft' : t.steer > 0.5 ? 'rollRight' : 'frontflip';
        s0.out.trick = true;
        s0.out.trickDir = s0.pendingTrick;
      }
      this.prevTouchDrift = t.drift;
    } else this.prevTouchDrift = false;
    return fuseTouchInput(s0.out, t);
  }

  /**
   * Input du joueur local `i` (0 = J1 → relit tout comme `poll()` ; i ≥ 1 → lecture faite par le dernier `poll()`).
   * Joueur inexistant → input neutre.
   */
  getInput(i: number): KartInput {
    if (i <= 0) return this.poll();
    const s = this.slots[i];
    if (!s || i >= this.playerCount) return NEUTRAL_INPUT;
    return s.out;
  }

  /** L'accélérateur du joueur `i` est-il tenu par le réglage « accélération automatique » ? */
  autoGasOn(i: number): boolean {
    return (this.slots[i]?.autoGas ?? false) && !this.autoGasSuspended;
  }

  /** Une touche quelconque / bouton A est-il pressé (écran titre) ? */
  anyKeyHeld(): boolean {
    return this.keys.size > 0;
  }
}

const NEUTRAL_INPUT: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false, useSignature: false };
