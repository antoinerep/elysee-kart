/**
 * Bandeau de chaîne d'info satirique « ÉLYSÉE INFO 24/24 » (fictive, sans marque ni logo réel) qui commente
 * la course en direct, en bas de l'écran.
 *
 * - `NewsDesk` (sans DOM, testé en unitaire) : transforme les `GameEvent` et l'état de course (scruté à 10 Hz)
 *   en dépêches (`src/data/newsLines.ts`), file à priorité de 8 places, anti-répétition, délais par type.
 * - `NewsTicker` (DOM) : pastille « EN DIRECT », horloge de course, texte défilant animé par la Web
 *   Animations API (transform seul → compositeur, pas de reflow). Une écriture DOM (`textContent`) par
 *   dépêche, l'horloge au plus une fois par seconde, rien par frame sinon.
 * - Masquable (touche B, réglage persisté en localStorage), masqué en écran partagé et sur écran étroit (CSS).
 * - Debug : `__game.game.hud.news` (`wire` rédigées, `history` affichées, `current`, `visible`).
 */
import { setText } from './dom';
import type { GameEvent } from '../core/types';
import { COIN_MAX } from '../physics/tuning';
import {
  GUEST_IDS,
  NEWS_AVOID,
  NEWS_LINES,
  NEWS_PRIORITY,
  SIGNATURE_LINES,
  SIG_NAME_HIDDEN,
  SHORT_NAMES,
  cityPlace,
  fillNews,
  newsTrackKey,
  shortName,
  zoneAt,
  type NewsKind,
  type NewsVars,
} from '../data/newsLines';
import { shortcutName } from '../i18n/names';
import { fmtFixed, langContent, ordinal, t } from '../i18n';
import './newsTicker.css';

/* ------------------------------------------------------------------ Réglages du bandeau (présentation) */
/** Période de scrutation de l'état de course (s). */
const POLL_PERIOD = 0.1;
/** Pas de dépêche de classement pendant les premières secondes (cohue du départ). */
const RANK_QUIET_TIME = 4;
/** Délai minimal entre deux dépêches d'un même type (s). */
const KIND_COOLDOWN: Partial<Record<NewsKind, number>> = {
  overtake: 3,
  leader: 3,
  hit: 3,
  signature: 2.5,
  fallTrick: 4,
  fallOut: 4,
  coins: 6,
  shortcut: 6,
  poll: 10,
};
/** Une même paire qui s'échange une place dans ce délai n'est pas recommentée (s). */
const PAIR_COOLDOWN = 8;
/** Un pilote au plafond de pièces n'est recommenté qu'après ce délai (s). */
const COIN_NEWS_COOLDOWN = 25;
/** Sondages : premier à t = POLL_FIRST, puis toutes les POLL_EVERY ± POLL_JITTER s. */
const POLL_FIRST = 12;
const POLL_EVERY = 24;
const POLL_JITTER = 5;
/** Dépêche périmée (non affichée) au-delà de cet âge, sauf résultats (s). */
const NEWS_MAX_AGE = 14;
const QUEUE_SIZE = 8;
const HISTORY_SIZE = 24;
/** Défilement : vitesse (px/s) et largeur estimée d'un caractère (px) pour la durée. */
const SCROLL_SPEED = 120;
const CHAR_WIDTH = 8.6;
/** Bandeau vide depuis ce délai → brève de remplissage (s). */
const FILLER_AFTER = 5;
const STORAGE_KEY = 'elysee-kart.newsTicker.v1';

/** Vue minimale de la course lue par le bandeau (implémentée par `RaceManager`). */
export interface NewsRaceView {
  readonly racers: readonly {
    readonly id: number;
    readonly isPlayer: boolean;
    readonly character: { readonly id: string; readonly name: string; readonly signature: { readonly name: string; readonly id?: string } };
    readonly rank: number;
    readonly lap: number;
    readonly finished: boolean;
    readonly finishTime: number;
  }[];
  readonly karts: readonly { readonly trickFailCount: number; readonly respawnCount: number; readonly trackT: number; readonly lateral: number }[];
  readonly raceTime: number;
  readonly phase: string;
  readonly laps: number;
  readonly humanIds: readonly number[];
  readonly track: { readonly name: string; readonly roadHalfWidth: number; readonly shortcuts?: readonly { name: string; entryT: number; exitT: number }[] };
  lastLapOf(id: number): number;
}

export interface NewsItem {
  kind: NewsKind;
  text: string;
  priority: number;
  /** Instant (horloge du bureau, s) de création. */
  at: number;
}

interface Slot {
  used: boolean;
  kind: NewsKind;
  text: string;
  priority: number;
  at: number;
}

/** Textes de la langue affichée (français : `src/data/newsLines.ts`). */
const LINES = langContent()?.newsLines ?? NEWS_LINES;
const SIG_LINES = langContent()?.signatureLines ?? SIGNATURE_LINES;

const ORD = (n: number): string => (n === 1 ? t('news.first') : t('news.place', { ord: ordinal(n) }));

function inArc(t: number, a: number, b: number): boolean {
  return a <= b ? t >= a && t <= b : t >= a || t <= b;
}

/** Bureau de rédaction : génère et ordonne les dépêches (aucun accès au DOM). */
export class NewsDesk {
  /** Horloge interne (s), avance avec `update`. */
  time = 0;
  /** Dernières dépêches publiées (debug / tests), la plus récente en dernier. */
  readonly history: string[] = [];
  /** Dernières dépêches rédigées (mises en file, affichées ou non), la plus récente en dernier. */
  readonly wire: string[] = [];
  private race: NewsRaceView | null = null;
  private trackKey = 'inconnu';
  private readonly queue: Slot[] = [];
  private readonly lastIdx = new Map<string, number>();
  private readonly lastAt = new Map<NewsKind, number>();
  private lastText = '';
  private seed = 1;
  private pollAcc = 0;
  private prevRank: number[] = [];
  private lastFail: number[] = [];
  private lastRespawn: number[] = [];
  private inShortcut: number[] = [];
  private lastCoinAt: number[] = [];
  private pollRank: number[] = [];
  private leaderId = -1;
  private pairKey = -1;
  private pairAt = -1e9;
  private bestLap = Infinity;
  private lastLapDone = false;
  private winnerId = -1;
  private resultDone = false;
  private nextPollAt = POLL_FIRST;
  private pollTurn = 0;

  constructor(seed = 0x5eed) {
    for (let i = 0; i < QUEUE_SIZE; i++) this.queue.push({ used: false, kind: 'filler', text: '', priority: 0, at: 0 });
    this.seed = seed >>> 0 || 1;
  }

  /** Nouvelle course : remet tout à zéro (allocations ici seulement). */
  bind(race: NewsRaceView): void {
    this.race = race;
    this.trackKey = newsTrackKey(race.track.name);
    const n = race.racers.length;
    this.prevRank = race.racers.map((r) => r.rank);
    this.lastFail = race.karts.map((k) => k.trickFailCount);
    this.lastRespawn = race.karts.map((k) => k.respawnCount);
    this.inShortcut = new Array<number>(n).fill(-1);
    this.lastCoinAt = new Array<number>(n).fill(-1e9);
    this.pollRank = new Array<number>(n).fill(-1);
    this.leaderId = race.racers.find((r) => r.rank === 1)?.id ?? -1;
    this.pairKey = -1;
    this.bestLap = Infinity;
    this.lastLapDone = false;
    this.winnerId = -1;
    this.resultDone = false;
    this.time = 0;
    this.pollAcc = 0;
    this.nextPollAt = POLL_FIRST;
    this.lastAt.clear();
    for (const s of this.queue) s.used = false;
    this.history.length = 0;
    this.wire.length = 0;
  }

  get bound(): NewsRaceView | null {
    return this.race;
  }

  /** Nombre de dépêches en attente. */
  get pending(): number {
    let c = 0;
    for (const s of this.queue) if (s.used) c++;
    return c;
  }

  /** Aléa déterministe (LCG) : pas de dépendance à Math.random pour les tests. */
  private rand(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  private name(id: number): string {
    const r = this.race?.racers[id];
    return r ? shortName(r.character) : '';
  }

  private zoneOf(id: number): string {
    const k = this.race?.karts[id];
    return k ? zoneAt(this.trackKey, k.trackT) : '';
  }

  private get city(): string {
    return cityPlace(this.trackKey);
  }

  private ready(kind: NewsKind): boolean {
    const cd = KIND_COOLDOWN[kind];
    if (cd === undefined) return true;
    return this.time - (this.lastAt.get(kind) ?? -1e9) >= cd;
  }

  /** Choisit un gabarit en évitant de répéter le précédent du même type, et ceux de `avoid` (`NEWS_AVOID`). */
  private pick(key: string, lines: readonly string[], avoid?: readonly number[]): string {
    const last = this.lastIdx.get(key) ?? -1;
    let i = Math.floor(this.rand() * lines.length);
    if (lines.length > 1 && i === last) i = (i + 1 + Math.floor(this.rand() * (lines.length - 1))) % lines.length;
    if (avoid) while (avoid.includes(i)) i = (i + 1) % lines.length;
    this.lastIdx.set(key, i);
    return lines[i];
  }

  /** Génère le texte d'une dépêche (public pour les tests). */
  compose(kind: NewsKind, v: NewsVars, lines: readonly string[] = LINES[kind], key: string = kind): string {
    let avoid: readonly number[] | undefined;
    if (lines === LINES[kind]) for (const id in NEWS_AVOID) if (v.a === SHORT_NAMES[id] || v.b === SHORT_NAMES[id]) avoid = NEWS_AVOID[id][kind];
    let text = fillNews(this.pick(key, lines, avoid), v);
    if (text === this.lastText && lines.length > 1) text = fillNews(this.pick(key, lines, avoid), v);
    return text;
  }

  /** Ajoute une dépêche à la file (remplace la moins prioritaire si pleine). Renvoie false si refusée. */
  push(kind: NewsKind, v: NewsVars, lines?: readonly string[], key?: string): boolean {
    if (!this.ready(kind)) return false;
    const priority = NEWS_PRIORITY[kind];
    let slot: Slot | null = null;
    for (const s of this.queue)
      if (!s.used) {
        slot = s;
        break;
      }
    if (!slot) {
      for (const s of this.queue) if (!slot || s.priority < slot.priority || (s.priority === slot.priority && s.at < slot.at)) slot = s;
      if (!slot || slot.priority > priority) return false;
    }
    const text = this.compose(kind, v, lines, key);
    if (!text) return false;
    slot.used = true;
    slot.kind = kind;
    slot.text = text;
    slot.priority = priority;
    slot.at = this.time;
    this.lastAt.set(kind, this.time);
    this.wire.push(text);
    if (this.wire.length > HISTORY_SIZE) this.wire.shift();
    return true;
  }

  /** Retire la dépêche la plus prioritaire (la plus ancienne à priorité égale). `filler` : brève si file vide. */
  next(filler = false): NewsItem | null {
    let best: Slot | null = null;
    for (const s of this.queue) {
      if (!s.used) continue;
      if (s.priority < 5 && this.time - s.at > NEWS_MAX_AGE) {
        s.used = false;
        continue;
      }
      if (!best || s.priority > best.priority || (s.priority === best.priority && s.at < best.at)) best = s;
    }
    if (!best) {
      if (!filler || !this.race) return null;
      const lead = this.leaderId >= 0 ? this.leaderId : 0;
      const text = this.compose('filler', { zone: this.zoneOf(lead), city: this.city });
      return this.publish({ kind: 'filler', text, priority: 0, at: this.time });
    }
    best.used = false;
    return this.publish({ kind: best.kind, text: best.text, priority: best.priority, at: best.at });
  }

  private publish(item: NewsItem): NewsItem {
    this.lastText = item.text;
    this.history.push(item.text);
    if (this.history.length > HISTORY_SIZE) this.history.shift();
    return item;
  }

  /* -------------------------------------------------------------- Événements de course */
  onEvent(e: GameEvent): void {
    const race = this.race;
    if (!race) return;
    const r = race.racers[e.racerId];
    switch (e.type) {
      case 'countdown':
        if (e.label === 'GO !') this.push('start', { city: this.city, n: String(race.racers.length) });
        break;
      case 'hit': {
        const target = e.targetId;
        if (target === undefined || target === e.racerId || !r) return;
        const victim = race.racers[target];
        if (!victim) return;
        // Seuls les coups qui concernent la tête de course ou un humain font l'antenne.
        if (!(victim.rank <= 4 || r.rank <= 3 || victim.isPlayer || r.isPlayer)) return;
        const v: NewsVars = { a: this.name(e.racerId), b: this.name(target), zone: this.zoneOf(target) };
        const p = e.power ?? '';
        if (p === 'sig:riner' || r.character.id === 'riner') this.pushAs('hit', 'hitRiner', v);
        else if (p === 'censure') this.pushAs('hit', 'hitCensure', v);
        else if (p === 'tract') this.pushAs('hit', 'hitTract', v);
        else if (p === 'sondageExpress' || p === 'sondageGuide') this.pushAs('hit', 'hitSondage', v);
        else if (p.startsWith('sig:') && !SIG_NAME_HIDDEN.includes(r.character.id)) {
          v.sig = sigTitle(r.character.signature);
          this.pushAs('hit', 'hitSig', v);
        } else this.push('hit', v);
        break;
      }
      case 'signature': {
        if (!r) return;
        const v: NewsVars = { a: this.name(e.racerId), zone: this.zoneOf(e.racerId), sig: sigTitle(r.character.signature) };
        const own = SIG_LINES[r.character.id];
        if (own) this.push('signature', v, own, `sig:${r.character.id}`);
        else if (!SIG_NAME_HIDDEN.includes(r.character.id)) this.push('signature', v);
        break;
      }
      case 'coin': {
        if (!r || (e.count ?? 0) < COIN_MAX) return;
        if (this.time - this.lastCoinAt[e.racerId] < COIN_NEWS_COOLDOWN) return;
        if (this.push('coins', { a: this.name(e.racerId), n: String(e.count), zone: this.zoneOf(e.racerId) })) this.lastCoinAt[e.racerId] = this.time;
        break;
      }
      case 'lap':
      case 'finish': {
        if (!r) return;
        this.checkRecord(e.racerId);
        if (e.type === 'lap') {
          if (!this.lastLapDone && race.laps > 1 && r.lap === race.laps && r.rank === 1) {
            this.lastLapDone = true;
            const second = race.racers.find((o) => o.rank === 2);
            this.push('lastLap', { a: this.name(r.id), b: second ? this.name(second.id) : t('news.pack'), zone: this.zoneOf(r.id) });
          }
        } else this.onFinish(r.id);
        break;
      }
    }
  }

  /** Pousse une dépêche d'un sous-type en partageant le délai du type parent. */
  private pushAs(parent: NewsKind, kind: NewsKind, v: NewsVars): void {
    if (!this.ready(parent)) return;
    if (this.push(kind, v)) this.lastAt.set(parent, this.time);
  }

  private checkRecord(id: number): void {
    const race = this.race;
    if (!race) return;
    const lt = race.lastLapOf(id);
    if (!(lt > 0) || lt >= this.bestLap) return;
    const first = this.bestLap === Infinity;
    this.bestLap = lt;
    if (!first) this.push('record', { a: this.name(id), time: formatLap(lt), city: this.city });
  }

  private onFinish(id: number): void {
    const race = this.race;
    if (!race) return;
    const r = race.racers[id];
    if (this.winnerId < 0) {
      this.winnerId = id;
      this.push('finishLead', { a: this.name(id), city: this.city });
      return;
    }
    if (!this.resultDone) {
      this.resultDone = true;
      const w = race.racers[this.winnerId];
      const d = fmtFixed(Math.max(0, r.finishTime - w.finishTime), 1);
      const kind: NewsKind = GUEST_IDS.includes(w.character.id) ? 'finishGuest' : 'finish';
      this.push(kind, { a: this.name(w.id), b: this.name(id), d, city: this.city });
    }
    if (r.isPlayer) this.push('finishPlayer', { a: this.name(id), n: ORD(r.rank), city: this.city });
  }

  /* -------------------------------------------------------------- Scrutation de l'état (10 Hz) */
  update(dt: number): void {
    this.time += dt;
    const race = this.race;
    if (!race) return;
    this.pollAcc += dt;
    if (this.pollAcc < POLL_PERIOD) return;
    this.pollAcc = 0;
    if (race.phase !== 'racing') return;
    this.scanRanks(race);
    this.scanKarts(race);
    if (this.time >= this.nextPollAt) {
      this.nextPollAt = this.time + POLL_EVERY + (this.rand() * 2 - 1) * POLL_JITTER;
      this.poll(race);
    }
  }

  private scanRanks(race: NewsRaceView): void {
    const rs = race.racers;
    const quiet = race.raceTime < RANK_QUIET_TIME;
    let leader = -1;
    for (let i = 0; i < rs.length; i++) if (rs[i].rank === 1) leader = i;
    if (leader >= 0 && leader !== this.leaderId) {
      const prev = this.leaderId;
      this.leaderId = leader;
      if (!quiet && prev >= 0 && !rs[leader].finished && this.freshPair(leader, prev))
        this.push('leader', { a: this.name(leader), b: this.name(prev), zone: this.zoneOf(leader) });
    } else if (!quiet) {
      for (let i = 0; i < rs.length; i++) {
        const r = rs[i];
        if (r.finished || r.rank >= this.prevRank[i] || r.rank > 3 || r.rank === 1) continue;
        // victime : le pilote juste derrière, qui était devant au relevé précédent
        let victim = -1;
        for (let j = 0; j < rs.length; j++) if (rs[j].rank === r.rank + 1 && this.prevRank[j] < rs[j].rank) victim = j;
        if (victim < 0 || !this.freshPair(i, victim)) continue;
        this.push('overtake', { a: this.name(i), b: this.name(victim), zone: this.zoneOf(i), n: ORD(r.rank) });
        break;
      }
    }
    for (let i = 0; i < rs.length; i++) this.prevRank[i] = rs[i].rank;
  }

  /** Vrai si la paire (dans un sens ou l'autre) n'a pas été commentée récemment ; la mémorise. */
  private freshPair(a: number, b: number): boolean {
    const key = Math.min(a, b) * 64 + Math.max(a, b);
    if (key === this.pairKey && this.time - this.pairAt < PAIR_COOLDOWN) return false;
    this.pairKey = key;
    this.pairAt = this.time;
    return true;
  }

  private scanKarts(race: NewsRaceView): void {
    const scs = race.track.shortcuts;
    const lim = race.track.roadHalfWidth + 1.5;
    for (let i = 0; i < race.karts.length; i++) {
      const k = race.karts[i];
      const r = race.racers[i];
      const notable = r.rank <= 4 || r.isPlayer;
      if (k.trickFailCount !== this.lastFail[i]) {
        this.lastFail[i] = k.trickFailCount;
        if (notable) this.push('fallTrick', { a: this.name(i), zone: this.zoneOf(i) });
      }
      if (k.respawnCount !== this.lastRespawn[i]) {
        this.lastRespawn[i] = k.respawnCount;
        if (notable && race.raceTime > RANK_QUIET_TIME) this.push('fallOut', { a: this.name(i), zone: this.zoneOf(i) });
      }
      if (!scs || scs.length === 0) continue;
      const cur = this.inShortcut[i];
      if (cur < 0) {
        for (let s = 0; s < scs.length; s++) if (inArc(k.trackT, scs[s].entryT, scs[s].exitT) && Math.abs(k.lateral) > lim) this.inShortcut[i] = s;
      } else if (!inArc(k.trackT, scs[cur].entryT, scs[cur].exitT)) {
        this.inShortcut[i] = -1;
        // sorti vers l'avant (juste après la sortie) → raccourci emprunté
        if (notable && inArc(k.trackT, scs[cur].exitT, scs[cur].exitT + 0.05))
          this.push('shortcut', { a: this.name(i), sc: shortcutName(scs[cur].name), zone: this.zoneOf(i) });
      }
    }
  }

  private poll(race: NewsRaceView): void {
    const rs = race.racers;
    // un sondage sur deux pour un humain, sinon un pilote du top 5
    let id: number;
    if (this.pollTurn++ % 2 === 0 && race.humanIds.length > 0) id = race.humanIds[Math.floor(this.rand() * race.humanIds.length)];
    else {
      const rank = 1 + Math.floor(this.rand() * Math.min(5, rs.length));
      id = rs.find((r) => r.rank === rank)?.id ?? 0;
    }
    const r = rs[id];
    if (!r) return;
    const guest = GUEST_IDS.includes(r.character.id);
    const noise = Math.round(this.rand() * 2 - 1);
    const pct = guest ? Math.min(78, 40 + (rs.length - r.rank) * 5 + noise) : Math.max(2, 32 - (r.rank - 1) * 4 + noise);
    const prev = this.pollRank[id];
    const dv = prev < 0 ? 0 : (prev - r.rank) * 2;
    this.pollRank[id] = r.rank;
    const delta = dv > 0 ? `+${dv}` : dv < 0 ? `−${-dv}` : '=';
    this.push(guest ? 'pollGuest' : 'poll', { a: this.name(id), pct: String(pct), delta, zone: this.zoneOf(id) });
  }
}

/** Nom de la signature, sans « ! », dans la langue affichée. */
function sigTitle(s: { readonly name: string; readonly id?: string }): string {
  return ((s.id && langContent()?.roster[s.id]?.sig) || s.name).replace(/\s*!+\s*$/, '');
}

function formatLap(time: number): string {
  const m = Math.floor(time / 60);
  const s = time - m * 60;
  const ss = fmtFixed(s, 2).padStart(5, '0');
  return m > 0 ? `${m} min ${ss} s` : `${ss} s`;
}

/* ====================================================================== DOM */

function loadEnabled(): boolean {
  try {
    return globalThis.localStorage?.getItem(STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

function saveEnabled(v: boolean): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, v ? '1' : '0');
  } catch {
    /* stockage indisponible : réglage de session */
  }
}

/** Bandeau DOM. Construit par le HUD principal ; `layer` = couche de course, `root` = racine du HUD. */
export class NewsTicker {
  readonly desk = new NewsDesk((Date.now() & 0xffff) + 1);
  readonly el: HTMLElement;
  /** Dépêche affichée (debug). */
  current = '';
  /** Appelé quand le joueur bascule le bandeau (touche B). */
  onToggle: ((on: boolean) => void) | null = null;
  private readonly root: HTMLElement;
  private readonly textEl: HTMLElement;
  private readonly clockEl: HTMLElement;
  private enabled = loadEnabled();
  private shown = false;
  private split = false;
  private mutedValue = false;
  private anim: Animation | null = null;
  private busy = false;
  private idle = 0;
  private clockSec = -1;
  private lastRaceTime = -1;
  private paused = false;
  private width = typeof window !== 'undefined' ? window.innerWidth : 1280;

  constructor(layer: HTMLElement, root: HTMLElement) {
    this.root = root;
    const el = document.createElement('div');
    el.className = 'news-ticker hidden';
    el.setAttribute('aria-live', 'off');
    el.innerHTML =
      `<div class="news-brand"><span class="news-live">${t('news.live')}</span><span class="news-name">ÉLYSÉE INFO <b>${t('news.allDay')}</b></span>` +
      '<span class="news-clock">00:00</span></div><div class="news-track"><span class="news-text"></span></div>';
    layer.appendChild(el);
    this.el = el;
    this.textEl = el.querySelector('.news-text') as HTMLElement;
    this.clockEl = el.querySelector('.news-clock') as HTMLElement;
    window.addEventListener('resize', () => (this.width = window.innerWidth));
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyB' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const field = e.target as HTMLElement | null;
      if (field && (field.tagName === 'INPUT' || field.tagName === 'TEXTAREA' || field.isContentEditable)) return;
      this.setEnabled(!this.enabled);
      this.onToggle?.(this.enabled);
    });
  }

  /** Réglage utilisateur (persisté). */
  get userEnabled(): boolean {
    return this.enabled;
  }

  /** Masqué par le mode de jeu (Conjugaison), sans toucher au réglage du joueur. */
  set muted(v: boolean) {
    if (v === this.mutedValue) return;
    this.mutedValue = v;
    this.applyVisibility();
  }

  setEnabled(v: boolean): void {
    this.enabled = v;
    saveEnabled(v);
    this.applyVisibility();
  }

  /** Bandeau effectivement affiché (hors règle CSS des écrans étroits). */
  get visible(): boolean {
    return this.shown;
  }

  get history(): readonly string[] {
    return this.desk.history;
  }

  /** Dépêches rédigées (y compris en attente d'affichage). */
  get wire(): readonly string[] {
    return this.desk.wire;
  }

  bind(race: NewsRaceView): void {
    this.desk.bind(race);
    this.split = race.humanIds.length > 1;
    this.stop();
    this.clockSec = -1;
    this.lastRaceTime = -1;
    this.applyVisibility();
  }

  onEvent(e: GameEvent): void {
    this.desk.onEvent(e);
  }

  /** Par frame (HUD principal). Zéro allocation hors publication d'une dépêche. */
  update(dt: number, race: NewsRaceView): void {
    if (this.desk.bound !== race) this.bind(race);
    this.desk.update(dt);
    if (!this.shown) {
      // masqué : on vide la file au fil de l'eau (rien n'est affiché, l'historique reste à jour)
      if (this.desk.pending > 0) this.desk.next();
      return;
    }
    // horloge de course : une écriture par seconde au plus
    const sec = Math.max(0, Math.floor(race.raceTime));
    if (sec !== this.clockSec) {
      this.clockSec = sec;
      const m = Math.floor(sec / 60);
      const s = sec - m * 60;
      setText(this.clockEl, `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`);
    }
    // pause du jeu (chrono figé en course) → pause du défilement
    const frozen = race.phase === 'racing' && race.raceTime === this.lastRaceTime;
    this.lastRaceTime = race.raceTime;
    if (frozen !== this.paused && this.anim) {
      this.paused = frozen;
      if (frozen) this.anim.pause();
      else this.anim.play();
    }
    if (this.busy || frozen) return;
    this.idle += dt;
    const item = this.desk.next(this.idle > FILLER_AFTER);
    if (item) this.show(item.text);
  }

  private show(text: string): void {
    this.busy = true;
    this.idle = 0;
    this.current = text;
    this.textEl.textContent = text; // seule écriture DOM de la dépêche
    const from = this.width;
    const duration = ((from + text.length * CHAR_WIDTH) / SCROLL_SPEED) * 1000;
    this.anim?.cancel();
    if (typeof this.textEl.animate !== 'function') {
      // environnement sans Web Animations : affichage fixe 6 s
      setTimeout(() => this.done(), 6000);
      return;
    }
    const a = this.textEl.animate([{ transform: `translate3d(${from}px,0,0)` }, { transform: 'translate3d(-100%,0,0)' }], { duration, easing: 'linear', fill: 'forwards' });
    a.onfinish = () => this.done();
    this.anim = a;
  }

  private done(): void {
    this.busy = false;
    this.current = '';
    this.anim = null;
  }

  private stop(): void {
    this.anim?.cancel();
    this.anim = null;
    this.busy = false;
    this.paused = false;
    this.idle = 0;
    this.current = '';
  }

  private applyVisibility(): void {
    const v = this.enabled && !this.split && !this.mutedValue;
    if (v === this.shown) return;
    this.shown = v;
    if (!v) this.stop();
    this.el.classList.toggle('hidden', !v);
    this.root.classList.toggle('news-on', v);
  }
}
