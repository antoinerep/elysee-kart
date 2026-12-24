/** Manettes : libellés selon le modèle, attribution stable, appareil en main, dosage et destinataire des vibrations. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Input } from '../../src/core/Input';
import { Haptics, HAPTIC_SPECS, hapticDose, impactForce, type Dose, type HapticKind } from '../../src/core/haptics';
import { backLabel, okLabel, padButtons, padName } from '../../src/core/padLabels';
import { defaultA11yPrefs, parseA11yPrefs, setA11yPrefs } from '../../src/ui/a11yPrefs';

type Effect = { type: string; duration: number; strongMagnitude: number; weakMagnitude: number };
class Pad {
  connected = true;
  mapping = 'standard';
  axes = [0, 0, 0, 0];
  buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
  effects: Effect[] = [];
  vibrationActuator: unknown = { playEffect: (type: string, p: Dose) => (this.effects.push({ type, ...p }), Promise.resolve('complete')) };
  constructor(readonly index: number, public id = 'Pad (Vendor: 0000 Product: 0000)') {}
  press(i: number, v = true): void {
    this.buttons[i] = { pressed: v, touched: v, value: v ? 1 : 0 };
  }
}
class FakeWindow {
  private readonly map = new Map<string, ((e: unknown) => void)[]>();
  addEventListener(t: string, fn: (e: unknown) => void): void {
    this.map.set(t, [...(this.map.get(t) ?? []), fn]);
  }
  key(code: string): void {
    for (const type of ['keydown', 'keyup']) for (const f of this.map.get(type) ?? []) f({ code, key: '', repeat: false, target: null, metaKey: false, ctrlKey: false, preventDefault: () => {} });
  }
}

let pads: (Pad | null)[] = [];
let win: FakeWindow;
let input: Input;
beforeEach(() => {
  pads = [];
  vi.stubGlobal('navigator', { getGamepads: () => pads });
  win = new FakeWindow();
  input = new Input(win as unknown as Window);
  setA11yPrefs({ ...defaultA11yPrefs(), reducedMotion: 'off' });
});
afterEach(() => vi.unstubAllGlobals());

/** Appui puis relâchement. */
function tap(p: Pad, i: number): void {
  p.press(i);
  input.poll();
  p.press(i, false);
  input.poll();
}

describe('libellés', () => {
  it.each([
    ['Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'xbox'],
    ['Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', 'xbox'],
    ['Xbox Wireless Controller Extended Gamepad', 'xbox'],
    ['Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', 'playstation'],
    ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'playstation'],
    ['54c-9cc-Wireless Controller', 'playstation'],
    ['Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', 'nintendo'],
    ['057e-2009-Pro Controller', 'nintendo'],
    ['Joy-Con (L) (STANDARD GAMEPAD Vendor: 057e Product: 2006)', 'generic'],
    ['8BitDo Pro 2 (Vendor: 2dc8 Product: 6006)', 'generic'],
    ['', 'generic'],
  ])('%s → %s', (id, kind) => expect(padButtons(id).kind).toBe(kind));

  it('Nintendo : A/B et X/Y inversés par rapport à Xbox, aux mêmes positions', () => {
    const x = padButtons('Xbox');
    const n = padButtons('Pro Controller');
    expect([x.bottom, x.right, x.left, x.top]).toEqual(['A', 'B', 'X', 'Y']);
    expect([n.bottom, n.right, n.left, n.top]).toEqual(['B', 'A', 'Y', 'X']);
    expect([okLabel(x), backLabel(x), okLabel(n), backLabel(n)]).toEqual(['A', 'B', 'A', 'B']);
    expect([padButtons('DualSense').select, padButtons('DualShock 4').select]).toEqual(['Create', 'Share']);
    expect([padName('8BitDo Pro 2 (Vendor: 2dc8 Product: 6006)'), padName('DualSense')]).toEqual(['8BitDo Pro 2', 'PlayStation']);
  });

  it('menus : A valide et B revient aussi sur Nintendo ; en course, les positions ne changent pas', () => {
    pads = [new Pad(0, 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)')];
    input.poll();
    tap(pads[0]!, 1);
    expect([input.nextMenuAction(), input.nextMenuAction()]).toEqual(['confirm', null]);
    tap(pads[0]!, 0);
    expect(input.nextMenuAction()).toBe('back');
    pads[0]!.press(0);
    expect(input.poll().throttle).toBe(1);
  });
});

describe('attribution', () => {
  it('appareil en main : manette au premier bouton, clavier à la première touche, écran au premier toucher', () => {
    const changes = vi.fn();
    input.onDeviceChange = changes;
    pads = [new Pad(0, 'Xbox')];
    input.poll();
    expect(input.padLabels(0)).toBeNull(); // branchée mais posée sur la table
    pads[0]!.axes[0] = 0.2; // stick usé
    input.poll();
    expect(input.padInUse(0)).toBeNull();
    pads[0]!.press(7);
    input.poll();
    expect(input.padLabels(0)?.kind).toBe('xbox');
    input.touchUsed();
    input.poll(); // gâchette toujours tenue : ce n'est pas un nouvel appui
    expect(input.padInUse(0)).toBeNull();
    tap(pads[0]!, 5);
    expect(input.padInUse(0)).toBe(pads[0]);
    win.key('ArrowUp');
    expect(input.padInUse(0)).toBeNull();
    expect(changes).toHaveBeenCalledTimes(4);
  });

  it('solo : la dernière manette touchée conduit, sans double validation', () => {
    pads = [new Pad(0), new Pad(1)];
    input.poll();
    expect(input.padOf(0)).toBe(0);
    tap(pads[1]!, 0);
    expect(input.padOf(0)).toBe(1);
    expect([input.nextMenuAction(), input.nextMenuAction()]).toEqual(['confirm', null]);
  });

  it('à deux : la manette de J2 débranchée ne lui donne pas celle de J1, et lui revient', () => {
    const lost = vi.fn();
    const found = vi.fn();
    pads = [new Pad(0), new Pad(1)];
    input.poll();
    input.setPlayerCount(2);
    input.onPadLost = lost;
    input.onPadFound = found;
    input.poll();
    tap(pads[0]!, 7);
    tap(pads[1]!, 7);
    const j2 = pads[1];
    pads[1] = null;
    input.poll();
    expect([input.padOf(0), input.padOf(1)]).toEqual([0, null]);
    expect(lost.mock.calls).toEqual([[1, true]]);
    input.setPlayerCount(2); // « Recommencer »
    input.poll();
    expect([input.padOf(0), input.padOf(1)]).toEqual([0, null]);
    input.clearMenuActions();
    j2!.press(0);
    pads[1] = j2;
    input.poll();
    expect([input.padOf(0), input.padOf(1)]).toEqual([0, 1]);
    expect(found).toHaveBeenCalledTimes(1);
    expect(input.nextMenuAction()).toBeNull(); // l'appui qui réveille la manette ne ferme pas la pause
  });

  it('à deux : une seule manette → J2, la suivante → J1 ; le clavier de J1 ne reprend pas la manette de J2', () => {
    pads = [null, new Pad(1)];
    input.setPlayerCount(2);
    input.poll();
    expect([input.padOf(0), input.padOf(1)]).toEqual([null, 1]);
    tap(pads[1]!, 7);
    win.key('KeyW');
    expect(input.padInUse(1)).toBe(pads[1]);
    pads[0] = new Pad(0);
    input.poll();
    expect([input.padOf(0), input.padOf(1)]).toEqual([0, 1]);
  });
});

const kart = () => ({ wallHitCount: 0, lastWallHitSpeed: 0, bumpCount: 0, lastBumpSpeed: 0, landingCount: 0, lastLandingSpeed: 0, miniTurboCount: 0, lastMiniTurboLevel: 0, hitCount: 0, spinoutTime: 0, driftLevel: 0, drifting: false });
const race = (n = 3): { karts: ReturnType<typeof kart>[]; racers: { finished: boolean }[]; isAutopilot(): boolean } => ({ karts: Array.from({ length: n }, kart), racers: Array.from({ length: n }, () => ({ finished: false })), isAutopilot: () => false });

describe('vibrations', () => {
  const dose = (k: HapticKind, f: number, reduced = false): Dose => ({ ...hapticDose({ startDelay: 0, duration: 0, strongMagnitude: 0, weakMagnitude: 0 }, k, f, reduced) });

  it('courtes, dans les bornes, plus fortes avec le choc, réduites sur demande', () => {
    for (const k of Object.keys(HAPTIC_SPECS) as HapticKind[]) {
      const [lo, hi, red] = [dose(k, 0), dose(k, 9), dose(k, 1, true)];
      expect(hi.duration, k).toBeLessThanOrEqual(250);
      for (const d of [lo, hi, red]) for (const m of [d.strongMagnitude, d.weakMagnitude]) expect(m >= 0 && m <= 1, k).toBe(true);
      expect(hi.strongMagnitude >= lo.strongMagnitude && hi.duration >= lo.duration, k).toBe(true);
      expect(red.duration < hi.duration && red.weakMagnitude < hi.weakMagnitude, k).toBe(true);
    }
    expect([impactForce('wall', 1), impactForce('wall', 99)]).toEqual([0, 1]);
    expect(impactForce('bump', 5)).toBeLessThan(impactForce('bump', 9));
  });

  function duo(): { h: Haptics; r: ReturnType<typeof race>; a: Pad; b: Pad } {
    const [a, b] = [new Pad(0), new Pad(1)];
    pads = [a, b];
    input.setPlayerCount(2);
    input.poll();
    tap(a, 7);
    tap(b, 7);
    const h = new Haptics(input);
    const r = race();
    h.bind(r, 2);
    return { h, r, a, b };
  }

  it('chacun ne sent que son kart, jamais celui des autres', () => {
    const { h, r, a, b } = duo();
    r.karts[1].wallHitCount++;
    r.karts[1].lastWallHitSpeed = 14;
    r.karts[2].bumpCount++; // bot, ou joueur distant
    h.onEvent({ type: 'hit', racerId: 0, targetId: 2 });
    h.update(0, r);
    expect([a.effects.length, b.effects.length]).toEqual([0, 1]);
    expect(b.effects[0]).toMatchObject({ type: 'dual-rumble', strongMagnitude: 0.8 });
    h.onEvent({ type: 'itemGet', racerId: 0 });
    h.update(1000, r);
    expect([a.effects.length, b.effects.length]).toEqual([1, 1]);
  });

  it('coup vu deux fois (événement et compteur) : un seul effet ; frottement : jamais continu', () => {
    const { h, r, a } = duo();
    r.karts[0].hitCount++;
    h.onEvent({ type: 'hit', racerId: 1, targetId: 0, effect: { kind: 'spinout', duration: 1 } });
    h.update(0, r);
    h.update(16, r);
    expect(a.effects).toHaveLength(1);
    a.effects.length = 0;
    let on = 0;
    for (let ms = 2000; ms < 7000; ms += 16) {
      r.karts[0].wallHitCount++;
      r.karts[0].bumpCount++;
      h.update(ms, r);
    }
    for (const e of a.effects) on += e.duration;
    expect(on / 5000).toBeLessThan(0.4);
  });

  it('paliers du drift, puis turbo violet seulement', () => {
    const { h, r, a } = duo();
    const k = r.karts[0];
    k.drifting = true;
    for (let l = 1; l <= 3; l++) {
      k.driftLevel = l;
      h.update(l * 1000, r);
    }
    expect(a.effects.map((e) => e.duration)).toEqual([30, 40, 50]);
    k.drifting = false;
    k.driftLevel = 0;
    k.miniTurboCount++;
    k.lastMiniTurboLevel = 1;
    h.update(5000, r);
    expect(a.effects).toHaveLength(3);
    k.miniTurboCount++;
    k.lastMiniTurboLevel = 3;
    h.update(6000, r);
    expect(a.effects[3]).toMatchObject({ duration: 160, weakMagnitude: 0.8 });
  });

  it('relais à deux : le conducteur sent la route, l’autre reçoit l’objet', () => {
    const { h, r, a, b } = duo();
    h.bind(r, 1, { driver: 1, holder: 0 });
    r.karts[0].wallHitCount++;
    h.update(0, r);
    h.onEvent({ type: 'itemGet', racerId: 0 });
    h.update(1000, r);
    expect([a.effects.map((e) => e.duration), b.effects.map((e) => e.duration)]).toEqual([[40], [60]]);
  });

  it('silence : réglage coupé, arrivé, clavier en main, moteur absent ou en panne', () => {
    const { h, r, a } = duo();
    const hit = (now: number): number => {
      a.effects.length = 0;
      r.karts[0].hitCount++;
      h.update(now, r);
      return a.effects.length;
    };
    expect(hit(0)).toBe(1);
    setA11yPrefs({ ...defaultA11yPrefs(), vibration: false });
    expect(hit(2000)).toBe(0);
    setA11yPrefs(defaultA11yPrefs());
    r.racers[0].finished = true;
    expect(hit(4000)).toBe(0);
    r.racers[0].finished = false;
    win.key('KeyW');
    expect(hit(6000)).toBe(0);
    tap(a, 7);
    a.vibrationActuator = null;
    expect(hit(8000)).toBe(0);
    a.vibrationActuator = { playEffect: () => { throw new TypeError('non géré'); } };
    expect(hit(10000)).toBe(0);
  });

  it('réglage mémorisé, activé par défaut', () => {
    expect([parseA11yPrefs(null).vibration, parseA11yPrefs('{}').vibration, parseA11yPrefs('{"vibration":false}').vibration]).toEqual([true, true, false]);
  });
});
