import { describe, expect, it } from 'vitest';
import { DRIFT_HOLD_TIME, DRIVE_AUTO_TIME, summaryLevel, emptySnapshot, TUTORIAL_PRAISE_TIME, TUTORIAL_STEPS, TutorialMachine, type TutorialSnapshot } from '../../src/tutorial/steps';
import { controlLabels, noteText, STEP_TEXTS, stepSpeech, stepTitle } from '../../src/tutorial/texts';
import { getTutorialMark, setTutorialMark, shouldPromptTutorial, TUTORIAL_STORAGE_KEY } from '../../src/tutorial/storage';
import { SOLO_KEYS } from '../../src/core/keyBindings';

const DT = 1 / 60;

/** Fait tourner la machine `secs` secondes avec l'état `s` ; renvoie les changements non nuls. */
function run(m: TutorialMachine, s: TutorialSnapshot, secs: number) {
  const out = [];
  for (let t = 0; t < secs; t += DT) {
    const c = m.update(DT, s);
    if (c) out.push(c);
  }
  return out;
}

/** Laisse passer la félicitation (étapes non enchaînées). */
function praise(m: TutorialMachine, s: TutorialSnapshot): void {
  expect(m.phase).toBe('praise');
  run(m, s, TUTORIAL_PRAISE_TIME + 0.05);
  expect(m.phase).toBe('step');
}

describe('Tutoriel — machine d’états', () => {
  it('déroulé complet validé par des états simulés du kart', () => {
    const s = emptySnapshot();
    const m = new TutorialMachine(s);
    expect(m.step).toBe('drive');

    // Accélérer seul ne suffit pas : il faut aussi tourner.
    s.speed = 15;
    run(m, s, 2);
    expect(m.step).toBe('drive');
    expect(m.progress).toBeCloseTo(0.5, 1);
    s.steer = 0.8;
    const c1 = run(m, s, 1);
    expect(c1[0]).toMatchObject({ completed: 'drive', outcome: 'done' });
    s.steer = 0;
    praise(m, s);
    expect(m.step).toBe('drift');

    // Drift : un drift trop court → remarque, puis maintenu DRIFT_HOLD_TIME.
    s.drifting = true;
    run(m, s, 0.3);
    s.drifting = false;
    const short = run(m, s, DT);
    expect(short[0]).toEqual({ note: 'driftShort' });
    s.drifting = true;
    s.driftLevel = 1;
    run(m, s, DRIFT_HOLD_TIME + 0.05);
    praise(m, s);
    expect(m.step).toBe('charge');

    // Charge : bleu → orange → violet (progression), puis enchaîne directement sur « relâcher ».
    s.driftLevel = 2;
    run(m, s, 0.1);
    expect(m.progress).toBeCloseTo(2 / 3, 2);
    s.driftLevel = 3;
    const c3 = run(m, s, DT);
    expect(c3[0]).toMatchObject({ completed: 'charge', entered: 'release' });
    expect(m.phase).toBe('step');

    // Relâcher : mini-turbo violet.
    s.drifting = false;
    s.driftLevel = 0;
    s.miniTurboCount = 1;
    s.lastMiniTurboLevel = 3;
    const c4 = run(m, s, DT);
    expect(c4[0]).toMatchObject({ completed: 'release', level: 3 });
    praise(m, s);
    expect(m.step).toBe('pad');

    s.boostPadCount = 1;
    run(m, s, DT);
    praise(m, s);
    expect(m.step).toBe('trick');

    // Saut sans figure → remarque ; figure → enchaîne sur l'atterrissage.
    s.airborne = true;
    run(m, s, 0.2);
    s.airborne = false;
    s.landingCount = 1;
    expect(run(m, s, DT)[0]).toEqual({ note: 'trickMissing' });
    s.airborne = true;
    s.trickStartCount = 1;
    expect(run(m, s, DT)[0]).toMatchObject({ completed: 'trick', entered: 'landing' });

    // Atterrissage raté (réessai sans pénalité), puis réussi.
    s.airborne = false;
    s.trickFailCount = 1;
    expect(run(m, s, DT)[0]).toEqual({ note: 'trickFail' });
    expect(m.step).toBe('landing');
    s.trickStartCount = 2;
    s.landingBoostCount = 1;
    run(m, s, DT);
    praise(m, s);
    expect(m.step).toBe('box');

    s.roulette = true;
    run(m, s, DT);
    praise(m, s);
    expect(m.step).toBe('item');
    s.roulette = false;
    s.hasItem = true;
    run(m, s, 0.5);
    expect(m.step).toBe('item'); // détenir l'objet ne suffit pas
    s.hasItem = false;
    s.itemUses = 1;
    run(m, s, DT);
    praise(m, s);
    expect(m.step).toBe('signature');

    s.signatures = 1;
    run(m, s, DT);
    praise(m, s);
    expect(m.step).toBe('reset');

    s.respawnCount = 1;
    run(m, s, DT);
    praise(m, s);
    expect(m.step).toBe('race');

    // Mini-course : nouvelle course → nouvelle référence (compteurs du kart remis à zéro).
    const fresh = emptySnapshot();
    m.rebase(fresh);
    run(m, fresh, 1);
    expect(m.step).toBe('race');
    fresh.finished = true;
    const end = run(m, fresh, DT);
    expect(end[0]).toMatchObject({ completed: 'race', finished: true });
    expect(m.phase).toBe('done');
    expect(m.step).toBeNull();
    expect(m.count('done')).toBe(TUTORIAL_STEPS.length);
    expect(m.update(DT, fresh)).toBeNull();
  });

  it('« Passer » enchaîne sans félicitation et note l’étape passée', () => {
    const s = emptySnapshot();
    const m = new TutorialMachine(s);
    const c = m.skip(s);
    expect(c).toMatchObject({ completed: 'drive', outcome: 'skipped', entered: 'drift' });
    expect(m.phase).toBe('step');
    for (let i = 1; i < TUTORIAL_STEPS.length - 1; i++) m.skip(s);
    expect(m.step).toBe('race');
    expect(m.skip(s)).toMatchObject({ completed: 'race', finished: true });
    expect(m.count('skipped')).toBe(TUTORIAL_STEPS.length);
    expect(m.skip(s)).toBeNull();
  });

  it('la validation est relative à l’entrée de l’étape (compteurs déjà élevés)', () => {
    const s = emptySnapshot();
    s.boostPadCount = 5;
    s.respawnCount = 2;
    const m = new TutorialMachine(s, TUTORIAL_STEPS.indexOf('pad'));
    run(m, s, 0.5);
    expect(m.step).toBe('pad');
    s.boostPadCount = 6;
    run(m, s, DT);
    expect(m.results.get('pad')).toBe('done');
  });

  it('relâcher un drift sans mini-turbo → remarque, l’étape reste active', () => {
    const s = emptySnapshot();
    s.drifting = true;
    s.driftLevel = 3;
    const m = new TutorialMachine(s, TUTORIAL_STEPS.indexOf('release'));
    s.drifting = false;
    s.driftLevel = 0;
    expect(m.update(DT, s)).toEqual({ note: 'releaseLost' });
    expect(m.step).toBe('release');
  });
});

describe('Tutoriel — textes et touches', () => {
  it('consignes avec les touches réelles (clavier, manette, tactile)', () => {
    const kb = controlLabels('keyboard', SOLO_KEYS, (c) => (c === 'KeyW' ? 'Z' : c === 'KeyA' ? 'Q' : c.replace(/^Key/, '')));
    expect(kb.drift).toBe('<kbd>Space</kbd>');
    expect(STEP_TEXTS.drive.text(kb)).toContain('<kbd>ArrowUp</kbd>');
    const custom = { ...SOLO_KEYS, item: ['KeyF'] };
    expect(STEP_TEXTS.item.text(controlLabels('keyboard', custom, (c) => c.replace(/^Key/, '')))).toContain('<kbd>F</kbd>');
    const pad = controlLabels('gamepad', null, (c) => c);
    expect(STEP_TEXTS.drift.text(pad)).toContain('RB');
    const touch = controlLabels('touch', null, (c) => c, true);
    expect(STEP_TEXTS.signature.text(touch)).toContain('SIGNATURE');
    expect(STEP_TEXTS.drive.text(touch)).toContain('avance tout seul');
    expect(noteText('trickMissing', kb)).toContain('<kbd>Space</kbd>');
    for (const id of TUTORIAL_STEPS) {
      const t = STEP_TEXTS[id];
      expect(t.title.length).toBeGreaterThan(0);
      expect(t.voice.length).toBeLessThanOrEqual(80);
      // consigne courte (sans balises) : une ou deux lignes du bandeau
      expect(t.text(kb).replace(/<[^>]+>/g, '').length).toBeLessThanOrEqual(110);
    }
  });

  it('proposition de 1re visite mémorisée (elysee-kart.tutorial.v1)', () => {
    const store = new Map<string, string>();
    const st = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    expect(shouldPromptTutorial('', false, st)).toBe(true);
    expect(shouldPromptTutorial('', true, st)).toBe(false); // automatisation : pas de proposition
    expect(shouldPromptTutorial('?tutoprompt=1', true, st)).toBe(true);
    setTutorialMark('later', st);
    expect(store.get(TUTORIAL_STORAGE_KEY)).toBe('later');
    expect(getTutorialMark(st)).toBe('later');
    expect(shouldPromptTutorial('?tutoprompt=1', true, st)).toBe(false);
  });
});

describe('Tutoriel — gestes que le jeu fait déjà', () => {
  const touch = controlLabels('touch', SOLO_KEYS, (c) => c, true);

  it('gaz automatique : la consigne ne demande pas d’accélérer et l’étape se valide seule', () => {
    const html = STEP_TEXTS.drive.text(touch);
    expect(html).toContain('avance tout seul');
    expect(html).not.toContain('Accélère');
    expect(stepTitle('drive', touch)).not.toContain('Accélérer');
    expect(stepSpeech('drive', touch)).toBe('tuto.drive.voiceAuto');
    const s = emptySnapshot();
    const m = new TutorialMachine(s);
    m.auto.gas = true;
    s.speed = 15;
    run(m, s, DRIVE_AUTO_TIME + 0.1);
    expect(m.results.get('drive')).toBe('done');
  });

  it('gaz automatique : à l’arrêt (feux, mur), rien n’est validé', () => {
    const s = emptySnapshot();
    const m = new TutorialMachine(s);
    m.auto.gas = true;
    run(m, s, DRIVE_AUTO_TIME + 1);
    expect(m.step).toBe('drive');
  });

  it('drift automatique (relâche à l’orange) : la charge se valide à l’orange', () => {
    const s = emptySnapshot();
    const m = new TutorialMachine(s, TUTORIAL_STEPS.indexOf('charge'));
    m.auto.drift = true;
    s.drifting = true;
    s.driftLevel = 2;
    run(m, s, 0.1);
    expect(m.results.get('charge')).toBe('done');
    const k = controlLabels('touch', SOLO_KEYS, (c) => c, true, undefined, true);
    expect(STEP_TEXTS.charge.text(k)).not.toContain('violet');
    expect(stepSpeech('release', k, true)).toBe('tuto.release.voiceAuto');
  });

  it('bilan : trois tons selon le résultat', () => {
    expect([0, 2, 3, 7, 8, 12].map((n) => summaryLevel(n, 12))).toEqual(['low', 'low', 'mid', 'mid', 'high', 'high']);
  });
});
