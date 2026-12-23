/**
 * Session du mode Bataille « Débat télévisé » (colle entre Game, RaceManager et src/battle) :
 * règles (`rules`, passées au RaceManager), fabrique de bots bataille, ballons 3D, HUD, écrans géants de
 * l'arène, caméra spectateur (kart suivi par chaque joueur local éliminé), écran « Résultats du débat ».
 */
import type * as THREE from 'three';
import type { MenuAction } from '../core/Input';
import type { RaceManager } from '../core/RaceManager';
import type { BotBrainFactory } from '../core/fallbacks';
import { BattleRules } from './BattleRules';
import { createBattleBotFactory } from './battleBot';
import { Balloons } from './Balloons';
import { BattleHud, formatClock, type BattleResultsChoice } from './BattleHud';
import type { ArenaScreen, ArenaTrack } from './arena';
import * as B from './battleTuning';
import { lastNameOf } from '../data/characters';
import { t } from '../i18n';

export interface BattleModeOptions {
  hudRoot: HTMLElement;
  scene: THREE.Scene;
  arena: ArenaTrack;
  /** Éclatement d'un ballon (particules / son). */
  onPop?: (racerId: number, at: THREE.Vector3) => void;
}

/** État exposé à `window.__game.battle` (tests e2e). */
export interface BattleDebug {
  phase: string;
  timeLeft: number;
  balloons: number[];
  eliminated: boolean[];
  hitsDealt: number[];
  winnerId: number;
  winner: string;
  alive: number;
  resultsOpen: boolean;
  follow: number[];
  banners: string[];
  order: number[];
}

function hex(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}

export class BattleMode {
  readonly rules = new BattleRules();
  readonly botFactory: BotBrainFactory;
  readonly hud: BattleHud;
  private readonly opts: BattleModeOptions;
  private race: RaceManager | null = null;
  private balloons: Balloons | null = null;
  private readonly counts: number[] = [];
  /** Kart suivi par la caméra de chaque joueur local (−1 = le sien). */
  readonly spectating: number[] = [-1, -1];
  private humans = 1;
  private screenKey = '';
  private resultsTimer = -1;
  private disposed = false;

  constructor(opts: BattleModeOptions) {
    this.opts = opts;
    const rules = this.rules;
    this.botFactory = createBattleBotFactory(() => rules);
    this.hud = new BattleHud(opts.hudRoot);
  }

  set onResultsChoice(fn: ((c: BattleResultsChoice) => void) | null) {
    this.hud.onResultsChoice = fn;
  }

  /** Branche la manche créée par le Game (après `new RaceManager(..., { rules })`). */
  bind(race: RaceManager, humans: number): void {
    this.race = race;
    this.humans = humans;
    this.balloons?.dispose();
    this.balloons = new Balloons(race.racers.map((r) => r.character));
    this.opts.scene.add(this.balloons.root);
    this.counts.length = 0;
    for (let i = 0; i < race.racers.length; i++) this.counts.push(this.rules.state[i]?.balloons ?? B.BATTLE_BALLOONS);
    this.spectating[0] = this.spectating[1] = -1;
    this.screenKey = '';
    this.resultsTimer = -1;
    this.hud.bind(race, humans);
    this.hud.show(true);
    this.opts.hudRoot.classList.add('battle-mode');
  }

  get resultsOpen(): boolean {
    return this.hud.resultsOpen;
  }

  resultsNav(a: MenuAction): void {
    this.hud.resultsNav(a);
  }

  isOut(id: number): boolean {
    return this.rules.isOut(id);
  }

  /** Id du kart suivi par la caméra du joueur local `p`. */
  followOf(p: number): number {
    const s = this.spectating[p] ?? -1;
    return s >= 0 ? s : p;
  }

  /** Par frame (rendu) : ballons, spectateur, HUD, écrans, tableau final. */
  update(dt: number, time: number, renderPos: readonly THREE.Vector3[], yaws: readonly number[], camera: THREE.Camera): void {
    const race = this.race;
    if (!race || this.disposed) return;
    const rules = this.rules;
    for (let i = 0; i < this.counts.length; i++) this.counts[i] = rules.state[i]?.balloons ?? 0;
    this.balloons?.update(dt, time, this.counts, renderPos, yaws, camera, this.opts.onPop);
    // Caméra spectateur : joueur éliminé → kart vivant le mieux classé (garde sa cible tant qu'elle vit).
    for (let p = 0; p < this.humans && p < 2; p++) {
      if (!rules.isOut(p)) {
        this.spectating[p] = -1;
        continue;
      }
      const cur = this.spectating[p];
      if (cur < 0 || rules.isOut(cur)) this.spectating[p] = rules.leaderId(p);
    }
    this.hud.update(dt, race, rules, this.spectating);
    this.drawScreen(race, rules);
    if (rules.phase === 'over') {
      if (this.resultsTimer < 0) this.resultsTimer = B.BATTLE_RESULTS_DELAY;
      this.resultsTimer -= dt;
      if (this.resultsTimer <= 0 && !this.hud.resultsOpen) this.hud.showResults(race, rules);
    }
  }

  /** Écrans géants : scores en direct (redessinés quand l'affichage change). */
  private drawScreen(race: RaceManager, rules: BattleRules): void {
    const scr: ArenaScreen | null = this.opts.arena.screen;
    if (!scr) return;
    let key = `${formatClock(rules.timeLeft)}|${rules.phase}|`;
    for (const id of race.order) key += `${id}:${rules.state[id].balloons};`;
    if (key === this.screenKey) return;
    this.screenKey = key;
    const g = scr.ctx;
    const W = scr.canvas.width;
    const H = scr.canvas.height;
    g.fillStyle = '#0b1440';
    g.fillRect(0, 0, W, H);
    g.fillStyle = rules.phase === 'suddenDeath' ? '#ffd23f' : '#ef4135';
    g.fillRect(0, 0, W, 64);
    g.fillStyle = rules.phase === 'suddenDeath' ? '#13205c' : '#ffffff';
    g.font = '900 40px system-ui, sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(rules.phase === 'suddenDeath' ? t('battle.sudden') : t('battle.liveBoard'), 24, 34);
    g.textAlign = 'right';
    g.fillText(formatClock(rules.timeLeft), W - 24, 34);
    const rows = Math.ceil(race.order.length / 2);
    const rowH = (H - 80) / Math.max(1, rows);
    for (let i = 0; i < race.order.length; i++) {
      const id = race.order[i];
      const r = race.racers[id];
      const s = rules.state[id];
      const col = i < rows ? 0 : 1;
      const row = i % rows;
      const x = 24 + col * (W / 2);
      const y = 80 + row * rowH + rowH / 2;
      g.globalAlpha = s.eliminated ? 0.35 : 1;
      g.fillStyle = hex(r.character.colors.body);
      g.beginPath();
      g.arc(x + 20, y, 18, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffffff';
      g.textAlign = 'left';
      g.font = '800 34px system-ui, sans-serif';
      g.fillText(`${i + 1}. ${lastNameOf(r.character.name)}`, x + 48, y);
      for (let b = 0; b < B.BATTLE_BALLOONS; b++) {
        g.beginPath();
        g.ellipse(x + W / 2 - 120 + b * 32, y, 12, 15, 0, 0, Math.PI * 2);
        if (b < s.balloons) {
          g.fillStyle = hex(b === 1 ? r.character.colors.accent : r.character.colors.body);
          g.fill();
        }
        g.strokeStyle = '#ffffff';
        g.lineWidth = 2;
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    scr.texture.needsUpdate = true;
  }

  debug(): BattleDebug {
    const rules = this.rules;
    const race = this.race;
    const w = rules.winnerId;
    return {
      phase: rules.phase,
      timeLeft: rules.timeLeft,
      balloons: rules.state.map((s) => s.balloons),
      eliminated: rules.state.map((s) => s.eliminated),
      hitsDealt: rules.state.map((s) => s.hitsDealt),
      winnerId: w,
      winner: w >= 0 && race ? race.racers[w].character.id : '',
      alive: rules.aliveCount,
      resultsOpen: this.hud.resultsOpen,
      follow: [this.followOf(0), this.followOf(1)],
      banners: this.hud.lastBanners.slice(),
      order: race ? race.order.slice() : [],
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.balloons?.dispose();
    this.balloons = null;
    this.hud.dispose();
    this.opts.hudRoot.classList.remove('battle-mode');
    this.race = null;
  }
}
