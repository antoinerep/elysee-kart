import { POWER_SOUNDS } from '../../src/audio/powerSfx';
import { describe, expect, it } from 'vitest';
import { VoiceBudget } from '../../src/audio/audioMath';
import { ITEM_FAMILY, SFX_PEAK, SfxPlayer, WAVES, applyEnvelope, type SfxTarget } from '../../src/audio/sfx';
import {
  DRIFT_TONE_HZ,
  ENV,
  MIN_ATTACK,
  MIN_RELEASE,
  SFX_RULES,
  SOFT_CLIP_CEILING,
  SOFT_CLIP_KNEE,
  SfxGate,
  driftToneFrequency,
  envDuration,
  envValue,
  jitter,
  reverbImpulse,
  softClipCurve,
  type SfxId,
} from '../../src/audio/sfxMath';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** AudioParam factice qui enregistre ses automatisations. */
interface Ev {
  kind: string;
  v: number;
  t: number;
  tc?: number;
}
function recParam(init = 1): any {
  const p: any = {
    value: init,
    /** valeur de `value` au moment de la 1re automatisation */
    valueAtFirst: undefined as number | undefined,
    events: [] as Ev[],
  };
  const push = (kind: string) => (v: number, t: number, tc?: number) => {
    if (p.valueAtFirst === undefined) p.valueAtFirst = p.value;
    if (kind === 'exp' && !(v > 0)) throw new Error('exponentialRamp vers une valeur <= 0');
    if (!Number.isFinite(v) || !Number.isFinite(t)) throw new Error('valeur non finie');
    p.events.push({ kind, v, t, tc });
    return p;
  };
  p.setValueAtTime = push('set');
  p.linearRampToValueAtTime = push('lin');
  p.exponentialRampToValueAtTime = push('exp');
  p.setTargetAtTime = push('target');
  p.cancelScheduledValues = () => p;
  return p;
}

/** Contexte factice : compte les nœuds, garde les gains créés, `flush()` termine toutes les sources. */
function fakeCtx(): { ctx: AudioContext; gains: any[]; sources: any[]; flush: () => void; created: { n: number } } {
  const gains: any[] = [];
  const sources: any[] = [];
  const created = { n: 0 };
  const node = (extra: Record<string, unknown> = {}): any => {
    created.n++;
    const n: any = {
      connect: (d: any) => d,
      disconnect: () => {},
      ...extra,
    };
    return n;
  };
  const source = (): any => {
    const s = node({
      frequency: recParam(440),
      detune: recParam(0),
      onended: null,
      start: () => {},
      stop: () => {},
      setPeriodicWave: () => {},
    });
    sources.push(s);
    return s;
  };
  const ctx: any = {
    currentTime: 0,
    sampleRate: 8000,
    state: 'running',
    createGain: () => {
      const g = node({ gain: recParam(1) });
      gains.push(g);
      return g;
    },
    createOscillator: source,
    createBufferSource: source,
    createBiquadFilter: () => node({ frequency: recParam(350), Q: recParam(1), type: 'lowpass' }),
    createBuffer: (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
    createPeriodicWave: () => ({}),
  };
  const flush = (): void => {
    for (const s of sources.splice(0)) s.onended?.();
  };
  return { ctx: ctx as AudioContext, gains, sources, flush, created };
}

function target(budget = 24): { T: SfxTarget; f: ReturnType<typeof fakeCtx> } {
  const f = fakeCtx();
  let seed = 1;
  const rnd = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return { T: { ctx: f.ctx, out: {} as AudioNode, budget: new VoiceBudget(budget), rnd }, f };
}

/** Joue un effet de la palette par son id (paramètres représentatifs). */
const PLAY: Record<SfxId, (p: SfxPlayer, t: number) => boolean> = {
  menuMove: (p, t) => p.menuMove(t),
  gust: (p, t) => p.gust(t),
  splat: (p, t) => p.splat(t, false),
  menuSelect: (p, t) => p.menuSelect(t),
  countdownBeep: (p, t) => p.countdownBeep(t),
  countdownGo: (p, t) => p.countdownGo(t),
  miniturbo: (p, t) => p.miniturbo(t, 3),
  driftLevel: (p, t) => p.driftLevel(t, 2),
  boost: (p, t) => p.boost(t),
  trick: (p, t) => p.trick(t),
  landing: (p, t) => p.landing(t, 1),
  wallHit: (p, t) => p.wallHit(t, 1),
  boxOpen: (p, t) => p.boxOpen(t),
  rouletteTick: (p, t) => p.rouletteTick(t, 3),
  itemGet: (p, t) => p.itemGet(t),
  coin: (p, t) => p.coin(t),
  coinLoss: (p, t) => p.coinLoss(t),
  toll: (p, t) => p.toll(t, false),
  conjOk: (p, t) => p.conjOk(t, 3),
  conjKo: (p, t) => p.conjKo(t),
  conjSkip: (p, t) => p.conjSkip(t),
  item: (p, t) => p.item(t, 'promesse', 1),
  zoneItem: (p, t) => p.item(t, 'censure', 1),
  hitTaken: (p, t) => p.hitTaken(t),
  hitGiven: (p, t) => p.hitGiven(t),
  shieldBlock: (p, t) => p.shieldBlock(t),
  signature: (p, t) => p.signature(t),
  power: (p, t) => p.power(t, 'villepin'),
  jackpot: (p, t) => p.jackpot(t),
  cage: (p, t) => p.cage(t, true),
  cageWarn: (p, t) => p.cageWarn(t),
  coup: (p, t) => p.coup(t, true),
  lap: (p, t) => p.lap(t),
  glideOpen: (p, t) => p.glideOpen(t),
  glideClose: (p, t) => p.glideClose(t),
  airRing: (p, t) => p.airRing(t, 2),
  glideLand: (p, t) => p.glideLand(t),
  glideMiss: (p, t) => p.glideMiss(t),
  glideCrash: (p, t) => p.glideCrash(t),
  glideRemote: (p, t) => p.glideOpen(t, 0.4, { ...p.T }),
};

describe('SFX — enveloppes ADSR', () => {
  it('toutes les enveloppes ont des rampes (attaque et relâche non nulles), maintien dans [0, 1]', () => {
    for (const [id, e] of Object.entries(ENV)) {
      expect(e.a, id).toBeGreaterThanOrEqual(MIN_ATTACK);
      expect(e.r, id).toBeGreaterThanOrEqual(MIN_RELEASE);
      expect(e.d, id).toBeGreaterThan(0);
      expect(e.s, id).toBeGreaterThanOrEqual(0);
      expect(e.s, id).toBeLessThanOrEqual(1);
    }
  });

  it('la courbe part de 0, finit à 0, ne dépasse jamais le pic et n’a pas de saut (pas de clic)', () => {
    for (const [id, e] of Object.entries(ENV)) {
      const hold = 0.1;
      const dur = envDuration(e, hold);
      expect(envValue(e, hold, 0)).toBe(0);
      expect(envValue(e, hold, dur + 0.001)).toBe(0);
      let prev = 0;
      const dt = 0.0005;
      for (let t = dt; t <= dur + dt; t += dt) {
        const v = envValue(e, hold, t);
        expect(v, id).toBeLessThanOrEqual(1 + 1e-9);
        // saut max entre deux points espacés de 0,5 ms : borné par la pente d'attaque
        expect(Math.abs(v - prev), `${id} @${t.toFixed(4)}`).toBeLessThanOrEqual(Math.max(dt / e.a, 0.12) + 1e-9);
        prev = v;
      }
      // à la fin de la relâche, il ne reste presque rien (< −40 dB) avant la mise à zéro
      expect(envValue(e, hold, dur - 1e-6)).toBeLessThan(0.01);
    }
  });

  it('applyEnvelope : 0 au départ, rampe d’attaque, relâche exponentielle, 0 exact à la fin', () => {
    const p = recParam(0);
    const end = applyEnvelope(p, 1, 0.3, ENV.toy, 0.2);
    expect(end).toBeCloseTo(1 + ENV.toy.a + 0.2 + ENV.toy.r, 9);
    const ev: Ev[] = p.events;
    expect(ev[0]).toMatchObject({ kind: 'set', v: 0, t: 1 });
    expect(ev[1]).toMatchObject({ kind: 'lin', v: 0.3 });
    expect(ev[1].t - 1).toBeGreaterThanOrEqual(MIN_ATTACK);
    expect(ev.some((e) => e.kind === 'target' && e.v === 0)).toBe(true);
    expect(ev[ev.length - 1]).toMatchObject({ kind: 'set', v: 0, t: end });
  });

  it('chaque voix de chaque effet démarre avec un gain à 0 (aucun échantillon parasite) et finit à 0', () => {
    for (const id of Object.keys(PLAY) as SfxId[]) {
      const { T, f } = target(64);
      PLAY[id](new SfxPlayer(T), 0.5);
      expect(f.gains.length, id).toBeGreaterThan(0);
      for (const g of f.gains) {
        const p = g.gain;
        if (p.events.length === 0) continue; // gains fixes (profondeur de vibrato, etc.)
        expect(p.valueAtFirst, id).toBe(0);
        expect(p.events[0], id).toMatchObject({ kind: 'set', v: 0 });
        expect(p.events[p.events.length - 1], id).toMatchObject({ kind: 'set', v: 0 });
      }
    }
  });
});

describe('SFX — polyphonie et répétition', () => {
  it('SfxGate : instances simultanées et écart minimal par effet', () => {
    const g = new SfxGate();
    const r = SFX_RULES.wallHit;
    let ok = 0;
    for (let i = 0; i < 50; i++) if (g.tryStart('wallHit', i * 0.01)) ok++;
    // 0,5 s de mitraillage : au plus une instance par écart minimal
    expect(ok).toBeLessThanOrEqual(Math.ceil(0.5 / r.gap) + 1);
    expect(g.active('wallHit', 0.49)).toBeLessThanOrEqual(r.max);
    // le même instant ne passe jamais deux fois
    const g2 = new SfxGate();
    expect(g2.tryStart('coin', 1)).toBe(true);
    expect(g2.tryStart('coin', 1)).toBe(false);
    // plafond d'instances : 3 pièces espacées de l'écart minimal, la 4e attend qu'une se termine
    const c = SFX_RULES.coin;
    expect(g2.tryStart('coin', 1 + c.gap)).toBe(true);
    expect(g2.tryStart('coin', 1 + 2 * c.gap)).toBe(true);
    expect(g2.active('coin', 1 + 2 * c.gap)).toBe(3);
    expect(g2.tryStart('coin', 1 + 3 * c.gap)).toBe(c.max > 3);
    expect(g2.tryStart('coin', 1 + c.len + 0.001)).toBe(true);
  });

  it('chaque règle est cohérente (max ≥ 1, écart et durée positifs, voix ≥ 1)', () => {
    for (const [id, r] of Object.entries(SFX_RULES)) {
      expect(r.max, id).toBeGreaterThanOrEqual(1);
      expect(r.max, id).toBeLessThanOrEqual(4);
      expect(r.gap, id).toBeGreaterThan(0);
      expect(r.len, id).toBeGreaterThan(0);
      expect(r.voices, id).toBeGreaterThanOrEqual(1);
    }
  });

  it('les voix déclarées couvrent la consommation réelle de chaque effet (et de chaque objet)', () => {
    for (const id of Object.keys(PLAY) as SfxId[]) {
      const { T } = target(64);
      PLAY[id](new SfxPlayer(T), 0.5);
      expect(T.budget.active, id).toBeLessThanOrEqual(SFX_RULES[id].voices);
      expect(T.budget.active, id).toBeGreaterThan(0);
    }
    for (const item of Object.keys(ITEM_FAMILY) as (keyof typeof ITEM_FAMILY)[]) {
      const { T } = target(64);
      new SfxPlayer(T).item(0.5, item, 1);
      const rule = ITEM_FAMILY[item] === 'zone' ? SFX_RULES.zoneItem : SFX_RULES.item;
      expect(T.budget.active, item).toBeLessThanOrEqual(rule.voices);
    }
  });

  it('mitraillage : le budget global n’est jamais dépassé et se libère à la fin des sons', () => {
    const { T, f } = target(24);
    const p = new SfxPlayer(T);
    let played = 0;
    for (let i = 0; i < 200; i++) {
      const id = (Object.keys(PLAY) as SfxId[])[i % Object.keys(PLAY).length];
      if (PLAY[id](p, 1 + i * 0.001)) played++;
      expect(T.budget.active).toBeLessThanOrEqual(24);
    }
    expect(played).toBeGreaterThan(3);
    expect(played).toBeLessThan(60);
    f.flush();
    expect(T.budget.active).toBe(0);
  });

  it('la même touche de menu martelée ne s’empile pas', () => {
    const { T } = target(24);
    const p = new SfxPlayer(T);
    let n = 0;
    for (let i = 0; i < 30; i++) if (p.menuMove(i * 0.005)) n++;
    expect(n).toBeLessThanOrEqual(Math.ceil(0.15 / SFX_RULES.menuMove.gap) + 1);
  });
});

describe('SFX — timbre et niveaux', () => {
  it('formes d’onde douces : peu d’harmoniques, décroissantes, aucune au-delà du rang 10', () => {
    for (const [id, h] of Object.entries(WAVES)) {
      expect(h.length, id).toBeLessThanOrEqual(10);
      expect(h[0], id).toBe(1);
      for (let k = 1; k < h.length; k++) expect(h[k], id).toBeLessThan(0.65);
    }
  });

  it('niveaux internes modérés : la somme des crêtes simultanées d’un effet reste sous 1 (pas d’écrêtage du bus)', () => {
    const all: [string, (p: SfxPlayer, t: number) => boolean][] = [
      ...Object.entries(PLAY),
      ...Object.keys(POWER_SOUNDS).map((id): [string, (p: SfxPlayer, t: number) => boolean] => [`power:${id}`, (p, t) => p.power(t, id)]),
    ];
    for (const [id, play] of all) {
      const { T, f } = target(64);
      play(new SfxPlayer(T), 0.5);
      // intervalle de vie [début, fin] et crête de chaque voix enveloppée
      const voices = f.gains
        .map((g) => g.gain.events as Ev[])
        .filter((ev) => ev.length > 0)
        .map((ev) => ({ t0: ev[0].t, t1: ev[ev.length - 1].t, peak: Math.max(...ev.filter((e) => e.kind === 'lin').map((e) => e.v)) }));
      let worst = 0;
      for (const v of voices) {
        let sum = 0;
        for (const w of voices) if (w.t0 <= v.t0 && w.t1 > v.t0) sum += w.peak;
        worst = Math.max(worst, sum);
      }
      expect(worst, id).toBeLessThan(1);
    }
    for (const v of Object.values(SFX_PEAK)) expect(v).toBeLessThanOrEqual(0.45);
  });

  it('variation de hauteur bornée ; tonalité de drift qui monte avec le niveau', () => {
    let r = 0;
    const rnd = (): number => (r = (r + 0.137) % 1);
    for (let i = 0; i < 100; i++) {
      const k = jitter(30, rnd);
      expect(k).toBeGreaterThanOrEqual(Math.pow(2, -30 / 1200) - 1e-12);
      expect(k).toBeLessThanOrEqual(Math.pow(2, 30 / 1200) + 1e-12);
    }
    expect(jitter(0)).toBe(1);
    expect(driftToneFrequency(0)).toBe(0);
    for (let l = 2; l <= 3; l++) expect(driftToneFrequency(l)).toBeGreaterThan(driftToneFrequency(l - 1));
    expect(driftToneFrequency(9)).toBe(DRIFT_TONE_HZ[3]);
    expect(DRIFT_TONE_HZ[3]).toBeLessThan(1000);
  });

  it('série de pièces : chaque pièce rapprochée sonne plus haut, puis la série retombe', () => {
    const { T, f } = target(64);
    const p = new SfxPlayer(T);
    const first = (): number => f.sources[f.sources.length - 4].frequency.events[0].v;
    p.coin(1);
    const a = first();
    p.coin(1.1);
    const b = first();
    p.coin(3);
    const c = first();
    expect(b).toBeGreaterThan(a * 1.05);
    expect(c).toBeLessThan(b);
  });
});

describe('Bus maître — limiteur doux et réverbération', () => {
  it('écrêteur doux : impair, monotone, transparent sous le genou, plafonné', () => {
    const c = softClipCurve(1025);
    const x = (i: number): number => (i / 1024) * 2 - 1;
    for (let i = 1; i < c.length; i++) expect(c[i]).toBeGreaterThanOrEqual(c[i - 1]);
    for (let i = 0; i < c.length; i++) {
      expect(Math.abs(c[i])).toBeLessThanOrEqual(SOFT_CLIP_CEILING);
      expect(c[i]).toBeCloseTo(-c[c.length - 1 - i], 6);
      if (Math.abs(x(i)) <= SOFT_CLIP_KNEE) expect(c[i]).toBeCloseTo(x(i), 6);
    }
  });

  it('réverbération : énergie unité, décroissante, déterministe, stéréo décorrélée', () => {
    const [l, r] = reverbImpulse(8000, 0.7);
    const energy = (a: Float32Array, from: number, to: number): number => {
      let e = 0;
      for (let i = Math.floor(from * a.length); i < Math.floor(to * a.length); i++) e += a[i] * a[i];
      return e;
    };
    expect(energy(l, 0, 1)).toBeCloseTo(1, 3);
    expect(energy(r, 0, 1)).toBeCloseTo(1, 3);
    expect(energy(l, 0.8, 1)).toBeLessThan(energy(l, 0, 0.2) * 0.01);
    const [l2] = reverbImpulse(8000, 0.7);
    expect(l2).toEqual(l);
    let same = true;
    for (let i = 500; i < 600; i++) if (l[i] !== r[i]) same = false;
    expect(same).toBe(false);
  });
});

/* ───────────────────────────── Rendus hors ligne (docs/audio) ───────────────────────────── */

/** Accès disque minimal (pas de @types/node dans le projet : import dynamique typé localement). */
interface FsLike {
  existsSync(p: URL): boolean;
  readdirSync(p: URL): string[];
  readFileSync(p: URL): Uint8Array;
}
const fs = (await import(/* @vite-ignore */ 'node:fs' as string)) as FsLike;

function wavPeak(file: URL): number {
  // en-tête PCM 16 bits standard de 44 octets (docs/audio/render-sfx.mjs) ; copie alignée → Int16Array (petit-boutiste)
  const pcm = new Uint8Array(fs.readFileSync(file).subarray(44)); // copie : Buffer.slice partage le pool
  const d = new Int16Array(pcm.buffer, 0, pcm.byteLength >> 1);
  let peak = 0;
  for (let i = 0; i < d.length; i++) {
    const v = d[i] < 0 ? -d[i] : d[i];
    if (v > peak) peak = v;
  }
  return peak / 32768;
}

const AFTER = new URL('../../docs/audio/sfx-apres/', import.meta.url);
const DEMO = new URL('../../docs/audio/sfx-demo.wav', import.meta.url);

describe.skipIf(!fs.existsSync(AFTER))('Rendus des effets (docs/audio/sfx-apres, sfx-demo.wav)', () => {
  it('aucun rendu n’écrête (crête < −0,5 dBFS) et aucun n’est muet', () => {
    const files = fs.readdirSync(AFTER).filter((f) => f.endsWith('.wav')).map((f) => new URL(f, AFTER));
    expect(files.length).toBeGreaterThan(30);
    if (fs.existsSync(DEMO)) files.push(DEMO);
    for (const f of files) {
      const p = wavPeak(f);
      expect(p, f.pathname).toBeLessThan(0.945);
      expect(p, f.pathname).toBeGreaterThan(0.005);
    }
  }, 30_000);
});
