/**
 * Contrôles tactiles (DOM par-dessus le canvas, multi-touch via Pointer Events, `touch-action: none`).
 *
 * - Moitié gauche : joystick virtuel flottant (la base apparaît sous le doigt) → braquage analogique.
 * - Droite : Drift/Saut (maintenir ; appui en l'air = figure), Objet, Signature, Frein (+ Gaz si
 *   l'accélération automatique est coupée). Glisser vers le haut/bas/côté sur la zone droite en l'air = figure.
 * - Haut : pause, bascule accélération auto (« AUTO »), bascule gyroscope (permission iOS demandée au tap).
 *
 * Écrit dans `input.touch` (fusionné par `Input.poll()`) ; figures/pause via `input.pushTrick()` / `pushPause()`.
 * Aucune allocation dans `update()` (appelé à chaque frame).
 */
import type { Input } from '../core/Input';
import type { RaceContext } from '../core/types';
import {
  GYRO_DEADZONE_DEG,
  GYRO_MAX_DEG,
  GYRO_SMOOTH_TAU,
  JOYSTICK_DEADZONE,
  JOYSTICK_EXPO,
  JOYSTICK_FOLLOW,
  JOYSTICK_RADIUS,
  SWIPE_MAX_TIME,
  SWIPE_MIN_DIST,
} from './config';
import { autoThrottle, joystickToSteer, landscapeTiltDeg, swipeToTrick, tiltToSteer } from './touchMath';

export type RacePhase = RaceContext['phase'];

/** Ce dont les contrôles ont besoin du jeu (interface étroite, testable). */
export interface TouchHost {
  readonly input: Input;
  /** Les contrôles de course doivent-ils être affichés (course en cours, pas de pause / tableau final) ? */
  controlsVisible(): boolean;
  phase(): RacePhase | null;
}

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
}

function loadPrefs(): TouchPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<TouchPrefs>;
      return { autoAccel: p.autoAccel !== false, gyro: p.gyro === true };
    }
  } catch {
    /* stockage indisponible */
  }
  return { autoAccel: true, gyro: false };
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

type OrientationPermission = { requestPermission?: () => Promise<'granted' | 'denied'> };

export class TouchControls {
  readonly root: HTMLDivElement;
  private readonly host: TouchHost;
  private readonly stickBase: HTMLDivElement;
  private readonly stickKnob: HTMLDivElement;
  private readonly gasBtn: HTMLButtonElement;
  private readonly autoBtn: HTMLButtonElement;
  private readonly gyroBtn: HTMLButtonElement;
  private readonly buttons: Partial<Record<Act, HTMLElement>> = {};
  private readonly ptrs: Ptr[] = [];
  private stickId = -1;
  private stickCx = 0;
  private stickCy = 0;
  private stickDx = 0;
  private stickDy = 0;
  private held: Record<Act, number> = { stick: 0, drift: 0, item: 0, sig: 0, brake: 0, gas: 0, zone: 0 };
  private visible = false;
  private readonly prefs: TouchPrefs;
  /** Gyroscope : inclinaison brute (deg), neutre calibré, braquage lissé. */
  private tilt = 0;
  private tiltNeutral = 0;
  private tiltValid = false;
  private gyroSteer = 0;
  private gyroListening = false;
  /** Horloge des gestes (s), avancée par update(). */
  private clock = 0;

  constructor(parent: HTMLElement, host: TouchHost) {
    this.host = host;
    this.prefs = loadPrefs();
    const root = el('div', 'mk-touch hidden', parent);
    this.root = root;
    el('div', 'mk-zone mk-zone-left', root).dataset.act = 'stick';
    el('div', 'mk-zone mk-zone-right', root).dataset.act = 'zone';
    this.stickBase = el('div', 'mk-stick-base idle', root);
    this.stickKnob = el('div', 'mk-stick-knob', this.stickBase);
    el('div', 'mk-stick-hint', this.stickBase, 'DIRECTION');

    const btn = (act: Act, cls: string, html: string): HTMLButtonElement => {
      const b = el('button', `mk-btn ${cls}`, root, html);
      b.type = 'button';
      b.dataset.act = act;
      this.buttons[act] = b;
      return b;
    };
    btn('drift', 'mk-drift', '<b>DRIFT</b><small>saut · figure</small>');
    btn('item', 'mk-item', '<b>OBJET</b>');
    btn('sig', 'mk-sig', '<b>SIGNA&shy;TURE</b>');
    btn('brake', 'mk-brake', '<b>FREIN</b>');
    this.gasBtn = btn('gas', 'mk-gas', '<b>GAZ</b>');

    const top = el('div', 'mk-top', root);
    this.autoBtn = el('button', 'mk-chip mk-auto', top, 'AUTO');
    this.autoBtn.type = 'button';
    this.autoBtn.title = 'Accélération automatique';
    this.gyroBtn = el('button', 'mk-chip mk-gyro', top, 'GYRO');
    this.gyroBtn.type = 'button';
    this.gyroBtn.title = 'Diriger en inclinant le téléphone';
    const pause = el('button', 'mk-chip mk-pause', top, '<i></i><i></i>');
    pause.type = 'button';
    pause.setAttribute('aria-label', 'Pause');

    this.autoBtn.addEventListener('click', () => this.setAutoAccel(!this.prefs.autoAccel));
    this.gyroBtn.addEventListener('click', () => void this.setGyro(!this.prefs.gyro));
    pause.addEventListener('click', () => host.input.pushPause());
    for (const b of [this.autoBtn, this.gyroBtn, pause]) b.addEventListener('pointerdown', (e) => e.stopPropagation());

    root.addEventListener('pointerdown', this.onDown);
    root.addEventListener('pointermove', this.onMove);
    root.addEventListener('pointerup', this.onUp);
    root.addEventListener('pointercancel', this.onUp);
    root.addEventListener('lostpointercapture', this.onUp);
    root.addEventListener('contextmenu', (e) => e.preventDefault());

    this.refreshPrefs();
    if (this.prefs.gyro) this.startGyro(); // déjà autorisé lors d'une session précédente (Android) ; iOS redemandera au tap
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

  setAutoAccel(v: boolean): void {
    this.prefs.autoAccel = v;
    this.savePrefs();
    this.refreshPrefs();
  }

  /** Active/coupe le gyroscope. Sur iOS, doit être appelé depuis un geste (demande de permission). */
  async setGyro(v: boolean): Promise<boolean> {
    if (v) {
      const DOE = (globalThis as { DeviceOrientationEvent?: OrientationPermission }).DeviceOrientationEvent;
      if (!DOE) {
        v = false;
      } else if (typeof DOE.requestPermission === 'function') {
        try {
          v = (await DOE.requestPermission()) === 'granted';
        } catch {
          v = false;
        }
      }
    }
    this.prefs.gyro = v;
    if (v) {
      this.tiltValid = false; // recalibre le neutre sur la prochaine mesure
      this.startGyro();
    }
    this.savePrefs();
    this.refreshPrefs();
    return v;
  }

  private startGyro(): void {
    if (this.gyroListening || typeof window === 'undefined') return;
    this.gyroListening = true;
    window.addEventListener('deviceorientation', this.onOrientation);
  }

  private onOrientation = (e: DeviceOrientationEvent): void => {
    if (e.beta === null || e.gamma === null) return;
    const angle = screen.orientation?.angle ?? 0;
    this.tilt = landscapeTiltDeg(e.beta, e.gamma, angle);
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

  private onDown = (e: PointerEvent): void => {
    const act = this.actOf(e.target);
    if (!act) return;
    e.preventDefault();
    try {
      this.root.setPointerCapture(e.pointerId);
    } catch {
      /* pointeur synthétique */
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
    const show = this.host.controlsVisible();
    if (show !== this.visible) {
      this.visible = show;
      this.root.classList.toggle('hidden', !show);
      if (!show) this.releaseAll();
    }
    const t = this.host.input.touch;
    t.active = show;
    if (!show) {
      t.steer = t.throttle = t.brake = 0;
      t.drift = t.useItem = t.useSignature = false;
      return;
    }
    let steer = this.stickId >= 0 ? joystickToSteer(this.stickDx, JOYSTICK_RADIUS, JOYSTICK_DEADZONE, JOYSTICK_EXPO) : 0;
    if (this.prefs.gyro && this.tiltValid) {
      const target = tiltToSteer(this.tilt - this.tiltNeutral, GYRO_MAX_DEG, GYRO_DEADZONE_DEG);
      this.gyroSteer += (target - this.gyroSteer) * (1 - Math.exp(-dt / GYRO_SMOOTH_TAU));
      if (Math.abs(this.gyroSteer) > Math.abs(steer)) steer = this.gyroSteer;
    }
    const braking = this.held.brake > 0;
    t.steer = steer;
    t.brake = braking ? 1 : 0;
    t.throttle = Math.max(autoThrottle(this.prefs.autoAccel, this.host.phase(), braking), this.held.gas > 0 ? 1 : 0);
    t.drift = this.held.drift > 0;
    t.useItem = this.held.item > 0;
    t.useSignature = this.held.sig > 0;
  }

  dispose(): void {
    if (this.gyroListening) window.removeEventListener('deviceorientation', this.onOrientation);
    this.root.remove();
  }
}
