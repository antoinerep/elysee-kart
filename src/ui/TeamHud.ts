/**
 * Mode Coalitions (DESIGN §17.7) — bandeau de score du HUD et tableau final sur deux colonnes.
 * Le bandeau montre le score « si la course s'arrêtait maintenant » ; il n'écrit dans le DOM que si un score change.
 */
import type { RacerState, TeamId } from '../core/types';
import type { RaceManager } from '../core/RaceManager';
import { formatTime } from '../core/LapTimer';
import { otherTeam, TEAM_IDS, teamPoints, teamScore } from '../core/teams';
import { TEAM_COLORS, TEAM_SCORE_REFRESH } from '../physics/tuning';
import { familyName } from '../data/characters';
import { setText } from './dom';
import { gapLine, TEAM_CHEVRONS, TEAM_NAMES, TEAM_SHORT, TEAM_TEXTS, teamChip, winTitle } from './teamTexts';
import './teams.css';

for (const t of TEAM_IDS) if (typeof document !== 'undefined') document.documentElement?.style?.setProperty?.(`--team-${t}`, TEAM_COLORS[t]);

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

export class TeamBand {
  readonly root: HTMLElement;
  private readonly sides: Record<TeamId, HTMLElement>;
  private readonly scores: Record<TeamId, HTMLElement>;
  private readonly shown: Record<TeamId, number> = { gauche: -1, droite: -1 };
  private timer = 0;
  private visible = false;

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
    const [gs, gn] = side('gauche');
    add('span', 'tm-dash', this.root, '–');
    const [ds, dn] = side('droite');
    this.sides = { gauche: gs, droite: ds };
    this.scores = { gauche: gn, droite: dn };
  }

  bind(mine: TeamId | undefined): void {
    this.timer = 0;
    this.shown.gauche = this.shown.droite = -1;
    for (const t of TEAM_IDS) this.sides[t].classList.toggle('mine', t === mine);
    this.show(false);
  }

  private show(on: boolean): void {
    if (on === this.visible) return;
    this.visible = on;
    this.root.classList.toggle('hidden', !on);
  }

  /** `on` : faux pendant les feux de départ, qui occupent la même place. */
  update(dt: number, racers: readonly RacerState[], on: boolean): void {
    this.show(on);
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

/** Tableau final : titre, phrase, puis une colonne par camp. Avant `finalize()`, seuls les arrivés sont comptés, sans vainqueur. */
export function teamResults(race: RaceManager, mine: TeamId | undefined): { title: string; html: string } {
  const final = race.phase === 'finished';
  const total: Record<TeamId, number> = { gauche: 0, droite: 0 };
  const rows: Record<TeamId, string> = { gauche: '', droite: '' };
  for (const id of race.order) {
    const r = race.racers[id];
    if (!r.team) continue;
    if (r.finished) total[r.team] += teamPoints(r.rank);
    const time = r.finished ? `${race.isEstimated(id) ? '~' : ''}${formatTime(r.finishTime)}` : 'en course…';
    rows[r.team] += `<tr class="${r.isPlayer ? 'me' : ''}"><td>${r.rank === 1 ? '1er' : `${r.rank}e`}</td><td class="tm-driver"><span class="tm-full">${esc(r.character.name)}</span><span class="tm-family">${esc(familyName(r.character))}</span></td><td>${time}</td><td>${r.finished ? teamPoints(r.rank) : '…'}</td></tr>`;
  }
  const won: TeamId = total.gauche > total.droite ? 'gauche' : 'droite';
  const lines = final ? `<p class="tm-line">${gapLine(total[won] - total[otherTeam(won)])}</p>${mine && mine !== won ? `<p class="tm-line tm-lost">${TEAM_TEXTS.lost}</p>` : ''}` : '';
  const cols = TEAM_IDS.map(
    (t) =>
      `<section class="tm-col ${t}${final && t === won ? ' won' : ''}"><h2>${teamChip(t)} ${TEAM_NAMES[t]}</h2><table><tbody>${rows[t]}</tbody><tfoot><tr><td colspan="3">${TEAM_TEXTS.total}</td><td data-testid="team-total-${t}">${total[t]}</td></tr></tfoot></table></section>`,
  ).join('');
  return { title: final ? winTitle(won) : TEAM_TEXTS.counting, html: `${lines}<div class="tm-cols">${cols}</div>` };
}
