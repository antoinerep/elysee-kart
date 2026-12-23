/**
 * Rappel du texte saisi (mobile) : en paysage, le clavier recouvre presque tout l'écran et souvent le champ.
 * Tant qu'un champ texte a le focus, une bande collée en haut de la zone visible (`visualViewport`) montre son
 * libellé, le texte avec le curseur, et un bouton pour fermer le clavier.
 *
 * Android en plein écran ne signale pas toujours l'ouverture du clavier : la bande s'affiche donc dès le focus, et
 * ne s'efface sans perte de focus que si l'on a vu le clavier s'ouvrir puis se fermer (bouton « retour » d'Android).
 */
import { KEYBOARD_MIN_PX, TEXT_ECHO_POLL_MS } from './config';
import { t } from '../i18n';

/** Textes de la bande (regroupés pour la traduction). */
export const TEXT_ECHO_TEXT = { done: 'OK', doneLabel: t('touch.echoClose') } as const;

const TEXT_TYPES = new Set(['text', 'search', 'email', 'url', 'tel', 'number', 'password']);
export type TextField = HTMLInputElement | HTMLTextAreaElement;

/** Ce champ ouvre-t-il le clavier du téléphone ? (cases, curseurs, champs en lecture seule : non) */
export function opensKeyboard(f: { tagName: string; type?: string; readOnly?: boolean; disabled?: boolean; inputMode?: string }): boolean {
  if (f.readOnly || f.disabled || f.inputMode === 'none') return false;
  return f.tagName === 'TEXTAREA' || (f.tagName === 'INPUT' && TEXT_TYPES.has(f.type ?? 'text'));
}

/** Hauteur (px) prise par le clavier : page − zone visible (zoom compensé). */
export function keyboardHeight(innerHeight: number, vvHeight: number, vvScale: number): number {
  return Math.max(0, innerHeight - vvHeight * vvScale);
}

/** Texte affiché de part et d'autre du curseur ; un mot de passe reste masqué. */
export function echoParts(value: string, caret: number | null, password: boolean): [string, string] {
  const v = password ? '•'.repeat(value.length) : value;
  const c = caret === null ? v.length : Math.max(0, Math.min(v.length, caret));
  return [v.slice(0, c), v.slice(c)];
}

function labelOf(f: TextField): string {
  const l = f.labels?.[0];
  // Un <label> qui contient le champ peut aussi contenir une aide : on n'en garde que le premier texte.
  const t = (l?.querySelector('span')?.textContent ?? l?.textContent ?? '').trim();
  return t || f.getAttribute('aria-label') || f.placeholder || '';
}

export function setupTextEcho(): void {
  const bar = document.createElement('div');
  bar.className = 'mk-echo hidden';
  const label = document.createElement('span');
  label.className = 'mk-echo-label';
  const text = document.createElement('div');
  text.className = 'mk-echo-text';
  const before = document.createElement('span');
  const caret = document.createElement('i');
  const after = document.createElement('span');
  text.append(before, caret, after);
  const done = document.createElement('button');
  done.type = 'button';
  done.className = 'mk-echo-done';
  done.textContent = TEXT_ECHO_TEXT.done;
  done.setAttribute('aria-label', TEXT_ECHO_TEXT.doneLabel);
  bar.append(label, text, done);
  document.body.appendChild(bar);

  let field: TextField | null = null;
  let seenOpen = false;
  let timer = 0;

  const refresh = (): void => {
    if (!field) return;
    // Champ retiré de la page pendant la saisie : pas toujours de `focusout`.
    if (!field.isConnected || document.activeElement !== field) return stop();
    const vv = window.visualViewport;
    if (vv) {
      const open = keyboardHeight(window.innerHeight, vv.height, vv.scale) > KEYBOARD_MIN_PX;
      seenOpen ||= open;
      bar.classList.toggle('hidden', seenOpen && !open);
      bar.style.transform = `translate(${vv.offsetLeft}px, ${vv.offsetTop}px)`;
      bar.style.width = `${vv.width}px`;
    }
    let pos: number | null = null;
    try {
      pos = field.selectionEnd;
    } catch {
      /* type sans curseur (email, number) */
    }
    const [a, b] = echoParts(field.value, pos, field.type === 'password');
    if (before.textContent !== a) before.textContent = a;
    if (after.textContent !== b) after.textContent = b;
    text.scrollTop = caret.offsetTop - text.clientHeight + caret.offsetHeight + 4;
  };

  const stop = (): void => {
    if (!field) return;
    field = null;
    window.clearInterval(timer);
    bar.classList.add('hidden');
    // iOS laisse parfois la page décalée après la fermeture du clavier.
    window.scrollTo(0, 0);
  };

  document.addEventListener('focusin', (e) => {
    const t = e.target as TextField;
    if (!opensKeyboard(t)) return;
    window.clearInterval(timer);
    field = t;
    seenOpen = false;
    label.textContent = labelOf(t);
    bar.classList.remove('hidden');
    timer = window.setInterval(refresh, TEXT_ECHO_POLL_MS);
    refresh();
  });
  document.addEventListener('focusout', (e) => {
    if (e.target === field) stop();
  });
  document.addEventListener('input', refresh);
  document.addEventListener('selectionchange', refresh);
  window.visualViewport?.addEventListener('resize', refresh);
  window.visualViewport?.addEventListener('scroll', refresh);
  // La bande ne prend pas le focus : le clavier ne se ferme qu'avec « OK ».
  bar.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  done.addEventListener('click', (e) => {
    e.stopPropagation();
    field?.blur();
  });
}
