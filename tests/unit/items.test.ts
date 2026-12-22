import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import type { ItemKind, RacerState } from '../../src/core/types';
import { createItemSystem, douaneLength } from '../../src/items/ItemSystem';
import { getHazards } from '../../src/items/hazards';
import { itemWeights, rollItem } from '../../src/items/roulette';
import * as I from '../../src/items/itemTuning';
import { FIXED_DT } from '../../src/physics/tuning';
import { FakeKart, makeContext, makeRacer, straightTrack } from './aiHelpers';

const DT = FIXED_DT;

function setup(n: number, chars: string[] = []) {
  const track = straightTrack();
  const karts: FakeKart[] = [];
  const racers: RacerState[] = [];
  for (let i = 0; i < n; i++) {
    const k = new FakeKart().place(0, 100 + i * 10, 0, 0);
    karts.push(k);
    racers.push(makeRacer(i, k, chars[i] ?? 'attal'));
  }
  const ctx = makeContext(track, racers, '100cc');
  ctx.raceTime = 60;
  const sys = createItemSystem(ctx, { seed: 42 });
  return { track, karts, racers, ctx, sys };
}

function run(sys: ReturnType<typeof createItemSystem>, ctx: ReturnType<typeof makeContext>, karts: FakeKart[], seconds: number) {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    for (const k of karts) k.step(DT);
    sys.update(DT, ctx);
    ctx.raceTime += DT;
  }
}

describe('Objets — roulette pondérée par rang (§5)', () => {
  it('chaque tranche totalise 100 %', () => {
    for (const row of I.ITEM_WEIGHTS_BY_RANK) expect(row.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('Motion de Censure : jamais pour le 1er, jamais avant 30 s, une seule à la fois', () => {
    const w: number[] = [];
    const censure = I.ITEM_ORDER.indexOf('censure');
    itemWeights(1, 100, false, w);
    expect(w[censure]).toBe(0);
    itemWeights(8, 29.9, false, w);
    expect(w[censure]).toBe(0);
    itemWeights(8, 30, false, w);
    expect(w[censure]).toBe(I.ITEM_WEIGHTS_BY_RANK[7][censure]);
    itemWeights(8, 100, true, w);
    expect(w[censure]).toBe(0);
    for (let i = 0; i < 5000; i++) expect(rollItem(7, 10, false, Math.random())).not.toBe('censure');
  });

  it('distribution empirique conforme au tableau (rang 8, 60 s, à 5 s du leader) et rien d’interdit au 1er', () => {
    const counts: Record<string, number> = {};
    const N = 40000;
    let x = 1;
    for (let i = 0; i < N; i++) {
      x = (x * 16807) % 2147483647;
      const k = rollItem(8, 60, false, x / 2147483647, 5);
      counts[k] = (counts[k] ?? 0) + 1;
    }
    const row = I.ITEM_WEIGHTS_BY_RANK[7];
    I.ITEM_ORDER.forEach((k, i) => expect(Math.abs((counts[k] ?? 0) / N - row[i] / 100)).toBeLessThan(0.015));
    for (let i = 0; i < 3000; i++) {
      const k = rollItem(1, 100, false, i / 3000);
      expect(I.STRONG_ITEMS).not.toContain(k);
    }
  });
});

describe('Objets — boîtes et roulette', () => {
  it('ramassage → roulette 1.2 s → objet + événement itemGet ; la boîte réapparaît après 2 s', () => {
    const { track, karts, racers, ctx, sys } = setup(1);
    track.itemBoxes!.push(new Vector3(0, 1, 100));
    const sys2 = createItemSystem(ctx, { seed: 1 });
    void sys;
    sys2.update(DT, ctx);
    expect(racers[0].rouletteTime).toBeGreaterThan(1.1);
    expect(racers[0].item).toBeNull();
    run(sys2, ctx, karts, 1.25);
    expect(racers[0].item).not.toBeNull();
    expect(ctx.events.some((e) => e.type === 'itemGet' && e.racerId === 0)).toBe(true);
    // Main pleine : la boîte réapparue se brise mais ne redonne rien.
    const held = racers[0].item;
    run(sys2, ctx, karts, 1.0);
    expect(racers[0].item).toBe(held);
    expect(racers[0].rouletteTime).toBe(0);
  });
});

describe('Objets — effets', () => {
  it('Sondage Express : touche la cible devant (culbute 1.2 s, ×0.2)', () => {
    const { karts, racers, ctx, sys } = setup(2);
    racers[0].item = 'sondageExpress';
    racers[0].input.useItem = true;
    run(sys, ctx, karts, 1.0);
    expect(racers[0].item).toBeNull();
    expect(karts[1].log).toContain('spinout:1.20:0.2');
    expect(ctx.events.some((e) => e.type === 'hit' && e.racerId === 0 && e.targetId === 1)).toBe(true);
    expect(karts[0].log.filter((l) => l.startsWith('spinout'))).toHaveLength(0);
  });

  it('Sondage Express : rebondit sur les murs (au plus 3 fois) et disparaît', () => {
    const { karts, racers, ctx, sys } = setup(1);
    karts[0].yaw = Math.PI / 2 - 0.2; // presque perpendiculaire à la piste
    racers[0].item = 'sondageExpress';
    racers[0].input.useItem = true;
    run(sys, ctx, karts, 0.05);
    racers[0].input.useItem = false;
    run(sys, ctx, karts, 7);
    // le projectile ne s'est pas échappé et a expiré
    expect(ctx.events.filter((e) => e.type === 'hit')).toHaveLength(0);
  });

  it('Bouclier Européen : absorbe un coup puis disparaît', () => {
    const { karts, racers, ctx, sys } = setup(2);
    racers[1].item = 'bouclier';
    racers[1].input.useItem = true;
    sys.update(DT, ctx);
    expect(racers[1].shieldTime).toBeCloseTo(I.SHIELD_TIME, 1);
    racers[0].item = 'sondageExpress';
    racers[0].input.useItem = true;
    run(sys, ctx, karts, 1.0);
    expect(karts[1].log.some((l) => l.startsWith('spinout'))).toBe(false);
    expect(racers[1].shieldTime).toBe(0);
    expect(ctx.events.some((e) => e.type === 'shieldBlock' && e.racerId === 1)).toBe(true);
  });

  it('Bouclier : expire après 8 s', () => {
    const { karts, racers, ctx, sys } = setup(1);
    racers[0].item = 'bouclier';
    racers[0].input.useItem = true;
    run(sys, ctx, karts, 8.1);
    expect(racers[0].shieldTime).toBe(0);
  });

  it('Tract Glissant : posé derrière par défaut, le suiveur glisse (0.8 s, ×0.5)', () => {
    const { karts, racers, ctx, sys } = setup(2);
    // 0 devant (z=110), 1 derrière à z=100 qui avance
    karts[0].place(0, 110, 0, 0);
    karts[1].place(0, 95, 0, 10);
    racers[0].item = 'tract';
    racers[0].input.useItem = true;
    run(sys, ctx, karts, 2);
    expect(karts[1].log).toContain('slip:0.80:0.5');
    expect(karts[0].log).toHaveLength(0);
  });

  it('Tract Glissant : lancé 15 m devant si saut/drift tenu hors drift', () => {
    const { karts, racers, ctx, sys } = setup(2);
    karts[0].place(0, 100, 0, 0);
    karts[1].place(0, 115, 0, 0);
    racers[0].item = 'tract';
    racers[0].input.useItem = true;
    racers[0].input.drift = true;
    run(sys, ctx, karts, 0.5);
    expect(karts[1].log).toContain('slip:0.80:0.5');
  });

  it('Coalition Boost : 1.2 s + 0.2 s par kart à < 15 m', () => {
    const { karts, racers, ctx, sys } = setup(4);
    karts[2].place(4, 108, 0, 0); // à < 15 m ; karts[3] (z=130) est trop loin
    racers[0].item = 'coalition';
    racers[0].input.useItem = true;
    sys.update(DT, ctx);
    expect(karts[0].log).toContain('boost:1.60:1.35');
  });

  it('Motion de Censure : vole vers le 1er, ignore le bouclier, esquivable en boost', () => {
    const { karts, racers, ctx, sys } = setup(3);
    // classement : 2 est 1er (devant), 1 est 2e, 0 est 3e
    racers[2].rank = 1;
    racers[1].rank = 2;
    racers[0].rank = 3;
    karts[2].place(0, 300, 0, 0);
    karts[1].place(3, 302, 0, 0);
    karts[1].boosting = true;
    racers[2].shieldTime = 8;
    racers[0].item = 'censure';
    racers[0].input.useItem = true;
    run(sys, ctx, karts, 8);
    expect(karts[2].log).toContain('slow:1.50:0.5');
    expect(karts[1].log.some((l) => l.startsWith('slow'))).toBe(false);
    expect(karts[0].log.some((l) => l.startsWith('slow'))).toBe(false);
  });

  it('Sondage-Téléguidé : vise le kart juste devant au classement', () => {
    const { karts, racers, ctx, sys } = setup(3);
    racers[0].rank = 3;
    racers[1].rank = 1;
    racers[2].rank = 2;
    karts[1].place(-4, 140, 0, 0);
    karts[2].place(5, 160, 0, 0);
    racers[0].item = 'sondageGuide';
    racers[0].input.useItem = true;
    run(sys, ctx, karts, 3);
    expect(karts[2].log).toContain('spinout:1.20:0.2');
    expect(karts[1].log).toHaveLength(0);
  });
});

describe('Objets — signatures', () => {
  it('signature consommée sur front montant : jauge à 0, durée active, événement', () => {
    const { karts, racers, ctx, sys } = setup(1, ['attal']);
    racers[0].signatureCharge = 1;
    racers[0].input.useSignature = true;
    sys.update(DT, ctx);
    expect(racers[0].signatureCharge).toBe(0);
    expect(racers[0].signatureActiveTime).toBeGreaterThan(0.7);
    expect(karts[0].log).toEqual(['boost:0.80:1.45']);
    expect(ctx.events.filter((e) => e.type === 'signature')).toHaveLength(1);
    // Bouton maintenu + jauge rechargée : pas de second déclenchement sans relâcher.
    racers[0].signatureCharge = 1;
    run(sys, ctx, karts, 1);
    expect(karts[0].log).toHaveLength(1);
    racers[0].input.useSignature = false;
    sys.update(DT, ctx);
    racers[0].input.useSignature = true;
    sys.update(DT, ctx);
    expect(karts[0].log).toHaveLength(2);
  });

  it('jauge incomplète : rien ne se passe', () => {
    const { karts, racers, ctx, sys } = setup(1, ['attal']);
    racers[0].signatureCharge = 0.99;
    racers[0].input.useSignature = true;
    sys.update(DT, ctx);
    expect(karts[0].log).toHaveLength(0);
    expect(racers[0].signatureCharge).toBe(0.99);
  });

  it('Raute (Merkel) : renvoie le projectile à son lanceur', () => {
    const { karts, racers, ctx, sys } = setup(2, ['attal', 'merkel']);
    racers[1].signatureCharge = 1;
    racers[1].input.useSignature = true;
    sys.update(DT, ctx);
    racers[0].item = 'sondageExpress';
    racers[0].input.useItem = true;
    run(sys, ctx, karts, 2);
    expect(karts[1].log.some((l) => l.startsWith('spinout'))).toBe(false);
    expect(karts[0].log).toContain('spinout:1.20:0.2');
  });

  it('Sifflet (Retailleau) : ralentit les karts 1–40 m devant seulement', () => {
    const { karts, racers, ctx, sys } = setup(3, ['retailleau', 'attal', 'attal']);
    racers[0].progress = 100;
    racers[1].progress = 120;
    racers[2].progress = 200;
    racers[0].signatureCharge = 1;
    racers[0].input.useSignature = true;
    sys.update(DT, ctx);
    expect(karts[1].log).toContain('slow:1.00:0.7');
    expect(karts[2].log).toHaveLength(0);
  });

  it('En même temps (Macron) : boost 1.2 s ×1.35 ET bouclier 4 s qui absorbe un Sondage (un seul)', () => {
    const { karts, racers, ctx, sys } = setup(2, ['attal', 'macron']);
    racers[1].signatureCharge = 1;
    racers[1].input.useSignature = true;
    sys.update(DT, ctx);
    expect(karts[1].log).toEqual([`boost:${I.SIG_EMT_BOOST_TIME.toFixed(2)}:${I.SIG_EMT_BOOST_MULT}`]);
    expect(racers[1].shieldTime).toBeCloseTo(I.SIG_EMT_SHIELD_TIME, 1);
    expect(ctx.events.some((e) => e.type === 'signature' && e.label === 'En même temps !')).toBe(true);
    sys.render?.(0.5, 0.2); // traînées rouge/bleue sans erreur
    for (let shot = 0; shot < 2; shot++) {
      racers[0].item = 'sondageExpress';
      racers[0].input.useItem = true;
      sys.update(DT, ctx);
      racers[0].input.useItem = false;
      run(sys, ctx, karts, 0.6);
      if (shot === 0) {
        expect(karts[1].log.some((l) => l.startsWith('spinout'))).toBe(false);
        expect(racers[1].shieldTime).toBe(0);
        expect(ctx.events.some((e) => e.type === 'shieldBlock' && e.racerId === 1)).toBe(true);
      }
    }
    expect(karts[1].log.filter((l) => l.startsWith('spinout'))).toHaveLength(1);
  });

  it('Douane (Le Pen) : ralentit le poursuivant (×0.6, 0.8 s), laisse ≥ 4 m libres, épargne la lanceuse', () => {
    const { track, karts, racers, ctx, sys } = setup(3, ['lepen', 'attal', 'attal']);
    karts[0].place(0, 100, 0, 0);
    karts[1].place(-3, 90, 0, 0); // poursuivant le plus proche, côté droit (lateral +3)
    karts[2].place(4.5, 85, 0, 0); // côté gauche : dans le passage libre
    racers[0].signatureCharge = 1;
    racers[0].input.useSignature = true;
    sys.update(DT, ctx);
    expect(ctx.events.some((e) => e.type === 'signature' && e.label === 'Douane !')).toBe(true);
    const barrier = getHazards(track)!.traps.find((t) => t.active && t.barrier)!;
    expect(barrier).toBeDefined();
    const len = barrier.radius * 2;
    expect(len).toBeLessThanOrEqual(I.SIG_DOUANE_MAX_WIDTH + 1e-6);
    expect(2 * track.roadHalfWidth - len).toBeGreaterThanOrEqual(I.SIG_DOUANE_MIN_GAP - 1e-6);
    expect(barrier.z).toBeCloseTo(100 - I.SIG_DOUANE_DROP_BACK, 0);
    expect(barrier.x).toBeLessThan(0); // fermée du côté du poursuivant (droite = −X)
    expect(barrier.freeLat).toBeLessThan(0);
    // Les deux suiveurs avancent ; seul celui du côté fermé est contrôlé, une seule fois.
    karts[0].place(0, 100, 0, 0);
    karts[1].place(-3, 90, 0, 20);
    karts[2].place(4.5, 85, 0, 20);
    run(sys, ctx, karts, 1.2);
    expect(karts[1].log).toEqual([`slow:${I.SIG_DOUANE_SLOW_TIME.toFixed(2)}:${I.SIG_DOUANE_SPEED_MULT}`]);
    expect(karts[1].log.some((l) => l.startsWith('spinout'))).toBe(false);
    expect(karts[2].log).toHaveLength(0);
    expect(karts[0].log).toHaveLength(0);
    sys.render?.(0.5, 1.0);
    // Disparaît après 5 s.
    run(sys, ctx, karts, I.SIG_DOUANE_LIFE);
    expect(getHazards(track)!.traps.some((t) => t.active && t.barrier)).toBe(false);
  });

  it('Douane : largeur 50 %, ≤ 9 m et toujours ≥ 4 m libres, même sur route étroite', () => {
    for (const rhw of [2, 3, 5, 9, 12]) {
      const len = douaneLength(rhw);
      expect(len).toBeLessThanOrEqual(I.SIG_DOUANE_MAX_WIDTH);
      expect(len).toBeLessThanOrEqual(rhw * 2 * I.SIG_DOUANE_WIDTH_FRAC + 1e-9);
      expect(2 * rhw - len).toBeGreaterThanOrEqual(I.SIG_DOUANE_MIN_GAP - 1e-9);
    }
    expect(douaneLength(9)).toBeCloseTo(9);
  });

  it('Douane : le Bouclier protège et le 49.3 traverse', () => {
    const { karts, racers, ctx, sys } = setup(3, ['lepen', 'attal', 'philippe']);
    karts[0].place(0, 100, 0, 0);
    karts[1].place(-3, 90, 0, 0);
    karts[2].place(-5, 88, 0, 0);
    racers[1].shieldTime = 5;
    racers[0].signatureCharge = 1;
    racers[0].input.useSignature = true;
    racers[2].signatureCharge = 1;
    racers[2].input.useSignature = true;
    sys.update(DT, ctx);
    karts[1].place(-3, 90, 0, 20);
    karts[2].place(-5, 88, 0, 20);
    run(sys, ctx, karts, 0.8);
    expect(karts[1].log).toHaveLength(0);
    expect(racers[1].shieldTime).toBe(0);
    expect(karts[2].log.filter((l) => l.startsWith('slow'))).toHaveLength(0);
  });

  it('signature non encore dédiée : repli boost 1.0 s ×1.3', () => {
    const { karts, racers, ctx, sys } = setup(1, ['zemmour']);
    racers[0].signatureCharge = 1;
    racers[0].input.useSignature = true;
    sys.update(DT, ctx);
    expect(karts[0].log).toEqual(['boost:1.00:1.3']);
  });

  it('Ippon (Riner) : projette le kart le plus proche (culbute 1.0 s puis vmax ×0.6 pendant 1.0 s)', () => {
    const { karts, racers, ctx, sys } = setup(3, ['riner', 'attal', 'attal']);
    karts[1].place(2, 104, 0, 0); // ~4.5 m devant-côté
    karts[2].place(-1, 99, 0, 0); // derrière : jamais saisi, même plus proche
    racers[0].signatureCharge = 1;
    racers[0].input.useSignature = true;
    sys.update(DT, ctx);
    expect(karts[1].log).toEqual([`spinout:${I.SIG_IPPON_TUMBLE_TIME.toFixed(2)}:${I.SIG_IPPON_TUMBLE_SPEED_MULT}`]);
    expect(karts[2].log).toHaveLength(0);
    expect(karts[0].log).toHaveLength(0);
    expect(ctx.events.some((e) => e.type === 'signature' && e.label === 'Ippon !')).toBe(true);
    expect(ctx.events.some((e) => e.type === 'hit' && e.racerId === 0 && e.targetId === 1 && e.label === 'Ippon !')).toBe(true);
    run(sys, ctx, karts, 0.5);
    expect(karts[1].log.some((l) => l.startsWith('slow'))).toBe(false);
    sys.render?.(0.5, 1.0);
    run(sys, ctx, karts, 0.6);
    expect(karts[1].log).toContain(`slow:${I.SIG_IPPON_SLOW_TIME.toFixed(2)}:${I.SIG_IPPON_SPEED_MULT}`);
    expect(I.SIG_IPPON_TUMBLE_TIME).toBeLessThanOrEqual(I.MAX_SPINOUT);
  });

  it('Ippon (Riner) : sans cible à portée → boost « Hajime ! » 0.6 s ×1.30', () => {
    const { karts, racers, ctx, sys } = setup(2, ['riner', 'attal']);
    karts[1].place(0, 100 + I.SIG_IPPON_RANGE + 2, 0, 0);
    racers[0].signatureCharge = 1;
    racers[0].input.useSignature = true;
    sys.update(DT, ctx);
    expect(karts[0].log).toEqual(['boost:0.60:1.3']);
    expect(karts[1].log).toHaveLength(0);
    expect(ctx.events.some((e) => e.type === 'signature' && e.label === 'Hajime !')).toBe(true);
  });

  it('Ippon (Riner) : bloqué par le Bouclier Européen (ni culbute ni ralentissement)', () => {
    const { karts, racers, ctx, sys } = setup(2, ['riner', 'attal']);
    karts[1].place(0, 103, 0, 0);
    racers[1].shieldTime = 5;
    racers[0].signatureCharge = 1;
    racers[0].input.useSignature = true;
    run(sys, ctx, karts, 2);
    expect(karts[1].log).toHaveLength(0);
    expect(karts[0].log).toHaveLength(0);
    expect(racers[1].shieldTime).toBe(0);
    expect(ctx.events.some((e) => e.type === 'shieldBlock' && e.racerId === 1)).toBe(true);
  });

  it('rendu : render() ne lève pas en Node et dispose() nettoie la scène', () => {
    const { karts, racers, ctx, sys } = setup(2, ['glucksmann', 'lepen']);
    for (const r of racers) {
      r.signatureCharge = 1;
      r.input.useSignature = true;
    }
    racers[0].item = 'sondageGuide' as ItemKind;
    racers[0].input.useItem = true;
    racers[1].shieldTime = 3;
    run(sys, ctx, karts, 0.5);
    sys.render?.(0.5, 1.0);
    expect(ctx.scene.children.length).toBe(1);
    sys.dispose();
    expect(ctx.scene.children.length).toBe(0);
  });
});
