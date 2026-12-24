/**
 * Aide au choix du mode daltonien (sous-vue du panneau Accessibilité, ligne « Mode daltonien · m'aider à choisir ») :
 * un petit test à planches numérotées, générées par le code (src/ui/cvdPlates.ts).
 * 1. Une planche de contrôle que tout le monde lit, puis 2 planches par type (rouge, vert, bleu), types alternés.
 * 2. Pour chaque planche, un pavé de 4 grands boutons : le bon numéro, 2 leurres, « Je ne vois rien ».
 * 3. Résultat en une phrase + mode proposé (Normal, Rouge faible, Vert faible, Bleu faible), « Appliquer », « Refaire »,
 *    et un aperçu du jeu dans le mode proposé (échantillon `drawCvdSample`).
 * Accès direct aux 4 modes en permanence (« je connais déjà mon mode »). Mention « pas un test médical ».
 * Navigation : ↑↓←→ déplacer, Entrée choisir, Échap revenir ; souris / doigt partout. Chaque « Refaire » tire
 * une nouvelle série (graine suivante) ; les planches ne sont dessinées qu'à l'affichage, jamais pendant la course.
 */
import type { MenuAction } from '../core/Input';
import { backButton } from './screenBar';
import { getA11yPrefs, updateA11yPrefs, type ColorBlindMode } from './a11yPrefs';
import { CVD_MODE_ORDER, CVD_MODE_SCIENCE, CVD_QUESTION, CVD_SAMPLE_H, CVD_SAMPLE_W, CVD_TEST_DISCLAIMER, drawCvdSample } from './cvdHelp';
import { CVD_MODE_NAMES, CVD_NOTHING, buildCvdPlates, diagnoseCvd, drawCvdPlate, type CvdDiagnosis, type CvdPlate } from './cvdPlates';
import { t } from '../i18n';

/** Facteur de résolution des canvas (net sur écran Retina). */
const CANVAS_SCALE = 2;
/** Taille logique d'une planche (px CSS avant mise à l'échelle par la feuille de style). */
const PLATE_PX = 360;
/** Graine de la première série (les suivantes : +1 à chaque « Refaire »). */
const FIRST_SEED = 1;

interface FocusItem {
  el: HTMLElement;
  activate: () => void;
}

export interface CvdPickerDebug {
  open: boolean;
  step: 'plate' | 'result';
  index: number;
  total: number;
  seed: number;
  plates: { kind: string; number: string; choices: string[] }[];
  answers: string[];
  result: { mode: ColorBlindMode; sure: boolean; text: string } | null;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function button(cls: string, text: string, testid: string): HTMLButtonElement {
  const b = el('button', `cvd-btn ${cls}`, text);
  b.type = 'button';
  b.tabIndex = -1;
  b.dataset.testid = testid;
  return b;
}

export class ColorBlindPicker {
  readonly root: HTMLElement;
  private readonly progressEl: HTMLElement;
  private readonly plateCanvas: HTMLCanvasElement;
  private readonly previewCanvas: HTMLCanvasElement;
  private readonly plateStep: HTMLElement;
  private readonly resultStep: HTMLElement;
  private readonly choiceBtns: HTMLButtonElement[] = [];
  private readonly resultEl: HTMLElement;
  private readonly previewCap: HTMLElement;
  private readonly applyBtn: HTMLButtonElement;
  private readonly redoBtn: HTMLButtonElement;
  private readonly modeBtns = new Map<ColorBlindMode, HTMLButtonElement>();
  private seed = FIRST_SEED;
  private plates: CvdPlate[] = [];
  private answers: string[] = [];
  private index = 0;
  private result: CvdDiagnosis | null = null;
  private applied = false;
  private grid: FocusItem[][] = [];
  private fr = 0;
  private fc = 0;
  onClose: (() => void) | null = null;
  onUiSound: ((kind: 'menuMove' | 'menuSelect') => void) | null = null;

  constructor(host: HTMLElement) {
    this.root = el('div', 'as-box cvd-pick hidden');
    this.root.dataset.testid = 'cvd-pick';

    const top = el('div', 'cvd-top');
    top.appendChild(el('h3', 'ek-title', t('cvd.title')));
    this.progressEl = el('span', 'cvd-progress');
    this.progressEl.dataset.testid = 'cvd-progress';
    top.appendChild(this.progressEl);
    this.root.appendChild(top);
    backButton(this.root, () => this.nav('back'), 'cvd-back').dataset.testid = 'cvd-back';

    const main = el('div', 'cvd-main');
    this.root.appendChild(main);
    const visual = el('div', 'cvd-visual');
    main.appendChild(visual);
    this.plateCanvas = el('canvas', 'cvd-plate');
    this.plateCanvas.setAttribute('role', 'img');
    this.plateCanvas.dataset.testid = 'cvd-plate';
    visual.appendChild(this.plateCanvas);
    this.previewCanvas = el('canvas', 'cvd-preview hidden');
    this.previewCanvas.setAttribute('role', 'img');
    this.previewCanvas.dataset.testid = 'cvd-preview';
    visual.appendChild(this.previewCanvas);

    const side = el('div', 'cvd-side');
    main.appendChild(side);

    // ── Étape planche : question + pavé 2 × 2 ──
    this.plateStep = el('div', 'cvd-step-plate');
    this.plateStep.appendChild(el('p', 'cvd-q', CVD_QUESTION));
    const pad = el('div', 'cvd-pad');
    for (let i = 0; i < 4; i++) {
      const b = button(i === 3 ? 'cvd-choice cvd-nothing' : 'cvd-choice', i === 3 ? t('cvd.nothing') : '', `cvd-choice-${i}`);
      if (i === 3) b.dataset.value = CVD_NOTHING;
      pad.appendChild(b);
      this.choiceBtns.push(b);
    }
    this.plateStep.appendChild(pad);
    side.appendChild(this.plateStep);

    // ── Étape résultat : phrase + Appliquer / Refaire ──
    this.resultStep = el('div', 'cvd-step-result hidden');
    this.resultEl = el('p', 'cvd-result');
    this.resultEl.dataset.testid = 'cvd-result';
    this.resultStep.appendChild(this.resultEl);
    this.previewCap = el('p', 'cvd-cap');
    this.resultStep.appendChild(this.previewCap);
    const actions = el('div', 'cvd-actions');
    this.applyBtn = button('cvd-apply', t('cvd.apply'), 'cvd-apply');
    this.redoBtn = button('cvd-redo', t('cvd.redo'), 'cvd-redo');
    actions.append(this.applyBtn, this.redoBtn);
    this.resultStep.appendChild(actions);
    side.appendChild(this.resultStep);

    // ── Accès direct aux 4 modes ──
    const direct = el('div', 'cvd-direct');
    direct.appendChild(el('span', 'cvd-direct-label', t('cvd.direct')));
    const modes = el('div', 'cvd-modes');
    for (const m of CVD_MODE_ORDER) {
      const b = button('cvd-mode', '', `cvd-mode-${m}`);
      b.dataset.mode = m;
      b.appendChild(el('b', '', CVD_MODE_NAMES[m]));
      b.appendChild(el('small', '', CVD_MODE_SCIENCE[m]));
      modes.appendChild(b);
      this.modeBtns.set(m, b);
    }
    direct.appendChild(modes);
    side.appendChild(direct);
    side.appendChild(el('p', 'cvd-disclaimer', CVD_TEST_DISCLAIMER));

    this.root.appendChild(el('p', 'menu-hint cvd-hint', t('cvd.hint')));

    // Souris / doigt.
    this.choiceBtns.forEach((b) => this.bindClick(b, () => this.answer(b.dataset.value ?? '')));
    this.bindClick(this.applyBtn, () => this.apply());
    this.bindClick(this.redoBtn, () => this.restart(this.seed + 1));
    for (const [m, b] of this.modeBtns) this.bindClick(b, () => this.setMode(m));

    this.freeImages();
    host.appendChild(this.root);
  }

  /** Écran fermé : 2,5 Mo rendus. Chaque dessin redonne sa taille au canvas. */
  private freeImages(): void {
    for (const c of [this.plateCanvas, this.previewCanvas]) c.width = c.height = 0;
  }

  private bindClick(b: HTMLElement, act: () => void): void {
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.onUiSound?.('menuSelect');
      act();
    });
  }

  get isOpen(): boolean {
    return !this.root.classList.contains('hidden');
  }

  open(): void {
    this.root.classList.remove('hidden');
    // Nouvelle série à chaque ouverture (la première est toujours la même : graine FIRST_SEED).
    this.restart(this.plates.length ? this.seed + 1 : this.seed);
  }

  close(): void {
    if (!this.isOpen) return;
    this.root.classList.add('hidden');
    this.freeImages();
    this.onClose?.();
  }

  /** Nouvelle série de planches (graine `seed`), retour à la planche 1. */
  restart(seed: number): void {
    this.seed = seed;
    this.plates = buildCvdPlates(seed);
    this.answers = [];
    this.index = 0;
    this.result = null;
    this.applied = false;
    this.showPlate();
  }

  private showPlate(): void {
    const p = this.plates[this.index];
    this.plateStep.classList.remove('hidden');
    this.resultStep.classList.add('hidden');
    this.plateCanvas.classList.remove('hidden');
    this.previewCanvas.classList.add('hidden');
    this.progressEl.textContent = t('cvd.progress', { i: this.index + 1, n: this.plates.length });
    this.plateCanvas.setAttribute('aria-label', t('cvd.plateLabel', { i: this.index + 1, n: this.plates.length }));
    this.plateCanvas.dataset.kind = p.kind;
    this.plateCanvas.width = this.plateCanvas.height = PLATE_PX * CANVAS_SCALE;
    const ctx = this.plateCanvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(CANVAS_SCALE, 0, 0, CANVAS_SCALE, 0, 0);
      drawCvdPlate(ctx, p, PLATE_PX);
    }
    p.choices.forEach((c, i) => {
      const b = this.choiceBtns[i];
      b.textContent = c;
      b.dataset.value = c;
    });
    this.grid = [
      [this.item(this.choiceBtns[0], () => this.answer(p.choices[0])), this.item(this.choiceBtns[1], () => this.answer(p.choices[1]))],
      [this.item(this.choiceBtns[2], () => this.answer(p.choices[2])), this.item(this.choiceBtns[3], () => this.answer(CVD_NOTHING))],
      ...this.commonRows(),
    ];
    this.fr = 0;
    this.fc = 0;
    this.refresh();
  }

  private showResult(): void {
    const r = diagnoseCvd(this.plates, this.answers);
    this.result = r;
    this.plateStep.classList.add('hidden');
    this.resultStep.classList.remove('hidden');
    this.plateCanvas.classList.add('hidden');
    this.previewCanvas.classList.remove('hidden');
    this.progressEl.textContent = t('cvd.result');
    this.resultEl.textContent = r.text;
    this.resultEl.dataset.mode = r.mode;
    const name = CVD_MODE_NAMES[r.mode];
    this.previewCap.textContent = t('cvd.preview', { mode: name });
    this.previewCanvas.setAttribute('aria-label', t('cvd.previewLabel', { mode: name }));
    this.previewCanvas.dataset.mode = r.mode;
    this.previewCanvas.width = CVD_SAMPLE_W * CANVAS_SCALE;
    this.previewCanvas.height = CVD_SAMPLE_H * CANVAS_SCALE;
    const ctx = this.previewCanvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(CANVAS_SCALE, 0, 0, CANVAS_SCALE, 0, 0);
      drawCvdSample(ctx, r.mode, r.mode !== 'off');
    }
    this.grid = [[this.item(this.applyBtn, () => this.apply()), this.item(this.redoBtn, () => this.restart(this.seed + 1))], ...this.commonRows()];
    this.fr = 0;
    this.fc = 0;
    this.refresh();
  }

  private commonRows(): FocusItem[][] {
    return [CVD_MODE_ORDER.map((m) => this.item(this.modeBtns.get(m)!, () => this.setMode(m)))];
  }

  private item(b: HTMLElement, activate: () => void): FocusItem {
    return { el: b, activate };
  }

  private answer(value: string): void {
    if (this.result || !value) return;
    this.answers[this.index] = value;
    this.index++;
    if (this.index >= this.plates.length) this.showResult();
    else this.showPlate();
  }

  private apply(): void {
    if (!this.result) return;
    const mode = this.result.mode;
    updateA11yPrefs((p) => (p.colorBlind = mode));
    this.applied = true;
    this.refresh();
  }

  private setMode(m: ColorBlindMode): void {
    updateA11yPrefs((p) => (p.colorBlind = m));
    this.refresh();
  }

  /** Navigation clavier / manette. */
  nav(a: MenuAction): void {
    if (a === 'back') {
      this.onUiSound?.('menuSelect');
      this.close();
      return;
    }
    if (a === 'confirm') {
      this.onUiSound?.('menuSelect');
      this.grid[this.fr]?.[this.fc]?.activate();
      return;
    }
    const n = this.grid.length;
    if (a === 'up' || a === 'down') {
      const prevLen = this.grid[this.fr].length;
      this.fr = (this.fr + (a === 'up' ? n - 1 : 1)) % n;
      // Garde la colonne relative quand le nombre de colonnes change (pavé 2 → modes 4).
      const len = this.grid[this.fr].length;
      if (len !== prevLen) this.fc = Math.min(len - 1, Math.floor((this.fc * len) / prevLen));
    } else {
      const len = this.grid[this.fr].length;
      this.fc = (this.fc + (a === 'left' ? len - 1 : 1)) % len;
    }
    this.fc = Math.min(this.fc, this.grid[this.fr].length - 1);
    this.onUiSound?.('menuMove');
    this.refresh();
  }

  refresh(): void {
    const cur = getA11yPrefs().colorBlind;
    for (const [m, b] of this.modeBtns) {
      b.classList.toggle('active', m === cur);
      b.setAttribute('aria-pressed', String(m === cur));
      b.classList.toggle('suggested', !!this.result && this.result.mode === m);
    }
    const done = this.applied && !!this.result && cur === this.result.mode;
    this.applyBtn.textContent = this.result ? t(done ? 'cvd.applied' : 'cvd.applyMode', { mode: CVD_MODE_NAMES[this.result.mode] }) : t('cvd.apply');
    this.applyBtn.classList.toggle('done', done);
    const all = [...this.choiceBtns, this.applyBtn, this.redoBtn, ...this.modeBtns.values()];
    for (const b of all) b.classList.remove('selected');
    this.grid[this.fr]?.[this.fc]?.el.classList.add('selected');
  }

  debug(): CvdPickerDebug {
    return {
      open: this.isOpen,
      step: this.result ? 'result' : 'plate',
      index: this.index,
      total: this.plates.length,
      seed: this.seed,
      plates: this.plates.map((p) => ({ kind: p.kind, number: p.number, choices: p.choices.slice() })),
      answers: this.answers.slice(),
      result: this.result ? { mode: this.result.mode, sure: this.result.sure, text: this.result.text } : null,
    };
  }
}
