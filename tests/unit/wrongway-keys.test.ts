/**
 * Sens inverse (src/core/wrongWay.ts + RaceManager) et disposition clavier 2 joueurs (src/core/keyBindings.ts) :
 * seuils / hystérésis / gel en l'air, préréglages sans collision, réattribution + conflits, gaz automatique.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { Scene } from 'three';
import * as T from '../../src/physics/tuning';
import { createWrongWayState, updateWrongWay } from '../../src/core/wrongWay';
import { RaceManager } from '../../src/core/RaceManager';
import type { KartInput } from '../../src/core/types';
import { ringTrack } from './helpers/ringTrack';
import {
  GLOBAL_KEYS,
  P1_KEYS,
  P2_KEYS_ARROWS,
  P2_KEYS_IJKL,
  SOLO_KEYS,
  allCodes,
  collisions,
  defaultKeyConfig,
  isModifierCode,
  keyLabel,
  parseKeyConfig,
  rebind,
  setAssumedLayout,
  setKeyConfig,
  soloBindings,
  withDefaults,
  withPreset,
} from '../../src/core/keyBindings';
import { Input } from '../../src/core/Input';

const DT = T.FIXED_DT;
function run(s: ReturnType<typeof createWrongWayState>, seconds: number, dot: number, speed: number, frozen = false, respawn = false): boolean {
  let on = s.on;
  for (let t = 0; t < seconds - 1e-9; t += DT) on = updateWrongWay(s, DT, dot, speed, frozen, respawn);
  return on;
}

describe('Sens inverse — détection', () => {
  it(`alerte après ${T.WRONG_WAY_DELAY} s à contresens et au-dessus de ${T.WRONG_WAY_MIN_SPEED} m/s seulement`, () => {
    const s = createWrongWayState();
    expect(run(s, T.WRONG_WAY_DELAY - 0.1, -1, 10)).toBe(false);
    expect(run(s, 0.15, -1, 10)).toBe(true);
    // trop lent : rien
    const slow = createWrongWayState();
    expect(run(slow, 3, -1, T.WRONG_WAY_MIN_SPEED - 0.5)).toBe(false);
    // de travers mais pas à contresens (cos > seuil) : rien
    const side = createWrongWayState();
    expect(run(side, 3, T.WRONG_WAY_DOT + 0.1, 15)).toBe(false);
    // marche arrière (vitesse négative) en regardant à l'envers = on avance dans le bon sens : rien
    const rev = createWrongWayState();
    expect(run(rev, 3, -1, -6)).toBe(false);
  });

  it('hystérésis : pas de clignotement autour du seuil, sortie franche dans le bon sens', () => {
    const s = createWrongWayState();
    run(s, 1, -1, 10);
    expect(s.on).toBe(true);
    // entre les deux seuils : reste allumé
    expect(run(s, 2, (T.WRONG_WAY_DOT + T.WRONG_WAY_CLEAR_DOT) / 2, 10)).toBe(true);
    // bref passage dans le bon sens (< WRONG_WAY_CLEAR_TIME) : reste allumé
    expect(run(s, T.WRONG_WAY_CLEAR_TIME * 0.5, 1, 10)).toBe(true);
    expect(run(s, 0.05, -1, 10)).toBe(true);
    // dans le bon sens assez longtemps : éteint
    expect(run(s, T.WRONG_WAY_CLEAR_TIME + 0.05, 1, 10)).toBe(false);
    // et ne se rallume pas immédiatement
    expect(run(s, 0.3, -1, 10)).toBe(false);
  });

  it('ignorée en l’air / en figure / en culbute (gelée), effacée pendant un respawn', () => {
    const s = createWrongWayState();
    expect(run(s, 3, -1, 20, true)).toBe(false); // en l'air à contresens : aucun décompte
    run(s, 1, -1, 10);
    expect(s.on).toBe(true);
    expect(run(s, 2, 1, 20, true)).toBe(true); // en l'air dans le bon sens : l'alerte reste (gel)
    expect(s.time).toBeGreaterThan(2); // le chrono de l'alerte continue
    expect(run(s, DT, -1, 10, false, true)).toBe(false); // respawn → effacée
    expect(s.time).toBe(0);
  });

  it('RaceManager : un kart lancé à contresens déclenche l’alerte, puis l’éteint en repartant dans le bon sens', () => {
    const track = ringTrack();
    const race = new RaceManager(new Scene(), track, { playerCharacterId: 'philippe', difficulty: '100cc', bots: 0, skipCountdown: true });
    const k = race.karts[0];
    const go: KartInput = { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false };
    const step = (sec: number): void => {
      for (let i = 0; i < Math.round(sec / DT); i++) race.step(DT, go);
    };
    step(1);
    expect(race.isWrongWay(0)).toBe(false);
    k.yaw += Math.PI;
    k.velocity.multiplyScalar(-1);
    step(T.WRONG_WAY_DELAY + 0.4);
    expect(race.isWrongWay(0)).toBe(true);
    expect(race.player.wrongWay).toBe(true);
    expect(race.wrongWayTime(0)).toBeGreaterThan(0);
    k.yaw += Math.PI;
    k.velocity.multiplyScalar(-1);
    step(T.WRONG_WAY_CLEAR_TIME + 0.3);
    expect(race.isWrongWay(0)).toBe(false);
  });
});

describe('Disposition clavier 2 joueurs', () => {
  afterEach(() => setKeyConfig(defaultKeyConfig()));

  it('aucune collision J1/J2 dans chaque préréglage, ni touche globale ni modificatrice', () => {
    for (const p2 of [P2_KEYS_IJKL, P2_KEYS_ARROWS]) {
      expect(collisions(P1_KEYS, p2)).toEqual([]);
      for (const c of [...allCodes(P1_KEYS), ...allCodes(p2)]) {
        expect(GLOBAL_KEYS).not.toContain(c);
        expect(isModifierCode(c), c).toBe(false);
      }
    }
    for (const b of [SOLO_KEYS, P1_KEYS, P2_KEYS_IJKL, P2_KEYS_ARROWS]) {
      const all = allCodes(b);
      expect(new Set(all).size).toBe(all.length);
    }
  });

  it('main gauche / main droite : J1 à gauche de T-G-B, J2 (IJKL) à droite de Y-H-N', () => {
    const leftHand = /^(Key[QWERTASDFGZXCVB]|Space)$/;
    for (const c of allCodes(P1_KEYS)) expect(c, c).toMatch(leftHand);
    const rightHand = /^(Key[YUIOPHJKLNM]|Semicolon|Quote|Comma|Period|Slash|BracketLeft|BracketRight)$/;
    for (const c of allCodes(P2_KEYS_IJKL)) expect(c, c).toMatch(rightHand);
  });

  it('solo : ZQSD + flèches, Espace / Maj drift, X / A objet, C / E signature', () => {
    const s = soloBindings(P1_KEYS);
    expect(s.up).toEqual(expect.arrayContaining(['KeyW', 'ArrowUp']));
    expect(s.left).toEqual(expect.arrayContaining(['KeyA', 'ArrowLeft']));
    expect(s.drift).toEqual(expect.arrayContaining(['Space', 'ShiftLeft']));
    expect(s.item).toEqual(expect.arrayContaining(['KeyX', 'KeyQ']));
    expect(s.signature).toEqual(expect.arrayContaining(['KeyC', 'KeyE']));
    const all = allCodes(s);
    expect(new Set(all).size).toBe(all.length);
  });

  it('libellés selon la disposition (AZERTY / QWERTY / carte du navigateur)', () => {
    setAssumedLayout('azerty');
    expect(keyLabel('KeyQ')).toBe('A');
    expect(keyLabel('KeyW')).toBe('Z');
    expect(keyLabel('Semicolon')).toBe('M');
    expect(keyLabel('Space')).toBe('Espace');
    setAssumedLayout('qwerty');
    expect(keyLabel('KeyQ')).toBe('Q');
    expect(keyLabel('Semicolon')).toBe(';');
    setAssumedLayout(null, new Map([['KeyQ', 'a'], ['Semicolon', 'm']]));
    expect(keyLabel('KeyQ')).toBe('A');
    expect(keyLabel('Semicolon')).toBe('M');
    setAssumedLayout('azerty');
  });

  it('réattribution : touche unique, refus des touches réservées / modificatrices', () => {
    const c = defaultKeyConfig();
    const r = rebind(c, 0, 'drift', 'KeyV');
    expect(r.ok).toBe(false); // V = partage d'écran (global)
    expect(rebind(c, 0, 'drift', 'ShiftLeft').ok).toBe(false);
    expect(rebind(c, 1, 'item', 'Escape').ok).toBe(false);
    const ok = rebind(c, 0, 'drift', 'KeyT');
    expect(ok.ok).toBe(true);
    expect(ok.config.p1.drift).toEqual(['KeyT']);
    expect(ok.conflict).toBeUndefined();
    expect(c.p1.drift).toEqual(['Space']); // config d'origine intacte
  });

  it('conflit : la touche est retirée à l’autre action (échange si elle n’a plus de touche)', () => {
    const c = defaultKeyConfig();
    // J1 prend le « U » de J2 (objet, touche unique) → J2 · objet reçoit l'ancienne touche de J1 · objet (KeyQ)
    const r = rebind(c, 0, 'item', 'KeyU');
    expect(r.ok).toBe(true);
    expect(r.conflict).toEqual({ player: 1, action: 'item' });
    expect(r.config.p1.item).toEqual(['KeyU']);
    expect(r.config.p2.item).toEqual(['KeyQ']);
    expect(collisions(r.config.p1, r.config.p2)).toEqual([]);
    // Conflit interne à J1 : E (signature) → drift ; la signature garde C
    const r2 = rebind(c, 0, 'drift', 'KeyE');
    expect(r2.conflict).toEqual({ player: 0, action: 'signature' });
    expect(r2.config.p1.signature).toEqual(['KeyC']);
    const all = allCodes(r2.config.p1);
    expect(new Set(all).size).toBe(all.length);
  });

  it('préréglages, défaut et sauvegarde (elysee-kart.keys.v1)', () => {
    const store = new Map<string, string>();
    const g = globalThis as unknown as { localStorage?: unknown };
    const prev = g.localStorage;
    g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
    try {
      let c = withPreset(defaultKeyConfig(), 'arrows');
      expect(c.p2.up).toEqual(['ArrowUp']);
      c = rebind(c, 1, 'drift', 'KeyL').config;
      c = { ...c, autoGas: [true, false] };
      setKeyConfig(c);
      const back = parseKeyConfig(store.get('elysee-kart.keys.v1') ?? null);
      expect(back.preset).toBe('arrows');
      expect(back.p2.drift).toEqual(['KeyL']);
      expect(back.autoGas).toEqual([true, false]);
      const d = withDefaults(back, 1);
      expect(d.p2.drift).toEqual(P2_KEYS_ARROWS.drift);
      expect(parseKeyConfig('{"p1":{"drift":["MetaLeft"]}}').p1.drift).toEqual(P1_KEYS.drift);
      expect(parseKeyConfig('pas du json').preset).toBe('ijkl');
    } finally {
      g.localStorage = prev;
    }
  });
});

type Listener = (e: unknown) => void;
class FakeWindow {
  private readonly ls = new Map<string, Listener[]>();
  addEventListener(type: string, fn: Listener): void {
    this.ls.set(type, [...(this.ls.get(type) ?? []), fn]);
  }
  down(code: string): void {
    for (const fn of this.ls.get('keydown') ?? []) fn({ code, repeat: false, preventDefault: () => undefined });
  }
  up(code: string): void {
    for (const fn of this.ls.get('keyup') ?? []) fn({ code });
  }
}

describe('Input : préréglages, réattribution à chaud, gaz automatique', () => {
  afterEach(() => setKeyConfig(defaultKeyConfig()));

  it('préréglage « flèches » (MacBook, main droite) : J2 pilote aux flèches + = : ù M', () => {
    setKeyConfig(withPreset(defaultKeyConfig(), 'arrows'));
    const w = new FakeWindow();
    const input = new Input(w as unknown as Window);
    input.setPlayerCount(2);
    w.down('ArrowUp');
    w.down('ArrowRight');
    w.down('Slash');
    w.down('Period');
    w.down('Quote');
    const p1 = input.getInput(0);
    const p2 = input.getInput(1);
    expect(p1.throttle + Math.abs(p1.steer)).toBe(0);
    expect(p2.throttle).toBe(1);
    expect(p2.steer).toBe(1);
    expect(p2.drift && p2.useItem && p2.useSignature).toBe(true);
    w.down('Semicolon');
    expect(input.consumeReset(1)).toBe(true);
  });

  it('réattribution prise en compte immédiatement, gaz automatique (suspendu pendant les feux)', () => {
    const w = new FakeWindow();
    const input = new Input(w as unknown as Window);
    input.setPlayerCount(2);
    const p2 = (): KartInput => {
      input.poll();
      return input.getInput(1);
    };
    setKeyConfig({ ...rebind(defaultKeyConfig(), 1, 'drift', 'Quote').config, autoGas: [false, true] });
    expect(input.poll().throttle).toBe(0);
    expect(p2().throttle).toBe(1); // gaz auto J2
    w.down('KeyK'); // freiner coupe le gaz auto
    expect(p2().throttle).toBe(0);
    expect(p2().brake).toBe(1);
    w.up('KeyK');
    input.autoGasSuspended = true;
    expect(p2().throttle).toBe(0);
    input.autoGasSuspended = false;
    w.down('Quote');
    expect(p2().drift).toBe(true);
    w.up('Quote');
    w.down('Semicolon'); // ancienne touche : plus de drift
    expect(p2().drift).toBe(false);
  });
});
