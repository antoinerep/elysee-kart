/**
 * Formulaire « Donner son avis » (menu titre, pause, tableau final) + vues « Remerciements » et « Mon identité ».
 * Chargé à la demande par `launcher.ts` (embarque nostr-tools). Tout texte venant d'un joueur ou d'un
 * fichier est affiché via `textContent` ; le HTML statique ci-dessous ne contient aucune donnée externe.
 * Les touches tapées dans le panneau ne remontent pas au jeu (pas de pause / navigation de menu parasite).
 */
import './feedback.css';
import { TITLE_FOOTER } from '../ui/menuTexts';
import { screenBar } from '../ui/screenBar';
import { closePanel, openPanel } from '../ui/screenStack';
import { CATEGORIES, FEEDBACK_PER_DAY, FEEDBACK_RAW_BASE, NICK_MAX, TEXT_MAX, TEXT_MIN, type FeedbackCategory } from './config';
import { FeedbackIdentity } from './identity';
import { displayName, validateNick, validateText, type FeedbackContext, type Credit } from './model';
import { FeedbackRelayClient } from './relayClient';
import { loadCredits } from './remote';
import { FeedbackSender } from './send';

export type FeedbackView = 'form' | 'thanks' | 'identity';

export interface FeedbackPanelDebug {
  open: boolean;
  view: FeedbackView;
  status: string;
  busy: boolean;
  pubkey: string;
  nick: string;
  sentToday: number;
  lastEventId: string;
  credits: number;
}

const VIEW_TITLES: Record<FeedbackView, string> = { form: TITLE_FOOTER.feedback.label, thanks: 'Remerciements', identity: 'Mon identité' };
const INFO =
  'Ton avis sera publié publiquement et ne pourra plus être modifié ni supprimé. Il est signé par ton pseudo. N’y mets aucune donnée personnelle.';
const INFO_NET =
  'Comme pour le jeu en ligne, les relais publics Nostr qui le reçoivent voient ton adresse IP. Aucun cookie : rien n’est envoyé tant que tu ne cliques pas « Envoyer ».';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement | null, text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  parent?.appendChild(e);
  return e;
}

function button(cls: string, parent: HTMLElement, text: string, testid = ''): HTMLButtonElement {
  const b = el('button', cls, parent, text);
  b.type = 'button';
  if (testid) b.dataset.testid = testid;
  return b;
}

export class FeedbackPanel {
  readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private view: FeedbackView = 'form';
  private readonly views: Record<FeedbackView, HTMLElement>;
  private readonly identity = new FeedbackIdentity();
  private readonly sender: FeedbackSender;
  private readonly nick: HTMLInputElement;
  private readonly tag: HTMLElement;
  private readonly text: HTMLTextAreaElement;
  private readonly count: HTMLElement;
  private readonly ctxLine: HTMLElement;
  private readonly status: HTMLElement;
  private readonly sendBtn: HTMLButtonElement;
  private readonly catButtons: HTMLButtonElement[] = [];
  private readonly rateButtons: HTMLButtonElement[] = [];
  private readonly creditsList: HTMLElement;
  private readonly idLine: HTMLElement;
  private readonly exportBox: HTMLElement;
  private readonly exportField: HTMLInputElement;
  private readonly importField: HTMLInputElement;
  private readonly idStatus: HTMLElement;
  private cat: FeedbackCategory | null = null;
  private rating: number | null = null;
  private ctx: FeedbackContext | null = null;
  private busy = false;
  private abort: AbortController | null = null;
  private credits: Credit[] | null = null;
  onToggle: ((open: boolean) => void) | null = null;

  constructor(
    parent: HTMLElement,
    private readonly getContext: () => FeedbackContext,
    relays: FeedbackRelayClient = new FeedbackRelayClient(),
    private readonly dataBase = FEEDBACK_RAW_BASE,
  ) {
    this.sender = new FeedbackSender(this.identity, relays);
    this.root = el('div', 'fb-overlay hidden', parent);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', TITLE_FOOTER.feedback.label);
    this.root.dataset.testid = 'fb-panel';
    // Les touches tapées dans le panneau ne remontent pas au jeu (Échap est géré plus bas, en capture).
    // Le relâchement (`keyup`) doit atteindre le jeu : sinon la touche qui a ouvert le panneau reste « enfoncée » et l'appui suivant est ignoré.
    this.root.addEventListener('keydown', (e) => e.stopPropagation());
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.hide();
    });
    const box = el('div', 'fb-box', this.root);
    this.title = el('h2', '', box);
    // Même effet qu'Échap : « Remerciements » et « Mon identité » reviennent au formulaire.
    screenBar(this.root, box, this.title, () => this.escape()).dataset.testid = 'fb-close';

    /* ── Formulaire ── */
    const form = el('div', 'fb-view fb-form', box);
    el('p', 'fb-info', form, INFO).dataset.testid = 'fb-info';
    el('p', 'fb-info fb-small', form, INFO_NET);
    const nickRow = el('label', 'fb-row', form);
    el('span', 'fb-label', nickRow, 'Pseudo');
    this.nick = el('input', 'fb-input', nickRow);
    this.nick.maxLength = NICK_MAX;
    this.nick.setAttribute('autocomplete', 'nickname');
    this.nick.placeholder = '2 à 20 caractères';
    this.nick.dataset.testid = 'fb-nick';
    this.tag = el('span', 'fb-tag', nickRow);
    this.tag.title = 'Les 4 premiers caractères de ta clé : personne ne peut signer à ta place sous ce pseudo.';
    const catRow = el('div', 'fb-row fb-cats', form);
    catRow.setAttribute('role', 'radiogroup');
    catRow.setAttribute('aria-label', 'Catégorie');
    for (const c of CATEGORIES) {
      const b = button('fb-chip', catRow, `${c.icon} ${c.label}`, `fb-cat-${c.id}`);
      b.setAttribute('role', 'radio');
      b.addEventListener('click', () => this.setCat(c.id));
      this.catButtons.push(b);
    }
    const rateRow = el('div', 'fb-row fb-rating', form);
    el('span', 'fb-label', rateRow, 'Note (facultative)');
    for (let i = 1; i <= 5; i++) {
      const b = button('fb-star', rateRow, '★', `fb-rate-${i}`);
      b.setAttribute('aria-label', `${i} sur 5`);
      b.addEventListener('click', () => this.setRating(this.rating === i ? null : i));
      this.rateButtons.push(b);
    }
    this.text = el('textarea', 'fb-text', form);
    this.text.maxLength = TEXT_MAX;
    this.text.rows = 5;
    this.text.placeholder = `Décris le bug, l’idée, le circuit… (${TEXT_MIN} à ${TEXT_MAX} caractères)`;
    this.text.dataset.testid = 'fb-text';
    this.text.addEventListener('input', () => this.refreshCount());
    this.count = el('div', 'fb-count', form);
    this.ctxLine = el('p', 'fb-ctx', form);
    this.status = el('p', 'fb-status', form);
    this.status.setAttribute('aria-live', 'polite');
    this.status.dataset.testid = 'fb-status';
    const actions = el('div', 'fb-actions', form);
    this.sendBtn = button('menu-btn fb-send', actions, 'Envoyer', 'fb-send');
    this.sendBtn.addEventListener('click', () => void this.submit());
    const links = el('div', 'fb-links', form);
    const community = el('a', 'fb-link', links, 'Avis de la communauté ↗');
    community.href = './feedback.html';
    community.target = '_blank';
    community.rel = 'noopener';
    community.dataset.testid = 'fb-community';
    button('fb-link', links, 'Remerciements', 'fb-thanks-btn').addEventListener('click', () => this.show('thanks'));
    button('fb-link', links, 'Mon identité', 'fb-identity-btn').addEventListener('click', () => this.show('identity'));

    /* ── Remerciements ── */
    const thanks = el('div', 'fb-view fb-thanks hidden', box);
    el('p', 'fb-small', thanks, 'Ces joueuses et joueurs ont proposé des idées retenues ou signalé des bugs corrigés. Merci !');
    this.creditsList = el('ul', 'fb-credits', thanks);
    this.creditsList.dataset.testid = 'fb-credits';

    /* ── Identité ── */
    const idv = el('div', 'fb-view fb-identity hidden', box);
    this.idLine = el('p', 'fb-id-line', idv);
    el(
      'p',
      'fb-small',
      idv,
      'Ton pseudo est lié à une clé créée sur cet appareil. Pour garder la même identité ailleurs (et tes remerciements), exporte la clé ici puis importe-la sur l’autre appareil.',
    );
    const exp = button('menu-btn', idv, 'Exporter ma clé', 'fb-export');
    this.exportBox = el('div', 'fb-export hidden', idv);
    el('p', 'fb-warn', this.exportBox, 'Ce code est ta clé secrète : quiconque le possède peut signer à ta place. Ne le partage avec personne.');
    this.exportField = el('input', 'fb-input fb-code', this.exportBox);
    this.exportField.readOnly = true;
    this.exportField.dataset.testid = 'fb-export-code';
    button('fb-link', this.exportBox, 'Copier').addEventListener('click', () => {
      this.exportField.select();
      void navigator.clipboard?.writeText(this.exportField.value).catch(() => {});
    });
    exp.addEventListener('click', () => this.toggleExport());
    const imp = el('div', 'fb-row', idv);
    this.importField = el('input', 'fb-input fb-code', imp);
    this.importField.placeholder = 'Coller un code nsec1… pour importer';
    this.importField.autocomplete = 'off';
    this.importField.dataset.testid = 'fb-import-code';
    button('fb-link', imp, 'Importer', 'fb-import').addEventListener('click', () => this.importKey());
    this.idStatus = el('p', 'fb-status', idv);

    this.views = { form, thanks, identity: idv };
    window.addEventListener('keydown', (e) => {
      if (this.isOpen && e.key === 'Escape') {
        e.stopPropagation();
        this.escape();
      }
    }, true);
  }

  get isOpen(): boolean {
    return !this.root.classList.contains('hidden');
  }

  show(view: FeedbackView = 'form'): void {
    const wasOpen = this.isOpen;
    this.view = view;
    this.title.textContent = VIEW_TITLES[view];
    for (const [k, v] of Object.entries(this.views)) v.classList.toggle('hidden', k !== view);
    this.exportBox.classList.add('hidden');
    this.exportField.value = '';
    if (view === 'form') {
      this.ctx = this.getContext();
      if (!this.nick.value) this.nick.value = this.identity.nick;
      this.refreshTag();
      this.refreshCount();
      const c = this.ctx;
      const parts = [`version ${c.ver}`, c.trackName, c.diff, c.mode, c.dev === 'mobile' ? 'mobile' : 'ordinateur', `${c.fps} FPS`].filter(Boolean);
      this.ctxLine.textContent = `Joint automatiquement : ${parts.join(' · ')}. Rien de personnel.`;
      if (!this.busy && !wasOpen) this.setStatus('');
    } else if (view === 'thanks') void this.renderCredits();
    else this.refreshIdentity();
    openPanel(this.root);
    if (!wasOpen) {
      this.onToggle?.(true);
      // Au doigt, pas de focus d'office : le clavier (et la bande du texte saisi) couvrirait « ← Retour ».
      if (view === 'form' && !document.documentElement.classList.contains('mk-mobile')) (this.identity.nick ? this.text : this.nick).focus({ preventScroll: true });
    }
  }

  hide(): void {
    if (!this.isOpen) return;
    this.abort?.abort();
    closePanel(this.root);
    this.exportField.value = '';
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.onToggle?.(false);
  }

  private escape(): void {
    if (this.view !== 'form') this.show('form');
    else this.hide();
  }

  private setCat(c: FeedbackCategory): void {
    this.cat = c;
    this.catButtons.forEach((b, i) => {
      const on = CATEGORIES[i].id === c;
      b.classList.toggle('selected', on);
      b.setAttribute('aria-checked', String(on));
    });
  }

  private setRating(r: number | null): void {
    this.rating = r;
    this.rateButtons.forEach((b, i) => b.classList.toggle('on', r !== null && i < r));
  }

  private refreshCount(): void {
    const n = [...this.text.value.trim()].length;
    this.count.textContent = `${n}/${TEXT_MAX}`;
    this.count.classList.toggle('bad', n > 0 && n < TEXT_MIN);
  }

  private refreshTag(): void {
    const pk = this.identity.pubkey;
    this.tag.textContent = pk ? `#${pk.slice(0, 4)}` : '#????';
  }

  private setStatus(text: string, kind: 'info' | 'ok' | 'error' = 'info'): void {
    this.status.textContent = text;
    this.status.className = `fb-status ${kind}`;
  }

  private async submit(): Promise<void> {
    if (this.busy) return;
    const err = !this.cat ? 'Choisis une catégorie.' : (validateNick(this.nick.value) ?? validateText(this.text.value));
    if (err || !this.cat) {
      this.setStatus(err ?? '', 'error');
      return;
    }
    this.busy = true;
    this.sendBtn.disabled = true;
    this.abort = new AbortController();
    try {
      const res = await this.sender.send(
        { cat: this.cat, nick: this.nick.value, text: this.text.value, rating: this.rating },
        this.ctx ?? this.getContext(),
        (p) => this.setStatus(p === 'pow' ? 'Preuve anti-spam en cours (1 à 3 s)…' : 'Publication sur les relais…'),
        this.abort.signal,
      );
      this.refreshTag();
      this.text.value = '';
      this.setRating(null);
      this.refreshCount();
      const left = FEEDBACK_PER_DAY - this.identity.sentToday(Math.floor(Date.now() / 1000));
      this.setStatus(`Merci ${displayName(this.identity.nick, this.identity.pubkey)} ! Avis publié sur ${res.ok}/${res.total} relais. (${left} envoi(s) restant(s) aujourd’hui)`, 'ok');
    } catch (e) {
      if (this.isOpen) this.setStatus(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      this.busy = false;
      this.sendBtn.disabled = false;
      this.abort = null;
    }
  }

  private async renderCredits(): Promise<void> {
    if (!this.credits) {
      this.creditsList.replaceChildren(el('li', 'fb-small', null, 'Chargement…'));
      this.credits = await loadCredits(this.dataBase);
    }
    const items = this.credits.map((c) => {
      const li = el('li', '', null);
      el('b', '', li, `⭐ ${c.nick || `#${c.pubkey.slice(0, 4)}`}`);
      if (c.note) el('span', '', li, ` — ${c.note}`);
      if (c.date) el('small', '', li, ` (${c.date})`);
      return li;
    });
    this.creditsList.replaceChildren(...(items.length ? items : [el('li', 'fb-small', null, 'Pas encore de remerciements : la première idée retenue apparaîtra ici !')]));
  }

  private refreshIdentity(): void {
    const pk = this.identity.pubkey;
    this.idLine.textContent = pk ? `Tu signes en tant que ${displayName(this.identity.nick || '(sans pseudo)', pk)}.` : 'Pas encore d’identité : elle sera créée à ton premier envoi.';
    this.idStatus.textContent = '';
  }

  private toggleExport(): void {
    const code = this.identity.exportKey();
    if (!code) {
      this.idStatus.textContent = 'Rien à exporter : aucune clé sur cet appareil.';
      return;
    }
    const hidden = this.exportBox.classList.toggle('hidden');
    this.exportField.value = hidden ? '' : code;
  }

  private importKey(): void {
    const ok = this.identity.importKey(this.importField.value);
    this.importField.value = '';
    this.idStatus.textContent = ok ? 'Clé importée : tes prochains avis seront signés avec elle.' : 'Code invalide (attendu : nsec1… ou 64 caractères hexadécimaux).';
    this.refreshIdentity();
    this.refreshTag();
  }

  debug(): FeedbackPanelDebug {
    return {
      open: this.isOpen,
      view: this.view,
      status: this.status.textContent ?? '',
      busy: this.busy,
      pubkey: this.identity.pubkey,
      nick: this.identity.nick,
      sentToday: this.identity.sentToday(Math.floor(Date.now() / 1000)),
      lastEventId: this.sender.lastEvent?.id ?? '',
      credits: this.credits?.length ?? -1,
    };
  }
}
