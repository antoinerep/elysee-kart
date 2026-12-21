/**
 * Clavier Mac AZERTY (retour PO « touches pas compatibles avec mon clavier Mac », « les touches à droite ») :
 * libellés AZERTY Mac / PC / QWERTY, Safari sans getLayoutMap (apprentissage par frappe), touches mortes,
 * détection de disposition + conseil, préréglages J2 à la main droite sans pavé numérique, testeur
 * (`describeKey`), relâchement des touches (blur, onglet masqué, ⌘).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  GLOBAL_KEYS,
  KEYS_STORAGE_KEY,
  P1_KEYS,
  P2_KEYS_ARROWS,
  P2_KEYS_IJKL,
  SOLO_KEYS,
  allCodes,
  classifyLayout,
  defaultKeyConfig,
  describeKey,
  isDeadKey,
  isModifierCode,
  keyLabel,
  keyboardLayoutName,
  layoutAdvice,
  layoutSource,
  learnKeyFromEvent,
  macIsoSwap,
  parseKeyConfig,
  rebind,
  setAssumedLayout,
  setKeyConfig,
  setMacPlatform,
  soloBindings,
  soloControlsHtml,
  withPreset,
} from '../../src/core/keyBindings';
import { Input } from '../../src/core/Input';

/** Positions physiques présentes sur un MacBook AZERTY (ISO, sans pavé numérique), hors modificatrices. */
const MACBOOK_CODES = new Set([
  'IntlBackslash', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal', 'Backspace',
  'Tab', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight',
  'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote', 'Backslash', 'Enter',
  'Backquote', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash',
  'Space', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight', 'Escape',
]);
/** Moitié droite du clavier (main droite) : à partir de la colonne Y/H/N + flèches. */
const RIGHT_HAND = new Set([
  'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketRight',
  'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote',
  'KeyN', 'KeyM', 'Comma', 'Period', 'Slash',
  'ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight',
]);

const AZERTY_MAC_MAP = new Map([
  ['KeyQ', 'a'], ['KeyW', 'z'], ['KeyA', 'q'], ['KeyZ', 'w'], ['KeyM', ','], ['Semicolon', 'm'], ['Comma', ';'], ['Period', ':'],
  ['Slash', '='], ['Quote', 'ù'], ['IntlBackslash', '@'], ['Backquote', '<'], ['KeyS', 's'], ['KeyD', 'd'],
]);

beforeEach(() => {
  setMacPlatform(true);
  setAssumedLayout('azerty');
});
afterEach(() => {
  setMacPlatform(null);
  setAssumedLayout('azerty');
  setKeyConfig(defaultKeyConfig());
});

describe('Libellés — AZERTY Mac (Safari : sans getLayoutMap, langue fr)', () => {
  it('rangée du bas « , ; : = » et touches de droite', () => {
    expect(keyLabel('KeyM')).toBe(',');
    expect(keyLabel('Comma')).toBe(';');
    expect(keyLabel('Period')).toBe(':');
    expect(keyLabel('Slash')).toBe('=');
    expect(keyLabel('Semicolon')).toBe('M');
    expect(keyLabel('Quote')).toBe('Ù');
    expect(keyLabel('Backslash')).toBe('`');
    expect(keyLabel('Equal')).toBe('-');
    expect(keyLabel('Digit6')).toBe('§');
    expect(keyLabel('Digit8')).toBe('!');
    expect(keyLabel('KeyQ')).toBe('A');
    expect(keyLabel('KeyW')).toBe('Z');
  });

  it('Apple ISO : Backquote = « < » (à côté de Maj), IntlBackslash = « @ » (à gauche du 1) ; schéma inversé', () => {
    expect(keyLabel('Backquote')).toBe('<');
    expect(keyLabel('IntlBackslash')).toBe('@');
    expect(macIsoSwap()).toBe(true);
  });

  it('AZERTY PC (pas Mac) : Slash = « ! », Backquote = « ² », pas d’inversion', () => {
    setMacPlatform(false);
    expect(keyLabel('Slash')).toBe('!');
    expect(keyLabel('Backquote')).toBe('²');
    expect(keyLabel('IntlBackslash')).toBe('<');
    expect(keyLabel('Semicolon')).toBe('M');
    expect(macIsoSwap()).toBe(false);
  });

  it('QWERTY : libellés d’origine', () => {
    setAssumedLayout('qwerty');
    expect(keyLabel('KeyQ')).toBe('Q');
    expect(keyLabel('Semicolon')).toBe(';');
    expect(keyLabel('Slash')).toBe('/');
    expect(keyLabel('Period')).toBe('.');
    expect(keyboardLayoutName()).toBe('qwerty');
  });

  it('Chrome (getLayoutMap) : carte du navigateur prioritaire, disposition « lue par le navigateur »', () => {
    setAssumedLayout(null, AZERTY_MAC_MAP);
    expect(keyboardLayoutName()).toBe('azerty');
    expect(layoutSource()).toBe('navigateur');
    expect(keyLabel('Slash')).toBe('=');
    expect(keyLabel('Quote')).toBe('Ù');
    expect(layoutAdvice()).toBeNull();
  });
});

describe('Safari : apprentissage par frappe (event.key pour les libellés seulement)', () => {
  it('une frappe confirme l’AZERTY même si la langue n’est pas le français', () => {
    setAssumedLayout('qwerty'); // ex. macOS en anglais avec un clavier AZERTY
    expect(keyLabel('KeyQ')).toBe('Q');
    expect(layoutAdvice()?.level).toBe('info'); // supposée
    learnKeyFromEvent({ code: 'KeyQ', key: 'a' });
    expect(keyboardLayoutName()).toBe('azerty');
    expect(layoutSource()).toBe('frappe');
    expect(keyLabel('KeyQ')).toBe('A');
    expect(keyLabel('Slash')).toBe('='); // table Mac AZERTY pour les touches pas encore frappées
    expect(layoutAdvice()).toBeNull();
  });

  it('frappe contredisant la carte du navigateur (source de saisie changée) : la carte périmée est oubliée', () => {
    setAssumedLayout(null, AZERTY_MAC_MAP);
    learnKeyFromEvent({ code: 'KeyQ', key: 'q' }); // passé en QWERTY
    expect(keyboardLayoutName()).toBe('qwerty');
    expect(keyLabel('KeyA')).toBe('A');
    expect(keyLabel('Slash')).toBe('/');
  });

  it('indices partiels contredisant la langue (Q tapé « q » sur un navigateur français) → QWERTY, pas de mélange', () => {
    learnKeyFromEvent({ code: 'KeyQ', key: 'q' });
    expect(keyboardLayoutName()).toBe('qwerty');
    expect(layoutSource()).toBe('frappe');
    expect(keyLabel('KeyW')).toBe('W');
    expect(keyLabel('Semicolon')).toBe(';');
  });

  it('Maj + chiffre, Option, ⌘ : rien appris (Maj+é = 2 sur Mac)', () => {
    learnKeyFromEvent({ code: 'Digit2', key: '2', shiftKey: true });
    learnKeyFromEvent({ code: 'Slash', key: '≠', altKey: true });
    learnKeyFromEvent({ code: 'KeyW', key: 'w', metaKey: true });
    expect(keyLabel('Digit2')).toBe('É');
    expect(keyLabel('Slash')).toBe('=');
    expect(keyLabel('KeyW')).toBe('Z');
    learnKeyFromEvent({ code: 'Digit2', key: 'é' });
    expect(keyLabel('Digit2')).toBe('É');
    learnKeyFromEvent({ code: 'KeyA', key: 'Q', shiftKey: true }); // lettre avec Maj : apprise
    expect(keyLabel('KeyA')).toBe('Q');
  });

  it('touche morte (^ ¨ `) : détectée, refusée à la réattribution', () => {
    expect(isDeadKey('BracketLeft')).toBe(true); // ^ AZERTY
    expect(isDeadKey('Backslash')).toBe(true); // ` AZERTY Mac
    expect(rebind(defaultKeyConfig(), 1, 'drift', 'BracketLeft').ok).toBe(false);
    setAssumedLayout('qwerty');
    expect(isDeadKey('BracketLeft')).toBe(false);
    learnKeyFromEvent({ code: 'Quote', key: 'Dead' }); // ex. QWERTY international
    expect(isDeadKey('Quote')).toBe(true);
    expect(rebind(defaultKeyConfig(), 1, 'drift', 'Quote').reason).toMatch(/morte/);
  });
});

describe('Détection de disposition + conseil', () => {
  it('classifyLayout : AZERTY / QWERTY / QWERTZ / autre / indécis', () => {
    expect(classifyLayout(new Map([['KeyQ', 'a']]))).toBe('azerty');
    expect(classifyLayout(new Map([['KeyQ', 'q'], ['KeyY', 'y']]))).toBe('qwerty');
    expect(classifyLayout(new Map([['KeyY', 'z']]))).toBe('qwertz');
    expect(classifyLayout(new Map([['KeyQ', "'"], ['KeyW', ','], ['KeyS', 'o']]))).toBe('autre'); // Dvorak
    expect(classifyLayout(new Map([['KeyQ', 'b'], ['KeyW', 'é']]))).toBe('autre'); // BÉPO
    expect(classifyLayout(new Map([['KeyS', 's']]))).toBeNull();
  });

  it('clavier non reconnu → conseil (écran Commandes, aide H)', () => {
    learnKeyFromEvent({ code: 'KeyQ', key: 'b' });
    learnKeyFromEvent({ code: 'KeyW', key: 'é' });
    expect(keyboardLayoutName()).toBe('autre');
    expect(layoutAdvice()?.level).toBe('warn');
    expect(soloControlsHtml()).toContain('kb-advice');
    expect(keyLabel('KeyQ')).toBe('B'); // libellé réel appris
    setAssumedLayout(null, new Map([['KeyY', 'z'], ['KeyZ', 'y']]));
    expect(keyboardLayoutName()).toBe('qwertz');
    expect(layoutAdvice()?.text).toMatch(/QWERTZ/);
  });
});

describe('Préréglages pensés MacBook AZERTY', () => {
  it('solo : ZQSD + flèches, actions à la main gauche (A objet, E signature, R replacer, Espace drift)', () => {
    const s = soloBindings(P1_KEYS);
    expect([s.up[0], s.left[0], s.down[0], s.right[0]].map(keyLabel)).toEqual(['Z', 'Q', 'S', 'D']);
    expect(s.up).toContain('ArrowUp');
    expect(s.left).toContain('ArrowLeft');
    expect(keyLabel(s.item[0])).toBe('A');
    expect(keyLabel(s.signature[0])).toBe('E');
    expect(keyLabel(s.reset[0])).toBe('R');
    expect(s.drift[0]).toBe('Space');
  });

  it('J2 : tout à la main droite, rien d’absent sur un MacBook (pas de pavé numérique), ni réservé, ni modificatrice, ni touche morte', () => {
    for (const b of [P2_KEYS_IJKL, P2_KEYS_ARROWS]) {
      for (const c of allCodes(b)) {
        expect(MACBOOK_CODES.has(c), c).toBe(true);
        expect(RIGHT_HAND.has(c), c).toBe(true);
        expect(c).not.toMatch(/^Numpad/);
        expect(GLOBAL_KEYS).not.toContain(c);
        expect(isModifierCode(c)).toBe(false);
        expect(isDeadKey(c), c).toBe(false);
      }
      expect(allCodes(b).filter((c) => allCodes(P1_KEYS).includes(c))).toEqual([]);
    }
    for (const c of allCodes(SOLO_KEYS)) if (!isModifierCode(c)) expect(MACBOOK_CODES.has(c), c).toBe(true);
  });

  it('libellés AZERTY Mac des préréglages J2 : IJKL + M / U / O / Y ; flèches + = : Ù M', () => {
    const j = P2_KEYS_IJKL;
    expect([j.up, j.left, j.down, j.right, j.drift, j.item, j.signature, j.reset].map((l) => keyLabel(l[0]))).toEqual(['I', 'J', 'K', 'L', 'M', 'U', 'O', 'Y']);
    const a = P2_KEYS_ARROWS;
    expect([a.drift, a.item, a.signature, a.reset].map((l) => keyLabel(l[0]))).toEqual(['=', ':', 'Ù', 'M']);
    setAssumedLayout('qwerty');
    expect([a.drift, a.item, a.signature, a.reset].map((l) => keyLabel(l[0]))).toEqual(['/', '.', "'", ';']);
  });

  it('ancien préréglage « flèches » sauvegardé (pavé numérique, ⌫) → migré ; une réattribution perso est gardée', () => {
    const legacy = {
      left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'],
      drift: ['Slash', 'Numpad0'], item: ['Period', 'NumpadDecimal'], signature: ['Comma', 'Numpad1'], reset: ['Backspace'],
    };
    const c = parseKeyConfig(JSON.stringify({ preset: 'arrows', p1: P1_KEYS, p2: legacy }));
    expect(c.p2).toEqual(P2_KEYS_ARROWS);
    const custom = parseKeyConfig(JSON.stringify({ preset: 'arrows', p1: P1_KEYS, p2: { ...legacy, reset: ['KeyP'] } }));
    expect(custom.p2.reset).toEqual(P2_KEYS_ARROWS.reset); // KeyP réservée → défaut
    const mine = parseKeyConfig(JSON.stringify({ preset: 'arrows', p1: P1_KEYS, p2: { ...legacy, reset: ['KeyL'] } }));
    expect(mine.p2.drift).toEqual(['Slash', 'Numpad0']); // modifié par le joueur : intact
    expect(KEYS_STORAGE_KEY).toBe('elysee-kart.keys.v1');
  });
});

describe('Testeur de touches (describeKey)', () => {
  it('« M » AZERTY (Semicolon) = drift de J2 (IJKL) ; « , » (KeyM) = réglages du son', () => {
    const d = describeKey('Semicolon', 'm');
    expect(d.label).toBe('M');
    expect(d.p2).toEqual(['drift']);
    expect(d.p1).toEqual([]);
    const m = describeKey('KeyM', ',');
    expect(m.label).toBe(',');
    expect(m.global).toMatch(/son/);
  });

  it('préréglage flèches : « = » drift J2, « Ù » signature J2 ; Z = accélérer solo et J1', () => {
    const c = withPreset(defaultKeyConfig(), 'arrows');
    expect(describeKey('Slash', '=', c).p2).toEqual(['drift']);
    expect(describeKey('Quote', 'ù', c).p2).toEqual(['signature']);
    const z = describeKey('KeyW', 'z', c);
    expect(z.label).toBe('Z');
    expect(z.solo).toEqual(['up']);
    expect(z.p1).toEqual(['up']);
  });

  it('avertissements : ⌘, Ctrl, pavé numérique, touche morte', () => {
    expect(describeKey('MetaLeft').warnings.join()).toMatch(/relâche tout/);
    expect(describeKey('ControlLeft').warnings.join()).toMatch(/Mission Control/);
    expect(describeKey('Numpad0').warnings.join()).toMatch(/MacBook/);
    expect(describeKey('BracketLeft').warnings.join()).toMatch(/morte/);
    expect(describeKey('KeyS').warnings).toEqual([]);
  });
});

type Listener = (e: unknown) => void;
class FakeTarget {
  private readonly ls = new Map<string, Listener[]>();
  addEventListener(type: string, fn: Listener): void {
    this.ls.set(type, [...(this.ls.get(type) ?? []), fn]);
  }
  fire(type: string, e: unknown = {}): void {
    for (const fn of this.ls.get(type) ?? []) fn(e);
  }
}
class FakeWindow extends FakeTarget {
  readonly document = Object.assign(new FakeTarget(), { visibilityState: 'visible' });
  down(code: string, extra: Record<string, unknown> = {}): void {
    this.fire('keydown', { code, repeat: false, preventDefault: () => undefined, ...extra });
  }
  up(code: string): void {
    this.fire('keyup', { code });
  }
}

describe('Input : touches jamais bloquées (Mac)', () => {
  function make(): { w: FakeWindow; input: Input } {
    const w = new FakeWindow();
    return { w, input: new Input(w as unknown as Window) };
  }

  it('perte de focus (blur) : tout est relâché', () => {
    const { w, input } = make();
    w.down('KeyW');
    w.down('Space');
    expect(input.poll().throttle).toBe(1);
    w.fire('blur');
    const o = input.poll();
    expect(o.throttle).toBe(0);
    expect(o.drift).toBe(false);
    expect(input.anyKeyHeld()).toBe(false);
  });

  it('onglet masqué (visibilitychange) et menu contextuel : tout est relâché', () => {
    const { w, input } = make();
    w.down('ArrowUp');
    w.document.visibilityState = 'hidden';
    w.document.fire('visibilitychange');
    expect(input.poll().throttle).toBe(0);
    w.document.visibilityState = 'visible';
    w.down('ArrowLeft');
    w.fire('contextmenu');
    expect(input.poll().steer).toBe(0);
  });

  it('⌘ : une touche frappée avec ⌘ est ignorée ; relâcher ⌘ relâche tout (keyup perdus sur macOS)', () => {
    const { w, input } = make();
    w.down('KeyW');
    w.down('MetaLeft', { metaKey: true });
    w.down('KeyD', { metaKey: true }); // ⌘D : raccourci, pas un virage
    expect(input.poll().steer).toBe(0);
    // macOS n'envoie jamais le keyup de Z relâchée pendant ⌘
    w.up('MetaLeft');
    expect(input.poll().throttle).toBe(0);
  });

  it('répétition automatique : pas de nouveau front (replacer) ; position vide (IME) ignorée', () => {
    const { w, input } = make();
    w.down('KeyR');
    expect(input.consumeReset(0)).toBe(true);
    w.down('KeyR', { repeat: true });
    expect(input.consumeReset(0)).toBe(false);
    w.down('', { key: 'Process' });
    expect(input.anyKeyHeld()).toBe(true); // seul R
    w.up('KeyR');
    expect(input.anyKeyHeld()).toBe(false);
  });

  it('J2 aux flèches au clavier : = drift, : objet, ù signature, M replacer', () => {
    setKeyConfig(withPreset(defaultKeyConfig(), 'arrows'));
    const { w, input } = make();
    input.setPlayerCount(2);
    w.down('ArrowUp');
    w.down('Slash');
    w.down('Period');
    w.down('Quote');
    input.poll();
    const p2 = input.getInput(1);
    expect(p2.throttle).toBe(1);
    expect(p2.drift && p2.useItem && p2.useSignature).toBe(true);
    w.down('Semicolon');
    expect(input.consumeReset(1)).toBe(true);
  });
});
