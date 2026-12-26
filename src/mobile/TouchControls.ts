/**
 * Contrôles tactiles (DOM par-dessus le canvas, multi-touch via Pointer Events, `touch-action: none`).
 *
 * Droitier (défaut) ; en gaucher (`html.mk-left`), les deux moitiés sont échangées par src/mobile/layout.css.
 * - Moitié gauche : joystick virtuel flottant (la base apparaît sous le doigt) → braquage analogique.
 * - Droite : Drift/Saut (maintenir ; appui en l'air = figure), Objet, Signature, Frein (+ Gaz si
 *   l'accélération automatique est coupée). Glisser vers le haut/bas/côté sur la zone droite en l'air = figure.
 * - Haut : pause, bascule accélération auto (« AUTO »), bascule gyroscope (permission iOS demandée au tap).
 *
 * Écrit dans `input.touch` (fusionné par `Input.poll()`) ; figures/pause via `input.pushTrick()` / `pushPause()`.
 * Aucune allocation dans `update()` (appelé à chaque frame).
 *
 * iOS / WebKit (docs/MOBILE-IOS.md) :
 * - Pas de `setPointerCapture` pour les doigts : WebKit iOS capture déjà implicitement le pointeur tactile sur
 *   l'élément touché ; transférer la capture vers la racine déclenchait un `lostpointercapture` (qui remonte)
 *   juste après `pointerdown` → le joystick était relâché aussitôt. On ne traite `lostpointercapture` que pour
 *   la capture explicite (souris / stylet) posée sur la racine.
 * - `touchstart` / `touchmove` non passifs + `preventDefault` : ni défilement, ni zoom, ni loupe pendant le pilotage.
 * - Gyroscope : `DeviceOrientationEvent.requestPermission()` appelé de façon synchrone dans le handler du tap ;
 *   la permission iOS ne survit pas au rechargement → bouton « Activer le gyroscope » tant qu'elle manque.
 */
import type { Input } from '../core/Input';
import type { RaceContext } from '../core/types';
import { RELAIS_TEXTS } from '../ui/relaisTexts';
import {
  BTN_SIZE_DEFAULT,
  BTN_SIZE_STEPS,
  BTN_UP_DEFAULT,
  BTN_UP_STEPS,
  GYRO_DEADZONE_DEG,
  GYRO_EXPO,
  GYRO_NO_DATA_S,
  GYRO_MAX_DEG,
  GYRO_SENS_DEFAULT,
  GYRO_SENS_STEPS,
  GYRO_SMOOTH_TAU,
  GYRO_STEER_RETURN_RATE,
  GYRO_STEER_RISE_RATE,
  JOYSTICK_DEADZONE,
  JOYSTICK_EXPO,
  JOYSTICK_FOLLOW,
  JOYSTICK_RADIUS,
  STEER_EXPO_MAX,
  STEER_EXPO_MIN,
  STEER_SENS_DEFAULT,
  STEER_SENS_STEPS,
  SWIPE_MAX_TIME,
  SWIPE_MIN_DIST,
  TOUCH_STEER_RETURN_RATE,
  TOUCH_STEER_RISE_RATE,
} from './config';
import {
  autoThrottle,
  joystickToSteer,
  landscapeTiltDeg,
  resolveScreenAngle,
  slewSteer,
  steerExpo,
  swipeToTrick,
  tiltToSteer,
} from './touchMath';
import { t } from '../i18n';

export type RacePhase = RaceContext['phase'];

/** Ce dont les contrôles ont besoin du jeu (interface étroite, testable). */
export interface TouchHost {
  readonly input: Input;
  /** Les contrôles de course doivent-ils être affichés (course en cours, pas de pause / tableau final) ? */
  controlsVisible(): boolean;
  phase(): RacePhase | null;
  /** Manette en main : seule la pause reste affichée. */
  padInUse?(): boolean;
  /** Relais : zone de témoin ouverte, le bouton Objet devient celui du témoin. */
  baton?(): boolean;
  /** Message court à l'écran (toast du HUD) : permission refusée, gyroscope muet… */
  notify?(msg: string): void;
}

/**
 * État du gyroscope : `off` (coupé), `needs-permission` (iOS : il faut un tap pour demander l'accès),
 * `pending` (écoute, aucune mesure encore), `on` (mesures reçues), `denied` (refusé), `nodata` (aucune mesure
 * après GYRO_NO_DATA_S), `unsupported` (pas de DeviceOrientationEvent).
 */
export type GyroStatus = 'off' | 'needs-permission' | 'pending' | 'on' | 'denied' | 'nodata' | 'unsupported';

/** Message affiché si iOS refuse l'accès au mouvement. */
export const GYRO_DENIED_MSG =
  t('mob.gyroDenied');

const GYRO_SILENT_MSG = t('mob.gyroSilent');

const ITEM_HTML = `<b>${t('touch.item')}</b>`;

type Act = 'stick' | 'drift' | 'item' | 'sig' | 'brake' | 'gas' | 'zone';

interface Ptr {
  id: number;
  act: Act;
  x0: number;
  y0: number;
  t0: number;
  swiped: boolean;
}

const STORAGE_KEY = 'elysee-kart.touch';

interface TouchPrefs {
  autoAccel: boolean;
  gyro: boolean;
  /** Sensibilité de la direction (joystick), multiplicateur parmi STEER_SENS_STEPS. */
  steerSens: number;
  /** Sensibilité du gyroscope, multiplicateur parmi GYRO_SENS_STEPS. */
  gyroSens: number;
  /** Taille des boutons (BTN_SIZE_STEPS), hauteur (BTN_UP_STEPS, px), commandes en miroir pour gaucher. */
  btnSize: number;
  btnUp: number;
  leftHanded: boolean;
}

/** Ramène une valeur sauvegardée sur le pas autorisé le plus proche (défaut si invalide). */
export function snapSens(v: unknown, steps: readonly number[], def: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return def;
  let best = steps[0] ?? def;
  for (const s of steps) if (Math.abs(s - v) < Math.abs(best - v)) best = s;
  return best;
}

/** Pas suivant (boucle) d'un réglage de sensibilité. */
export function nextSens(v: number, steps: readonly number[]): number {
  const i = steps.indexOf(v);
  return steps[(i + 1) % steps.length] ?? v;
}

export function loadTouchPrefs(): TouchPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<TouchPrefs>;
      return {
        autoAccel: p.autoAccel !== false,
        gyro: p.gyro === true,
        steerSens: snapSens(p.steerSens, STEER_SENS_STEPS, STEER_SENS_DEFAULT),
        gyroSens: snapSens(p.gyroSens, GYRO_SENS_STEPS, GYRO_SENS_DEFAULT),
        btnSize: snapSens(p.btnSize, BTN_SIZE_STEPS, BTN_SIZE_DEFAULT),
        btnUp: snapSens(p.btnUp, BTN_UP_STEPS, BTN_UP_DEFAULT),
        leftHanded: p.leftHanded === true,
      };
    }
  } catch {
    /* stockage indisponible */
  }
  return {
    autoAccel: true,
    gyro: false,
    steerSens: STEER_SENS_DEFAULT,
    gyroSens: GYRO_SENS_DEFAULT,
    btnSize: BTN_SIZE_DEFAULT,
    btnUp: BTN_UP_DEFAULT,
    leftHanded: false,
  };
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

type OrientationPermission = { requestPermission?: () => Promise<'granted' | 'denied'> };

function orientationApi(): OrientationPermission | undefined {
  return (globalThis as { DeviceOrientationEvent?: OrientationPermission }).DeviceOrientationEvent;
}

/** Angle courant de l'écran (voir `resolveScreenAngle`). */
function currentScreenAngle(): number {
  const so = typeof screen !== 'undefined' ? screen.orientation : undefined;
  const wo = typeof window !== 'undefined' ? (window as Window & { orientation?: number }).orientation : undefined;
  return resolveScreenAngle(so?.angle, wo);
}

export class TouchControls {
  readonly root: HTMLDivElement;
  private readonly host: TouchHost;
  private readonly stickBase: HTMLDivElement;
  private readonly stickKnob: HTMLDivElement;
  private readonly gasBtn: HTMLButtonElement;
  private readonly autoBtn: HTMLButtonElement;
  private readonly gyroBtn: HTMLButtonElement;
  /** « Activer le gyroscope » : visible en course quand le gyroscope est voulu mais inactif (permission iOS…). */
  private readonly gyroAskBtn: HTMLButtonElement;
  private gyroAskShown = false;
  private readonly buttons: Partial<Record<Act, HTMLElement>> = {};
  private readonly ptrs: Ptr[] = [];
  private stickId = -1;
  private stickCx = 0;
  private stickCy = 0;
  private stickDx = 0;
  private stickDy = 0;
  private held: Record<Act, number> = { stick: 0, drift: 0, item: 0, sig: 0, brake: 0, gas: 0, zone: 0 };
  private visible = false;
  private rootShown = false;
  private padMode = false;
  private readonly prefs: TouchPrefs;
  /** Gyroscope : inclinaison brute (deg), neutre calibré, braquage lissé. */
  private tilt = 0;
  private tiltNeutral = 0;
  private tiltValid = false;
  private gyroSteer = 0;
  /** Braquage tactile après limiteur de montée (valeur écrite dans `input.touch.steer`). */
  private steerOut = 0;
  private gyroListening = false;
  private gyroState: GyroStatus = 'off';
  /** Permission iOS obtenue pendant cette session (ou inutile : Android, desktop). */
  private gyroGranted = false;
  /** Temps (s) écoulé depuis l'activation sans mesure reçue. */
  private gyroWait = 0;
  private lastPhase: RacePhase | null = null;
  private batonShown = false;
  /** Horloge des gestes (s), avancée par update(). */
  private clock = 0;

  constructor(parent: HTMLElement, host: TouchHost) {
    this.host = host;
    this.prefs = loadTouchPrefs();
    const root = el('div', 'mk-touch hidden', parent);
    this.root = root;
    el('div', 'mk-zone mk-zone-left', root).dataset.act = 'stick';
    el('div', 'mk-zone mk-zone-right', root).dataset.act = 'zone';
    this.stickBase = el('div', 'mk-stick-base idle', root);
    this.stickKnob = el('div', 'mk-stick-knob', this.stickBase);
    el('div', 'mk-stick-hint', this.stickBase, t('touch.steer'));

    const btn = (act: Act, cls: string, html: string): HTMLButtonElement => {
      const b = el('button', `mk-btn ${cls}`, root, html);
      b.type = 'button';
      b.dataset.act = act;
      this.buttons[act] = b;
      return b;
    };
    btn('drift', 'mk-drift', `<b>${t('touch.drift')}</b><small>${t('touch.driftSub')}</small>`);
    btn('item', 'mk-item', ITEM_HTML);
    btn('sig', 'mk-sig', `<b>${t('touch.signature').replace('SIGNATURE', 'SIGNA&shy;TURE')}</b>`);
    btn('brake', 'mk-brake', `<b>${t('touch.brake')}</b>`);
    this.gasBtn = btn('gas', 'mk-gas', `<b>${t('touch.gas')}</b>`);

    const top = el('div', 'mk-top', root);
    this.autoBtn = el('button', 'mk-chip mk-auto', top, 'AUTO');
    this.autoBtn.type = 'button';
    this.autoBtn.title = t('mob.autoTitle');
    this.gyroBtn = el('button', 'mk-chip mk-gyro', top, 'GYRO');
    this.gyroBtn.type = 'button';
    this.gyroBtn.title = t('mob.gyroTitle');
    this.gyroAskBtn = el('button', 'mk-gyro-ask hidden', root, t('mob.gyroOn'));
    this.gyroAskBtn.type = 'button';
    const pause = el('button', 'mk-chip mk-pause', top, '<i></i><i></i>');
    pause.type = 'button';
    pause.setAttribute('aria-label', 'Pause');
    const reset = el('button', 'mk-chip mk-reset', top, '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.2-5.1M7.5 2.5v4.6h4.6" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>');
    reset.type = 'button';
    reset.setAttribute('aria-label', t('touch.respawn'));

    this.autoBtn.addEventListener('click', () => this.setAutoAccel(!this.prefs.autoAccel));
    // Handlers synchrones : la demande de permission iOS doit partir dans le geste lui-même.
    this.gyroBtn.addEventListener('click', () => void this.setGyro(!this.prefs.gyro));
    this.gyroAskBtn.addEventListener('click', () => void this.setGyro(true));
    pause.addEventListener('click', () => host.input.pushPause());
    reset.addEventListener('click', () => host.input.pushReset());
    for (const b of [this.autoBtn, this.gyroBtn, this.gyroAskBtn, pause, reset]) b.addEventListener('pointerdown', (e) => e.stopPropagation());

    root.addEventListener('pointerdown', this.onDown);
    root.addEventListener('pointermove', this.onMove);
    root.addEventListener('pointerup', this.onUp);
    root.addEventListener('pointercancel', this.onUp);
    root.addEventListener('lostpointercapture', this.onLostCapture);
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    // Non passifs : sur iOS, sans preventDefault, un glissé peut encore défiler / zoomer / ouvrir la loupe.
    root.addEventListener('touchstart', this.onTouchStart, { passive: false });
    root.addEventListener('touchmove', this.onTouchMove, { passive: false });

    this.refreshPrefs();
    if (this.prefs.gyro) {
      const DOE = orientationApi();
      if (!DOE) this.gyroState = 'unsupported';
      else if (typeof DOE.requestPermission === 'function') this.gyroState = 'needs-permission'; // iOS : la permission ne survit pas au rechargement
      else {
        this.gyroGranted = true;
        this.gyroState = 'pending';
      }
      this.startGyro();
    }
  }

  get autoAccel(): boolean {
    return this.prefs.autoAccel;
  }
  get gyro(): boolean {
    return this.prefs.gyro;
  }
  get isVisible(): boolean {
    return this.visible;
  }
  /** État détaillé du gyroscope (debug / tests). */
  get gyroStatus(): GyroStatus {
    return this.gyroState;
  }
  /** Le bouton « Activer le gyroscope » est-il affiché ? */
  get gyroAskVisible(): boolean {
    return this.gyroAskShown;
  }

  /** Sensibilité de la direction (1 = 100 %). */
  get steerSensitivity(): number {
    return this.prefs.steerSens;
  }
  /** Sensibilité du gyroscope (1 = 100 %). */
  get gyroSensitivity(): number {
    return this.prefs.gyroSens;
  }

  setSteerSensitivity(v: number): void {
    this.prefs.steerSens = snapSens(v, STEER_SENS_STEPS, STEER_SENS_DEFAULT);
    this.savePrefs();
  }

  setGyroSensitivity(v: number): void {
    this.prefs.gyroSens = snapSens(v, GYRO_SENS_STEPS, GYRO_SENS_DEFAULT);
    this.savePrefs();
  }

  get buttonSize(): number {
    return this.prefs.btnSize;
  }
  get buttonHeight(): number {
    return this.prefs.btnUp;
  }
  get leftHanded(): boolean {
    return this.prefs.leftHanded;
  }

  setButtonSize(v: number): void {
    this.prefs.btnSize = snapSens(v, BTN_SIZE_STEPS, BTN_SIZE_DEFAULT);
    this.savePrefs();
    this.refreshPrefs();
  }

  setButtonHeight(v: number): void {
    this.prefs.btnUp = snapSens(v, BTN_UP_STEPS, BTN_UP_DEFAULT);
    this.savePrefs();
    this.refreshPrefs();
  }

  setLeftHanded(v: boolean): void {
    this.prefs.leftHanded = v;
    this.savePrefs();
    this.refreshPrefs();
  }

  setAutoAccel(v: boolean): void {
    this.prefs.autoAccel = v;
    this.savePrefs();
    this.refreshPrefs();
  }

  /**
   * Active/coupe le gyroscope. Sur iOS, DOIT être appelé de façon synchrone depuis un handler de tap/click :
   * `requestPermission()` est invoqué avant tout `await` (sinon iOS refuse sans rien afficher).
   */
  setGyro(v: boolean): Promise<boolean> {
    if (!v) {
      this.applyGyro(false, 'off');
      return Promise.resolve(false);
    }
    const DOE = orientationApi();
    if (!DOE) {
      this.applyGyro(false, 'unsupported');
      this.host.notify?.(t('mob.gyroNone'));
      return Promise.resolve(false);
    }
    if (typeof DOE.requestPermission !== 'function' || this.gyroGranted) {
      this.gyroGranted = true;
      this.applyGyro(true, 'pending');
      return Promise.resolve(true);
    }
    let req: Promise<'granted' | 'denied'>;
    try {
      req = DOE.requestPermission(); // appel synchrone, dans le geste
    } catch {
      req = Promise.resolve('denied');
    }
    return req.then(
      (r) => this.onPermission(r === 'granted'),
      () => this.onPermission(false),
    );
  }

  private onPermission(granted: boolean): boolean {
    this.gyroGranted = granted;
    if (granted) this.applyGyro(true, 'pending');
    else {
      this.applyGyro(false, 'denied');
      this.host.notify?.(GYRO_DENIED_MSG);
    }
    return granted;
  }

  private applyGyro(on: boolean, state: GyroStatus): void {
    this.prefs.gyro = on;
    this.gyroState = state;
    this.gyroWait = 0;
    if (on) {
      this.tiltValid = false; // recalibre le neutre sur la prochaine mesure
      this.gyroSteer = 0;
      this.startGyro();
    }
    this.savePrefs();
    this.refreshPrefs();
  }

  private startGyro(): void {
    if (this.gyroListening || typeof window === 'undefined') return;
    this.gyroListening = true;
    window.addEventListener('deviceorientation', this.onOrientation);
  }

  private onOrientation = (e: DeviceOrientationEvent): void => {
    if (e.beta === null || e.gamma === null) return;
    this.tilt = landscapeTiltDeg(e.beta, e.gamma, currentScreenAngle());
    if (this.prefs.gyro && this.gyroState !== 'on') {
      this.gyroState = 'on';
      this.gyroGranted = true;
    }
    if (!this.tiltValid) {
      this.tiltNeutral = this.tilt;
      this.tiltValid = true;
    }
  };

  /** Recalibre le neutre du gyroscope sur la position actuelle du téléphone. */
  recalibrateGyro(): void {
    this.tiltNeutral = this.tilt;
  }

  private savePrefs(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.prefs));
    } catch {
      /* stockage indisponible */
    }
  }

  private refreshPrefs(): void {
    this.autoBtn.classList.toggle('on', this.prefs.autoAccel);
    this.gyroBtn.classList.toggle('on', this.prefs.gyro);
    this.gasBtn.classList.toggle('hidden', this.prefs.autoAccel);
    this.root.classList.toggle('gyro', this.prefs.gyro);
    // Disposition : lue par src/mobile/layout.css (le HUD suit les boutons).
    const html = document.documentElement;
    html.style.setProperty('--mk-size', String(this.prefs.btnSize));
    html.style.setProperty('--mk-up', `${this.prefs.btnUp}px`);
    html.classList.toggle('mk-left', this.prefs.leftHanded);
  }

  // ─────────────────────────── Pointeurs ───────────────────────────

  private actOf(target: EventTarget | null): Act | null {
    let n = target as HTMLElement | null;
    while (n && n !== this.root) {
      const a = n.dataset?.act as Act | undefined;
      if (a) return a;
      n = n.parentElement;
    }
    return null;
  }

  private onTouchStart = (e: TouchEvent): void => {
    // Pas sur les pastilles / « Activer le gyroscope » : leur `click` doit partir (geste requis par iOS).
    if (e.cancelable && this.actOf(e.target)) e.preventDefault();
  };

  private onTouchMove = (e: TouchEvent): void => {
    if (e.cancelable) e.preventDefault();
  };

  private onDown = (e: PointerEvent): void => {
    const act = this.actOf(e.target);
    if (!act) return;
    e.preventDefault();
    // Doigt : capture implicite du navigateur (WebKit iOS la gère lui-même ; la transférer = lostpointercapture).
    if (e.pointerType !== 'touch') {
      try {
        this.root.setPointerCapture(e.pointerId);
      } catch {
        /* pointeur synthétique */
      }
    }
    this.release(e.pointerId);
    this.ptrs.push({ id: e.pointerId, act, x0: e.clientX, y0: e.clientY, t0: this.clock, swiped: false });
    this.held[act]++;
    this.buttons[act]?.classList.add('down');
    if (act === 'stick' && this.stickId < 0) {
      this.stickId = e.pointerId;
      this.stickCx = e.clientX;
      this.stickCy = e.clientY;
      this.stickDx = this.stickDy = 0;
      this.placeStick();
    }
  };

  private find(id: number): Ptr | null {
    for (let i = 0; i < this.ptrs.length; i++) if (this.ptrs[i].id === id) return this.ptrs[i];
    return null;
  }

  private onMove = (e: PointerEvent): void => {
    const p = this.find(e.pointerId);
    if (!p) return;
    e.preventDefault();
    if (p.id === this.stickId) {
      let dx = e.clientX - this.stickCx;
      let dy = e.clientY - this.stickCy;
      const d = Math.hypot(dx, dy);
      const follow = JOYSTICK_RADIUS * JOYSTICK_FOLLOW;
      if (d > follow) {
        // joystick flottant : la base suit le doigt
        const k = (d - follow) / d;
        this.stickCx += dx * k;
        this.stickCy += dy * k;
        dx = e.clientX - this.stickCx;
        dy = e.clientY - this.stickCy;
      }
      this.stickDx = dx;
      this.stickDy = dy;
      this.placeStick();
      return;
    }
    // Zone droite (boutons compris) : glissé rapide = figure (ignorée au sol par Input.pushTrick)
    if (!p.swiped && this.clock - p.t0 <= SWIPE_MAX_TIME) {
      const trick = swipeToTrick(e.clientX - p.x0, e.clientY - p.y0, SWIPE_MIN_DIST);
      if (trick) {
        p.swiped = true;
        this.host.input.pushTrick(trick);
      }
    }
  };

  private onUp = (e: PointerEvent): void => {
    this.release(e.pointerId);
  };

  /** Perte de la capture explicite (souris / stylet) posée sur la racine. Ignore la capture implicite des doigts. */
  private onLostCapture = (e: PointerEvent): void => {
    if (e.target === this.root && e.pointerType !== 'touch') this.release(e.pointerId);
  };

  private release(id: number): void {
    for (let i = 0; i < this.ptrs.length; i++) {
      const p = this.ptrs[i];
      if (p.id !== id) continue;
      this.ptrs.splice(i, 1);
      this.held[p.act] = Math.max(0, this.held[p.act] - 1);
      if (this.held[p.act] === 0) this.buttons[p.act]?.classList.remove('down');
      if (id === this.stickId) {
        this.stickId = -1;
        this.stickDx = this.stickDy = 0;
        this.placeStick();
      }
      return;
    }
  }

  private releaseAll(): void {
    while (this.ptrs.length > 0) this.release(this.ptrs[this.ptrs.length - 1].id);
  }

  private placeStick(): void {
    const b = this.stickBase;
    if (this.stickId < 0) {
      b.classList.add('idle');
      b.style.transform = '';
      this.stickKnob.style.transform = '';
      return;
    }
    b.classList.remove('idle');
    b.style.transform = `translate(${this.stickCx}px, ${this.stickCy}px)`;
    const d = Math.hypot(this.stickDx, this.stickDy);
    const k = d > JOYSTICK_RADIUS ? JOYSTICK_RADIUS / d : 1;
    this.stickKnob.style.transform = `translate(${this.stickDx * k}px, ${this.stickDy * k}px)`;
  }

  // ─────────────────────────── Frame ───────────────────────────

  /** À appeler à chaque frame : visibilité + écriture de `input.touch`. */
  update(dt: number): void {
    this.clock += dt;
    const shown = this.host.controlsVisible();
    const pad = this.host.padInUse?.() ?? false;
    if (shown !== this.rootShown) this.root.classList.toggle('hidden', !(this.rootShown = shown));
    if (pad !== this.padMode) this.root.classList.toggle('mk-pad', (this.padMode = pad));
    const show = shown && !pad;
    if (show !== this.visible) {
      this.visible = show;
      if (!show) this.releaseAll();
    }
    const baton = this.host.baton?.() ?? false;
    if (baton !== this.batonShown) {
      this.batonShown = baton;
      const b = this.buttons.item;
      b?.classList.toggle('baton', baton);
      if (b) b.innerHTML = baton ? `<b>${RELAIS_TEXTS.touch}</b>` : ITEM_HTML;
    }
    const phase = this.host.phase();
    // Calibrage du neutre du gyroscope au départ (feux) : la position de jeu, pas celle du menu.
    if (phase !== this.lastPhase) {
      if (phase === 'countdown') this.tiltValid = false;
      this.lastPhase = phase;
    }
    if (this.prefs.gyro && this.gyroState === 'pending') {
      this.gyroWait += dt;
      if (this.gyroWait > GYRO_NO_DATA_S) {
        this.gyroState = 'nodata';
        if (show) this.host.notify?.(GYRO_SILENT_MSG);
      }
    }
    const ask = show && this.prefs.gyro && (this.gyroState === 'needs-permission' || this.gyroState === 'nodata');
    if (ask !== this.gyroAskShown) {
      this.gyroAskShown = ask;
      this.gyroAskBtn.classList.toggle('hidden', !ask);
    }
    const t = this.host.input.touch;
    t.active = show;
    t.autoGas = this.prefs.autoAccel;
    if (!show) {
      t.steer = t.throttle = t.brake = 0;
      this.steerOut = 0;
      t.drift = t.useItem = t.useSignature = false;
      return;
    }
    // Joystick : zone morte → courbe expo (douceur selon la sensibilité) ; la butée donne toujours le plein braquage.
    const sens = this.prefs.steerSens;
    const expo = steerExpo(JOYSTICK_EXPO, sens, STEER_EXPO_MIN, STEER_EXPO_MAX);
    let steer = this.stickId >= 0 ? joystickToSteer(this.stickDx, JOYSTICK_RADIUS, JOYSTICK_DEADZONE, expo) : 0;
    let rise = TOUCH_STEER_RISE_RATE * sens;
    let back = TOUCH_STEER_RETURN_RATE;
    if (this.prefs.gyro && this.gyroState === 'on' && this.tiltValid) {
      // Gyroscope : plein braquage à GYRO_MAX_DEG / sensibilité, zone morte, courbe expo, puis lissage.
      const maxDeg = GYRO_MAX_DEG / this.prefs.gyroSens;
      const target = tiltToSteer(this.tilt - this.tiltNeutral, maxDeg, GYRO_DEADZONE_DEG, GYRO_EXPO);
      this.gyroSteer += (target - this.gyroSteer) * (1 - Math.exp(-dt / GYRO_SMOOTH_TAU));
      if (Math.abs(this.gyroSteer) >= Math.abs(steer)) {
        steer = this.gyroSteer;
        rise = GYRO_STEER_RISE_RATE * this.prefs.gyroSens; // sa propre sensibilité, pas celle du joystick
        back = GYRO_STEER_RETURN_RATE;
      }
    }
    // Montée limitée (comme le clavier lissé) : plus de saut 0 → ±1 quand le pouce part en butée.
    this.steerOut = slewSteer(this.steerOut, steer, dt, rise, back);
    const braking = this.held.brake > 0;
    t.steer = this.steerOut;
    t.brake = braking ? 1 : 0;
    t.throttle = Math.max(autoThrottle(this.prefs.autoAccel, phase, braking), this.held.gas > 0 ? 1 : 0);
    t.drift = this.held.drift > 0;
    t.useItem = this.held.item > 0;
    t.useSignature = this.held.sig > 0;
  }

  dispose(): void {
    if (this.gyroListening) window.removeEventListener('deviceorientation', this.onOrientation);
    this.root.remove();
  }
}
