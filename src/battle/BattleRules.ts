/**
 * Règles du mode Bataille « Débat télévisé » (branchées dans RaceManager via `RaceOptions.rules`).
 *
 * - Chaque kart a BATTLE_BALLOONS ballons « points de sondage ».
 * - Touché par un objet / une signature (GameEvent `hit`, sauf boost coupé) ou culbuté (Kart.hitCount) → −1 ballon,
 *   puis BATTLE_INVULN_TIME s d'invulnérabilité (un coup = un ballon).
 * - 0 ballon → éliminé : inputs neutralisés, objet perdu, kart grisé (rendu), caméra spectateur (Game).
 * - Manche de BATTLE_ROUND_TIME s : dernier survivant, ou plus de ballons au gong ; égalité → mort subite
 *   (les ex æquo repartent à 1 ballon, les autres sont éliminés), BATTLE_SUDDEN_DEATH_TIME s max,
 *   puis départage aux arguments marqués (coups portés), aux coups encaissés, puis à l'id.
 * Logique pure (aucun rendu) : testable en Node.
 */
import type { GameEvent, KartInput } from '../core/types';
import type { RaceManager, RaceRules } from '../core/RaceManager';
import * as B from './battleTuning';

export type BattlePhase = 'main' | 'suddenDeath' | 'over';

export interface BattlerState {
  balloons: number;
  eliminated: boolean;
  /** raceTime de l'élimination (−1 si en jeu). */
  eliminatedAt: number;
  /** Arguments marqués : ballons crevés chez les autres. */
  hitsDealt: number;
  hitsTaken: number;
  invuln: number;
  lastHitCount: number;
}

export type BattleAnnouncementKind = 'pop' | 'eliminated' | 'suddenDeath' | 'winner' | 'timeUp';

export interface BattleAnnouncement {
  kind: BattleAnnouncementKind;
  racerId: number;
  /** Auteur du coup (−1 = inconnu / chute). */
  by: number;
}

const ZERO_INPUT: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false, useSignature: false };

export class BattleRules implements RaceRules {
  readonly id = 'battle';
  readonly state: BattlerState[] = [];
  phase: BattlePhase = 'main';
  /** Vainqueur (id) une fois la manche terminée, sinon −1. */
  winnerId = -1;
  /** raceTime de la fin de manche (−1 sinon). */
  overAt = -1;
  /** Début de la mort subite (raceTime) ; −1 sinon. */
  suddenDeathAt = -1;
  /** Annonces à consommer par le HUD (file bornée). */
  readonly announcements: BattleAnnouncement[] = [];
  private race: RaceManager | null = null;

  get attached(): RaceManager {
    if (!this.race) throw new Error('BattleRules non attachées');
    return this.race;
  }

  attach(race: RaceManager): void {
    this.race = race;
    this.state.length = 0;
    for (let i = 0; i < race.racers.length; i++) {
      this.state.push({
        balloons: B.BATTLE_BALLOONS,
        eliminated: false,
        eliminatedAt: -1,
        hitsDealt: 0,
        hitsTaken: 0,
        invuln: 0,
        lastHitCount: race.karts[i].hitCount,
      });
    }
    this.updateRanks();
  }

  /** Temps restant de la phase courante (s). */
  get timeLeft(): number {
    const race = this.race;
    if (!race) return B.BATTLE_ROUND_TIME;
    const t = race.raceTime;
    if (this.phase === 'main') return Math.max(0, B.BATTLE_ROUND_TIME - Math.max(0, t));
    if (this.phase === 'suddenDeath') return Math.max(0, B.BATTLE_SUDDEN_DEATH_TIME - (t - this.suddenDeathAt));
    return 0;
  }

  get aliveCount(): number {
    let n = 0;
    for (const s of this.state) if (!s.eliminated) n++;
    return n;
  }

  isOut(id: number): boolean {
    return this.state[id]?.eliminated ?? false;
  }

  /** Kart vivant le mieux classé (spectateur) ; `except` exclu si possible. */
  leaderId(except = -1): number {
    const race = this.race;
    if (!race) return 0;
    for (const id of race.order) if (id !== except && !this.state[id].eliminated) return id;
    return race.order[0] ?? 0;
  }

  private announce(kind: BattleAnnouncementKind, racerId: number, by = -1): void {
    if (this.announcements.length < 32) this.announcements.push({ kind, racerId, by });
  }

  /**
   * Retire un ballon à `id` (source `by`, −1 = inconnue). Sans effet si la manche n'est pas en cours, si le kart
   * est éliminé ou invulnérable (sauf `force`). Renvoie true si un ballon a été perdu.
   */
  loseBalloon(id: number, by = -1, force = false): boolean {
    const race = this.race;
    const s = this.state[id];
    if (!race || !s || s.eliminated || this.phase === 'over') return false;
    if (race.phase === 'countdown') return false;
    if (!force && s.invuln > 0) return false;
    s.balloons = Math.max(0, s.balloons - 1);
    s.hitsTaken++;
    s.invuln = B.BATTLE_INVULN_TIME;
    if (by >= 0 && by !== id && this.state[by]) this.state[by].hitsDealt++;
    if (s.balloons === 0) this.eliminate(id, by);
    else this.announce('pop', id, by);
    this.updateRanks();
    return true;
  }

  private eliminate(id: number, by: number): void {
    const race = this.attached;
    const s = this.state[id];
    s.eliminated = true;
    s.balloons = 0;
    s.eliminatedAt = race.raceTime;
    const r = race.racers[id];
    r.item = null;
    r.rouletteTime = 0;
    r.signatureCharge = 0;
    this.announce('eliminated', id, by);
  }

  onEvent(e: GameEvent): void {
    if (e.type !== 'hit' || e.targetId === undefined || e.effect?.kind === 'boostCut') return; // Sobriété : aucun ballon perdu
    this.loseBalloon(e.targetId, e.racerId);
  }

  beforePhysics(): void {
    const race = this.race;
    if (!race) return;
    for (let i = 0; i < this.state.length; i++) {
      if (!this.state[i].eliminated) continue;
      const inp = race.racers[i].input;
      Object.assign(inp, ZERO_INPUT);
      inp.trickDir = undefined;
    }
  }

  step(dt: number): void {
    const race = this.race;
    if (!race) return;
    const racing = race.phase !== 'countdown';
    for (let i = 0; i < this.state.length; i++) {
      const s = this.state[i];
      if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
      // Culbute / glissade sans GameEvent (rare) : compte aussi.
      const hc = race.karts[i].hitCount;
      if (hc !== s.lastHitCount) {
        s.lastHitCount = hc;
        if (racing) this.loseBalloon(i, -1);
      }
      // Sifflet de l'Ordre (« devant » = le long de la boucle) : progression = abscisse sur la boucle.
      race.racers[i].progress = race.karts[i].trackT * race.track.length;
    }
    if (!racing || this.phase === 'over') return;
    this.updateRanks();
    this.checkEnd();
  }

  private checkEnd(): void {
    const race = this.attached;
    const alive = this.aliveCount;
    if (alive <= 1) {
      this.finish(alive === 1 ? this.leaderId() : this.lastStanding());
      return;
    }
    if (this.timeLeft > 0) return;
    if (this.phase === 'main') {
      this.announce('timeUp', -1);
      let best = 0;
      for (const s of this.state) if (!s.eliminated) best = Math.max(best, s.balloons);
      const leaders: number[] = [];
      for (let i = 0; i < this.state.length; i++) if (!this.state[i].eliminated && this.state[i].balloons === best) leaders.push(i);
      if (leaders.length === 1) {
        this.finish(leaders[0]);
        return;
      }
      // Mort subite : les ex æquo repartent à 1 ballon, les autres sont éliminés.
      for (let i = 0; i < this.state.length; i++) {
        const s = this.state[i];
        if (s.eliminated) continue;
        if (leaders.includes(i)) {
          s.balloons = 1;
          s.invuln = 0;
        } else this.eliminate(i, -1);
      }
      this.phase = 'suddenDeath';
      this.suddenDeathAt = race.raceTime;
      this.announce('suddenDeath', -1);
      this.updateRanks();
      return;
    }
    // Mort subite écoulée : départage.
    let best = -1;
    for (let i = 0; i < this.state.length; i++) {
      if (this.state[i].eliminated) continue;
      if (best < 0 || this.tieBreak(i, best) < 0) best = i;
    }
    this.finish(best);
  }

  /** < 0 si a passe devant b (arguments marqués, puis coups encaissés, puis id). */
  private tieBreak(a: number, b: number): number {
    const sa = this.state[a];
    const sb = this.state[b];
    if (sa.hitsDealt !== sb.hitsDealt) return sb.hitsDealt - sa.hitsDealt;
    if (sa.hitsTaken !== sb.hitsTaken) return sa.hitsTaken - sb.hitsTaken;
    return a - b;
  }

  /** Tout le monde éliminé au même pas : le dernier éliminé (puis départage). */
  private lastStanding(): number {
    let best = 0;
    for (let i = 1; i < this.state.length; i++) {
      const a = this.state[i];
      const b = this.state[best];
      if (a.eliminatedAt > b.eliminatedAt || (a.eliminatedAt === b.eliminatedAt && this.tieBreak(i, best) < 0)) best = i;
    }
    return best;
  }

  private finish(winner: number): void {
    const race = this.attached;
    this.phase = 'over';
    this.winnerId = winner;
    this.overAt = race.raceTime;
    this.updateRanks();
    race.ctx.phase = 'finished';
    this.announce('winner', winner);
  }

  /** Comparateur de classement : vainqueur, vivants (ballons, arguments), puis éliminés du plus tardif au plus tôt. */
  private before(a: number, b: number): boolean {
    if (a === this.winnerId) return true;
    if (b === this.winnerId) return false;
    const sa = this.state[a];
    const sb = this.state[b];
    if (sa.eliminated !== sb.eliminated) return !sa.eliminated;
    if (!sa.eliminated && sa.balloons !== sb.balloons) return sa.balloons > sb.balloons;
    if (sa.eliminated && sa.eliminatedAt !== sb.eliminatedAt) return sa.eliminatedAt > sb.eliminatedAt;
    return this.tieBreak(a, b) < 0;
  }

  /** Écrit `race.order` et `racer.rank` (tri par insertion, sans allocation). */
  updateRanks(): void {
    const race = this.race;
    if (!race) return;
    const o = race.order;
    for (let i = 1; i < o.length; i++) {
      const v = o[i];
      let j = i - 1;
      while (j >= 0 && this.before(v, o[j])) {
        o[j + 1] = o[j];
        j--;
      }
      o[j + 1] = v;
    }
    for (let i = 0; i < o.length; i++) race.racers[o[i]].rank = i + 1;
  }
}
