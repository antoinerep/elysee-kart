/**
 * Panneau « ℹ️ À propos » (titre, ligne « Œuvre satirique » du titre) : qui sommes-nous, second degré,
 * contact, licences, mentions légales. Textes repris du README.md (version courte). Même modèle que
 * `feedback/FeedbackPanel.ts` : texte statique via `textContent`, liens en nouvel onglet (`rel="noopener"`),
 * touches isolées du jeu, Échap ferme.
 */
import '../feedback/feedback.css';
import './about.css';
import { TITLE_FOOTER } from './menuTexts';
import { screenBar } from './screenBar';
import { closePanel, openPanel } from './screenStack';
import { getLang, t } from '../i18n';

const REPO = 'https://github.com/antoinerep/elysee-kart';

type Part = string | { text: string; href: string } | { text: string; action: () => void; testid?: string };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement | null, text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  parent?.appendChild(e);
  return e;
}

/** Paragraphe / élément de liste composé de texte, de liens externes et de boutons-liens. */
function rich(tag: 'p' | 'li', parent: HTMLElement, parts: Part[], cls = ''): HTMLElement {
  const e = el(tag, cls, parent);
  for (const p of parts) {
    if (typeof p === 'string') e.append(p);
    else if ('href' in p) {
      const a = el('a', 'fb-link', e, p.text);
      a.href = p.href;
      a.target = '_blank';
      a.rel = 'noopener';
    } else {
      const b = el('button', 'fb-link', e, p.text);
      b.type = 'button';
      if (p.testid) b.dataset.testid = p.testid;
      b.addEventListener('click', p.action);
    }
  }
  return e;
}

export interface AboutActions {
  /** Ouvre le formulaire « Donner son avis ». */
  feedback: () => void;
  /** Rouvre le réglage des cookies (null = mesure d'audience désactivée). */
  cookies: () => (() => void) | null;
}

export class AboutPanel {
  readonly root: HTMLElement;
  private readonly cookiesLine: HTMLElement;
  onToggle: ((open: boolean) => void) | null = null;

  constructor(parent: HTMLElement, private readonly actions: AboutActions) {
    this.root = el('div', 'fb-overlay about-overlay hidden', parent);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', t('title.about'));
    this.root.dataset.testid = 'about-panel';
    // Le relâchement (`keyup`) doit atteindre le jeu : sinon la touche qui a ouvert le panneau reste « enfoncée » et l'appui suivant est ignoré.
    this.root.addEventListener('keydown', (e) => e.stopPropagation());
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.hide();
    });
    const box = el('div', 'fb-box about-box', this.root);
    box.tabIndex = -1; // reçoit le focus à l'ouverture : les touches vont au panneau, plus au bouton resté derrière
    screenBar(this.root, box, el('h2', '', box, t('about.title')), () => this.hide()).dataset.testid = 'about-close';

    const cols = el('div', 'about-cols', box);
    const left = el('div', 'about-col', cols);
    const right = el('div', 'about-col', cols);

    const who = el('section', 'about-sec', left);
    who.dataset.testid = 'about-credits';
    el('h3', '', who, t('about.who'));
    rich('p', who, [t('about.who1'), { text: 'antoinerep', href: 'https://github.com/antoinerep' }, '.']);
    el('p', '', who, t('about.who2'));

    const satire = el('section', 'about-sec', left);
    el('h3', '', satire, t('about.satire'));
    el(
      'p',
      '',
      satire,
      t('about.satireText'),
    );
    el('p', 'about-strong', satire, t('about.change'));

    const contact = el('section', 'about-sec', left);
    el('h3', '', contact, t('about.contact'));
    const ul = el('ul', 'about-list', contact);
    rich('li', ul, [{ text: 'Discussions', href: `${REPO}/discussions` }, t('about.discussions')]);
    rich('li', ul, [{ text: 'Issues', href: `${REPO}/issues` }, t('about.issues')]);
    rich('li', ul, [t('about.inGame'), { text: TITLE_FOOTER.feedback.label, action: () => this.openFeedback(), testid: 'about-feedback' }]);
    el('li', '', ul, t('about.social'));

    const lic = el('section', 'about-sec', right);
    el('h3', '', lic, t('about.licences'));
    const ll = el('ul', 'about-list', lic);
    rich('li', ll, [t('about.code'), { text: 'PolyForm Noncommercial 1.0.0', href: `${REPO}/blob/main/LICENSE.md` }, t('about.codeText')]);
    rich('li', ll, [t('about.content'), { text: 'CC BY-NC-SA 4.0', href: `${REPO}/blob/main/LICENSE-CONTENT.md` }, t('about.contentText')]);
    el('li', '', ll, t('about.noRights'));
    if (getLang() !== 'fr') el('li', '', ll, t('about.licenceNote'));

    const legal = el('section', 'about-sec', right);
    legal.dataset.testid = 'about-legal';
    el('h3', '', legal, t('about.legal'));
    const lg = el('ul', 'about-list', legal);
    el('li', '', lg, t('about.editor'));
    el('li', '', lg, t('about.host'));
    this.cookiesLine = rich('li', lg, [
      t('about.cookies'),
      { text: t('about.cookiesBtn'), action: () => this.openCookies(), testid: 'about-cookies' },
    ]);
    el('li', '', lg, t('about.feedback'));
    el('li', '', lg, t('about.online'));
    el('li', '', lg, t('about.reports'));
    if (getLang() !== 'fr') el('li', '', lg, t('about.prevails'));
    el('p', 'fb-small', right, t('about.free'));

    window.addEventListener(
      'keydown',
      (e) => {
        if (this.isOpen && e.key === 'Escape') {
          e.stopPropagation();
          this.hide();
        }
      },
      true,
    );
  }

  get isOpen(): boolean {
    return !this.root.classList.contains('hidden');
  }

  show(): void {
    if (this.isOpen) return;
    const btn = this.cookiesLine.querySelector('button');
    if (btn) btn.hidden = !this.actions.cookies();
    openPanel(this.root);
    const box = this.root.querySelector('.about-box') as HTMLElement | null;
    box?.scrollTo(0, 0);
    box?.focus({ preventScroll: true });
    this.onToggle?.(true);
  }

  hide(): void {
    if (!this.isOpen) return;
    closePanel(this.root);
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.onToggle?.(false);
  }

  private openFeedback(): void {
    this.hide();
    this.actions.feedback();
  }

  private openCookies(): void {
    const fn = this.actions.cookies();
    this.hide();
    fn?.();
  }
}
