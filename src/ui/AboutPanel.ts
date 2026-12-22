/**
 * Panneau « ℹ️ À propos » (titre, pause, ligne « Œuvre satirique » du titre) : qui sommes-nous, second degré,
 * contact, licences, mentions légales. Textes repris du README.md (version courte). Même modèle que
 * `feedback/FeedbackPanel.ts` : texte statique via `textContent`, liens en nouvel onglet (`rel="noopener"`),
 * touches isolées du jeu, Échap ferme.
 */
import '../feedback/feedback.css';
import './about.css';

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
  /** Ouvre le formulaire « 💬 Retour ». */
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
    this.root.setAttribute('aria-label', 'À propos');
    this.root.dataset.testid = 'about-panel';
    // Le relâchement (`keyup`) doit atteindre le jeu : sinon la touche qui a ouvert le panneau reste « enfoncée » et l'appui suivant est ignoré.
    this.root.addEventListener('keydown', (e) => e.stopPropagation());
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.hide();
    });
    const box = el('div', 'fb-box about-box', this.root);
    box.tabIndex = -1; // reçoit le focus à l'ouverture : les touches vont au panneau, plus au bouton resté derrière
    const head = el('div', 'fb-head', box);
    el('h2', '', head, 'ℹ️ À propos d’Élysée Kart');
    const x = el('button', 'fb-x', head, '✕');
    x.type = 'button';
    x.dataset.testid = 'about-close';
    x.setAttribute('aria-label', 'Fermer');
    x.addEventListener('click', () => this.hide());

    const cols = el('div', 'about-cols', box);
    const left = el('div', 'about-col', cols);
    const right = el('div', 'about-col', cols);

    const who = el('section', 'about-sec', left);
    who.dataset.testid = 'about-credits';
    el('h3', '', who, 'Qui sommes-nous ?');
    rich('p', who, ['Un projet personnel, fait pour rire, par ', { text: 'antoinerep', href: 'https://github.com/antoinerep' }, '.']);
    el('p', '', who, 'Co-créateurs, direction artistique, game design et bêta-testeurs : Sam, Pab, Jojo et leur correspondant Juju. Merci à eux !');

    const satire = el('section', 'about-sec', left);
    el('h3', '', satire, 'Que du second degré');
    el(
      'p',
      '',
      satire,
      'Élysée Kart est une œuvre satirique et parodique. Les personnalités publiques qui y apparaissent sont des caricatures de leur rôle public, dans l’esprit des marionnettes et des dessins de presse. Rien n’y est sérieux : les répliques inventées sont des blagues de jeu, pas des citations ; le jeu ne soutient ni ne combat aucun parti ou candidat : tout le monde en prend pour son grade, avec bienveillance.',
    );
    el('p', 'about-strong', satire, 'Une personne représentée souhaite un changement ? Écrivez-nous, ce sera fait rapidement.');

    const contact = el('section', 'about-sec', left);
    el('h3', '', contact, 'Contact');
    const ul = el('ul', 'about-list', contact);
    rich('li', ul, [{ text: 'Discussions', href: `${REPO}/discussions` }, ' : idées, questions, demandes de retrait']);
    rich('li', ul, [{ text: 'Issues', href: `${REPO}/issues` }, ' : bugs']);
    rich('li', ul, ['Dans le jeu : ', { text: '💬 Retour', action: () => this.openFeedback(), testid: 'about-feedback' }]);
    el('li', '', ul, 'Joignable sur les réseaux si besoin, via le profil GitHub.');

    const lic = el('section', 'about-sec', right);
    el('h3', '', lic, 'Licences');
    const ll = el('ul', 'about-list', lic);
    rich('li', ll, ['Code : ', { text: 'PolyForm Noncommercial 1.0.0', href: `${REPO}/blob/main/LICENSE.md` }, ' — fork libre, sans usage commercial.']);
    rich('li', ll, ['Contenus : ', { text: 'CC BY-NC-SA 4.0', href: `${REPO}/blob/main/LICENSE-CONTENT.md` }, ' — crédit, pas d’usage commercial, partage à l’identique.']);
    el('li', '', ll, 'Aucun droit sur le nom ou l’image des personnes réelles caricaturées.');

    const legal = el('section', 'about-sec', right);
    legal.dataset.testid = 'about-legal';
    el('h3', '', legal, 'Mentions légales');
    const lg = el('ul', 'about-list', legal);
    el('li', '', lg, 'Éditeur : antoinerep (particulier, site non professionnel).');
    el('li', '', lg, 'Hébergeur : GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, États-Unis.');
    this.cookiesLine = rich('li', lg, [
      'Mesure d’audience Google Tag Manager / Google Analytics, uniquement après acceptation du bandeau cookies (durée du choix : 13 mois). ',
      { text: 'Réglage des cookies', action: () => this.openCookies(), testid: 'about-cookies' },
    ]);
    el('li', '', lg, 'Retours des joueurs : publiés volontairement, signés par pseudo, sur des relais publics Nostr ; ils ne peuvent plus être modifiés ni supprimés.');
    el('li', '', lg, 'Jeu en ligne : mise en relation par des relais publics (Nostr, MQTT). Si la liaison directe échoue, la partie, chiffrée, passe par un service public (shiftr.io, HiveMQ, EMQX ou Nostr), qui voit votre adresse IP.');
    el('p', 'fb-small', right, 'Jeu gratuit, sans publicité et sans revenu.');

    const bar = el('div', 'fb-actions', box);
    const close = el('button', 'menu-btn', bar, 'Fermer');
    close.type = 'button';
    close.addEventListener('click', () => this.hide());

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
    this.root.classList.remove('hidden');
    const box = this.root.querySelector('.about-box') as HTMLElement | null;
    box?.scrollTo(0, 0);
    box?.focus({ preventScroll: true });
    this.onToggle?.(true);
  }

  hide(): void {
    if (!this.isOpen) return;
    this.root.classList.add('hidden');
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
