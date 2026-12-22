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
import './controls.css';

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
  item: 'objet',
  signature: 'sig.',
  reset: 'repl.',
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
    el('h2', '', box, 'Commandes');
    this.layoutEl = el('p', 'controls-hint', box);
    const presets = el('div', 'controls-presets', box, '<span>Écran partagé :</span>');
    (['ijkl', 'arrows'] as P2Preset[]).forEach((p) => {
      const b = el('button', 'menu-btn ctl-preset', presets, P2_PRESET_LABELS[p]);
      b.dataset.preset = p;
      b.addEventListener('click', () => this.setPreset(p));
    });
    const tester = el('div', 'controls-tester', box);
    this.testBtn = el('button', 'menu-btn ctl-test', tester, 'Tester mes touches');
    this.testBtn.addEventListener('click', () => this.setTesting(!this.testing));
    const copy = el('button', 'menu-btn ctl-test-copy', tester, 'Copier le rapport');
    copy.addEventListener('click', () => this.copyReport());
    this.testOut = el('div', 'ctl-test-out', tester, 'Un doute sur une touche ? Clique « Tester mes touches » puis appuie dessus.');
    this.testHist = el('ol', 'ctl-test-log', tester);
    this.kb = el('div', 'controls-kb', box);
    this.table = el('table', 'controls-table', box);
    el(
      'p',
      'controls-hint ctl-glide',
      box,
      'En vol (parachute doré) : <b>Drift</b> maintenu = piquer · <b>Freiner</b> = planer plus loin · manette : stick avant / arrière.',
    );
    this.msg = el('p', 'controls-msg', box);
    const btns = el('div', 'menu-buttons controls-buttons', box);
    const def = el('button', 'menu-btn ctl-default', btns, 'Par défaut');
    def.addEventListener('click', () => this.resetDefaults());
    const close = el('button', 'menu-btn ctl-close', btns, '← Retour<span class="kb-only"> (Échap)</span>');
    close.addEventListener('click', () => this.hide());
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

  show(): void {
    if (this.open) return;
    this.open = true;
    this.listening = null;
    this.sel = 0;
    this.say('Clique sur une case (ou Entrée) puis appuie sur la nouvelle touche.');
    this.root.classList.remove('hidden');
    this.render();
    this.onToggle?.(true);
  }

  hide(): void {
    if (!this.open) return;
    this.open = false;
    this.listening = null;
    this.setTesting(false);
    this.root.classList.add('hidden');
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
    this.say(`J${player + 1} · ${KEY_ACTION_LABELS[action]} : appuie sur une touche… (Échap : annuler)`);
    this.render();
  }

  private cancelListen(): void {
    this.listening = null;
    this.say('Réattribution annulée.');
    this.render();
  }

  /** Active / coupe le testeur de touches. */
  setTesting(on: boolean): void {
    if (this.testing === on) return;
    this.testing = on;
    this.listening = null;
    this.testBtn.textContent = on ? 'Terminer le test (Échap)' : 'Tester mes touches';
    this.testBtn.classList.toggle('on', on);
    this.root.classList.toggle('testing', on);
    if (on) {
      this.testOut.innerHTML = '<b class="ctl-test-wait">Appuie sur une touche…</b> (Échap : terminer)';
      this.say('Testeur : chaque touche affiche son code, son caractère et ce qu’elle fait.');
    } else if (this.open) this.say('Test terminé.');
    if (this.open) this.render();
  }

  /** Décrit une touche dans le testeur (appelé à chaque keydown en mode test ; public pour les tests). */
  testKey(code: string, char: string | null, combo = ''): KeyDescription {
    const d = describeKey(code, char);
    this.lastTest = d;
    const who = (l: KeyAction[]): string => (l.length ? l.map((a) => KEY_ACTION_LABELS[a]).join(', ') : '—');
    const rows: string[] = [
      `<tr><td>Code physique</td><td><code>${code || '(vide)'}</code>${combo}</td></tr>`,
      `<tr><td>Caractère reçu</td><td>${char === null ? '—' : `« ${escapeHtml(char === ' ' ? 'espace' : char)} »`}</td></tr>`,
      `<tr><td>Solo</td><td>${who(d.solo)}</td></tr>`,
      `<tr><td class="p1">J1 (à deux)</td><td>${who(d.p1)}</td></tr>`,
      `<tr><td class="p2">J2 (à deux)</td><td>${who(d.p2)}</td></tr>`,
    ];
    if (d.global) rows.push(`<tr><td>Jeu</td><td>${d.global}</td></tr>`);
    if (d.menu) rows.push(`<tr><td>Menus</td><td>${d.menu}</td></tr>`);
    const none = !d.solo.length && !d.p1.length && !d.p2.length && !d.global && !d.menu;
    this.testOut.innerHTML = `<div class="ctl-test-key"><kbd>${escapeHtml(d.label)}</kbd>${none ? '<small>aucune commande</small>' : ''}</div><table>${rows.join('')}</table>${d.warnings
      .map((w) => `<p class="ctl-test-warn">${w}</p>`)
      .join('')}`;
    this.testOut.dataset.code = code;
    const acts = [d.solo.length ? `solo ${who(d.solo)}` : '', d.p1.length ? `J1 ${who(d.p1)}` : '', d.p2.length ? `J2 ${who(d.p2)}` : '', d.global ?? '']
      .filter(Boolean)
      .join(' · ');
    this.testLog.unshift(`${d.label} | ${code || '?'}${combo ? ' (avec ⌘/Ctrl)' : ''} | « ${char ?? ''} » | ${acts || 'aucune commande'}`);
    this.testLog.length = Math.min(this.testLog.length, 8);
    this.testHist.innerHTML = this.testLog.map((l) => `<li>${escapeHtml(l)}</li>`).join('');
    return d;
  }

  /** Rapport texte (disposition, plateforme, navigateur, dernières touches) — presse-papiers. */
  report(): string {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    return [`Disposition : ${layoutDisplayName()}`, `Mac : ${isMacPlatform() ? 'oui' : 'non'}`, `Navigateur : ${ua}`, 'Touches (dernière en premier) :', ...this.testLog].join('\n');
  }

  private copyReport(): void {
    const text = this.report();
    const ok = (): void => this.say('Rapport copié : colle-le dans « Signaler un bug ».');
    const ko = (): void => this.say('Copie impossible : fais une capture d’écran de cette page.', 'warn');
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
      const combo = sys && !/^(Meta|OS|Control)/.test(e.code) ? ` <small>avec ${e.metaKey ? '⌘' : 'Ctrl'} : raccourci système, ignoré par le jeu</small>` : '';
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
      this.say(`« ${keyLabel(code)} » refusée : ${res.reason}. Choisis une autre touche (Échap : annuler).`);
      this.onUiSound?.('menuMove');
      this.render();
      return;
    }
    this.listening = null;
    let text = `J${l.player + 1} · ${KEY_ACTION_LABELS[l.action]} = ${keyLabel(code)}.`;
    if (res.conflict) {
      const c = res.conflict;
      const now = (c.player === 0 ? res.config.p1 : res.config.p2)[c.action];
      text += ` Conflit : « ${keyLabel(code)} » servait à J${c.player + 1} · ${KEY_ACTION_LABELS[c.action]} → ${
        now.length > 0 ? `qui garde ${now.map(keyLabel).join(' / ')}` : 'action sans touche !'
      }.`;
    }
    this.onUiSound?.('menuSelect');
    setKeyConfig(res.config);
    this.say(text, res.conflict ? 'warn' : '');
    this.render();
  }

  private setPreset(p: P2Preset): void {
    setKeyConfig(withPreset(getKeyConfig(), p));
    this.say(`Préréglage : ${P2_PRESET_LABELS[p]}.`);
    this.render();
  }

  private resetDefaults(): void {
    setKeyConfig(withDefaults(getKeyConfig()));
    this.listening = null;
    this.say('Touches par défaut rétablies.');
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
    this.layoutEl.innerHTML = `Clavier : <b class="ctl-layout">${layoutDisplayName()}</b> · <span class="p1">J1</span> jaune · <span class="p2">J2</span> cyan · gris = réservée au jeu. En solo, les touches de J1 + flèches / Maj restent actives.${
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
    let t = '<tr><th>Action</th><th class="p1">Joueur 1</th><th class="p2">Joueur 2</th></tr>';
    for (const a of KEY_ACTIONS) {
      t += `<tr><td>${KEY_ACTION_LABELS[a]}</td>`;
      for (const p of [0, 1] as const) {
        const list = (p === 0 ? c.p1 : c.p2)[a];
        const wait = this.listening && this.listening.player === p && this.listening.action === a;
        const dup = list.some((k) => findConflict(c, k, { player: p, action: a }) !== null);
        const keys = list.map((k) => `<kbd>${keyLabel(k)}</kbd>`).join(' ');
        t += `<td><button class="ctl-cell p${p + 1}${wait ? ' listening' : ''}${dup ? ' conflict' : ''}" data-player="${p}" data-action="${a}">${wait ? 'appuie sur une touche…' : keys}</button></td>`;
      }
      t += '</tr>';
    }
    t += `<tr><td>Gaz automatique</td>${[0, 1]
      .map((p) => `<td><button class="ctl-gas p${p + 1}" data-player="${p}">${c.autoGas[p] ? 'oui' : 'non'}</button></td>`)
      .join('')}</tr>`;
    this.table.innerHTML = t;
    this.table.querySelectorAll<HTMLButtonElement>('.ctl-cell').forEach((b) =>
      b.addEventListener('click', () => this.listen(Number(b.dataset.player) as 0 | 1, b.dataset.action as KeyAction)),
    );
    this.table.querySelectorAll<HTMLButtonElement>('.ctl-gas').forEach((b) => b.addEventListener('click', () => this.toggleGas(Number(b.dataset.player) as 0 | 1)));

    this.items = [
      ...this.root.querySelectorAll<HTMLElement>('.ctl-preset'),
      ...this.root.querySelectorAll<HTMLElement>('.ctl-test, .ctl-test-copy'),
      ...this.table.querySelectorAll<HTMLElement>('.ctl-cell, .ctl-gas'),
      ...this.root.querySelectorAll<HTMLElement>('.ctl-default, .ctl-close'),
    ];
    this.select(Math.min(this.sel, this.items.length - 1));
  }
}

function escapeHtml(t: string): string {
  return t.replace(/[&<>"]/g, (ch) => (ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : '&quot;'));
}
