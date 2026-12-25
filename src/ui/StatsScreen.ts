/**
 * Options → « Mon palmarès » (DESIGN.md § 8.7) : une seule vue, rien à débloquer. Données : `src/stats/Stats.ts`.
 * Construit à l'ouverture seulement ; tout texte passe par `textContent`.
 */
import './stats.css';
import type { MenuAction } from '../core/Input';
import { fmtNumber, t } from '../i18n';
import { findCharacter } from '../data/characters';
import { favourite, racesByTrack, type StatsBook } from '../stats/Stats';
import { variantTrackId } from '../track/variants/ids';
import { driverPortrait } from './driverPortrait';
import { MenuGroup } from './MenuGroup';
import type { MenuTrack } from './Menus';
import { OPTIONS_ENTRIES } from './menuTexts';
import { screenBar } from './screenBar';

const SCROLL_STEP = 90;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  parent.appendChild(e);
  return e;
}

interface Chip {
  label: string;
  on: boolean;
}

export class StatsScreen {
  readonly root: HTMLElement;
  book: StatsBook | null = null;
  private readonly box: HTMLElement;
  private readonly body: HTMLElement;
  private readonly foot: HTMLElement;
  private readonly confirmBox: HTMLElement;
  private readonly back: HTMLButtonElement;
  private readonly reset: HTMLButtonElement;
  private readonly group: MenuGroup;
  private readonly tracks: readonly MenuTrack[];

  constructor(parent: HTMLElement, tracks: readonly MenuTrack[], onBack: () => void) {
    this.tracks = tracks.filter((x) => x.available);
    this.root = el('div', 'overlay menu stats hidden', parent);
    this.root.dataset.testid = 'stats-screen';
    this.box = el('div', 'menu-box stats-box', this.root);
    const title = el('h2', '', this.box, OPTIONS_ENTRIES.stats.label);
    this.back = screenBar(this.root, this.box, title, onBack, 'menu-back');
    this.group = new MenuGroup(this.root);
    this.body = el('div', 'st-body', this.box);
    this.foot = el('div', 'st-foot', this.box);
    el('p', 'st-kept', this.foot, t('st.kept'));
    this.reset = this.button(this.foot, 'reset', t('st.reset'), () => this.ask(true));
    this.confirmBox = el('div', 'st-confirm hidden', this.box);
    this.confirmBox.setAttribute('role', 'alertdialog');
    const p = el('p', '', this.confirmBox, t('st.confirm'));
    p.id = 'st-confirm-text';
    this.confirmBox.setAttribute('aria-labelledby', p.id);
    this.button(this.confirmBox, 'yes', t('rec.yes'), () => {
      this.book?.clear();
      this.open();
    });
    this.button(this.confirmBox, 'no', t('ui.cancel'), () => this.ask(false));
  }

  open(): void {
    this.book?.load();
    this.render();
    this.showConfirm(false);
    this.box.scrollTop = 0;
    // Rien d'effaçable n'est présélectionné : une flèche mène à « Remettre à zéro ».
    this.group.select('');
    this.back.focus({ preventScroll: true });
  }

  /** Faux = « retour », laissé au menu. */
  nav(a: MenuAction): boolean {
    if (!this.confirmBox.classList.contains('hidden')) {
      if (!this.group.nav(a)) this.ask(false);
      return true;
    }
    if (a === 'confirm' && !this.reset.classList.contains('selected')) return true;
    if (a === 'up' || a === 'down') {
      // Petit écran : les flèches font d'abord défiler, puis atteignent le bouton.
      const max = this.box.scrollHeight - this.box.clientHeight;
      const at = this.box.scrollTop;
      if (a === 'up' ? at > 1 : at < max - 1) {
        this.box.scrollTop = at + (a === 'up' ? -SCROLL_STEP : SCROLL_STEP);
        return true;
      }
    }
    if (!this.group.nav(a)) return false;
    if (this.reset.classList.contains('selected')) this.reset.scrollIntoView({ block: 'nearest' });
    return true;
  }

  private button(parent: HTMLElement, id: string, label: string, run: () => void): HTMLButtonElement {
    const b = el('button', `menu-btn st-btn st-${id}`, parent, label);
    b.type = 'button';
    b.dataset.testid = `stats-${id}`;
    this.group.add(id, b, run);
    return b;
  }

  private showConfirm(on: boolean): void {
    this.confirmBox.classList.toggle('hidden', !on);
    this.body.classList.toggle('hidden', on);
    this.foot.classList.toggle('hidden', on);
  }

  private ask(on: boolean): void {
    this.showConfirm(on);
    this.group.select(on ? 'no' : 'reset'); // « Annuler » par défaut
    this.group.restore();
  }

  private render(): void {
    const book = this.book;
    this.body.replaceChildren();
    const empty = !book || book.empty;
    this.body.classList.toggle('empty', empty);
    this.reset.classList.toggle('hidden', empty);
    if (empty) {
      el('b', '', this.body, t('st.welcome'));
      el('p', '', this.body, t('st.welcomeText'));
      return;
    }
    const d = book.data;
    const left = el('div', 'st-left', this.body);
    const main = el('dl', 'st-tiles st-main', left);
    this.tile(main, 'races', d.races, t('st.races', { n: d.races }));
    this.tile(main, 'wins', d.wins, t('st.wins', { n: d.wins }));
    this.tile(main, 'podiums', d.podiums, t('st.podiums', { n: d.podiums }));
    this.tile(main, 'best', d.best, t('st.streak'));

    const favs = el('div', 'st-favs', left);
    const driver = favourite(d.drivers, (id) => !!findCharacter(id)); // pilote de l'Atelier supprimé : le suivant
    const def = driver && findCharacter(driver.id);
    if (driver && def) this.fav(favs, 'driver', t('st.driver'), def.name, driver.n, driverPortrait(def));
    const byTrack = racesByTrack(d.tracks);
    const track = favourite(byTrack, (id) => this.tracks.some((x) => x.id === id));
    const info = track && this.tracks.find((x) => x.id === track.id);
    if (track && info) this.fav(favs, 'track', t('st.track'), info.city, track.n, null, info.name);

    const fun = el('dl', 'st-tiles st-fun', left);
    this.tile(fun, 'coins', d.coins, t('st.coins', { n: d.coins }));
    this.tile(fun, 'tricks', d.tricks, t('st.tricks', { n: d.tricks }));
    this.tile(fun, 'falls', d.falls, t('st.falls', { n: d.falls }));
    this.tile(fun, 'glide', t('st.seconds', { s: fmtNumber(d.glide) }), t('st.glide'));

    const right = el('div', 'st-right', this.body);
    this.chips(right, 'tracks', t('st.tracks'), this.tracks.map((x) => ({ label: x.city, on: Object.hasOwn(byTrack, x.id) })));
    // Fêtes : toutes les variantes déclarées par les circuits, sauf Normal et Miroir.
    const parties = this.tracks.flatMap((x) => (x.variants ?? []).filter((v) => v.id !== 'normal' && v.id !== 'mirror').map((v) => ({ label: v.label.replace(/ \(.*\)$/, ''), on: Object.hasOwn(d.tracks, variantTrackId(x.id, v.id)) })));
    this.chips(right, 'parties', t('st.parties'), parties);
  }

  private tile(parent: HTMLElement, id: string, value: number | string, label: string): void {
    const e = el('div', 'st-tile', parent);
    el('dt', '', e, label);
    el('dd', '', e, String(value)).dataset.testid = `stats-${id}`;
  }

  private fav(parent: HTMLElement, id: string, label: string, name: string, n: number, picture: HTMLCanvasElement | null, more = ''): void {
    const e = el('div', 'st-fav', parent);
    e.dataset.testid = `stats-${id}`;
    if (picture) {
      picture.setAttribute('aria-hidden', 'true');
      e.appendChild(picture);
    } else el('i', '', e, '🏁').setAttribute('aria-hidden', 'true');
    const p = el('p', '', e);
    el('span', '', p, `${label} `);
    el('b', '', p, name);
    if (more) el('span', 'st-more', p, ` ${more}`);
    el('small', '', p, ` ${t('st.times', { n })}`);
  }

  private chips(parent: HTMLElement, id: string, label: string, list: readonly Chip[]): void {
    const s = el('section', '', parent);
    s.dataset.testid = `stats-${id}`;
    const h = el('h3', '', s, `${label} `);
    el('span', '', h, t('st.of', { n: list.filter((c) => c.on).length, max: list.length }));
    const ul = el('ul', 'st-chips', s);
    for (const c of list) {
      const li = el('li', c.on ? 'on' : '', ul);
      el('i', '', li, c.on ? '✓' : '').setAttribute('aria-hidden', 'true');
      el('span', '', li, c.label);
      el('span', 'st-sr', li, `, ${t(c.on ? 'st.tried' : 'st.notYet')}`);
    }
  }
}
