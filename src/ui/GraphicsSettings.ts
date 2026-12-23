/**
 * Panneau « Graphismes et batterie » (touche G) : préréglage de qualité Auto / Haute / Moyenne / Basse (persisté par
 * `render/Quality.ts`), avec rappel de la résolution de rendu et des FPS. Navigation : ←→/↑↓ choisir,
 * Entrée/Échap/G fermer. Réutilise le style du panneau Son (`.audio-settings`).
 */
import type { MenuAction } from '../core/Input';
import { OPTIONS_ENTRIES } from './menuTexts';
import { screenBar } from './screenBar';
import { closePanel, openPanel } from './screenStack';
import { GRAPHICS_PRESETS_ORDER, GRAPHICS_PRESET_LABELS, type GraphicsQuality } from '../render/Quality';

export class GraphicsSettings {
  private readonly panel: HTMLElement;
  private readonly rows: HTMLElement[] = [];
  private readonly info: HTMLElement;
  private sel = 0;
  /** Options à bascule ajoutées sous les préréglages (ex. « Fantôme du record », src/ghost). */
  private readonly toggles: { row: HTMLElement; value: () => string; activate: () => void }[] = [];
  /** Appelé à l'ouverture / fermeture (le Game met la course en pause). */
  onToggle: ((open: boolean) => void) | null = null;
  onUiSound: ((kind: 'menuMove' | 'menuSelect') => void) | null = null;

  constructor(
    root: HTMLElement,
    private readonly quality: GraphicsQuality,
    private readonly fps: () => number = () => 0,
  ) {
    this.panel = document.createElement('div');
    this.panel.className = 'audio-settings graphics-settings hidden';
    const rows = GRAPHICS_PRESETS_ORDER.map((p) => `<div class="as-row gs-row" data-preset="${p}"><span>${GRAPHICS_PRESET_LABELS[p]}</span><b class="gs-check"></b></div>`).join('');
    this.panel.innerHTML = `<div class="as-box"><h3>${OPTIONS_ENTRIES.graphics.label}</h3>${rows}<p class="gs-info"></p><p class="menu-hint"><kbd>↑</kbd><kbd>↓</kbd> choisir · <kbd>Entrée</kbd>/<kbd>G</kbd>/<kbd>Échap</kbd> fermer</p></div>`;
    root.appendChild(this.panel);
    const box = this.panel.firstElementChild as HTMLElement;
    screenBar(this.panel, box, box.querySelector('h3'), () => this.toggle(false), 'as-back');
    this.panel.querySelectorAll<HTMLElement>('.gs-row').forEach((r, i) => {
      this.rows.push(r);
      r.addEventListener('click', () => {
        this.choose(i);
        this.onUiSound?.('menuSelect');
      });
    });
    this.info = this.panel.querySelector('.gs-info') as HTMLElement;
    this.panel.addEventListener('click', (e) => {
      if (e.target === this.panel) this.toggle(false);
    });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyG' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) this.toggle(); // ⌘G = rechercher
    });
    this.sel = Math.max(0, GRAPHICS_PRESETS_ORDER.indexOf(quality.preset));
    this.refresh();
  }

  get open(): boolean {
    return !this.panel.classList.contains('hidden');
  }

  toggle(v = !this.open): void {
    if (v === this.open) return;
    if (v) {
      this.sel = Math.max(0, GRAPHICS_PRESETS_ORDER.indexOf(this.quality.preset));
      this.refresh();
      openPanel(this.panel);
    } else closePanel(this.panel);
    this.onToggle?.(v);
  }

  private choose(i: number): void {
    this.sel = i;
    const n = GRAPHICS_PRESETS_ORDER.length;
    if (i < n) this.quality.setPreset(GRAPHICS_PRESETS_ORDER[i]);
    this.refresh();
  }

  /** Ajoute une option Oui/Non (Entrée ou clic : bascule). */
  addToggle(label: string, get: () => boolean, set: (v: boolean) => void, cls = ''): void {
    this.addChoice(label, () => (get() ? 'Oui' : 'Non'), () => set(!get()), cls);
  }

  /** Ajoute une option à valeurs multiples (Entrée ou clic : valeur suivante ; `value` = libellé affiché). */
  addChoice(label: string, value: () => string, next: () => void, cls = ''): void {
    const row = document.createElement('div');
    row.className = `as-row gs-row gs-toggle ${cls}`.trim();
    row.innerHTML = `<span>${label}</span><b class="gs-check"></b>`;
    this.info.before(row);
    const idx = GRAPHICS_PRESETS_ORDER.length + this.toggles.length;
    this.toggles.push({ row, value, activate: next });
    row.addEventListener('click', () => {
      this.sel = idx;
      next();
      this.refresh();
      this.onUiSound?.('menuSelect');
    });
    this.refresh();
  }

  /** Navigation clavier / manette quand le panneau est ouvert. */
  nav(a: MenuAction): void {
    const np = GRAPHICS_PRESETS_ORDER.length;
    if (a === 'confirm' && this.sel >= np) {
      const t = this.toggles[this.sel - np];
      if (t) t.activate();
      this.onUiSound?.('menuSelect');
      this.refresh();
      return;
    }
    if (a === 'back' || a === 'confirm') {
      this.onUiSound?.('menuSelect');
      this.toggle(false);
      return;
    }
    const n = np + this.toggles.length;
    const d = a === 'up' || a === 'left' ? n - 1 : 1;
    this.choose((this.sel + d) % n);
    this.onUiSound?.('menuMove');
  }

  refresh(): void {
    const cur = this.quality.eco ? 'low' : this.quality.preset;
    this.rows.forEach((r, i) => {
      const on = GRAPHICS_PRESETS_ORDER[i] === cur;
      r.classList.toggle('selected', i === this.sel);
      (r.lastElementChild as HTMLElement).textContent = on ? '●' : '';
    });
    this.toggles.forEach((t, k) => {
      t.row.classList.toggle('selected', this.sel === GRAPHICS_PRESETS_ORDER.length + k);
      (t.row.lastElementChild as HTMLElement).textContent = t.value();
    });
    const s = this.quality.settings;
    const pr = this.quality.racePixelRatio();
    const f = Math.round(this.fps());
    this.info.textContent = `Résolution ×${pr.toFixed(2)} · ombres ${this.quality.shadows ? s.shadowMapSize : 'non'}${f > 0 ? ` · ${f} FPS` : ''}${this.quality.antialiasPending ? ' · lissage des contours : au prochain lancement' : ''}`;
  }
}
