/**
 * Un seul message court au centre de la vue. Un message moins important que celui affiché est abandonné, jamais mis en
 * attente ; à importance égale, le plus récent remplace l'autre. Sans DOM ni allocation : lu à chaque image par `Hud`.
 */

/** Importance d'un message, de l'anecdote à ce qui change la conduite. */
export const MSG = {
  /** Déjà visible ailleurs (flammes, jauge, « BOOST » sous la vitesse) ou nouvelle d'un autre pilote. */
  trivia: 0,
  /** Résultat d'une action du joueur : figure, pouvoir, péage. */
  normal: 1,
  /** Tour, bouclier, objet refusé, chute. */
  important: 2,
  /** Départ, dernier tour, coup reçu, Coup d'État, arrivée. */
  vital: 3,
} as const;
export type MessageLevel = (typeof MSG)[keyof typeof MSG];

/** Messages « compacts » : calme (s) exigé au centre avant une anecdote. */
export const TRIVIA_CALM = 2.5;

export class MessageGate {
  private level: MessageLevel = MSG.trivia;
  private left = 0;
  private calm = 0;

  reset(): void {
    this.level = MSG.trivia;
    this.left = this.calm = 0;
  }

  /** Aucun message court à l'écran. */
  get free(): boolean {
    return this.left <= 0;
  }

  /** Importance du message affiché (`trivia` si aucun). */
  get current(): MessageLevel {
    return this.left > 0 ? this.level : MSG.trivia;
  }

  /**
   * Demande la place pour `time` secondes. `floor` : importance d'une alerte affichée hors du message court (cage, sens
   * inverse, coup reçu). `calm` : silence exigé après cette annonce avant une anecdote. Faux = message abandonné.
   */
  offer(level: MessageLevel, time: number, floor: MessageLevel = MSG.trivia, calm = 0): boolean {
    if (level < this.current || level < floor) return false;
    if (level === MSG.trivia && this.calm > 0) return false;
    this.level = level;
    this.left = time;
    this.calm = time + calm;
    return true;
  }

  update(dt: number): void {
    if (this.left > 0) this.left -= dt;
    if (this.calm > 0) this.calm -= dt;
  }
}
