/**
 * Mode Relais (docs/mode-relais.md §7) — jauge de témoin, pilote suivant, rôles à deux, messages de passage, tableau
 * final. N'écrit dans le DOM que si une valeur change ; la jauge lit `RelaisHandoff`, qui décide seul du résultat.
 */
import type { CharacterDef, RelaisStep } from '../core/types';
import type { RaceManager } from '../core/RaceManager';
import type { RelaisCrew } from '../core/relais';
import { formatTime } from '../core/LapTimer';
import { familyName } from '../data/characters';
import * as T from '../physics/tuning';
import { setText } from './dom';
import { driverPortrait } from './driverPortrait';
import { isTouchUi } from './Hud';
import type { PadButtons } from '../core/padLabels';
import { ordinal } from '../i18n';
import { playerTag } from '../i18n/names';
import { announceDuoText, announceText, announceTouchText, passedText, RELAIS_TEXTS, resultTitle, ROLE_TEXTS, startText, teamName } from './relaisTexts';
import './relais.css';

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/** Durée représentée par la jauge (s) : de l'ouverture de la zone à sa fermeture. */
const SPAN = T.RELAIS_ZONE_TIME + T.RELAIS_WINDOW_AFTER;
const pct = (s: number): string => `${((s / SPAN) * 100).toFixed(1)}%`;

export class RelaisHud {
  /** Touche Objet affichée de chaque joueur (à deux), ou du seul joueur. */
  readonly keys: [string, string] = ['X', 'X'];
  /** Manette en main, par joueur. */
  readonly pads: [PadButtons | null, PadButtons | null] = [null, null];
  private readonly gauge: HTMLElement;
  private readonly cursor: HTMLElement;
  private readonly roles: HTMLElement;
  private readonly next: HTMLElement;
  private readonly nextName: HTMLElement;
  private readonly badge: HTMLElement;
  private readonly note: HTMLElement;
  /** Portraits des deux pilotes, prêts d'avance. */
  private faces: (HTMLElement | null)[] = [];
  private noteText = '';
  private noteLeft = 0;
  private open = false;
  private x = -1;
  private state = '';
  private roleKey = '';
  private nextShown = -2;
  private on = false;
  private crewed = false;

  constructor(
    private readonly layer: HTMLElement,
    items: HTMLElement,
    slot: HTMLElement,
  ) {
    const add = (cls: string, to: HTMLElement): HTMLElement => {
      const e = document.createElement('div');
      e.className = cls;
      to.appendChild(e);
      return e;
    };
    this.roles = add('rl-roles hidden', layer);
    this.gauge = add('rl-gauge hidden', layer);
    this.gauge.dataset.testid = 'relais-gauge';
    const win = add('rl-win', this.gauge);
    win.style.left = pct(T.RELAIS_ZONE_TIME - T.RELAIS_WINDOW_BEFORE);
    add('rl-line', this.gauge).style.left = pct(T.RELAIS_ZONE_TIME);
    this.cursor = add('rl-cursor', this.gauge);
    this.next = add('rl-next hidden', items);
    this.next.dataset.testid = 'relais-next';
    this.nextName = add('rl-next-name', this.next);
    this.badge = add('rl-badge hidden', slot);
    this.note = add('rl-note hidden', layer);
    this.note.dataset.testid = 'relais-note';
  }

  bind(race: RaceManager, crewed: boolean): void {
    this.on = race.relais;
    this.crewed = crewed && race.relais;
    this.layer.classList.toggle('relais', this.on);
    this.layer.classList.toggle('relais-duo', this.crewed);
    this.gauge.classList.add('hidden');
    this.open = false;
    this.roles.classList.toggle('hidden', !this.crewed);
    this.badge.classList.toggle('hidden', !this.crewed);
    this.roleKey = '';
    this.nextShown = -2;
    this.setNote('');
    for (const f of this.faces) f?.remove();
    this.faces = [];
    const s = race.player.relais;
    if (!s) {
      this.next.classList.add('hidden');
      return;
    }
    this.faces = s.drivers.map((c) => {
      const p = driverPortrait(c);
      if (!p) return null;
      p.classList.add('rl-face');
      this.next.prepend(p);
      return p;
    });
    this.setNote(startText(s), race.skippedCountdown ? T.RELAIS_MSG_TIME : Infinity, race.skippedCountdown ? '' : 'start');
  }

  /** Touche à montrer pour le joueur `p`. */
  private key(p: number): string {
    return this.pads[p]?.left ?? this.keys[p];
  }

  /** Étape du témoin du joueur. */
  onStep(step: RelaisStep, race: RaceManager): void {
    const s = race.player.relais;
    if (!s) return;
    const other = s.active === 0 ? 1 : 0;
    if (step === 'announce') {
      const name = familyName(s.drivers[other]);
      this.setNote(this.crewed ? announceDuoText(other + 1, this.key(other)) : isTouchUi() && !this.pads[0] ? announceTouchText(name) : announceText(name, this.key(0)), T.RELAIS_ANNOUNCE_TIME - T.RELAIS_ZONE_TIME);
    } else if (step === 'ok') this.setNote(RELAIS_TEXTS.ok, T.RELAIS_MSG_TIME, 'ok');
    else if (step === 'early') this.setNote(RELAIS_TEXTS.early, T.RELAIS_MSG_TIME);
    else if (step === 'none') this.setNote(passedText(familyName(s.drivers[s.active])), T.RELAIS_MSG_TIME);
  }

  blocked(): void {
    this.setNote(RELAIS_TEXTS.blocked, T.RELAIS_MSG_TIME);
  }

  private setNote(text: string, time = 0, kind = ''): void {
    this.noteLeft = time;
    if (text === this.noteText) return;
    this.noteText = text;
    setText(this.note, text);
    this.note.dataset.kind = kind;
    this.note.classList.toggle('hidden', text === '');
    this.layer.classList.toggle('rl-noting', text !== '');
  }

  update(dt: number, race: RaceManager, crew: RelaisCrew | null): void {
    if (!this.on) return;
    const me = race.player;
    const s = me.relais;
    const h = race.handoffOf(0);
    if (!s || !h) return;
    if (this.noteText) {
      if (race.phase === 'countdown') this.noteLeft = 0.8; // la phrase du départ reste pendant les feux, et un peu après
      else this.noteLeft -= dt;
      if (this.noteLeft <= 0) this.setNote('');
    }
    const open = h.zone && !me.finished;
    if (open !== this.open) {
      this.open = open;
      this.gauge.classList.toggle('hidden', !open);
      this.layer.classList.toggle('rl-open', open);
    }
    if (open) {
      const t = h.sinceLine >= 0 ? T.RELAIS_ZONE_TIME + h.sinceLine : T.RELAIS_ZONE_TIME - h.eta;
      const x = Math.round(Math.min(1, Math.max(0, t / SPAN)) * 200) / 2;
      if (x !== this.x) this.cursor.style.transform = `translateX(${(this.x = x)}%)`;
      const st = h.result ?? '';
      if (st !== this.state) this.gauge.dataset.result = this.state = st;
    }
    // Pilote suivant : plus personne n'attend au dernier tour.
    const next: -1 | 0 | 1 = me.finished || me.lap >= race.laps ? -1 : s.active === 0 ? 1 : 0;
    if (next !== this.nextShown) {
      this.nextShown = next;
      this.next.classList.toggle('hidden', next < 0);
      for (let i = 0; i < this.faces.length; i++) this.faces[i]?.classList.toggle('hidden', i !== next);
      if (next !== -1) this.nextName.innerHTML = `<small>${RELAIS_TEXTS.next}</small> ${esc(familyName(s.drivers[next]))}`;
    }
    if (crew) this.showRoles(crew);
  }

  private showRoles(crew: RelaisCrew): void {
    const k = `${crew.driver}${crew.holder}${this.key(crew.holder)}`;
    if (k === this.roleKey) return;
    this.roleKey = k;
    const tag = (p: number): string => `<b class="p${p + 1}">${playerTag(p)}</b>`;
    // Pendant les 0,2 s qui suivent la ligne, le nouveau conducteur tient encore la touche du témoin.
    this.roles.innerHTML = `${tag(crew.driver)} ${ROLE_TEXTS.drives} <span>·</span> ${tag(crew.driver === 0 ? 1 : 0)} ${ROLE_TEXTS.holds}`;
    this.badge.innerHTML = `${tag(crew.holder)}<kbd>${esc(this.key(crew.holder))}</kbd>`;
  }
}

const full = (c: CharacterDef): string => `<span class="rl-full">${esc(c.name)}</span><span class="rl-family">${esc(familyName(c))}</span>`;

/** Tableau final : titre et lignes (place, duo, pilotes, temps, témoins réussis). */
export function relaisResults(race: RaceManager): { title: string; html: string } {
  const passes = race.laps - 1;
  let rows = '';
  for (const id of race.order) {
    const r = race.racers[id];
    const s = r.relais;
    if (!s) continue;
    const time = r.finished ? `${race.isEstimated(id) ? '~' : ''}${formatTime(r.finishTime)}` : RELAIS_TEXTS.running;
    rows += `<tr class="${r.isPlayer ? 'me' : ''}"><td>${ordinal(r.rank)}</td><td class="rl-team">${esc(teamName(s))}</td><td class="rl-duo">${full(s.drivers[0])} · ${full(s.drivers[1])}</td><td>${time}</td><td class="rl-batons" title="${RELAIS_TEXTS.batons}">🤝 ${s.success}/${passes}</td></tr>`;
  }
  return { title: resultTitle(race.player.rank), html: `<table><tbody>${rows}</tbody></table>` };
}
