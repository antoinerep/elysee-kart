/**
 * Écran partagé : entrées par joueur (`Input.getInput(i)`), absence de conflit de touches, mise en page.
 */
import { describe, expect, it } from 'vitest';
import { Input } from '../../src/core/Input';
import { allCodes, GLOBAL_KEYS, P1_KEYS, P2_KEYS, P2_KEYS_ARROWS, SOLO_KEYS } from '../../src/core/keyBindings';
import { chooseLayout, hudInset, viewportRects } from '../../src/core/SplitScreen';

type Listener = (e: unknown) => void;

/** Cible d'événements minimale (window factice) : clavier simulé par `code`. */
class FakeWindow {
  private readonly ls = new Map<string, Listener[]>();
  addEventListener(type: string, fn: Listener): void {
    const a = this.ls.get(type) ?? [];
    a.push(fn);
    this.ls.set(type, a);
  }
  fire(type: string, e: unknown): void {
    for (const fn of this.ls.get(type) ?? []) fn(e);
  }
  down(code: string): void {
    this.fire('keydown', { code, repeat: false, preventDefault: () => undefined });
  }
  up(code: string): void {
    this.fire('keyup', { code });
  }
}

function make(): { w: FakeWindow; input: Input } {
  const w = new FakeWindow();
  const input = new Input(w as unknown as Window);
  return { w, input };
}

describe('Touches : aucun conflit', () => {
  it('J1 et J2 sont disjoints, sans touche globale ni Ctrl (Ctrl+W fermerait l’onglet)', () => {
    const a = allCodes(P1_KEYS);
    const b = allCodes(P2_KEYS);
    for (const c of a) expect(b).not.toContain(c);
    for (const c of [...a, ...b]) {
      expect(GLOBAL_KEYS).not.toContain(c);
      expect(c).not.toMatch(/^Control|^Meta/);
    }
  });

  it('aucune touche n’a deux rôles dans un même jeu', () => {
    for (const b of [SOLO_KEYS, P1_KEYS, P2_KEYS, P2_KEYS_ARROWS]) {
      const all = allCodes(b);
      expect(new Set(all).size).toBe(all.length);
    }
  });
});

describe('Input par joueur', () => {
  it('solo : API historique inchangée (flèches et WASD pilotent J1)', () => {
    const { w, input } = make();
    expect(input.players).toBe(1);
    w.down('ArrowUp');
    w.down('KeyA');
    const i = input.poll();
    expect(i.throttle).toBe(1);
    expect(i.steer).toBe(-1);
    w.up('ArrowUp');
    w.up('KeyA');
    w.down('KeyX');
    w.down('KeyC');
    const j = input.getInput(0);
    expect(j.useItem).toBe(true);
    expect(j.useSignature).toBe(true);
  });

  it('2 joueurs : ZQSD → J1 seulement, IJKL (préréglage par défaut) → J2 seulement', () => {
    const { w, input } = make();
    input.setPlayerCount(2);
    w.down('KeyW');
    w.down('KeyD');
    w.down('Space');
    let p1 = input.getInput(0);
    let p2 = input.getInput(1);
    expect(p1.throttle).toBe(1);
    expect(p1.steer).toBe(1);
    expect(p1.drift).toBe(true);
    expect(p2.throttle).toBe(0);
    expect(p2.steer).toBe(0);
    expect(p2.drift).toBe(false);
    w.up('KeyW');
    w.up('KeyD');
    w.up('Space');
    w.down('KeyI');
    w.down('KeyJ');
    w.down('Semicolon');
    w.down('KeyU');
    w.down('KeyO');
    p1 = input.getInput(0);
    p2 = input.getInput(1);
    expect(p1.throttle).toBe(0);
    expect(p1.steer).toBe(0);
    expect(p1.drift).toBe(false);
    expect(p1.useItem).toBe(false);
    expect(p2.throttle).toBe(1);
    expect(p2.steer).toBe(-1);
    expect(p2.drift).toBe(true);
    expect(p2.useItem).toBe(true);
    expect(p2.useSignature).toBe(true);
  });

  it('2 joueurs : objet / signature de J1 (A-AZERTY = KeyQ, E) sans effet sur J2', () => {
    const { w, input } = make();
    input.setPlayerCount(2);
    w.down('KeyE');
    w.down('KeyQ');
    const p1 = input.getInput(0);
    const p2 = input.getInput(1);
    expect(p1.useItem).toBe(true);
    expect(p1.useSignature).toBe(true);
    expect(p2.useItem).toBe(false);
    expect(p2.useSignature).toBe(false);
  });

  it('figures et replacement séparés par joueur', () => {
    const { w, input } = make();
    input.setPlayerCount(2);
    input.setAirborne(false, 0);
    input.setAirborne(true, 1);
    w.down('KeyK'); // J2 en l'air → backflip
    w.down('KeyS'); // J1 au sol → rien
    expect(input.getInput(0).trick).toBe(false);
    const p2 = input.getInput(1);
    expect(p2.trick).toBe(true);
    expect(p2.trickDir).toBe('backflip');
    input.consumeTrick(1);
    expect(input.getInput(0) && input.getInput(1).trick).toBe(false);
    w.down('KeyY');
    expect(input.consumeReset(0)).toBe(false);
    expect(input.consumeReset(1)).toBe(true);
    w.down('KeyR');
    expect(input.consumeReset(1)).toBe(false);
    expect(input.consumeReset(0)).toBe(true);
  });

  it('retour au solo : J2 neutre, flèches de nouveau à J1', () => {
    const { w, input } = make();
    input.setPlayerCount(2);
    input.setPlayerCount(1);
    w.down('ArrowUp');
    expect(input.getInput(0).throttle).toBe(1);
    expect(input.getInput(1).throttle).toBe(0);
  });

  it('source tactile = J1', () => {
    const { input } = make();
    input.setPlayerCount(2);
    input.touch.active = true;
    input.touch.throttle = 1;
    expect(input.getInput(0).throttle).toBe(1);
    expect(input.getInput(1).throttle).toBe(0);
  });
});

describe('Mise en page écran partagé', () => {
  it('haut/bas par défaut, gauche/droite sur écran très large, plein écran en solo', () => {
    expect(chooseLayout(1, 1280, 720)).toBe('none');
    expect(chooseLayout(2, 1280, 720)).toBe('horizontal');
    expect(chooseLayout(2, 1440, 900)).toBe('horizontal');
    expect(chooseLayout(2, 3440, 1440)).toBe('vertical');
  });

  it('viewports : J1 en haut (origine bas-gauche), les deux couvrent l’écran', () => {
    const r = viewportRects('horizontal', 1280, 721);
    expect(r).toHaveLength(2);
    expect(r[0].y).toBeGreaterThan(r[1].y);
    expect(r[0].h + r[1].h).toBe(721);
    expect(r[0].w).toBe(1280);
    const v = viewportRects('vertical', 3440, 1440);
    expect(v[0].x).toBe(0);
    expect(v[0].w + v[1].w).toBe(3440);
    expect(hudInset('horizontal', 0)).toBe('0 0 50% 0');
    expect(hudInset('horizontal', 1)).toBe('50% 0 0 0');
    expect(hudInset('none', 0)).toBeNull();
  });
});
