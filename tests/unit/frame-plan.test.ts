import { describe, expect, it } from 'vitest';
import { Activity, CALM_FPS, IDLE_FREEZE_S, WATCH_CALM_S, drawEvery, effectiveFps, planFrame, type FramePlan, type LoopState } from '../../src/core/framePlan';

const base: LoopState = { menu: false, paused: false, onlinePaused: false, results: false, watching: false, covered: false, obscured: false, handling: false, idle: 0, awake: false };
const plan = (o: Partial<LoopState>): FramePlan => planFrame({ ...base, ...o }, { fps: 0, demo: true, draw: true, previews: true });

describe('planFrame', () => {
  it('course : cadence du joueur, toujours dessinée, même sans action (autopilote, gaz auto)', () => {
    expect(plan({ idle: 999 })).toMatchObject({ fps: 0, draw: true });
  });
  it('menus : démo à 30 images par seconde, figée après une minute sans action', () => {
    expect(plan({ menu: true })).toMatchObject({ fps: CALM_FPS, demo: true, draw: true, previews: true });
    expect(plan({ menu: true, idle: IDLE_FREEZE_S + 1 })).toMatchObject({ demo: false, draw: false, previews: false });
  });
  it('menus recouverts : figés, redessinés seulement après un changement', () => {
    expect(plan({ menu: true, covered: true })).toMatchObject({ demo: false, draw: false, previews: true });
    expect(plan({ menu: true, covered: true, awake: true })).toMatchObject({ demo: false, draw: true });
  });
  it('pause hors ligne : pas de dessin continu ; en ligne, la course reste visible', () => {
    expect(plan({ paused: true }).draw).toBe(false);
    expect(plan({ paused: true, awake: true }).draw).toBe(true);
    expect(plan({ onlinePaused: true })).toMatchObject({ fps: CALM_FPS, draw: true });
  });
  it('tableau final : 30 images par seconde, puis figé', () => {
    expect(plan({ results: true })).toMatchObject({ fps: CALM_FPS, draw: true });
    expect(plan({ results: true, idle: IDLE_FREEZE_S + 1 }).draw).toBe(false);
  });
  it('téléphone en portrait : rien à dessiner, même après une action', () => {
    expect(plan({ obscured: true, awake: true }).draw).toBe(false);
  });
  it('Atelier et photo : pleine cadence pendant la manipulation seulement', () => {
    expect(plan({ handling: true, idle: 0.5 }).fps).toBe(0);
    expect(plan({ handling: true, idle: 5 }).fps).toBe(CALM_FPS);
  });
  it('spectateur (podium, derniers en ligne) : 30 images par seconde après dix secondes sans action, jamais figé', () => {
    expect(plan({ watching: true, idle: 1 })).toMatchObject({ fps: 0, draw: true });
    expect(plan({ watching: true, idle: WATCH_CALM_S + 1 })).toMatchObject({ fps: CALM_FPS, draw: true });
    expect(plan({ watching: true, idle: 999 }).draw).toBe(true);
  });
  it('hôte à 30 images par seconde : calcule à 60, dessine une fois sur deux, sauf si l’écran ou l’appareil ne suit pas', () => {
    expect(drawEvery(30, true, 16.7, 5)).toBe(2);
    expect(drawEvery(30, false, 16.7, 5)).toBe(1);
    expect(drawEvery(60, true, 16.7, 5)).toBe(1);
    expect(drawEvery(0, true, 16.7, 5)).toBe(1);
    expect(drawEvery(30, true, 22.2, 5)).toBe(1);
    expect(drawEvery(30, true, 16.7, 20)).toBe(1);
  });
  it('la limite la plus basse gagne', () => {
    expect(effectiveFps(60, 0)).toBe(60);
    expect(effectiveFps(60, 30)).toBe(30);
    expect(effectiveFps(0, 30)).toBe(30);
    expect(effectiveFps(0, 0)).toBe(0);
  });
});

describe('Activity', () => {
  it('une action réveille l’image, un survol prouve seulement la présence', () => {
    const h = new Map<string, () => void>();
    let t = 0;
    let wakes = 0;
    const a = new Activity({ addEventListener: (e: string, f: unknown) => void h.set(e, f as () => void) } as unknown as Window, () => t);
    a.onWake = () => wakes++;
    t = 70_000;
    expect(a.idle).toBe(70);
    expect(a.awake).toBe(false);
    h.get('pointermove')!();
    expect(a.idle).toBe(0);
    expect(a.awake).toBe(false);
    h.get('keydown')!();
    expect(a.awake).toBe(true);
    expect(wakes).toBe(1);
    t += 1000;
    expect(a.awake).toBe(false);
  });
});
