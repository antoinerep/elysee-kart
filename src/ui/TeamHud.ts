/**
 * Mode Coalitions (DESIGN §17.7) — bandeau de score, messages d'équipe et tableau final sur deux colonnes.
 * Le bandeau montre le score « si la course s'arrêtait maintenant » ; il n'écrit dans le DOM que si un score change.
 */
import type { RacerState, TeamId } from '../core/types';
import type { RaceManager } from '../core/RaceManager';
import { formatTime } from '../core/LapTimer';
import { LeadWatch, otherTeam, TEAM_IDS, teamPoints, teamScore } from '../core/teams';
import { TEAM_COLORS, TEAM_GAP_CLOSE, TEAM_MSG_TIME, TEAM_SCORE_REFRESH } from '../physics/tuning';
import { familyName } from '../data/characters';
import { setText } from './dom';
import { reducedMotionActive } from './a11yPrefs';
import { driverPortrait } from './driverPortrait';
import { gapLine, leadLine, startLine, TEAM_CHEVRONS, TEAM_NAMES, TEAM_SHORT, TEAM_TEXTS, teamChip, voteLine, winTitle } from './teamTexts';
import './teams.css';
import { ordinal, t as tr } from '../i18n';
import { playerTag } from '../i18n/names';
import { playerName } from '../i18n/wire';

for (const t of TEAM_IDS) if (typeof document !== 'undefined') document.documentElement?.style?.setProperty?.(`--team-${t}`, TEAM_COLORS[t]);

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

export class TeamBand {
  readonly root: HTMLElement;
  private readonly sides: Record<TeamId, HTMLElement>;
  private readonly scores: Record<TeamId, HTMLElement>;
  private readonly shown: Record<TeamId, number> = { gauche: -1, droite: -1 };
  private readonly tags: Record<TeamId, HTMLElement>;
  private timer = 0;
  private visible = false;
  private locals: readonly RacerState[] = [];
  private readonly marked: (TeamId | undefined)[] = [];

  constructor(parent: HTMLElement) {
    const add = (tag: string, cls: string, to: HTMLElement, text = ''): HTMLElement => {
      const e = document.createElement(tag);
      e.className = cls;
      if (text) e.textContent = text;
      to.appendChild(e);
      return e;
    };
    this.root = add('div', 'hud-teams hidden', parent);
    this.root.dataset.testid = 'team-band';
    const side = (t: TeamId): [HTMLElement, HTMLElement] => {
      const s = add('span', `tm-side ${t}`, this.root);
      const label = (): void => {
        add('b', 'tm-chev', s, TEAM_CHEVRONS[t]);
        add('span', 'tm-name', s, TEAM_SHORT[t]);
      };
      if (t === 'gauche') label();
      const n = add('span', 'tm-score', s, '0');
      if (t === 'droite') {
        add('span', 'tm-name', s, TEAM_SHORT[t]);
        add('b', 'tm-chev', s, TEAM_CHEVRONS[t]);
      }
      return [s, n];
    };
    const gt = add('span', 'tm-players', this.root);
    const [gs, gn] = side('gauche');
    add('span', 'tm-dash', this.root, '–');
    const [ds, dn] = side('droite');
    this.tags = { gauche: gt, droite: add('span', 'tm-players', this.root) };
    this.sides = { gauche: gs, droite: ds };
    this.scores = { gauche: gn, droite: dn };
  }

  /** `locals` : joueurs de ce poste. Seul, son camp est souligné ; à deux, des pastilles J1 et J2 bordent leur camp. */
  bind(locals: readonly RacerState[]): void {
    this.timer = 0;
    this.shown.gauche = this.shown.droite = -1;
    this.locals = locals;
    this.mark();
    this.show(false);
  }

  /** Camp des joueurs du poste ; refait quand une Veste Retournée le change. */
  private mark(): void {
    const locals = this.locals;
    this.marked[0] = locals[0]?.team;
    this.marked[1] = locals[1]?.team;
    const duo = locals.length > 1;
    for (const t of TEAM_IDS) {
      this.sides[t].classList.toggle('mine', !duo && locals[0]?.team === t);
      this.tags[t].innerHTML = duo ? locals.map((r, i) => (r.team === t ? `<i class="p${i + 1}">${playerTag(i)}</i>` : '')).join('') : '';
    }
  }

  show(on: boolean): void {
    if (on === this.visible) return;
    this.visible = on;
    this.root.classList.toggle('hidden', !on);
  }

  /** `on` : faux pendant les feux de départ, qui occupent la même place. */
  update(dt: number, racers: readonly RacerState[], on: boolean): void {
    this.show(on);
    if (this.locals[0]?.team !== this.marked[0] || this.locals[1]?.team !== this.marked[1]) this.mark();
    this.timer -= dt;
    if (!on || this.timer > 0) return;
    this.timer = TEAM_SCORE_REFRESH;
    for (let i = 0; i < TEAM_IDS.length; i++) {
      const t = TEAM_IDS[i];
      const s = teamScore(racers, t);
      if (s === this.shown[t]) continue;
      this.shown[t] = s;
      setText(this.scores[t], String(s));
    }
  }
}

/** Messages d'équipe d'une vue : camp au départ, changement de tête, dernier tour serré, vote enregistré. */
export class TeamNotices {
  /** Phrase posée : pendant les feux, puis entre l'arrivée du joueur et le tableau final. */
  private readonly note: HTMLElement;
  private noteText = '';
  private readonly watch = new LeadWatch();
  /** Message en attente que la place des messages courts se libère. */
  private pending = '';
  private lap = 1;
  private tight = false;

  constructor(
    layer: HTMLElement,
    private readonly say: (text: string, duration: number) => void,
  ) {
    this.note = document.createElement('div');
    this.note.className = 'hud-team-note hidden';
    layer.appendChild(this.note);
  }

  bind(race: RaceManager, pid: number): void {
    this.watch.reset();
    this.tight = false;
    this.lap = 1;
    const team = race.teams ? race.racers[pid]?.team : undefined;
    // Sans feux (tests, reprise) : la phrase du départ passe en message court.
    this.pending = team && race.skippedCountdown ? startLine(team) : '';
    this.setNote(team && !race.skippedCountdown ? startLine(team) : '', 'start');
  }

  private setNote(text: string, kind = ''): void {
    if (text === this.noteText) return;
    this.noteText = text;
    setText(this.note, text);
    this.note.dataset.kind = kind;
    this.note.classList.toggle('hidden', text === '');
  }

  /** `free` : aucun message court à l'écran. */
  update(race: RaceManager, me: RacerState, free: boolean): void {
    if (race.phase === 'countdown') return;
    const done = me.finished && race.phase !== 'finished' && !race.resultsVisible;
    if (!me.finished || !done) this.setNote('');
    else if (free) this.setNote(voteLine(teamPoints(me.rank)), 'vote');
    if (me.finished || race.phase !== 'racing') {
      this.pending = '';
      return;
    }
    const g = teamScore(race.racers, 'gauche');
    const d = teamScore(race.racers, 'droite');
    const lead = this.watch.update(race.raceTime, g, d);
    if (lead) this.pending = leadLine(lead);
    if (me.lap !== this.lap) {
      this.lap = me.lap;
      this.tight = me.lap === race.laps && race.laps > 1;
    }
    if (!free) return;
    if (this.pending) {
      this.say(this.pending, TEAM_MSG_TIME);
      this.pending = '';
    } else if (this.tight) {
      this.tight = false;
      if (Math.abs(g - d) <= TEAM_GAP_CLOSE) this.say(TEAM_TEXTS.tight, TEAM_MSG_TIME);
    }
  }
}

/**
 * Tableau final : titre, phrases, puis une colonne par camp. Avant `finalize()`, seuls les arrivés sont comptés, sans
 * vainqueur. `locals` : joueurs de ce poste (un ou deux). Les portraits se posent dans `.tm-faces` (`TeamBoard`).
 */
export function teamResults(race: RaceManager, locals: readonly RacerState[]): { title: string; html: string; won: TeamId | null } {
  const final = race.phase === 'finished';
  const duo = locals.length > 1;
  const total: Record<TeamId, number> = { gauche: 0, droite: 0 };
  const rows: Record<TeamId, string> = { gauche: '', droite: '' };
  for (const id of race.order) {
    const r = race.racers[id];
    if (!r.team) continue;
    if (r.finished) total[r.team] += teamPoints(r.rank);
    const j = locals.indexOf(r);
    const tag = duo && j >= 0 ? ` <span class="ptag p${j + 1}">${playerTag(j)}</span>` : '';
    // En ligne : nom de famille et pseudo pour les joueurs des autres postes.
    const family = esc(familyName(r.character));
    const who = r.isPlayer && j < 0 && r.displayName ? `${family} <span class="tm-who">${esc(playerName(r.displayName))}</span>` : `<span class="tm-full">${esc(r.character.name)}</span><span class="tm-family">${family}</span>${tag}`;
    const time = r.finished ? `${race.isEstimated(id) ? '~' : ''}${formatTime(r.finishTime)}` : tr('hud.racing');
    rows[r.team] += `<tr class="${j >= 0 ? `me${j > 0 ? ' me-2' : ''}` : ''}"><td>${ordinal(r.rank)}</td><td class="tm-driver">${who}</td><td>${time}</td><td>${r.finished ? teamPoints(r.rank) : '…'}</td></tr>`;
  }
  const won: TeamId = total.gauche > total.droite ? 'gauche' : 'droite';
  const lines: string[] = [];
  if (final) {
    lines.push(`<p class="tm-line">${gapLine(total[won] - total[otherTeam(won)])}</p>`);
    const lost = locals.filter((r) => r.team !== won);
    // Deux adversaires sur le même écran : la consolation ne s'adresse qu'au battu.
    if (lost.length > 0) lines.push(`<p class="tm-line tm-lost">${duo && lost.length === 1 ? tr('net.fin.who', { tag: playerTag(locals.indexOf(lost[0])) }) : ''}${TEAM_TEXTS.lost}</p>`);
  } else if (locals.length > 0 && locals.every((r) => r.finished)) {
    lines.push(`<p class="tm-line">${voteLine(teamPoints(locals[0].rank), duo ? teamPoints(locals[1].rank) : undefined)}</p>`);
  }
  const cols = TEAM_IDS.map(
    (t) =>
      `<section class="tm-col ${t}${final && t === won ? ' won' : ''}"><h2>${teamChip(t)} ${TEAM_NAMES[t]}</h2><table><tbody>${rows[t]}</tbody><tfoot><tr><td colspan="3">${TEAM_TEXTS.total}</td><td data-testid="team-total-${t}">${total[t]}</td></tr></tfoot></table></section>`,
  ).join('');
  const head = `<div class="tm-head">${final ? `<div class="tm-faces ${won}"></div>` : ''}<div class="tm-lines">${lines.join('')}</div></div>`;
  return { title: final ? winTitle(won) : TEAM_TEXTS.counting, html: `${head}<div class="tm-cols">${cols}</div>`, won: final ? won : null };
}

const CONFETTI = 56;

/** Tableau final affiché : ne réécrit que ce qui change, pose les quatre portraits du camp gagnant et lance les confettis. */
export class TeamBoard {
  private html = '';
  private faces: HTMLElement[] = [];
  private confetti: HTMLElement | null = null;

  constructor(
    private readonly overlay: HTMLElement,
    private readonly title: HTMLElement,
    private readonly table: HTMLElement,
  ) {}

  reset(): void {
    this.html = '';
    this.faces = [];
    this.confetti?.remove();
    this.confetti = null;
  }

  render(race: RaceManager, locals: readonly RacerState[]): void {
    const t = teamResults(race, locals);
    if (t.html === this.html) return;
    this.html = t.html;
    setText(this.title, t.title);
    this.table.innerHTML = t.html;
    if (!t.won) return;
    if (this.faces.length === 0) {
      for (const id of race.order) if (race.racers[id].team === t.won) this.faces.push(face(race.racers[id]));
      this.throwConfetti(t.won);
    }
    this.table.querySelector('.tm-faces')?.append(...this.faces);
  }

  /** Papiers à la couleur du camp et blancs, dont des chevrons, derrière le tableau. Rien en « mouvements réduits ». */
  private throwConfetti(won: TeamId): void {
    if (reducedMotionActive()) return;
    const c = document.createElement('div');
    c.className = `tm-confetti ${won}`;
    c.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < CONFETTI; i++) {
      const p = document.createElement('i');
      if (i % 4 === 0) p.textContent = TEAM_CHEVRONS[won];
      p.style.cssText = `left:${(Math.random() * 100).toFixed(1)}%;--d:${(Math.random() * 1.4).toFixed(2)}s;--t:${(2.4 + Math.random() * 1.8).toFixed(2)}s;--x:${Math.round(Math.random() * 160 - 80)}px;--r:${Math.round(360 + Math.random() * 720)}deg`;
      c.appendChild(p);
    }
    this.overlay.prepend(c);
    this.confetti = c;
  }
}

function face(r: RacerState): HTMLElement {
  const f = document.createElement('div');
  f.className = 'tm-face';
  f.setAttribute('role', 'img');
  f.setAttribute('aria-label', r.character.name);
  const c = driverPortrait(r.character);
  if (c) f.appendChild(c);
  return f;
}
