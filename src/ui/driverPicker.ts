/**
 * Grille de choix du pilote, commune à l'écran « Choisis ton pilote » (1 ou 2 joueurs) et au salon en ligne :
 * portraits sur la couleur du kart, filtres par famille, « Au hasard », pilotes pris grisés avec une étiquette.
 * Prévue pour 38 pilotes + « + Mon pilote » + 4 pilotes perso (docs/pilotes-2.md §16, DESIGN §4).
 *
 * Les pilotes sont désignés par leur indice : `base` puis `customs`, puis la carte « + Mon pilote » (`plusIndex`).
 * Au doigt : le 1er appui montre, le 2e sur la même carte valide. Tout passe par `click` : un défilement ne choisit rien.
 */
import type { CharacterDef, CharacterGroup } from '../core/types';
import type { MenuAction } from '../core/Input';
import { drawable, familyName } from '../data/characters';
import { campOf } from '../core/teams';
import { CAMP_LABELS } from './teamTexts';
import { driverPortrait } from './driverPortrait';
import { signatureIconSvg } from './sigIcons';
import './driverPicker.css';
import { t } from '../i18n';
import { quoted } from '../i18n/lines';
import { categoryName, characterStatus, sigDescription, sigName, sigShort } from '../i18n/names';

export type DriverFilter = 'all' | CharacterGroup;
const FILTERS: readonly { id: DriverFilter; label: string }[] = [
  { id: 'all', label: t('filter.all') },
  { id: 'candidat', label: '2027' },
  { id: 'ancien', label: t('filter.past') },
  { id: 'invite', label: t('filter.guests') },
];
/** Citation plus longue que cela (caractères, guillemets compris) : écrite plus petit, pour rester dans la colonne des stats. */
const QUOTE_LONG = 34;
const RANDOM_LABEL = t('menu.random');
/** Au-delà de ce nombre de cartes (hors pilotes perso), la grille passe à 10 colonnes, puis à 11 : toujours 3 rangées, jusqu'à 33 cartes. */
const COMPACT_MAX_CARDS = 18;
const DENSE_MAX_CARDS = 30;
const FULL_MAX_CARDS = 33;

/** Colonnes de la grille sur ordinateur, pour `n` cartes hors pilotes perso. */
export function wideColumns(n: number): number {
  return n > FULL_MAX_CARDS ? 13 : n > DENSE_MAX_CARDS ? 11 : n > COMPACT_MAX_CARDS ? 10 : 9;
}

const STAT_LABELS: readonly [keyof CharacterDef['stats'], string][] = [
  ['speed', t('stat.speed')],
  ['acceleration', t('stat.acceleration')],
  ['handling', t('stat.handling')],
  ['weight', t('stat.weight')],
];

const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
/** Luminance relative approchée (0..1). */
const luma = (c: number): number => (0.2126 * ((c >> 16) & 255) + 0.7152 * ((c >> 8) & 255) + 0.0722 * (c & 255)) / 255;

let measure: CanvasRenderingContext2D | null = null;
/** Largeur d'un nom de carte, en em. Mesurée en petit : la police système y est plus large qu'en grand. */
function textEm(s: string): string {
  measure ??= document.createElement('canvas').getContext('2d');
  if (!measure) return String(s.length * 0.7);
  measure.font = '800 9px system-ui, sans-serif';
  return (measure.measureText(s).width / 8.2).toFixed(2);
}

/** Fiche d'un pilote : nom, statut, 4 barres, pouvoir. Même structure pour tous (hauteur fixée par le CSS). */
export function driverSheetHtml(c: CharacterDef): string {
  const { body, accent } = c.colors;
  let bars = '';
  for (const [k, label] of STAT_LABELS) {
    const v = c.stats[k];
    bars += `<div class="stat"><span>${label}</span><div class="stat-bar" role="img" aria-label="${t('menu.outOf5', { n: v })}">${'<i class="on"></i>'.repeat(v)}${'<i></i>'.repeat(5 - v)}</div></div>`;
  }
  const quote = c.catchphrase ? quoted(c.catchphrase) : '';
  return `
    <div class="cd-head"><b style="color:${hex(luma(accent) >= luma(body) ? accent : body)}">${esc(c.name)}</b> <small>${esc(characterStatus(c))} · ${categoryName(c.category)}</small></div>
    <div class="cd-body">
      <div class="cd-stats">${bars}${quote ? `<div class="cd-quote${quote.length > QUOTE_LONG ? ' long' : ''}">${esc(quote)}</div>` : ''}</div>
      <div class="cd-sig"><div class="cd-sig-name">${sigName(c)} <small>${t('menu.recharge', { s: c.signature.cooldown })}</small></div>
      <div class="cd-sig-short">${signatureIconSvg(c.signature.icon, 32)}<span>${sigShort(c)}</span></div>
      <div class="cd-sig-long">${sigDescription(c)}</div>
      ${c.unlocked ? '' : `<div class="cd-lock">${t('menu.lockedLong')}</div>`}</div>
    </div>`;
}

/* ───────── Portraits : peints un par un, une image à la fois, jamais tous à l'ouverture ───────── */

type Job = { driver: CharacterDef; host: HTMLElement };
const jobs: Job[] = [];
let painting = false;

function paintNext(): void {
  let job = jobs.shift();
  while (job && (!job.host.isConnected || job.host.firstElementChild instanceof HTMLCanvasElement)) job = jobs.shift();
  if (!job) {
    painting = false;
    return;
  }
  const c = driverPortrait(job.driver);
  if (c) {
    c.className = 'fresh';
    c.addEventListener('animationend', () => c.classList.remove('fresh'), { once: true });
    job.host.prepend(c);
  }
  requestAnimationFrame(paintNext);
}

function queuePortraits(list: Job[]): void {
  jobs.unshift(...list);
  if (painting || jobs.length === 0) return;
  painting = true;
  requestAnimationFrame(paintNext);
}

export interface DriverPickerOptions {
  /** `button` : focus natif (salon). `div` : navigation par `nav()` (menus), pour qu'Entrée ne compte pas deux fois. */
  tag: 'div' | 'button';
  cardClass: string;
  gridClass?: string;
  /** Carte « + Mon pilote » après le dernier pilote. */
  plus?: boolean;
  /** Nombre de colonnes voulu pour `n` cartes (relu à chaque `layout()`). */
  columns: (n: number) => number;
  /** Pilote montré : survol, flèches, 1er appui, tirage. */
  onSelect: (i: number) => void;
  /** Pilote validé : clic, 2e appui. */
  onPick: (i: number) => void;
}

export class DriverPicker {
  readonly root: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly grid: HTMLElement;
  private base: CharacterDef[] = [];
  private customs: CharacterDef[] = [];
  private cards: HTMLElement[] = [];
  private chips: HTMLElement[] = [];
  private filter: DriverFilter = 'all';
  private cols = 1;
  /** Rangées de la grille visible (indices), dans l'ordre affiché. */
  private rows: number[][] = [];
  private sel = 0;
  /** Curseur clavier dans la barre de filtres (-1 = dans la grille). */
  private barAt = -1;
  private taken: (string | null)[] = [];
  private tapped = -1;
  private pointer = '';
  /** Dernière position de la souris : l'écran qui s'ouvre (ou défile) sous une souris immobile ne change pas le pilote montré. */
  private mouseAt = '';
  /** Mode Coalitions : camp affiché sur chaque carte. */
  private teams = false;
  /** Déjà affichée au moins une fois (portraits demandés). */
  shown = false;

  constructor(parent: HTMLElement, private readonly o: DriverPickerOptions) {
    this.root = document.createElement('div');
    this.root.className = 'driver-picker';
    this.bar = document.createElement('div');
    this.bar.className = 'dp-bar';
    this.grid = document.createElement('div');
    this.grid.className = `dp-grid ${o.gridClass ?? ''}`;
    this.root.append(this.bar, this.grid);
    parent.appendChild(this.root);
    window.addEventListener('pointerdown', (e) => (this.pointer = e.pointerType), true);
    window.addEventListener('mousemove', (e) => (this.mouseAt = `${e.clientX},${e.clientY}`)); // après les cartes (phase de bouillonnement)
    window.addEventListener('resize', () => this.layout());
  }

  /** Tous les pilotes, dans l'ordre des indices. */
  get list(): CharacterDef[] {
    return [...this.base, ...this.customs];
  }

  /** Indice de « + Mon pilote » (-1 sans cette carte). */
  get plusIndex(): number {
    return this.o.plus ? this.base.length + this.customs.length : -1;
  }

  setDrivers(base: readonly CharacterDef[], customs: readonly CharacterDef[] = []): void {
    this.base = [...base];
    this.customs = [...customs];
    this.taken = [];
    this.tapped = -1;
    this.cards = this.list.map((c, i) => this.driverCard(c, i));
    if (this.o.plus) this.cards.push(this.plusCard());
    // Ordre affiché : pilotes, « + Mon pilote », puis les pilotes perso sur leur propre rangée.
    const order = [...this.cards.slice(0, base.length), ...this.cards.slice(base.length + customs.length), ...this.cards.slice(base.length, base.length + customs.length)];
    this.grid.replaceChildren(...order);
    this.badges();
    this.buildBar();
    this.setFilter(this.filter);
    this.select(Math.min(this.sel, this.cards.length - 1));
    if (this.shown) this.paint();
  }

  private card(i: number, cls: string): HTMLElement {
    const card: HTMLElement = document.createElement(this.o.tag);
    card.className = cls;
    if (card instanceof HTMLButtonElement) {
      card.type = 'button';
      card.addEventListener('focus', () => this.o.onSelect(i));
    }
    card.addEventListener('mousemove', (e) => {
      if (this.sel === i || `${e.clientX},${e.clientY}` === this.mouseAt) return;
      this.setBar(-1);
      this.o.onSelect(i);
    });
    card.addEventListener('click', (e) => {
      this.setBar(-1);
      this.o.onSelect(i);
      // `detail` = 0 : clic du clavier ou de la manette.
      const ok = this.pointer !== 'touch' || e.detail === 0 || this.tapped === i || i === this.plusIndex;
      this.tapped = ok ? -1 : i;
      if (ok) this.o.onPick(i);
    });
    return card;
  }

  private driverCard(c: CharacterDef, i: number): HTMLElement {
    const card = this.card(i, c.custom ? 'perso-card' : `${this.o.cardClass}${c.unlocked ? '' : ' locked'}`);
    card.dataset.char = c.id;
    if (c.custom) {
      card.dataset.testid = 'perso-card';
      card.dataset.id = c.id;
    }
    card.setAttribute('aria-label', c.unlocked ? c.name : t('menu.lockedName', { name: c.name }));
    const name = familyName(c);
    card.style.setProperty('--len', textEm(name));
    // Téléphone : un nom composé passe à la ligne, seul son plus long morceau doit tenir.
    card.style.setProperty('--word', textEm(name.replace(/-/g, '- ').split(' ').reduce((a, w) => (w.length > a.length ? w : a))));
    card.innerHTML = `<div class="dp-face" style="--body:${hex(c.colors.body)};--accent:${hex(c.colors.accent)}">${c.unlocked ? '' : '<span class="lock" aria-hidden="true">🔒</span>'}</div><div class="char-name">${esc(name)}</div>`;
    return card;
  }

  private plusCard(): HTMLElement {
    const card = this.card(this.plusIndex, 'perso-card perso-new');
    card.dataset.testid = 'perso-new';
    card.style.setProperty('--len', textEm(t('menu.myDriver')));
    card.style.setProperty('--word', textEm(t('menu.myDriver').split(' ')[1]));
    card.innerHTML = `<div class="dp-face">+</div><div class="char-name">${t('menu.myDriver')}</div>`;
    return card;
  }

  private buildBar(): void {
    const chip = (label: string, run: () => void, cls: string): HTMLElement => {
      const b: HTMLElement = document.createElement(this.o.tag);
      if (b instanceof HTMLButtonElement) b.type = 'button';
      else b.setAttribute('role', 'button');
      b.className = `dp-chip ${cls}`;
      b.innerHTML = label;
      b.addEventListener('click', () => {
        this.setBar(-1);
        run();
      });
      return b;
    };
    this.chips = FILTERS.filter((f) => f.id === 'all' || this.base.some((c) => c.group === f.id)).map((f) => {
      const b = chip(f.label, () => this.setFilter(f.id, true), 'dp-filter');
      b.dataset.filter = f.id;
      return b;
    });
    const dice = chip(`<span aria-hidden="true">🎲</span><span class="dp-random-text"> ${RANDOM_LABEL}</span>`, () => this.random(), 'dp-random');
    dice.setAttribute('aria-label', RANDOM_LABEL);
    dice.title = RANDOM_LABEL;
    this.chips.push(dice);
    this.bar.replaceChildren(...this.chips);
  }

  /** Affiche une famille. `follow` : si le pilote montré n'en fait pas partie, montre le premier de la famille. */
  setFilter(f: DriverFilter, follow = false): void {
    this.filter = f === 'all' || this.base.some((c) => c.group === f) ? f : 'all';
    this.chips.forEach((b) => {
      const on = b.dataset.filter === this.filter;
      b.classList.toggle('on', on);
      if (b.dataset.filter) b.setAttribute('aria-pressed', String(on));
    });
    this.layout();
    this.grid.scrollTop = 0;
    const visible = this.rows.flat();
    if (follow && !visible.includes(this.sel)) this.o.onSelect(visible[0]);
  }

  /** Colonnes et rangées : la même valeur sert à la grille CSS et aux flèches. */
  layout(): void {
    const plus = this.plusIndex;
    const all = this.base.map((_, i) => i);
    if (plus >= 0) all.push(plus);
    const customs = this.customs.map((_, k) => this.base.length + k);
    this.cols = Math.max(1, this.o.columns(all.length));
    const chunk = (l: number[]): number[][] => Array.from({ length: Math.ceil(l.length / this.cols) }, (_, r) => l.slice(r * this.cols, (r + 1) * this.cols));
    const main = this.filter === 'all' ? all : this.base.flatMap((c, i) => (c.group === this.filter ? [i] : []));
    this.rows = [...chunk(main), ...(this.filter === 'all' ? chunk(customs) : [])];
    const visible = new Set(this.rows.flat());
    this.cards.forEach((c, i) => {
      c.classList.toggle('hidden', !visible.has(i));
      c.style.gridColumnStart = i === customs[0] ? '1' : '';
    });
    this.root.style.setProperty('--cols', String(this.cols));
    // Hauteur calculée sur la grille complète : filtrer ne fait bouger ni les cartes ni la fiche.
    this.root.style.setProperty('--rows', String(chunk(all).length + chunk(customs).length));
  }

  /** L'écran vient de s'afficher : grille recalculée, pilote montré visible, portraits manquants mis en file. */
  open(): void {
    this.shown = true;
    this.tapped = -1;
    this.setBar(-1);
    this.layout();
    this.reveal();
    this.paint();
  }

  private paint(): void {
    const l = this.list;
    const order = [this.sel, ...this.rows.flat(), ...l.keys()].filter((i, k, a) => i >= 0 && i < l.length && a.indexOf(i) === k);
    queuePortraits(order.map((i) => ({ driver: l[i], host: this.cards[i].firstElementChild as HTMLElement })).filter((j) => !j.host.querySelector('canvas')));
  }

  /** Marque la carte montrée (sans rappeler `onSelect`). */
  select(i: number): void {
    this.sel = i;
    this.cards.forEach((c, j) => c.classList.toggle('selected', j === i));
    this.reveal();
  }

  /** Amène la carte montrée dans la zone visible de la grille (téléphone). */
  private reveal(): void {
    const c = this.cards[this.sel];
    const g = this.grid;
    if (!c || g.clientHeight === 0 || g.scrollHeight <= g.clientHeight) return;
    const top = c.offsetTop;
    if (top < g.scrollTop) g.scrollTop = top - 4;
    else if (top + c.offsetHeight > g.scrollTop + g.clientHeight) g.scrollTop = top + c.offsetHeight - g.clientHeight + 4;
  }

  /** Pilotes pris : étiquette (« J1 », pseudo) ou null. `title` : infobulle de l'étiquette. */
  setTaken(label: (c: CharacterDef) => string | null, title: (label: string) => string = (name) => t('menu.takenBy', { name })): void {
    this.list.forEach((c, i) => {
      const t = label(c);
      if ((this.taken[i] ?? null) === t) return;
      this.taken[i] = t;
      const card = this.cards[i];
      card.classList.toggle('taken', t !== null);
      card.title = t !== null ? title(t) : '';
      card.querySelector('.pick-badge')?.remove();
      if (t === null) return;
      const b = document.createElement('span');
      b.className = 'pick-badge';
      b.textContent = t;
      b.style.setProperty('--len', textEm(t));
      card.appendChild(b);
    });
  }

  /** Mode Coalitions : affiche (ou retire) le camp de chaque pilote. */
  setTeams(on: boolean): void {
    if (on === this.teams) return;
    this.teams = on;
    this.badges();
  }

  private badges(): void {
    this.list.forEach((c, i) => {
      this.cards[i].querySelector('.team-badge')?.remove();
      if (!this.teams) return;
      const b = document.createElement('span');
      b.className = `team-badge ${campOf(c)}`;
      b.textContent = CAMP_LABELS[campOf(c)];
      this.cards[i].firstElementChild?.after(b); // entre le portrait et le nom : ne cache pas le visage
    });
  }

  /** Pilote actuellement retenu par ce joueur (salon : le choix est immédiat). */
  setMine(id: string | undefined): void {
    this.list.forEach((c, i) => {
      this.cards[i].classList.toggle('mine', c.id === id);
      if (this.o.tag === 'button') this.cards[i].setAttribute('aria-pressed', String(c.id === id));
    });
  }

  available(i: number): boolean {
    return i >= 0 && i < this.base.length + this.customs.length && this.list[i].unlocked && (this.taken[i] ?? null) === null;
  }

  shake(i: number): void {
    this.cards[i]?.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], 200);
  }

  /** « Au hasard » : montre un autre pilote libre parmi ceux affichés (hors `neverDrawn`) ; il reste à valider. */
  random(): void {
    const pool = this.rows.flat().filter((i) => i !== this.sel && this.available(i) && drawable(this.list[i]));
    if (pool.length === 0) return;
    const i = pool[Math.floor(Math.random() * pool.length)];
    this.tapped = -1;
    this.o.onSelect(i);
    if (this.o.tag === 'button') this.cards[i].focus();
  }

  private setBar(at: number): void {
    this.barAt = at;
    this.root.classList.toggle('in-bar', at >= 0);
    this.chips.forEach((b, j) => b.classList.toggle('cursor', j === at));
  }

  /** Flèches et validation (menus). false = à traiter par l'appelant (retour, validation d'un pilote). */
  nav(a: MenuAction): boolean {
    if (a === 'back') return false;
    if (this.barAt >= 0) {
      const n = this.chips.length;
      if (a === 'left' || a === 'right') this.setBar((this.barAt + (a === 'left' ? n - 1 : 1)) % n);
      else if (a === 'confirm') {
        const dice = this.barAt === n - 1;
        const at = this.barAt;
        this.chips[at].click();
        if (!dice) this.setBar(at); // après « Au hasard », le curseur est sur le pilote tiré : Entrée le valide
      } else {
        const row = a === 'up' ? this.rows[this.rows.length - 1] : this.rows[0];
        this.setBar(-1);
        if (row && !row.includes(this.sel)) this.o.onSelect(row[Math.min(this.colOf(this.sel), row.length - 1)]);
      }
      return true;
    }
    if (a === 'confirm') return false;
    const flat = this.rows.flat();
    const at = Math.max(0, flat.indexOf(this.sel));
    if (a === 'left' || a === 'right') this.o.onSelect(flat[(at + (a === 'left' ? flat.length - 1 : 1)) % flat.length]);
    else {
      const r = this.rows.findIndex((row) => row.includes(this.sel)) + (a === 'up' ? -1 : 1);
      const row = this.rows[r];
      if (row) this.o.onSelect(row[Math.min(this.colOf(this.sel), row.length - 1)]);
      else this.setBar(Math.max(0, this.chips.findIndex((b) => b.dataset.filter === this.filter)));
    }
    return true;
  }

  private colOf(i: number): number {
    return Math.max(0, this.rows.find((r) => r.includes(i))?.indexOf(i) ?? 0);
  }
}
