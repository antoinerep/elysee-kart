/**
 * Écran « Commandes » (Options → Commandes, pause → Commandes) : schéma du clavier (touches de J1 en jaune,
 * de J2 en cyan, réservées en gris), préréglage de J2 (« IJKL » / « flèches »), réattribution de chaque action
 * par joueur (« appuie sur une touche »), conflits signalés et résolus par échange, gaz automatique par joueur,
 * bouton « Par défaut ». Sauvegarde : localStorage `elysee-kart.keys.v1` (src/core/keyBindings.ts).
 *
 * Testeur de touches (« Tester mes touches ») : chaque touche affiche son libellé, son code physique
 * (`KeyboardEvent.code`), le caractère reçu, et ce qu'elle fait (solo, J1, J2, jeu, menus) + avertissements
 * (⌘, Ctrl, pavé numérique, touche morte). Historique copiable pour signaler un problème de clavier.
 *
 * Ouvert, l'écran capture le clavier (écouteur en phase de capture) : le jeu ne reçoit aucune touche.
 * Manette / navigation de menu : `nav()` (appelé par le Game).
 */
import type { MenuAction } from '../core/Input';
import {
  GLOBAL_KEYS,
  KEY_ACTION_LABELS,
  KEY_ACTIONS,
  P2_PRESET_LABELS,
  findConflict,
  getKeyConfig,
  describeKey,
  isMacPlatform,
  keyLabel,
  layoutAdvice,
  layoutDisplayName,
  learnKeyFromEvent,
  macIsoSwap,
  onKeysChange,
  rebind,
  setKeyConfig,
  withDefaults,
  withPreset,
  type KeyAction,
  type KeyDescription,
  type P2Preset,
} from '../core/keyBindings';
import { getShownPad } from '../core/padLabels';
import './controls.css';
import { screenBar } from './screenBar';
import { closePanel, openPanel } from './screenStack';
import { t } from '../i18n';
import { playerTag } from '../i18n/names';

/** Schéma d'un clavier MacBook (positions physiques, ordre ANSI / PC). */
const KEYBOARD_ROWS: readonly (readonly string[])[] = [
  ['Backquote', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal', 'Backspace'],
  ['Tab', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight'],
  ['CapsLock', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote', 'Backslash', 'Enter'],
  ['ShiftLeft', 'IntlBackslash', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash', 'ShiftRight'],
  ['ControlLeft', 'AltLeft', 'MetaLeft', 'Space', 'MetaRight', 'AltRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight'],
];
/**
 * Rangées du schéma : sur un Mac ISO (AZERTY…), Chrome et Safari donnent `IntlBackslash` à la touche « @ » à
 * gauche du 1 et `Backquote` à la touche « < » à côté de Maj → on les échange pour coller au clavier réel.
 */
function keyboardRows(): readonly (readonly string[])[] {
  if (!macIsoSwap()) return KEYBOARD_ROWS;
  const sw = (c: string): string => (c === 'Backquote' ? 'IntlBackslash' : c === 'IntlBackslash' ? 'Backquote' : c);
  return KEYBOARD_ROWS.map((r) => r.map(sw));
}
const WIDE: Record<string, string> = {
  Backspace: 'w15',
  Tab: 'w15',
  CapsLock: 'w17',
  Enter: 'w17',
  ShiftLeft: 'w12',
  ShiftRight: 'w22',
  Space: 'w5',
  MetaLeft: 'w12',
  MetaRight: 'w12',
};
const SHORT: Record<string, string> = {
  CapsLock: '⇪',
  ShiftLeft: '⇧',
  ShiftRight: '⇧',
  ControlLeft: 'ctrl',
  AltLeft: '⌥',
  AltRight: '⌥',
  MetaLeft: '⌘',
  MetaRight: '⌘',
  OSLeft: '⌘',
  OSRight: '⌘',
  Tab: '⇥',
  Enter: '⏎',
  Escape: 'esc',
};
const ACTION_SHORT: Record<KeyAction, string> = {
  up: '▲',
  down: '▼',
  left: '◀',
  right: '▶',
  drift: 'drift',
  item: t('ctl.short.item'),
  signature: t('ctl.short.sig'),
  reset: t('ctl.short.reset'),
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

export class ControlsScreen {
  private readonly root: HTMLElement;
  private readonly kb: HTMLElement;
  private readonly table: HTMLElement;
  private readonly msg: HTMLElement;
  private readonly layoutEl: HTMLElement;
  /** Boutons de la manette utilisée (rien sans manette). */
  private readonly padEl: HTMLElement;
  /** Éléments navigables (ordre de navigation manette / flèches). */
  private items: HTMLElement[] = [];
  private sel = 0;
  /** Cellule en attente d'une touche (null = aucune). */
  private listening: { player: 0 | 1; action: KeyAction } | null = null;
  open = false;
  /** Ouverture / fermeture (le Game met la course en pause et vide les fronts d'entrée). */
  onToggle: ((open: boolean) => void) | null = null;
  onUiSound: ((kind: 'menuMove' | 'menuSelect') => void) | null = null;
  /** Dernier message affiché (tests). */
  lastMessage = '';
  /** Testeur de touches actif (toutes les touches sont décrites au lieu de naviguer). */
  testing = false;
  /** Dernière touche testée (tests e2e). */
  lastTest: KeyDescription | null = null;
  private readonly testLog: string[] = [];
  private readonly testBtn: HTMLButtonElement;
  private readonly testOut: HTMLElement;
  private readonly testHist: HTMLElement;
  private readonly held = new Set<string>();

  constructor(parent: HTMLElement) {
    this.root = el('div', 'overlay controls-screen hidden', parent);
    const box = el('div', 'menu-box controls-box', this.root);
    screenBar(this.root, box, el('h2', '', box, t('title.controls')), ()  => this.hide(), 'ctl-close');
    this.padEl = el('p', 'controls-hint ctl-pad hidden', box);
    this.layoutEl = el('p', 'controls-hint', box);
    const presets = el('div', 'controls-presets', box, `<span>${t('ctl.split')}</span>`);
    (['ijkl', 'arrows'] as P2Preset[]).forEach((p) => {
      const b = el('button', 'menu-btn ctl-preset', presets, P2_PRESET_LABELS[p]);
      b.dataset.preset = p;
      b.addEventListener('click', () => this.setPreset(p));
    });
    const tester = el('div', 'controls-tester', box);
    this.testBtn = el('button', 'menu-btn ctl-test', tester, t('ctl.test'));
    this.testBtn.addEventListener('click', () => this.setTesting(!this.testing));
    const copy = el('button', 'menu-btn ctl-test-copy', tester, t('ctl.copy'));
    copy.addEventListener('click', () => this.copyReport());
    this.testOut = el('div', 'ctl-test-out', tester, t('ctl.doubt'));
    this.testHist = el('ol', 'ctl-test-log', tester);
    this.kb = el('div', 'controls-kb', box);
    this.table = el('table', 'controls-table', box);
    el(
      'p',
      'controls-hint ctl-glide',
      box,
      t('ctl.glide'),
    );
    this.msg = el('p', 'controls-msg', box);
    const btns = el('div', 'menu-buttons controls-buttons', box);
    const def = el('button', 'menu-btn ctl-default', btns, t('ctl.defaults'));
    def.addEventListener('click', () => this.resetDefaults());
    this.root.addEventListener('click', (e) => e.stopPropagation());
    window.addEventListener('keydown', (e) => this.onKey(e), true);
    window.addEventListener(
      'keyup',
      (e) => {
        if (!this.open) return;
        this.held.delete(e.code);
        if (/^(Meta|OS)/.test(e.code)) this.held.clear();
        this.paintHeld();
      },
      true,
    );
    window.addEventListener('blur', () => {
      this.held.clear();
      this.paintHeld();
    });
    onKeysChange(() => {
      if (this.open) this.render();
    });
  }

  /** Manette utilisée : une ligne avec ses boutons. */
  refreshPad(): void {
    const p = getShownPad();
    this.padEl.classList.toggle('hidden', !p);
    if (p) this.padEl.innerHTML = t('ctl.pad', { name: p.name || 'A/B/X/Y', gas: `${p.r2} / ${p.bottom}`, brake: `${p.l2} / ${p.right}`, drift: `${p.r1} / ${p.l1}`, item: p.left, sig: p.top, reset: p.select, pause: p.start });
  }

  show(): void {
    if (this.open) return;
    this.open = true;
    this.listening = null;
    this.sel = 0;
    this.say(t('ctl.hint'));
    openPanel(this.root);
    this.render();
    this.onToggle?.(true);
  }

  hide(): void {
    if (!this.open) return;
    this.open = false;
    this.listening = null;
    this.setTesting(false);
    closePanel(this.root);
    this.onToggle?.(false);
  }

  toggle(): void {
    if (this.open) this.hide();
    else this.show();
  }

  /** Navigation manette / menu (le clavier est capturé directement). */
  nav(a: MenuAction): void {
    if (!this.open) return;
    if (this.listening) {
      if (a === 'back') this.cancelListen();
      return;
    }
    const n = this.items.length;
    if (a === 'back') {
      this.onUiSound?.('menuMove');
      this.hide();
    } else if (a === 'confirm') {
      this.onUiSound?.('menuSelect');
      this.items[this.sel]?.click();
    } else if (n > 0) {
      this.onUiSound?.('menuMove');
      this.select((this.sel + (a === 'up' || a === 'left' ? n - 1 : 1)) % n);
    }
  }

  /** Commence la réattribution d'une action (tests / clic). */
  listen(player: 0 | 1, action: KeyAction): void {
    this.listening = { player, action };
    this.say(t('ctl.waiting', { who: playerTag(player), action: KEY_ACTION_LABELS[action] }));
    this.render();
  }

  private cancelListen(): void {
    this.listening = null;
    this.say(t('ctl.cancelled'));
    this.render();
  }

  /** Active / coupe le testeur de touches. */
  setTesting(on: boolean): void {
    if (this.testing === on) return;
    this.testing = on;
    this.listening = null;
    this.testBtn.textContent = on ? t('ctl.testEnd') : t('ctl.test');
    this.testBtn.classList.toggle('on', on);
    this.root.classList.toggle('testing', on);
    if (on) {
      this.testOut.innerHTML = t('ctl.testWait');
      this.say(t('ctl.testIntro'));
    } else if (this.open) this.say(t('ctl.testDone'));
    if (this.open) this.render();
  }

  /** Décrit une touche dans le testeur (appelé à chaque keydown en mode test ; public pour les tests). */
  testKey(code: string, char: string | null, combo = ''): KeyDescription {
    const d = describeKey(code, char);
    this.lastTest = d;
    const who = (l: KeyAction[]): string => (l.length ? l.map((a) => KEY_ACTION_LABELS[a]).join(', ') : '—');
    const rows: string[] = [
      `<tr><td>${t('ctl.code')}</td><td><code>${code || t('ctl.empty')}</code>${combo}</td></tr>`,
      `<tr><td>${t('ctl.char')}</td><td>${char === null ? '—' : t('line.quote', { text: escapeHtml(char === ' ' ? t('ctl.spaceChar') : char) })}</td></tr>`,
      `<tr><td>${t('ctl.solo')}</td><td>${who(d.solo)}</td></tr>`,
      `<tr><td class="p1">${t('ctl.p1two')}</td><td>${who(d.p1)}</td></tr>`,
      `<tr><td class="p2">${t('ctl.p2two')}</td><td>${who(d.p2)}</td></tr>`,
    ];
    if (d.global) rows.push(`<tr><td>${t('ctl.global')}</td><td>${d.global}</td></tr>`);
    if (d.menu) rows.push(`<tr><td>${t('ctl.menus')}</td><td>${d.menu}</td></tr>`);
    const none = !d.solo.length && !d.p1.length && !d.p2.length && !d.global && !d.menu;
    this.testOut.innerHTML = `<div class="ctl-test-key"><kbd>${escapeHtml(d.label)}</kbd>${none ? `<small>${t('ctl.none')}</small>` : ''}</div><table>${rows.join('')}</table>${d.warnings
      .map((w) => `<p class="ctl-test-warn">${w}</p>`)
      .join('')}`;
    this.testOut.dataset.code = code;
    const acts = [d.solo.length ? `solo ${who(d.solo)}` : '', d.p1.length ? `${playerTag(0)} ${who(d.p1)}` : '', d.p2.length ? `${playerTag(1)} ${who(d.p2)}` : '', d.global ?? '']
      .filter(Boolean)
      .join(' · ');
    this.testLog.unshift(`${d.label} | ${code || '?'}${combo ? ` ${t('ctl.log.with')}` : ''} | ${t('line.quote', { text: char ?? '' })} | ${acts || t('ctl.none')}`);
    this.testLog.length = Math.min(this.testLog.length, 8);
    this.testHist.innerHTML = this.testLog.map((l) => `<li>${escapeHtml(l)}</li>`).join('');
    return d;
  }

  /** Rapport texte (disposition, plateforme, navigateur, dernières touches) — presse-papiers. */
  report(): string {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    return [t('ctl.rep.layout', { x: layoutDisplayName() }), `Mac : ${isMacPlatform() ? t('mob.yes') : t('mob.no')}`, t('ctl.rep.browser', { x: ua }), t('ctl.rep.keys'), ...this.testLog].join('\n');
  }

  private copyReport(): void {
    const text = this.report();
    const ok = (): void => this.say(t('ctl.copied'));
    const ko = (): void => this.say(t('ctl.copyFail'), 'warn');
    try {
      const cb = (navigator as Navigator & { clipboard?: Clipboard }).clipboard;
      if (cb) void cb.writeText(text).then(ok, ko);
      else ko();
    } catch {
      ko();
    }
  }

  private paintHeld(): void {
    this.kb.querySelectorAll<HTMLElement>('.kb-key').forEach((k) => k.classList.toggle('held', this.held.has(k.dataset.code ?? '')));
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.open) return;
    learnKeyFromEvent(e);
    if (this.testing) {
      // ⌘ / Ctrl : décrits mais laissés au système (⌘R, ⌘W, Ctrl+flèches…).
      const sys = e.metaKey || e.ctrlKey;
      if (!sys) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      if (e.code === 'Escape' && !sys) {
        if (!e.repeat) this.setTesting(false);
        return;
      }
      if (e.repeat) return;
      this.held.add(e.code);
      const combo = sys && !/^(Meta|OS|Control)/.test(e.code) ? ` <small>${t('ctl.combo', { k: e.metaKey ? '⌘' : 'Ctrl' })}</small>` : '';
      this.testKey(e.code, typeof e.key === 'string' && [...e.key].length === 1 ? e.key : null, combo);
      this.paintHeld();
      return;
    }
    // Raccourcis du navigateur / système (⌘R, ⌘W…) : laissés passer.
    if (e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    if (this.listening) {
      if (e.code === 'Escape') {
        this.cancelListen();
        return;
      }
      this.assign(e.code);
      return;
    }
    if (e.code === 'Escape' || e.code === 'Backspace') this.nav('back');
    else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') this.nav('confirm');
    else if (e.code === 'ArrowUp' || e.code === 'ArrowLeft') this.nav('up');
    else if (e.code === 'ArrowDown' || e.code === 'ArrowRight') this.nav('down');
  }

  /** Attribue `code` à l'action en attente (refus si réservée ; conflit → échange signalé). */
  assign(code: string): void {
    const l = this.listening;
    if (!l) return;
    const res = rebind(getKeyConfig(), l.player, l.action, code);
    if (!res.ok) {
      this.say(t('ctl.refused', { k: keyLabel(code), why: res.reason ?? '' }));
      this.onUiSound?.('menuMove');
      this.render();
      return;
    }
    this.listening = null;
    let text = t('ctl.set', { who: playerTag(l.player), action: KEY_ACTION_LABELS[l.action], k: keyLabel(code) });
    if (res.conflict) {
      const c = res.conflict;
      const now = (c.player === 0 ? res.config.p1 : res.config.p2)[c.action];
      const p = { k: keyLabel(code), who: playerTag(c.player), action: KEY_ACTION_LABELS[c.action] };
      text += ` ${now.length > 0 ? t('ctl.conflictKeeps', { ...p, rest: now.map(keyLabel).join(' / ') }) : t('ctl.conflictNone', p)}`;
    }
    this.onUiSound?.('menuSelect');
    setKeyConfig(res.config);
    this.say(text, res.conflict ? 'warn' : '');
    this.render();
  }

  private setPreset(p: P2Preset): void {
    setKeyConfig(withPreset(getKeyConfig(), p));
    this.say(t('ctl.preset', { p: P2_PRESET_LABELS[p] }));
    this.render();
  }

  private resetDefaults(): void {
    setKeyConfig(withDefaults(getKeyConfig()));
    this.listening = null;
    this.say(t('ctl.reset'));
    this.render();
  }

  private toggleGas(player: 0 | 1): void {
    const c = getKeyConfig();
    const ag: [boolean, boolean] = [c.autoGas[0], c.autoGas[1]];
    ag[player] = !ag[player];
    setKeyConfig({ ...c, autoGas: ag });
    this.render();
  }

  private say(text: string, cls = ''): void {
    this.lastMessage = text;
    this.msg.textContent = text;
    this.msg.className = `controls-msg ${cls}`;
  }

  private select(i: number): void {
    this.sel = i;
    this.items.forEach((b, j) => b.classList.toggle('selected', j === i));
    this.items[i]?.scrollIntoView?.({ block: 'nearest' });
  }

  private render(): void {
    const c = getKeyConfig();
    const adv = layoutAdvice();
    this.layoutEl.innerHTML = `${t('ctl.layout', { l: layoutDisplayName() })}${
      adv ? `<span class="ctl-advice ${adv.level}">${adv.text}</span>` : ''
    }`;
    this.root.querySelectorAll<HTMLElement>('.ctl-preset').forEach((b) => b.classList.toggle('on', b.dataset.preset === c.preset));

    // Schéma du clavier
    const owner = new Map<string, { p: number; a: KeyAction }[]>();
    for (const p of [0, 1] as const) {
      const b = p === 0 ? c.p1 : c.p2;
      for (const a of KEY_ACTIONS) for (const k of b[a]) owner.set(k, [...(owner.get(k) ?? []), { p, a }]);
    }
    let html = '';
    for (const row of keyboardRows()) {
      html += '<div class="kb-row">';
      for (const code of row) {
        const o = owner.get(code) ?? [];
        const cls = o.length > 1 ? 'conflict' : o.length === 1 ? `p${o[0].p + 1}` : GLOBAL_KEYS.includes(code) ? 'global' : '';
        const tag = o.length > 0 ? `<i>${o.map((x) => ACTION_SHORT[x.a]).join('/')}</i>` : '';
        html += `<span class="kb-key ${WIDE[code] ?? ''} ${cls}${this.held.has(code) ? ' held' : ''}" data-code="${code}"><b>${SHORT[code] ?? keyLabel(code)}</b>${tag}</span>`;
      }
      html += '</div>';
    }
    this.kb.innerHTML = html;

    // Tableau action × joueur
    let rows = `<tr><th>${t('ctl.action')}</th><th class="p1">${t('player.long', { n: 1 })}</th><th class="p2">${t('player.long', { n: 2 })}</th></tr>`;
    for (const a of KEY_ACTIONS) {
      rows += `<tr><td>${KEY_ACTION_LABELS[a]}</td>`;
      for (const p of [0, 1] as const) {
        const list = (p === 0 ? c.p1 : c.p2)[a];
        const wait = this.listening && this.listening.player === p && this.listening.action === a;
        const dup = list.some((k) => findConflict(c, k, { player: p, action: a }) !== null);
        const keys = list.map((k) => `<kbd>${keyLabel(k)}</kbd>`).join(' ');
        rows += `<td><button class="ctl-cell p${p + 1}${wait ? ' listening' : ''}${dup ? ' conflict' : ''}" data-player="${p}" data-action="${a}">${wait ? t('ctl.press') : keys}</button></td>`;
      }
      rows += '</tr>';
    }
    rows += `<tr><td>${t('ctl.autoGas')}</td>${[0, 1]
      .map((p) => `<td><button class="ctl-gas p${p + 1}" data-player="${p}">${c.autoGas[p] ? t('mob.yes') : t('mob.no')}</button></td>`)
      .join('')}</tr>`;
    this.table.innerHTML = rows;
    this.table.querySelectorAll<HTMLButtonElement>('.ctl-cell').forEach((b) =>
      b.addEventListener('click', () => this.listen(Number(b.dataset.player) as 0 | 1, b.dataset.action as KeyAction)),
    );
    this.table.querySelectorAll<HTMLButtonElement>('.ctl-gas').forEach((b) => b.addEventListener('click', () => this.toggleGas(Number(b.dataset.player) as 0 | 1)));

    this.items = [
      ...this.root.querySelectorAll<HTMLElement>('.ctl-preset'),
      ...this.root.querySelectorAll<HTMLElement>('.ctl-test, .ctl-test-copy'),
      ...this.table.querySelectorAll<HTMLElement>('.ctl-cell, .ctl-gas'),
      ...this.root.querySelectorAll<HTMLElement>('.ctl-default'),
    ];
    this.select(Math.min(this.sel, this.items.length - 1));
  }
}

function escapeHtml(t: string): string {
  return t.replace(/[&<>"]/g, (ch) => (ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : '&quot;'));
}
