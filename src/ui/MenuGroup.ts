/**
 * Groupe de boutons navigable (écran titre et ses sous-menus) : une seule sélection pour le clavier, la manette,
 * la souris et le doigt. ←→ suit l'ordre des boutons (en boucle) ; ↑↓ va au bouton voisin à l'écran, quelle que
 * soit la mise en page (colonnes, rangées, téléphone).
 */
import type { MenuAction } from '../core/Input';

interface Entry {
  id: string;
  button: HTMLElement;
  run: () => void;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Poids de l'écart horizontal dans le choix du voisin vertical. */
const SIDE_WEIGHT = 0.4;

/** Voisin de `cur` vers le haut (-1) ou le bas (1) ; au bout, on repart de l'autre côté. */
export function verticalNeighbour(boxes: readonly Box[], cur: number, dir: 1 | -1): number {
  const c = boxes[cur];
  if (!c) return 0;
  const cx = c.x + c.w / 2;
  const cy = c.y + c.h / 2;
  let best = -1;
  let bestScore = Infinity;
  let far = cur;
  let farScore = -Infinity;
  boxes.forEach((b, i) => {
    if (i === cur) return;
    const side = Math.abs(b.x + b.w / 2 - cx) * SIDE_WEIGHT;
    const d = (b.y + b.h / 2 - cy) * dir;
    if (d > Math.min(b.h, c.h) / 2) {
      if (d + side < bestScore) {
        bestScore = d + side;
        best = i;
      }
    } else if (-d > Math.min(b.h, c.h) / 2 && -d - side > farScore) {
      farScore = -d - side;
      far = i;
    }
  });
  return best >= 0 ? best : far;
}

/** Dernière position de la souris : le navigateur renvoie aussi `mousemove` quand seule la page bouge. */
const mouse = { x: NaN, y: NaN, moved: false };
function trackMouse(e: MouseEvent): void {
  mouse.moved = e.screenX !== mouse.x || e.screenY !== mouse.y;
  mouse.x = e.screenX;
  mouse.y = e.screenY;
}

export class MenuGroup {
  private readonly entries: Entry[] = [];
  private current = '';

  constructor(readonly root: HTMLElement) {
    window.addEventListener('mousemove', trackMouse, true); // même fonction : un seul abonnement
    // Entrée / Espace passent par la file d'actions du jeu : sans ceci, le bouton au focus serait aussi cliqué.
    root.addEventListener('keydown', (e) => {
      if (e.code !== 'Enter' && e.code !== 'NumpadEnter' && e.code !== 'Space') return;
      const b = (e.target as HTMLElement | null)?.closest?.('button');
      if (!b) return;
      if (this.entries.some((x) => x.button === b)) e.preventDefault();
      else e.stopPropagation(); // « ← Retour », lien : clic natif seul
    });
  }

  add(id: string, button: HTMLElement, run: () => void): void {
    this.entries.push({ id, button, run });
    button.addEventListener('click', (e) => {
      e.stopPropagation();
      this.select(id);
      run();
    });
    // Souris réellement déplacée : un bouton qui apparaît sous le pointeur immobile ne vole pas la sélection.
    button.addEventListener('mousemove', () => {
      if (mouse.moved && this.current !== id) this.select(id);
    });
    button.addEventListener('pointerdown', () => this.select(id));
    button.addEventListener('focus', () => this.select(id));
    this.current ||= id;
  }

  get selected(): string {
    return this.current;
  }

  button(id: string): HTMLElement | undefined {
    return this.entries.find((e) => e.id === id)?.button;
  }

  select(id: string): void {
    this.current = id;
    for (const e of this.entries) e.button.classList.toggle('selected', e.id === id);
  }

  /** À l'affichage : garde la sélection si elle est visible, sinon la première entrée ; y place le focus. */
  restore(focus = true): void {
    const list = this.visible();
    const e = list.find((x) => x.id === this.current) ?? list[0];
    if (!e) return;
    this.select(e.id);
    if (focus) e.button.focus({ preventScroll: true });
  }

  /** Traite une action ; faux = « retour », laissé à l'écran. */
  nav(a: MenuAction): boolean {
    if (a === 'back') return false;
    const list = this.visible();
    if (list.length === 0) return true;
    const i = list.findIndex((e) => e.id === this.current);
    if (a === 'confirm') {
      (list[i] ?? list[0]).run();
      return true;
    }
    let j = 0;
    if (i < 0) j = 0;
    else if (a === 'left' || a === 'right') j = (i + (a === 'left' ? list.length - 1 : 1)) % list.length;
    else {
      const boxes = list.map((e): Box => {
        const r = e.button.getBoundingClientRect();
        return { x: r.left, y: r.top, w: r.width, h: r.height };
      });
      j = verticalNeighbour(boxes, i, a === 'down' ? 1 : -1);
    }
    this.select(list[j].id);
    list[j].button.focus({ preventScroll: true });
    return true;
  }

  private visible(): Entry[] {
    return this.entries.filter((e) => e.button.getClientRects().length > 0);
  }
}
