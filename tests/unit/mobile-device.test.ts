/** Écran allumé en course et reprise du son (src/mobile). */
import { describe, expect, it } from 'vitest';
import { AudioResume, type ResumableAudio } from '../../src/mobile/audioResume';
import { ScreenWakeLock } from '../../src/mobile/wakeLock';

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

function fakeWakeLock(refuse = false) {
  const locks: { released: boolean; fire: () => void }[] = [];
  return {
    locks,
    request: async () => {
      if (refuse) throw new Error('NotAllowedError');
      let cb = (): void => undefined;
      const l = { released: false, fire: () => cb() };
      locks.push(l);
      return {
        release: async () => {
          l.released = true;
          cb();
        },
        addEventListener: (_: 'release', fn: () => void) => (cb = fn),
      };
    },
  };
}

describe('écran allumé', () => {
  it('pris en course, rendu en pause, une seule demande à la fois', async () => {
    const api = fakeWakeLock();
    const w = new ScreenWakeLock(api, () => true);
    w.update(false, 0.016);
    expect(api.locks.length).toBe(0);
    w.update(true, 0.016);
    w.update(true, 0.016);
    await tick();
    w.update(true, 0.016);
    expect(api.locks.length).toBe(1);
    expect(w.held).toBe(true);
    w.update(false, 0.016);
    expect(w.held).toBe(false);
    expect(api.locks[0].released).toBe(true);
  });
  it('repris au retour sur l’onglet', async () => {
    const api = fakeWakeLock();
    let visible = true;
    const w = new ScreenWakeLock(api, () => visible);
    w.update(true, 0.016);
    await tick();
    visible = false;
    api.locks[0].fire(); // le navigateur rend le verrou
    w.update(true, 0.016);
    await tick();
    expect(w.held).toBe(false);
    visible = true;
    w.update(true, 0.016);
    await tick();
    expect(w.held).toBe(true);
    expect(w.acquired).toBe(2);
  });
  it('pause pendant la demande : rendu dès réception', async () => {
    const api = fakeWakeLock();
    const w = new ScreenWakeLock(api, () => true);
    w.update(true, 0.016);
    w.update(false, 0.016);
    await tick();
    expect(w.held).toBe(false);
    expect(api.locks[0].released).toBe(true);
  });
  it('API absente ou refus : aucune erreur', async () => {
    const none = new ScreenWakeLock(undefined, () => true);
    none.update(true, 0.016);
    expect(none.held).toBe(false);
    const no = new ScreenWakeLock(fakeWakeLock(true), () => true);
    no.update(true, 0.016);
    await tick();
    expect(no.held).toBe(false);
  });
});

function fakeAudio(state: string) {
  const ctx = {
    state,
    currentTime: 1,
    calls: [] as string[],
    suspend: async () => void (ctx.calls.push('suspend'), (ctx.state = 'suspended')),
    resume: async () => void (ctx.calls.push('resume'), (ctx.state = 'running')),
  };
  const a = { context: ctx as typeof ctx | null, isPaused: false, unlocks: 0, unlock: async () => void (a.unlocks++, a.context && (await a.context.resume())) };
  return { ctx, a: a as typeof a & ResumableAudio };
}

describe('reprise du son', () => {
  it('« interrupted » (iOS) relancé au toucher, rien si le son tourne', () => {
    const { ctx, a } = fakeAudio('interrupted');
    const s = new AudioResume(a);
    s.gesture();
    expect(a.unlocks).toBe(1);
    expect(ctx.state).toBe('running');
    s.gesture();
    expect(a.unlocks).toBe(1);
  });
  it('jamais pendant une pause du jeu', () => {
    const { a } = fakeAudio('suspended');
    a.isPaused = true;
    const s = new AudioResume(a, (fn) => fn());
    s.gesture();
    s.visible();
    expect(a.unlocks).toBe(0);
  });
  it('premier toucher : crée le contexte même s’il n’existe pas', () => {
    const { a } = fakeAudio('running');
    a.context = null;
    new AudioResume(a).gesture();
    expect(a.unlocks).toBe(1);
  });
  it('horloge figée au retour : suspend puis resume ; horloge vivante : rien', async () => {
    const f = fakeAudio('running');
    new AudioResume(f.a, (fn) => fn()).visible();
    await tick();
    expect(f.ctx.calls.slice(-2)).toEqual(['suspend', 'resume']);
    const g = fakeAudio('running');
    new AudioResume(g.a, (fn) => ((g.ctx.currentTime = 2), fn())).visible();
    await tick();
    expect(g.ctx.calls).not.toContain('suspend');
  });
  it('onglet masqué : silence', () => {
    const { ctx, a } = fakeAudio('running');
    new AudioResume(a).hidden();
    expect(ctx.calls).toEqual(['suspend']);
  });
});
