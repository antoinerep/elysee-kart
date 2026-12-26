/**
 * Écrans DOM des Grands Prix : choix de la coupe (+ difficulté, joueurs, reprise), « Résultats du scrutin »
 * entre deux courses (classement + intentions de vote animées), bandeau du podium final.
 * Navigation : clavier / manette via `nav(MenuAction)` (branché par le Game), souris.
 */
import type { Difficulty } from '../core/types';
import type { MenuAction } from '../core/Input';
import { DIFFICULTY_CHOICES, DIFFICULTY_STORAGE_KEY, type MenuTrack } from '../ui/Menus';
import { hexColor } from '../ui/Hud';
import { findCharacter } from '../data/characters';
import { formatTime } from '../core/LapTimer';
import { screenBar } from '../ui/screenBar';
import { CUPS, cupUnlocked, getCup, type CupId } from './cups';
import type { GpStore } from './GpStore';
import { trophyFor, votePercents, type GpStanding } from './scoring';
import type { GpState } from './GrandPrix';
import { fmtFixed, fmtPercent, ordinal, t } from '../i18n';
import { cityName, playerTag } from '../i18n/names';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

function charName(id: string): string {
  return findCharacter(id)?.name ?? id; // pilotes perso (Atelier) compris
}
function charColor(id: string): string {
  const c = findCharacter(id);
  return hexColor(c ? c.colors.body : 0x888888);
}
const TROPHY_LABEL = { gold: t('gp.gold'), silver: t('gp.silver'), bronze: t('gp.bronze') } as const;
const shake = [{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }];

export interface CupChoice {
  cupId: CupId;
  difficulty: Difficulty;
  players: number;
}

type CupRow = 'resume' | 'cups' | 'diff' | 'players' | 'go';

/** Écran « Grand Prix » : 3 cartes de coupe (villes, trophée), difficulté, joueurs, reprise d'une coupe. */
export class CupMenu {
  readonly root: HTMLElement;
  private readonly cards: HTMLElement[] = [];
  private readonly diffBtns: HTMLElement[] = [];
  private readonly playerBtns: HTMLElement[] = [];
  private readonly resumeBtn: HTMLButtonElement;
  private readonly goBtn: HTMLButtonElement;
  private readonly rowEls: Record<CupRow, HTMLElement>;
  private cupSel = 0;
  private diffSel = 2;
  private playersSel = 0;
  private row: CupRow = 'cups';
  onChoose: ((c: CupChoice) => void) | null = null;
  onResume: (() => void) | null = null;
  onBack: (() => void) | null = null;

  constructor(
    parent: HTMLElement,
    private readonly tracks: MenuTrack[],
    private readonly store: GpStore,
  ) {
    this.root = el('div', 'overlay menu gp-menu hidden', parent);
    const box = el('div', 'menu-box', this.root, '<h2>Grand Prix</h2>');
    screenBar(this.root, box, box.querySelector('h2'), () => this.onBack?.(), 'menu-back');
    this.resumeBtn = el('button', 'menu-btn gp-resume hidden', box, t('pause.resume'));
    this.resumeBtn.addEventListener('click', () => this.onResume?.());
    this.resumeBtn.addEventListener('mouseenter', () => this.setRow('resume'));
    const list = el('div', 'gp-cups', box);
    CUPS.forEach((cup, i) => {
      const card = el('div', `gp-cup gp-cup-${cup.id}`, list);
      card.dataset.cup = cup.id;
      const cities = cup.tracks.map((id, k) => `${k === cup.tracks.length - 1 ? '<b>' : ''}${this.city(id)}${k === cup.tracks.length - 1 ? '</b>' : ''}`).join(' → ');
      card.innerHTML = `<div class="gp-cup-name">${cup.name}</div><div class="gp-cup-tag">${cup.tagline}</div><div class="gp-cup-cities">${cities}</div><div class="gp-cup-lock hidden"></div><div class="gp-cup-best"></div>`;
      card.addEventListener('mouseenter', () => {
        this.setRow('cups');
        this.selectCup(i);
      });
      card.addEventListener('click', () => {
        this.selectCup(i);
        this.choose();
      });
      this.cards.push(card);
    });
    const drow = el('div', 'diff-row gp-diffs', box, `<span>${t('ui.difficulty')}</span>`);
    DIFFICULTY_CHOICES.forEach((d, i) => {
      const b = el('div', 'diff-btn gp-diff-btn', drow, `${d.title} <small>${d.tag}</small>`);
      b.addEventListener('click', () => {
        this.setRow('diff');
        this.selectDiff(i);
      });
      this.diffBtns.push(b);
    });
    const prow = el('div', 'diff-row gp-players', box, `<span>${t('ui.players')}</span>`);
    [t('ui.onePlayer'), t('bsetup.duo')].forEach((label, i) => {
      const b = el('div', 'diff-btn gp-player-btn', prow, label);
      b.addEventListener('click', () => {
        this.setRow('players');
        this.selectPlayers(i);
      });
      this.playerBtns.push(b);
    });
    el('p', 'menu-hint', box, t('gp.rules'));
    this.goBtn = el('button', 'menu-btn go-btn gp-go', box, t('gp.go'));
    this.goBtn.addEventListener('click', () => this.choose());
    this.goBtn.addEventListener('mouseenter', () => this.setRow('go'));
    el('p', 'menu-hint', box, t('gp.hint'));
    this.rowEls = { resume: this.resumeBtn, cups: list, diff: drow, players: prow, go: this.goBtn };
    this.selectCup(0);
    this.selectPlayers(0);
  }

  private city(id: string): string {
    return cityName(id, this.tracks.find((x) => x.id === id)?.city ?? id).replace('-sur-Loire', '');
  }

  get open(): boolean {
    return !this.root.classList.contains('hidden');
  }

  get selection(): CupChoice {
    return { cupId: CUPS[this.cupSel].id, difficulty: DIFFICULTY_CHOICES[this.diffSel].id, players: this.playersSel + 1 };
  }

  show(): void {
    this.store.load();
    let d = DIFFICULTY_CHOICES.findIndex((x) => x.id === readDifficulty());
    if (d < 0) d = 2;
    this.selectDiff(d, false);
    const res = this.store.resume;
    this.resumeBtn.classList.toggle('hidden', !res);
    if (res) {
      const cup = getCup(res.cupId);
      const diff = DIFFICULTY_CHOICES.find((x) => x.id === res.difficulty);
      this.resumeBtn.innerHTML = t('gp.resumeCup', { cup: cup?.name ?? res.cupId, diff: diff?.title ?? res.difficulty, i: res.raceIndex + 1, n: cup?.tracks.length ?? 3, names: res.humans.map(charName).join(' & ') });
    }
    this.root.classList.remove('hidden');
    this.setRow(res ? 'resume' : 'cups');
    this.refresh();
  }

  hide(): void {
    this.root.classList.add('hidden');
  }

  private rows(): CupRow[] {
    return this.store.resume ? ['resume', 'cups', 'diff', 'players', 'go'] : ['cups', 'diff', 'players', 'go'];
  }

  private setRow(r: CupRow): void {
    this.row = r;
    for (const k of Object.keys(this.rowEls) as CupRow[]) {
      const e = this.rowEls[k];
      if (k === 'resume' || k === 'go') e.classList.toggle('selected', k === r);
      else e.classList.toggle('row-active', k === r);
    }
  }

  /** Coupe jouable : débloquée et tous ses circuits livrés. */
  playable(cupId: string): boolean {
    const cup = getCup(cupId);
    if (!cup) return false;
    return cupUnlocked(cup, this.store.completed) && cup.tracks.every((id) => this.tracks.find((t) => t.id === id)?.available);
  }

  /** Trophées (difficulté choisie) et verrous des cartes. */
  refresh(): void {
    const diff = DIFFICULTY_CHOICES[this.diffSel].id;
    CUPS.forEach((cup, i) => {
      const card = this.cards[i];
      const locked = !cupUnlocked(cup, this.store.completed);
      const missing = cup.tracks.filter((id) => !this.tracks.find((t) => t.id === id)?.available);
      card.classList.toggle('locked', locked || missing.length > 0);
      const lock = card.querySelector('.gp-cup-lock') as HTMLElement;
      lock.classList.toggle('hidden', !locked && missing.length === 0);
      lock.textContent = locked
        ? t('gp.locked', { cups: cup.requires.map((r) => getCup(r)?.name ?? r).join(t('gp.and')) })
        : missing.length
          ? t('gp.soon', { cities: missing.map((id) => this.city(id)).join(', ') })
          : '';
      const best = this.store.best(cup.id, diff);
      const box = card.querySelector('.gp-cup-best') as HTMLElement;
      const tr = best ? trophyFor(best.rank) : null;
      box.dataset.trophy = tr ?? (best ? 'none' : '');
      box.innerHTML = best
        ? `${tr ? `<i class="gp-trophy ${tr}" title="${TROPHY_LABEL[tr]}"></i><b>${TROPHY_LABEL[tr]}</b>` : ''} <span>${t('gp.best', { rank: ordinal(best.rank), pts: best.points, name: charName(best.characterId) })}</span>`
        : `<span style="opacity:.6">${t('gp.noTrophy')}</span>`;
    });
  }

  private selectCup(i: number): void {
    this.cupSel = i;
    this.cards.forEach((c, j) => c.classList.toggle('selected', j === i));
  }
  /** `save` : faux à l'ouverture de l'écran, où rien n'a encore été choisi. */
  private selectDiff(i: number, save = true): void {
    this.diffSel = i;
    this.diffBtns.forEach((b, j) => b.classList.toggle('selected', j === i));
    if (save) try {
      localStorage.setItem(DIFFICULTY_STORAGE_KEY, DIFFICULTY_CHOICES[i].id);
    } catch {
      /* stockage indisponible */
    }
    this.refresh();
  }
  private selectPlayers(i: number): void {
    this.playersSel = i;
    this.playerBtns.forEach((b, j) => b.classList.toggle('selected', j === i));
  }

  private choose(): void {
    const cup = CUPS[this.cupSel];
    if (!this.playable(cup.id)) {
      this.cards[this.cupSel].animate?.(shake, 200);
      return;
    }
    this.onChoose?.(this.selection);
  }

  nav(a: MenuAction): void {
    const rows = this.rows();
    const ri = Math.max(0, rows.indexOf(this.row));
    if (a === 'back') this.onBack?.();
    else if (a === 'up') this.setRow(rows[Math.max(0, ri - 1)]);
    else if (a === 'down') this.setRow(rows[Math.min(rows.length - 1, ri + 1)]);
    else if (a === 'left' || a === 'right') {
      const d = a === 'left' ? -1 : 1;
      if (this.row === 'cups') this.selectCup((this.cupSel + d + CUPS.length) % CUPS.length);
      else if (this.row === 'diff') this.selectDiff(Math.max(0, Math.min(DIFFICULTY_CHOICES.length - 1, this.diffSel + d)));
      else if (this.row === 'players') this.selectPlayers(this.playersSel === 0 ? 1 : 0);
    } else if (a === 'confirm') {
      if (this.row === 'resume') this.onResume?.();
      else this.choose();
    }
  }
}

function readDifficulty(): string | null {
  try {
    return localStorage.getItem(DIFFICULTY_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Ligne de résultat d'une course (ordre d'arrivée). */
export interface RaceLine {
  characterId: string;
  rank: number;
  time: number;
  estimated: boolean;
  gained: number;
  human: number;
}

/** Écran « Résultats du scrutin » : classement de la course + cumul en intentions de vote animées. */
export class ScrutinScreen {
  readonly root: HTMLElement;
  private readonly head: HTMLElement;
  private readonly raceCol: HTMLElement;
  private readonly voteCol: HTMLElement;
  private readonly btn: HTMLButtonElement;
  onContinue: (() => void) | null = null;
  /** Derniers pourcentages affichés (tests e2e). */
  lastPercents: { characterId: string; pct: number; points: number }[] = [];

  constructor(parent: HTMLElement) {
    this.root = el('div', 'overlay menu gp-scrutin hidden', parent);
    const box = el('div', 'menu-box', this.root);
    this.head = el('h2', '', box, t('gp.ballot'));
    const cols = el('div', 'gp-cols', box);
    this.raceCol = el('div', 'gp-col gp-race', cols);
    this.voteCol = el('div', 'gp-col gp-votes', cols);
    el('p', 'gp-source', box, t('gp.source'));
    const bb = el('div', 'menu-buttons', box);
    this.btn = el('button', 'menu-btn selected gp-continue', bb, t('gp.continue'));
    this.btn.addEventListener('click', () => this.onContinue?.());
  }

  get open(): boolean {
    return !this.root.classList.contains('hidden');
  }

  show(state: GpState, ranking: GpStanding[], race: RaceLine[], city: string, final: boolean): void {
    const cup = getCup(state.cupId);
    const n = cup?.tracks.length ?? 3;
    this.head.innerHTML = `${t('gp.ballot')}<small>${t('gp.raceLine', { cup: cup?.name ?? '', i: state.raceIndex, n, city })} · ${final ? t('gp.final') : t('gp.estimate')}</small>`;
    let rh = `<h3>${t('gp.station', { city })}</h3>`;
    for (const r of race) {
      const time = `${r.estimated ? '~' : ''}${formatTime(r.time)}`;
      rh += `<div class="gp-race-row${r.human >= 0 ? ' me' : ''}" data-char="${r.characterId}"><span>${ordinal(r.rank)}</span><span><i class="gp-dot" style="background:${charColor(r.characterId)}"></i>${charName(r.characterId)}${humanTag(r.human, state)} <small style="opacity:.6">${time}</small></span><span class="pts">+${r.gained}</span></div>`;
    }
    this.raceCol.innerHTML = rh;
    const pcts = votePercents(ranking);
    const max = Math.max(0.1, ...pcts);
    let vh = `<h3>${t('gp.votes')}</h3>`;
    this.lastPercents = [];
    ranking.forEach((s, i) => {
      this.lastPercents.push({ characterId: s.characterId, pct: pcts[i], points: s.points });
      vh += `<div class="gp-vote${s.human >= 0 ? ' me' : ''}" data-char="${s.characterId}"><span>${i + 1}.</span><span>${charName(s.characterId)}${humanTag(s.human, state)}</span><div class="bar"><i style="background:${charColor(s.characterId)}" data-w="${((pcts[i] / max) * 100).toFixed(1)}"></i></div><span class="pct">${fmtPercent(fmtFixed(pcts[i], 1))} <small>${t('gp.pts', { n: s.points })}</small></span></div>`;
    });
    this.voteCol.innerHTML = vh;
    this.btn.textContent = final ? t('gp.announce') : t('gp.continue');
    this.root.classList.remove('hidden');
    // Barres animées : largeur 0 puis largeur cible au frame suivant (transition CSS).
    const bars = this.voteCol.querySelectorAll<HTMLElement>('.bar i');
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        bars.forEach((b) => (b.style.width = `${b.dataset.w}%`));
      }),
    );
  }

  hide(): void {
    this.root.classList.add('hidden');
  }

  nav(a: MenuAction): void {
    if (a === 'confirm') this.onContinue?.();
  }
}

function humanTag(human: number, state: GpState): string {
  return human >= 0 && state.humans.length > 1 ? ` <span class="ptag p${human + 1}">${playerTag(human)}</span>` : human >= 0 ? ` <small style="color:#ffd23f">${t('gp.you')}</small>` : '';
}

/** Bandeau du podium final : titre humoristique, place, bouton de retour. */
export class PodiumOverlay {
  readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly sub: HTMLElement;
  private readonly list: HTMLElement;
  private readonly btn: HTMLButtonElement;
  onDone: (() => void) | null = null;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'overlay gp-podium hidden', parent);
    const box = el('div', 'gp-podium-box', this.root);
    this.title = el('div', 'gp-podium-title', box);
    this.sub = el('div', 'gp-podium-sub', box);
    this.list = el('div', 'gp-podium-list', box);
    const bb = el('div', 'menu-buttons', box);
    this.btn = el('button', 'menu-btn selected gp-done', bb, t('gp.back'));
    this.btn.addEventListener('click', () => this.onDone?.());
  }

  get open(): boolean {
    return !this.root.classList.contains('hidden');
  }

  show(title: string, sub: string, ranking: GpStanding[], state: GpState): void {
    this.title.textContent = title;
    this.sub.innerHTML = sub;
    const pcts = votePercents(ranking);
    this.list.innerHTML = ranking
      .slice(0, 3)
      .map((s, i) => `${ordinal(i + 1)} ${charName(s.characterId)}${humanTag(s.human, state)} — ${fmtPercent(fmtFixed(pcts[i], 1))}`)
      .join(' · ');
    this.root.classList.remove('hidden');
  }

  hide(): void {
    this.root.classList.add('hidden');
  }

  nav(a: MenuAction): void {
    if (a === 'confirm' || a === 'back') this.onDone?.();
  }
}
