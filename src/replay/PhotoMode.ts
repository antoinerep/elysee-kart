/**
 * Mode photo : jeu figé, caméra libre en orbite autour du kart du joueur (lacet, hauteur, zoom, roulis), FOV,
 * filtres (normal, sépia « affiche de campagne », noir et blanc, saturé), HUD masquable, cadre « affiche électorale »
 * optionnel avec slogan (« VOTEZ <PILOTE> — <tirade> »), export PNG.
 *
 * Export : le rendu WebGL est refait puis copié dans un canvas 2D **dans la même tâche** (le tampon de dessin est
 * encore valide avant la composition : équivalent à `preserveDrawingBuffer` limité à la capture, sans recréer le
 * contexte). Filtre et cadre sont appliqués sur ce canvas 2D, puis `toBlob('image/png')`.
 *
 * Commandes : souris (glisser = orbite / hauteur, molette = zoom), flèches ou ZQSD/WASD (orbite / hauteur),
 * + / − (zoom), [ / ] (FOV), , / . (roulis), 1-4 (filtre), V (cadre), T (nouveau slogan), H (HUD),
 * Entrée (photo PNG). Échap / F : quitter (géré par le Game). Boutons tactiles équivalents dans le panneau.
 */
import * as THREE from 'three';
import { makeSlogan, type SloganParts } from './slogans';
import { track } from '../analytics';
import { t } from '../i18n';

export type PhotoFilter = 'normal' | 'sepia' | 'bw' | 'sat';
export const PHOTO_FILTERS: readonly PhotoFilter[] = ['normal', 'sepia', 'bw', 'sat'];
const FILTER_LABEL: Record<PhotoFilter, string> = { normal: t('photo.normal'), sepia: t('photo.poster'), bw: t('photo.bw'), sat: t('photo.vivid') };
const FILTER_CSS: Record<PhotoFilter, string> = {
  normal: '',
  sepia: 'sepia(0.85) contrast(1.08) saturate(1.1)',
  bw: 'grayscale(1) contrast(1.15)',
  sat: 'saturate(1.9) contrast(1.05)',
};

/** Bornes et vitesses de la caméra photo (présentation). */
export const PHOTO_CAM = {
  DIST_MIN: 1.6,
  DIST_MAX: 30,
  HEIGHT_MIN: 0.25,
  HEIGHT_MAX: 14,
  FOV_MIN: 18,
  FOV_MAX: 95,
  ROLL_MAX: 0.7,
  YAW_SPEED: 1.6,
  HEIGHT_SPEED: 3.5,
  ZOOM_SPEED: 1.4,
  FOV_SPEED: 30,
  ROLL_SPEED: 0.8,
  LOOK_Y: 1.0,
} as const;

const PANEL_CSS = `
.rp-photo { position: absolute; inset: 0; pointer-events: none; }
.rp-photo-frame { position: absolute; inset: 0; display: none; }
.rp-photo-frame.on { display: block; }
.rp-photo-frame .pf-border { position: absolute; inset: 0; border: 3vh solid #f4f1e8; box-shadow: inset 0 0 0 6px #0b2a8a, inset 0 0 0 12px #f4f1e8, inset 0 0 0 18px #d3172e; }
.rp-photo-frame .pf-band { position: absolute; left: 3vh; right: 3vh; bottom: 3vh; padding: 1.6vh 2vh 1.8vh; background: linear-gradient(90deg,#0b2a8a 0 33%,#f4f1e8 33% 67%,#d3172e 67%);
  text-align: center; }
.rp-photo-frame .pf-title { display: inline-block; background: #0b2a8a; color: #fff; font: 900 5.2vh/1.05 Impact, 'Arial Black', system-ui, sans-serif; letter-spacing: .06em; padding: .4vh 2.4vh; font-style: normal; }
.rp-photo-frame .pf-tirade { display: block; margin-top: .8vh; color: #10132a; background: #f4f1e8; font: 800 2.7vh/1.2 Georgia, serif; font-style: italic; padding: .4vh 1vh; }
.rp-photo-panel { position: absolute; top: 14px; right: 14px; width: 300px; pointer-events: auto; background: rgba(10,14,30,.82); color: #fff; border-radius: 14px;
  padding: 12px 14px; font: 600 13px/1.4 system-ui, sans-serif; font-style: normal; box-shadow: 0 6px 20px rgba(0,0,0,.4); }
.rp-photo-panel h3 { margin: 0 0 6px; font: 900 18px/1.2 system-ui; letter-spacing: .05em; }
.rp-photo-panel .row { display: flex; flex-wrap: wrap; gap: 5px; margin: 5px 0; align-items: center; }
.rp-photo-panel .row > span { width: 62px; opacity: .8; }
.rp-photo-panel button { background: #26305a; color: #fff; border: 1px solid rgba(255,255,255,.25); border-radius: 8px; padding: 5px 9px; font: 700 13px system-ui; cursor: pointer; }
.rp-photo-panel button.sel { background: #ffd23f; color: #222; }
.rp-photo-panel button.big { background: #3fd16b; color: #062; font-size: 15px; padding: 7px 14px; }
.rp-photo-panel .keys { opacity: .65; font-size: 11.5px; margin-top: 6px; }
.rp-photo-panel.min > :not(.mini) { display: none; }
.rp-photo-panel .mini { display: none; }
.rp-photo-panel.min .mini { display: block; }
.rp-photo-flash { position: absolute; inset: 0; background: #fff; opacity: 0; pointer-events: none; }
`;

function ensureStyle(): void {
  if (document.getElementById('rp-photo-style')) return;
  const s = document.createElement('style');
  s.id = 'rp-photo-style';
  s.textContent = PANEL_CSS;
  document.head.appendChild(s);
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Applique un filtre « photo » aux pixels RGBA (export). Exporté pour les tests. */
export function applyFilterPixels(px: Uint8ClampedArray, f: PhotoFilter): void {
  if (f === 'normal') return;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i];
    const g = px[i + 1];
    const b = px[i + 2];
    if (f === 'bw') {
      const y = (0.299 * r + 0.587 * g + 0.114 * b - 128) * 1.15 + 128;
      px[i] = px[i + 1] = px[i + 2] = y;
    } else if (f === 'sepia') {
      const sr = 0.393 * r + 0.769 * g + 0.189 * b;
      const sg = 0.349 * r + 0.686 * g + 0.168 * b;
      const sb = 0.272 * r + 0.534 * g + 0.131 * b;
      const k = 0.85;
      px[i] = ((r + (sr - r) * k - 128) * 1.08 + 128);
      px[i + 1] = ((g + (sg - g) * k - 128) * 1.08 + 128);
      px[i + 2] = ((b + (sb - b) * k - 128) * 1.08 + 128);
    } else {
      const y = 0.299 * r + 0.587 * g + 0.114 * b;
      const s = 1.9;
      px[i] = y + (r - y) * s;
      px[i + 1] = y + (g - y) * s;
      px[i + 2] = y + (b - y) * s;
    }
  }
}

export interface PhotoSubject {
  /** Racine visuelle du kart photographié. */
  root: THREE.Object3D;
  yaw: number;
  name: string;
  catchphrase?: string | null;
}

export interface PhotoHost {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
}

const _target = new THREE.Vector3();

export class PhotoMode {
  open = false;
  yaw = 0;
  height = 1.6;
  dist = 5;
  roll = 0;
  fov = 55;
  filter: PhotoFilter = 'normal';
  frame = false;
  /** HUD du jeu masqué pendant la photo. */
  hudHidden = true;
  slogan: SloganParts = { title: '', tirade: '' };
  /** Taille (octets) du dernier PNG produit (tests e2e). */
  lastPngSize = 0;
  captures = 0;
  /** Changement de visibilité du HUD (le Game masque / affiche le HUD). */
  onHudChange: ((hidden: boolean) => void) | null = null;
  /** Bouton « Quitter ». */
  onExit: (() => void) | null = null;

  private readonly host: PhotoHost;
  private readonly root: HTMLElement;
  private readonly frameEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly tiradeEl: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly flash: HTMLElement;
  private readonly filterBtns: HTMLButtonElement[] = [];
  private frameBtn!: HTMLButtonElement;
  private hudBtn!: HTMLButtonElement;
  private subject: PhotoSubject | null = null;
  private sloganIndex = 0;
  private readonly keys = new Set<string>();
  /** Boutons tactiles maintenus (orbite / hauteur / zoom). */
  private hold = { yaw: 0, height: 0, zoom: 0, fov: 0, roll: 0 };
  private drag: { id: number; x: number; y: number } | null = null;
  private savedFov = 0;

  constructor(hudLayer: HTMLElement, host: PhotoHost) {
    ensureStyle();
    this.host = host;
    const root = document.createElement('div');
    root.className = 'rp-photo';
    root.style.display = 'none';
    hudLayer.appendChild(root);
    this.root = root;
    this.frameEl = document.createElement('div');
    this.frameEl.className = 'rp-photo-frame';
    this.frameEl.innerHTML = '<div class="pf-border"></div><div class="pf-band"><span class="pf-title"></span><span class="pf-tirade"></span></div>';
    root.appendChild(this.frameEl);
    this.titleEl = this.frameEl.querySelector('.pf-title') as HTMLElement;
    this.tiradeEl = this.frameEl.querySelector('.pf-tirade') as HTMLElement;
    this.flash = document.createElement('div');
    this.flash.className = 'rp-photo-flash';
    root.appendChild(this.flash);
    this.panel = document.createElement('div');
    this.panel.className = 'rp-photo-panel';
    root.appendChild(this.panel);
    this.buildPanel();
  }

  /** `label` en HTML : la touche clavier est dans `.kb-only`, masquée au doigt. */
  private button(parent: HTMLElement, label: string, onClick: () => void, cls = ''): HTMLButtonElement {
    const b = document.createElement('button');
    b.innerHTML = label;
    if (cls) b.className = cls;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick();
    });
    parent.appendChild(b);
    return b;
  }

  /** Bouton maintenu (tactile / souris) : `axis` += dir tant qu'il est enfoncé. */
  private holdButton(parent: HTMLElement, label: string, axis: keyof PhotoMode['hold'], dir: number): void {
    const b = document.createElement('button');
    b.innerHTML = label;
    const up = (): void => {
      this.hold[axis] = 0;
    };
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.hold[axis] = dir;
    });
    b.addEventListener('pointerup', up);
    b.addEventListener('pointerleave', up);
    b.addEventListener('pointercancel', up);
    parent.appendChild(b);
  }

  private row(label: string): HTMLElement {
    const r = document.createElement('div');
    r.className = 'row';
    const s = document.createElement('span');
    s.textContent = label;
    r.appendChild(s);
    this.panel.appendChild(r);
    return r;
  }

  private buildPanel(): void {
    const p = this.panel;
    const mini = document.createElement('div');
    mini.className = 'mini';
    mini.innerHTML = `<span class="kb-only">${t('photo.panel')}</span><span class="touch-only">${t('photo.panelTouch')}</span>`;
    mini.style.cursor = 'pointer';
    mini.addEventListener('click', () => this.togglePanel());
    p.appendChild(mini);
    const h = document.createElement('h3');
    h.textContent = t('photo.title');
    p.appendChild(h);
    const fr = this.row(t('photo.filter'));
    PHOTO_FILTERS.forEach((f, i) => this.filterBtns.push(this.button(fr, `<span class="kb-only">${i + 1} </span>${FILTER_LABEL[f]}`, () => this.setFilter(f))));
    const ar = this.row(t('photo.poster'));
    this.frameBtn = this.button(ar, `<span class="kb-only">V </span>${t('photo.frame')}`, () => this.setFrame(!this.frame));
    this.button(ar, `<span class="kb-only">T </span>${t('photo.slogan')}`, () => this.nextSlogan());
    const cam = this.row(t('photo.orbit'));
    this.holdButton(cam, '◀', 'yaw', -1);
    this.holdButton(cam, '▶', 'yaw', 1);
    this.holdButton(cam, '▲', 'height', 1);
    this.holdButton(cam, '▼', 'height', -1);
    const zr = this.row(t('photo.zoom'));
    this.holdButton(zr, '+', 'zoom', -1);
    this.holdButton(zr, '−', 'zoom', 1);
    const fv = this.row('FOV');
    this.holdButton(fv, '<span class="kb-only">[ </span>−', 'fov', -1);
    this.holdButton(fv, '<span class="kb-only">] </span>+', 'fov', 1);
    const rl = this.row(t('photo.roll'));
    this.holdButton(rl, '<span class="kb-only">, </span>↺', 'roll', -1);
    this.holdButton(rl, '<span class="kb-only">. </span>↻', 'roll', 1);
    const hr = this.row('HUD');
    this.hudBtn = this.button(hr, t('photo.hidden'), () => this.setHudHidden(!this.hudHidden));
    this.button(hr, `<span class="kb-only">${t('photo.panelKey')}</span><span class="touch-only">${t('photo.collapse')}</span>`, () => this.togglePanel());
    const act = this.row('');
    this.button(act, t('photo.save'), () => void this.save(), 'big');
    this.button(act, t('photo.quit'), () => this.onExit?.());
    const keys = document.createElement('div');
    keys.className = 'keys kb-only';
    keys.textContent = t('photo.help');
    p.appendChild(keys);
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!this.open) return;
    this.keys.add(e.code);
    if (e.repeat) return;
    switch (e.code) {
      case 'Digit1':
      case 'Digit2':
      case 'Digit3':
      case 'Digit4':
        this.setFilter(PHOTO_FILTERS[Number(e.code.slice(5)) - 1]);
        break;
      case 'KeyV':
        this.setFrame(!this.frame);
        break;
      case 'KeyT':
        this.nextSlogan();
        break;
      case 'KeyH':
        this.togglePanel();
        break;
      case 'Enter':
      case 'NumpadEnter':
        e.preventDefault();
        void this.save();
        break;
    }
  };
  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };
  private readonly onPointerDown = (e: PointerEvent): void => {
    if (!this.open || this.drag) return;
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  private readonly onPointerMove = (e: PointerEvent): void => {
    const d = this.drag;
    if (!this.open || !d || d.id !== e.pointerId) return;
    this.yaw -= (e.clientX - d.x) * 0.008;
    this.height = clamp(this.height + (e.clientY - d.y) * 0.02, PHOTO_CAM.HEIGHT_MIN, PHOTO_CAM.HEIGHT_MAX);
    d.x = e.clientX;
    d.y = e.clientY;
  };
  private readonly onPointerUp = (e: PointerEvent): void => {
    if (this.drag && this.drag.id === e.pointerId) this.drag = null;
  };
  private readonly onWheel = (e: WheelEvent): void => {
    if (!this.open) return;
    e.preventDefault();
    this.dist = clamp(this.dist * Math.exp(e.deltaY * 0.0015), PHOTO_CAM.DIST_MIN, PHOTO_CAM.DIST_MAX);
  };

  /** Ouvre le mode photo autour de `subject` (caméra placée de trois quarts avant : on voit le visage). */
  enter(subject: PhotoSubject): void {
    if (this.open) return;
    this.open = true;
    this.subject = subject;
    this.yaw = subject.yaw + Math.PI * 0.22;
    this.height = 1.7;
    this.dist = 4.8;
    this.roll = 0;
    this.savedFov = this.host.camera.fov;
    this.fov = 50;
    this.keys.clear();
    this.hold = { yaw: 0, height: 0, zoom: 0, fov: 0, roll: 0 };
    this.sloganIndex = Math.floor(Math.random() * 100);
    this.slogan = makeSlogan(subject.name, subject.catchphrase, this.sloganIndex);
    this.renderSlogan();
    this.root.style.display = '';
    this.panel.classList.remove('min');
    this.setFilter(this.filter);
    this.setFrame(this.frame);
    this.setHudHidden(this.hudHidden);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    const c = this.host.renderer.domElement;
    c.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    c.addEventListener('wheel', this.onWheel, { passive: false });
  }

  exit(): void {
    if (!this.open) return;
    this.open = false;
    this.subject = null;
    this.root.style.display = 'none';
    this.host.renderer.domElement.style.filter = '';
    const cam = this.host.camera;
    cam.fov = this.savedFov;
    cam.updateProjectionMatrix();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    const c = this.host.renderer.domElement;
    c.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    c.removeEventListener('wheel', this.onWheel);
    this.drag = null;
  }

  setFilter(f: PhotoFilter): void {
    this.filter = f;
    this.host.renderer.domElement.style.filter = this.open ? FILTER_CSS[f] : '';
    this.filterBtns.forEach((b, i) => b.classList.toggle('sel', PHOTO_FILTERS[i] === f));
  }

  setFrame(v: boolean): void {
    this.frame = v;
    this.frameEl.classList.toggle('on', v);
    this.frameBtn.classList.toggle('sel', v);
  }

  setHudHidden(v: boolean): void {
    this.hudHidden = v;
    this.hudBtn.textContent = v ? t('photo.hidden') : t('photo.shown');
    this.hudBtn.classList.toggle('sel', !v);
    this.onHudChange?.(v);
  }

  togglePanel(): void {
    this.panel.classList.toggle('min');
  }

  nextSlogan(): void {
    if (!this.subject) return;
    this.sloganIndex++;
    this.slogan = makeSlogan(this.subject.name, this.subject.catchphrase, this.sloganIndex);
    this.renderSlogan();
  }

  private renderSlogan(): void {
    this.titleEl.textContent = this.slogan.title;
    this.tiradeEl.textContent = this.slogan.tirade;
  }

  /** Caméra libre (dt réel). */
  update(dt: number): void {
    const s = this.subject;
    if (!this.open || !s) return;
    const k = this.keys;
    const C = PHOTO_CAM;
    const yawIn = (k.has('ArrowLeft') || k.has('KeyA') ? -1 : 0) + (k.has('ArrowRight') || k.has('KeyD') ? 1 : 0) + this.hold.yaw;
    const hIn = (k.has('ArrowUp') || k.has('KeyW') ? 1 : 0) + (k.has('ArrowDown') || k.has('KeyS') ? -1 : 0) + this.hold.height;
    const zIn = (k.has('Minus') || k.has('NumpadSubtract') ? 1 : 0) + (k.has('Equal') || k.has('NumpadAdd') ? -1 : 0) + this.hold.zoom;
    const fIn = (k.has('BracketLeft') ? -1 : 0) + (k.has('BracketRight') ? 1 : 0) + this.hold.fov;
    const rIn = (k.has('Comma') ? -1 : 0) + (k.has('Period') ? 1 : 0) + this.hold.roll;
    this.yaw += yawIn * C.YAW_SPEED * dt;
    this.height = clamp(this.height + hIn * C.HEIGHT_SPEED * dt, C.HEIGHT_MIN, C.HEIGHT_MAX);
    this.dist = clamp(this.dist * Math.exp(zIn * C.ZOOM_SPEED * dt), C.DIST_MIN, C.DIST_MAX);
    this.fov = clamp(this.fov + fIn * C.FOV_SPEED * dt, C.FOV_MIN, C.FOV_MAX);
    this.roll = clamp(this.roll + rIn * C.ROLL_SPEED * dt, -C.ROLL_MAX, C.ROLL_MAX);
    this.place();
  }

  /** Pose la caméra (orbite autour du sujet). */
  place(): void {
    const s = this.subject;
    if (!s) return;
    const cam = this.host.camera;
    s.root.getWorldPosition(_target);
    cam.position.set(_target.x + Math.sin(this.yaw) * this.dist, _target.y + this.height, _target.z + Math.cos(this.yaw) * this.dist);
    _target.y += PHOTO_CAM.LOOK_Y;
    cam.lookAt(_target);
    cam.rotateZ(this.roll);
    if (Math.abs(cam.fov - this.fov) > 0.001) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
  }

  /** Rend la scène et compose l'image finale (filtre + cadre) sur un canvas 2D. */
  composeCanvas(): HTMLCanvasElement {
    const { renderer, scene, camera } = this.host;
    this.place();
    renderer.render(scene, camera);
    const src = renderer.domElement;
    const w = src.width;
    const h = src.height;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const g = out.getContext('2d');
    if (!g) return out;
    g.drawImage(src, 0, 0, w, h); // même tâche que le rendu : tampon WebGL encore valide
    if (this.filter !== 'normal') {
      const img = g.getImageData(0, 0, w, h);
      applyFilterPixels(img.data, this.filter);
      g.putImageData(img, 0, 0);
    }
    if (this.frame) drawPoster(g, w, h, this.slogan);
    return out;
  }

  /** Capture PNG ; renvoie le blob (null si échec). */
  capture(): Promise<Blob | null> {
    const canvas = this.composeCanvas();
    return new Promise((resolve) => {
      canvas.toBlob((b) => {
        this.captures++;
        this.lastPngSize = b?.size ?? 0;
        resolve(b);
      }, 'image/png');
    });
  }

  /** Capture et téléchargement (`elysee-kart-<pilote>.png`). */
  async save(): Promise<number> {
    this.flash.getAnimations?.().forEach((a) => a.cancel());
    const blob = await this.capture();
    this.flash.animate?.([{ opacity: 0.85 }, { opacity: 0 }], { duration: 350, easing: 'ease-out' });
    if (!blob) return 0;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const who = (this.subject ? this.subject.name : 'photo').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-');
    a.download = `elysee-kart-${who}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    track('photo_export');
    return blob.size;
  }
}

/** Cadre « affiche électorale » dessiné sur l'export (même rendu que l'aperçu DOM). */
function drawPoster(g: CanvasRenderingContext2D, w: number, h: number, s: SloganParts): void {
  const b = Math.round(h * 0.03);
  g.save();
  g.fillStyle = '#f4f1e8';
  g.fillRect(0, 0, w, b);
  g.fillRect(0, h - b, w, b);
  g.fillRect(0, 0, b, h);
  g.fillRect(w - b, 0, b, h);
  const lines: [string, number][] = [
    ['#0b2a8a', 6],
    ['#f4f1e8', 12],
    ['#d3172e', 18],
  ];
  for (let i = lines.length - 1; i >= 0; i--) {
    g.strokeStyle = lines[i][0];
    g.lineWidth = 6;
    const o = b + lines[i][1] - 3;
    g.strokeRect(o, o, w - 2 * o, h - 2 * o);
  }
  // bandeau tricolore + slogan
  const bandH = Math.round(h * 0.16);
  const y0 = h - b - bandH;
  const x0 = b;
  const bw = w - 2 * b;
  const cols = ['#0b2a8a', '#f4f1e8', '#d3172e'];
  for (let i = 0; i < 3; i++) {
    g.fillStyle = cols[i];
    g.fillRect(x0 + (bw * i) / 3, y0, bw / 3 + 1, bandH);
  }
  const titleSize = Math.round(h * 0.052);
  g.font = `900 ${titleSize}px Impact, "Arial Black", system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const tw = g.measureText(s.title).width + titleSize;
  const ty = y0 + bandH * 0.36;
  g.fillStyle = '#0b2a8a';
  g.fillRect(w / 2 - tw / 2, ty - titleSize * 0.62, tw, titleSize * 1.24);
  g.fillStyle = '#ffffff';
  g.fillText(s.title, w / 2, ty);
  const subSize = Math.round(h * 0.027);
  g.font = `italic 800 ${subSize}px Georgia, serif`;
  const sw = g.measureText(s.tirade).width + subSize;
  const sy = y0 + bandH * 0.76;
  g.fillStyle = '#f4f1e8';
  g.fillRect(w / 2 - sw / 2, sy - subSize * 0.7, sw, subSize * 1.4);
  g.fillStyle = '#10132a';
  g.fillText(s.tirade, w / 2, sy);
  g.restore();
}
