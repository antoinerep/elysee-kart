/** Sons du vol plané (src/audio/glideAudio.ts) : timbre du vent, sons créés et libérés, coupure, pause, fin, replacement. */
import { describe, expect, it } from 'vitest';
import { AudioEngine } from '../../src/audio/AudioEngine';
import {
  GLIDE_ENGINE_DUCK,
  GLIDE_REMOTE_RANGE,
  GLIDE_REMOTE_WIND,
  attachGlideAudio,
  glideWind,
  type GlideKartState,
} from '../../src/audio/glideAudio';
import { AIR_RING_NOTES } from '../../src/audio/sfx';
import type { GlideEvent } from '../../src/core/types';

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Contexte factice : compte les sources ponctuelles en cours et retient les fréquences demandées. */
function fakeContext(): { ctx: AudioContext; live: Set<any>; freqs: number[]; clock: { t: number }; endAll: () => void } {
  const live = new Set<any>();
  const freqs: number[] = [];
  const clock = { t: 0 };
  const param = (log = false): any => ({
    value: 0,
    setValueAtTime(v: number) { if (!Number.isFinite(v)) throw new Error('valeur non finie'); if (log) freqs.push(v); },
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime(v: number) { if (!(v > 0)) throw new Error('rampe exponentielle vers <= 0'); },
    setTargetAtTime(v: number) { if (!Number.isFinite(v)) throw new Error('valeur non finie'); },
    cancelScheduledValues() {},
  });
  const node = (source = false) => (): any => {
    const n: any = { onended: null, connect: (d: any) => d, disconnect() {}, setPeriodicWave() {}, setPosition() {}, setOrientation() {} };
    n.start = () => { live.add(n); };
    n.stop = () => { n.stopped = true; };
    for (const k of ['detune', 'gain', 'Q', 'positionX', 'positionY', 'positionZ', 'threshold', 'ratio', 'knee', 'attack', 'release', 'playbackRate']) n[k] = param();
    n.frequency = param(source);
    return n;
  };
  const listener: any = {};
  for (const k of ['positionX', 'positionY', 'positionZ', 'forwardX', 'forwardY', 'forwardZ', 'upX', 'upY', 'upZ']) listener[k] = param();
  const ctx: any = {
    get currentTime() { return clock.t; },
    sampleRate: 8000, state: 'suspended', destination: node()(), listener,
    resume() { this.state = 'running'; return Promise.resolve(); },
    suspend() { this.state = 'suspended'; return Promise.resolve(); },
    close() { return Promise.resolve(); },
    createBuffer: (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
    createPeriodicWave: () => ({}),
    createOscillator: node(true), createBufferSource: node(),
    createGain: node(), createBiquadFilter: node(), createDynamicsCompressor: node(), createPanner: node(), createConvolver: node(), createWaveShaper: node(),
  };
  const endAll = (): void => {
    for (const n of [...live]) if (n.stopped) { live.delete(n); n.onended?.(); }
  };
  return { ctx: ctx as AudioContext, live, freqs, clock, endAll };
}

type K = { -readonly [P in keyof GlideKartState]: GlideKartState[P] };
const kart = (z = 0, gliding = false): K => ({ position: { x: 0, y: 5, z }, speed: 28, vmax: 28, gliding, glideTime: gliding ? 1 : 0, glidePitch: 0 });

async function setup(karts: K[], locals = 1) {
  const f = fakeContext();
  const audio = new AudioEngine({ contextFactory: () => f.ctx, voice: { mode: 'off', speech: null, storage: null } as any });
  let fn: ((e: GlideEvent) => void) | null = null;
  const host = { audio, race: { karts }, localPlayers: locals, onGlide: (g: (e: GlideEvent) => void) => { fn = g; return () => { fn = null; }; } };
  const detach = attachGlideAudio(host);
  audio.playMusic('repas');
  await audio.unlock();
  (audio as any).musicPlayer.stop(); // isole les effets, course toujours active
  const p = { speed: 28, maxSpeed: 28, throttle: 1, drifting: false, driftLevel: 0, airborne: true, boosting: false, onSurface: 'road' };
  const listener = { position: { x: 0, y: 5, z: 0 }, forward: { x: 0, y: 0, z: 1 } };
  const tick = (): void => { f.clock.t += 1 / 60; audio.update(1 / 60, listener, p); };
  const emit = (type: GlideEvent['type'], extra: Partial<GlideEvent> = {}): void => { f.clock.t += 0.5; fn?.({ type, racerId: 0, local: true, reason: 'land', aligned: false, ...extra }); };
  tick();
  f.endAll();
  /** Sources lancées par `run`. */
  const started = (run: () => void): number => { const n = f.live.size; run(); return f.live.size - n; };
  return { ...f, audio, host, detach, tick, emit, started, p, subscribed: () => fn !== null };
}

describe('timbre du vent', () => {
  const w = (r: number, pitch: number, open = 2) => ({ ...glideWind(r, pitch, open, { gain: 0, freq: 0, flutter: 0 }) });
  it('suit la vitesse et la posture, monte en douceur, reste borné', () => {
    expect(w(1, 0).freq).toBeGreaterThan(w(0.5, 0).freq);
    expect(w(1, 1).freq).toBeGreaterThan(w(1, 0).freq);
    expect(w(1, -1).freq).toBeLessThan(w(1, 0).freq);
    expect(w(1, 1).gain).toBeGreaterThan(w(1, 0).gain);
    expect(w(1, -1).gain).toBeLessThan(w(1, 0).gain);
    expect(w(1, -1).flutter).toBeGreaterThan(w(1, 1).flutter);
    expect(w(1, 0, 0).gain).toBe(0);
    for (const r of [0, 0.5, 1, 3]) for (const p of [-2, -1, 0, 1, 2]) {
      const x = w(r, p);
      expect(x.gain).toBeGreaterThanOrEqual(0);
      expect(x.gain).toBeLessThan(0.35);
      expect(x.freq).toBeGreaterThan(100);
      expect(x.freq).toBeLessThan(1500);
    }
  });
});

describe('sons du vol dans l’AudioEngine', () => {
  it('chaque geste crée un son, libéré à la fin', async () => {
    const s = await setup([kart(0, true)]);
    const base = s.live.size;
    const acts: [GlideEvent['type'], Partial<GlideEvent>][] = [['open', {}], ['ring', {}], ['close', { reason: 'timeout' }], ['land', { aligned: true }], ['land', { aligned: false }], ['crash', {}]];
    for (const [type, extra] of acts) {
      expect(s.started(() => s.emit(type, extra)), type).toBeGreaterThan(0);
      s.endAll();
      expect(s.live.size, type).toBe(base);
    }
  });

  it('anneaux : la note monte à chaque anneau du vol, puis repart au vol suivant', async () => {
    const s = await setup([kart(0, true)]);
    const top = (): number => {
      s.freqs.length = 0;
      s.emit('ring');
      s.endAll();
      return Math.max(...s.freqs.filter((f) => f < 20000));
    };
    s.emit('open');
    const a = [top(), top(), top()];
    expect(a[1]).toBeGreaterThan(a[0]);
    expect(a[2]).toBeGreaterThan(a[1]);
    s.emit('open');
    expect(top()).toBeCloseTo(a[0], 0);
    for (let i = 1; i < AIR_RING_NOTES.length; i++) expect(AIR_RING_NOTES[i]).toBeGreaterThan(AIR_RING_NOTES[i - 1]);
  });

  it('vent et moteur : le vent monte en vol, le moteur recule, tout revient après la fermeture', async () => {
    const k = kart();
    const s = await setup([k]);
    const ground = (s.audio as any).engineTarget as number;
    k.gliding = true;
    k.glideTime = 1;
    s.tick();
    expect(s.audio.glide.windLevel).toBeGreaterThan(0);
    expect((s.audio as any).engineTarget).toBeCloseTo(ground * GLIDE_ENGINE_DUCK, 6);
    // Replacement ou atterrissage : l'état du kart suffit, même sans événement.
    k.gliding = false;
    s.tick();
    expect(s.audio.glide.windLevel).toBe(0);
    expect((s.audio as any).engineTarget).toBeCloseTo(ground, 6);
  });

  it('course figée, fin de course, coupure générale et pause : aucun son nouveau ni vent bloqué', async () => {
    const s = await setup([kart(0, true)]);
    s.tick();
    expect(s.audio.glide.windLevel).toBeGreaterThan(0);
    // Menus de pause / replay : le jeu met l'état du joueur à zéro.
    Object.assign(s.p, { speed: 0, throttle: 0, airborne: false });
    s.tick();
    expect(s.audio.glide.windLevel).toBe(0);
    Object.assign(s.p, { speed: 28, throttle: 1, airborne: true });
    s.audio.mute(true);
    expect(s.started(() => s.emit('open'))).toBe(0);
    s.audio.mute(false);
    s.audio.setPaused(true);
    expect(s.started(() => s.emit('open'))).toBe(0);
    s.audio.setPaused(false);
    s.audio.playMusic('menu');
    s.audio.stopMusic();
    s.tick();
    expect(s.audio.glide.windLevel).toBe(0);
    expect(s.started(() => s.emit('open'))).toBe(0);
  });

  it('replacement : la fermeture est muette (le son du vol raté suffit)', async () => {
    const s = await setup([kart(0, true)]);
    expect(s.started(() => s.emit('close', { reason: 'respawn' }))).toBe(0);
    expect(s.started(() => s.emit('crash'))).toBeGreaterThan(0);
  });

  it('adversaires : proches et discrets, muets au-delà de la portée', async () => {
    const far = kart(10, true);
    const s = await setup([kart(), far]);
    s.tick();
    expect(s.audio.glide.windLevel).toBe(0);
    expect(s.audio.glide.farLevel).toBeGreaterThan(0);
    expect(s.audio.glide.farLevel).toBeLessThanOrEqual(GLIDE_REMOTE_WIND);
    const r = { racerId: 1, local: false };
    expect(s.started(() => s.emit('open', r))).toBeGreaterThan(0);
    expect(s.started(() => s.emit('close', r))).toBe(0);
    s.endAll();
    far.position = { x: 0, y: 5, z: GLIDE_REMOTE_RANGE + 1 };
    s.tick();
    expect(s.audio.glide.farLevel).toBe(0);
    expect(s.started(() => s.emit('open', r))).toBe(0);
  });

  it('écran partagé : le vent suit aussi le joueur 2 ; débranchement propre', async () => {
    const s = await setup([kart(), kart(2, true)], 2);
    s.tick();
    expect(s.audio.glide.windLevel).toBeGreaterThan(0);
    expect(s.audio.glide.farLevel).toBe(0);
    s.detach();
    expect(s.subscribed()).toBe(false);
    s.tick();
    expect(s.audio.glide.windLevel).toBe(0);
  });

  it('aucun nœud créé par frame en vol', async () => {
    const s = await setup([kart(0, true), kart(5, true)]);
    s.tick();
    expect(s.started(() => { for (let i = 0; i < 200; i++) s.tick(); })).toBe(0);
    s.audio.dispose();
    expect(() => s.tick()).not.toThrow();
  });
});
