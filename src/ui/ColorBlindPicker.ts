/**
 * Aide au choix du mode daltonien (sous-vue du panneau Accessibilité, ligne « Mode daltonien · m'aider à choisir »).
 * - 4 cartes (Normal, Protanopie, Deutéranopie, Tritanopie) : un échantillon du jeu dessiné avec les couleurs NORMALES
 *   puis passé dans la simulation de Machado et al. 2009 (sévérité 1.0, `simulateCvdPixels`) = ce que verrait
 *   une personne de ce type. Cliquer une carte applique le mode (même stockage `elysee-kart.a11y.v1`).
 * - Aperçu « avec le mode » : l'échantillon dessiné avec la palette adaptée + indices non colorés.
 * - Petit test facultatif : 3 paires de pastilles (lignes de confusion) → suggestion (pas un test médical).
 * Images générées une seule fois, à la première ouverture (jamais pendant la course), puis mises en cache.
 * Navigation : ↑↓←→ déplacer, Entrée choisir, Échap revenir.
 */
import type { MenuAction } from '../core/Input';
import { getA11yPrefs, simulateCvdPixels, updateA11yPrefs, type ColorBlindMode } from './a11yPrefs';
import {
  CVD_CARD_ORDER,
  CVD_CARD_TEXTS,
  CVD_HELP_INSTRUCTION,
  CVD_SAMPLE_H,
  CVD_SAMPLE_W,
  CVD_TEST_DISCLAIMER,
  CVD_TEST_PAIRS,
  drawCvdSample,
  suggestCvdMode,
  type CvdAnswer,
} from './cvdHelp';

/** Facteur de résolution des canvas (net sur écran Retina). */
const SAMPLE_SCALE = 2;

interface FocusItem {
  el: HTMLElement;
  activate: () => void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

export class ColorBlindPicker {
  readonly root: HTMLElement;
  private readonly cards = new Map<ColorBlindMode, { card: HTMLElement; canvas: HTMLCanvasElement }>();
  private readonly previews = new Map<ColorBlindMode, HTMLCanvasElement>();
  private readonly previewTitle: HTMLElement;
  private readonly previewCap: HTMLElement;
  private readonly suggestEl: HTMLElement;
  private readonly answerBtns: [HTMLElement, HTMLElement][] = [];
  private readonly answers: CvdAnswer[] = CVD_TEST_PAIRS.map(() => null);
  /** Grille de navigation (lignes × colonnes). */
  private readonly grid: FocusItem[][] = [];
  private fr = 0;
  private fc = 0;
  private drawn = false;
  onClose: (() => void) | null = null;
  onUiSound: ((kind: 'menuMove' | 'menuSelect') => void) | null = null;

  constructor(host: HTMLElement) {
    this.root = el('div', 'as-box cvd-pick hidden');
    this.root.dataset.testid = 'cvd-pick';
    this.root.appendChild(el('h3', '', 'Mode daltonien : lequel choisir ?'));
    this.root.appendChild(el('p', 'cvd-instr', CVD_HELP_INSTRUCTION));
    const main = el('div', 'cvd-main');
    this.root.appendChild(main);

    // ── Cartes 2 × 2 ──
    const cardsEl = el('div', 'cvd-cards');
    main.appendChild(cardsEl);
    const cardItems: FocusItem[] = [];
    for (const mode of CVD_CARD_ORDER) {
      const t = CVD_CARD_TEXTS[mode];
      const card = el('div', 'cvd-card');
      card.dataset.testid = `cvd-card-${mode}`;
      card.dataset.mode = mode;
      card.setAttribute('role', 'button');
      const canvas = this.makeCanvas();
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `Échantillon du jeu vu en ${t.name}`);
      card.appendChild(canvas);
      const head = el('div', 'cvd-card-head');
      head.appendChild(el('b', 'cvd-name', t.name));
      if (t.nick) head.appendChild(el('i', 'cvd-nick', `« ${t.nick} »`));
      card.appendChild(head);
      card.appendChild(el('span', 'cvd-desc', t.desc));
      cardsEl.appendChild(card);
      this.cards.set(mode, { card, canvas });
      const activate = (): void => {
        updateA11yPrefs((p) => (p.colorBlind = mode));
        this.refresh();
      };
      card.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.focusEl(card);
        activate();
        this.onUiSound?.('menuSelect');
      });
      cardItems.push({ el: card, activate });
    }
    this.grid.push(cardItems.slice(0, 2), cardItems.slice(2, 4));

    // ── Colonne de droite : aperçu corrigé + test ──
    const side = el('div', 'cvd-side');
    main.appendChild(side);
    const after = el('div', 'cvd-after');
    this.previewTitle = el('h4', '');
    after.appendChild(this.previewTitle);
    for (const mode of CVD_CARD_ORDER) {
      const c = this.makeCanvas();
      c.classList.add('cvd-preview');
      c.dataset.mode = mode;
      c.setAttribute('role', 'img');
      c.setAttribute('aria-label', `Aperçu du jeu avec le mode ${CVD_CARD_TEXTS[mode].name}`);
      after.appendChild(c);
      this.previews.set(mode, c);
    }
    this.previewCap = el('p', 'cvd-cap');
    after.appendChild(this.previewCap);
    side.appendChild(after);

    const test = el('div', 'cvd-test');
    test.appendChild(el('h4', '', 'Petit test rapide (facultatif)'));
    test.appendChild(el('p', 'cvd-q', 'Ces deux couleurs te paraissent-elles identiques ?'));
    CVD_TEST_PAIRS.forEach((pair, i) => {
      const row = el('div', 'cvd-test-row');
      row.dataset.testid = `cvd-test-${pair.mode}`;
      const sw = el('span', 'cvd-swatches');
      for (const c of [pair.a, pair.b]) {
        const s = el('i', 'cvd-sw');
        s.style.background = c;
        sw.appendChild(s);
      }
      row.appendChild(sw);
      const items: FocusItem[] = [];
      const btns: HTMLElement[] = [];
      for (const ans of ['yes', 'no'] as const) {
        const b = el('span', 'cvd-ans', ans === 'yes' ? 'Oui' : 'Non');
        b.setAttribute('role', 'button');
        b.dataset.answer = ans;
        const activate = (): void => {
          this.answers[i] = this.answers[i] === ans ? null : ans;
          this.refresh();
        };
        b.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.focusEl(b);
          activate();
          this.onUiSound?.('menuSelect');
        });
        row.appendChild(b);
        btns.push(b);
        items.push({ el: b, activate });
      }
      this.answerBtns.push([btns[0], btns[1]]);
      this.grid.push(items);
      test.appendChild(row);
    });
    this.suggestEl = el('p', 'cvd-suggest');
    this.suggestEl.dataset.testid = 'cvd-suggest';
    test.appendChild(this.suggestEl);
    test.appendChild(el('p', 'cvd-disclaimer', CVD_TEST_DISCLAIMER));
    side.appendChild(test);

    const back = el('div', 'as-row cvd-back', 'Retour');
    back.dataset.testid = 'cvd-back';
    back.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.onUiSound?.('menuSelect');
      this.close();
    });
    this.root.appendChild(back);
    this.grid.push([{ el: back, activate: () => this.close() }]);
    this.root.appendChild(el('p', 'menu-hint cvd-hint', '↑ ↓ ← → choisir · Entrée valider · Échap revenir'));

    host.appendChild(this.root);
  }

  private makeCanvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = CVD_SAMPLE_W * SAMPLE_SCALE;
    c.height = CVD_SAMPLE_H * SAMPLE_SCALE;
    return c;
  }

  get isOpen(): boolean {
    return !this.root.classList.contains('hidden');
  }

  open(): void {
    this.ensureDrawn();
    this.root.classList.remove('hidden');
    // Focus sur la carte du mode courant.
    const idx = Math.max(0, CVD_CARD_ORDER.indexOf(getA11yPrefs().colorBlind));
    this.fr = idx >> 1;
    this.fc = idx & 1;
    this.refresh();
  }

  close(): void {
    if (!this.isOpen) return;
    this.root.classList.add('hidden');
    this.onClose?.();
  }

  /** Dessine les 8 images une fois pour toutes (4 simulations + 4 aperçus corrigés). */
  private ensureDrawn(): void {
    if (this.drawn) return;
    this.drawn = true;
    const base = this.makeCanvas();
    const bctx = base.getContext('2d', { willReadFrequently: true });
    if (!bctx) return;
    bctx.scale(SAMPLE_SCALE, SAMPLE_SCALE);
    drawCvdSample(bctx, 'off', false);
    const src = bctx.getImageData(0, 0, base.width, base.height);
    for (const mode of CVD_CARD_ORDER) {
      const { canvas } = this.cards.get(mode)!;
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      const img = new ImageData(new Uint8ClampedArray(src.data), src.width, src.height);
      simulateCvdPixels(img.data, mode);
      ctx.putImageData(img, 0, 0);
      const pv = this.previews.get(mode)!;
      const pctx = pv.getContext('2d');
      if (!pctx) continue;
      pctx.scale(SAMPLE_SCALE, SAMPLE_SCALE);
      drawCvdSample(pctx, mode, mode !== 'off');
    }
  }

  private focusEl(target: HTMLElement): void {
    this.grid.forEach((row, r) =>
      row.forEach((it, c) => {
        if (it.el === target) {
          this.fr = r;
          this.fc = c;
        }
      }),
    );
  }

  /** Navigation clavier / manette. */
  nav(a: MenuAction): void {
    if (a === 'back') {
      this.onUiSound?.('menuSelect');
      this.close();
      return;
    }
    if (a === 'confirm') {
      this.grid[this.fr]?.[this.fc]?.activate();
      this.onUiSound?.('menuSelect');
      this.refresh();
      return;
    }
    const n = this.grid.length;
    if (a === 'up' || a === 'down') this.fr = (this.fr + (a === 'up' ? n - 1 : 1)) % n;
    else {
      const len = this.grid[this.fr].length;
      this.fc = (this.fc + (a === 'left' ? len - 1 : 1)) % len;
    }
    this.fc = Math.min(this.fc, this.grid[this.fr].length - 1);
    this.onUiSound?.('menuMove');
    this.refresh();
  }

  refresh(): void {
    const cur = getA11yPrefs().colorBlind;
    const sug = suggestCvdMode(this.answers);
    for (const [mode, { card }] of this.cards) {
      card.classList.toggle('active', mode === cur);
      card.setAttribute('aria-pressed', String(mode === cur));
      card.classList.toggle('suggested', sug.mode === mode);
    }
    for (const [mode, c] of this.previews) c.classList.toggle('hidden', mode !== cur);
    const t = CVD_CARD_TEXTS[cur];
    this.previewTitle.textContent = cur === 'off' ? 'En jeu, sans mode daltonien' : `En jeu avec le mode « ${t.name} »`;
    this.previewCap.textContent =
      cur === 'off'
        ? 'Couleurs d’origine. Choisis une carte pour voir ce que le mode change.'
        : 'Couleurs adaptées + indices sans couleur : feux 3 · 2 · 1 · GO, chevrons du drift, formes des objets, J1 rond / J2 carré.';
    this.answerBtns.forEach(([y, n], i) => {
      y.classList.toggle('picked', this.answers[i] === 'yes');
      n.classList.toggle('picked', this.answers[i] === 'no');
    });
    this.suggestEl.textContent = sug.text;
    this.grid.forEach((row, r) => row.forEach((it, c) => it.el.classList.toggle('selected', r === this.fr && c === this.fc)));
  }
}
