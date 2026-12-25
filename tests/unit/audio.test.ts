import { describe, expect, it } from 'vitest';
import {
  BOT_ENGINE_LEVEL,
  DEFAULT_ENGINE_VOLUME,
  ENGINE_CUTOFF_MAX,
  ENGINE_IDLE_HZ,
  ENGINE_TOP_HZ,
  LEGACY_ENGINE_PEAK,
  MAX_VOICES,
  botEngineAttenuation,
  engineCutoff,
  engineTargetGain,
  volumeToGain,
  VoiceBudget,
  degreeToMidi,
  driftBandFrequency,
  engineFrequency,
  engineRpm,
  itemFromLabel,
  midiToFreq,
  rumbleParams,
} from '../../src/audio/audioMath';
import { StepSequencer } from '../../src/audio/Sequencer';
import {
  JINGLES,
  THEMES,
  compileJingle,
  compileTheme,
  jingleSeconds,
  loopSeconds,
  loopSteps,
  parseMelody,
  themeForTrack,
  themeStepNotes,
  tokensPerBar,
  type JingleId,
  type NoteEvent,
  type ThemeId,
} from '../../src/audio/themes';
import { AudioEngine, selectNearest } from '../../src/audio/AudioEngine';
import { SilentGate } from '../../src/audio/SilentGate';
import { Music, FINAL_LAP_TEMPO, FINAL_LAP_TRANSPOSE } from '../../src/audio/Music';
import { VOICE_DUCK_GAIN } from '../../src/audio/Voice';
import { CITY_METAS } from '../../src/track/cityMeta';
import { getTrackEntry, variantTrackId } from '../../src/track/registry';

describe('audioMath — moteur', () => {
  it('ralenti à vitesse nulle, plus aigu à vmax', () => {
    expect(engineFrequency(0, 30, 0)).toBeCloseTo(ENGINE_IDLE_HZ, 5);
    const top = engineFrequency(30, 30, 0);
    expect(top).toBeGreaterThan(ENGINE_TOP_HZ - 1);
    expect(top).toBeLessThan(ENGINE_TOP_HZ + 1);
  });

  it('le régime monte dans chaque rapport et retombe au passage', () => {
    const out = { rpm: 0, gear: 0 };
    let prevRpm = -1;
    let prevGear = 0;
    let shifts = 0;
    for (let s = 0; s < 30; s += 0.25) {
      engineRpm(s, 30, out);
      if (out.gear !== prevGear) {
        expect(out.rpm).toBeLessThan(prevRpm); // chute au passage de rapport
        shifts++;
        prevGear = out.gear;
      } else if (prevRpm >= 0) {
        expect(out.rpm).toBeGreaterThanOrEqual(prevRpm);
      }
      prevRpm = out.rpm;
    }
    expect(shifts).toBe(2);
  });

  it('survitesse en boost et accélérateur ajoutent du pitch', () => {
    expect(engineFrequency(36, 30, 0)).toBeGreaterThan(engineFrequency(30, 30, 0));
    expect(engineFrequency(15, 30, 1)).toBeGreaterThan(engineFrequency(15, 30, 0));
    // Marche arrière : même pitch que la marche avant.
    expect(engineFrequency(-10, 30, 0)).toBeCloseTo(engineFrequency(10, 30, 0), 6);
    expect(Number.isFinite(engineFrequency(5, 0, 0))).toBe(true);
  });

  it('le crissement de drift monte avec le niveau', () => {
    for (let l = 1; l <= 3; l++) expect(driftBandFrequency(l)).toBeGreaterThan(driftBandFrequency(l - 1));
    expect(driftBandFrequency(9)).toBe(driftBandFrequency(3));
  });

  it('chaque surface a un roulement, les pavés cahotent', () => {
    expect(rumbleParams('cobbles').bumpDepth).toBeGreaterThan(rumbleParams('road').bumpDepth);
    expect(rumbleParams('offroad').gain).toBeGreaterThan(rumbleParams('road').gain);
    expect(rumbleParams('water').freq).toBeGreaterThan(rumbleParams('dirt').freq);
    expect(rumbleParams('inconnue')).toEqual(rumbleParams('road'));
  });

  it('utilitaires musicaux', () => {
    expect(midiToFreq(69)).toBeCloseTo(440);
    expect(midiToFreq(81)).toBeCloseTo(880);
    const major = [0, 2, 4, 5, 7, 9, 11];
    expect(degreeToMidi(60, major, 0)).toBe(60);
    expect(degreeToMidi(60, major, 7)).toBe(72);
    expect(degreeToMidi(60, major, -1)).toBe(59);
    expect(itemFromLabel('Coalition Boost ×3')).toBe('coalition');
    expect(itemFromLabel('Sondage-Téléguidé')).toBe('sondageGuide');
    expect(itemFromLabel('Sondage Express')).toBe('sondageExpress');
    expect(itemFromLabel('Motion de Censure')).toBe('censure');
    expect(itemFromLabel('???')).toBeNull();
  });

  it('budget de voix', () => {
    const b = new VoiceBudget(3);
    expect(b.acquire(2)).toBe(true);
    expect(b.acquire(2)).toBe(false);
    b.release(2);
    expect(b.acquire(3)).toBe(true);
    expect(MAX_VOICES).toBe(64);
  });

  it('moteur discret : ≈ −12 dB (ou moins) par rapport à l’ancien réglage, à pleins gaz et vitesse max', () => {
    const peak = engineTargetGain(30, 30, 1, true) * volumeToGain(DEFAULT_ENGINE_VOLUME);
    const db = 20 * Math.log10(peak / LEGACY_ENGINE_PEAK);
    expect(db).toBeLessThanOrEqual(-11);
    expect(peak).toBeGreaterThan(0);
    expect(DEFAULT_ENGINE_VOLUME).toBe(0.35);
  });

  it('pas de son moteur hors course ni à l’arrêt (fondu à 0)', () => {
    expect(engineTargetGain(20, 30, 1, false)).toBe(0); // menus / résultats
    expect(engineTargetGain(0, 30, 0, true)).toBe(0); // arrêté sans gaz sur la grille
    expect(engineTargetGain(0, 30, 1, true)).toBeGreaterThan(0); // coup de gaz
    expect(engineTargetGain(20, 30, 1, true)).toBeGreaterThan(engineTargetGain(20, 30, 0, true));
  });

  it('timbre doux : filtre plafonné, pitch modéré ; bots plus bas et atténués avec la distance', () => {
    for (let s = 0; s <= 40; s += 5) {
      const f = engineFrequency(s, 30, 1);
      expect(f).toBeLessThan(200);
      expect(engineCutoff(f, 1, true)).toBeLessThanOrEqual(ENGINE_CUTOFF_MAX);
    }
    expect(BOT_ENGINE_LEVEL).toBeLessThan(engineTargetGain(1, 30, 0, true) * 0.6);
    expect(botEngineAttenuation(0)).toBe(1);
    expect(botEngineAttenuation(20)).toBeLessThan(botEngineAttenuation(5));
    expect(botEngineAttenuation(1000)).toBe(0);
  });

  it('ducking : la musique baisse de 10 dB sous une réplique', () => {
    expect(20 * Math.log10(VOICE_DUCK_GAIN)).toBeCloseTo(-10, 0);
  });
});

describe('StepSequencer — horloge factice', () => {
  it('planifie les pas dans la fenêtre de lookahead avec des horodatages exacts', () => {
    const clock = { currentTime: 0 };
    const calls: [number, number][] = [];
    const seq = new StepSequencer(clock, (s, t) => calls.push([s, t]), { bpm: 150, lookahead: 0.1 });
    seq.start(0);
    const d = 60 / 150 / 4; // 0.1 s
    expect(seq.stepDuration).toBeCloseTo(d);
    seq.tick(); // fenêtre [0, 0.1) → pas 0
    expect(calls.map((c) => c[0])).toEqual([0]);
    clock.currentTime = 0.35; // fenêtre jusqu'à 0.45 → pas 1..4
    seq.tick();
    expect(calls.map((c) => c[0])).toEqual([0, 1, 2, 3, 4]);
    for (const [s, t] of calls) expect(t).toBeCloseTo(s * d, 9);
    // Pas de double planification
    seq.tick();
    expect(calls.length).toBe(5);
  });

  it('tempo du dernier tour : +8 %', () => {
    const clock = { currentTime: 0 };
    const seq = new StepSequencer(clock, () => undefined, { bpm: 150 });
    const base = seq.stepDuration;
    seq.tempoMult = FINAL_LAP_TEMPO;
    expect(base / seq.stepDuration).toBeCloseTo(1.08, 6);
  });

  it('saute les pas manqués après une longue pause au lieu de les jouer en rafale', () => {
    const clock = { currentTime: 0 };
    let n = 0;
    const seq = new StepSequencer(clock, () => n++, { bpm: 120, lookahead: 0.1, maxLag: 0.25 });
    seq.start(0);
    seq.tick();
    n = 0;
    clock.currentTime = 10; // onglet caché 10 s
    seq.tick();
    expect(n).toBeLessThanOrEqual(2);
    // Toujours calé sur la grille
    const d = seq.stepDuration;
    expect((seq.nextTime / d) % 1).toBeCloseTo(0, 6);
    expect(seq.nextTime).toBeGreaterThanOrEqual(10);
  });

  it('ne fait rien à l’arrêt', () => {
    const seq = new StepSequencer({ currentTime: 5 }, () => {
      throw new Error('ne doit pas jouer');
    }, { bpm: 100 });
    expect(seq.tick()).toBe(0);
  });
});

describe('Bande-son composée (partitions)', () => {
  const ids = Object.keys(THEMES) as ThemeId[];
  const RACE: ThemeId[] = ['campaign', 'lyon', 'hamburg', 'monistrol', 'lille', 'paris', 'rome', 'berlin', 'banquet', 'chambre', 'braderie', 'hafenfest', 'conscrits', 'ecole', 'oldtimer'];

  it('menu + 15 thèmes de course (essai + 7 villes + banquet + chambre + 5 fêtes) + 5 jingles, couleur locale', () => {
    expect(ids.sort()).toEqual([...RACE, 'menu'].sort());
    expect((Object.keys(JINGLES) as JingleId[]).sort()).toEqual(['finish', 'immunite', 'podium', 'start', 'victory']);
    expect(THEMES.paris.instruments.lead).toBe('accordion');
    expect(THEMES.lyon.instruments.lead).toBe('accordion');
    expect(THEMES.rome.instruments.lead).toBe('mandolin');
    expect(THEMES.hamburg.instruments.lead).toBe('barrel');
    expect(THEMES.monistrol.instruments.lead).toBe('cabrette');
    expect(THEMES.monistrol.drone).toBe(true);
    expect(THEMES.lille.instruments.lead).toBe('brass');
    expect(THEMES.campaign.instruments.lead).toBe('synth');
    expect(THEMES.berlin.instruments.bass).toBe('synthbass');
    expect(THEMES.banquet.meter.stepsPerBar).toBe(12);
    expect(THEMES.berlin.bpm).toBeGreaterThanOrEqual(130);
    expect(THEMES.berlin.bpm).toBeLessThanOrEqual(136);
  });

  it('thèmes de course : 120–160 BPM, couplet/refrain/pont, boucle de 60 à 90 s', () => {
    for (const id of RACE) {
      const t = THEMES[id];
      expect(t.bpm, id).toBeGreaterThanOrEqual(120);
      expect(t.bpm, id).toBeLessThanOrEqual(160);
      const roles = new Set(t.form.slice(t.loopFrom).map((n) => t.sections.find((s) => s.name === n)?.role));
      expect([...roles].sort(), id).toEqual(['bridge', 'chorus', 'verse']);
      const sec = loopSeconds(t);
      expect(sec, id).toBeGreaterThanOrEqual(60);
      expect(sec, id).toBeLessThanOrEqual(90);
      expect(t.sections.find((s) => s.name === t.finale)?.role, id).toBe('chorus');
    }
    expect(THEMES.menu.bpm).toBeLessThan(THEMES.campaign.bpm);
  });

  it('thème principal : 16 mesures de mélodie (A + B) ouvrant sur l’incipit de La Marseillaise', () => {
    const m = THEMES.menu;
    const bars = m.sections.filter((s) => s.melody).reduce((n, s) => n + s.chords.length, 0);
    expect(bars).toBe(16);
    // « Al-lons en-fants de la pa-tri-e » : ré ré ré sol sol la la ré' si sol (sol majeur)
    const A = m.sections.find((s) => s.name === 'A');
    const notes = parseMelody(A?.melody ?? '').filter((n) => n !== null).slice(0, 10).map((n) => n?.degree);
    expect(notes).toEqual([-3, -3, -3, 0, 0, 1, 1, 4, 2, 0]);
  });

  it('partitions valides : nombre de jetons = mesures × jetons/mesure, motifs à la bonne longueur', () => {
    for (const id of ids) {
      const t = THEMES[id];
      const spb = t.meter.stepsPerBar;
      const tpb = tokensPerBar(t.meter);
      for (const s of t.sections) {
        if (s.melody) expect(parseMelody(s.melody).length, `${id}/${s.name} mélodie`).toBe(s.chords.length * tpb);
        if (s.counter) expect(parseMelody(s.counter).length, `${id}/${s.name} contre-chant`).toBe(s.chords.length * tpb);
        for (const pat of [s.bass, s.comp, s.drums.kick, s.drums.snare, s.drums.hat]) expect(pat.length, `${id}/${s.name}`).toBe(spb);
        if (s.fill) for (const pat of [s.fill.kick, s.fill.snare, s.fill.hat]) expect(pat.length, `${id}/${s.name} fill`).toBe(spb);
      }
      expect(t.sections.some((s) => s.counter), `${id} contre-chant`).toBe(true);
    }
  });

  it('toutes les notes mélodiques sont dans la gamme du thème (y compris transposées au dernier tour)', () => {
    const out: NoteEvent[] = [];
    for (const id of ids) {
      const t = THEMES[id];
      for (const tr of [0, FINAL_LAP_TRANSPOSE]) {
        const pcs = new Set(t.scale.map((x) => (((t.root + tr + x) % 12) + 12) % 12));
        // Swing : tierce bleue et deux notes de passage de la contrebasse (mi et fa# en si bémol).
        if (id === 'oldtimer') for (const x of [3, 6, 8]) pcs.add((t.root + tr + x) % 12);
        const c = compileTheme(t);
        for (let s = 0; s < c.totalSteps; s++) {
          themeStepNotes(t, s, out, tr);
          for (const n of out) {
            if (n.part === 'kick' || n.part === 'snare' || n.part === 'hat' || n.part === 'crash') continue;
            expect(pcs.has(n.midi % 12), `${id} pas ${s} ${n.part} ${n.midi}`).toBe(true);
            expect(n.midi, id).toBeGreaterThanOrEqual(24);
            expect(n.midi, id).toBeLessThanOrEqual(100);
            expect(n.steps, id).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it('rendu pas → notes : mélodie, contre-chant, accords, basse, batterie ; polyphonie bornée', () => {
    const out: NoteEvent[] = [];
    for (const id of ids) {
      const t = THEMES[id];
      const count: Record<string, number> = {};
      let maxPerStep = 0;
      const c = compileTheme(t);
      for (let s = 0; s < c.totalSteps; s++) {
        themeStepNotes(t, s, out);
        maxPerStep = Math.max(maxPerStep, out.length);
        for (const n of out) count[n.part] = (count[n.part] ?? 0) + 1;
      }
      for (const part of ['lead', 'counter', 'comp', 'bass', 'kick', 'snare', 'hat', 'crash']) expect(count[part] ?? 0, `${id} ${part}`).toBeGreaterThan(0);
      expect(maxPerStep).toBeLessThanOrEqual(12);
    }
  });

  it('boucle sans couture : après la dernière mesure on reprend au début de la boucle (pas l’intro)', () => {
    const a: NoteEvent[] = [];
    for (const id of ids) {
      const t = THEMES[id];
      const c = compileTheme(t);
      expect(c.loopStart, id).toBe(2 * t.meter.stepsPerBar); // intro de 2 mesures jouée une fois
      expect(c.finaleStart % t.meter.stepsPerBar).toBe(0);
      const k = (n: NoteEvent[]): string[] => n.map((e) => `${e.part}:${e.midi}`);
      const first = k(themeStepNotes(t, c.loopStart + 2, a));
      const again = k(themeStepNotes(t, c.loopStart + 2 + loopSteps(t), a));
      expect(again, id).toEqual(first);
    }
  });

  it('parseMelody gère tenues et silences', () => {
    const m = parseMelody('0 _ _ . 4 | -1 _ 2');
    expect(m.length).toBe(8);
    expect(m[0]).toEqual({ degree: 0, len: 3 });
    expect(m[3]).toBeNull();
    expect(m[4]).toEqual({ degree: 4, len: 1 });
    expect(m[5]).toEqual({ degree: -1, len: 2 });
    expect(() => parseMelody('x')).toThrow();
  });

  it('jingles : courts, notes dans la gamme, départ limité à tonique/quinte (compatible majeur et mineur)', () => {
    for (const id of Object.keys(JINGLES) as JingleId[]) {
      const j = JINGLES[id];
      const sec = jingleSeconds(j);
      expect(sec, id).toBeGreaterThan(0.8);
      expect(sec, id).toBeLessThan(8);
      const pcs = new Set(j.scale.map((x) => (j.root + x) % 12));
      for (const n of compileJingle(j).notes) if (n.part === 'lead') expect(pcs.has(n.midi % 12), id).toBe(true);
    }
    for (const n of compileJingle(JINGLES.start).notes) {
      if (n.part === 'lead') expect([0, 7]).toContain((((n.midi - JINGLES.start.root) % 12) + 12) % 12);
    }
  });

  it('thème associé au circuit', () => {
    expect(themeForTrack('Hafen Grand Prix')).toBe('hamburg');
    expect(themeForTrack('monistrol')).toBe('monistrol');
    expect(themeForTrack('Sentiers du Bilhard')).toBe('monistrol');
    expect(themeForTrack('Grand Prix de l’Étoile')).toBe('paris');
    expect(themeForTrack('Circuito dei Sette Colli')).toBe('rome');
    expect(themeForTrack('Pavés du Nord')).toBe('lille');
    expect(themeForTrack('lyon')).toBe('lyon');
    expect(themeForTrack('Spree Express')).toBe('berlin');
    expect(themeForTrack('berlin')).toBe('berlin');
    expect(themeForTrack('Repas présidentiel')).toBe('banquet');
    expect(themeForTrack('repas')).toBe('banquet');
    // « c-hamb-re » contient « hamb » : ni l'un ni l'autre ne doit voler le thème du voisin.
    for (const s of ['chambre', 'La Chambre', 'chambre-mirror', 'La Chambre (miroir)']) expect(themeForTrack(s), s).toBe('chambre');
    for (const s of ['hambourg', 'Hambourg', 'hamburg', 'Hafen Grand Prix']) expect(themeForTrack(s), s).toBe('hamburg');
    expect(themeForTrack("Circuit d'essai")).toBe('campaign');
  });
});

describe('« Le ressort s’emballe » (La Chambre)', () => {
  const t = THEMES.chambre;
  const c = compileTheme(t);
  const spb = t.meter.stepsPerBar;
  const sectionOf = (step: number) => t.sections[c.barSection[Math.floor(step / spb)]];

  it('le circuit, son miroir et Hambourg jouent chacun le bon thème, tels que le jeu les nomme', () => {
    const a = new AudioEngine({ contextFactory: () => null });
    for (const [id, theme] of [['chambre', 'chambre'], ['hambourg', 'hamburg']] as const) {
      const name = getTrackEntry(id)?.meta.name ?? '';
      expect(name, id).not.toBe('');
      for (const s of [name, id, variantTrackId(id, 'mirror')]) {
        a.playMusic(s);
        expect(a.theme, s).toBe(theme);
      }
    }
  });

  it('durées cohérentes : aucune note ne chevauche la suivante ni ne sort de sa section', () => {
    for (const [midi, len] of [[c.leadMidi, c.leadLen], [c.counterMidi, c.counterLen]] as const) {
      let end = 0;
      let endSection = c.barSection[0];
      for (let s = 0; s < c.totalSteps; s++) {
        if (midi[s] < 0) continue;
        expect(s, `pas ${s}`).toBeGreaterThanOrEqual(end);
        end = s + len[s];
        expect(end).toBeLessThanOrEqual(c.totalSteps);
        endSection = c.barSection[Math.floor((end - 1) / spb)];
        expect(endSection, `pas ${s}`).toBe(c.barSection[Math.floor(s / spb)]);
      }
    }
    expect(loopSeconds(t)).toBeCloseTo(80, 6); // 48 mesures à 144 BPM
  });

  it('ré majeur, sans suraigu : mélodie entre ré4 et ré#6, dernier tour compris', () => {
    const out: NoteEvent[] = [];
    const pcs = new Set([2, 4, 6, 7, 9, 11, 1]);
    for (const tr of [0, FINAL_LAP_TRANSPOSE]) {
      for (let s = 0; s < c.totalSteps; s++) {
        for (const n of themeStepNotes(t, s, out, tr)) {
          if (n.part !== 'lead' && n.part !== 'counter' && n.part !== 'comp' && n.part !== 'bass') continue;
          expect(pcs.has((n.midi - tr) % 12), `pas ${s} ${n.part}`).toBe(true);
          if (n.part !== 'bass') expect(n.midi).toBeGreaterThanOrEqual(62);
          expect(n.midi).toBeLessThanOrEqual(87);
        }
      }
    }
  });

  it('accords : temps forts du refrain sur l’accord, aucun frottement d’un demi-ton entre mélodie et contre-chant', () => {
    let strong = 0;
    let inChord = 0;
    let lead = -1;
    let leadEnd = 0;
    let ctr = -1;
    let ctrEnd = 0;
    for (let s = 0; s < c.totalSteps; s++) {
      if (c.leadMidi[s] >= 0) [lead, leadEnd] = [c.leadMidi[s], s + c.leadLen[s]];
      if (c.counterMidi[s] >= 0) [ctr, ctrEnd] = [c.counterMidi[s], s + c.counterLen[s]];
      if (s < leadEnd && s < ctrEnd) expect([1, 11], `pas ${s} (${sectionOf(s).name})`).not.toContain(Math.abs(lead - ctr) % 12);
      if (s % 8 === 0 && c.leadMidi[s] >= 0) {
        strong++;
        const root = c.barChord[Math.floor(s / spb)];
        if ([0, 2, 4].some((d) => (degreeToMidi(t.root, t.scale, root + d) - c.leadMidi[s]) % 12 === 0)) inChord++;
      }
    }
    expect(inChord / strong).toBeGreaterThan(0.8);
  });

  it('s’emballe : de plus en plus de notes par mesure, timbres qui changent, dernier tour sans retomber', () => {
    const out: NoteEvent[] = [];
    const density = new Map<string, number>();
    const leads = new Map<string, string>();
    for (let s = 0; s < c.totalSteps; s++) {
      const sec = sectionOf(s);
      for (const n of themeStepNotes(t, s, out)) {
        density.set(sec.name, (density.get(sec.name) ?? 0) + 1 / sec.chords.length);
        if (n.part === 'lead') leads.set(sec.name, n.instrument);
      }
    }
    const d = (k: string): number => density.get(k) ?? 0;
    expect(d('A')).toBeGreaterThan(d('intro'));
    expect(d('A2')).toBeGreaterThan(d('A'));
    expect(d('B')).toBeGreaterThan(d('A2'));
    expect(d('B2')).toBeGreaterThan(d('B'));
    expect([leads.get('A'), leads.get('C'), leads.get('B')]).toEqual(['musicbox', 'toypiano', 'xylo']);
    expect(sectionOf(c.finaleStart).name).toBe('B');
    expect(t.form.slice(t.form.indexOf('B'))).toEqual(['B', 'D', 'B2']);
  });
});

describe('Fêtes : Braderie, Hafengeburtstag, conscrits, sortie d’école, course d’anciennes', () => {
  const FETES = [['lille', 'braderie', 'lille'], ['hambourg', 'hafenfest', 'hamburg'], ['monistrol', 'conscrits', 'monistrol'], ['caventou', 'ecole', 'lille'], ['stadtpark', 'oldtimer', 'hamburg']] as const;

  it('chaque fête joue son thème ; circuits d’origine, miroirs et autres variantes gardent celui de leur ville', () => {
    const a = new AudioEngine({ contextFactory: () => null });
    for (const [city, fete, normal] of FETES) {
      a.playMusic(variantTrackId(city, fete));
      expect(a.theme).toBe(fete);
      for (const s of [city, variantTrackId(city, 'mirror')]) {
        a.playMusic(s);
        expect(a.theme, s).toBe(normal);
      }
    }
    expect(themeForTrack('hambourg:rain')).toBe('hamburg');
    // Le jeu passe l'identifiant : même thème que le nom affiché, pour tous les circuits.
    for (const c of CITY_METAS) expect(themeForTrack(c.id), c.id).toBe(themeForTrack(c.name));
  });

  it('notes tenues sans chevauchement ni débordement de section ; aucun frottement d’un demi-ton ; temps forts sur l’accord', () => {
    for (const [, id] of FETES) {
      const t = THEMES[id];
      const c = compileTheme(t);
      const spb = t.meter.stepsPerBar;
      const end = [0, 0];
      const note = [-1, -1];
      let strong = 0;
      let inChord = 0;
      for (let s = 0; s < c.totalSteps; s++) {
        for (const [k, midi, len] of [[0, c.leadMidi, c.leadLen], [1, c.counterMidi, c.counterLen]] as const) {
          if (midi[s] < 0) continue;
          expect(s, `${id} pas ${s}`).toBeGreaterThanOrEqual(end[k]);
          [note[k], end[k]] = [midi[s], s + len[s]];
          expect(c.barSection[Math.floor((end[k] - 1) / spb)], `${id} pas ${s}`).toBe(c.barSection[Math.floor(s / spb)]);
        }
        if (s < end[0] && s < end[1]) expect([1, 11], `${id} pas ${s} (${t.sections[c.barSection[Math.floor(s / spb)]].name})`).not.toContain(Math.abs(note[0] - note[1]) % 12);
        if (s % (spb / 2) === 0 && c.leadMidi[s] >= 0) {
          strong++;
          const root = c.barChord[Math.floor(s / spb)];
          if ([0, 2, 4].some((d) => (degreeToMidi(t.root, t.scale, root + d) - c.leadMidi[s]) % 12 === 0)) inChord++;
        }
      }
      expect(inChord / strong, id).toBeGreaterThan(0.8);
    }
  });

  it('timbres de fête, et voix graves : le chœur ne dépasse pas le fa4, dernier tour compris', () => {
    expect([THEMES.braderie.instruments.lead, THEMES.conscrits.instruments.counter]).toEqual(['cornet', 'trombone']);
    const out: NoteEvent[] = [];
    const t = THEMES.hafenfest;
    let sung = 0;
    for (let s = 0; s < compileTheme(t).totalSteps; s++)
      for (const n of themeStepNotes(t, s, out, FINAL_LAP_TRANSPOSE)) {
        if (n.instrument !== 'choir') continue;
        sung++;
        expect(n.midi).toBeLessThanOrEqual(65);
      }
    expect(sung).toBeGreaterThan(100);
  });

  it('école et anciennes : 48 mesures avant reprise, sans suraigu ; la contrebasse marche sur la fondamentale', () => {
    const out: NoteEvent[] = [];
    for (const id of ['ecole', 'oldtimer'] as const) {
      const t = THEMES[id];
      const c = compileTheme(t);
      expect(loopSteps(t) / t.meter.stepsPerBar, id).toBe(48);
      expect(new Set(t.form.slice(t.loopFrom)).size, id).toBe(6); // aucune section rejouée dans la boucle
      for (let s = 0; s < c.totalSteps; s++) for (const n of themeStepNotes(t, s, out, FINAL_LAP_TRANSPOSE, true)) expect(n.midi, `${id} pas ${s}`).toBeLessThanOrEqual(86);
    }
    const swing = THEMES.oldtimer;
    const c = compileTheme(swing);
    c.barChord.forEach((chord, bar) => {
      const midi = c.walkMidi[bar * 12];
      const pcs = [0, 2, 4].map((d) => ((degreeToMidi(swing.root, swing.scale, chord + d) % 12) + 12) % 12);
      expect(pcs, `mesure ${bar}`).toContain(midi % 12);
    });
    for (let s = 0; s < c.totalSteps; s++) if (c.walkMidi[s] >= 0) expect(c.walkMidi[s]).toBeGreaterThanOrEqual(34);
  });

  it('dernier tour de l’école et des anciennes : plus vite, plus dense, sans frottement ; les autres thèmes inchangés', () => {
    const out: NoteEvent[] = [];
    for (const id of Object.keys(THEMES) as ThemeId[]) {
      const t = THEMES[id];
      const c = compileTheme(t);
      let calm = 0;
      let hot = 0;
      const ends = new Map<string, [number, number]>();
      for (let s = c.loopStart; s < c.totalSteps; s++) {
        calm += themeStepNotes(t, s, out).length;
        hot += themeStepNotes(t, s, out, 0, true).length;
        expect(out.length, id).toBeLessThanOrEqual(12);
        if (!t.finalLap) continue;
        for (const n of out) if (n.part === 'lead' || n.part === 'counter') ends.set(`${n.part}${n.instrument}`, [n.midi, s + n.steps]);
        const held = [...ends.values()].filter(([, end]) => s < end).map(([m]) => m);
        for (const a of held) for (const b of held) expect([1, 11], `${id} pas ${s}`).not.toContain(Math.abs(a - b) % 12);
      }
      if (id === 'ecole' || id === 'oldtimer') {
        expect(hot / calm, id).toBeGreaterThan(1.15);
        expect(t.finalLap?.tempo, id).toBeGreaterThan(FINAL_LAP_TEMPO);
      } else expect(hot, id).toBe(calm);
    }
  });
});

describe('AudioEngine — mode silencieux (pas d’AudioContext sous Node)', () => {
  const listener = { position: { x: 0, y: 0, z: 0 }, forward: { x: 0, y: 0, z: 1 } };
  const player = {
    speed: 20,
    maxSpeed: 30,
    throttle: 1,
    drifting: true,
    driftLevel: 2,
    airborne: false,
    boosting: false,
    onSurface: 'cobbles',
  };

  it('se construit et ne plante sur aucune méthode', async () => {
    const a = new AudioEngine();
    await a.unlock();
    expect(a.ready).toBe(false);
    expect(a.context).toBeNull();
    a.setMasterVolume(2);
    a.setMusicVolume(-1);
    a.setSfxVolume(0.3);
    a.mute(true);
    expect(a.getVolumes()).toEqual({ master: 1, music: 0, sfx: 0.3, voice: 0.8, engine: 0.35, muted: true });
    a.playMusic('Hafen Grand Prix');
    expect(a.theme).toBe('hamburg');
    a.playMusic('menu');
    expect(a.theme).toBe('menu');
    a.setFinalLap(true);
    a.setBotEngines([{ position: { x: 1, y: 0, z: 0 }, speed: 10, maxSpeed: 30 }]);
    for (let i = 0; i < 10; i++) a.update(1 / 60, listener, { ...player, roulette: i < 5 });
    const types = [
      'miniturbo', 'trick', 'landing', 'wallHit', 'countdownBeep', 'countdownGo', 'menuMove', 'menuSelect', 'itemBox',
    ] as const;
    for (const type of types) a.onEvent({ type, level: 2 });
    for (const type of ['itemGet', 'itemUse', 'hit', 'shieldBlock', 'signature', 'boost', 'lap', 'finish', 'countdown'] as const) {
      a.onEvent({ type, racerId: 0, targetId: 0, label: 'Motion de Censure' });
    }
    a.setPaused(true);
    a.stopMusic();
    expect(a.theme).toBeNull();
    a.dispose();
  });

  it('fabrique de contexte qui échoue → silencieux', async () => {
    const a = new AudioEngine({
      contextFactory: () => {
        throw new Error('pas de son');
      },
    });
    await expect(a.unlock()).resolves.toBeUndefined();
    expect(a.ready).toBe(false);
  });

  it('volumes par défaut et moteur muet hors course', () => {
    const a = new AudioEngine({ contextFactory: () => null });
    expect(a.getVolumes()).toMatchObject({ music: 0.7, sfx: 0.8, voice: 0.8, engine: 0.35 });
    const L = { position: { x: 0, y: 0, z: 0 }, forward: { x: 0, y: 0, z: 1 } };
    const P = { speed: 25, maxSpeed: 30, throttle: 1, drifting: false, driftLevel: 0, airborne: false, boosting: false, onSurface: 'road' };
    a.playMusic('menu');
    a.update(1 / 60, L, P);
    expect(a.inRace).toBe(false);
    expect(a.engineLevel).toBe(0);
    a.playMusic('Pavés du Nord');
    a.update(1 / 60, L, P);
    expect(a.inRace).toBe(true);
    expect(a.engineLevel).toBeGreaterThan(0);
    a.update(1 / 60, L, { ...P, speed: 0, throttle: 0 });
    expect(a.engineLevel).toBe(0);
    a.stopMusic();
    a.update(1 / 60, L, P);
    expect(a.engineLevel).toBe(0);
  });

  it('jingles : départ au feu vert, victoire / arrivée selon le rang, podium au tableau final', () => {
    const L = { position: { x: 0, y: 0, z: 0 }, forward: { x: 0, y: 0, z: 1 } };
    const P = { speed: 25, maxSpeed: 30, throttle: 1, drifting: false, driftLevel: 0, airborne: false, boosting: false, onSurface: 'road' };
    const racers = (rank: number) => [{ id: 0, isPlayer: true, rank, character: { id: 'x', name: 'X' } }];
    for (const [rank, jingle, podium] of [[1, 'victory', true], [3, 'finish', true], [6, 'finish', false]] as const) {
      const a = new AudioEngine({ contextFactory: () => null, voice: { speech: null, makeUtterance: null, storage: null, random: () => 0 } });
      a.playMusic('rome');
      a.voice.setContext({ playerId: 0, racers: racers(rank) });
      a.onEvent({ type: 'countdownGo' });
      expect(a.lastJingle).toBe('start');
      a.onEvent({ type: 'finish', racerId: 1 }); // un bot : rien
      a.update(0.5, L, P);
      expect(a.lastJingle).toBe('start');
      a.onEvent({ type: 'finish', racerId: 0, label: 'ARRIVÉE !' });
      a.update(0.1, L, P);
      a.update(0.1, L, P);
      expect(a.lastJingle).toBe(jingle);
      a.stopMusic();
      expect(a.lastJingle).toBe(podium ? 'podium' : jingle);
    }
  });

  it('Music sans contexte mémorise le thème et le dernier tour', () => {
    const m = new Music(null, null);
    m.play('paris');
    expect(m.currentTheme).toBe('paris');
    m.setFinalLap(true);
    expect(m.isFinalLap).toBe(true);
    expect(m.currentTranspose).toBe(FINAL_LAP_TRANSPOSE);
    m.play('rome', true);
    expect(m.isArmed).toBe(true);
    expect(m.go()).toBe(true);
    expect(m.isArmed).toBe(false);
    m.update();
    m.stop();
    expect(m.currentTheme).toBeNull();
  });

  it('selectNearest choisit les 3 bots les plus proches, triés', () => {
    const P = (x: number) => ({ position: { x, y: 0, z: 0 } });
    const list = [P(50), P(-3), P(10), P(2), P(-40), P(7)];
    const out = [-1, -1, -1];
    selectNearest(list, { x: 0, y: 0, z: 0 }, out);
    expect(out).toEqual([3, 1, 5]);
    selectNearest([P(1)], { x: 0, y: 0, z: 0 }, out);
    expect(out).toEqual([0, -1, -1]);
  });
});

/* ───────── Contexte Web Audio factice : exerce le graphe complet sans navigateur ───────── */
/* eslint-disable @typescript-eslint/no-explicit-any */
function fakeContext(): { ctx: AudioContext; created: { n: number }; clock: { t: number } } {
  const created = { n: 0 };
  const clock = { t: 0 };
  const param = (): any => ({
    value: 0,
    setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime(v: number) {
      if (!(v > 0)) throw new Error('exponentialRamp vers une valeur <= 0');
    },
    setTargetAtTime(v: number) { if (!Number.isFinite(v)) throw new Error('valeur non finie'); },
    cancelScheduledValues() {},
  });
  const node = (): any => {
    created.n++;
    const params: Record<string, any> = {};
    const n: any = new Proxy(
      { onended: null as null | (() => void) },
      {
        get(target: any, k: string) {
          if (k in target) return target[k];
          if (k === 'connect') return (d: any) => d;
          if (k === 'disconnect' || k === 'setPeriodicWave' || k === 'setPosition' || k === 'setOrientation') return () => {};
          if (k === 'start') return () => {};
          if (k === 'stop') return () => { target.onended?.(); };
          if (['frequency', 'detune', 'gain', 'Q', 'positionX', 'positionY', 'positionZ', 'threshold', 'ratio', 'knee', 'attack', 'release'].includes(k)) {
            return (params[k] ??= param());
          }
          return undefined;
        },
        set(target: any, k: string, v: any) { target[k] = v; return true; },
      },
    );
    return n;
  };
  const listener: any = {};
  for (const k of ['positionX', 'positionY', 'positionZ', 'forwardX', 'forwardY', 'forwardZ', 'upX', 'upY', 'upZ']) listener[k] = param();
  const ctx: any = {
    get currentTime() { return clock.t; },
    sampleRate: 8000,
    state: 'suspended',
    destination: node(),
    listener,
    resume() { this.state = 'running'; return Promise.resolve(); },
    suspend() { this.state = 'suspended'; return Promise.resolve(); },
    close() { return Promise.resolve(); },
    createBuffer: (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) }),
    createPeriodicWave: () => ({}),
    createGain: node, createOscillator: node, createBiquadFilter: node, createBufferSource: node,
    createDynamicsCompressor: node, createPanner: node, createConvolver: node, createWaveShaper: node,
  };
  return { ctx: ctx as AudioContext, created, clock };
}

describe('AudioEngine — graphe Web Audio factice', () => {
  it('débloque, joue moteur/musique/SFX sans erreur et ne crée aucun nœud par frame pour le moteur', async () => {
    const { ctx, created, clock } = fakeContext();
    const a = new AudioEngine({ contextFactory: () => ctx });
    a.playMusic('rome');
    await a.unlock();
    expect(a.ready).toBe(true);
    expect(a.theme).toBe('rome');
    const listener = { position: { x: 0, y: 1, z: 0 }, forward: { x: 0, y: 0, z: 1 } };
    const bots = [0, 1, 2, 3, 4].map((i) => ({ position: { x: i * 5, y: 0, z: 3 }, speed: 15 + i, maxSpeed: 30 }));
    a.setBotEngines(bots);
    a.stopMusic(); // isole la mesure : uniquement le moteur
    const p = { speed: 0, maxSpeed: 30, throttle: 1, drifting: false, driftLevel: 0, airborne: false, boosting: false, onSurface: 'road' };
    a.update(1 / 60, listener, p);
    const before = created.n;
    const surfaces = ['road', 'offroad', 'cobbles', 'dirt', 'water'];
    for (let i = 0; i < 300; i++) {
      clock.t += 1 / 60;
      p.speed = (i % 120) / 4;
      p.drifting = i % 50 > 20;
      p.driftLevel = 0;
      p.airborne = i % 90 > 80;
      p.boosting = i % 70 > 60;
      p.onSurface = surfaces[(i >> 5) % surfaces.length];
      a.update(1 / 60, listener, p);
    }
    expect(created.n).toBe(before);
    // Drift qui monte de palier : seule la petite note de passage (one-shot, ≤ 3 nœuds) est créée, une fois par palier.
    const before2 = created.n;
    p.speed = 20;
    p.drifting = true;
    p.airborne = false;
    for (let i = 0; i < 240; i++) {
      clock.t += 1 / 60;
      p.driftLevel = Math.min(3, i >> 6);
      a.update(1 / 60, listener, p);
    }
    expect(created.n - before2).toBeGreaterThan(0);
    expect(created.n - before2).toBeLessThanOrEqual(3 * 3);

    // Musique de chaque thème + dernier tour
    for (const id of Object.keys(THEMES) as ThemeId[]) {
      a.playMusic(id);
      a.setFinalLap(true);
      for (let i = 0; i < 120; i++) {
        clock.t += 1 / 60;
        a.update(1 / 60, listener, p);
      }
    }
    // Tous les SFX
    for (const type of ['miniturbo', 'trick', 'landing', 'wallHit', 'countdownBeep', 'countdownGo', 'menuMove', 'menuSelect', 'itemBox'] as const) {
      a.onEvent({ type, level: 3 });
    }
    for (const label of ['Tract Glissant', 'Sondage Express', 'Sondage-Téléguidé', 'Coalition Boost ×2', 'Bouclier Européen', 'Motion de Censure']) {
      a.onEvent({ type: 'itemUse', racerId: 0, label });
    }
    for (const type of ['itemGet', 'hit', 'shieldBlock', 'signature', 'boost', 'lap', 'finish', 'countdown'] as const) {
      a.onEvent({ type, racerId: 0, targetId: 0, label: 'GO' });
    }
    a.onEvent({ type: 'lap', racerId: 0, label: 'Dernier tour !' });
    a.setMasterVolume(0.5);
    a.mute(true);
    a.dispose();
  });
});

describe('Énergie — rien ne tourne en silence', () => {
  it('branche muette débranchée après le fondu, rebranchée dès qu’elle s’entend', () => {
    const log: string[] = [];
    const node = { connect: () => log.push('on'), disconnect: () => log.push('off') } as unknown as AudioNode;
    const g = new SilentGate(node, node);
    expect(g.drive(true, 1)).toBe(true);
    expect(g.drive(false, 2)).toBe(true); // fondu en cours
    expect(g.drive(false, 4)).toBe(false);
    expect(g.drive(false, 5)).toBe(false);
    expect(g.drive(true, 6)).toBe(true);
    expect(log).toEqual(['off', 'on']);
  });

  it('son coupé : contexte suspendu, même après un toucher ; rétabli : relancé ; hôte masqué : gardé en marche', async () => {
    const { ctx } = fakeContext();
    const a = new AudioEngine({ contextFactory: () => ctx });
    await a.unlock();
    a.mute(true);
    await new Promise((r) => setTimeout(r, 300));
    expect(ctx.state).toBe('suspended');
    await a.unlock();
    expect(ctx.state).toBe('suspended');
    a.setHidden(false, true);
    expect(ctx.state).toBe('running');
    a.setHidden(false);
    expect(ctx.state).toBe('suspended');
    a.mute(false);
    expect(ctx.state).toBe('running');
    a.setMasterVolume(0);
    await new Promise((r) => setTimeout(r, 300));
    expect(ctx.state).toBe('suspended');
  });
});
