import { beforeEach, describe, expect, it } from 'vitest';
import { getKeyConfig, setKeyConfig, defaultKeyConfig } from '../../src/core/keyBindings';
import { defaultA11yPrefs, getA11yPrefs, isAssisted, setA11yPrefs, updateA11yPrefs, type SteerAssistLevel } from '../../src/ui/a11yPrefs';
import { BEGINNER_STORAGE_KEY, beginnerAidsOn, setBeginnerAids } from '../../src/ui/beginnerAids';

const data = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) },
});

const state = (i: number) => [getA11yPrefs().players[i].steer, getA11yPrefs().players[i].autoDrift, getKeyConfig().autoGas[i]];
const steer = (i: number, v: SteerAssistLevel) => updateA11yPrefs((p) => (p.players[i].steer = v));
const drift = (i: number, v: boolean) => updateA11yPrefs((p) => (p.players[i].autoDrift = v));
const gas = (i: number, v: boolean) => {
  const g: [boolean, boolean] = [...getKeyConfig().autoGas];
  g[i] = v;
  setKeyConfig({ ...getKeyConfig(), autoGas: g });
};

describe('interrupteur « Aides débutant »', () => {
  beforeEach(() => {
    data.clear();
    setA11yPrefs(defaultA11yPrefs());
    setKeyConfig(defaultKeyConfig());
  });

  it('éteint par défaut ; activer puis désactiver', () => {
    expect([beginnerAidsOn(0), beginnerAidsOn(1)]).toEqual([false, false]);
    setBeginnerAids(0, true);
    expect(state(0)).toEqual(['strong', true, true]);
    expect([beginnerAidsOn(0), isAssisted(0)]).toEqual([true, true]);
    setBeginnerAids(0, false);
    expect(state(0)).toEqual(['off', false, false]);
    expect(data.has(BEGINNER_STORAGE_KEY)).toBe(false);
  });

  it('J1 et J2 séparés', () => {
    gas(0, true);
    setBeginnerAids(1, true);
    expect(state(0)).toEqual(['off', false, true]);
    expect(state(1)).toEqual(['strong', true, true]);
    setBeginnerAids(0, true);
    setBeginnerAids(1, false);
    expect(state(1)).toEqual(['off', false, false]);
    expect(beginnerAidsOn(0)).toBe(true);
    setBeginnerAids(0, false);
    expect(state(0)).toEqual(['off', false, true]);
  });

  it('rend les réglages d’avant et respecte le niveau de direction choisi', () => {
    steer(0, 'light');
    gas(0, true);
    setBeginnerAids(0, true);
    expect(state(0)).toEqual(['light', true, true]);
    setBeginnerAids(0, false);
    expect(state(0)).toEqual(['light', false, true]);
  });

  it('suit le panneau Accessibilité', () => {
    steer(0, 'light');
    drift(0, true);
    expect(beginnerAidsOn(0)).toBe(false);
    gas(0, true);
    expect(beginnerAidsOn(0)).toBe(true);
    setBeginnerAids(0, false); // rien à rendre : tout s'éteint
    expect(state(0)).toEqual(['off', false, false]);
  });

  it('garde un réglage changé à la main pendant les aides', () => {
    setBeginnerAids(0, true);
    steer(0, 'light');
    expect(beginnerAidsOn(0)).toBe(true);
    setBeginnerAids(0, false);
    expect(state(0)).toEqual(['light', false, false]);
  });

  it('une aide coupée à la main puis réactivée : les autres retrouvent leur valeur d’origine', () => {
    setBeginnerAids(0, true);
    drift(0, false);
    expect(beginnerAidsOn(0)).toBe(false);
    setBeginnerAids(0, true);
    setBeginnerAids(0, false);
    expect(state(0)).toEqual(['off', false, false]);
  });

  it('s’éteint toujours, même si le gaz et le drift étaient déjà là', () => {
    drift(0, true);
    gas(0, true);
    setBeginnerAids(0, true);
    steer(0, 'light');
    setBeginnerAids(0, false);
    expect(state(0)).toEqual(['off', true, true]);
  });

  it('stockage illisible', () => {
    data.set(BEGINNER_STORAGE_KEY, '{"p1":{"steer":3}');
    setBeginnerAids(0, true);
    setBeginnerAids(0, false);
    expect(state(0)).toEqual(['off', false, false]);
  });
});
