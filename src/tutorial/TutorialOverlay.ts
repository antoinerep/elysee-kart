/**
 * Tutoriel — interface : bandeau de consigne en HAUT de l'écran (hors zone de vision protégée), barre
 * d'avancement, remarque de réessai, félicitation, bouton « Passer » (+ « Replacer » au doigt), et écran de fin
 * (récap + « Jouer maintenant »). Le DOM n'est touché que lorsqu'une valeur change (pas de travail par frame).
 */
import './tutorial.css';
import type { MenuAction } from '../core/Input';
import { summaryLevel, type StepOutcome, type TutorialStepId } from './steps';
import { t } from '../i18n';

export interface RecapLine {
  id: TutorialStepId;
  title: string;
  outcome: StepOutcome | null;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

export class TutorialOverlay {
  readonly banner: HTMLElement;
  private readonly root: HTMLElement;
  private readonly stepEl: HTMLElement;
  private readonly iconEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly textEl: HTMLElement;
  private readonly noteEl: HTMLElement;
  private readonly barEl: HTMLElement;
  private readonly dots: HTMLElement;
  private readonly skipBtn: HTMLButtonElement;
  private readonly resetBtn: HTMLButtonElement;
  readonly end: HTMLElement;
  private readonly endList: HTMLElement;
  private readonly endSummary: HTMLElement;
  private readonly endButtons: HTMLButtonElement[] = [];
  private endSel = 0;
  private shownProgress = -1;
  private shownLevel = -1;
  private praising = false;

  onSkip: (() => void) | null = null;
  onReset: (() => void) | null = null;
  onPlayNow: (() => void) | null = null;
  onMenu: (() => void) | null = null;
  onReplay: (() => void) | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.banner = el('div', 'tuto-banner hidden', root);
    this.banner.setAttribute('role', 'status');
    this.banner.setAttribute('aria-live', 'polite');
    // La consigne s'affiche en entier, à la hauteur qu'il lui faut : le reste du haut d'écran se place dessous.
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => {
        if (this.banner.offsetHeight) root.style.setProperty('--tuto-bottom', `${this.banner.offsetTop + this.banner.offsetHeight}px`);
      }).observe(this.banner);
    }
    this.iconEl = el('div', 'tuto-icon', this.banner);
    const body = el('div', 'tuto-body', this.banner);
    const head = el('div', 'tuto-head', body);
    this.stepEl = el('span', 'tuto-stepnum', head);
    this.titleEl = el('span', 'tuto-title', head);
    this.textEl = el('div', 'tuto-text', body);
    this.dots = el('div', 'tuto-dots hidden', body, '<i class="d1"></i><i class="d2"></i><i class="d3"></i>');
    this.noteEl = el('div', 'tuto-note hidden', body);
    const bar = el('div', 'tuto-bar', body);
    this.barEl = el('i', '', bar);
    const side = el('div', 'tuto-side', this.banner);
    this.resetBtn = el('button', 'tuto-btn tuto-reset hidden', side, t('touch.reset'));
    this.resetBtn.type = 'button';
    this.skipBtn = el('button', 'tuto-btn tuto-skip', side, t('tuto.skip'));
    this.skipBtn.type = 'button';
    for (const b of [this.resetBtn, this.skipBtn]) b.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.skipBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onSkip?.();
    });
    this.resetBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onReset?.();
    });

    this.end = el('div', 'overlay tuto-end hidden', root);
    const box = el('div', 'title-box tuto-end-box', this.end, `<h1>${t('tuto.end')}</h1>`);
    this.endSummary = el('p', 'tuto-end-summary', box);
    this.endList = el('ul', 'tuto-recap', box);
    const btns = el('div', 'menu-buttons tuto-end-buttons', box);
    const mk = (cls: string, html: string, fn: () => void): void => {
      const b = el('button', `menu-btn ${cls}`, btns, html);
      b.type = 'button';
      const i = this.endButtons.length;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        fn();
      });
      b.addEventListener('mouseenter', () => this.selectEnd(i));
      this.endButtons.push(b);
    };
    mk('play-btn tuto-play', t('tuto.playNow'), () => this.onPlayNow?.());
    mk('tuto-again', t('tuto.again'), () => this.onReplay?.());
    mk('tuto-menu', t('ui.menu'), () => this.onMenu?.());
  }

  /** Bandeau visible (course du tutoriel) ; `practice` masque chrono / position / classement. */
  show(on: boolean, practice = false): void {
    this.banner.classList.toggle('hidden', !on);
    this.root.classList.toggle('tuto-on', on);
    this.root.classList.toggle('tuto-practice', on && practice);
  }

  setPractice(practice: boolean): void {
    this.root.classList.toggle('tuto-practice', practice);
  }

  setStep(index: number, total: number, id: TutorialStepId, title: string, textHtml: string, icon: string, skipHint: string, touchReset: boolean): void {
    this.praising = false;
    this.banner.classList.remove('praise', 'skipped');
    this.banner.dataset.step = id;
    this.stepEl.textContent = `${index + 1}/${total}`;
    this.titleEl.textContent = title;
    this.iconEl.textContent = icon;
    this.setControls(id, textHtml, skipHint, touchReset);
    this.dots.classList.toggle('hidden', id !== 'charge' && id !== 'release');
    this.setNote(null);
    this.shownProgress = -1;
    this.shownLevel = -1;
    this.setProgress(0);
    this.setLevel(0);
  }

  setTitle(title: string): void {
    this.titleEl.textContent = title;
  }

  /** Consigne et raccourcis selon l'appareil en main (la félicitation affichée reste). */
  setControls(id: TutorialStepId, textHtml: string, skipHint: string, touchReset: boolean): void {
    this.skipBtn.innerHTML = skipHint ? `${t('tuto.skip')} <small>${skipHint}</small>` : t('tuto.skip');
    if (this.praising) return;
    this.textEl.innerHTML = textHtml;
    this.resetBtn.classList.toggle('hidden', !(id === 'reset' && touchReset));
  }

  setProgress(p: number): void {
    const q = Math.round(Math.max(0, Math.min(1, p)) * 50) / 50;
    if (q === this.shownProgress) return;
    this.shownProgress = q;
    this.barEl.style.width = `${q * 100}%`;
  }

  /** Niveau de drift (pastilles bleu / orange / violet). */
  setLevel(n: number): void {
    if (n === this.shownLevel) return;
    this.shownLevel = n;
    this.dots.dataset.level = String(n);
  }

  setNote(html: string | null): void {
    this.noteEl.classList.toggle('hidden', !html);
    if (html) this.noteEl.innerHTML = html;
  }

  /** Félicitation brève (bandeau vert) ou « étape passée ». */
  praise(text: string, skipped = false): void {
    this.praising = true;
    this.banner.classList.toggle('praise', !skipped);
    this.banner.classList.toggle('skipped', skipped);
    this.textEl.innerHTML = `<b>${skipped ? t('tuto.skipped') : '✔ ' + text}</b>`;
    this.setNote(null);
    this.setProgress(1);
    this.resetBtn.classList.add('hidden');
  }

  get praiseShown(): boolean {
    return this.praising;
  }

  get endOpen(): boolean {
    return !this.end.classList.contains('hidden');
  }

  showEnd(lines: RecapLine[], seconds: number): void {
    const done = lines.filter((l) => l.outcome === 'done').length;
    const level = summaryLevel(done, lines.length);
    const key = level === 'high' ? 'tuto.summary' : level === 'mid' ? 'tuto.summaryMid' : 'tuto.summaryLow';
    this.endSummary.innerHTML = t(key, { done, n: lines.length, s: Math.max(1, Math.round(seconds)) });
    this.endList.innerHTML = lines
      .map((l) => `<li class="${l.outcome ?? 'todo'}"><span>${l.outcome === 'done' ? '✔' : l.outcome === 'skipped' ? '↷' : '·'}</span>${l.title}${l.outcome === 'skipped' ? ` <small>${t('tuto.skippedShort')}</small>` : ''}</li>`)
      .join('');
    this.end.classList.remove('hidden');
    this.selectEnd(0);
  }

  hideEnd(): void {
    this.end.classList.add('hidden');
  }

  endNav(a: MenuAction): void {
    const n = this.endButtons.length;
    if (a === 'left' || a === 'up') this.selectEnd((this.endSel + n - 1) % n);
    else if (a === 'right' || a === 'down') this.selectEnd((this.endSel + 1) % n);
    else if (a === 'confirm') this.endButtons[this.endSel]?.click();
    else if (a === 'back') this.onMenu?.();
  }

  private selectEnd(i: number): void {
    this.endSel = i;
    this.endButtons.forEach((b, j) => b.classList.toggle('selected', j === i));
  }

  dispose(): void {
    this.banner.remove();
    this.end.remove();
    this.root.classList.remove('tuto-on', 'tuto-practice');
  }
}
