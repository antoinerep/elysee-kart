import { describe, expect, it } from 'vitest';
import type { KartInput } from '../../src/core/types';
import { Kart } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';
import { AssistState, blendSteer, type AssistConfig } from '../../src/core/assists';
import {
  COLOR_BLIND_ORDER,
  DRIFT_CHEVRONS,
  DRIFT_PALETTES,
  FAMILY_KEYS,
  FAMILY_PALETTES,
  FAMILY_SHAPES,
  PLAYER_PALETTES,
  defaultA11yPrefs,
  isAssisted,
  minPairDistance,
  parseA11yPrefs,
} from '../../src/ui/a11yPrefs';
import { ringTrack } from './helpers/ringTrack';

function input(p: Partial<KartInput> = {}): KartInput {
  return { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false, useSignature: false, ...p };
}

/** Pilote maladroit : gaz à fond, braquage constant insuffisant dans un virage serré → sortie à l'extérieur. */
function runRing(cfg: AssistConfig, seconds: number, steer: number, R = 25, wall = 6): { offroad: number; wallHits: number; kart: Kart; st: AssistState } {
  const track = ringTrack(R, wall);
  const kart = new Kart(track);
  const st = new AssistState();
  const raw = input({ throttle: 1, steer });
  let offroad = 0;
  const n = Math.round(seconds / T.FIXED_DT);
  for (let i = 0; i < n; i++) {
    const inp = st.apply(raw, kart, cfg, T.FIXED_DT);
    kart.step(T.FIXED_DT, inp);
    if (Math.abs(kart.lateral) > track.roadHalfWidth) offroad++;
  }
  return { offroad: offroad * T.FIXED_DT, wallHits: kart.wallHitCount, kart, st };
}

describe('Accessibilité — aide à la direction', () => {
  it('aide légère : nettement moins de hors-piste dans un virage serré simulé', () => {
    const off = runRing({ steer: 'off', autoDrift: false }, 12, -0.4);
    const light = runRing({ steer: 'light', autoDrift: false }, 12, -0.4);
    const strong = runRing({ steer: 'strong', autoDrift: false }, 12, -0.4);
    expect(off.offroad).toBeGreaterThan(3);
    expect(light.offroad).toBeLessThan(off.offroad * 0.5);
    expect(strong.offroad).toBeLessThanOrEqual(light.offroad + 1e-9);
    expect(light.kart.speed).toBeGreaterThan(T.MAX_SPEED * 0.5);
  });

  it('sans braquage du joueur, l’aide garde le kart sur la route (pas de mur)', () => {
    const none = runRing({ steer: 'off', autoDrift: false }, 8, 0, 40, 8);
    const strong = runRing({ steer: 'strong', autoDrift: false }, 8, 0, 40, 8);
    expect(none.wallHits + none.offroad).toBeGreaterThan(0);
    expect(strong.offroad).toBeLessThan(0.5);
    expect(strong.wallHits).toBe(0);
  });

  it('le joueur garde la priorité : jamais d’inversion d’un braquage franc', () => {
    for (const lvl of ['light', 'strong'] as const) {
      expect(blendSteer(1, -1, lvl)).toBeGreaterThan(0);
      expect(blendSteer(-0.7, 1, lvl)).toBeLessThan(0);
      expect(Math.abs(blendSteer(1, -1, lvl) - 1)).toBeLessThanOrEqual(T.ASSIST_STEER_STRENGTH[lvl] * T.ASSIST_OVERRIDE_SCALE + 1e-9);
    }
    // sous le seuil : correction bornée par l'autorité du niveau
    expect(blendSteer(0, -1, 'light')).toBeCloseTo(-T.ASSIST_STEER_STRENGTH.light);
    expect(blendSteer(0, -1, 'off')).toBe(0);
    // l'autorité réduite ne peut pas inverser un braquage au seuil
    expect(T.ASSIST_STEER_STRENGTH.strong * T.ASSIST_OVERRIDE_SCALE).toBeLessThan(T.ASSIST_OVERRIDE_STEER);
  });

  it('aucune aide → input inchangé (même objet)', () => {
    const track = ringTrack();
    const kart = new Kart(track);
    const st = new AssistState();
    const raw = input({ throttle: 1, steer: 0.3 });
    expect(st.apply(raw, kart, { steer: 'off', autoDrift: false }, T.FIXED_DT)).toBe(raw);
  });
});

describe('Accessibilité — drift automatique', () => {
  it('déclenche le drift dans un virage serré et relâche au niveau orange (pas violet)', () => {
    const levels: number[] = [];
    const track = ringTrack(30, 9);
    const kart = new Kart(track);
    const st = new AssistState();
    const raw = input({ throttle: 1, steer: -0.5 });
    let prevMini = 0;
    for (let i = 0; i < Math.round(15 / T.FIXED_DT); i++) {
      kart.step(T.FIXED_DT, st.apply(raw, kart, { steer: 'light', autoDrift: true }, T.FIXED_DT));
      if (kart.miniTurboCount !== prevMini) {
        prevMini = kart.miniTurboCount;
        levels.push(kart.lastMiniTurboLevel);
      }
    }
    expect(st.autoDrifts).toBeGreaterThan(0);
    expect(levels.length).toBeGreaterThan(0);
    expect(levels).toContain(2);
    expect(Math.max(...levels)).toBeLessThan(3);
  });

  it('pas de drift auto en ligne droite ni sans braquage dans le virage', () => {
    const straight = runRing({ steer: 'off', autoDrift: true }, 5, 0, 400, 12);
    expect(straight.st.autoDrifts).toBe(0);
    expect(straight.kart.miniTurboCount).toBe(0);
  });

  it('appui manuel sur drift : le joueur reprend la main', () => {
    const track = ringTrack(30, 9);
    const kart = new Kart(track);
    const st = new AssistState();
    const out = st.apply(input({ throttle: 1, drift: true }), kart, { steer: 'off', autoDrift: true }, T.FIXED_DT);
    expect(out.drift).toBe(true);
    expect(st.phase).toBe('idle');
  });
});

describe('Accessibilité — palettes daltoniennes', () => {
  it('niveaux de drift, familles d’objets et J1/J2 restent distincts pour chaque daltonisme (ΔE simulé)', () => {
    for (const m of COLOR_BLIND_ORDER) {
      if (m === 'off') continue;
      const drift = DRIFT_PALETTES[m].slice(1);
      const fam = FAMILY_KEYS.map((k) => FAMILY_PALETTES[m][k]);
      expect(minPairDistance(drift, m)).toBeGreaterThan(40);
      expect(minPairDistance(fam, m)).toBeGreaterThan(30);
      expect(minPairDistance(PLAYER_PALETTES[m], m)).toBeGreaterThan(40);
    }
    // La palette par défaut est réellement ambiguë (motive le mode) : bleu/violet en deutéranopie.
    expect(minPairDistance(DRIFT_PALETTES.off.slice(1), 'deuteranopia')).toBeLessThan(minPairDistance(DRIFT_PALETTES.deuteranopia.slice(1), 'deuteranopia'));
  });

  it('indices non colorés : 1/2/3 chevrons, une forme par famille', () => {
    expect(DRIFT_CHEVRONS.slice(1).map((c) => c.length)).toEqual([1, 2, 3]);
    expect(new Set(FAMILY_KEYS.map((k) => FAMILY_SHAPES[k])).size).toBe(FAMILY_KEYS.length);
  });

  it('préférences : défaut, analyse tolérante, marquage « assisté »', () => {
    const d = defaultA11yPrefs();
    expect(isAssisted(0, d)).toBe(false);
    const p = parseA11yPrefs(JSON.stringify({ players: [{ steer: 'strong' }, { autoDrift: true }], colorBlind: 'tritanopia', highContrast: true }));
    expect(p.players[0].steer).toBe('strong');
    expect(p.players[1].autoDrift).toBe(true);
    expect(isAssisted(0, p) && isAssisted(1, p)).toBe(true);
    expect(p.colorBlind).toBe('tritanopia');
    expect(parseA11yPrefs('{oops').colorBlind).toBe('off');
    expect(parseA11yPrefs(JSON.stringify({ colorBlind: 'x', players: [{ steer: 'turbo' }] })).players[0].steer).toBe('off');
  });
});
