/** Écrans de fin : ni Espace ni les boutons de conduite de la manette ne les traversent (`core/endGuard.ts`). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Input, type MenuAction } from '../../src/core/Input';
import { EndGuard } from '../../src/core/endGuard';

afterEach(() => vi.unstubAllGlobals());

function setup() {
  let now = 10_000;
  vi.stubGlobal('performance', { now: () => now });
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  const pad = { index: 0, id: 'pad', connected: true, axes: [0, 0], buttons };
  vi.stubGlobal('navigator', { getGamepads: () => [pad] });
  const ls = new Map<string, ((e: unknown) => void)[]>();
  const input = new Input({ addEventListener: (t: string, f: (e: unknown) => void) => ls.set(t, [...(ls.get(t) ?? []), f]) } as unknown as Window);
  const fire = (t: string, code: string): void => ls.get(t)?.forEach((f) => f({ code, repeat: false, preventDefault: () => undefined }));
  input.poll();
  let screen = 0;
  const guard = new EndGuard(() => screen);
  /** Actions validées depuis le dernier appel : la file est vidée après chaque appui, comme à chaque image du jeu. */
  let out: MenuAction[] = [];
  const drain = (): void => {
    for (let a = input.nextMenuAction(); a; a = input.nextMenuAction()) if (guard.allows(input.menuQuiet)) out.push(a);
  };
  const accepted = (): MenuAction[] => {
    const r = out;
    out = [];
    return r;
  };
  return {
    accepted,
    wait: (ms: number) => void (now += ms),
    show: () => ((screen = 1), guard.sync()),
    key: (code: string) => (fire('keydown', code), drain(), (now += 60), fire('keyup', code)),
    button: (i: number) => {
      buttons[i] = { pressed: true, value: 1 };
      input.poll();
      drain();
      now += 60;
      buttons[i] = { pressed: false, value: 0 };
      input.poll();
    },
  };
}

describe('Garde des écrans de fin', () => {
  it('Espace martelé ne valide jamais ; reposé, il valide', () => {
    const t = setup();
    t.key('Space');
    t.accepted();
    t.show();
    for (let i = 0; i < 20; i++) (t.wait(250), t.key('Space'));
    expect(t.accepted()).toEqual([]);
    t.wait(1000);
    t.key('Space');
    expect(t.accepted()).toEqual(['confirm']);
  });

  it('Entrée et Start valident après un court délai, pas avant', () => {
    const t = setup();
    t.show();
    t.key('Enter');
    t.button(9);
    expect(t.accepted()).toEqual([]);
    t.wait(1100);
    t.key('Enter');
    t.button(9);
    expect(t.accepted()).toEqual(['confirm', 'confirm']);
  });

  it('manette : A et B (accélérer, freiner) martelés ne valident ni ne quittent', () => {
    const t = setup();
    t.button(0);
    t.accepted();
    t.show();
    for (let i = 0; i < 10; i++) (t.wait(250), t.button(0), t.button(1));
    expect(t.accepted()).toEqual([]);
    t.wait(1000);
    t.button(0);
    expect(t.accepted()).toEqual(['confirm']);
  });
});
