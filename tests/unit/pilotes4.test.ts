/** Six pouvoirs du lot 4 (docs/pilotes-4.md) : Transhumance, Tournée du facteur, Tous ensemble, Décomplexé, La Mutation, Tenir bon. */
import { describe, expect, it } from 'vitest';
import type { KartInput, RacerState } from '../../src/core/types';
import { getCharacter } from '../../src/data/characters';
import { createItemSystem } from '../../src/items/ItemSystem';
import { flockLateral } from '../../src/items/powers/bove';
import * as I from '../../src/items/itemTuning';
import { Kart, deriveKartParams } from '../../src/physics/Kart';
import { FIXED_DT as DT, KART_RADIUS } from '../../src/physics/tuning';
import { makeContext, makeInput, makeRacer, straightTrack } from './aiHelpers';

/** Vrais karts sur une ligne droite : [côté droit (m), avance (m), vitesse (m/s), pilote]. Le kart 0 a le pouvoir. */
function world(at: [number, number, number, string][]) {
  const track = straightTrack();
  const karts = at.map(([side, z, v, id]) => {
    const k = new Kart(track, { stats: getCharacter(id).stats, difficulty: '100cc' });
    k.position.set(-side, 0, 500 + z);
    k.prevPosition.copy(k.position);
    k.yaw = k.prevYaw = 0;
    k.velocity.set(0, 0, v);
    k.speed = v;
    return k;
  });
  const racers: RacerState[] = karts.map((k, i) => ({ ...makeRacer(i, k, at[i][3]), character: getCharacter(at[i][3]) }));
  const ctx = makeContext(track, racers);
  ctx.raceTime = 60;
  const sys = createItemSystem(ctx, { seed: 1 });
  const inputs: KartInput[] = at.map(([, , v]) => ({ ...makeInput(), throttle: v > 0 ? 1 : 0 }));
  const rank = (): void => {
    racers.forEach((r, i) => (r.progress = karts[i].position.z));
    [...racers].sort((a, b) => b.progress - a.progress).forEach((r, i) => (r.rank = i + 1));
  };
  rank();
  const step = (seconds: number, each?: () => void): void => {
    for (let n = Math.round(seconds / DT); n > 0; n--) {
      karts.forEach((k, i) => k.step(DT, inputs[i]));
      rank();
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
  const hits = (id: number) => ctx.events.filter((e) => e.type === 'hit' && e.targetId === id);
  return { karts, racers, ctx, sys, inputs, step, fire, hits };
}

describe('Transhumance (Bové)', () => {
  it('le troupeau reste sur la route et laisse toujours un passage plus large que deux karts', () => {
    for (const half of [8, 8.5, 9])
      for (const side of [0, 1])
        for (let t = 0; t <= I.SIG_TROUPEAU_LIFE; t += 0.05) {
          const lat = flockLateral(side, t, half);
          expect(Math.abs(lat) + I.SIG_TROUPEAU_HALF).toBeLessThanOrEqual(half + 1e-9);
          expect(half + Math.abs(lat) - I.SIG_TROUPEAU_HALF).toBeGreaterThan(4 * KART_RADIUS);
        }
  });

  it('ralentit une seule fois chacun, Bové compris ; personne ne culbute', () => {
    const w = world([[0, 0, 0, 'bove'], [0, 25, 0, 'attal']]);
    w.fire();
    w.karts[0].position.z = w.karts[0].prevPosition.z = 526;
    let slowest = 1;
    let spin = 0;
    w.step(I.SIG_TROUPEAU_LIFE + 0.5, () => {
      for (const k of w.karts) {
        if (k.slowTime > 0) slowest = Math.min(slowest, k.slowMult);
        spin += k.spinoutTime + k.slipTime;
      }
    });
    expect([w.hits(0).length, w.hits(1).length]).toEqual([1, 1]);
    expect(slowest).toBeCloseTo(I.SIG_TROUPEAU_SPEED_MULT, 5);
    expect(spin).toBe(0);
  });
});

describe('Tournée du facteur (Besancenot)', () => {
  it('livre un objet utilisable tout de suite, jamais Censure, Fusée ni Immunité', () => {
    const seen = new Set<string>();
    for (let n = 0; n < 60; n++) {
      const w = world([[0, 0, 20, 'besancenot'], ...Array.from({ length: 7 }, (_, i) => [2, 10 + 8 * i, 20, 'attal'] as [number, number, number, string])]);
      for (let k = 0; k < n; k++) w.sys.update(0, w.ctx);
      w.sys = createItemSystem(w.ctx, { seed: n + 1 });
      w.racers[0].signatureCharge = 1;
      w.racers[0].input.useSignature = true;
      w.sys.update(DT, w.ctx);
      expect(w.racers[0].item).not.toBeNull();
      seen.add(w.racers[0].item!);
    }
    expect(seen.size).toBeGreaterThan(2);
    for (const id of ['censure', 'fusee', 'immunite', 'etoile']) expect([...seen]).not.toContain(id);
  });

  it('emplacement pris : l’objet reste, petit boost à la place', () => {
    const w = world([[0, 0, 20, 'besancenot'], [0, 20, 20, 'attal']]);
    w.racers[0].item = 'bouclier';
    w.fire();
    expect(w.racers[0].item).toBe('bouclier');
    expect(w.karts[0].boostMult).toBeCloseTo(I.SIG_TOURNEE_BOOST_MULT, 5);
  });
});

describe('Tous ensemble (Laguiller)', () => {
  it('tire vers le kart de devant sans le freiner, et lâche au contact', () => {
    const w = world([[0, 0, 24, 'laguiller'], [2.5, 14, 24, 'laguiller']]);
    const alone = world([[0, 0, 24, 'attal'], [2.5, 14, 24, 'laguiller']]);
    w.fire();
    w.step(1);
    alone.step(1);
    expect(w.karts[0].boostMult).toBeCloseTo(I.SIG_ENSEMBLE_MULT, 5);
    expect(w.karts[1].position.z).toBeCloseTo(alone.karts[1].position.z, 3);
    expect(w.hits(1)).toHaveLength(0);
    // Au contact, il ne reste que la fin du dernier à-coup.
    let close = 0;
    w.step(2.5, () => {
      if (w.karts[1].position.z - w.karts[0].position.z < I.SIG_ENSEMBLE_CONTACT) close += DT;
      if (close > I.SIG_ENSEMBLE_HOLD + 2 * DT) expect(w.karts[0].boostTime).toBe(0);
    });
    expect(w.karts[0].boostTime).toBe(0);
  });

  it('personne devant à 40 m : simple boost', () => {
    const w = world([[0, 0, 24, 'laguiller'], [0, 55, 24, 'attal'], [0, -10, 24, 'attal']]);
    w.fire();
    expect(w.karts[0].boostMult).toBeCloseTo(I.SIG_ENSEMBLE_FALLBACK_MULT, 5);
    w.step(I.SIG_ENSEMBLE_FALLBACK_TIME + 0.1);
    expect(w.karts[0].boostTime).toBe(0);
  });
});

describe('Décomplexé (Copé)', () => {
  it('la jauge de drift monte deux fois plus vite, 5 s seulement', () => {
    const charge = (power: boolean, wait: number): number => {
      const w = world([[-6, 0, 24, 'cope']]);
      if (power) w.fire();
      w.step(wait);
      Object.assign(w.inputs[0], { drift: true, steer: 1 });
      w.step(0.45);
      expect(w.karts[0].drifting).toBe(true);
      return w.karts[0].driftCharge;
    };
    expect(charge(true, 0) / charge(false, 0)).toBeCloseTo(I.SIG_DECOMPLEXE_CHARGE_MULT, 1);
    expect(charge(true, I.SIG_DECOMPLEXE_TIME + 0.1) / charge(false, I.SIG_DECOMPLEXE_TIME + 0.1)).toBeCloseTo(1, 1);
  });
});

describe('La Mutation (Hue)', () => {
  const vmax = (id: string): number => deriveKartParams(getCharacter(id).stats, '100cc').vmax;

  it('prend les qualités du kart classé juste devant, puis retrouve les siennes', () => {
    const w = world([[0, 0, 24, 'hue'], [3, 12, 24, 'hollande'], [-3, 40, 24, 'attal']]);
    w.fire();
    w.step(0.1);
    expect(w.karts[0].vmax).toBeCloseTo(vmax('hollande'), 5);
    expect(w.karts[1].vmax).toBeCloseTo(vmax('hollande'), 5);
    w.step(I.SIG_MUTATION_TIME);
    expect(w.karts[0].vmax).toBeCloseTo(vmax('hue'), 5);
  });

  it('en tête, copie le deuxième ; au relais, le nouveau pilote garde ses qualités', () => {
    const w = world([[0, 0, 24, 'hue'], [0, -12, 24, 'lepen']]);
    w.fire();
    w.step(0.1);
    expect(w.karts[0].vmax).toBeCloseTo(vmax('lepen'), 5);
    const next = getCharacter('attal');
    w.racers[0].character = next;
    w.karts[0].setStats(next.stats, deriveKartParams(next.stats, '100cc'));
    w.step(I.SIG_MUTATION_TIME + 0.5);
    expect(w.karts[0].vmax).toBeCloseTo(vmax('attal'), 5);
  });
});

describe('Tenir bon (Taubira)', () => {
  it('coups trois fois plus courts pendant 6 s, puis normaux ; la Censure reste entière', () => {
    const w = world([[0, 0, 24, 'taubira'], [0, -20, 24, 'attal']]);
    const k = w.karts[0];
    const spin = (): number => {
      k.spinoutTime = 0;
      (k as unknown as { invulnTime: number }).invulnTime = 0;
      k.applySpinout(0.9, 1);
      const t = k.spinoutTime;
      k.spinoutTime = 0;
      return t;
    };
    const slow = (full: boolean): number => {
      k.slowTime = 0;
      k.applySlow(2, 0.6, { full });
      return k.slowTime;
    };
    const [spin0, slow0, full0] = [spin(), slow(false), slow(true)];
    expect(spin0).toBeGreaterThan(0.5);
    k.slowTime = 0;
    w.fire();
    expect(k.boostMult).toBeCloseTo(I.SIG_TENIR_BOOST_MULT, 5);
    expect(slow(false) / slow0).toBeCloseTo(I.SIG_TENIR_HIT_MULT, 5);
    expect(slow(true)).toBeCloseTo(full0, 5);
    expect(spin() / spin0).toBeCloseTo(I.SIG_TENIR_HIT_MULT, 2);
    w.step(I.SIG_TENIR_TIME + 0.1);
    expect(slow(false)).toBeCloseTo(slow0, 5);
  });
});
