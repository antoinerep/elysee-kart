/** Musique du menu : partitions, justesse des instruments, forme longue, lecteur (démarrage, reprise, arrêt, repli). */
import { describe, expect, it } from 'vitest';
import { Music } from '../../src/audio/Music';
import { midiToFreq } from '../../src/audio/audioMath';
import { MENU_LOOKAHEAD, MENU_VOICES, MenuMusic, bankSpecs } from '../../src/audio/menu/MenuMusic';
import { arrange, beatTime, noteTime, noteToMidi, takeSeconds, type Chord } from '../../src/audio/menu/menuArranger';
import { renderNote, type MenuInstrument } from '../../src/audio/menu/menuInstruments';
import { MENU_CHOICE, MENU_PIECES } from '../../src/audio/score/menu';
import { CAFE_CHORDS, CAFE_GRID, CAFE_LINES } from '../../src/audio/score/menuCafe';
import { JARDIN_CHORDS, JARDIN_GRID, JARDIN_LINES } from '../../src/audio/score/menuJardin';

const PIECES = Object.values(MENU_PIECES);

describe('partitions du menu', () => {
  it('le café est joué par défaut ; forme d’au moins 90 s, deux prises différentes', () => {
    expect(MENU_CHOICE).toBe('cafe');
    for (const p of PIECES) {
      expect(takeSeconds(p), p.id).toBeGreaterThan(90);
      const print = (k: number): string => arrange(p, k).map((n) => `${n.inst}${n.midi}@${n.beat}`).join();
      expect(print(0), p.id).not.toBe(print(1));
      expect(print(p.takes), p.id).toBe(print(0));
    }
  });

  it('jamais mécanique : décalages et accents variés, mais petits ; le temps avance toujours', () => {
    for (const p of PIECES) {
      const notes = arrange(p, 0);
      expect(new Set(notes.map((n) => n.vel.toFixed(3))).size, p.id).toBeGreaterThan(100);
      for (const n of notes) {
        expect(Math.abs(n.shift)).toBeLessThan(0.2);
        expect(n.vel).toBeGreaterThan(0.05);
        expect(n.beat + 0.01).toBeLessThan(p.bars * p.beatsPerBar);
      }
      for (let b = 0; b < p.bars * p.beatsPerBar; b += 0.5) expect(beatTime(p, b + 0.5)).toBeGreaterThan(beatTime(p, b) + 0.1);
      // Le tempo qui respire retombe juste à la reprise.
      expect(beatTime(p, p.bars * p.beatsPerBar)).toBeCloseTo(takeSeconds(p), 5);
    }
  });

  it('mélodies : dans la mesure, sans aigu perçant, et sans frottement sur les notes tenues', () => {
    const check = (lines: Readonly<Record<string, readonly string[]>>, grid: Readonly<Record<string, readonly (readonly string[])[]>>, chords: Readonly<Record<string, Chord>>, beats: number): void => {
      for (const [name, bars] of Object.entries(lines)) {
        expect(bars.length, name).toBe(grid[name].length);
        bars.forEach((bar, i) => {
          let end = 0;
          for (const g of bar.split(' ').filter(Boolean)) {
            const [at, note, len] = g.split(':');
            expect(Number(at), `${name} ${i} ${g}`).toBeGreaterThanOrEqual(end);
            end = Number(at) + Number(len);
            expect(end).toBeLessThanOrEqual(beats);
            const midi = noteToMidi(note);
            expect(midi).toBeLessThanOrEqual(79);
            if (Number(len) < 1) continue;
            const names = grid[name][i];
            const chord = chords[names[Number(at) >= 2 && names.length > 1 ? 1 : 0]];
            const pcs = [...chord.notes, chord.bass].map((m) => m % 12);
            if (!pcs.includes(midi % 12)) expect(pcs, `${name} mesure ${i + 1} ${g}`).not.toContain((midi + 11) % 12);
          }
        });
      }
    };
    check(CAFE_LINES, CAFE_GRID, CAFE_CHORDS, 4);
    check(JARDIN_LINES, JARDIN_GRID, JARDIN_CHORDS, 3);
  });
});

/** Hauteur mesurée près de `f` (corrélation avec des sinus voisins), en cents d'écart. */
function centsOff(d: Float32Array, rate: number, f: number): number {
  let best = 0;
  let at = 0;
  const from = Math.floor(0.1 * rate);
  const to = Math.min(d.length, Math.floor(0.6 * rate));
  for (let c = -40; c <= 40; c += 1) {
    const w = (2 * Math.PI * f * Math.pow(2, c / 1200)) / rate;
    let re = 0;
    let im = 0;
    for (let i = from; i < to; i++) {
      const h = Math.sin((Math.PI * (i - from)) / (to - from));
      re += d[i] * h * Math.cos(w * i);
      im += d[i] * h * Math.sin(w * i);
    }
    const p = re * re + im * im;
    if (p > best) [best, at] = [p, c];
  }
  return at;
}

describe('instruments du menu', () => {
  it('justes à 8 cents près, sans saturation, début et fin à zéro', () => {
    const notes: [MenuInstrument, number[]][] = [
      ['guitar', [52, 62, 76]], ['harp', [54, 66, 74]], ['bass', [34, 40, 46]], ['pizz', [54, 60, 66]],
      ['piano', [54, 66, 76]], ['accordion', [58, 74]], ['clarinet', [58, 74]], ['flute', [66, 78]],
    ];
    for (const [inst, list] of notes)
      for (const midi of list) {
        const rate = inst === 'bass' ? 12000 : 24000;
        const d = renderNote(inst, midi, 1.2, rate);
        expect(Math.abs(centsOff(d, rate, midiToFreq(midi))), `${inst} ${midi}`).toBeLessThanOrEqual(8);
        let peak = 0;
        for (const x of d) peak = Math.max(peak, Math.abs(x));
        expect(peak).toBeLessThanOrEqual(0.901);
        expect(peak).toBeGreaterThan(0.1);
        expect(Math.abs(d[0])).toBeLessThan(0.05);
        expect(Math.abs(d[d.length - 1])).toBeLessThan(1e-6);
      }
  });

  it('mémoire : moins de 10 Mo par morceau, chaque note jouée a son échantillon', () => {
    for (const p of PIECES) {
      const specs = bankSpecs(p);
      expect(specs.reduce((n, s) => n + s.sec * (s.inst === 'bass' ? 12000 : 24000) * 4, 0), p.id).toBeLessThan(10e6);
      const have = new Set(specs.map((s) => `${s.inst}${s.midi}`));
      for (let k = 0; k < p.takes; k++) for (const n of arrange(p, k)) expect(have.has(`${n.inst}${n.midi & ~1}`)).toBe(true);
    }
  });
});

/** Contexte factice : horloge à la main, lectures notées. */
function fakeContext(broken = false) {
  const starts: number[] = [];
  const live = new Set<{ stopAt: number; onended: (() => void) | null }>();
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = () => ({
    gain: param(), frequency: param(), Q: param(), pan: param(), detune: param(), playbackRate: param(),
    connect: <T>(n: T): T => n, disconnect() {}, start() {}, stop() {}, setPeriodicWave() {},
  });
  const ctx = {
    currentTime: 0, sampleRate: 48000, destination: {},
    createGain: node, createOscillator: node, createBiquadFilter: node, createStereoPanner: node, createConvolver: node,
    createPeriodicWave: () => ({}),
    createBuffer: (_c: number, length: number, rate: number) => {
      if (broken && rate < 48000) throw new Error('mémoire');
      return { duration: length / rate, getChannelData: () => new Float32Array(length) };
    },
    createBufferSource: () => {
      const s = {
        ...node(), stopAt: Infinity, onended: null as (() => void) | null,
        start: (t: number) => { starts.push(t); live.add(s); },
        stop: (t: number) => { s.stopAt = t; },
      };
      return s;
    },
  };
  const advance = (dt: number): void => {
    ctx.currentTime += dt;
    for (const s of [...live]) if (s.stopAt <= ctx.currentTime) { live.delete(s); s.onended?.(); }
  };
  return { ctx: ctx as unknown as AudioContext, starts, live, advance };
}

describe('lecteur du menu', () => {
  it('joue après le calcul, enchaîne les prises sans trou, polyphonie bornée', async () => {
    const f = fakeContext();
    const m = new MenuMusic(f.ctx, {} as AudioNode);
    m.start();
    m.update();
    expect(f.starts.length).toBe(0); // le premier affichage n'attend rien
    await m.ready;
    let most = 0;
    for (let t = 0; t < takeSeconds(m.piece) * 2 + 5; t += 0.1) {
      f.advance(0.1);
      m.update();
      most = Math.max(most, m.voices);
    }
    expect(most).toBeLessThan(MENU_VOICES);
    const sorted = [...f.starts].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i] - sorted[i - 1]).toBeLessThan(3);
    const all = arrange(m.piece, 0).length + arrange(m.piece, 1).length;
    expect(f.starts.length).toBeGreaterThan(all);
  });

  it('page figée ou volume à zéro : reprend où elle en était, sans rafale', async () => {
    const f = fakeContext();
    const m = new MenuMusic(f.ctx, {} as AudioNode);
    m.start();
    await m.ready;
    m.update();
    const before = f.starts.length;
    f.advance(60);
    m.update();
    const fresh = f.starts.slice(before);
    expect(fresh.length).toBeLessThan(30);
    for (const t of fresh) {
      expect(t).toBeGreaterThanOrEqual(60);
      expect(t).toBeLessThan(60 + MENU_LOOKAHEAD);
    }
  });

  it('quitter le menu arrête toutes les lectures ; y revenir repart', async () => {
    const f = fakeContext();
    const music = new Music(f.ctx, {} as AudioNode);
    const menu = music.menu!;
    music.play('menu');
    await menu.ready;
    music.update();
    expect(menu.voices).toBeGreaterThan(0);
    music.play('paris', true);
    expect(menu.playing).toBe(false);
    f.advance(2);
    expect(f.live.size).toBe(0);
    music.play('menu');
    await menu.ready;
    music.update(false);
    expect(menu.voices).toBe(0); // volume Musique à zéro : rien n'est créé
    music.update();
    expect(menu.voices).toBeGreaterThan(0);
    music.stop();
    f.advance(2);
    expect(f.live.size).toBe(0);
  });

  it('calcul impossible : menu silencieux, sans erreur', async () => {
    const f = fakeContext(true);
    const m = new MenuMusic(f.ctx, {} as AudioNode);
    m.start();
    await expect(m.ready).resolves.toBeUndefined();
    expect(() => m.update()).not.toThrow();
    expect(f.starts.length).toBe(0);
    m.stop(0.4);
  });

  it('quitté pendant le calcul : la musique ne démarre pas', async () => {
    const f = fakeContext();
    const m = new MenuMusic(f.ctx, {} as AudioNode);
    m.start();
    m.stop(0.4);
    await m.ready;
    m.update();
    expect(f.starts.length).toBe(0);
  });
});

it('noteTime ne descend jamais sous zéro', () => {
  for (const p of PIECES) expect(noteTime(p, arrange(p, 0)[0])).toBeGreaterThanOrEqual(0);
});
