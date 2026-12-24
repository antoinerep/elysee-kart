/**
 * Mode Grand Prix (DESIGN §6.1) : Jouer → « Grand Prix » (coupe, difficulté, joueurs) → pilote(s) → 3 ou 6 courses
 * de 3 tours contre les mêmes adversaires → entre deux courses « Résultats du scrutin » → podium 3D + trophée.
 * Sauvegarde (`GpStore`) : meilleur résultat par coupe × difficulté, reprise d'une coupe interrompue.
 *
 * Branché dans `core/Game.ts` (rendu du podium, navigation des écrans, bouton du tableau final).
 * Écran partagé : jusqu'à 2 humains, classement commun.
 */
import './gp.css';
import type { Game } from '../core/Game';
import type { MenuAction } from '../core/Input';
import type { MenuSelection, MenuTrack } from '../ui/Menus';
import type { ResultsChoice } from '../ui/Hud';
import { findCharacter, getCharacter, pickOpponents } from '../data/characters';
import { GP_LAPS, RACE_RACERS } from '../physics/tuning';
import { CupMenu, PodiumOverlay, ScrutinScreen, type CupChoice, type RaceLine } from './GpScreens';
import { GpStore } from './GpStore';
import { getCup } from './cups';
import { GrandPrix } from './GrandPrix';
import { Podium } from './Podium';
import { podiumTitle, votePercents, type RaceFinish } from './scoring';
import { track } from '../analytics';
import { fmtFixed, fmtPercent, ordinal, t } from '../i18n';

export class GrandPrixMode {
  readonly store = new GpStore();
  readonly cupMenu: CupMenu;
  readonly scrutin: ScrutinScreen;
  readonly podiumUi: PodiumOverlay;
  /** Grand Prix en cours (null hors GP). */
  gp: GrandPrix | null = null;
  /** La course courante est une manche du GP. */
  racing = false;
  /** Podium 3D affiché (le Game rend sa scène à la place de la course). */
  podium: Podium | null = null;
  /** Dernier titre du podium (tests). */
  lastTitle = '';

  constructor(
    private readonly game: Game,
    root: HTMLElement,
    private readonly tracks: MenuTrack[],
  ) {
    this.cupMenu = new CupMenu(root, tracks, this.store);
    this.scrutin = new ScrutinScreen(root);
    this.podiumUi = new PodiumOverlay(root);
    this.cupMenu.onBack = () => {
      this.cupMenu.hide();
      this.game.menus.gpPick = null;
      this.game.menus.show('play');
    };
    this.cupMenu.onChoose = (c) => this.pickDrivers(c);
    this.cupMenu.onResume = () => this.resume();
    this.scrutin.onContinue = () => this.afterScrutin();
    this.podiumUi.onDone = () => this.game.toMenu();
  }

  /** Un écran du GP (coupe, scrutin, podium) a le focus. */
  get overlayOpen(): boolean {
    return this.cupMenu.open || this.scrutin.open || this.podiumUi.open;
  }

  /** Navigation clavier / manette vers l'écran GP ouvert. */
  nav(a: MenuAction): void {
    if (this.podiumUi.open) this.podiumUi.nav(a);
    else if (this.scrutin.open) this.scrutin.nav(a);
    else if (this.cupMenu.open) this.cupMenu.nav(a);
  }

  /** Jouer → « Grand Prix ». */
  openMenu(): void {
    this.game.menus.show(null);
    this.cupMenu.show();
  }

  private pickDrivers(c: CupChoice): void {
    this.cupMenu.hide();
    const menus = this.game.menus;
    menus.setPlayers(c.players);
    this.game.prefetchCity(getCup(c.cupId)?.tracks[0] ?? '');
    menus.gpPick = {
      onPick: (sel) => this.startCup(c, sel),
      onBack: () => {
        menus.gpPick = null;
        this.openMenu();
      },
    };
    menus.show('character');
  }

  /** Nouvelle coupe : humains choisis + les mêmes adversaires pour toutes les courses. */
  startCup(c: CupChoice, sel: Pick<MenuSelection, 'characterId' | 'characterId2'>): void {
    this.game.menus.gpPick = null;
    const humans = [sel.characterId];
    if (c.players > 1 && sel.characterId2 && sel.characterId2 !== sel.characterId) humans.push(sel.characterId2);
    const opponents = pickOpponents(humans, RACE_RACERS - humans.length, Math.floor(Math.random() * 1e9)).map((d) => d.id);
    this.gp = GrandPrix.create(c.cupId, c.difficulty, humans, opponents);
    this.store.setResume(this.gp.state);
    this.runRace();
  }

  /** Reprend la coupe interrompue (sauvegardée avant la course non terminée). */
  resume(): boolean {
    const s = this.store.resume;
    if (!s) return false;
    this.cupMenu.hide();
    this.gp = new GrandPrix(JSON.parse(JSON.stringify(s)));
    this.runRace();
    return true;
  }

  /** Lance la prochaine course du GP. */
  private runRace(): void {
    const gp = this.gp;
    if (!gp) return;
    const st = gp.state;
    this.scrutin.hide();
    const wait = this.game.startRace({
      characterId: st.humans[0],
      characterId2: st.humans[1],
      players: st.humans.length,
      difficulty: st.difficulty,
      trackId: gp.currentTrackId,
      laps: GP_LAPS,
      opponentIds: gp.gridOpponents(),
      skipCountdown: false,
      grandPrix: true,
    });
    if (!wait) return this.raceStarted(gp);
    // Ville en cours de téléchargement. Échec : menu du Grand Prix, la coupe s'y reprend.
    void wait.then((ok) => {
      if (this.gp !== gp) return;
      if (ok) this.raceStarted(gp);
      else if (this.game.mode === 'race') this.game.toMenu();
      else if (this.game.gate.open) this.openMenu();
    });
  }

  private raceStarted(gp: GrandPrix): void {
    const st = gp.state;
    this.racing = true;
    const next = gp.cup.tracks[st.raceIndex + 1];
    if (next) this.game.prefetchCity(next);
    const n = gp.raceCount;
    const first = st.raceIndex === 0;
    const info = (h: number): string => {
      const id = st.humans[h];
      const rank = gp.rankOf(id);
      const pts = st.standings.find((s) => s.characterId === id)?.points ?? 0;
      return `${t('gp.info', { i: st.raceIndex + 1, n })}${first ? '' : ` · ${t('gp.general', { rank: ordinal(rank), pts })}`}`;
    };
    this.game.hud.setGpInfo(info(0));
    this.game.hud2.setGpInfo(st.humans.length > 1 ? info(1) : null);
    this.game.hud.setResultsLabels(t('gp.ballot'), t('gp.quit'));
  }

  /** Bouton du tableau final pendant une manche : « Résultats du scrutin » ou « Quitter » (reprise possible). */
  onResultsChoice(c: ResultsChoice): void {
    if (c === 'menu') this.game.toMenu();
    else this.finishRace();
  }

  /** Clôt la manche : points, sauvegarde, écran « Résultats du scrutin ». */
  finishRace(): void {
    const gp = this.gp;
    if (!gp || !this.racing) return;
    const race = this.game.race;
    if (race.phase !== 'finished') race.finalize();
    const finish: RaceFinish[] = race.order.map((i) => ({ characterId: race.racers[i].character.id, time: race.racers[i].finishTime }));
    const city = this.cityOf(gp.currentTrackId);
    const gained = gp.recordRace(finish);
    const lines: RaceLine[] = race.order.map((i, k) => {
      const r = race.racers[i];
      return {
        characterId: r.character.id,
        rank: k + 1,
        time: r.finishTime,
        estimated: race.isEstimated(i),
        gained: gained.get(r.character.id) ?? 0,
        human: gp.state.humans.indexOf(r.character.id),
      };
    });
    const final = gp.finished;
    if (final) {
      this.store.setResume(null);
      const ranking = gp.ranking();
      const rank = gp.bestHumanRank();
      const me = ranking[rank - 1];
      this.store.submit(gp.state.cupId, gp.state.difficulty, { rank, points: me.points, characterId: me.characterId, date: Date.now() });
      track('gp_finish', { cup: gp.state.cupId, difficulty: gp.state.difficulty, position: rank });
    } else this.store.setResume(gp.state);
    this.racing = false;
    const g = this.game;
    g.audio.voice.reset(); // pas de réplique de course par-dessus le scrutin
    g.hud.hideResults();
    g.hud.showRace(false);
    g.hud2.showRace(false);
    g.minimap.setRaceActive(false);
    this.scrutin.show(gp.state, gp.ranking(), lines, city, final);
  }

  private afterScrutin(): void {
    const gp = this.gp;
    this.scrutin.hide();
    if (!gp) return this.game.toMenu();
    if (gp.finished) this.showPodium();
    else this.runRace();
  }

  /** Podium 3D devant le décor de la dernière ville + jingle + titre humoristique. */
  showPodium(): void {
    const gp = this.gp;
    if (!gp) return;
    const g = this.game;
    g.setSoloView();
    const ranking = gp.ranking();
    const top = ranking.slice(0, 3).map((s) => getCharacter(s.characterId));
    this.podium = new Podium(g.track, { top, confetti: gp.cup.confetti });
    const rank = gp.bestHumanRank();
    const gap = ranking.length > 1 ? ranking[0].points - ranking[1].points : ranking[0].points;
    const title = podiumTitle(rank, gap);
    this.lastTitle = title;
    const pct = votePercents(ranking)[rank - 1] ?? 0;
    const who = ranking[rank - 1];
    const name = findCharacter(who.characterId)?.name ?? who.characterId;
    const sub = t('gp.sub', { cup: gp.cup.name, name, rank: ordinal(rank), pts: who.points, pct: fmtPercent(fmtFixed(pct, 1)) });
    this.podiumUi.show(title, sub, ranking, gp.state);
    g.audio.voice.reset();
    g.audio.stopMusic();
    g.audio.jingle(rank === 1 ? 'victory' : rank <= 3 ? 'podium' : 'finish');
    if (rank === 1) g.audio.jingle('podium', { queue: true });
  }

  /**
   * Sortie du GP (menu, autre course, en ligne). Ferme les écrans et le podium. Renvoie true si un GP était
   * à l'écran ou en course (le Game rouvre alors l'écran « Grand Prix » au lieu de l'écran pilote).
   */
  detach(): boolean {
    const was = this.racing || this.scrutin.open || this.podiumUi.open;
    this.racing = false;
    this.scrutin.hide();
    this.podiumUi.hide();
    this.cupMenu.hide();
    if (this.podium) {
      const root = this.game.track.root;
      this.podium.dispose(root);
      this.game.scene.add(root);
      this.podium = null;
    }
    this.gp = null;
    this.game.menus.gpPick = null;
    this.game.hud.setGpInfo(null);
    this.game.hud2.setGpInfo(null);
    this.game.hud.setResultsLabels();
    return was;
  }

  /**
   * Tests / debug : termine la manche en cours tout de suite (humains arrivés aux premières places, dans
   * l'ordre `humanRanks` si fourni ; bots au temps estimé).
   */
  debugFinishRace(): void {
    const race = this.game.race;
    if (!this.racing || race.phase === 'finished') return;
    for (let h = 0; h < race.humanIds.length; h++) {
      const r = race.racers[h];
      if (r.finished) continue;
      r.finished = true;
      r.finishTime = Math.max(0, race.raceTime) + 60 + h;
      r.lap = race.laps + 1;
    }
    race.playerFinishTime = Math.max(0, race.raceTime);
    race.finalize();
  }

  private cityOf(trackId: string): string {
    return this.tracks.find((t) => t.id === trackId)?.city ?? trackId;
  }

  /** État de debug (`__game.gp`). */
  debug(): Record<string, unknown> {
    const gp = this.gp;
    return {
      active: !!gp,
      racing: this.racing,
      cup: gp?.state.cupId ?? null,
      raceIndex: gp?.state.raceIndex ?? -1,
      trackId: gp ? gp.currentTrackId : null,
      standings: gp ? gp.ranking().map((s) => ({ id: s.characterId, points: s.points, human: s.human })) : [],
      opponents: gp?.state.opponents ?? [],
      screens: { cups: this.cupMenu.open, scrutin: this.scrutin.open, podium: this.podiumUi.open },
      percents: this.scrutin.lastPercents,
      podium: !!this.podium,
      title: this.lastTitle,
      resume: this.store.resume,
    };
  }
}
