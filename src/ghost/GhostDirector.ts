/**
 * Pont Game ↔ fantômes (le Game n'a que quelques crochets) :
 * - stockage des fantômes, réglage « fantôme du record » en course solo (désactivé par défaut) ;
 * - au lancement : objets du contre-la-montre (boosts), contrôleur `TimeTrial` (enregistrement / lecture) ;
 * - après chaque pas / à chaque frame / à l'arrivée ; lien de partage.
 */
import type * as THREE from 'three';
import type { RaceManager } from '../core/RaceManager';
import type { Difficulty } from '../core/types';
import type { ItemSystemFactory } from '../core/fallbacks';
import type { Hud } from '../ui/Hud';
import { TT_BOOSTS } from '../physics/tuning';
import { formatGhostTime, type GhostData } from './GhostData';
import { GhostStore } from './GhostStore';
import { TimeTrial, type GhostChoice, type TimeTrialFinish } from './TimeTrial';
import { createTimeTrialItems, type TimeTrialItemsApi } from './TimeTrialItems';
import { makeGhostLink, type GhostLinkResult } from './share';

/** Catégorie des records du contre-la-montre (src/records), distincte des difficultés de course. */
export const TT_RECORD_CATEGORY = 'tt';
/** Difficulté physique du contre-la-montre. */
export const TT_DIFFICULTY: Difficulty = '150cc';
export const RECORD_GHOST_SETTING_KEY = 'elysee-kart.recordGhost';

/** Options d'un contre-la-montre (`StartRaceOptions.timeTrial`). */
export interface TimeTrialStart {
  /** Fantôme local affronté (défaut : meilleur tour). Ignoré si `friendGhost`. */
  ghost?: GhostChoice;
  /** Fantôme reçu par lien (« Fantôme d'un ami »). */
  friendGhost?: GhostData | null;
}

function loadSetting(): boolean {
  try {
    return localStorage.getItem(RECORD_GHOST_SETTING_KEY) === '1';
  } catch {
    return false;
  }
}

export class GhostDirector {
  readonly store = new GhostStore();
  current: TimeTrial | null = null;
  /** Options du contre-la-montre en cours (null = course normale) — reprises par « Recommencer ». */
  ttStart: TimeTrialStart | null = null;
  items: TimeTrialItemsApi | null = null;
  private hud: Hud | null = null;
  private boostsShown = -1;
  /** Réglage : fantôme du record en course solo normale. */
  private recordGhost = loadSetting();
  /** Résultat de la dernière arrivée en contre-la-montre. */
  lastFinish: TimeTrialFinish | null = null;

  get recordGhostInRace(): boolean {
    return this.recordGhost;
  }
  set recordGhostInRace(v: boolean) {
    this.recordGhost = v;
    try {
      localStorage.setItem(RECORD_GHOST_SETTING_KEY, v ? '1' : '0');
    } catch {
      /* ignore */
    }
  }

  get timeTrial(): boolean {
    return this.ttStart !== null;
  }

  /** Fabrique d'objets du contre-la-montre (mémorise l'instance pour lire les boosts restants). */
  itemFactory(): ItemSystemFactory {
    const make = createTimeTrialItems(TT_BOOSTS);
    return (ctx) => (this.items = make(ctx));
  }

  /** Fin de la course courante (reconstruction, menu). */
  end(): void {
    this.current?.dispose();
    this.current = null;
    this.ttStart = null;
    this.items = null;
    this.hud?.setTimeTrial(null);
    this.hud = null;
  }

  /**
   * Après construction d'une course. `tt` non null → contre-la-montre ; sinon, course solo avec le réglage
   * « fantôme du record » actif → lecture du meilleur tour du contre-la-montre de ce circuit.
   */
  begin(scene: THREE.Scene, race: RaceManager, trackId: string, tt: TimeTrialStart | null, soloLocal: boolean, hud: Hud): void {
    this.current?.dispose();
    this.current = null;
    this.ttStart = tt;
    this.hud = hud;
    this.boostsShown = -1;
    this.lastFinish = null;
    const characterId = race.player.character.id;
    if (tt) {
      const friend = tt.friendGhost && tt.friendGhost.trackId === trackId ? tt.friendGhost : null;
      const choice = tt.ghost ?? 'lap';
      const ghost = friend ?? (choice === 'none' ? null : this.store.get(trackId, choice, race.laps));
      this.current = new TimeTrial(scene, { mode: 'timeTrial', trackId, characterId, laps: race.laps, ghost, friend: !!friend });
      this.current.onSplit = (d) => hud.showSplit(d);
      hud.setTimeTrial({ boosts: this.items?.boostsLeft(0) ?? 0, ghost: this.current.label });
    } else {
      hud.setTimeTrial(null);
      if (soloLocal && !race.demo && this.recordGhost) {
        const ghost = this.store.get(trackId, 'lap');
        if (ghost) this.current = new TimeTrial(scene, { mode: 'replay', trackId, characterId, laps: race.laps, ghost });
      }
    }
  }

  afterStep(race: RaceManager, dt: number): void {
    this.current?.afterStep(race, dt);
  }

  render(race: RaceManager, alpha: number, dt: number): void {
    this.current?.render(race, alpha, dt);
    const it = this.items;
    if (it && this.hud) {
      const b = it.boostsLeft(0);
      if (b !== this.boostsShown) {
        this.boostsShown = b;
        this.hud.setTtBoosts(b);
      }
    }
  }

  /** Arrivée du joueur 0 en contre-la-montre : enregistre les fantômes ; renvoie le HTML du tableau final. */
  onPlayerFinish(race: RaceManager): string {
    const tt = this.current;
    if (!tt || !this.ttStart) return '';
    const f = tt.finish(race, this.store);
    this.lastFinish = f;
    if (!f) return '<div class="tt-final">Temps non enregistré (pilote automatique).</div>';
    const saved = (f.lap?.saved ?? false) || (f.race?.saved ?? false);
    const lines: string[] = [];
    lines.push(`<div class="tt-final" style="font-size:18px">Temps : <b>${formatGhostTime(f.total)}</b> · meilleur tour <b>${formatGhostTime(f.bestLap)}</b></div>`);
    const prevRace = f.race?.previous ?? null;
    const prevLap = f.lap?.previous ?? null;
    if (prevRace !== null || prevLap !== null)
      lines.push(`<div style="opacity:.8">Fantômes précédents : course ${prevRace !== null ? formatGhostTime(prevRace) : '—'} · tour ${prevLap !== null ? formatGhostTime(prevLap) : '—'}</div>`);
    if (saved) {
      const what = f.lap?.saved && f.race?.saved ? 'tour + course' : f.lap?.saved ? 'meilleur tour' : 'course';
      lines.push(`<div class="tt-new-ghost" style="color:#7fc8ff;font-weight:900">Nouveau fantôme enregistré (${what}) !</div>`);
      if (f.lap?.saved && !f.lap.persisted && !(f.race?.persisted ?? true)) lines.push('<div style="opacity:.7">(stockage plein : gardé pour cette session)</div>');
    }
    lines.push('<button class="menu-btn ghost-share" type="button" style="margin-top:6px;font-size:15px">Copier le lien du fantôme</button>');
    return lines.join('');
  }

  /** Fantôme à partager : meilleur tour de la dernière course, sinon celui stocké pour ce circuit. */
  shareGhost(trackId: string): GhostData | null {
    return this.current?.lastLapGhost ?? this.store.get(trackId, 'lap');
  }

  /** Lien de partage du meilleur tour (null si aucun fantôme). */
  async shareLink(trackId: string, base: string): Promise<GhostLinkResult | null> {
    const g = this.shareGhost(trackId);
    return g ? makeGhostLink(g, base) : null;
  }
}
