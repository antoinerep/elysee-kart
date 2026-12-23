/**
 * Mode Conjugaison à l'écran (docs/mode-conjugaison.md §9.2, §9.5, §9.6) : bandeau de la question, score, mode d'emploi du
 * premier départ, bilan. Ne fait que lire `ConjugaisonMode`. Le texte n'est écrit qu'au changement de question ou de
 * résultat ; entre deux, seules la barre de temps et la voie actuelle changent, sans allocation.
 */
import type { RaceManager } from '../core/RaceManager';
import { ordinal, t } from '../i18n';
import * as T from '../physics/tuning';
import { setText } from '../ui/dom';
import type { ConjResult, ConjugaisonMode } from './ConjugaisonMode';
import type { Question } from './questions';
import { loadConj, updateConj } from './store';
import { CONJ_TEXTS, mention, questionText, resultText, reviewLines } from './texts';
import './conjugaison.css';

const MAX_LANES = 3;
/** Barre de temps : positions écrites d'avance, pour ne créer aucune chaîne en course. */
const BAR_STEPS = 120;
const BAR: readonly string[] = Array.from({ length: BAR_STEPS + 1 }, (_, i) => `scaleX(${(i / BAR_STEPS).toFixed(4)})`);

/** Mêmes formes qu'aux portiques : ● à gauche, ▲ au milieu, ■ à droite (● et ■ à deux voies). */
const SHAPES = [
  '<circle cx="12" cy="12" r="10"/>',
  '<path d="M12 2 23 22H1z"/>',
  '<rect x="2.5" y="2.5" width="19" height="19"/>',
].map((d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`);
export const laneShape = (lane: number, lanes: number): number => (lane === 0 ? 0 : lane === lanes - 1 ? 2 : 1);
/** Petit kart vu de dos, sous la case de la voie actuelle. */
const KART = '<svg class="cj-kart" viewBox="0 0 32 16" aria-hidden="true"><rect x="0" y="5" width="7" height="11" rx="2"/><rect x="25" y="5" width="7" height="11" rx="2"/><path d="M6 9h20v4H6zM10 6h12v8H10z"/><circle cx="16" cy="3.5" r="3.5"/></svg>';

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

interface Cell {
  readonly root: HTMLElement;
  readonly shape: HTMLElement;
  readonly text: HTMLElement;
}

export class ConjugaisonHud {
  private readonly banner: HTMLElement;
  private readonly head: HTMLElement;
  private readonly question: HTMLElement;
  private readonly note: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly answers: HTMLElement;
  private readonly cells: Cell[] = [];
  private readonly score: HTMLElement;
  private readonly help: HTMLElement;
  private mode: ConjugaisonMode | null = null;
  private shownQuestion: Question | null = null;
  private shownResult: ConjResult | null = null;
  private lane = -2;
  private step = -1;
  private judged = -1;
  private helping = false;

  /** `pos` : bloc de la position, qui porte aussi le score. */
  constructor(layer: HTMLElement, pos: HTMLElement) {
    const add = (cls: string, to: HTMLElement): HTMLElement => {
      const e = document.createElement('div');
      e.className = cls;
      to.appendChild(e);
      return e;
    };
    const box = add('cj-zone', layer);
    this.banner = add('cj-banner hidden', box);
    this.banner.dataset.testid = 'conj-banner';
    this.head = add('cj-head', this.banner);
    this.head.setAttribute('role', 'status');
    this.note = add('cj-note', this.head);
    this.question = add('cj-question', this.head);
    this.bar = add('cj-bar-fill', add('cj-bar', this.banner));
    this.answers = add('cj-answers', this.banner);
    this.answers.lang = 'fr';
    for (let i = 0; i < MAX_LANES; i++) {
      const root = add('cj-answer', this.answers);
      const face = add('cj-face', root);
      this.cells.push({ root, shape: add('cj-shape', face), text: add('cj-text', face) });
      root.insertAdjacentHTML('beforeend', KART);
    }
    this.help = add('cj-help hidden', layer);
    this.help.dataset.testid = 'conj-help';
    this.help.innerHTML = `<b>${CONJ_TEXTS.start1}</b><span>${CONJ_TEXTS.start2}</span>`;
    this.score = add('cj-score hidden', pos);
    this.score.dataset.testid = 'conj-score';
  }

  bind(race: RaceManager): void {
    const m = (this.mode = race.conjugaison);
    this.shownQuestion = null;
    this.shownResult = null;
    this.lane = -2;
    this.step = this.judged = -1;
    this.banner.classList.add('hidden');
    this.score.classList.toggle('hidden', !m);
    this.helping = m !== null && !race.demo && !race.skippedCountdown && !loadConj().seen;
    this.help.classList.toggle('hidden', !this.helping);
    if (this.helping) updateConj({ seen: true });
    if (!m) return;
    this.banner.dataset.group = m.level === 'ce2' ? 'ce2' : 'autres';
    this.banner.style.setProperty('--lanes', String(m.lanes));
    for (let i = 0; i < MAX_LANES; i++) {
      this.cells[i].root.classList.toggle('hidden', i >= m.lanes);
      if (i < m.lanes) this.cells[i].shape.innerHTML = SHAPES[laneShape(i, m.lanes)];
    }
    this.update(race);
  }

  update(race: RaceManager): void {
    const m = this.mode;
    if (!m) return;
    if (this.helping && race.phase !== 'countdown') {
      this.helping = false;
      this.help.classList.add('hidden');
    }
    const result = m.messageTime > 0 && !race.resultsVisible ? m.last : null;
    const question = result ? result.question : m.visible && !race.resultsVisible ? m.question : null;
    if (question !== this.shownQuestion || result !== this.shownResult) this.paint(question, result);
    if (question && !result) {
      const step = Math.round(Math.max(0, Math.min(1, m.timeLeft / m.readTime)) * BAR_STEPS);
      if (step !== this.step) this.bar.style.transform = BAR[(this.step = step)];
      if (m.lane !== this.lane) this.showLane(m.lane);
    }
    if (m.history.length !== this.judged) {
      this.judged = m.history.length;
      this.score.classList.toggle('hidden', this.judged === 0);
      setText(this.score, `✓ ${m.correct}/${this.judged} · ${t('conj.score', { n: m.streak })}`);
      this.score.setAttribute('aria-label', t('conj.scoreLabel', { ok: m.correct, n: this.judged, streak: m.streak }));
    }
  }

  private showLane(lane: number): void {
    this.lane = lane;
    for (let i = 0; i < MAX_LANES; i++) this.cells[i].root.classList.toggle('here', i === lane);
  }

  private paint(q: Question | null, r: ConjResult | null): void {
    if (q && q !== this.shownQuestion) {
      let word = 1;
      let full = 1;
      for (let i = 0; i < q.answers.length; i++) {
        const text = q.answers[i].text.replace(/'/g, '’');
        setText(this.cells[i].text, text);
        full = Math.max(full, text.length);
        for (const w of text.split(' ')) word = Math.max(word, w.length);
      }
      this.banner.style.setProperty('--word', String(word));
      this.banner.style.setProperty('--full', String(full));
      this.banner.classList.toggle('phrases', full > word);
    }
    this.shownQuestion = q;
    this.shownResult = r;
    this.banner.classList.toggle('hidden', q === null);
    if (!q) return;
    const text = r ? resultText(r, T.CONJ_STREAK_MIN) : questionText(q);
    if (r) this.question.removeAttribute('lang');
    else this.question.lang = 'fr';
    setText(this.question, text);
    this.banner.style.setProperty('--len', String(text.length));
    const note = r ? '' : [q.retry ? CONJ_TEXTS.retry : '', q.instruction?.replace(/'/g, '’') ?? ''].filter(Boolean).join(' ');
    setText(this.note, note);
    this.note.classList.toggle('hidden', note === '');
    this.banner.classList.toggle('sentence', !r && q.instruction !== undefined);
    this.banner.dataset.result = r?.outcome ?? '';
    for (let i = 0; i < q.answers.length; i++) {
      this.cells[i].root.classList.toggle('right', r !== null && i === q.correctLane);
      this.cells[i].root.classList.toggle('wrong', r?.outcome === 'ko' && i === r.lane);
    }
    this.showLane(r ? r.lane : (this.mode?.lane ?? -1));
  }
}

/** Bilan de fin de course : place, mention, score, puis chaque faute corrigée avec son aide. */
export function conjResults(race: RaceManager, m: ConjugaisonMode, newRecord: boolean): { title: string; html: string } {
  const total = m.history.length;
  const title = t('hud.finish', { rank: ordinal(race.player.rank) });
  if (total === 0) return { title, html: `<p class="cj-mention">${t('conj.none')}</p>` };
  let html = `<p class="cj-mention">${mention(m.correct, total)}</p>
    <p class="cj-total"><b>${t('conj.result', { ok: m.correct, n: total })}</b><span>${t('conj.bestStreak', { n: m.bestStreak })}</span></p>`;
  if (newRecord) html += `<p class="cj-record" data-testid="conj-record">🏅 ${t('conj.newRecord')}</p>`;
  const lines = reviewLines(m.history);
  if (lines.length === 0) return { title, html: `${html}<p class="cj-nothing">${t('conj.nothing')}</p>` };
  html += `<h2>${t('conj.review')}</h2><ul class="cj-review" tabindex="-1">`;
  for (const l of lines) {
    const wrong = l.wrong === null ? '<span class="cj-wrong">—</span>' : `<span class="cj-wrong">✗ <s>${esc(l.wrong)}</s></span>`;
    html += `<li><div lang="fr"><span class="cj-q">${esc(questionText(l.question))}</span> <span class="cj-fix">${wrong} → <b>✓ ${esc(l.right)}</b></span></div><small><span lang="fr">${esc(l.hint)}</span>${l.caught ? ` <em>${t('conj.caught')}</em>` : ''}</small></li>`;
  }
  return { title, html: `${html}</ul>` };
}
