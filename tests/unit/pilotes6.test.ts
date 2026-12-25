import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { castOf, CHARACTERS, drawable, pickOpponents } from '../../src/data/characters';
import { buildCharacterKart, DRIVER_SPECS, FACE_SPECS } from '../../src/render/characters';
import { CANOPY_IDS } from '../../src/render/characters/canopies';
import type { KartInput, RacerState } from '../../src/core/types';
import { getHazards } from '../../src/items/hazards';
import { createItemSystem } from '../../src/items/ItemSystem';
import * as I from '../../src/items/itemTuning';
import type { PowerEntity } from '../../src/items/powers/types';
import { resolveKartCollisions } from '../../src/physics/collisions';
import { Kart } from '../../src/physics/Kart';
import { updateSlipstream } from '../../src/physics/slipstream';
import { FIXED_DT as DT, SLIPSTREAM_BOOST_MULT } from '../../src/physics/tuning';
import { effectText } from '../../src/ui/powers';
import { makeContext, makeInput, makeRacer, straightTrack } from './aiHelpers';

/** Lot 6 (docs/pilotes-6.md) : modèles, fiches et pouvoirs. Répliques : voice-quotes.test.ts. */
const LOT6 = ['coluche', 'balladur', 'degaulle', 'chirac', 'giscard', 'mitterrand'];
const get = (id: string) => CHARACTERS.find((c) => c.id === id)!;

describe('lot 6', () => {
  it('onglet (Chirac en Principaux, les autres en Bonus), camps et qualités de la fiche', () => {
    const row = (id: string): unknown[] => {
      const { camp, category, kartShape, stats: s } = get(id);
      return [camp, category, kartShape, s.speed, s.acceleration, s.handling, s.weight];
    };
    expect(LOT6.map(row)).toEqual([
      ['sans-boussole', 'léger', 'standard', 2, 4, 5, 1],
      ['droite', 'lourd', 'haut', 2, 3, 3, 4],
      ['sans-boussole', 'lourd', 'gros', 5, 2, 1, 4],
      ['droite', 'moyen', 'gros', 5, 2, 2, 3],
      ['droite', 'léger', 'long', 3, 2, 5, 2],
      ['gauche', 'lourd', 'standard', 2, 2, 4, 4],
    ]);
    for (const id of LOT6) expect(castOf(get(id)), id).toBe(id === 'chirac' ? 'main' : 'bonus');
  });

  it('tirés au sort comme les autres', () => {
    const seen = new Set<string>();
    for (let s = 0; s < 200; s++) for (const c of pickOpponents('philippe', 7, s)) seen.add(c.id);
    for (const id of LOT6) {
      expect(drawable(get(id)), id).toBe(true);
      expect(seen, id).toContain(id);
    }
  });

  it('visage, tenue, kart et parachute à soi ; de Gaulle le plus grand, long nez à arête et grandes oreilles, sans démesure', () => {
    for (const id of LOT6) {
      expect(CANOPY_IDS, id).toContain(id);
      expect(FACE_SPECS[id], id).toBeDefined();
    }
    const top = (id: string): number => new THREE.Box3().setFromObject(buildCharacterKart(get(id)).head).max.y;
    const bare = CHARACTERS.filter((c) => !DRIVER_SPECS[c.id].hat && c.id !== 'degaulle').map((c) => top(c.id));
    expect(top('degaulle')).toBeGreaterThan(Math.max(...bare) - 0.02);
    const others = Object.entries(FACE_SPECS).filter(([id]) => id !== 'degaulle').map(([, f]) => f);
    // Trait public reconnaissable (demande de la finition) : plus grand que les autres, mais borné.
    for (const k of ['w', 'l', 'p'] as const) {
      expect(FACE_SPECS.degaulle.nose[k]).toBeGreaterThan(Math.max(...others.map((f) => f.nose[k])));
      expect(FACE_SPECS.degaulle.nose[k]).toBeLessThanOrEqual(1.8);
    }
    expect(FACE_SPECS.degaulle.ears).toBeGreaterThan(Math.max(...others.map((f) => f.ears)));
    expect(FACE_SPECS.degaulle.ears).toBeLessThanOrEqual(1.5);
    expect(DRIVER_SPECS.mitterrand).toMatchObject({ hat: 'fedora', collar: 'scarf' });
    expect(DRIVER_SPECS.coluche).toMatchObject({ collar: 'bib', sash: true, glasses: 'roundThin' });
  });
});

/** Vrais karts sur une ligne droite : [côté droit (m), avance (m), vitesse (m/s)]. Le kart 0 a le pouvoir `sig`. */
function world(sig: string, at: [number, number, number][]) {
  const track = straightTrack();
  const karts = at.map(([side, z, v]) => {
    const k = new Kart(track, { stats: { speed: 3, acceleration: 3, handling: 3, weight: 3 }, difficulty: '100cc' });
    k.position.set(-side, 0, 500 + z);
    k.prevPosition.copy(k.position);
    k.yaw = k.prevYaw = 0;
    k.velocity.set(0, 0, v);
    k.speed = v;
    return k;
  });
  const racers: RacerState[] = karts.map((k, i) => makeRacer(i, k, i === 0 ? sig : 'attal'));
  const ctx = makeContext(track, racers);
  ctx.raceTime = 60;
  const sys = createItemSystem(ctx, { seed: 1 });
  const inputs: KartInput[] = at.map(([, , v]) => ({ ...makeInput(), throttle: v > 0 ? 1 : 0 }));
  const progress = (): void => racers.forEach((r, i) => (r.progress = karts[i].position.z));
  progress();
  const step = (seconds: number, each?: () => void): void => {
    for (let n = Math.round(seconds / DT); n > 0; n--) {
      karts.forEach((k, i) => k.step(DT, inputs[i]));
      resolveKartCollisions(karts);
      updateSlipstream(karts, DT, track.length);
      progress();
      sys.update(DT, ctx);
      ctx.raceTime += DT;
      each?.();
    }
  };
  const fire = (): void => {
    racers[0].signatureCharge = 1;
    racers[0].input.useSignature = true;
    sys.update(DT, ctx);
    racers[0].input.useSignature = false;
  };
  const entities = (): PowerEntity[] => (getHazards(track)!.powers as PowerEntity[]).filter((e) => e.active);
  const hits = () => ctx.events.filter((e) => e.type === 'hit');
  return { track, karts, racers, ctx, sys, inputs, step, fire, entities, hits };
}

/** Le même monde chez un invité, qui a reçu l'événement de l'hôte. */
function guestOf(host: ReturnType<typeof world>, sig: string, at: [number, number, number][]): ReturnType<typeof world> {
  const g = world(sig, at);
  g.sys.applyRemote!(JSON.parse(JSON.stringify(host.ctx.events.find((e) => e.type === 'signature')!)), 0.05);
  return g;
}

describe('Fou rire (Coluche)', () => {
  const AT: [number, number, number][] = [[0, 0, 24], [3, 12, 24], [-3, -12, 24], [0, 20, 24]];
  it('moins de 15 m, devant et derrière : drift coupé sans mini-turbo, interdit 3 s, puis de nouveau possible', () => {
    const w = world('coluche', AT);
    Object.assign(w.inputs[1], { drift: true, steer: 0.6 });
    w.step(1);
    // Remis en ligne : le drift l'a fait tourner.
    w.karts[1].position.set(-3, 0, w.karts[0].position.z + 12);
    expect(w.karts[1].drifting).toBe(true);
    w.fire();
    expect(w.hits().map((e) => e.targetId)).toEqual([1, 2]);
    expect(effectText(w.hits()[0].effect!)).toBe('plus de drift pendant 3 s');
    w.inputs[1].steer = 0;
    let drifted = 0;
    w.step(2.9, () => (drifted += w.karts[1].drifting || w.karts[1].airborne ? 1 : 0));
    expect(drifted).toBeLessThanOrEqual(1);
    expect(w.karts[1].miniTurboCount).toBe(0);
    w.inputs[1].steer = 0.6;
    w.step(1);
    expect(w.karts[1].drifting).toBe(true);
    expect(w.karts[0].boostTime).toBe(0);
  });

  it('bouclier : rien ; personne à portée : boost', () => {
    const w = world('coluche', [[0, 0, 24], [3, 8, 24]]);
    w.racers[1].shieldTime = 5;
    w.fire();
    w.step(DT);
    expect(w.karts[1].driftBanned).toBe(false);
    const alone = world('coluche', [[0, 0, 24], [0, 40, 24]]);
    alone.fire();
    expect(alone.karts[0].boostMult).toBeCloseTo(I.SIG_RIRE_FALLBACK_MULT);
  });

  it('chez un invité : son propre drift est retenu', () => {
    const w = world('coluche', AT);
    w.fire();
    const g = guestOf(w, 'coluche', AT);
    g.step(DT * 2);
    expect(g.karts.map((k) => k.driftBanned)).toEqual([false, true, true, false]);
    expect(g.hits()).toHaveLength(0);
  });
});

describe('Arrêtez-vous ! (Balladur)', () => {
  const AT: [number, number, number][] = [[0, 0, 20], [3, 30, 25], [-3, -10, 25], [0, 80, 25]];
  it('devant, à 60 m au plus : pas plus vite que lui pendant 2 s, boost compris ; ni derrière, ni plus loin', () => {
    const w = world('balladur', AT);
    w.inputs[0].throttle = 0.4;
    w.karts[1].applyBoost(3, 1.35);
    w.fire();
    expect(w.hits().map((e) => e.targetId)).toEqual([1]);
    w.step(1.2);
    expect(w.karts[1].speed).toBeLessThanOrEqual(w.karts[0].speed + 0.6);
    expect(w.karts[2].speed).toBeGreaterThan(w.karts[0].speed + 2);
    expect(w.karts[3].speed).toBeGreaterThan(w.karts[0].speed + 2);
    w.step(1.5);
    expect(w.karts[1].speed).toBeGreaterThan(w.karts[0].speed + 2);
  });

  it('lanceur à l’arrêt : jamais sous 0,6 fois la vitesse max ; personne devant : boost', () => {
    const w = world('balladur', [[0, 0, 0], [3, 20, 25]]);
    w.fire();
    w.step(1.8);
    expect(w.karts[1].speed).toBeCloseTo(w.karts[1].vmax * I.SIG_ARRET_FLOOR, 0);
    const first = world('balladur', [[0, 0, 20], [3, -20, 20]]);
    first.fire();
    expect(first.karts[0].boostMult).toBeCloseTo(I.SIG_ARRET_FALLBACK_MULT);
  });

  it('chez un invité : même plafond ; douze karts, onze visés', () => {
    const w = world('balladur', AT);
    w.fire();
    const g = guestOf(w, 'balladur', AT);
    g.inputs[0].throttle = 0.4;
    g.step(1.2);
    expect(g.karts[1].speed).toBeLessThanOrEqual(g.karts[0].speed + 0.6);
    const many: [number, number, number][] = Array.from({ length: 12 }, (_, i) => [i % 2 ? 3 : -3, i * 4.5, 22]);
    const h = world('balladur', many);
    h.fire();
    expect(h.hits()).toHaveLength(11);
    const g12 = guestOf(h, 'balladur', many);
    expect(g12.entities().filter((e) => e.targetId >= 0)).toHaveLength(11);
  });
});

describe('Prendre de la hauteur (de Gaulle)', () => {
  it('2 s : soulevé, ni choc, ni tir ; le kart n’est pas translucide ; puis tout redevient normal', () => {
    const w = world('degaulle', [[0, 0, 26], [0.4, 7, 12], [0, -25, 26]]);
    w.fire();
    w.racers[2].item = 'sondageExpress';
    w.racers[2].input.useItem = true;
    let top = 0;
    w.step(1.7, () => (top = Math.max(top, getHazards(w.track)!.lift![0])));
    expect(top).toBeCloseTo(I.SIG_HAUTEUR_LIFT, 1);
    expect(getHazards(w.track)!.ghost![0]).toBe(0);
    expect(w.karts[0].bumpCount + w.karts[1].bumpCount).toBe(0);
    expect(w.karts[0].position.z).toBeGreaterThan(w.karts[1].position.z);
    expect(w.hits().filter((e) => e.targetId === 0)).toHaveLength(0);
    expect(w.karts[0].hitCount).toBe(0);
    w.step(0.5);
    expect(getHazards(w.track)!.lift![0]).toBe(0);
    expect(w.karts[0].aloft).toBe(false);
    expect(w.karts[0].glideFlight).toBe(false);
  });

  it('chez un invité : il se voit monter, et passe aussi au-dessus des autres', () => {
    const at: [number, number, number][] = [[0, 0, 26], [0.4, 7, 12]];
    const w = world('degaulle', at);
    w.fire();
    const g = guestOf(w, 'degaulle', at);
    g.step(0.8);
    expect(getHazards(g.track)!.lift![0]).toBeGreaterThan(2);
    expect(g.karts[0].bumpCount).toBe(0);
  });
});

describe('Poignées de main (Chirac)', () => {
  it('un boost par kart doublé, une fois chacun, trois au plus', () => {
    const w = world('chirac', [[0, 0, 26], [3, 6, 10], [-3, 14, 10], [4, 22, 10], [-4, 30, 10]]);
    w.inputs.slice(1).forEach((i) => (i.throttle = 0));
    w.fire();
    let boosts = 0;
    let was = w.karts[0].boostTime;
    w.step(4, () => {
      if (w.karts[0].boostTime > was + 0.02) boosts++;
      was = w.karts[0].boostTime;
    });
    expect(w.racers.slice(1).every((r) => r.progress < w.racers[0].progress)).toBe(true);
    expect(boosts).toBeLessThanOrEqual(I.SIG_POIGNEES_MAX);
    expect(boosts).toBeGreaterThanOrEqual(2);
    expect(w.entities()[0].b).toBe(3);
  });

  it('personne à doubler : l’élan d’entrée seulement ; chez un invité, les mains sans le boost (il vient de l’hôte)', () => {
    const w = world('chirac', [[0, 0, 26], [3, -6, 20]]);
    w.fire();
    w.step(1);
    expect(w.karts[0].boosting).toBe(false);
    expect(w.entities()[0].b).toBe(0);
    const at: [number, number, number][] = [[0, 0, 26], [3, 6, 0]];
    const h = world('chirac', at);
    h.fire();
    const g = guestOf(h, 'chirac', at);
    g.step(1);
    expect(g.entities()[0].b).toBe(1);
    expect(g.karts[0].boosting).toBe(false);
  });
});

describe('L’Accordéon (Giscard)', () => {
  const run = (power: boolean): number => {
    const w = world('giscard', [[0, 0, 24], [0, 25, 24]]);
    if (power) w.fire();
    w.step(4);
    return w.karts[0].slipstreamBoostCount;
  };
  it('aspiré à 25 m, là où une aspiration normale ne prend pas ; l’autre n’en profite pas', () => {
    expect(run(false)).toBe(0);
    expect(run(true)).toBeGreaterThanOrEqual(1);
    const w = world('giscard', [[0, 25, 24], [0, 0, 24]]);
    w.fire();
    w.step(3);
    expect(w.karts[1].slipstreamBoostCount).toBe(0);
    expect(w.karts[0].draftWide).toBe(true);
    w.step(I.SIG_ACCORDEON_TIME);
    expect(w.karts[0].draftWide).toBe(false);
    expect(SLIPSTREAM_BOOST_MULT).toBe(1.15); // le mini-boost lui-même ne change pas
  });
});

describe('La Force tranquille (Mitterrand)', () => {
  it('la vitesse monte pendant 8 s, puis revient ; un coup reçu y met fin', () => {
    const w = world('mitterrand', [[0, 0, 24], [5, 200, 24]]);
    w.step(3);
    const v0 = w.karts[0].speed;
    w.fire();
    w.step(3);
    const v1 = w.karts[0].speed;
    w.step(4.5);
    const v2 = w.karts[0].speed;
    expect(v1).toBeGreaterThan(v0);
    expect(v2).toBeGreaterThan(v1 + 1);
    expect(v2).toBeLessThan(w.karts[0].vmax * I.SIG_FORCE_MULT);
    expect(w.karts[0].boosting).toBe(false);
    w.step(2.5);
    expect(w.karts[0].speed).toBeLessThan(w.karts[0].vmax * 1.02);
    const h = world('mitterrand', [[0, 0, 24], [5, 200, 24]]);
    h.fire();
    h.step(5);
    h.karts[0].applySlow(0.5, 0.6);
    h.step(DT * 2);
    expect(h.entities()).toHaveLength(0);
    h.step(3);
    expect(h.karts[0].speed).toBeLessThanOrEqual(h.karts[0].vmax * 1.001);
  });

  it('chez un invité : même vitesse au même âge', () => {
    const at: [number, number, number][] = [[0, 0, 24], [5, 200, 24]];
    const w = world('mitterrand', at);
    w.fire();
    const g = guestOf(w, 'mitterrand', at);
    w.step(5);
    g.step(5);
    expect(g.karts[0].speed).toBeCloseTo(w.karts[0].speed, 0);
  });
});
