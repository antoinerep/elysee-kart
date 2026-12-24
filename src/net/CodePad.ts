/**
 * Pavé de saisie du code de salon (mobile seulement) : en paysage, le clavier du téléphone recouvre presque tout
 * l'écran et cache le champ. Toucher le champ ouvre ce pavé dans le jeu (5 cases + un clavier dans l'ordre habituel de la langue) ;
 * le champ passe en lecture seule (`readonly` + `inputmode="none"`), donc le clavier système ne s'ouvre jamais.
 * Le champ d'origine reste la source de vérité (`input.value`) : lien d'invitation et bouton « Rejoindre » inchangés.
 */
import './codePad.css';
import { NET_ROOM_ALPHABET, NET_ROOM_CODE_LEN } from '../physics/tuning';
import { screenBar } from '../ui/screenBar';
import { normalizeRoomCode, roomFromUrl } from './roomCode';
import { getLang, t, type Lang } from '../i18n';

/** Textes du pavé (regroupés pour la traduction). */
export const CODE_PAD_TEXT = {
  title: t('net.pad.title'),
  erase: t('net.pad.erase'),
  clear: t('net.pad.clear'),
  paste: t('net.pad.paste'),
  join: t('net.join'),
  pasteBad: t('net.pad.bad'),
  pasteDenied: t('net.pad.denied'),
} as const;

/** Rangées du pavé : la disposition du clavier de chaque langue. I et O, absents des codes, y sont grisés à leur place. */
export const PAD_ROWS: Readonly<Record<Lang, readonly string[]>> = {
  fr: ['AZERTYUIOP', 'QSDFGHJKLM', 'WXCVBN'],
  en: ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'],
  de: ['QWERTZUIOP', 'ASDFGHJKL', 'YXCVBNM'],
};

/** Garde les lettres de l'alphabet des codes, au plus 5. */
export function sanitizeCode(raw: string): string {
  let s = '';
  for (const c of raw.toUpperCase()) if (NET_ROOM_ALPHABET.includes(c) && s.length < NET_ROOM_CODE_LEN) s += c;
  return s;
}

/** Code contenu dans un texte collé : lien d'invitation, code seul, ou code en majuscules au milieu d'un message. */
export function codeFromPaste(text: string): string | null {
  const url = /https?:\/\/\S+/.exec(text)?.[0];
  const fromLink = url ? roomFromUrl(url) : null;
  if (fromLink) return fromLink;
  const alone = normalizeRoomCode(text);
  if (alone) return alone;
  // Mots entiers seulement (pas de « lookbehind » : erreur de syntaxe avant Safari 16.4).
  for (const w of text.match(/[\p{L}\d]+/gu) ?? []) {
    const c = /^[A-Z]+$/.test(w) ? normalizeRoomCode(w) : null;
    if (c) return c;
  }
  return null;
}

function add<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (text) e.textContent = text;
  parent.appendChild(e);
  return e;
}

export class CodePad {
  readonly root: HTMLElement;
  private readonly boxes: HTMLElement[] = [];
  private readonly joinBtn: HTMLButtonElement;
  private readonly note: HTMLElement;
  private code = '';
  /** Code déjà complet à l'ouverture : la première lettre tapée le remplace. */
  private replaceNext = false;

  constructor(
    parent: HTMLElement,
    private readonly input: HTMLInputElement,
    private readonly onJoin: (code: string) => void,
  ) {
    input.readOnly = true;
    input.inputMode = 'none';
    input.addEventListener('click', () => this.open());

    this.root = add('div', 'code-pad hidden', parent);
    this.root.dataset.testid = 'code-pad';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', CODE_PAD_TEXT.title);
    const box = add('div', 'code-pad-box', this.root);

    screenBar(this.root, this.root, add('h2', '', box, CODE_PAD_TEXT.title), () => this.close()).dataset.testid = 'code-pad-close';
    const head = add('div', 'code-pad-head', box);
    const cells = add('div', 'code-pad-cells', head);
    cells.setAttribute('aria-live', 'polite');
    for (let i = 0; i < NET_ROOM_CODE_LEN; i++) this.boxes.push(add('span', 'code-pad-cell', cells));

    const keys = add('div', 'code-pad-keys', box);
    for (const letters of PAD_ROWS[getLang()]) {
      const row = add('div', 'code-pad-row', keys);
      for (const c of letters) {
        const key = this.button('code-pad-key', row, c);
        if (NET_ROOM_ALPHABET.includes(c)) this.press(key, () => this.type(c));
        else {
          key.disabled = true;
          key.setAttribute('aria-hidden', 'true');
        }
      }
    }

    const foot = add('div', 'code-pad-foot', box);
    const erase = this.button('code-pad-erase', foot, '⌫', 'code-pad-erase');
    erase.setAttribute('aria-label', CODE_PAD_TEXT.erase);
    this.press(erase, () => this.erase());
    this.press(this.button('code-pad-clear', foot, CODE_PAD_TEXT.clear, 'code-pad-clear'), () => this.setCode(''));
    // Absent hors HTTPS et sur les vieux navigateurs : pas de bouton qui ne ferait rien.
    if (typeof navigator.clipboard?.readText === 'function')
      this.button('code-pad-paste', foot, CODE_PAD_TEXT.paste, 'code-pad-paste').addEventListener('click', () => void this.paste());
    this.joinBtn = this.button('code-pad-join', foot, CODE_PAD_TEXT.join, 'code-pad-join');
    this.joinBtn.addEventListener('click', () => this.submit());
    this.note = add('p', 'code-pad-note', box);
    this.note.setAttribute('role', 'status');

    // Clavier physique (tablette) : le pavé l'écoute avant les menus du jeu.
    window.addEventListener('keydown', this.onKey, true);
  }

  get isOpen(): boolean {
    // `offsetParent` ne convient pas à un élément fixe : le salon masqué ne donne aucun rectangle.
    return !this.root.classList.contains('hidden') && this.root.getClientRects().length > 0;
  }

  open(): void {
    this.input.blur();
    this.setCode(sanitizeCode(this.input.value));
    this.replaceNext = this.code.length === NET_ROOM_CODE_LEN;
    this.root.classList.remove('hidden');
  }

  close(): void {
    this.root.classList.add('hidden');
  }

  private button(cls: string, parent: HTMLElement, text: string, testid = ''): HTMLButtonElement {
    const b = add('button', cls, parent, text);
    b.type = 'button';
    if (testid) b.dataset.testid = testid;
    return b;
  }

  /** Réagit dès l'appui (frappe rapide à deux pouces) ; `click` sans pointeur = clavier ou lecteur d'écran. */
  private press(b: HTMLButtonElement, fn: () => void): void {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      fn();
    });
    b.addEventListener('click', (e) => {
      if (e.detail === 0) fn();
    });
  }

  private setCode(code: string, note = ''): void {
    this.code = code;
    this.replaceNext = false;
    this.input.value = code;
    for (let i = 0; i < this.boxes.length; i++) {
      this.boxes[i].textContent = code[i] ?? '';
      this.boxes[i].classList.toggle('next', i === code.length);
    }
    this.joinBtn.disabled = code.length !== NET_ROOM_CODE_LEN;
    this.note.textContent = note;
  }

  private type(c: string): void {
    if (this.replaceNext) this.setCode(c);
    else if (this.code.length < NET_ROOM_CODE_LEN) this.setCode(this.code + c);
  }

  private erase(): void {
    this.setCode(this.code.slice(0, -1));
  }

  private async paste(): Promise<void> {
    try {
      const code = codeFromPaste(await navigator.clipboard.readText());
      this.setCode(code ?? this.code, code ? '' : CODE_PAD_TEXT.pasteBad);
    } catch {
      this.note.textContent = CODE_PAD_TEXT.pasteDenied;
    }
  }

  private submit(): void {
    if (this.code.length !== NET_ROOM_CODE_LEN) return;
    this.close();
    this.onJoin(this.code);
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (!this.isOpen || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.length === 1 ? sanitizeCode(e.key) : '';
    if (k) this.type(k);
    else if (e.key === 'Backspace') this.erase();
    else if (e.key === 'Enter') this.submit();
    else if (e.key === 'Escape') this.close();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
}

/** Branche le pavé sur le champ du code en mode mobile (classe posée par src/mobile) ; rien sur ordinateur. */
export function attachCodePad(parent: HTMLElement, input: HTMLInputElement, onJoin: (code: string) => void): CodePad | null {
  if (!document.documentElement.classList.contains('mk-mobile')) return null;
  return new CodePad(parent, input, onJoin);
}
