/**
 * HUD du mode Bataille : chrono de manche (mort subite), médaillons + ballons restants de chaque pilote,
 * annonces (« X éliminé ! »), bandeau spectateur, écran final « Résultats du débat » (Rejouer / Menu).
 * Écritures DOM seulement quand la valeur affichée change.
 */
import type { MenuAction } from '../core/Input';
import type { RaceManager } from '../core/RaceManager';
import type { CharacterDef } from '../core/types';
import type { BattleAnnouncement, BattleRules } from './BattleRules';
import { BATTLE_BALLOONS } from './battleTuning';
import { t } from '../i18n';
import { quoted } from '../i18n/lines';
import { playerTag } from '../i18n/names';
import './battle.css';

export type BattleResultsChoice = 'replay' | 'menu';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

function hex(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}

/** Nom court (nom de famille). */
export function lastName(name: string): string {
  const parts = name.split(' ');
  return parts.length > 1 ? parts.slice(1).join(' ') : name;
}

function initials(name: string): string {
  return name
    .split(/[\s-]+/)
    .filter((w) => w.length > 0 && w[0] === w[0].toUpperCase())
    .map((w) => w[0])
    .join('')
    .slice(0, 3);
}

export function formatClock(s: number): string {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

/** Texte d'une annonce (null = pas de bandeau). */
export function announcementText(a: BattleAnnouncement, chars: readonly CharacterDef[]): string | null {
  const who = a.racerId >= 0 ? (chars[a.racerId]?.name ?? '?') : '';
  switch (a.kind) {
    case 'eliminated':
      return a.by >= 0 && a.by !== a.racerId ? t('battle.outBy', { name: lastName(who), by: lastName(chars[a.by]?.name ?? '?') }) : t('battle.out', { name: lastName(who) });
    case 'suddenDeath':
      return t('battle.suddenBang');
    case 'timeUp':
      return t('battle.timeUp');
    case 'winner':
      return t('battle.wins', { name: lastName(who) });
    default:
      return null;
  }
}

export class BattleHud {
  private readonly layer: HTMLElement;
  private readonly clock: HTMLElement;
  private readonly clockLabel: HTMLElement;
  private readonly clockTime: HTMLElement;
  private readonly board: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly spectator: HTMLElement;
  private readonly results: HTMLElement;
  private readonly resultsBody: HTMLElement;
  private readonly resultsWinner: HTMLElement;
  private readonly resultsButtons: HTMLButtonElement[] = [];
  private rows: { row: HTMLElement; dots: HTMLElement[]; key: string }[] = [];
  private chars: CharacterDef[] = [];
  private humans = 1;
  private clockKey = '';
  private resultsSel = 0;
  private resultsShown = false;
  private bannerQueue: string[] = [];
  private bannerTime = 0;
  private spectatorKey = '';
  /** Derniers textes d'annonce (tests). */
  readonly lastBanners: string[] = [];
  onResultsChoice: ((c: BattleResultsChoice) => void) | null = null;

  constructor(root: HTMLElement) {
    this.layer = el('div', 'battle-hud hidden', root);
    this.clock = el('div', 'battle-clock', this.layer);
    this.clockLabel = el('div', 'battle-clock-label', this.clock, t('battle.speech'));
    this.clockTime = el('div', 'battle-clock-time', this.clock, '3:00');
    this.board = el('div', 'battle-board', this.layer);
    this.banner = el('div', 'battle-banner', this.layer);
    this.spectator = el('div', 'battle-spectator hidden', this.layer);

    this.results = el('div', 'overlay results battle-results hidden', root);
    const box = el(
      'div',
      'title-box results-box',
      this.results,
      `<h1>${t('battle.results')}</h1><p class="subtitle">${t('battle.poll')}</p>`,
    );
    this.resultsWinner = el('div', 'winner', box);
    const table = el('table', 'results-table', box);
    el('thead', '', table, `<tr><td></td><td>${t('battle.col.driver')}</td><td>${t('battle.col.balloons')}</td><td>${t('battle.col.points')}</td><td>${t('battle.col.status')}</td></tr>`);
    this.resultsBody = el('tbody', '', table);
    const btns = el('div', 'menu-buttons', box);
    const defs: [string, BattleResultsChoice][] = [
      [t('battle.replay'), 'replay'],
      [t('ui.menu'), 'menu'],
    ];
    defs.forEach(([label, c], i) => {
      const b = el('button', 'menu-btn battle-res-btn', btns, label);
      b.addEventListener('click', () => this.onResultsChoice?.(c));
      b.addEventListener('mouseenter', () => this.selectResults(i));
      this.resultsButtons.push(b);
    });
    this.selectResults(0);
  }

  get resultsOpen(): boolean {
    return this.resultsShown;
  }

  /** Nouvelle manche. */
  bind(race: RaceManager, humans: number): void {
    this.chars = race.racers.map((r) => r.character);
    this.humans = humans;
    this.board.innerHTML = '';
    this.rows = [];
    for (const r of race.racers) {
      const row = el('div', `battle-row${r.isPlayer ? ' me' : ''}`, this.board);
      row.dataset.racer = String(r.id);
      const c = r.character;
      const tag = humans > 1 && r.id < humans ? ` <small>${playerTag(r.id)}</small>` : '';
      el('span', 'battle-medal', row, initials(c.name)).style.background = `linear-gradient(135deg, ${hex(c.colors.body)} 55%, ${hex(c.colors.accent)} 55%)`;
      el('span', 'battle-name', row, `${lastName(c.name)}${tag}`);
      const bal = el('span', 'battle-balloons', row);
      const dots: HTMLElement[] = [];
      for (let b = 0; b < BATTLE_BALLOONS; b++) {
        const d = el('i', '', bal);
        d.style.background = hex(b === 1 ? c.colors.accent : c.colors.body);
        dots.push(d);
      }
      this.rows.push({ row, dots, key: '' });
    }
    this.clockKey = '';
    this.spectatorKey = '';
    this.bannerQueue = [];
    this.bannerTime = 0;
    this.banner.style.opacity = '0';
    this.lastBanners.length = 0;
    this.hideResults();
  }

  show(v: boolean): void {
    this.layer.classList.toggle('hidden', !v);
    if (!v) this.hideResults();
  }

  /** Mise à jour (par frame). `spectating[p]` = id suivi par le joueur local p (−1 = lui-même en jeu). */
  update(dt: number, race: RaceManager, rules: BattleRules, spectating: readonly number[]): void {
    // Chrono
    const sudden = rules.phase === 'suddenDeath';
    const ck = `${sudden ? 'S' : 'M'}${formatClock(rules.timeLeft)}`;
    if (ck !== this.clockKey) {
      this.clockKey = ck;
      this.clockTime.textContent = formatClock(rules.timeLeft);
      this.clockLabel.textContent = sudden ? t('battle.sudden') : t('battle.speech');
      this.clock.classList.toggle('sudden', sudden);
    }
    // Médaillons (ordre du classement)
    for (let i = 0; i < race.order.length; i++) {
      const id = race.order[i];
      const s = rules.state[id];
      const row = this.rows[id];
      if (!row || !s) continue;
      const key = `${i}:${s.balloons}:${s.eliminated ? 1 : 0}`;
      if (key === row.key) continue;
      const prev = row.key;
      row.key = key;
      row.row.style.order = String(i);
      row.row.classList.toggle('out', s.eliminated);
      for (let b = 0; b < row.dots.length; b++) row.dots[b].classList.toggle('lost', b >= s.balloons);
      if (prev && prev.split(':')[1] !== String(s.balloons)) {
        row.row.classList.remove('hit');
        void row.row.offsetWidth;
        row.row.classList.add('hit');
      }
    }
    // Annonces
    while (rules.announcements.length > 0) {
      const a = rules.announcements.shift() as BattleAnnouncement;
      const text = announcementText(a, this.chars);
      if (text) {
        this.bannerQueue.push(text);
        this.lastBanners.push(text);
        if (this.lastBanners.length > 12) this.lastBanners.shift();
      }
    }
    if (this.bannerTime > 0) {
      this.bannerTime -= dt;
      if (this.bannerTime <= 0) this.banner.style.opacity = '0';
    }
    if (this.bannerTime <= 0.15 && this.bannerQueue.length > 0) {
      this.banner.textContent = this.bannerQueue.shift() as string;
      this.banner.getAnimations().forEach((an) => an.cancel());
      this.banner.animate(
        [
          { transform: 'translate(-50%, 0) scale(0.5)', opacity: 0 },
          { transform: 'translate(-50%, 0) scale(1.08)', opacity: 1, offset: 0.15 },
          { transform: 'translate(-50%, 0) scale(1)', opacity: 1, offset: 0.85 },
          { transform: 'translate(-50%, -20px) scale(1)', opacity: 0 },
        ],
        { duration: 1900, easing: 'ease-out', fill: 'forwards' },
      );
      this.bannerTime = 1.9;
    }
    // Spectateur
    let sk = '';
    for (let p = 0; p < spectating.length; p++) if (spectating[p] >= 0) sk += `${p}>${spectating[p]};`;
    if (sk !== this.spectatorKey) {
      this.spectatorKey = sk;
      this.spectator.classList.toggle('hidden', sk === '');
      if (sk) {
        const parts: string[] = [];
        for (let p = 0; p < spectating.length; p++) {
          if (spectating[p] < 0) continue;
          const who = this.humans > 1 ? t('battle.playerOut', { who: playerTag(p) }) : t('battle.youOut');
          parts.push(t('battle.camera', { who, name: lastName(this.chars[spectating[p]]?.name ?? '?') }));
        }
        this.spectator.textContent = parts.join(' · ');
      }
    }
  }

  showResults(race: RaceManager, rules: BattleRules): void {
    if (!this.resultsShown) {
      this.resultsShown = true;
      this.results.classList.remove('hidden');
      this.selectResults(0);
    }
    const w = rules.winnerId >= 0 ? race.racers[rules.winnerId] : null;
    this.resultsWinner.textContent = w ? `${t('battle.winner', { name: w.character.name })}${w.character.catchphrase ? ` — ${quoted(w.character.catchphrase)}` : ''}` : '';
    let html = '';
    for (let i = 0; i < race.order.length; i++) {
      const id = race.order[i];
      const r = race.racers[id];
      const s = rules.state[id];
      const me = r.isPlayer ? ` class="me me-p${id + 1}"` : '';
      const tag = this.humans > 1 && id < this.humans ? ` <span class="ptag p${id + 1}">${playerTag(id)}</span>` : '';
      const status =
        id === rules.winnerId ? t('battle.st.winner') : s.eliminated ? t('battle.st.out', { time: formatClock(Math.max(0, s.eliminatedAt)) }) : t('battle.st.standing');
      const bal = '●'.repeat(s.balloons) + '○'.repeat(Math.max(0, BATTLE_BALLOONS - s.balloons));
      html += `<tr${me} data-racer="${id}"><td>${i + 1}</td><td><i style="background:${hex(r.character.colors.body)}"></i>${r.character.name}${tag}</td><td class="bal">${bal}</td><td>${s.hitsDealt}</td><td>${status}</td></tr>`;
    }
    this.resultsBody.innerHTML = html;
  }

  hideResults(): void {
    this.resultsShown = false;
    this.results.classList.add('hidden');
  }

  private selectResults(i: number): void {
    this.resultsSel = i;
    this.resultsButtons.forEach((b, j) => b.classList.toggle('selected', j === i));
  }

  resultsNav(a: MenuAction): void {
    const n = this.resultsButtons.length;
    if (a === 'up' || a === 'left') this.selectResults((this.resultsSel + n - 1) % n);
    else if (a === 'down' || a === 'right') this.selectResults((this.resultsSel + 1) % n);
    else if (a === 'confirm') this.resultsButtons[this.resultsSel].click();
  }

  dispose(): void {
    this.layer.remove();
    this.results.remove();
  }
}
