/** Étape « Écran » du mode Conjugaison (docs/mode-conjugaison.md §9.5, §9.6, §10) : réglages, records, textes, bilan, voix. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConjResult } from '../../src/conjugaison/ConjugaisonMode';
import { laneShape } from '../../src/conjugaison/ConjugaisonHud';
import { QuestionSource, type Outcome, type Question } from '../../src/conjugaison/questions';
import { betterRecord, CONJ_STORAGE_KEY, conjPercent, defaultConjSave, loadConj, parseConjSave, saveConjRecord, updateConj } from '../../src/conjugaison/store';
import { mention, questionText, resultText, reviewLines, spokenQuestion } from '../../src/conjugaison/texts';
import { CONJ_LEVELS } from '../../src/conjugaison/verbs';
import { mulberry32 } from '../../src/core/rng';
import { VoiceEngine } from '../../src/audio/Voice';
import { parseLastRace } from '../../src/ui/lastRace';

const q = (o: Partial<Question> = {}): Question => ({
  id: 0, level: 'ce2', verb: 'jouer', tense: 'futur', person: 'nous', label: 'Jouer · futur · nous', correctLane: 1, full: 'nous jouerons', accepted: ['jouerons'], homophone: false, retry: false,
  answers: [{ text: 'jouons', correct: false, recipe: 'R2', hint: 'Présent : maintenant. Futur (-rons) : plus tard.' }, { text: 'jouerons', correct: true }],
  ...o,
});
const r = (outcome: Outcome, question = q(), streak = 0): ConjResult => ({ question, outcome, lane: outcome === 'abstention' ? -1 : outcome === 'ok' ? 1 : 0, streak, boost: 0, gate: 0, time: 0, lap: 1 });

describe('conjugaison : réglages et records', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('CE2 en 50cc à la première ouverture ; un stockage abîmé ne perd que ce qui est illisible', () => {
    expect(loadConj()).toEqual({ level: 'ce2', difficulty: '50cc', laps: 3, read: false, seen: false, records: {} });
    for (const raw of [null, '', '{', '[]', '3', 'null']) expect(parseConjSave(raw)).toEqual(defaultConjSave());
    const s = parseConjSave(JSON.stringify({ level: 'cm', difficulty: '900cc', laps: 7, read: 1, records: { ce2: { pct: 80, streak: 5 }, cm: { pct: 140, streak: 2 }, xx: { pct: 1, streak: 1 } } }));
    expect(s).toEqual({ level: 'cm', difficulty: '100cc', laps: 3, read: false, seen: false, records: { ce2: { pct: 80, streak: 5 } } });
  });

  it('un record par niveau, à partir de 6 questions, sous une seule clé', () => {
    expect(saveConjRecord('ce2', 5, 5, 5)).toBe(false);
    expect(saveConjRecord('ce2', 0, 9, 0)).toBe(false);
    expect(saveConjRecord('ce2', 7, 9, 4)).toBe(true);
    expect(saveConjRecord('ce2', 7, 9, 4)).toBe(false);
    expect(saveConjRecord('ce2', 6, 9, 5)).toBe(true); // meilleure série seule : le pourcentage reste
    expect(saveConjRecord('cm', 6, 12, 2)).toBe(true);
    updateConj({ level: 'cm' });
    expect(loadConj().records).toEqual({ ce2: { pct: 77, streak: 5 }, cm: { pct: 50, streak: 2 } });
    expect([...store.keys()]).toEqual([CONJ_STORAGE_KEY]);
    expect(conjPercent(199, 200)).toBe(99); // jamais 100 % avec une faute
    expect(betterRecord({ pct: 100, streak: 9 }, 9, 9, 9)).toBeNull();
  });

  it('« Rejouer » : le niveau est obligatoire, un seul joueur', () => {
    const base = { characterId: 'philippe', trackId: 'lille', difficulty: '50cc', laps: 3, players: 1, mode: 'conjugaison' };
    expect(parseLastRace(JSON.stringify({ ...base, level: 'ce2' }))).toMatchObject({ mode: 'conjugaison', level: 'ce2' });
    for (const bad of [{}, { level: 'cp' }, { level: 'ce2', players: 2, characterId2: 'attal' }]) expect(parseLastRace(JSON.stringify({ ...base, ...bad }))).toBeNull();
  });
});

describe('conjugaison : textes', () => {
  it('messages du §9.5, signe toujours présent', () => {
    expect(resultText(r('ok', q(), 1), 3)).toBe('✓ Nous jouerons !');
    expect(resultText(r('ok', q(), 3), 3)).toBe('✓ Nous jouerons ! Série de 3 : grand turbo !');
    expect(resultText(r('ko'), 3)).toBe('✗ On écrit : nous jouerons');
    expect(resultText(r('abstention'), 3)).toBe('Entre deux voies : abstention ! On écrit : nous jouerons');
    expect(resultText(r('ok', q({ full: "j'ai gagné" }), 1), 3)).toBe('✓ J’ai gagné !');
  });

  it('la voix dit la question, jamais une réponse', () => {
    expect(spokenQuestion(q())).toBe('Jouer, au futur, nous.');
    expect(spokenQuestion(q({ label: 'Être · imparfait · tu' }))).toBe("Être, à l'imparfait, tu.");
    expect(spokenQuestion(q({ label: 'Voter · futur · nous', sentence: 'Demain, nous ___ après le goûter.' }))).toBe('Demain, nous … après le goûter. Verbe voter, au futur.');
    for (const level of CONJ_LEVELS) {
      const s = new QuestionSource(level, mulberry32(3));
      for (let i = 0; i < 60; i++) {
        const x = s.next();
        const said = spokenQuestion(x);
        expect(said, x.label).not.toMatch(/undefined|___|à l' /);
        const words = said.toLowerCase().split(/[^\p{L}'-]+/u);
        const right = x.answers[x.correctLane].text;
        if (!right.includes(' ') && right !== x.verb && !x.sentence) expect(words, said).not.toContain(right);
        expect(questionText(x)).not.toContain("'");
      }
    }
  });

  it('mentions : seuils du §9.6, toujours encourageantes', () => {
    expect([[9, 9], [8, 10], [6, 10], [4, 10], [3, 10], [0, 9]].map(([a, b]) => mention(a, b))).toEqual([
      'Majorité absolue : zéro faute !', 'Adopté à une large majorité !', 'Adopté après quelques corrections.', 'En bonne voie : encore un petit tour !',
      'Premier essai terminé. Le prochain sera meilleur !', 'Premier essai terminé. Le prochain sera meilleur !',
    ]);
  });

  it('bilan : une ligne par faute, aide comprise, « Rattrapée » si le deuxième essai est juste', () => {
    const other = q({ verb: 'voter', label: 'Voter · futur · nous' });
    const lines = reviewLines([r('ok'), r('ko'), r('abstention', other), r('ok', q({ retry: true })), r('ko', { ...other, retry: true })]);
    expect(lines.map((l) => [l.question.verb, l.wrong, l.right, l.caught])).toEqual([['jouer', 'jouons', 'jouerons', true], ['voter', null, 'jouerons', false]]);
    for (const l of lines) expect(l.hint).toContain('Futur');
    expect(reviewLines([r('ok'), r('ok')])).toEqual([]);
  });

  it('formes des voies : ● ▲ ■, et ● ■ à deux voies', () => {
    expect([0, 1, 2].map((l) => laneShape(l, 3))).toEqual([0, 1, 2]);
    expect([0, 1].map((l) => laneShape(l, 2))).toEqual([0, 2]);
  });
});

describe('conjugaison : lecture à voix haute', () => {
  const make = (lang: string, muted = false) => {
    const said: { text: string; lang: string; volume: number }[] = [];
    let cancels = 0;
    const v = new VoiceEngine({
      audio: { isMuted: muted, context: null, voiceOutput: () => null, duckMusic: () => undefined, getVolumes: () => ({ music: 1, sfx: 1, voice: 0.4 }) } as never,
      speech: { speak: (u: never) => void said.push(u), cancel: () => void cancels++, getVoices: () => [{ name: 'X', lang }] } as never,
      makeUtterance: (text: string) => ({ text }) as never,
      storage: null,
    });
    return { v, said, cancels: () => cancels };
  };

  it('parle avec une voix française, au volume des voix ; rien sans voix française, son coupé ou en pause', () => {
    const a = make('fr-FR');
    expect([a.v.canReadFrench, a.v.readAloud('Jouer, au futur, nous.')]).toEqual([true, true]);
    expect(a.said[0]).toMatchObject({ lang: 'fr-FR', volume: 0.4 });
    a.v.setPaused(true);
    expect(a.v.readAloud('Voter.')).toBe(false);
    expect([make('en-US').v.canReadFrench, make('en-US').v.readAloud('Jouer.'), make('fr-FR', true).v.readAloud('Jouer.')]).toEqual([false, false, false]);
  });

  it('mode silencieux : ni répliques ni annonces, sauf l’arrivée du joueur', () => {
    const { v } = make('fr-FR');
    v.setContext({ playerId: 0, racers: [{ id: 0, character: { id: 'philippe', name: 'P' }, rank: 1 }, { id: 1, character: { id: 'attal', name: 'A' }, rank: 2 }] } as never);
    v.quiet = true;
    v.onEvent({ type: 'countdown', racerId: 0, label: 'GO !' });
    v.onEvent({ type: 'lap', racerId: 0, label: 'DERNIER TOUR' });
    v.onEvent({ type: 'finish', racerId: 1 });
    expect(v.queueLength).toBe(0);
    v.onEvent({ type: 'finish', racerId: 0 });
    expect(v.queueLength).toBeGreaterThan(0);
  });
});
