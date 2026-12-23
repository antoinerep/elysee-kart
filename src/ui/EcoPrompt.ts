/**
 * Proposition d'économie de batterie : appareil débranché et batterie basse, quand le navigateur donne l'information
 * (Chrome, Android ; ni Safari ni Firefox). Jamais imposée, jamais pendant une course, une seule fois par visite.
 */
export interface BatteryLike {
  readonly charging: boolean;
  readonly level: number;
  addEventListener(type: string, fn: () => void): void;
}
/** Niveau de batterie à partir duquel l'économie est proposée. */
export const ECO_PROMPT_LEVEL = 0.3;

export function shouldOfferEco(b: Pick<BatteryLike, 'charging' | 'level'>, eco: boolean, answered: boolean): boolean {
  return !b.charging && b.level <= ECO_PROMPT_LEVEL && !eco && !answered;
}

export interface EcoPromptHost {
  readonly eco: boolean;
  /** Vrai hors course : le bandeau peut s'afficher. */
  calm(): boolean;
  enable(): void;
}

export class EcoPrompt {
  private answered = false;
  private battery: BatteryLike | null = null;
  readonly el: HTMLElement;
  private readonly text: HTMLElement;

  constructor(root: HTMLElement, private readonly host: EcoPromptHost) {
    this.el = document.createElement('div');
    this.el.className = 'eco-prompt hidden';
    this.el.setAttribute('role', 'status');
    this.text = document.createElement('span');
    this.el.append(this.text, this.button('Activer', 'eco-yes', true), this.button('Non merci', 'eco-no', false));
    root.appendChild(this.el);
    const get = (navigator as Navigator & { getBattery?: () => Promise<BatteryLike> }).getBattery;
    if (typeof get === 'function') void get.call(navigator).then((b) => this.bind(b), () => undefined);
  }

  bind(b: BatteryLike): void {
    this.battery = b;
    b.addEventListener('levelchange', () => this.refresh());
    b.addEventListener('chargingchange', () => this.refresh());
    this.refresh();
  }

  /** À appeler quand l'écran change (menus ↔ course). */
  refresh(): void {
    const b = this.battery;
    const show = b !== null && this.host.calm() && shouldOfferEco(b, this.host.eco, this.answered);
    if (show && b) this.text.textContent = `Batterie à ${Math.round(b.level * 100)} % : passer en économie de batterie ? (30 images/s, qualité basse)`;
    this.el.classList.toggle('hidden', !show);
  }

  private button(label: string, cls: string, yes: boolean): HTMLElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = label;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      this.answered = true;
      if (yes) this.host.enable();
      this.refresh();
    });
    return b;
  }
}
