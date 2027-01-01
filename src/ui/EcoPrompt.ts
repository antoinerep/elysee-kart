/**
 * Économie de batterie, là où le navigateur donne le niveau (Chrome, Android ; ni Safari ni Firefox).
 * - Appareil débranché à 30 % ou moins : proposée à l'écran titre et en pause, une fois par visite.
 * - À 20 % ou moins : activée d'elle-même au départ de la course suivante (`Game.checkBattery`), dite en une phrase
 *   pendant les feux, puis réversible d'un bouton à l'écran titre et en pause.
 * La réponse du joueur est mémorisée et l'emporte ensuite. Jamais de message pendant la conduite.
 */
import { t } from '../i18n';

export interface BatteryLike {
  readonly charging: boolean;
  readonly level: number;
  addEventListener(type: string, fn: () => void): void;
}
/** Niveau de batterie à partir duquel l'économie est proposée. */
export const ECO_PROMPT_LEVEL = 0.3;
/** Niveau à partir duquel elle s'active d'elle-même au départ d'une course. */
export const ECO_AUTO_LEVEL = 0.2;
/** Marge entre le bandeau et le contenu de l'écran (px). */
const ECO_GAP_PX = 8;

export function shouldOfferEco(b: Pick<BatteryLike, 'charging' | 'level'>, eco: boolean, answered: boolean): boolean {
  return !b.charging && b.level <= ECO_PROMPT_LEVEL && !eco && !answered;
}
export function batteryLow(b: Pick<BatteryLike, 'charging' | 'level'> | null): boolean {
  return b !== null && !b.charging && b.level <= ECO_AUTO_LEVEL;
}

export interface EcoPromptHost {
  readonly eco: boolean;
  /** L'économie s'est activée d'elle-même. */
  readonly auto: boolean;
  /** Le joueur a déjà choisi (mémorisé). */
  readonly decided: boolean;
  /** Vrai hors course : le bandeau peut s'afficher. */
  calm(): boolean;
  /** Choix du joueur, à mémoriser. */
  choose(on: boolean): void;
}

export class EcoPrompt {
  private answered = false;
  private battery: BatteryLike | null = null;
  /** Phrase affichée pendant les feux. */
  noting = false;
  readonly el: HTMLElement;
  private readonly text: HTMLElement;
  private readonly yes: HTMLElement;
  private readonly no: HTMLElement;

  constructor(root: HTMLElement, private readonly host: EcoPromptHost) {
    this.el = document.createElement('div');
    this.el.className = 'eco-prompt hidden';
    this.el.setAttribute('role', 'status');
    this.text = document.createElement('span');
    this.yes = this.button('eco-yes', true);
    this.no = this.button('eco-no', false);
    this.el.append(this.text, this.yes, this.no);
    root.appendChild(this.el);
    // Place réservée au titre et en pause (variable CSS `--ek-eco-h`) : le bandeau ne masque aucun bouton.
    // L'observateur suit aussi le masquage par CSS, le redimensionnement et la longueur du texte.
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => this.publishHeight()).observe(this.el);
    const get = (navigator as Navigator & { getBattery?: () => Promise<BatteryLike> }).getBattery;
    if (typeof get === 'function') void get.call(navigator).then((b) => this.bind(b), () => undefined);
  }

  bind(b: BatteryLike): void {
    this.battery = b;
    b.addEventListener('levelchange', () => this.refresh());
    b.addEventListener('chargingchange', () => this.refresh());
    this.refresh();
  }

  /** Batterie presque vide et débranchée. */
  get low(): boolean {
    return batteryLow(this.battery);
  }

  /** Départ d'une course ; `on` : l'économie vient de s'activer. */
  raceStart(on: boolean): void {
    if (on) this.answered = false; // nouvelle situation : le bouton de retour est de nouveau proposé
    this.noting = on;
    this.refresh();
  }

  endNote(): void {
    this.noting = false;
    this.refresh();
  }

  /** À appeler quand l'écran change (menus ↔ course). */
  refresh(): void {
    const b = this.battery;
    const { eco, auto, decided } = this.host;
    const ask = b !== null && this.host.calm() && (auto ? !this.answered : shouldOfferEco(b, eco, this.answered || decided));
    const note = this.noting && !ask;
    if (b && (ask || note)) {
      this.text.textContent = t(note ? 'eco.note' : auto ? 'eco.auto' : 'eco.ask', { n: Math.round(b.level * 100) });
      this.yes.textContent = t(auto ? 'eco.keep' : 'eco.yes');
      this.no.textContent = t(auto ? 'eco.off' : 'eco.no');
    }
    this.el.classList.toggle('note', note);
    this.el.classList.toggle('hidden', !ask && !note);
  }

  /** `--ek-eco-h` (sur <html>) = hauteur occupée par le bandeau à boutons, 0 s'il est masqué ou réduit à sa phrase. */
  private publishHeight(): void {
    const h = this.el.classList.contains('note') ? 0 : this.el.getBoundingClientRect().height;
    document.documentElement.style.setProperty('--ek-eco-h', `${h > 0 ? Math.ceil(h) + ECO_GAP_PX : 0}px`);
  }

  private button(cls: string, yes: boolean): HTMLElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      this.answered = true;
      // « Garder » laisse l'économie automatique : elle s'arrêtera une fois l'appareil rebranché.
      if (!yes || !this.host.auto) this.host.choose(yes);
      this.refresh();
    });
    return b;
  }
}
