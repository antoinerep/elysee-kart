/**
 * Circuit construit d'avance : un seul à la fois, par étapes (`step`), abandonné dès que le choix change. Le Game le
 * demande quand rien ne bouge à l'écran (salon en ligne) ou derrière l'écran de chargement, puis le prend (`take`).
 */

/** Une construction découpée : chaque `yield` est un endroit où l'on peut rendre la main, ou s'arrêter. */
export type Steps<T> = Generator<void, T>;

/** Déroule une construction d'une traite. */
export function runSteps<T>(steps: Steps<T>): T {
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

export class TrackAhead<T> {
  private wanted: string | null = null;
  private steps: Steps<T> | null = null;
  private made: T | null = null;

  /** `drop` : libère un circuit construit pour rien. */
  constructor(
    private readonly build: (id: string) => Steps<T>,
    private readonly drop: (made: T) => void,
  ) {}

  /** Circuit demandé, construit ou en cours. */
  get id(): string | null {
    return this.wanted;
  }

  /** Circuit terminé, pas encore pris (compte comme vivant quand on en libère un autre). */
  get value(): T | null {
    return this.made;
  }

  /** Change de circuit ; le précédent est abandonné, ou libéré s'il était fini. null : plus rien d'avance. */
  want(id: string | null): void {
    if (id === this.wanted) return;
    const old = this.made;
    this.wanted = id;
    this.steps = this.made = null;
    if (old !== null) this.drop(old);
  }

  /** Avance d'une étape. Vrai : plus rien à faire. Un échec est oublié : la demande suivante repart de zéro. */
  step(): boolean {
    if (this.wanted === null || this.made !== null) return true;
    try {
      this.steps ??= this.build(this.wanted);
      const r = this.steps.next();
      if (!r.done) return false;
      this.made = r.value;
      this.steps = null;
      return true;
    } catch (err) {
      this.wanted = this.steps = null;
      throw err;
    }
  }

  /** Le circuit `id`, fini d'une traite s'il était commencé ; null s'il n'était pas demandé (l'autre est abandonné). */
  take(id: string): T | null {
    if (this.wanted !== id) {
      this.want(null);
      return null;
    }
    while (!this.step());
    const { made } = this;
    this.wanted = this.made = null;
    return made;
  }
}
