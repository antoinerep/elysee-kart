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
 * Attribution stable : en course, débrancher une manette ne donne jamais celle de l'autre joueur ; rebranchée, elle
 * revient à son joueur. « En main » (`padInUse`) : dernier appareil touché par le joueur, d'où les libellés, les
 * vibrations et les boutons tactiles masqués.
 * Menus : flèches/WASD, Entrée/Espace = valider, Échap/Retour arrière = retour ; manette croix/stick, A, B, Start.
 * Tactile (mobile) : `src/mobile/TouchControls` écrit dans `input.touch` (source fusionnée comme la manette :
 * direction de plus grande amplitude, max des pédales, OU des boutons) et pousse figures/pause via
 * `pushTrick()` / `pushPause()`. La source tactile pilote toujours le joueur 1.
 * Écran partagé (`setPlayerCount(2)`) : une source par joueur (`getInput(i)`), touches de `keyBindings.ts`
 * (J1 = ZQSD + Espace…, J2 = IJKL ou flèches selon le préréglage, réattribuables) ; manettes : 2 branchées → 1re = J1,
 * 2e = J2 ; une seule → J2. Option « gaz automatique » par joueur (accélère tant que « freiner » n'est pas maintenu).
 */
import type { KartInput, TrickKind } from './types';
import { padButtons, type PadButtons } from './padLabels';
import { GLIDE_STICK_RATIO, GLIDE_STICK_THRESHOLD } from '../physics/tuning';
import { allCodes, anyHeld, bindingsFor, duoKey, getKeyConfig, isModifierCode, learnKeyFromEvent, onKeysChange, PREVENT_CODES, type KeyBindings, type KeyScheme } from './keyBindings';

const DEADZONE = 0.15;
const FLICK_LOW = 0.5;
const FLICK_HIGH = 0.8;
/** Course du stick (0..1) qui compte comme « le joueur a pris la manette » : loin du bruit d'un stick usé. */
const PICK_UP = 0.5;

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
  /** Accélération automatique du tactile : pas de pédale de gaz à l'écran. */
  autoGas?: boolean;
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
  /** Dernier appareil touché : la manette (vrai), ou le clavier / l'écran. */
  inHand: boolean;
  /** Manette débranchée en cours de jeu, attendue de retour (index), −1 = aucune. */
  lostPad: number;
  /** Gaz automatique (clavier) : throttle = 1 sauf si « freiner » est maintenu. */
  autoGas: boolean;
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
    inHand: false,
    lostPad: -1,
    autoGas: false,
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
  private replayEdge = false;
  /** File d'actions de menu (vidée par le Game à chaque frame). */
  private readonly menuQueue: MenuAction[] = [];
  private readonly quietQueue: number[] = [];
  private readonly whoQueue: (-1 | 0 | 1)[] = [];
  /** Joueur de la dernière action rendue (choix des pilotes à deux, cf. `setDuoMenu`) ; -1 : n'importe lequel. */
  menuPlayer: -1 | 0 | 1 = -1;
  private duoMenu = false;
  /** Repos (s) de la commande de la dernière action rendue (Infinity : elle ne conduit pas), cf. `core/endGuard.ts`. */
  menuQuiet = Infinity;
  /** Même mesure pour le dernier doigt posé ; `null` si le dernier pointeur est une souris. */
  tapQuiet: number | null = null;
  private touchUsedAt = -Infinity;
  private readonly keyUsedAt = new Map<string, number>();
  private readonly buttonUsedAt = new Map<number, number>();
  /** Navigation au stick, par index de manette. */
  private readonly prevNavX: number[] = [];
  private readonly prevNavY: number[] = [];
  /** Par index de manette : boutons et inclinaison du stick à l'image précédente, nom, déjà touchée depuis son branchement. */
  private readonly prevButtons: boolean[][] = [];
  private readonly prevFar: boolean[] = [];
  private readonly padIds: string[] = [];
  private readonly padTouched: boolean[] = [];
  private pads: readonly (Gamepad | null)[] = [];
  private readonly connectedPads: number[] = [];

  /** Source tactile (inactive par défaut) — pilote le joueur 1. */
  readonly touch: TouchInputState = createTouchState();
  private prevTouchDrift = false;

  /** Manette branchée et confiée au joueur `player` (`id` : `Gamepad.id`). */
  onPadFound: ((player: number, id: string) => void) | null = null;
  /** Manette du joueur `player` débranchée ; `inHand` : il jouait avec. */
  onPadLost: ((player: number, inHand: boolean) => void) | null = null;
  /** Le joueur `player` passe de la manette au clavier / à l'écran, ou l'inverse. */
  onDeviceChange: ((player: number) => void) | null = null;

  constructor(target: Window = window) {
    this.refreshBindings();
    // Réattribution (écran Commandes) : prise en compte immédiate, même en course.
    onKeysChange(() => this.refreshBindings());
    target.addEventListener('keydown', (e) => this.onKeyDown(e));
    target.addEventListener('pointerdown', (e) => this.onPointer(e, true), { capture: true, passive: true });
    for (const type of ['pointerup', 'pointercancel'] as const) target.addEventListener(type, (e) => this.onPointer(e, false), { capture: true, passive: true });
    target.addEventListener('keyup', (e) => {
      if (this.keyUsedAt.has(e.code)) this.keyUsedAt.set(e.code, performance.now());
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
    // Branchements : lus par `poll()` (assignPads), en jeu comme en test.
  }

  /** Relâche toutes les touches (perte de focus, onglet masqué, ⌘ relâchée, menu contextuel). */
  releaseAll(): void {
    this.keys.clear();
  }

  get gamepadConnected(): boolean {
    return this.connectedPads.length > 0;
  }

  /** Nom donné par le navigateur à la manette de J1 (à défaut, de J2) ; '' = aucune. */
  get gamepadName(): string {
    const p = this.slots[0].pad ?? this.slots[1].pad;
    return p === null ? '' : (this.padIds[p] ?? '');
  }

  /** Manette que le joueur `i` a en main (null : clavier, écran, aucune). */
  padInUse(i: number): Gamepad | null {
    const s = this.slots[i];
    return s && s.inHand && s.pad !== null ? (this.pads[s.pad] ?? null) : null;
  }

  /** Noms des boutons de la manette en main du joueur `i` (null : libellés du clavier ou de l'écran). */
  padLabels(i: number): PadButtons | null {
    const s = this.slots[i];
    return s && s.inHand && s.pad !== null ? padButtonsOf(this.padIds[s.pad]) : null;
  }

  private setInHand(i: number, v: boolean): void {
    const s = this.slots[i];
    if (s.inHand === v) return;
    s.inHand = v;
    this.onDeviceChange?.(i);
  }

  /** Doigt sur l'écran : J1 seul reprend les boutons tactiles. */
  touchUsed(): void {
    if (this.playerCount === 1) this.setInHand(0, false);
  }

  /** Nombre de joueurs locaux (1 = solo, 2 = écran partagé). */
  get players(): number {
    return this.playerCount;
  }

  /** 1 = solo (tout le clavier pour J1) ; 2 = écran partagé (J1 à gauche du clavier, J2 flèches). */
  setPlayerCount(n: number): void {
    const c = Math.max(1, Math.min(MAX_LOCAL_PLAYERS, Math.floor(n)));
    if (c !== this.playerCount) {
      // Nouvelle distribution des manettes ; à nombre égal (« Recommencer »), chacun garde la sienne.
      for (let i = 0; i < this.slots.length; i++) {
        this.slots[i].pad = null;
        this.slots[i].lostPad = -1;
        this.setInHand(i, false);
      }
    }
    this.playerCount = c;
    this.slots[0].scheme = c === 1 ? 'solo' : 'p1';
    this.refreshBindings();
    for (const s of this.slots) {
      s.pendingTrick = null;
      s.resetEdge = false;
    }
  }

  /**
   * Choix des pilotes à deux : chaque joueur navigue avec ses touches de conduite (`duoKey`) et sa manette, attribuées
   * comme en course. À la sortie de l'écran, les menus redeviennent communs ; en course (`menu` faux), rien ne change.
   */
  setDuoMenu(on: boolean, menu = true): void {
    if (on && this.playerCount !== 2) this.setPlayerCount(2);
    else if (!on && this.duoMenu && menu) this.setPlayerCount(1);
    this.duoMenu = on;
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
    for (let i = 0; i < this.playerCount; i++) if (this.slots[i].inHand && (this.playerCount === 1 || allCodes(this.slots[i].keys).includes(e.code))) this.setInHand(i, false);
    if (e.code === 'Enter' || e.code === 'NumpadEnter') this.startEdge = true;
    if (e.code === 'Escape' || e.code === 'KeyP') this.pauseEdge = true;
    if (e.code === 'KeyH') this.helpEdge = true;
    if (e.code === 'KeyN') this.minimapEdge = true;
    if (e.code === 'KeyF') this.photoEdge = true;
    if (e.code === 'KeyV') this.replayEdge = true;
    const duo = this.duoMenu ? duoKey(e.code, this.slots[0].keys, this.slots[1].keys) : null;
    const menu: MenuAction | undefined = this.duoMenu
      ? duo?.action
      : e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space' ? 'confirm' : e.code === 'Escape' || e.code === 'Backspace' ? 'back' : undefined;
    if (!this.duoMenu && e.code in KEY_DIR) this.pushMenu(KEY_DIR[e.code]);
    else if (menu) {
      // Espace, et toute touche attribuée à la conduite : on note depuis quand elle était au repos.
      let quiet = Infinity;
      if (e.code === 'Space' || this.boundNonLetter(e.code)) {
        const now = performance.now();
        quiet = (now - (this.keyUsedAt.get(e.code) ?? -Infinity)) / 1000;
        this.keyUsedAt.set(e.code, now);
      }
      this.pushMenu(menu, quiet, duo?.player);
    }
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

  private pushMenu(a: MenuAction, quiet = Infinity, who: -1 | 0 | 1 = -1): void {
    if (this.menuQueue.length >= 16) return;
    this.menuQueue.push(a);
    this.quietQueue.push(quiet);
    this.whoQueue.push(who);
  }

  /** Prochaine action de menu (ou null). */
  nextMenuAction(): MenuAction | null {
    this.menuQuiet = this.quietQueue.shift() ?? Infinity;
    this.menuPlayer = this.whoQueue.shift() ?? -1;
    return this.menuQueue.shift() ?? null;
  }

  clearMenuActions(): void {
    this.menuQueue.length = this.quietQueue.length = this.whoQueue.length = 0;
  }

  /** Vide tous les fronts « système » (changement d'écran). */
  clearEdges(): void {
    this.startEdge = this.pauseEdge = this.helpEdge = this.minimapEdge = this.photoEdge = this.replayEdge = false;
    for (const s of this.slots) s.resetEdge = false;
    this.clearMenuActions();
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
  /** Touche V : revoir le coup ou l'arrivée. */
  consumeReplay(): boolean {
    const v = this.replayEdge;
    this.replayEdge = false;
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

  /** Suit les branchements et confie les manettes : solo → la dernière touchée ; 2 joueurs → 1re / 2e, ou la seule → J2. */
  private assignPads(pads: readonly (Gamepad | null)[]): void {
    this.pads = pads;
    const list = this.connectedPads;
    list.length = 0;
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (p && p.connected) list.push(p.index);
    }
    for (let i = 0; i < this.playerCount; i++) {
      const s = this.slots[i];
      if (s.pad === null || list.includes(s.pad)) continue;
      const used = s.inHand;
      s.lostPad = s.pad;
      s.pad = null;
      this.setInHand(i, false);
      this.onPadLost?.(i, used);
    }
    // Débranchées : tout est oublié, la prochaine à prendre cet index sera une nouvelle venue.
    for (let j = 0; j < this.padIds.length; j++) {
      if (!this.padIds[j] || list.includes(j)) continue;
      this.padIds[j] = '';
      this.padTouched[j] = false;
      this.prevButtons[j].length = 0;
    }
    const s0 = this.slots[0];
    const s1 = this.slots[1];
    const fresh = s0.pad === null && s1.pad === null && s0.lostPad < 0 && s1.lostPad < 0;
    for (let j = 0; j < list.length; j++) {
      const idx = list[j];
      const isNew = !this.padIds[idx];
      if (isNew) {
        this.padIds[idx] = pads[idx]?.id || 'pad';
        this.prevButtons[idx] ??= [];
        this.prevFar[idx] = false;
      }
      if (s0.pad === idx || s1.pad === idx) continue;
      let to = -1;
      if (this.playerCount === 1) to = s0.pad === null ? 0 : -1;
      else if (fresh) to = list.length >= 2 ? (j < 2 ? j : -1) : 1;
      else if (s0.pad === null && s0.lostPad === idx) to = 0;
      else if (s1.pad === null && s1.lostPad === idx) to = 1;
      else if (s0.pad === null && s0.lostPad >= 0) to = 0;
      else if (s1.pad === null && s1.lostPad >= 0) to = 1;
      else to = s0.pad === null ? 0 : s1.pad === null ? 1 : -1;
      if (to < 0) continue;
      const s = this.slots[to];
      const pad = pads[idx];
      // Rebranchée en pleine partie : l'appui qui la réveille ne valide rien.
      if (s.lostPad >= 0 && isNew && pad) this.remember(pad);
      s.pad = idx;
      s.lostPad = -1;
      s.prevPadDrift = false;
      this.setInHand(to, this.padTouched[idx] === true);
      if (isNew) this.onPadFound?.(to, this.padIds[idx]);
    }
  }

  /** Mémorise les boutons d'une manette pour les fronts de l'image suivante. */
  private remember(pad: Gamepad): void {
    const prev = this.prevButtons[pad.index];
    for (let i = 0; i < pad.buttons.length; i++) prev[i] = this.padPressed(pad, i);
    this.prevFar[pad.index] = Math.max(Math.abs(pad.axes[0] ?? 0), Math.abs(pad.axes[1] ?? 0)) > PICK_UP;
  }

  /** Nouveau bouton enfoncé ou stick poussé depuis l'image précédente ? */
  private justUsed(pad: Gamepad): boolean {
    const prev = this.prevButtons[pad.index];
    for (let i = 0; i < pad.buttons.length; i++) if (!prev[i] && this.padPressed(pad, i)) return true;
    return !this.prevFar[pad.index] && Math.max(Math.abs(pad.axes[0] ?? 0), Math.abs(pad.axes[1] ?? 0)) > PICK_UP;
  }

  /** La manette vient-elle d'être prise en main ? En solo, la dernière touchée devient celle du joueur. */
  private trackUse(pad: Gamepad): void {
    if (!this.justUsed(pad)) return;
    this.padTouched[pad.index] = true;
    if (this.playerCount === 1) this.slots[0].pad = pad.index;
    for (let i = 0; i < this.playerCount; i++) if (this.slots[i].pad === pad.index) this.setInHand(i, true);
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

      const prev = this.prevButtons[pad.index];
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
      this.remember(pad);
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

  private edge(pad: Gamepad, prev: readonly boolean[], i: number): boolean {
    return !prev[i] && this.padPressed(pad, i);
  }

  /** Nouvel appui : depuis combien de temps (s) ce bouton était au repos ; -1 sinon. */
  private buttonQuiet(pad: Gamepad, prev: readonly boolean[], i: number): number {
    const down = this.padPressed(pad, i);
    if (down === !!prev[i]) return -1;
    const key = pad.index * 32 + i;
    const now = performance.now();
    const quiet = (now - (this.buttonUsedAt.get(key) ?? -Infinity)) / 1000;
    this.buttonUsedAt.set(key, now);
    return down ? quiet : -1;
  }

  /** Doigt ou stylet posé (`down`) ou levé ; la souris ne conduit pas. */
  private onPointer(e: PointerEvent, down: boolean): void {
    const touch = e.pointerType === 'touch' || e.pointerType === 'pen';
    if (!touch) {
      if (down) this.tapQuiet = null;
      return;
    }
    const now = performance.now();
    if (down) this.tapQuiet = (now - this.touchUsedAt) / 1000;
    this.touchUsedAt = now;
  }

  /** Fronts système + navigation de menu d'une manette (`prev` = boutons du pas précédent, mis à jour par l'appelant). */
  private padMenu(pad: Gamepad, prev: boolean[], sx: number, sy: number): void {
    const who = !this.duoMenu ? -1 : this.slots[0].pad === pad.index ? 0 : this.slots[1].pad === pad.index ? 1 : -1;
    const ok = padButtonsOf(this.padIds[pad.index]).okIndex; // Nintendo : A est à droite
    // A et B accélèrent et freinent : leur repos est mesuré. Start ne conduit pas.
    const okQuiet = this.buttonQuiet(pad, prev, ok);
    const start = this.edge(pad, prev, 9);
    if (okQuiet >= 0 || start) {
      this.startEdge = true;
      this.pushMenu('confirm', start ? Infinity : okQuiet, who);
    }
    if (start) this.pauseEdge = true;
    const backQuiet = this.buttonQuiet(pad, prev, 1 - ok);
    if (backQuiet >= 0) this.pushMenu('back', backQuiet, who);
    if (this.edge(pad, prev, 12)) this.pushMenu('up', Infinity, who);
    if (this.edge(pad, prev, 13)) this.pushMenu('down', Infinity, who);
    if (this.edge(pad, prev, 14)) this.pushMenu('left', Infinity, who);
    if (this.edge(pad, prev, 15)) this.pushMenu('right', Infinity, who);
    const pi = pad.index;
    const px = this.prevNavX[pi] ?? 0;
    const py = this.prevNavY[pi] ?? 0;
    const nx = Math.abs(sx) > 0.6 ? Math.sign(sx) : Math.abs(sx) < 0.4 ? 0 : px;
    const ny = Math.abs(sy) > 0.6 ? Math.sign(sy) : Math.abs(sy) < 0.4 ? 0 : py;
    if (nx !== 0 && nx !== px) this.pushMenu(nx < 0 ? 'left' : 'right', Infinity, who);
    if (ny !== 0 && ny !== py) this.pushMenu(ny < 0 ? 'up' : 'down', Infinity, who);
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
    for (let j = 0; j < this.connectedPads.length; j++) {
      const pad = pads[this.connectedPads[j]];
      if (pad) this.trackUse(pad);
    }
    for (let i = 0; i < this.playerCount; i++) this.readSlot(this.slots[i], pads);
    // Manettes non assignées : navigation de menu seulement (ex. 2e manette en solo).
    for (let j = 0; j < this.connectedPads.length; j++) {
      const idx = this.connectedPads[j];
      let assigned = false;
      for (let i = 0; i < this.playerCount; i++) if (this.slots[i].pad === idx) assigned = true;
      if (assigned) continue;
      const pad = pads[idx];
      if (!pad) continue;
      this.padMenu(pad, this.prevButtons[idx], pad.axes[0] ?? 0, pad.axes[1] ?? 0);
      this.remember(pad);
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

/** `padButtons` par nom de manette, gardé : aucune analyse de texte par image. */
const labelCache = new Map<string, PadButtons>();
function padButtonsOf(id: string): PadButtons {
  let b = labelCache.get(id);
  if (!b) labelCache.set(id, (b = padButtons(id)));
  return b;
}

const NEUTRAL_INPUT: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false, useSignature: false };
