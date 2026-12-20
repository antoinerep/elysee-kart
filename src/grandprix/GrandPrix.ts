/**
 * État d'un Grand Prix en cours (pur, sérialisable) : coupe, difficulté, humains, les 7 (ou 6) mêmes
 * adversaires pour toutes les courses, index de la prochaine course, général.
 */
import type { Difficulty } from '../core/types';
import { CUPS, getCup, type CupDef, type CupId } from './cups';
import { applyRace, sortStandings, type GpStanding, type RaceFinish } from './scoring';

export const GP_STATE_VERSION = 1;

export interface GpState {
  version: number;
  cupId: CupId;
  difficulty: Difficulty;
  /** Pilotes humains (J1, J2…). */
  humans: string[];
  /** Adversaires (bots), identiques pour toute la coupe. */
  opponents: string[];
  /** Index de la prochaine course à courir (= nombre de courses terminées). */
  raceIndex: number;
  standings: GpStanding[];
  /** Points gagnés à la dernière course (par pilote), pour l'écran « Résultats du scrutin ». */
  lastGain: Record<string, number>;
  startedAt: number;
}

export class GrandPrix {
  constructor(readonly state: GpState) {}

  static create(cupId: CupId, difficulty: Difficulty, humans: string[], opponents: string[], now = Date.now()): GrandPrix {
    const standings: GpStanding[] = [];
    humans.forEach((id, i) => standings.push({ characterId: id, human: i, points: 0, ranks: [], totalTime: 0 }));
    for (const id of opponents) if (!humans.includes(id)) standings.push({ characterId: id, human: -1, points: 0, ranks: [], totalTime: 0 });
    return new GrandPrix({
      version: GP_STATE_VERSION,
      cupId,
      difficulty,
      humans: humans.slice(),
      opponents: opponents.filter((id) => !humans.includes(id)),
      raceIndex: 0,
      standings,
      lastGain: {},
      startedAt: now,
    });
  }

  get cup(): CupDef {
    return getCup(this.state.cupId) ?? CUPS[0];
  }
  get raceCount(): number {
    return this.cup.tracks.length;
  }
  get finished(): boolean {
    return this.state.raceIndex >= this.raceCount;
  }
  /** Circuit de la prochaine course (ou de la dernière si la coupe est finie). */
  get currentTrackId(): string {
    const t = this.cup.tracks;
    return t[Math.min(this.state.raceIndex, t.length - 1)];
  }
  /** Circuit de la course qui vient de se terminer. */
  get lastTrackId(): string {
    const t = this.cup.tracks;
    return t[Math.max(0, Math.min(this.state.raceIndex - 1, t.length - 1))];
  }

  /** Général trié (points, dernière course, temps cumulé). */
  ranking(): GpStanding[] {
    return sortStandings(this.state.standings);
  }

  /** Place au général (1..n) d'un pilote, 0 si inconnu. */
  rankOf(characterId: string): number {
    return this.ranking().findIndex((s) => s.characterId === characterId) + 1;
  }

  /**
   * Bots triés pour la grille de la prochaine course : le leader du général en pole (ordre du général),
   * pour que chaque course démarre sur le rapport de force du scrutin.
   */
  gridOpponents(): string[] {
    const bots = new Set(this.state.opponents);
    return this.ranking()
      .filter((s) => bots.has(s.characterId))
      .map((s) => s.characterId);
  }

  /** Enregistre le résultat de la course courante et passe à la suivante. */
  recordRace(finish: readonly RaceFinish[]): Map<string, number> {
    if (this.finished) return new Map();
    const gained = applyRace(this.state.standings, finish);
    this.state.lastGain = Object.fromEntries(gained);
    this.state.raceIndex++;
    return gained;
  }

  /** Meilleure place finale des humains (1..n). */
  bestHumanRank(): number {
    const r = this.ranking();
    const i = r.findIndex((s) => s.human >= 0);
    return i >= 0 ? i + 1 : r.length;
  }
}

/** Valide un état relu du stockage (forme, coupe connue, cohérence) ; null si invalide. */
export function parseGpState(v: unknown): GpState | null {
  if (!v || typeof v !== 'object') return null;
  const s = v as Record<string, unknown>;
  if (s.version !== GP_STATE_VERSION) return null;
  const cup = typeof s.cupId === 'string' ? getCup(s.cupId) : undefined;
  if (!cup) return null;
  if (typeof s.difficulty !== 'string') return null;
  const strArr = (a: unknown): a is string[] => Array.isArray(a) && a.every((x) => typeof x === 'string' && x.length > 0 && x.length <= 64);
  if (!strArr(s.humans) || s.humans.length < 1 || s.humans.length > 2) return null;
  if (!strArr(s.opponents)) return null;
  if (typeof s.raceIndex !== 'number' || !Number.isInteger(s.raceIndex) || s.raceIndex < 0 || s.raceIndex >= cup.tracks.length) return null;
  if (!Array.isArray(s.standings)) return null;
  const standings: GpStanding[] = [];
  for (const e of s.standings as unknown[]) {
    if (!e || typeof e !== 'object') return null;
    const r = e as Record<string, unknown>;
    if (typeof r.characterId !== 'string' || typeof r.human !== 'number' || typeof r.points !== 'number' || !Number.isFinite(r.points)) return null;
    if (!Array.isArray(r.ranks) || !r.ranks.every((x) => typeof x === 'number')) return null;
    if (r.ranks.length !== s.raceIndex) return null;
    standings.push({
      characterId: r.characterId,
      human: r.human,
      points: r.points,
      ranks: (r.ranks as number[]).slice(),
      totalTime: typeof r.totalTime === 'number' && Number.isFinite(r.totalTime) ? r.totalTime : 0,
    });
  }
  if (standings.length !== s.humans.length + s.opponents.length) return null;
  const lastGain: Record<string, number> = {};
  if (s.lastGain && typeof s.lastGain === 'object') {
    for (const [k, x] of Object.entries(s.lastGain as Record<string, unknown>)) if (typeof x === 'number') lastGain[k] = x;
  }
  return {
    version: GP_STATE_VERSION,
    cupId: cup.id,
    difficulty: s.difficulty as Difficulty,
    humans: s.humans.slice(),
    opponents: s.opponents.slice(),
    raceIndex: s.raceIndex,
    standings,
    lastGain,
    startedAt: typeof s.startedAt === 'number' ? s.startedAt : 0,
  };
}
