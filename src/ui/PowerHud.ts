/**
 * v0.2.3 — Lisibilité des pouvoirs côté HUD (retour PO « on ne comprend pas ce que font les pouvoirs ») :
 * Placement (retour PO « les bandeaux gênent la vue ») : rien dans la zone de vision protégée (hudPrefs.PROTECTED_ZONE) —
 * bandeaux compacts en haut à gauche sous le chrono, fiche réduite à droite, sous-titres tout en bas (1 ligne).
 * - bandeau d'action quand le JOUEUR utilise un pouvoir : icône + nom + effet en clair ;
 * - bandeau de conséquence quand le joueur est touché (qui, quoi, effet chiffré) ou touche quelqu'un ;
 * - fiche « Pouvoir » à la 1re rencontre (objet reçu / jauge de signature pleine), non bloquante, mémorisée
 *   dans localStorage (`elysee-kart.seenPowers`) ;
 * - journal (bas droite, 3 lignes) ;
 * - sous-titres de voix (bas centre) : `showSubtitle(speaker, text, dur)`.
 * Éléments DOM pré-alloués ; écritures seulement sur événement ; minuteries décomptées dans `update`.
 */
import type { CharacterDef, GameEffect, GameEvent, RacerState } from '../core/types';
import type { RaceManager } from '../core/RaceManager';
import { lastNameOf } from '../data/characters';
import { effectText, FAMILY_COLORS, FAMILY_LABELS, ITEM_POWERS, itemFromLabel, powerByKey, powerIconHtml, signaturePower, type PowerInfo } from './powers';
import { t } from '../i18n';
import { eventLabel } from '../i18n/labels';
import { TEAM_NAMES } from './teamTexts';
import { TRAHISON_MSG_TIME } from '../physics/tuning';
import { replayAnimation } from './dom';

export const ACTION_BANNER_TIME = 1.8;
export const HIT_BANNER_TIME = 2.2;
export const POWER_CARD_TIME = 3;
export const JOURNAL_LINES = 3;
export const JOURNAL_LINE_TIME = 6;
export const SEEN_POWERS_KEY = 'elysee-kart.seenPowers';
/** Messages « compacts » (défaut) : bandeaux plus brefs (s). */
export const ACTION_BANNER_TIME_COMPACT = 1.4;
export const HIT_BANNER_TIME_COMPACT = 1.8;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;'));
}

function loadSeen(): Set<string> {
  try {
    const raw = localStorage.getItem(SEEN_POWERS_KEY);
    const arr: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

/** Effet subi lu sur le kart de la victime si l'événement n'en porte pas (rétro-compatibilité). */
function effectFromKart(r: RacerState): GameEffect | null {
  const k = r.kart as unknown as { spinoutTime?: number; slipTime?: number; slowTime?: number; slowMult?: number };
  if ((k.spinoutTime ?? 0) > 0) return { kind: 'spinout', duration: k.spinoutTime ?? 0 };
  if ((k.slipTime ?? 0) > 0) return { kind: 'slip', duration: k.slipTime ?? 0 };
  if ((k.slowTime ?? 0) > 0 && (k.slowMult ?? 1) < 1) return { kind: 'slow', duration: k.slowTime ?? 0, mult: k.slowMult };
  return null;
}

export class PowerHud {
  private readonly action: HTMLElement;
  private readonly actionIcon: HTMLElement;
  private readonly actionText: HTMLElement;
  private readonly hit: HTMLElement;
  private readonly hitText: HTMLElement;
  private readonly card: HTMLElement;
  private readonly journal: HTMLElement;
  private readonly journalRows: HTMLElement[] = [];
  private readonly journalAge: number[] = [];
  private readonly subtitle: HTMLElement;
  private readonly subSpeaker: HTMLElement;
  private readonly subText: HTMLElement;
  private actionTime = 0;
  private hitTime = 0;
  /** Bandeau de conséquence affiché : 2 = le joueur est visé, 1 = il a agi, 0 = affaire des autres. */
  private hitLevel = 0;
  /** Le sous-titre affiché n'est qu'une pique. */
  private subQuip = false;
  private cardTime = 0;
  private subTime = 0;
  private readonly seen: Set<string>;
  private sigWasReady = false;
  /** Touches affichées dans la fiche « Pouvoir » (écran partagé : celles du joueur suivi). */
  keyLabels = { item: 'X / Ctrl', sig: 'C / Y' };
  /** Manette en main : ses boutons, même sur téléphone. */
  pad = false;
  /** Écran partagé à deux : la Veste Retournée dit aux deux joueurs s'ils sont désormais alliés. */
  duo = false;
  /** Densité des messages (Graphismes) : `minimum` coupe bandeaux, fiche et sous-titres. */
  mode: 'full' | 'compact' | 'minimum' = 'compact';
  /** Derniers textes affichés (tests e2e / debug). */
  lastAction = '';
  lastHit = '';
  lastCard = '';
  lastSubtitle = '';

  constructor(
    layer: HTMLElement,
    root: HTMLElement,
    private readonly characters: readonly CharacterDef[],
    /** Id du concurrent suivi (écran partagé : 1 pour J2). */
    private readonly pid = 0,
  ) {
    const banners = el('div', 'pw-banners', layer);
    this.action = el('div', 'pw-banner pw-action hidden', banners);
    this.actionIcon = el('span', 'pw-banner-icon', this.action);
    this.actionText = el('span', 'pw-banner-text', this.action);
    this.hit = el('div', 'pw-banner pw-hit hidden', banners);
    this.hitText = el('span', 'pw-banner-text', this.hit);
    this.card = el('div', 'pw-card hidden', layer);
    this.journal = el('div', 'pw-journal', layer);
    for (let i = 0; i < JOURNAL_LINES; i++) {
      this.journalRows.push(el('div', 'pw-journal-row hidden', this.journal));
      this.journalAge.push(0);
    }
    this.subtitle = el('div', 'pw-subtitle hidden', root);
    this.subSpeaker = el('b', 'pw-sub-speaker', this.subtitle);
    this.subText = el('span', 'pw-sub-text', this.subtitle);
    this.seen = loadSeen();
  }

  /** Nouvelle course : tout est masqué. */
  reset(): void {
    this.actionTime = this.hitTime = this.cardTime = 0;
    this.action.classList.add('hidden');
    this.hit.classList.add('hidden');
    this.card.classList.add('hidden');
    for (let i = 0; i < JOURNAL_LINES; i++) {
      this.journalRows[i].classList.add('hidden');
      this.journalAge[i] = 0;
    }
    this.sigWasReady = false;
  }

  /** Le joueur vient d'être visé : le bandeau qui dit par qui est à l'écran. */
  get danger(): boolean {
    return this.hitTime > 0 && this.hitLevel === 2;
  }

  /** Retire le sous-titre s'il ne porte qu'une pique. */
  dropQuip(): void {
    if (this.subQuip && this.subTime > 0) this.subTime = 1e-6;
  }

  /** Sous-titre de voix (bas centre). `dur` en secondes. */
  showSubtitle(speaker: string, text: string, dur = 2.5, quip = false): void {
    this.subQuip = quip;
    const who = speaker ? t('pw.speaker', { who: speaker }) : '';
    this.subSpeaker.textContent = who;
    this.subText.textContent = text;
    this.subtitle.classList.remove('hidden');
    this.subTime = Math.max(0.5, dur);
    this.lastSubtitle = who ? `${who} ${text}` : text;
  }

  /** Pouvoirs déjà présentés (fiche) — debug. */
  get seenPowers(): string[] {
    return [...this.seen];
  }

  private powerOf(e: GameEvent, r: RacerState | undefined): PowerInfo | null {
    const p = powerByKey(e.power, this.characters);
    if (p) return p;
    if (e.type === 'signature' && r) return signaturePower(r.character);
    const k = itemFromLabel(e.label);
    return k ? ITEM_POWERS[k] : null;
  }

  /** `text` : effet propre à une variante du pouvoir, à la place de l'effet habituel. */
  showAction(p: PowerInfo, text = p.action): void {
    this.actionIcon.innerHTML = powerIconHtml(p, 34);
    const txt = `${p.name.toUpperCase()} — ${text}`;
    // Compacts : le bandeau « touché » garde la place, il dit par qui et pour combien de temps.
    if (this.mode === 'compact' && this.danger) this.front(this.hit, this.action);
    else this.front(this.action, this.hit);
    this.actionText.textContent = txt;
    this.action.style.setProperty('--fam', FAMILY_COLORS[p.family]);
    this.action.classList.remove('hidden');
    replayAnimation(this.action, [{ transform: 'translateX(-12px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 160, easing: 'ease-out' });
    this.actionTime = this.mode === 'full' ? ACTION_BANNER_TIME : ACTION_BANNER_TIME_COMPACT;
    this.lastAction = txt;
  }

  /** Petites vues (téléphone, écran partagé) : un bandeau à la fois, le plus récent (classe lue par hudLayout.css). */
  private front(shown: HTMLElement, other: HTMLElement): void {
    shown.classList.remove('older');
    other.classList.add('older');
  }

  /** `level` : cf. `hitLevel` ; hors messages complets, un bandeau moins important que celui affiché est abandonné. */
  showHit(text: string, color: string, level = 1): void {
    if (this.mode !== 'full' && this.hitTime > 0 && level < this.hitLevel) return;
    this.hitLevel = level;
    this.front(this.hit, this.action);
    this.hitText.textContent = text;
    this.hit.style.setProperty('--fam', color);
    this.hit.classList.remove('hidden');
    replayAnimation(this.hit, [{ transform: 'translateX(-14px)' }, { transform: 'translateX(10px)' }, { transform: 'none' }], { duration: 260 });
    this.hitTime = this.mode === 'full' ? HIT_BANNER_TIME : HIT_BANNER_TIME_COMPACT;
    this.lastHit = text;
  }

  /** Fiche explicative à la 1re rencontre d'un pouvoir (non bloquante). */
  maybeShowCard(p: PowerInfo): void {
    if (this.seen.has(p.key)) return;
    this.seen.add(p.key);
    try {
      localStorage.setItem(SEEN_POWERS_KEY, JSON.stringify([...this.seen]));
    } catch {
      /* stockage indisponible : la fiche réapparaîtra */
    }
    const touch = !this.pad && typeof document !== 'undefined' && document.documentElement.classList.contains('mk-mobile');
    const key = touch ? (p.kind === 'signature' ? t('touch.signature') : t('touch.item')) : p.kind === 'signature' ? this.keyLabels.sig : this.keyLabels.item;
    this.card.innerHTML = `<div class="pw-card-head" style="--fam:${FAMILY_COLORS[p.family]}">${powerIconHtml(p, 40)}<div><small>${
      p.kind === 'signature' ? t('pw.sigReady') : t('pw.newItem', { family: FAMILY_LABELS[p.family] })
    }</small><b>${esc(p.name)}</b></div></div><p>${esc(p.effect)}</p><p class="pw-card-quote">${esc(p.tirade)}</p><p class="pw-card-key">${touch ? t('pw.useButton', { key }) : t('pw.useKey', { key })}</p>`;
    this.card.classList.remove('hidden');
    this.cardTime = POWER_CARD_TIME;
    this.lastCard = p.key;
  }

  /** `mine` : le joueur est concerné. Hors messages complets, le journal ne garde que ces lignes (le reste passe au bandeau info). */
  journalLine(text: string, color: string, mine = true): void {
    if (!mine && this.mode !== 'full') return;
    // décale vers le haut ; la ligne du bas est la plus récente
    for (let i = 0; i < JOURNAL_LINES - 1; i++) {
      const a = this.journalRows[i];
      const b = this.journalRows[i + 1];
      a.textContent = b.textContent;
      a.style.color = b.style.color;
      this.journalAge[i] = this.journalAge[i + 1];
      a.classList.toggle('hidden', b.classList.contains('hidden'));
    }
    const last = this.journalRows[JOURNAL_LINES - 1];
    last.textContent = text;
    last.style.color = color;
    last.classList.remove('hidden');
    this.journalAge[JOURNAL_LINES - 1] = JOURNAL_LINE_TIME;
  }

  /** Textes du journal visibles (tests). */
  get journalTexts(): string[] {
    return this.journalRows.filter((r) => !r.classList.contains('hidden')).map((r) => r.textContent ?? '');
  }

  onEvent(e: GameEvent, race: RaceManager): void {
    const r = race.racers[e.racerId];
    if (!r) return;
    const who = lastNameOf(r.character.name);
    switch (e.type) {
      case 'itemGet': {
        if (e.racerId !== this.pid) break;
        const k = (e.power as string | undefined) ?? itemFromLabel(e.label);
        const p = k ? powerByKey(k, this.characters) : null;
        if (p) this.maybeShowCard(p);
        break;
      }
      case 'itemUse':
      case 'signature': {
        const p = this.powerOf(e, r);
        if (!p) break;
        // Grosse Valise et Veste Retournée : jamais écrites à côté du nom d'un pilote.
        if (p.key !== 'valise' && p.key !== 'trahison') this.journalLine(`${who} → ${p.name}`, FAMILY_COLORS[p.family], e.racerId === this.pid);
        if (p.key === 'trahison') {
          this.turncoat(e, r, race, p);
          break;
        }
        if (p.key === 'fusion') {
          const o = e.targetId !== undefined ? race.racers[e.targetId] : undefined;
          if (!o) break;
          const [a, b] = [r.displayName ?? r.character.name, o.displayName ?? o.character.name];
          if (e.racerId === this.pid) this.showAction(p, t('item.fusion.act', { who: b }));
          else this.showHit(e.targetId === this.pid ? t('pw.fusionYou', { who: a }) : t('pw.fusionOther', { a, b }), FAMILY_COLORS.boost, e.targetId === this.pid ? 2 : 0);
          break;
        }
        if (e.racerId === this.pid) {
          // signature à variante (Ippon / Hajime) : ce qui vient de se passer remplace l'effet habituel
          const rev = p.key === 'revolution' && e.count !== undefined ? (e.count > 0 ? t('item.revolution.act', { n: e.count }) : t('pw.revNone')) : undefined;
          this.showAction(p, e.type === 'signature' && e.label && /hajime/i.test(e.label) ? t('pw.hajime') : rev);
        } else if (p.key === 'revolution' && e.count) this.showHit(t('pw.revOther', { who: r.displayName ?? r.character.name, n: e.count }), FAMILY_COLORS[p.family], 0);
        break;
      }
      case 'cage': {
        // Révolution annoncée au-dessus de ce joueur : par qui (le pourquoi et la durée sont au centre, `Hud`).
        const by = e.count === 2 && e.racerId === this.pid && e.targetId !== undefined ? race.racers[e.targetId] : undefined;
        if (by) this.showHit(t('pw.revBy', { who: by.displayName ?? by.character.name }), FAMILY_COLORS.special, 2);
        break;
      }
      case 'coup': {
        // Échange fait : les deux concernés ont leur message au centre (`Hud`), les autres apprennent qui a pris la place de qui.
        const o = e.count === 1 && e.targetId !== undefined ? race.racers[e.targetId] : undefined;
        if (!o) break;
        this.journalLine(`${who} ⇄ ${lastNameOf(o.character.name)}`, FAMILY_COLORS.special, e.racerId === this.pid || e.targetId === this.pid);
        if (e.racerId !== this.pid && e.targetId !== this.pid)
          this.showHit(t('pw.coupOther', { a: r.displayName ?? r.character.name, b: o.displayName ?? o.character.name }), FAMILY_COLORS.special, 0);
        break;
      }
      case 'hit': {
        const victim = e.targetId !== undefined ? race.racers[e.targetId] : undefined;
        if (!victim) break;
        const p = this.powerOf(e, r);
        const pname = p?.name ?? (e.label ? eventLabel(e.label) : t('pw.hit')).replace(/\s*!$/, '');
        const color = p ? FAMILY_COLORS[p.family] : '#ff5a5a';
        const eff = e.effect ?? effectFromKart(victim);
        const effTxt = eff ? effectText(eff) : '';
        const cap = effTxt ? ` ${effTxt.charAt(0).toUpperCase()}${effTxt.slice(1)}` : '';
        const me = this.pid;
        if (e.targetId === me && e.racerId !== me) {
          this.showHit(`${t('pw.hitBy', { what: pname, who: r.character.name })}${cap}`, color, 2);
        } else if (e.targetId === me && e.racerId === me) {
          this.showHit(`${t('pw.ownHit', { what: pname })}${cap}`, color, 2);
        } else if (e.racerId === me && e.targetId !== me) {
          const names = { what: pname, who: victim.character.name };
          // Noms féminins français (« Ta Fusée… ») ; les autres langues ont le même texte des deux côtés.
          const txt = /^(Fusée|Courbe|Maison|Gravité|Sortie|Sobriété|Transhumance)/.test(pname) ? t('pw.youHitF', names) : t('pw.youHit', names);
          this.showHit(`${txt}${effTxt ? ` (${effTxt})` : ''}`, '#3fd16b');
        }
        this.journalLine(`${who} ✕ ${lastNameOf(victim.character.name)} · ${pname}`, color, e.racerId === me || e.targetId === me);
        break;
      }
      case 'shieldBlock': {
        // racerId = protégé, targetId = source du coup
        const src = e.targetId !== undefined ? race.racers[e.targetId] : undefined;
        const what = (e.label ? eventLabel(e.label) : t('pw.parried')).replace(/\s*!$/, '');
        if (e.racerId === this.pid) this.showHit(src && src.id !== this.pid ? t('pw.blockedFrom', { what, who: src.character.name }) : t('pw.blocked', { what }), FAMILY_COLORS.defense);
        else if (src && src.id === this.pid) this.showHit(t('pw.theyBlocked', { who: r.character.name, what }), FAMILY_COLORS.defense);
        this.journalLine(t('pw.journalBlock', { who, what }), FAMILY_COLORS.defense, e.racerId === this.pid || e.targetId === this.pid);
        break;
      }
    }
  }

  /** Veste Retournée : nouveau camp au lanceur ; les autres humains apprennent qui arrive, qui part, et que leur camp ne change pas. */
  private turncoat(e: GameEvent, r: RacerState, race: RaceManager, p: PowerInfo): void {
    const bot = e.targetId !== undefined ? race.racers[e.targetId] : undefined;
    const me = race.racers[this.pid];
    if (!e.team || !bot || !me) return;
    // L'autre joueur du même écran : la phrase dit aussi où ils en sont l'un par rapport à l'autre.
    const other = this.duo && this.pid < 2 ? race.racers[1 - this.pid] : undefined;
    const pair = other && (r === me || r === other) ? ` ${t((r === me ? other : me).team === e.team ? 'pw.turncoatAllies' : 'pw.turncoatRivals')}` : '';
    // Phrases longues : elles restent plus longtemps que les autres bandeaux.
    if (r === me) {
      this.showAction(p, t('pw.turncoatMe', { camp: TEAM_NAMES[e.team] }) + pair);
      this.actionTime = TRAHISON_MSG_TIME;
      return;
    }
    this.showHit(t(me.team === e.team ? 'pw.turncoatNew' : 'pw.turncoatOld', { a: r.displayName ?? r.character.name, bot: lastNameOf(bot.character.name) }) + pair, FAMILY_COLORS.defense);
    this.hitTime = TRAHISON_MSG_TIME;
  }

  update(dt: number, race: RaceManager): void {
    if (this.actionTime > 0) {
      this.actionTime -= dt;
      if (this.actionTime <= 0) this.action.classList.add('hidden');
    }
    if (this.hitTime > 0) {
      this.hitTime -= dt;
      if (this.hitTime <= 0) this.hit.classList.add('hidden');
    }
    if (this.cardTime > 0) {
      this.cardTime -= dt;
      if (this.cardTime <= 0) this.card.classList.add('hidden');
    }
    if (this.subTime > 0) {
      this.subTime -= dt;
      if (this.subTime <= 0) this.subtitle.classList.add('hidden');
    }
    for (let i = 0; i < JOURNAL_LINES; i++) {
      if (this.journalAge[i] > 0) {
        this.journalAge[i] -= dt;
        if (this.journalAge[i] <= 0) this.journalRows[i].classList.add('hidden');
      }
    }
    // 1re fois que la jauge de signature est pleine → fiche
    const me = race.racers[this.pid] ?? race.player;
    const ready = me.signatureCharge >= 1 && !race.demo;
    if (ready && !this.sigWasReady) this.maybeShowCard(signaturePower(me.character));
    this.sigWasReady = ready;
  }
}
