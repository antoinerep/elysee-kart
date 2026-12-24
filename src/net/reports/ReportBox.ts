/**
 * Salon en ligne : « envoyer un bilan technique anonyme ? ». La question reste le temps d'un salon, puis n'est plus posée ;
 * sans réponse, rien ne part. Ensuite une ligne repliable garde le choix et le contenu exact à portée de main.
 */
import { t } from '../../i18n';
import { ChoiceRow } from '../choiceRow';
import { onReportChoice, reportChoice, setReportChoice } from './choice';
import { PARTIES_PER_VERSION, type NetReport } from './model';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  parent.appendChild(e);
  return e;
}

export class ReportBox {
  private readonly ask: HTMLElement;
  private readonly sum: HTMLElement;
  private readonly choice: ChoiceRow;
  private readonly exactTitle: HTMLElement;
  private readonly exact: HTMLElement;
  private readonly details: HTMLDetailsElement;
  /** Question affichée dans ce salon. */
  private asking = false;

  /** `top` : place de la question ; `bottom` : place de la ligne repliable, une fois la réponse donnée. */
  constructor(private readonly top: HTMLElement, private readonly bottom: HTMLElement) {
    this.ask = el('div', 'net-ask', top);
    this.ask.dataset.testid = 'net-ask';
    this.ask.setAttribute('role', 'group');
    const q = el('p', '', this.ask, t('net.rep.ask'));
    q.id = 'net-ask-text';
    this.ask.setAttribute('aria-labelledby', q.id);
    const row = el('div', 'net-ask-row', this.ask);
    for (const [v, text] of [['yes', t('ui.yes')], ['no', t('ui.no')]] as const) {
      const b = el('button', 'net-btn', row, text);
      b.type = 'button';
      b.dataset.testid = `net-ask-${v}`;
      b.addEventListener('click', () => setReportChoice(v));
    }
    this.details = el('details', 'net-diag net-what', top);
    this.details.dataset.testid = 'net-what';
    this.sum = el('summary', '', this.details);
    this.choice = new ChoiceRow(this.details, t('net.rep.choice'), 'net-reports');
    this.choice.setOptions([{ value: 'yes', text: t('ui.yes') }, { value: 'no', text: t('ui.no') }]);
    this.choice.addEventListener('change', () => setReportChoice(this.choice.value === 'yes' ? 'yes' : 'no'));
    el('p', '', this.details, t('net.rep.intro'));
    el('p', '', this.details, t('net.rep.public', { n: PARTIES_PER_VERSION }));
    this.exactTitle = el('p', '', this.details);
    this.exact = el('pre', 'net-diag-log', this.details);
    this.exact.dataset.testid = 'net-what-exact';
    onReportChoice(() => this.refresh());
    this.refresh();
  }

  /** Entrée dans un salon. */
  enter(): void {
    if (this.asking || reportChoice() !== '') return;
    this.asking = true;
    setReportChoice('asked');
  }

  /** Salon quitté : la question a été posée une fois, cela suffit. */
  leave(): void {
    this.asking = false;
    this.refresh();
  }

  show(r: NetReport, example: boolean): void {
    this.exactTitle.textContent = t(example ? 'net.rep.example' : 'net.rep.last');
    this.exact.textContent = JSON.stringify(r, null, 1);
  }

  private refresh(): void {
    const c = reportChoice();
    if (c === 'yes' || c === 'no') this.asking = false;
    const asking = this.asking;
    // La réponse donnée au clavier ou à la manette ne laisse pas le focus sur un bouton disparu.
    if (!asking && this.ask.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.ask.classList.toggle('hidden', !asking);
    this.choice.root.classList.toggle('hidden', asking);
    this.choice.value = asking ? '' : c === 'yes' ? 'yes' : 'no'; // rien de choisi d'avance
    this.sum.textContent = t(asking ? 'net.rep.what' : c === 'yes' ? 'net.rep.on' : 'net.rep.off');
    const place = asking ? this.ask : this.bottom;
    if (this.details.parentElement !== place) place.append(this.details);
    this.top.classList.toggle('hidden', !asking);
  }
}
