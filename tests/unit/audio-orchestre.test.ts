/** Orchestre du Nouveau Monde : partition, distance → volume, baisse de la musique du circuit, départs et arrêts propres. */
import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { AudioEngine } from '../../src/audio/AudioEngine';
import { NM_LOOP_S } from '../../src/audio/orchestra/orchestraRender';
import { NM_BARS, NM_HARMONY, NM_SCORE, parseBars, pitchToMidi, type NmPart } from '../../src/audio/orchestra/nouveauMonde';
import { BAND_BOOST, BAND_RANGE_M, bandGain, CROWD_GAIN, OrchestraAudio, RANGE_M, THEME_DUCK, TRIGGER_M, orchestraLevel, themeDuck, type OrchestraFrame } from '../../src/audio/orchestra/orchestraAudio';
import type { TrackOrchestra } from '../../src/core/types';
import { createTrack as createHambourgTrack } from '../../src/track/cities/hambourg';
import { createTrack as createLilleTrack } from '../../src/track/cities/lille';
import { createTrack as createMonistrolTrack } from '../../src/track/cities/monistrol';
import { createParisTrack } from '../../src/track/cities/paris';
import { mirrorTrack } from '../../src/track/variants/mirror';

describe('partition (Dvořák, op. 95, 4e mouvement, mes. 10-25)', () => {
  const line = (part: NmPart, from: number, to: number): string =>
    NM_SCORE[part].slice(from - 10, to - 9).flatMap((b) => b.split(' ').map((t) => t.split(':').slice(1).join('/'))).join(' ');

  it('le thème, note à note : cors III-IV et trompettes à l’unisson', () => {
    const theme = 'E4/2 F#4/1 G4/1 F#4/1.5 E4/1/2 E4/2 E4/2 D4/1 B3/1/2 D4/1/2 E4/3 E4/1';
    expect(line('hornsLow', 10, 13)).toBe(theme);
    expect(line('trumpets', 10, 13)).toBe(theme);
    expect(line('hornsLow', 14, 17)).toBe('E4/2 F#4/1 G4/1 F#4/1.5 E4/1/2 E4/2 E4/1 G4/1/3 E4/1/3 G4/1/3 B4/1 B3/1 E4/2.5');
    // Second énoncé (mes. 18) : la première trompette passe à l'octave.
    const second = parseBars(NM_SCORE.trumpets).filter((n) => n.beat >= 32);
    for (const n of second) expect(n.midi[1] - n.midi[0]).toBe(12);
  });

  it('16 mesures par partie ; aucune note ne déborde de sa mesure ni de la gamme de mi mineur (ré dièse compris)', () => {
    const scale = new Set(['E', 'F#', 'G', 'A', 'B', 'C', 'D', 'D#'].map((n) => pitchToMidi(`${n}4`) % 12));
    for (const bars of [...Object.values(NM_SCORE), NM_HARMONY]) {
      expect(bars.length).toBe(NM_BARS);
      for (const n of parseBars(bars)) {
        expect((n.beat % 4) + n.beats).toBeLessThanOrEqual(4.001);
        for (const m of n.midi) expect(scale.has(m % 12)).toBe(true);
      }
    }
  });

  it('chaque accord de l’orchestre appartient à l’harmonie tenue par la nappe', () => {
    const pad = parseBars(NM_HARMONY);
    for (const part of ['trombones', 'hornsHigh', 'clarinets', 'bassoons'] as const)
      for (const n of parseBars(NM_SCORE[part])) {
        const h = pad.find((p) => n.beat >= p.beat && n.beat < p.beat + p.beats)!;
        const classes = new Set(h.midi.map((m) => m % 12));
        for (const m of n.midi) expect(classes.has(m % 12), `${part} temps ${n.beat} note ${m}`).toBe(true);
      }
  });
});

describe('distance et mélange', () => {
  it('plein devant l’estrade, déjà reconnaissable au départ du thème, muet au loin', () => {
    expect(orchestraLevel(29, 10.4)).toBe(1);
    expect(orchestraLevel(TRIGGER_M, 10.4)).toBeGreaterThan(0.4);
    expect(orchestraLevel(RANGE_M, 10.4)).toBe(0);
    for (let d = 0; d < 260; d += 5) expect(orchestraLevel(d + 5, 10.4)).toBeLessThanOrEqual(orchestraLevel(d, 10.4));
  });

  it('la musique du circuit s’efface dès que le thème démarre et revient sans marche', () => {
    expect(themeDuck(0)).toBe(1);
    expect(themeDuck(orchestraLevel(TRIGGER_M, 10.4))).toBeCloseTo(THEME_DUCK, 6);
    for (let l = 0; l < 1; l += 0.01) expect(themeDuck(l) - themeDuck(l + 0.01)).toBeLessThan(0.06);
    expect(CROWD_GAIN).toBeLessThan(0.15);
  });
});

/** Contexte factice : compte les lectures et retient les cibles des gains. */
class FakeSource {
  startedAt = -1;
  stoppedAt = Infinity;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  buffer: unknown = null;
  onended: (() => void) | null = null;
  connected = false;
  connect<T>(n: T): T {
    this.connected = true;
    return n;
  }
  disconnect(): void {
    this.connected = false;
  }
  start(t: number): void {
    this.startedAt = t;
  }
  stop(t: number): void {
    this.stoppedAt = Math.min(this.stoppedAt, t);
  }
}
class FakeCtx {
  currentTime = 0;
  sources: FakeSource[] = [];
  targets: number[] = [];
  private node = () => {
    const param = { value: 0, setTargetAtTime: (v: number) => void this.targets.push(v) };
    return { gain: param, frequency: { ...param }, Q: { ...param }, pan: { ...param }, type: '', connect: <T>(n: T): T => n, disconnect() {} };
  };
  createGain = this.node;
  createBiquadFilter = this.node;
  createStereoPanner = this.node;
  createBufferSource = (): FakeSource => {
    const s = new FakeSource();
    this.sources.push(s);
    return s;
  };
  /** Avance l'horloge et termine les lectures échues. */
  advance(t: number): void {
    this.currentTime = t;
    for (const s of this.sources) {
      const end = s.loop ? s.stoppedAt : Math.min(s.stoppedAt, s.startedAt + NM_LOOP_S + 2);
      if (s.connected && t >= end) s.onended?.();
    }
  }
}

describe('en course', () => {
  const stage: TrackOrchestra = { name: 'x', position: new THREE.Vector3(0, 0, 0), facing: new THREE.Vector3(1, 0, 0), radius: 10 };
  const frame: OrchestraFrame = { listener: { x: 0, y: 0, z: 0 }, forward: { x: 0, y: 0, z: -1 }, live: true, hold: false, jingle: false };
  let ctx: FakeCtx;
  let orch: OrchestraAudio;
  let renders: number;
  let karts: { position: THREE.Vector3; speed: number }[];
  let track: TrackOrchestra | undefined;
  let locals: number;
  const music = { id: 'music' } as unknown as AudioBuffer;
  const live = (): number => ctx.sources.filter((s) => s.connected && s.buffer === music).length;
  /** Avance de `seconds` s à 50 images par seconde. */
  const run = (seconds: number, each?: (dt: number) => void): void => {
    for (let i = 0; i < seconds * 50; i++) {
      ctx.advance(ctx.currentTime + 0.02);
      each?.(0.02);
      orch.update(ctx.currentTime, frame);
    }
  };

  beforeEach(async () => {
    ctx = new FakeCtx();
    renders = 0;
    track = stage;
    locals = 1;
    karts = [{ position: new THREE.Vector3(300, 0, 0), speed: 28 }, { position: new THREE.Vector3(400, 0, 0), speed: 28 }];
    Object.assign(frame, { live: true, hold: false, jingle: false });
    orch = new OrchestraAudio(async () => (renders++, music), async () => ({ id: 'crowd' }) as unknown as AudioBuffer);
    orch.setSource(() => track, () => karts, () => locals);
    orch.build(ctx as unknown as AudioContext, {} as AudioNode);
    run(0.1);
    await new Promise((r) => setTimeout(r, 0));
  });

  it('un passage : première note à l’arrivée, plein, puis silence ; un seul rendu, aucun nœud oublié', () => {
    for (let lap = 0; lap < 4; lap++) {
      karts[0].position.x = 300;
      const before = ctx.sources.filter((s) => s.buffer === music).length;
      let peak = 0;
      let startD = 0;
      run(22, (dt) => {
        karts[0].position.x -= 28 * dt;
        if (!startD && orch.playing) startD = karts[0].position.x;
        peak = Math.max(peak, orch.level);
      });
      expect(ctx.sources.filter((s) => s.buffer === music).length).toBe(before + 1);
      expect(startD).toBeGreaterThan(TRIGGER_M - 3);
      expect(peak).toBe(1);
      expect([orch.playing, orch.level, orch.duck, live()]).toEqual([false, 0, 1, 0]);
    }
    expect(renders).toBe(1);
  });

  it('arrêté devant l’estrade : la reprise s’enchaîne pile, deux lectures au plus', () => {
    karts[0].position.x = 40;
    let most = 0;
    run(120, () => (most = Math.max(most, live())));
    const starts = ctx.sources.filter((s) => s.buffer === music).map((s) => s.startedAt);
    expect(starts.length).toBe(5);
    for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeCloseTo(NM_LOOP_S, 6);
    expect(most).toBe(2);
    expect(orch.duck).toBeCloseTo(THEME_DUCK, 6);
  });

  it('écran partagé : le joueur le plus proche compte, pas les bots', () => {
    karts[1].position.x = 30;
    run(1);
    expect(orch.playing).toBe(false); // le kart 1 est un bot
    locals = 2;
    run(1);
    expect(orch.level).toBe(1);
  });

  it('sur la grille : rien avant le départ, ni pendant le jingle de départ', () => {
    orch.reset(); // ce que fait `playMusic` au début de chaque course
    karts[0].position.x = 60;
    karts[0].speed = 0;
    run(3);
    expect(orch.playing).toBe(false);
    karts[0].speed = 10;
    frame.hold = true;
    run(1);
    expect(orch.playing).toBe(false);
    frame.hold = false;
    run(0.1);
    expect(orch.playing).toBe(true);
  });

  it('fin de course et retour au menu : fondu, puis plus aucune lecture', () => {
    karts[0].position.x = 40;
    run(2);
    expect(orch.voices).toBe(2); // orchestre et foule
    frame.live = false;
    run(0.02);
    expect([orch.playing, orch.duck]).toEqual([false, 1]);
    expect(ctx.targets.at(-1)).toBe(0);
    run(2);
    expect(ctx.sources.every((s) => !s.connected)).toBe(true);
    expect(orch.voices).toBe(0);
  });

  it('circuit sans orchestre : aucun rendu, aucune lecture, aucun réglage touché', () => {
    track = undefined;
    const fresh = new OrchestraAudio(async () => (renders++, music), async () => null);
    fresh.setSource(() => track, () => karts);
    fresh.build(ctx as unknown as AudioContext, {} as AudioNode);
    const [r, s, p] = [renders, ctx.sources.length, ctx.targets.length];
    for (let i = 0; i < 50; i++) expect(fresh.update(i * 0.02, frame)).toBe(1);
    expect([renders, ctx.sources.length, ctx.targets.length]).toEqual([r, s, p]);
  });
});

describe('branchement', () => {
  it('Paris en grève seulement : à 116 m on est dans la dernière ligne droite, miroir compris', () => {
    const strike = createParisTrack({ variant: 'strike' });
    for (const t of [strike, mirrorTrack(createParisTrack({ variant: 'strike' }))]) {
      const at = (s: number): number => t.centerline.getPointAt((((s % t.length) + t.length) % t.length) / t.length).distanceTo(t.orchestra!.position);
      let start = -1;
      for (let s = 300; s < t.length; s += 2) if (at(s) < TRIGGER_M) { start = s; break; }
      expect(t.length - start).toBeGreaterThan(50); // au moins 3 s avant l'estrade (44 m après la ligne)
      expect(t.length - start).toBeLessThan(90);
      expect(at(44)).toBeLessThan(t.orchestra!.radius * 3);
    }
    expect(createParisTrack().orchestra).toBeUndefined();
  });

  it('sans Web Audio : muet, sans erreur', () => {
    const e = new AudioEngine({ contextFactory: () => null });
    e.playMusic('paris');
    e.stopMusic();
    e.dispose();
    expect(e.orchestra.voices).toBe(0);
  });
});

describe('fêtes : la fanfare ou le chœur joue le thème du circuit', () => {
  it('+3 dB au plus près, sans marche, normal au loin', () => {
    expect(20 * Math.log10(BAND_BOOST)).toBeCloseTo(3, 1);
    expect(bandGain(5, 14)).toBeCloseTo(BAND_BOOST, 6);
    expect(bandGain(BAND_RANGE_M, 14)).toBe(1);
    for (let d = 0; d < 90; d++) {
      const step = bandGain(d, 14) - bandGain(d + 1, 14);
      expect(step).toBeGreaterThanOrEqual(0);
      expect(step).toBeLessThan(0.02);
    }
  });

  it('devant la formation : le thème monte, aucun rendu ni lecture ; retour à 1 à l’arrivée', () => {
    let renders = 0;
    const ctx = new FakeCtx();
    const o = new OrchestraAudio(async () => (renders++, null), async () => (renders++, null));
    const stage: TrackOrchestra = { name: 'x', position: new THREE.Vector3(), facing: new THREE.Vector3(1, 0, 0), radius: 14, playsTheme: true };
    const kart = { position: new THREE.Vector3(10, 0, 0), speed: 28 };
    const frame: OrchestraFrame = { listener: kart.position, forward: { x: 0, y: 0, z: -1 }, live: true, hold: false, jingle: false };
    o.setSource(() => stage, () => [kart]);
    o.build(ctx as unknown as AudioContext, {} as AudioNode);
    expect(o.update(1, frame)).toBeCloseTo(BAND_BOOST, 6);
    kart.position.x = 200;
    expect(o.update(2, frame)).toBe(1);
    kart.position.x = 10;
    o.update(3, frame);
    expect(o.update(4, { ...frame, live: false })).toBe(1);
    expect([renders, ctx.sources.length, o.voices]).toEqual([0, 0, 0]);
  });

  it('les trois fêtes ont leur formation au bord de la route, les circuits d’origine non', () => {
    for (const [make, variant] of [[createLilleTrack, 'braderie'], [createHambourgTrack, 'hafenfest'], [createMonistrolTrack, 'conscrits']] as const) {
      const t = make({ variant });
      expect(t.orchestra?.playsTheme, variant).toBe(true);
      let near = Infinity;
      for (let i = 0; i < 400; i++) near = Math.min(near, t.centerline.getPointAt(i / 400).distanceTo(t.orchestra!.position));
      expect(near, variant).toBeGreaterThan(8);
      expect(near, variant).toBeLessThan(35);
      expect(make().orchestra, variant).toBeUndefined();
    }
  });
});
