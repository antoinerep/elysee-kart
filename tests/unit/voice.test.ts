import { describe, expect, it } from 'vitest';
import {
  VOICE_GLOBAL_COOLDOWN,
  VOICE_PREFS_KEY,
  VOICE_PRIORITY,
  VOICE_SPEAKER_COOLDOWN,
  VoiceEngine,
  countVowels,
  loadVoiceMode,
  pickVoice,
  planBabble,
  profileFor,
  type SpeechSynthesisLike,
  type UtteranceLike,
  type VoiceContext,
  type VoiceLike,
} from '../../src/audio/Voice';
import { AudioEngine } from '../../src/audio/AudioEngine';
import { CHARACTERS } from '../../src/data/characters';
import { ANNOUNCER_ID, VOICE_LINES, VOICE_PROFILES, subtitleFor } from '../../src/data/voiceLines';

const KINDS = ['signature', 'overtake', 'hit', 'win'] as const;

function engine(opts: { random?: () => number } = {}): { v: VoiceEngine; subs: { name: string; text: string; dur: number }[] } {
  const v = new VoiceEngine({ speech: null, makeUtterance: null, storage: null, random: opts.random ?? (() => 0), mode: 'speech' });
  const subs: { name: string; text: string; dur: number }[] = [];
  v.onSubtitle((name, text, dur) => subs.push({ name, text, dur }));
  return { v, subs };
}

function ctx(positions: [number, number][], ranks?: number[]): VoiceContext {
  const ids = ['lepen', 'macron', 'riner', 'zemmour', 'merkel', 'melenchon', 'attal', 'villepin'];
  return {
    playerId: 0,
    racers: positions.map((p, i) => ({
      id: i,
      isPlayer: i === 0,
      rank: ranks ? ranks[i] : i + 1,
      character: { id: ids[i], name: CHARACTERS.find((c) => c.id === ids[i])?.name ?? ids[i] },
      kart: { position: { x: p[0], y: 0, z: p[1] } },
    })),
  };
}

function tick(v: VoiceEngine, seconds: number, step = 0.05): void {
  for (let t = 0; t < seconds - 1e-9; t += step) v.update(step);
}

describe('répliques (data/voiceLines)', () => {
  it('aucune réplique vide pour chaque pilote, profil pour chacun', () => {
    for (const c of CHARACTERS) {
      const lines = VOICE_LINES[c.id];
      expect(lines, c.id).toBeDefined();
      for (const k of KINDS) {
        expect(lines[k].length, `${c.id}.${k}`).toBeGreaterThan(0);
        for (const t of lines[k]) {
          expect(t.trim().length, `${c.id}.${k}`).toBeGreaterThan(0);
          expect(t.length, t).toBeLessThanOrEqual(90);
        }
      }
      expect(VOICE_PROFILES[c.id], c.id).toBeDefined();
      const spoken = [...KINDS.flatMap((k) => lines[k]), ...(lines.hurt ?? []), ...(lines.start ?? []), ...Object.values(lines.versus ?? {})];
      for (const t of [...(lines.hurt ?? []), ...(lines.start ?? [])]) expect(t.trim().length > 0 && t.length <= 90, t).toBe(true);
      for (const t of [...Object.keys(lines.lang ?? {}), ...Object.keys(lines.subtitles ?? {})]) expect(spoken, t).toContain(t);
      for (const t of Object.values(lines.subtitles ?? {})) expect(t.trim().length > 0 && t.length <= 90, t).toBe(true);
    }
    expect(VOICE_PROFILES[ANNOUNCER_ID]).toBeDefined();
  });

  it('répliques validées par le PO présentes', () => {
    expect(VOICE_LINES.macron.overtake).toContain('For Sure !');
    expect(VOICE_LINES.melenchon.overtake).toContain('La République, c’est moi !');
    expect(VOICE_LINES.zemmour.overtake).toContain('Hein ?');
    expect(VOICE_LINES.riner.hit).toContain('Ippon !');
    expect(VOICE_LINES.lepen.hit).toContain('Contrôle !');
  });

  it('chaque signature explique le pouvoir (contient son nom)', () => {
    const norm = (s: string): string => s.toLowerCase().replace(/[’']/g, "'").replace(/[^\p{L}\p{N}' ]/gu, '').trim();
    for (const c of CHARACTERS) {
      const key = norm(c.signature.name).split(' ')[0];
      expect(VOICE_LINES[c.id].signature.some((t) => norm(subtitleFor(c.id, t)).includes(key)), c.id).toBe(true);
    }
  });
});

describe('profils et choix de voix', () => {
  const voices: VoiceLike[] = [
    { name: 'Samantha', lang: 'en-US' },
    { name: 'Thomas', lang: 'fr-FR' },
    { name: 'Amélie', lang: 'fr-CA' },
    { name: 'Audrey', lang: 'fr-FR' },
    { name: 'Rocko (Français (France))', lang: 'fr-FR' },
    { name: 'Anna', lang: 'de-DE' },
    { name: 'Markus', lang: 'de_DE' },
  ];
  it('caricatures : Riner grave et lent, Attal aigu et rapide, Merkel/Merz en allemand', () => {
    expect(profileFor('riner').pitch).toBeLessThan(0.5);
    expect(profileFor('riner').rate).toBeLessThan(0.9);
    expect(profileFor('attal').pitch).toBeGreaterThan(1.4);
    expect(profileFor('attal').rate).toBeGreaterThan(1.3);
    expect(profileFor('melenchon').rateJitter).toBeGreaterThan(0);
    expect(profileFor('merkel').lang).toBe('de-DE');
    expect(profileFor('merz').lang).toBe('de-DE');
    expect(profileFor('inconnu')).toBe(VOICE_PROFILES[ANNOUNCER_ID]);
  });
  it('choisit la langue puis les noms préférés puis le genre', () => {
    expect(pickVoice(voices, 'fr-FR', profileFor('riner'))?.name).toMatch(/^Rocko/);
    expect(pickVoice(voices, 'fr-FR', profileFor('lepen'))?.name).toBe('Audrey');
    expect(pickVoice(voices, 'de-DE', profileFor('merkel'))?.name).toBe('Anna');
    expect(pickVoice(voices, 'de-DE', profileFor('merz'))?.name).toBe('Markus');
    expect(pickVoice(voices, 'en-US', profileFor('macron'))?.name).toBe('Samantha');
    expect(pickVoice([{ name: 'Samantha', lang: 'en-US' }], 'fr-FR', profileFor('macron'))).toBeNull();
  });
  it('Web Speech : pitch/rate du profil, voix et langue par phrase', () => {
    const spoken: UtteranceLike[] = [];
    const speech: SpeechSynthesisLike = { speak: (u) => spoken.push(u), cancel: () => undefined, getVoices: () => voices };
    const make = (text: string): UtteranceLike => ({ text, lang: '', voice: null, pitch: 1, rate: 1, volume: 1, onend: null, onerror: null });
    const v = new VoiceEngine({ speech, makeUtterance: make, storage: null, random: () => 0.5, mode: 'speech' });
    expect(v.engine).toBe('speech');
    v.say('riner', 'hit');
    v.update(0.016);
    expect(spoken[0].pitch).toBeCloseTo(profileFor('riner').pitch);
    expect(spoken[0].rate).toBeCloseTo(profileFor('riner').rate);
    expect(spoken[0].voice?.name).toMatch(/^Rocko/);
    expect(v.speaking).toBe(true);
    spoken[0].onend?.();
    expect(v.speaking).toBe(false);
    tick(v, VOICE_GLOBAL_COOLDOWN);
    v.sayText('merkel', 'Wir schaffen das !', { lang: 'de-DE' });
    v.update(0.016);
    expect(spoken[1].lang).toBe('de-DE');
    expect(spoken[1].voice?.name).toBe('Anna');
  });
});

describe('babillage', () => {
  it('une syllabe par groupe de voyelles (≈ nombre de voyelles)', () => {
    for (const c of CHARACTERS) {
      for (const t of VOICE_LINES[c.id].signature) {
        const plan = planBabble(t, profileFor(c.id).babble, () => 0.5);
        const vowels = countVowels(t);
        expect(plan.syllables.length).toBeLessThanOrEqual(vowels);
        expect(plan.syllables.length).toBeGreaterThanOrEqual(Math.floor(vowels * 0.6));
        expect(plan.duration).toBeGreaterThan(plan.syllables[plan.syllables.length - 1].start);
      }
    }
    expect(planBabble('Ippon !', profileFor('riner').babble).syllables.length).toBe(2);
    expect(planBabble('a e i o', profileFor('riner').babble).syllables.length).toBe(4);
  });
  it('timbre par pilote : Riner plus grave et plus lent qu’Attal', () => {
    const r = planBabble('La la la la', profileFor('riner').babble, () => 0.5);
    const a = planBabble('La la la la', profileFor('attal').babble, () => 0.5);
    expect(r.syllables[0].f0).toBeLessThan(a.syllables[0].f0);
    expect(r.duration).toBeGreaterThan(a.duration);
  });
  it('« ? » monte, « ! » accentue', () => {
    const q = planBabble('Hein ?', profileFor('zemmour').babble, () => 0.5);
    expect(q.syllables[q.syllables.length - 1].glide).toBeGreaterThan(1);
  });
});

describe('file à priorité et cooldowns', () => {
  it('une seule voix à la fois, priorité joueur > proche > lointain', () => {
    const { v, subs } = engine();
    v.setContext(ctx([[0, 0], [10, 0], [300, 0], [0, 20]], [4, 3, 1, 5]));
    expect(v.priorityOf(0)).toBe(VOICE_PRIORITY.player);
    expect(v.priorityOf(1)).toBe(VOICE_PRIORITY.near);
    expect(v.priorityOf(2)).toBe(VOICE_PRIORITY.far);
    v.say('riner', 'hit', { racerId: 2, priority: VOICE_PRIORITY.far });
    v.say('macron', 'hit', { racerId: 1, priority: VOICE_PRIORITY.near });
    v.say('lepen', 'hit', { racerId: 0, priority: VOICE_PRIORITY.player });
    v.update(0.016);
    expect(subs.map((s) => s.name)).toEqual(['Marine Le Pen']);
    expect(v.queueLength).toBe(2);
    tick(v, VOICE_GLOBAL_COOLDOWN + 0.1);
    expect(subs.map((s) => s.name)).toEqual(['Marine Le Pen', 'Emmanuel Macron']);
    // Le lointain a expiré (TTL) avant son tour.
    tick(v, 3);
    expect(subs.length).toBe(2);
  });

  it('cooldown global entre deux répliques et cooldown par pilote', () => {
    const { v, subs } = engine();
    expect(v.say('riner', 'hit')).toBe(true);
    v.update(0.016);
    expect(subs.length).toBe(1);
    expect(v.say('macron', 'hit')).toBe(true);
    tick(v, VOICE_GLOBAL_COOLDOWN - 0.2);
    expect(subs.length).toBe(1);
    tick(v, 0.3);
    expect(subs.length).toBe(2);
    // Riner a parlé il y a < 6 s : refusé
    expect(v.say('riner', 'win')).toBe(false);
    tick(v, VOICE_SPEAKER_COOLDOWN);
    expect(v.say('riner', 'win')).toBe(true);
  });

  it('annonceur : passe en tête, coupe un bot, cooldown du mini-turbo violet', () => {
    const { v, subs } = engine();
    v.setContext(ctx([[0, 0], [10, 0]]));
    v.say('macron', 'overtake', { racerId: 1, priority: VOICE_PRIORITY.near });
    v.update(0.016);
    v.onEvent({ type: 'hit', racerId: 1, targetId: 0, label: 'Contrôle !' });
    v.update(0.016);
    expect(subs[1].text).toBe('Touché par la Douane d’Emmanuel Macron !');
    expect(subs[1].name).toBe('Speaker');
    tick(v, 3);
    const n = subs.length;
    v.onEvent({ type: 'miniturbo', level: 3 });
    v.update(0.016);
    expect(subs.length).toBe(n + 1);
    expect(subs[n].text).toMatch(/violet/i);
    tick(v, 3);
    v.onEvent({ type: 'miniturbo', level: 3 });
    v.update(0.016);
    expect(subs.length).toBe(n + 1);
  });

  it('événements du joueur : signature expliquée, bouclier, dernier tour, victoire', () => {
    const { v, subs } = engine();
    const c = ctx([[0, 0], [10, 0]]);
    v.onEvent({ type: 'signature', racerId: 0, label: 'Douane !' }, c);
    v.update(0.016);
    expect(subs[0].name).toBe('Marine Le Pen');
    expect(subs[0].text).toMatch(/Douane|Contrôle/);
    tick(v, 3);
    v.onEvent({ type: 'itemUse', racerId: 0, label: 'Bouclier Européen !' });
    v.update(0.016);
    expect(subs[subs.length - 1].text).toBe('Bouclier européen activé !');
    tick(v, 3);
    v.onEvent({ type: 'lap', racerId: 0, label: 'DERNIER TOUR !' });
    v.update(0.016);
    expect(subs[subs.length - 1].text).toMatch(/Dernier tour/);
    tick(v, 3);
    v.onEvent({ type: 'finish', racerId: 0, label: 'ARRIVÉE !' });
    tick(v, 6);
    const texts = subs.map((s) => s.text);
    expect(texts.some((t) => /Victoire/.test(t))).toBe(true);
    expect(texts.some((t) => VOICE_LINES.lepen.win.includes(t))).toBe(true);
  });

  it('même événement relayé deux fois = une seule annonce ; pause vide la file', () => {
    const { v, subs } = engine();
    const e = { type: 'shieldBlock' as const, racerId: 0, targetId: 1, label: 'Bouclier Européen !' };
    v.onEvent(e, ctx([[0, 0], [10, 0]]));
    v.onEvent(e);
    tick(v, 4);
    expect(subs.length).toBe(1);
    v.say('macron', 'win');
    v.setPaused(true);
    v.update(1);
    expect(v.queueLength).toBe(0);
    v.setPaused(false);
    tick(v, 1);
    expect(subs.length).toBe(1);
  });

  it('Washington parle toujours anglais, toujours sous-titré en français', () => {
    const l = VOICE_LINES.washington;
    expect(VOICE_PROFILES.washington.lang).toBe('en-US');
    expect(l.lang).toBeUndefined();
    const all = [...KINDS.flatMap((k) => l[k]), ...l.start!, ...l.hurt!];
    for (const t of all) expect(l.subtitles?.[t], t).toBeTruthy();
    expect(all.join(' ')).not.toMatch(/cherry|tell a lie|teeth|wooden/i);
    const { v, subs } = engine();
    v.say('washington', 'signature');
    v.update(0.016);
    expect(subs[0].text).toBe('Traversée du Delaware ! Ma barque file, même dans l’herbe !');
    expect(v.history[0].text).toMatch(/^Delaware crossing/);
  });

  it('feu vert : le joueur parle s’il a une réplique, sinon un bot proche ; rien pour les autres pilotes', () => {
    const at = (ids: string[]): VoiceContext => ({
      playerId: 0,
      racers: ids.map((id, i) => ({ id: i, isPlayer: i === 0, rank: i + 1, character: { id, name: id }, kart: { position: { x: i * 3, y: 0, z: 0 } } })),
    });
    const heard = (ids: string[]): string[] => {
      const { v, subs } = engine();
      v.onEvent({ type: 'countdown', racerId: 0, label: '1' }, at(ids));
      v.onEvent({ type: 'countdown', racerId: 0, label: 'GO !' });
      tick(v, 6);
      return subs.map((s) => s.text);
    };
    expect(heard(['poutou', 'hollande'])).toEqual(VOICE_LINES.poutou.start);
    expect(heard(['lepen', 'attal', 'boutin', 'poutou'])).toEqual(VOICE_LINES.boutin.start);
    expect(heard(['lepen', 'attal'])).toEqual([]);
  });

  it('dépassement du joueur détecté via les rangs', () => {
    const { v, subs } = engine();
    const c = ctx([[0, 0], [10, 0]], [2, 1]);
    v.update(0.016, c);
    (c.racers[0] as { rank: number }).rank = 1;
    (c.racers[1] as { rank: number }).rank = 2;
    v.update(0.016, c);
    expect(VOICE_LINES.lepen.overtake).toContain(subs[0]?.text);
  });

  it('Marine et Jean-Marie Le Pen : une pique chacun par course quand l’un double l’autre, à portée du joueur', () => {
    const race = (x: number): { said: string[]; again: () => string[] } => {
      const { v, subs } = engine();
      const racers = ['macron', 'lepen', 'jmlepen', 'attal'].map((id, i) => ({ id: i, isPlayer: i === 0, rank: i === 0 ? 4 : i, character: { id, name: id }, kart: { position: { x: i ? x + i : 0, y: 0, z: 0 } } }));
      const c = { playerId: 0, racers };
      const swap = (): void => {
        [racers[1].rank, racers[2].rank] = [racers[2].rank, racers[1].rank];
        for (let t = 0; t < 12; t += 0.25) v.update(0.25, c);
      };
      const run = (): string[] => {
        subs.length = 0;
        v.update(0.016, c);
        for (let i = 0; i < 4; i++) swap();
        return subs.map((s) => s.text);
      };
      return { said: run(), again: () => (v.reset(), run()) };
    };
    const both = [VOICE_LINES.jmlepen.versus!.lepen, VOICE_LINES.lepen.versus!.jmlepen];
    const near = race(10);
    expect(near.said).toEqual(both);
    expect(near.again()).toEqual(both); // course suivante
    expect(race(500).said).toEqual([]); // trop loin
  });
});

describe('réglage et intégration AudioEngine', () => {
  it('mode persisté (clé dédiée), défaut speech', () => {
    expect(loadVoiceMode(null)).toBe('speech');
    expect(loadVoiceMode({ getItem: (k) => (k === VOICE_PREFS_KEY ? '{"mode":"babble"}' : null) })).toBe('babble');
    expect(loadVoiceMode({ getItem: () => '{"mode":"nope"}' })).toBe('speech');
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, val: string) => void store.set(k, val) };
    const v = new VoiceEngine({ speech: null, makeUtterance: null, storage });
    v.setMode('off');
    expect(loadVoiceMode(storage)).toBe('off');
    expect(v.engine).toBe('none');
  });
  it('AudioEngine expose voice, relaie événements et pause (silencieux sans AudioContext)', () => {
    const a = new AudioEngine({ contextFactory: () => null, voice: { speech: null, makeUtterance: null, storage: null, random: () => 0 } });
    const subs: string[] = [];
    a.voice.onSubtitle((_, t) => subs.push(t));
    a.onEvent({ type: 'lap', racerId: 0, label: 'DERNIER TOUR !' });
    a.update(0.016, { position: { x: 0, y: 0, z: 0 }, forward: { x: 0, y: 0, z: 1 } }, { speed: 0, maxSpeed: 1, throttle: 0, drifting: false, driftLevel: 0, airborne: false, boosting: false, onSurface: 'road' });
    expect(subs[0]).toMatch(/Dernier tour/);
    expect(a.voiceOutput()).toBeNull();
    a.duckMusic(true);
    expect(a.musicIsDucked).toBe(true);
    a.setPaused(true);
    expect(a.voice.queueLength).toBe(0);
  });
});
