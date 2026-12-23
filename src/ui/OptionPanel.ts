/**
 * Panneau de réglages en lignes « libellé — valeur » : un appui (ou Entrée, ←→) passe à la valeur suivante.
 * Sert aux commandes tactiles (`src/mobile/index.ts`), ouvert depuis « Options » et depuis la pause.
 */
import type { MenuAction } from '../core/Input';
import { screenBar } from './screenBar';
import { closePanel, openPanel } from './screenStack';

interface Option {
  row: HTMLElement;
  value: HTMLElement;
  text: () => string;
  run: () => void;
  visible: () => boolean;
}

export class OptionPanel {
  private readonly panel: HTMLElement;
  private readonly box: HTMLElement;
  private readonly options: Option[] = [];
  private sel = 0;
  onToggle: ((open: boolean) => void) | null = null;
  onUiSound: ((kind: 'menuMove' | 'menuSelect') => void) | null = null;

  constructor(parent: HTMLElement, title: string, cls: string) {
    this.panel = document.createElement('div');
    this.panel.className = `option-panel ${cls} hidden`;
    this.box = document.createElement('div');
    this.box.className = 'as-box';
    const h = document.createElement('h3');
    h.textContent = title;
    this.box.appendChild(h);
    this.panel.appendChild(this.box);
    parent.appendChild(this.panel);
    screenBar(this.panel, this.box, h, () => this.toggle(false), 'as-back');
  }

  add(cls: string, label: string, text: () => string, run: () => void, visible: () => boolean = () => true): void {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `as-row ${cls}`;
    const name = document.createElement('span');
    name.textContent = label;
    const value = document.createElement('b');
    row.append(name, value);
    this.box.appendChild(row);
    const o: Option = { row, value, text, run, visible };
    this.options.push(o);
    row.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sel = this.options.indexOf(o);
      this.activate();
    });
    // Entrée / Espace passent par la file d'actions du jeu : pas de second clic natif.
    row.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') e.preventDefault();
    });
    this.refresh();
  }

  get open(): boolean {
    return !this.panel.classList.contains('hidden');
  }

  toggle(v = !this.open): void {
    if (v === this.open) return;
    if (v) {
      this.sel = 0;
      this.refresh();
      openPanel(this.panel);
    } else closePanel(this.panel);
    this.onToggle?.(v);
  }

  private activate(): void {
    this.options[this.sel]?.run(); // synchrone : iOS n'accorde le gyroscope que dans le geste lui-même
    this.refresh();
    this.onUiSound?.('menuSelect');
  }

  nav(a: MenuAction): void {
    if (a === 'back') {
      this.onUiSound?.('menuSelect');
      this.toggle(false);
      return;
    }
    if (a !== 'up' && a !== 'down') {
      this.activate();
      return;
    }
    const n = this.options.length;
    for (let k = 0; k < n; k++) {
      this.sel = (this.sel + (a === 'up' ? n - 1 : 1)) % n;
      if (this.options[this.sel].visible()) break;
    }
    this.onUiSound?.('menuMove');
    this.refresh();
  }

  refresh(): void {
    this.options.forEach((o, i) => {
      o.row.classList.toggle('hidden', !o.visible());
      o.row.classList.toggle('selected', i === this.sel);
      const t = o.text();
      if (o.value.textContent !== t) o.value.textContent = t;
    });
  }
}
