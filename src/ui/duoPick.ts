/**
 * Choix des pilotes à deux sur un écran : deux curseurs indépendants sur la même grille. Logique seule, sans affichage
 * (`duoScreen.ts` la dessine ; `duoKey` dans `core/keyBindings.ts` dit à qui est chaque touche).
 *
 * Chaque joueur passe par `pick` (il choisit), `camp` (Coalitions, pilote sans camp imposé) puis `ready` (prêt).
 * Un pilote est pris dès que l'autre a quitté `pick`. Une action sans joueur (`who` = -1 : souris, flèches et Entrée de
 * secours, manette en trop) va au premier joueur pas encore prêt.
 */
import type { MenuAction } from '../core/Input';
import type { TeamChoice } from '../core/types';
import { TEAM_CHOICES } from '../core/teams';

export type DuoStage = 'pick' | 'camp' | 'ready';
/** Curseur dans la grille, sur « Aides débutant » ou sur « Au hasard » (sous la grille). */
export type DuoZone = 'grid' | 'aids' | 'random';
export type DuoWho = -1 | 0 | 1;

export interface DuoGrid {
  /** Rangées affichées (indices de pilotes). */
  rows(): readonly (readonly number[])[];
  /** Vrai pilote, débloqué (pris ou non). */
  playable(i: number): boolean;
  /** Peut sortir « Au hasard ». */
  drawable(i: number): boolean;
  /** Carte « + Mon pilote ». */
  isPlus(i: number): boolean;
  /** Coalitions : pilote sans camp imposé. */
  freeCamp(i: number): boolean;
}

export type DuoEvent = 'none' | 'moved' | 'refused' | 'plus' | 'aids' | 'camp' | 'ready' | 'undone' | 'finish' | 'leave';
export interface DuoResult {
  event: DuoEvent;
  player: 0 | 1;
}

export class DuoPick {
  readonly at: [number, number] = [0, 0];
  readonly stage: [DuoStage, DuoStage] = ['pick', 'pick'];
  readonly zone: [DuoZone, DuoZone] = ['grid', 'grid'];
  readonly camp: [TeamChoice, TeamChoice] = ['auto', 'auto'];
  /** Camp déjà touché à la souris : valider le pilote suffit. */
  private readonly campSet: [boolean, boolean] = [false, false];
  /** Joueurs engagés, du plus ancien au plus récent (Échap annule le dernier). */
  private order: (0 | 1)[] = [];

  constructor(
    private readonly grid: DuoGrid,
    /** Joueur qui pilote aux flèches (-1 : aucun) : Entrée, juste à côté, est d'abord pour lui. */
    private readonly arrows: () => DuoWho = () => -1,
    private readonly random: () => number = Math.random,
  ) {}

  /** Les deux joueurs choisissent, curseurs sur `a` et `b` ; les camps affichés sont gardés. */
  restart(a = this.at[0], b = this.at[1]): void {
    this.at[0] = a;
    this.at[1] = b;
    this.order = [];
    for (const p of [0, 1] as const) {
      this.stage[p] = 'pick';
      this.zone[p] = 'grid';
      this.campSet[p] = false;
    }
  }

  get bothReady(): boolean {
    return this.stage[0] === 'ready' && this.stage[1] === 'ready';
  }

  /** Premier joueur pas encore prêt, -1 si les deux le sont. */
  get next(): DuoWho {
    return this.stage[0] !== 'ready' ? 0 : this.stage[1] !== 'ready' ? 1 : -1;
  }

  /** L'autre joueur a pris le pilote `i`. */
  takenFor(p: 0 | 1, i: number): boolean {
    const o = (1 - p) as 0 | 1;
    return this.stage[o] !== 'pick' && this.at[o] === i;
  }

  nav(a: MenuAction, who: DuoWho = -1): DuoResult {
    if (a === 'back') return this.back(who);
    let p = who;
    if (p < 0) {
      const near = a === 'confirm' ? this.arrows() : -1;
      p = near >= 0 && this.stage[near as 0 | 1] !== 'ready' ? near : this.next;
      if (p < 0) return { event: a === 'confirm' ? 'finish' : 'none', player: 0 };
    }
    const player = p as 0 | 1;
    return { event: a === 'confirm' ? this.confirm(player) : this.move(player, a), player };
  }

  /** Échap et « Retour » (`who` = -1) : le dernier choix validé, sinon quitter. Manette : d'abord son propre choix. */
  private back(who: DuoWho): DuoResult {
    const p = who < 0 ? this.order[this.order.length - 1] : this.stage[who as 0 | 1] !== 'pick' ? (who as 0 | 1) : undefined;
    if (p !== undefined) return { event: this.undo(p), player: p };
    // À la manette, on ne quitte pas l'écran sous le nez de l'autre joueur déjà prêt.
    return { event: this.order.length === 0 ? 'leave' : 'none', player: who === 1 ? 1 : 0 };
  }

  undo(p: 0 | 1): DuoEvent {
    this.stage[p] = 'pick';
    this.zone[p] = 'grid';
    this.campSet[p] = false;
    this.order = this.order.filter((x) => x !== p);
    return 'undone';
  }

  private confirm(p: 0 | 1): DuoEvent {
    if (this.stage[p] === 'ready') return this.undo(p); // la même touche annule
    if (this.stage[p] === 'camp') return this.ready(p);
    if (this.zone[p] === 'aids') return 'aids';
    if (this.zone[p] === 'random') return this.draw(p);
    return this.choose(p, this.at[p]);
  }

  /** Le joueur `p` valide le pilote `i`. */
  private choose(p: 0 | 1, i: number): DuoEvent {
    if (this.grid.isPlus(i)) return 'plus';
    if (!this.grid.playable(i) || this.takenFor(p, i)) return 'refused';
    this.at[p] = i;
    this.zone[p] = 'grid';
    this.order.push(p);
    if (this.grid.freeCamp(i) && !this.campSet[p]) {
      this.stage[p] = 'camp';
      return 'camp';
    }
    return this.ready(p);
  }

  private ready(p: 0 | 1): DuoEvent {
    this.stage[p] = 'ready';
    return 'ready';
  }

  private move(p: 0 | 1, a: 'up' | 'down' | 'left' | 'right'): DuoEvent {
    if (this.stage[p] === 'ready') return 'none';
    const side = a === 'left' || a === 'right';
    const step = a === 'left' || a === 'up' ? -1 : 1;
    if (this.stage[p] === 'camp') {
      if (!side) return this.undo(p); // haut ou bas : retour aux pilotes
      const i = TEAM_CHOICES.indexOf(this.camp[p]) + step;
      this.camp[p] = TEAM_CHOICES[Math.max(0, Math.min(TEAM_CHOICES.length - 1, i))];
      return 'moved';
    }
    const rows = this.grid.rows();
    if (rows.length === 0) return 'none';
    const r = Math.max(0, rows.findIndex((row) => row.includes(this.at[p])));
    const col = Math.max(0, rows[r].indexOf(this.at[p]));
    if (this.zone[p] !== 'grid') {
      if (side) this.zone[p] = this.zone[p] === 'aids' ? 'random' : 'aids';
      else {
        const row = rows[a === 'up' ? rows.length - 1 : 0];
        this.zone[p] = 'grid';
        this.at[p] = row[Math.min(col, row.length - 1)];
      }
      return 'moved';
    }
    if (side) {
      const flat = rows.flat();
      const k = Math.max(0, flat.indexOf(this.at[p]));
      this.at[p] = flat[(k + step + flat.length) % flat.length];
      return 'moved';
    }
    const row = rows[r + step];
    if (row) this.at[p] = row[Math.min(col, row.length - 1)];
    else this.zone[p] = 'aids';
    return 'moved';
  }

  /** « Au hasard » : montre un autre pilote libre ; il reste à valider. */
  draw(p: 0 | 1): DuoEvent {
    if (this.stage[p] !== 'pick') return 'none';
    const other = this.at[1 - p];
    const pool = this.grid.rows().flat().filter((i) => i !== this.at[p] && i !== other && this.grid.playable(i) && this.grid.drawable(i));
    if (pool.length === 0) return 'none';
    this.at[p] = pool[Math.floor(this.random() * pool.length)];
    this.zone[p] = 'grid';
    return 'moved';
  }

  // ───────── Souris et doigt ─────────

  /** Survol ou premier appui : curseur du premier joueur pas prêt. Un pilote pris ne l'attire pas. */
  point(i: number): DuoEvent {
    const p = this.next;
    if (p < 0 || this.stage[p as 0 | 1] !== 'pick' || this.takenFor(p as 0 | 1, i)) return 'none';
    this.at[p as 0 | 1] = i;
    this.zone[p as 0 | 1] = 'grid';
    return 'moved';
  }

  /** Clic sur une carte : le premier joueur pas prêt la valide (même s'il choisissait son camp). */
  click(i: number): DuoResult {
    const p = this.next;
    if (p < 0) return { event: 'none', player: 0 };
    const player = p as 0 | 1;
    if (this.stage[player] === 'camp') this.undo(player);
    return { event: this.choose(player, i), player };
  }

  /** Clic sur un camp dans la fiche de `p`. */
  clickCamp(p: 0 | 1, c: TeamChoice): DuoEvent {
    if (this.stage[p] === 'ready') return 'none';
    this.camp[p] = c;
    this.campSet[p] = true;
    return this.stage[p] === 'camp' ? this.ready(p) : 'moved';
  }

  /** Clic sur le bouton « Choisir / Prêt » de la fiche de `p`. */
  clickState(p: 0 | 1): DuoEvent {
    if (this.stage[p] === 'pick') this.zone[p] = 'grid';
    return this.confirm(p);
  }
}
