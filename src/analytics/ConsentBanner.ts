/**
 * Bandeau de consentement (bas d'écran, hors zone de vision protégée) : visible uniquement dans les menus,
 * jamais en course. Boutons « Accepter » / « Refuser » de même taille et même poids visuel.
 * Lien « Paramètres des cookies » (pied du menu titre) pour rouvrir le bandeau et changer d'avis.
 */
import type { Analytics } from './Analytics';
import './consent.css';

export const CONSENT_TEXT =
  'Élysée Kart mesure son audience (nombre de visiteurs, provenance, parties jouées) avec Google Analytics, à des fins statistiques uniquement. Aucune publicité.';

/** Marge entre le bandeau (bas d'écran) et le contenu des menus (px, cf. consent.css `bottom`). */
const CONSENT_GAP_PX = 16;

export class ConsentBanner {
  readonly el: HTMLDivElement;
  private wanted: boolean;
  private suppressed = false;
  private readonly status: HTMLParagraphElement;

  constructor(
    private readonly analytics: Analytics,
    parent: HTMLElement = document.body,
  ) {
    const el = document.createElement('div');
    el.id = 'consent-banner';
    el.className = 'ek-consent hidden';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Mesure d’audience');
    el.innerHTML = `<p class="ek-consent-text"></p><p class="ek-consent-status"></p>
      <div class="ek-consent-actions"><button type="button" class="ek-consent-btn" data-choice="granted">Accepter</button><button type="button" class="ek-consent-btn" data-choice="denied">Refuser</button></div>`;
    (el.querySelector('.ek-consent-text') as HTMLElement).textContent = CONSENT_TEXT;
    this.status = el.querySelector('.ek-consent-status') as HTMLParagraphElement;
    // Les touches / clics du bandeau ne pilotent pas les menus du jeu.
    el.addEventListener('keydown', (e) => {
      e.stopPropagation();
      // Rouvert depuis les Options, choix déjà fait : Échap referme sans rien changer.
      if (e.key === 'Escape' && this.analytics.consent) this.close();
    });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const t = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-choice]');
      if (!t) return;
      this.analytics.setConsent(t.dataset.choice === 'granted' ? 'granted' : 'denied');
      this.close();
    });
    parent.appendChild(el);
    this.el = el;
    this.wanted = analytics.needsChoice;
    // Place réservée en bas des menus (variable CSS `--ek-consent-h`) : le bandeau ne masque aucun bouton.
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => this.publishHeight()).observe(el);
    this.refresh();
  }

  /** `--ek-consent-h` (sur <html>) = hauteur occupée par le bandeau visible, 0 sinon. */
  private publishHeight(): void {
    const h = this.visible ? Math.ceil(this.el.getBoundingClientRect().height) + CONSENT_GAP_PX : 0;
    document.documentElement.style.setProperty('--ek-consent-h', `${h}px`);
  }

  get visible(): boolean {
    return !this.el.classList.contains('hidden');
  }

  /** Rouvre le bandeau (« Paramètres des cookies »). */
  open(): void {
    if (!this.analytics.enabled) return;
    this.wanted = true;
    this.refresh();
    this.el.querySelector('button')?.focus({ preventScroll: true }); // au clavier, le choix est tout de suite accessible
  }

  private close(): void {
    this.wanted = false;
    this.refresh();
    // Le focus ne reste pas sur un bouton masqué : la touche suivante serait perdue pour les menus.
    if (this.el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  }

  /** En course : bandeau masqué (réaffiché au retour dans les menus si aucun choix). */
  setSuppressed(v: boolean): void {
    if (v === this.suppressed) return;
    this.suppressed = v;
    this.refresh();
  }

  private refresh(): void {
    const c = this.analytics.consent;
    this.status.textContent = c === 'granted' ? 'Choix actuel : accepté.' : c === 'denied' ? 'Choix actuel : refusé.' : '';
    this.el.classList.toggle('hidden', !(this.wanted && !this.suppressed && this.analytics.enabled));
    this.publishHeight();
  }

  /** Ajoute le lien « Paramètres des cookies » dans `container` (pied du menu titre). */
  mountSettingsLink(container: Element | null): HTMLButtonElement | null {
    if (!container || !this.analytics.enabled) return null;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ek-consent-link';
    b.textContent = 'Paramètres des cookies';
    b.addEventListener('click', (e) => {
      e.stopPropagation(); // le clic sur l'écran titre lance la partie
      this.open();
    });
    b.addEventListener('keydown', (e) => e.stopPropagation());
    container.appendChild(b);
    return b;
  }
}
