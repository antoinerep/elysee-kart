/**
 * Panneau « Graphismes » (touche G) : préréglage de qualité Auto / Haute / Moyenne / Basse (persisté par
 * `render/Quality.ts`), avec rappel de la résolution de rendu et des FPS. Navigation : ←→/↑↓ choisir,
 * Entrée/Échap/G fermer. Réutilise le style du panneau Son (`.audio-settings`).
 */
import type { MenuAction } from '../core/Input';
import { GRAPHICS_PRESETS_ORDER, GRAPHICS_PRESET_LABELS, type GraphicsQuality } from '../render/Quality';

export class GraphicsSettings {
  private readonly panel: HTMLElement;
  private readonly rows: HTMLElement[] = [];
  private readonly info: HTMLElement;
  private sel = 0;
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
    this.panel.innerHTML = `<div class="as-box"><h3>Graphismes</h3>${rows}<p class="gs-info"></p><p class="menu-hint"><kbd>↑</kbd><kbd>↓</kbd> choisir · <kbd>Entrée</kbd>/<kbd>G</kbd>/<kbd>Échap</kbd> fermer</p></div>`;
    root.appendChild(this.panel);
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
      if (e.code === 'KeyG' && !e.repeat) this.toggle();
    });
    this.sel = Math.max(0, GRAPHICS_PRESETS_ORDER.indexOf(quality.preset));
    this.refresh();
  }

  get open(): boolean {
    return !this.panel.classList.contains('hidden');
  }

  toggle(v = !this.open): void {
    if (v === this.open) return;
    this.panel.classList.toggle('hidden', !v);
    if (v) {
      this.sel = Math.max(0, GRAPHICS_PRESETS_ORDER.indexOf(this.quality.preset));
      this.refresh();
    }
    this.onToggle?.(v);
  }

  private choose(i: number): void {
    this.sel = i;
    this.quality.setPreset(GRAPHICS_PRESETS_ORDER[i]);
    this.refresh();
  }

  /** Navigation clavier / manette quand le panneau est ouvert. */
  nav(a: MenuAction): void {
    if (a === 'back' || a === 'confirm') {
      this.onUiSound?.('menuSelect');
      this.toggle(false);
      return;
    }
    const n = GRAPHICS_PRESETS_ORDER.length;
    const d = a === 'up' || a === 'left' ? n - 1 : 1;
    this.choose((this.sel + d) % n);
    this.onUiSound?.('menuMove');
  }

  private refresh(): void {
    const cur = this.quality.preset;
    this.rows.forEach((r, i) => {
      const on = GRAPHICS_PRESETS_ORDER[i] === cur;
      r.classList.toggle('selected', i === this.sel);
      (r.lastElementChild as HTMLElement).textContent = on ? '●' : '';
    });
    const s = this.quality.settings;
    const pr = this.quality.targetPixelRatio();
    const f = Math.round(this.fps());
    this.info.textContent = `Résolution ×${pr.toFixed(2)} · ombres ${s.shadows ? s.shadowMapSize : 'off'}${f > 0 ? ` · ${f} FPS` : ''}`;
  }
}
