/**
 * Grille de choix du pilote, commune à l'écran « Choisis ton pilote » (1 ou 2 joueurs) et au salon en ligne :
 * portraits sur la couleur du kart, onglets « Principaux » et « Bonus », « Au hasard », pilotes pris grisés avec une étiquette.
 * Prévue pour 45 pilotes + « + Mon pilote » + 4 pilotes perso (docs/pilotes-2.md §16, DESIGN §4).
 *
 * Les pilotes sont désignés par leur indice : `base` puis `customs`, puis la carte « + Mon pilote » (`plusIndex`).
 * Au doigt : le 1er appui montre, le 2e sur la même carte valide. Tout passe par `click` : un défilement ne choisit rien.
 */
import type { CharacterDef, DriverCast } from '../core/types';
import type { MenuAction } from '../core/Input';
import { castOf, drawable, familyName } from '../data/characters';
import { campOf } from '../core/teams';
import { CAMP_LABELS } from './teamTexts';
import { driverPortrait } from './driverPortrait';
import { signatureIconSvg } from './sigIcons';
import './driverPicker.css';
import { t } from '../i18n';
import { quoted } from '../i18n/lines';
import { categoryName, characterStatus, sigDescription, sigName, sigShort } from '../i18n/names';

const TABS: readonly { id: DriverCast; label: string }[] = [
  { id: 'main', label: t('cast.main') },
  { id: 'bonus', label: t('cast.bonus') },
];
/** Citation plus longue que cela (caractères, guillemets compris) : écrite plus petit, pour rester dans la colonne des stats. */
const QUOTE_LONG = 34;
const RANDOM_LABEL = t('menu.random');
/** Moins de colonnes que cela donnerait des cartes trop larges. */
const MIN_WIDE_COLUMNS = 8;
/** Choix à deux : rangées de la liste unique. */
const DUO_ROWS = 4;
let pickerCount = 0;

/** Colonnes de la grille sur ordinateur, pour que l'onglet le plus rempli (`n` cartes) tienne en `rows` rangées. */
export function wideColumns(n: number, rows = 3): number {
  return Math.max(MIN_WIDE_COLUMNS, Math.ceil(n / rows));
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

/** Les 4 barres d'un pilote. */
export function statBarsHtml(c: CharacterDef): string {
  let bars = '';
  for (const [k, label] of STAT_LABELS) {
    const v = c.stats[k];
    bars += `<div class="stat"><span>${label}</span><div class="stat-bar" role="img" aria-label="${t('menu.outOf5', { n: v })}">${'<i class="on"></i>'.repeat(v)}${'<i></i>'.repeat(5 - v)}</div></div>`;
  }
  return bars;
}

/** Nom d'un pilote, à sa couleur la plus lisible sur fond sombre. */
export function driverNameHtml(c: CharacterDef): string {
  const { body, accent } = c.colors;
  return `<b style="color:${hex(luma(accent) >= luma(body) ? accent : body)}">${esc(c.name)}</b>`;
}

/** Fiche d'un pilote : nom, statut, 4 barres, pouvoir. Même structure pour tous (hauteur fixée par le CSS). */
export function driverSheetHtml(c: CharacterDef): string {
  const quote = c.catchphrase ? quoted(c.catchphrase) : '';
  return `
    <div class="cd-head">${driverNameHtml(c)} <small>${esc(characterStatus(c))} · ${categoryName(c.category)}</small></div>
    <div class="cd-body">
      <div class="cd-stats">${statBarsHtml(c)}${quote ? `<div class="cd-quote${quote.length > QUOTE_LONG ? ' long' : ''}">${esc(quote)}</div>` : ''}</div>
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
  /** Nombre de colonnes voulu pour `n` cartes, celles de l'onglet le plus rempli hors pilotes perso (relu à chaque `layout()`). */
  columns: (n: number) => number;
  /** Pilote montré : survol, flèches, 1er appui, tirage. */
  onSelect: (i: number) => void;
  /** Pilote validé : clic, 2e appui. */
  onPick: (i: number) => void;
  /** Élément sous la grille, atteint par les flèches (menus) : `focus` montre le curseur, `act` = Entrée, ← ou →. */
  below?: { focus: (on: boolean) => void; act: () => void };
}

export class DriverPicker {
  readonly root: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly grid: HTMLElement;
  private base: CharacterDef[] = [];
  private customs: CharacterDef[] = [];
  private cards: HTMLElement[] = [];
  /** Barre du haut, dans l'ordre : les deux onglets, puis « Au hasard ». */
  private chips: HTMLElement[] = [];
  private tab: DriverCast = 'main';
  /** Dernier pilote montré dans chaque onglet : on le retrouve en y revenant. */
  private lastIn: Partial<Record<DriverCast, number>> = {};
  private cols = 1;
  /** Rangées de la grille visible (indices), dans l'ordre affiché. */
  private rows: number[][] = [];
  private sel = 0;
  /** Curseur clavier dans la barre du haut (-1 = dans la grille). */
  private barAt = -1;
  /** Curseur sur l'élément `below`. */
  private under = false;
  private taken: (string | null)[] = [];
  private tapped = -1;
  private pointer = '';
  /** Dernière position de la souris : l'écran qui s'ouvre (ou défile) sous une souris immobile ne change pas le pilote montré. */
  private mouseAt = '';
  /** Mode Coalitions : camp affiché sur chaque carte. */
  private teams = false;
  /** Choix à deux : une seule liste (principaux, bonus, perso), sans onglets, chaque joueur pouvant aller partout. */
  private all = false;
  /** Déjà affichée au moins une fois (portraits demandés). */
  shown = false;

  constructor(parent: HTMLElement, private readonly o: DriverPickerOptions) {
    this.root = document.createElement('div');
    this.root.className = 'driver-picker';
    this.bar = document.createElement('div');
    this.bar.className = 'dp-bar';
    this.grid = document.createElement('div');
    this.grid.className = `dp-grid ${o.gridClass ?? ''}`;
    this.grid.id = `dp-grid-${++pickerCount}`;
    this.grid.setAttribute('role', 'tabpanel');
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
    this.lastIn = {};
    this.cards = this.list.map((c, i) => this.driverCard(c, i));
    if (this.o.plus) this.cards.push(this.plusCard());
    // Ordre affiché : pilotes, « + Mon pilote », puis les pilotes perso sur leur propre rangée.
    const order = [...this.cards.slice(0, base.length), ...this.cards.slice(base.length + customs.length), ...this.cards.slice(base.length, base.length + customs.length)];
    this.grid.replaceChildren(...order);
    this.badges();
    this.buildBar();
    this.showTab(this.tab);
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
      else {
        b.setAttribute('role', 'button');
        b.tabIndex = -1; // flèches et Entrée passent par `nav`
      }
      b.className = `dp-chip ${cls}`;
      b.innerHTML = label;
      b.addEventListener('click', () => {
        this.setBar(-1);
        run();
      });
      return b;
    };
    const tabs = document.createElement('div');
    tabs.className = 'dp-tabs';
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', t('menu.pickDriver'));
    this.chips = TABS.map(({ id, label }, k) => {
      const n = this.list.filter((c) => castOf(c) === id).length;
      const b = chip(`${label} <span class="dp-count">${n}</span>`, () => this.showTab(id, true), 'dp-tab');
      b.dataset.tab = id;
      b.id = `${this.grid.id}-${id}`;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-label', t('cast.count', { name: label, n }));
      b.setAttribute('aria-controls', this.grid.id);
      if (this.o.tag === 'button')
        b.addEventListener('keydown', (e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          const to = this.chips[1 - k];
          to.focus();
          to.click();
        });
      return b;
    });
    tabs.append(...this.chips);
    const dice = chip(`<span aria-hidden="true">🎲</span><span class="dp-random-text"> ${RANDOM_LABEL}</span>`, () => this.random(), 'dp-random');
    dice.setAttribute('aria-label', RANDOM_LABEL);
    dice.title = RANDOM_LABEL;
    this.chips.push(dice);
    this.bar.replaceChildren(tabs, dice);
  }

  /** Affiche un onglet. `follow` : montre aussi un de ses pilotes, le dernier vu ici ou le premier libre. */
  private showTab(id: DriverCast, follow = false): void {
    this.tab = id;
    for (const b of this.chips) {
      if (!b.dataset.tab) continue;
      const on = b.dataset.tab === id;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
      if (this.o.tag === 'button') b.tabIndex = on ? 0 : -1;
      if (on) this.grid.setAttribute('aria-labelledby', b.id);
    }
    this.layout();
    this.grid.scrollTop = 0;
    const visible = this.rows.flat();
    if (!follow || visible.length === 0 || visible.includes(this.sel)) return;
    this.o.onSelect(this.lastIn[id] ?? visible.find((i) => this.available(i)) ?? visible[0]);
  }

  /** La carte `i` est dans l'onglet affiché. */
  shows(i: number): boolean {
    return this.rows.some((r) => r.includes(i));
  }

  /** Pilote libre suivant dans l'onglet affiché (proposition faite au joueur 2), -1 s'il n'y en a pas. Jamais un `neverDrawn`. */
  nextFree(i: number): number {
    const l = this.rows.flat();
    const at = l.indexOf(i);
    return [...l.slice(at + 1), ...l.slice(0, Math.max(0, at))].find((j) => this.available(j) && drawable(this.list[j])) ?? -1;
  }

  private tabOf(i: number): DriverCast {
    const c = this.list[i];
    return c ? castOf(c) : 'bonus'; // « + Mon pilote »
  }

  /** Colonnes et rangées : la même valeur sert à la grille CSS et aux flèches. */
  layout(): void {
    const plus = this.plusIndex;
    const main: number[] = [];
    const bonus: number[] = [];
    this.base.forEach((c, i) => (castOf(c) === 'main' ? main : bonus).push(i));
    if (plus >= 0) bonus.push(plus);
    const customs = this.customs.map((_, k) => this.base.length + k);
    this.cols = Math.max(1, this.o.columns(Math.max(main.length, bonus.length)));
    const chunk = (l: number[]): number[][] => Array.from({ length: Math.ceil(l.length / this.cols) }, (_, r) => l.slice(r * this.cols, (r + 1) * this.cols));
    const tabs = { main: chunk(main), bonus: [...chunk(bonus), ...chunk(customs)] };
    if (this.all) {
      this.cols = Math.max(1, Math.ceil((main.length + bonus.length + customs.length) / DUO_ROWS));
      tabs.main = tabs.bonus = chunk([...main, ...bonus, ...customs]);
    }
    this.rows = tabs[this.tab];
    const flat = this.rows.flat();
    const visible = new Set(flat);
    this.cards.forEach((c, i) => {
      c.classList.toggle('hidden', !visible.has(i));
      c.style.gridColumnStart = i === customs[0] && !this.all ? '1' : '';
      c.style.order = this.all ? String(flat.indexOf(i)) : '';
    });
    this.root.style.setProperty('--cols', String(this.cols));
    // Hauteur de l'onglet le plus haut : changer d'onglet ne fait bouger ni les cartes ni la fiche.
    this.root.style.setProperty('--rows', String(Math.max(tabs.main.length, tabs.bonus.length)));
  }

  /** Rangées affichées (indices). */
  get shownRows(): readonly (readonly number[])[] {
    return this.rows;
  }

  /** Choix à deux (`all`) ou grille habituelle à onglets. */
  setAll(on: boolean): void {
    if (on === this.all) return;
    this.all = on;
    this.root.classList.toggle('dp-all', on);
    if (!on) this.markDuo(null);
    this.layout();
  }

  /** Curseurs des deux joueurs (null : aucun). `mouse` : carte que la souris montre déjà. */
  markDuo(cursors: readonly { at: number; tag: string; locked: boolean; away: boolean }[] | null, mouse = -1): void {
    if (cursors) this.sel = mouse;
    this.cards.forEach((c, i) => {
      if (cursors) c.classList.remove('selected');
      c.classList.toggle('duo-locked', !!cursors?.some((x) => x.at === i && x.locked));
      for (const p of [0, 1]) {
        const x = cursors?.[p];
        const on = x?.at === i;
        c.classList.toggle(`cur-p${p + 1}`, on);
        let tag = c.querySelector<HTMLElement>(`.duo-tag.p${p + 1}`);
        if (!on) tag?.remove();
        else {
          if (!tag) {
            tag = document.createElement('span');
            c.appendChild(tag);
          }
          tag.className = `duo-tag p${p + 1}${x.locked ? ' locked-in' : ''}${x.away ? ' away' : ''}`;
          tag.textContent = x.tag;
        }
      }
    });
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

  /** Marque la carte montrée (sans rappeler `onSelect`) et ouvre son onglet. */
  select(i: number): void {
    const tab = this.tabOf(i);
    // Le salon en ligne redonne le même pilote à chaque état reçu : la liste reste alors où le joueur l'a fait défiler.
    const moved = i !== this.sel || tab !== this.tab;
    this.sel = i;
    this.lastIn[tab] = i;
    if (tab !== this.tab) this.showTab(tab);
    this.cards.forEach((c, j) => c.classList.toggle('selected', j === i));
    if (moved) this.reveal();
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

  /** « Au hasard » : montre un autre pilote libre de l'onglet affiché (hors `neverDrawn`) ; il reste à valider. */
  random(): void {
    const pool = this.rows.flat().filter((i) => i !== this.sel && this.available(i) && drawable(this.list[i]));
    if (pool.length === 0) return;
    const i = pool[Math.floor(Math.random() * pool.length)];
    this.tapped = -1;
    this.o.onSelect(i);
    if (this.o.tag === 'button') this.cards[i].focus();
  }

  private setBar(at: number, under = false): void {
    this.barAt = at;
    if (under !== this.under) this.o.below?.focus(under);
    this.under = under;
    this.root.classList.toggle('in-bar', at >= 0 || under);
    this.chips.forEach((b, j) => b.classList.toggle('cursor', j === at));
  }

  /** Flèches et validation (menus). false = à traiter par l'appelant (retour, validation d'un pilote). */
  nav(a: MenuAction): boolean {
    if (a === 'back') return false;
    if (this.under) {
      if (a === 'up') this.enterGrid(this.rows[this.rows.length - 1]);
      else if (a === 'down') this.setBar(TABS.findIndex((x) => x.id === this.tab));
      else this.o.below?.act();
      return true;
    }
    if (this.barAt >= 0) {
      const n = this.chips.length;
      if (a === 'left' || a === 'right') {
        this.setBar((this.barAt + (a === 'left' ? n - 1 : 1)) % n);
        const tab = TABS[this.barAt]; // undefined : « Au hasard »
        if (tab) this.showTab(tab.id, true);
      } else if (a === 'confirm') this.chips[this.barAt].click(); // le curseur revient sur le pilote montré ou tiré : Entrée le valide
      else if (a === 'up' && this.o.below) this.setBar(-1, true);
      else this.enterGrid(a === 'up' ? this.rows[this.rows.length - 1] : this.rows[0]);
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
      else if (a === 'down' && this.o.below) this.setBar(-1, true);
      else this.setBar(TABS.findIndex((x) => x.id === this.tab));
    }
    return true;
  }

  /** Curseur rendu à la grille, dans la rangée `row`. */
  private enterGrid(row: number[] | undefined): void {
    this.setBar(-1);
    if (row && !row.includes(this.sel)) this.o.onSelect(row[Math.min(this.colOf(this.sel), row.length - 1)]);
  }

  private colOf(i: number): number {
    return Math.max(0, this.rows.find((r) => r.includes(i))?.indexOf(i) ?? 0);
  }
}
