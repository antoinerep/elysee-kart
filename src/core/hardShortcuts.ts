/**
 * Raccourcis fous (DESIGN §7.0.2) : qui est dans un couloir, qui rate, où il revient. Créé par le RaceManager quand le
 * circuit en a et qu'ils sont ouverts. Le Kart joue l'enlisement, la chute et la dépose ; ce module décide.
 * Les portes franchies pendant un essai raté sont rendues : seul un passage réussi compte. Aucune allocation par pas,
 * hors événements.
 */
import type { CorridorSpot, GameEvent, HardShortcut, RacerState, TrackData } from './types';
import type { Kart } from '../physics/Kart';
import * as T from '../physics/tuning';

export interface HardHost {
  readonly track: TrackData;
  readonly racers: readonly RacerState[];
  readonly karts: readonly Kart[];
  emit(e: GameEvent): void;
}

interface Run {
  /** Couloir en cours ; null hors de tout couloir. */
  hs: HardShortcut | null;
  /** Porte attendue à l'entrée, rendue après un raté. */
  gate: number;
  /** Dernière abscisse vue dans le couloir (m). */
  u: number;
  /** Temps passé dans le couloir, puis hors de la ligne (s). */
  time: number;
  off: number;
  /** Temps d'enlisement restant (s) ; −1 = pas raté. */
  mired: number;
  /** Raté déjà annoncé et compté. */
  failed: boolean;
  /** Retour en cours. */
  away: boolean;
}

export class HardShortcutDirector {
  readonly runs: readonly Run[];
  /** Essais, réussites et ratés par concurrent (tests, bots). */
  readonly tries: number[];
  readonly wins: number[];
  readonly fails: number[];
  private readonly host: HardHost;
  private readonly list: readonly HardShortcut[];
  private readonly spot: CorridorSpot = { u: 0, v: 0 };

  constructor(host: HardHost) {
    this.host = host;
    this.list = host.track.hardShortcuts ?? [];
    this.runs = host.racers.map(() => ({ hs: null, gate: 0, u: 0, time: 0, off: 0, mired: -1, failed: false, away: false }));
    this.tries = host.racers.map(() => 0);
    this.wins = host.racers.map(() => 0);
    this.fails = host.racers.map(() => 0);
  }

  /** « Se replacer » dans un couloir : raté, retour avant l'entrée. Faux = replacement ordinaire. */
  request(id: number): boolean {
    const k = this.host.karts[id];
    const run = this.runs[id];
    if (!k || !run?.hs || k.returning) return false;
    if (k.cageTime <= 0) this.sendBack(id, k, run.hs, true, T.HARD_TRAP_RETURN);
    return true;
  }

  /** Fusion : le kart `i` revient avec `lead`, dans une autre file. */
  follow(i: number, lead: number): void {
    const run = this.runs[i];
    const hs = this.runs[lead].hs ?? run.hs;
    if (!hs) return;
    if (!run.hs) this.enter(i, hs, 0);
    this.sendBack(i, this.host.karts[i], hs, true, this.host.karts[lead].respawnTime);
  }

  /** Après la physique des karts, avant les chocs. */
  step(dt: number): void {
    const { karts } = this.host;
    for (let i = 0; i < karts.length; i++) {
      const k = karts[i];
      const run = this.runs[i];
      if (k.towedBy) {
        run.hs = null;
        k.hardReturnT = -1;
        continue;
      }
      if (run.hs) this.stepRun(i, k, run, run.hs, dt);
      else if (!k.returning && k.respawnTime <= 0) {
        for (const hs of this.list)
          if (hs.locate(k.position.x, k.position.z, this.spot)) {
            this.enter(i, hs, this.spot.u);
            break;
          }
      }
    }
  }

  private enter(i: number, hs: HardShortcut, u: number): void {
    const run = this.runs[i];
    run.hs = hs;
    run.gate = this.host.racers[i].nextCheckpoint;
    run.u = u;
    run.time = run.off = 0;
    run.mired = -1;
    run.away = run.failed = false;
    this.host.karts[i].hardReturnT = hs.returnT;
  }

  private leave(k: Kart, run: Run): void {
    run.hs = null;
    k.hardReturnT = -1;
    k.mire = 1;
  }

  /** Portes prises pendant l'essai : rendues (jamais une porte de plus qu'à l'entrée). */
  private giveBack(i: number, run: Run): void {
    const r = this.host.racers[i];
    if (!r.finished) r.nextCheckpoint = run.gate;
  }

  private stepRun(i: number, k: Kart, run: Run, hs: HardShortcut, dt: number): void {
    if (k.returning) {
      if (!run.away) this.noteFail(i, run, hs); // replacement décidé par le Kart lui-même
      return;
    }
    if (run.away) {
      this.giveBack(i, run);
      this.leave(k, run);
      return;
    }
    if (k.cageTime > 0) return;
    const inside = hs.locate(k.position.x, k.position.z, this.spot);
    if (inside) {
      if (run.time === 0) this.tries[i]++;
      run.u = this.spot.u;
      run.time += dt;
    }
    if (run.mired >= 0) {
      run.mired -= dt;
      const back = !inside && run.u < hs.length / 2;
      if (back) {
        // Ressorti par l'entrée : il repart de lui-même.
        this.giveBack(i, run);
        this.leave(k, run);
      } else if (T.HARD_TRAP_THROUGH) {
        if (!inside) this.leave(k, run);
        else if (Math.abs(this.spot.v) <= T.HARD_LINE_HALF || this.spot.u > hs.failTo) k.mire = 1;
        else k.mire = T.HARD_TRAP_SPEED;
      } else if (run.mired <= 0) this.sendBack(i, k, hs, true, T.HARD_TRAP_RETURN);
      return;
    }
    if (!inside) {
      if (run.u > hs.length / 2) {
        this.wins[i]++;
        this.host.emit({ type: 'hard', racerId: i, hard: 'ok' });
      } else this.giveBack(i, run);
      this.leave(k, run);
      return;
    }
    if (run.time > T.HARD_MAX_TIME + hs.length / T.HARD_SLOWEST) {
      this.sendBack(i, k, hs, true, T.HARD_TRAP_RETURN);
      return;
    }
    const { u, v } = this.spot;
    if (u < hs.failFrom || u > hs.failTo) {
      run.off = 0;
      return;
    }
    if (hs.kind === 'hole') {
      const edge = this.host.track.project(k.position).point.y;
      if (k.position.y < edge - T.FALL_COMMIT_DEPTH) {
        this.sendBack(i, k, hs, false, T.HARD_HOLE_TIME);
        k.fallFloorY = edge - T.HARD_HOLE_DEPTH;
      }
    } else if (k.starTime > 0 || Math.abs(v) <= T.HARD_LINE_HALF) {
      if (k.grounded) run.off = 0;
    } else if (k.grounded) {
      run.off += dt;
      if (run.off > T.HARD_TRAP_GRACE) {
        k.startMire(T.HARD_TRAP_SPEED);
        run.mired = T.HARD_TRAP_TIME;
        this.announce(i, run, hs);
      }
    }
  }

  private noteFail(i: number, run: Run, hs: HardShortcut): void {
    run.away = true;
    this.announce(i, run, hs);
  }

  private announce(i: number, run: Run, hs: HardShortcut): void {
    if (run.failed) return;
    run.failed = true;
    this.fails[i]++;
    this.host.emit({ type: 'hard', racerId: i, hard: hs.kind });
  }

  private sendBack(i: number, k: Kart, hs: HardShortcut, held: boolean, time: number): void {
    k.beginReturn(held);
    k.setReturn(time, hs.returnT, ((i % 3) - 1) * T.HARD_RETURN_LANE);
    this.noteFail(i, this.runs[i], hs);
  }
}
