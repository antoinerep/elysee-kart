/**
 * Fin de course en ligne : un joueur arrivé peut regarder les autres, l'hôte ne coupe leur course qu'après
 * confirmation, et un joueur immobile est prévenu avant qu'un bot prenne le volant.
 * Navigation par les actions de menu du jeu (clavier et manette) ou à la souris ; aucun bouton ne prend le focus.
 */
import type { MenuAction } from '../core/Input';
import type { RaceManager } from '../core/RaceManager';

/** Textes regroupés pour la traduction. */
const TEXT = {
  watching: (name: string): string => `Vous regardez ${name}`,
  help: '← → : changer · Entrée : classement',
  standings: 'Classement',
  prev: 'Joueur précédent',
  next: 'Joueur suivant',
  confirm: (n: number): string => (n > 1 ? `${n} joueurs roulent encore. Terminer la course pour tout le monde ?` : 'Un joueur roule encore. Terminer la course pour tout le monde ?'),
  keep: 'Les laisser finir',
  end: 'Terminer pour tout le monde',
  idle: (who: string, s: number): string => `${who}Avancez ! Sans mouvement, un stagiaire prend le volant dans ${s} s`,
  replaced: (who: string): string => `${who}Vous étiez immobile : un stagiaire finit la course`,
} as const;

function el(tag: string, cls: string, parent: HTMLElement, text = ''): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  parent.appendChild(e);
  return e;
}

export class FinishUI {
  private readonly bar: HTMLElement;
  private readonly barName: HTMLElement;
  private readonly box: HTMLElement;
  private readonly boxText: HTMLElement;
  private readonly boxButtons: HTMLElement[] = [];
  private readonly warn: HTMLElement;
  private sel = 0;
  private onEnd: (() => void) | null = null;
  private target: number | null = null;
  private localCount = 1;
  /** Pause commune : le compte à rebours d'inactivité attend. */
  held: () => boolean = () => false;
  private idleTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    parent: HTMLElement,
    private readonly race: () => RaceManager,
    /** Kart suivi par la caméra (null = classement). */
    private readonly follow: (id: number | null) => void,
  ) {
    this.bar = el('div', 'net-watch hidden', parent);
    this.bar.dataset.testid = 'net-watch';
    const button = (label: string, title: string, fn: () => void): void => {
      const b = el('button', 'net-btn', this.bar, label);
      b.title = title;
      b.tabIndex = -1;
      b.addEventListener('click', fn);
    };
    button('◀', TEXT.prev, () => this.step(-1));
    const mid = el('div', 'net-watch-text', this.bar);
    this.barName = el('b', '', mid);
    el('small', '', mid, TEXT.help);
    button('▶', TEXT.next, () => this.step(1));
    button(TEXT.standings, TEXT.standings, () => this.stopWatch());
    this.box = el('div', 'net-confirm hidden', parent);
    this.box.dataset.testid = 'net-confirm';
    const inner = el('div', 'net-confirm-box', this.box);
    this.boxText = el('p', '', inner);
    const row = el('div', 'net-row', inner);
    [TEXT.keep, TEXT.end].forEach((t, i) => {
      const b = el('button', `net-btn${i ? ' danger' : ' primary'}`, row, t);
      b.tabIndex = -1;
      b.dataset.testid = i ? 'net-confirm-end' : 'net-confirm-keep';
      b.addEventListener('click', () => this.answer(i === 1));
      b.addEventListener('mouseenter', () => this.select(i));
      this.boxButtons.push(b);
    });
    this.warn = el('div', 'net-idle hidden', parent);
    this.warn.dataset.testid = 'net-idle';
    this.warn.setAttribute('role', 'alert');
  }

  /* ───────────── Confirmation ───────────── */

  confirmEnd(others: number, onEnd: () => void): void {
    this.onEnd = onEnd;
    this.boxText.textContent = TEXT.confirm(others);
    this.box.classList.remove('hidden');
    this.select(0);
  }

  /** Ferme la confirmation sans rien couper. */
  dismiss(): void {
    this.answer(false);
  }

  private select(i: number): void {
    this.sel = i;
    this.boxButtons.forEach((b, k) => b.classList.toggle('sel', k === i));
  }

  private answer(end: boolean): void {
    const fn = this.onEnd;
    this.onEnd = null;
    this.box.classList.add('hidden');
    if (end) fn?.();
  }

  /* ───────────── Spectateur ───────────── */

  /** Karts à regarder : les joueurs encore en course, sinon les bots encore en course. */
  private choices(): number[] {
    const r = this.race();
    const racing = r.racers.filter((x) => x.id >= this.localCount && !x.finished).map((x) => x.id);
    const humans = racing.filter((id) => r.isHuman(id));
    return humans.length > 0 ? humans : racing;
  }

  watch(localCount: number): void {
    this.localCount = localCount;
    this.show(this.choices()[0] ?? null);
  }

  private step(d: number): void {
    const list = this.choices();
    if (list.length === 0) return this.stopWatch();
    const i = this.target === null ? -1 : list.indexOf(this.target);
    this.show(list[(i + d + list.length) % list.length]);
  }

  private show(id: number | null): void {
    this.target = id;
    this.bar.classList.toggle('hidden', id === null);
    if (id !== null) {
      const r = this.race().racers[id];
      this.barName.textContent = TEXT.watching(r.displayName ?? r.character.name);
    }
    this.follow(id);
  }

  stopWatch(): void {
    if (this.target !== null) this.show(null);
  }

  get watching(): number | null {
    return this.target;
  }

  /** Appelé régulièrement en course : suit l'arrivée du joueur regardé et la fin de la course. */
  update(waiting: number): void {
    if (waiting === 0) {
      this.stopWatch();
      this.answer(false);
    } else if (this.target !== null && !this.choices().includes(this.target)) this.step(1);
  }

  /** Action de menu ; vrai si elle est traitée ici. */
  nav(a: MenuAction): boolean {
    if (this.onEnd) {
      if (a === 'confirm') this.answer(this.sel === 1);
      else if (a === 'back') this.answer(false);
      else this.select(this.sel === 0 ? 1 : 0);
      return true;
    }
    if (this.target === null) return false;
    if (a === 'confirm' || a === 'back') this.stopWatch();
    else this.step(a === 'left' || a === 'up' ? -1 : 1);
    return true;
  }

  /* ───────────── Inactivité ───────────── */

  /** `left` : secondes avant remplacement ; 0 = le joueur est reparti ; -1 = remplacé. `who` : « J2 : » à deux. */
  idle(who: string, left: number): void {
    if (this.idleTimer) clearInterval(this.idleTimer);
    this.idleTimer = null;
    this.warn.classList.toggle('hidden', left === 0);
    if (left === 0) return;
    let s = left;
    this.warn.textContent = left < 0 ? TEXT.replaced(who) : TEXT.idle(who, s);
    if (left < 0) s = 5;
    this.idleTimer = setInterval(() => {
      if (this.held()) return;
      s--;
      if (left > 0) this.warn.textContent = TEXT.idle(who, Math.max(0, s));
      else if (s <= 0) this.idle(who, 0);
    }, 1000);
  }

  /** Course quittée : tout est fermé. */
  reset(): void {
    this.stopWatch();
    this.answer(false);
    this.idle('', 0);
  }
}
