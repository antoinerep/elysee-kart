/**
 * Panneau « Accessibilité » (Options, option de la pause) — réglages persistés `elysee-kart.a11y.v1`
 * (src/ui/a11yPrefs.ts) :
 * - par joueur (J1 / J2) : aide à la direction Off / Légère / Forte, drift automatique, gaz automatique
 *   (ce dernier reste stocké dans la config des touches, `keyBindings.ts`) ;
 * - mode daltonien (palettes sûres + chevrons / formes / numéros), contraste élevé du HUD, mouvements réduits,
 *   vibrations (manette et téléphone).
 * Ligne « Mode daltonien · m'aider à choisir » : sous-vue `ColorBlindPicker` (test à planches numérotées, résultat
 * + aperçu, accès direct aux 4 modes).
 * Navigation : ↑↓ ligne, ←→ ou Entrée changer la valeur, Échap fermer. Réutilise les lignes du panneau Son (.as-box / .as-row).
 *
 * `applyA11y()` répercute les préférences sur le rendu : classes sur <html> (`a11y-cb`, `a11y-cb-<mode>`, `a11y-hc`,
 * `a11y-reduced-motion`), palettes des étincelles de drift, couleurs / formes des familles d'objets, tremblements caméra.
 */
import { screenBar } from './screenBar';
import { closePanel, openPanel } from './screenStack';
import type { MenuAction } from '../core/Input';
import { getKeyConfig, setKeyConfig } from '../core/keyBindings';
import { DRIFT_COLORS } from '../fx/Particles';
import { CameraRig } from '../render/CameraRig';
import { ASSIST_REDUCED_SHAKE_MULT } from '../physics/tuning';
import { FAMILY_COLORS, ITEM_FAMILY, itemIconSvg, setItemShapeOutlines } from './itemIcons';
import { ITEM_INFO } from './Hud';
import {
  COLOR_BLIND_LABELS,
  COLOR_BLIND_ORDER,
  DRIFT_PALETTES,
  FAMILY_KEYS,
  FAMILY_PALETTES,
  REDUCED_MOTION_LABELS,
  REDUCED_MOTION_ORDER,
  STEER_ASSIST_LABELS,
  STEER_ASSIST_ORDER,
  getA11yPrefs,
  onA11yChange,
  reducedMotionActive,
  updateA11yPrefs,
  type A11yPrefs,
} from './a11yPrefs';
import { ColorBlindPicker, type CvdPickerDebug } from './ColorBlindPicker';
import './accessibility.css';
import { t } from '../i18n';
import { playerTag } from '../i18n/names';

function cycle<T>(list: readonly T[], v: T, d: number): T {
  const i = Math.max(0, list.indexOf(v));
  return list[(i + d + list.length) % list.length];
}

/** Répercute les préférences sur le document et les palettes partagées (idempotent). */
export function applyA11y(p: Readonly<A11yPrefs> = getA11yPrefs()): void {
  const cb = p.colorBlind;
  const pal = DRIFT_PALETTES[cb];
  for (let i = 0; i < DRIFT_COLORS.length && i < pal.length; i++) DRIFT_COLORS[i] = pal[i];
  const fam = FAMILY_PALETTES[cb];
  for (const k of FAMILY_KEYS) FAMILY_COLORS[k] = fam[k];
  setItemShapeOutlines(cb !== 'off');
  for (const kind of Object.keys(ITEM_INFO) as (keyof typeof ITEM_INFO)[]) {
    const info = ITEM_INFO[kind];
    info.color = FAMILY_COLORS[ITEM_FAMILY[kind]];
    info.icon = itemIconSvg(kind, '1em');
  }
  const reduced = reducedMotionActive(p);
  CameraRig.shakeScale = reduced ? ASSIST_REDUCED_SHAKE_MULT : 1;
  CameraRig.calm = reduced;
  const doc = typeof document !== 'undefined' ? document.documentElement : null;
  if (!doc) return;
  const cl = doc.classList;
  cl.toggle('a11y-cb', cb !== 'off');
  for (const m of COLOR_BLIND_ORDER) if (m !== 'off') cl.toggle(`a11y-cb-${m}`, m === cb);
  cl.toggle('a11y-hc', p.highContrast);
  cl.toggle('a11y-reduced-motion', reduced);
}

interface Row {
  el: HTMLElement;
  value: () => string;
  /** d = +1 / -1 (←→), 0 = Entrée (valeur suivante). */
  change: (d: number) => void;
}

export class AccessibilitySettings {
  private readonly panel: HTMLElement;
  private readonly rows: Row[] = [];
  private sel = 0;
  private readonly picker: ColorBlindPicker;
  /** Appelé à l'ouverture / fermeture (le Game met la course en pause). */
  onToggle: ((open: boolean) => void) | null = null;
  onUiSound: ((kind: 'menuMove' | 'menuSelect') => void) | null = null;
  /** Vibrations remises : le Game en fait sentir une. */
  onVibration: (() => void) | null = null;

  constructor(root: HTMLElement) {
    this.panel = document.createElement('div');
    this.panel.className = 'a11y-settings hidden';
    this.panel.innerHTML =
      `<div class="as-box"><h3>${t('title.a11y')}</h3><div class="a11y-rows"></div>` +
      `<p class="a11y-info">${t('a11y.info')}</p>` +
      `<p class="menu-hint">${t('a11y.hint')}</p></div>`;
    root.appendChild(this.panel);
    const box = this.panel.firstElementChild as HTMLElement;
    screenBar(this.panel, box, box.querySelector('h3'), () => this.toggle(false), 'as-back');
    const list = this.panel.querySelector('.a11y-rows') as HTMLElement;

    for (let pl = 0; pl < 2; pl++) {
      const who = playerTag(pl);
      this.addRow(list, t('a11y.steer', { who }), `a11y-steer-p${pl + 1}`, () => STEER_ASSIST_LABELS[getA11yPrefs().players[pl].steer], (d) =>
        updateA11yPrefs((p) => (p.players[pl].steer = cycle(STEER_ASSIST_ORDER, p.players[pl].steer, d || 1))),
      );
      this.addRow(list, t('a11y.drift', { who }), `a11y-drift-p${pl + 1}`, () => (getA11yPrefs().players[pl].autoDrift ? t('ui.yes') : t('ui.no')), () =>
        updateA11yPrefs((p) => (p.players[pl].autoDrift = !p.players[pl].autoDrift)),
      );
      this.addRow(list, t('a11y.gas', { who }), `a11y-gas-p${pl + 1}`, () => (getKeyConfig().autoGas[pl] ? t('ui.yes') : t('ui.no')), () => {
        const c = getKeyConfig();
        const ag: [boolean, boolean] = [c.autoGas[0], c.autoGas[1]];
        ag[pl] = !ag[pl];
        setKeyConfig({ ...c, autoGas: ag });
      });
    }
    this.addRow(list, t('a11y.colorBlind'), 'a11y-cb', () => COLOR_BLIND_LABELS[getA11yPrefs().colorBlind], (d) =>
      updateA11yPrefs((p) => (p.colorBlind = cycle(COLOR_BLIND_ORDER, p.colorBlind, d || 1))),
    );
    this.addRow(list, t('a11y.colorBlindHelp'), 'a11y-cb-help', () => t('a11y.see'), () => this.openPicker());
    this.addRow(list, t('a11y.contrast'), 'a11y-hc', () => (getA11yPrefs().highContrast ? t('ui.yes') : t('ui.no')), () =>
      updateA11yPrefs((p) => (p.highContrast = !p.highContrast)),
    );
    this.addRow(list, t('a11y.motion'), 'a11y-motion', () => REDUCED_MOTION_LABELS[getA11yPrefs().reducedMotion], (d) =>
      updateA11yPrefs((p) => (p.reducedMotion = cycle(REDUCED_MOTION_ORDER, p.reducedMotion, d || 1))),
    );
    this.addRow(list, t('a11y.vibration'), 'a11y-vibration', () => (getA11yPrefs().vibration ? t('ui.yes') : t('ui.no')), () => {
      updateA11yPrefs((p) => (p.vibration = !p.vibration));
      if (getA11yPrefs().vibration) this.onVibration?.();
    });

    this.picker = new ColorBlindPicker(this.panel);
    this.picker.onUiSound = (k) => this.onUiSound?.(k);
    this.picker.onClose = () => {
      this.panel.classList.remove('picking');
      this.refresh();
    };
    this.panel.addEventListener('click', (e) => {
      if (e.target === this.panel) this.toggle(false);
    });
    onA11yChange((p) => {
      applyA11y(p);
      this.refresh();
      if (this.picker.isOpen) this.picker.refresh();
    });
    try {
      globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change', () => applyA11y());
    } catch {
      /* pas de matchMedia */
    }
    applyA11y();
    this.refresh();
  }

  private addRow(list: HTMLElement, label: string, cls: string, value: () => string, change: (d: number) => void): void {
    const el = document.createElement('div');
    el.className = `as-row a11y-row ${cls}`;
    el.dataset.testid = cls;
    el.innerHTML = `<span>${label}</span><b class="gs-check"></b>`;
    list.appendChild(el);
    const idx = this.rows.length;
    this.rows.push({ el, value, change });
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.sel = idx;
      change(0);
      this.refresh();
      this.onUiSound?.('menuSelect');
    });
  }

  /** Ouvre l'aide au choix du mode daltonien (images générées à la première ouverture, puis en cache). */
  openPicker(): void {
    this.panel.classList.add('picking');
    this.picker.open();
  }

  get pickerOpen(): boolean {
    return this.picker.isOpen;
  }

  /** État du test daltonien (exposé dans `window.__game.a11y.cvd`). */
  cvdDebug(): CvdPickerDebug {
    return this.picker.debug();
  }

  get open(): boolean {
    return !this.panel.classList.contains('hidden');
  }

  toggle(v = !this.open): void {
    if (v === this.open) return;
    if (!v && this.picker.isOpen) this.picker.close();
    if (v) {
      this.sel = 0;
      this.refresh();
      openPanel(this.panel);
    } else closePanel(this.panel);
    this.onToggle?.(v);
  }

  /** Navigation clavier / manette quand le panneau est ouvert. */
  nav(a: MenuAction): void {
    if (this.picker.isOpen) {
      this.picker.nav(a);
      return;
    }
    const n = this.rows.length;
    if (a === 'back') {
      this.onUiSound?.('menuSelect');
      this.toggle(false);
      return;
    }
    if (a === 'up' || a === 'down') {
      this.sel = (this.sel + (a === 'up' ? n - 1 : 1)) % n;
      this.onUiSound?.('menuMove');
    } else {
      const r = this.rows[this.sel];
      if (r) r.change(a === 'left' ? -1 : a === 'right' ? 1 : 0);
      this.onUiSound?.('menuSelect');
    }
    this.refresh();
  }

  private refresh(): void {
    this.rows.forEach((r, i) => {
      r.el.classList.toggle('selected', i === this.sel);
      (r.el.lastElementChild as HTMLElement).textContent = r.value();
    });
  }
}
