/** Mode Coalitions, étape B (DESIGN §17.11, tests 11, 12, 14 et 15) : entraides, messages, marques de camp. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { GameEvent, RacerState, TeamId } from '../../src/core/types';
import { createBotBrain } from '../../src/ai/BotDriver';
import { composeTeams, duoAllied, LeadWatch, resolveChoice, teamGrid } from '../../src/core/teams';
import { CHARACTERS } from '../../src/data/characters';
import { createItemSystem } from '../../src/items/ItemSystem';
import { Kart } from '../../src/physics/Kart';
import { updateSlipstream, type SlipstreamKart } from '../../src/physics/slipstream';
import * as T from '../../src/physics/tuning';
import { KartBatch } from '../../src/render/KartBatch';
import { KartModel } from '../../src/render/KartModel';
import { buildTeamMarks } from '../../src/render/TeamMarks';
import { makeContext, makeRacer, straightTrack } from './aiHelpers';

const DT = T.FIXED_DT;

describe('14. aspiration d’équipe', () => {
  const kart = (z: number, team?: TeamId, x = 0): SlipstreamKart & { boosts: number } => ({
    position: { x, z }, yaw: 0, speed: 25, vmax: 28, grounded: true, respawnTime: 0, trackT: z / 4000, team, boosts: 0,
    slipstreamCharge: 0, slipstreamActive: false, slipstreamCooldown: 0, slipstreamBoostCount: 0,
    applyBoost() { this.boosts++; },
  });
  /** Temps (s) avant le boost du dernier kart de la liste. */
  const fill = (...karts: ReturnType<typeof kart>[]): number => {
    const f = karts[karts.length - 1];
    for (let n = 1; n < 400; n++) {
      updateSlipstream(karts, DT, 4000);
      if (f.boosts > 0) return n * DT;
    }
    return Infinity;
  };
  it('1,0 s derrière un allié, 1,5 s derrière un adversaire ou sans équipes', () => {
    expect(fill(kart(100, 'gauche'), kart(92, 'gauche'))).toBeCloseTo(1, 1);
    expect(fill(kart(100, 'droite'), kart(92, 'gauche'))).toBeCloseTo(1.5, 1);
    expect(fill(kart(100), kart(92))).toBeCloseTo(1.5, 1);
  });
  it('deux karts devant : le plus proche compte, quel que soit son id', () => {
    expect(fill(kart(103, 'droite'), kart(98, 'gauche'), kart(92, 'gauche'))).toBeCloseTo(1, 1);
    expect(fill(kart(98, 'droite'), kart(103, 'gauche'), kart(92, 'gauche'))).toBeCloseTo(1.5, 1);
  });
});

function world(specs: { z: number; team?: TeamId }[]) {
  const track = straightTrack();
  const karts = specs.map((s) => {
    const k = new Kart(track, { stats: { speed: 3, acceleration: 3, handling: 3, weight: 3 }, difficulty: '100cc' });
    k.reset(new THREE.Vector3(0, 0, 500 + s.z), 0);
    k.team = s.team;
    return k;
  });
  const racers: RacerState[] = karts.map((k, i) => ({ ...makeRacer(i, k), team: specs[i].team }));
  const ctx = makeContext(track, racers);
  const sys = createItemSystem(ctx, { seed: 1 });
  const use = (): GameEvent[] => {
    racers[0].item = 'coalition';
    racers[0].input.useItem = false;
    sys.update(DT, ctx);
    racers[0].input.useItem = true;
    sys.update(DT, ctx);
    return ctx.events.filter((e) => e.type === 'boost' && e.racerId !== 0);
  };
  return { karts, racers, ctx, use };
}

describe('14. Coalition partagée', () => {
  it('l’allié à 14 m la reçoit, l’allié à 16 m et l’adversaire non', () => {
    const w = world([{ z: 0, team: 'gauche' }, { z: 14, team: 'gauche' }, { z: 16, team: 'gauche' }, { z: -5, team: 'droite' }]);
    expect(w.use()).toEqual([expect.objectContaining({ racerId: 1, label: 'Accord de coalition !' })]);
    expect(w.karts.map((k) => k.boosting)).toEqual([true, true, false, false]);
    expect(w.karts[1].boostTime).toBeCloseTo(T.TEAM_COALITION_ALLY_TIME, 2);
    expect(w.karts[1].boostMult).toBe(T.TEAM_COALITION_ALLY_MULT);
  });
  it('ni en l’air, ni en étoile, ni arrivé ; jamais à la place d’un boost plus fort ; rien hors du mode', () => {
    const specs = [{ z: 0, team: 'gauche' as const }, { z: 5, team: 'gauche' as const }];
    const star = world(specs);
    star.karts[1].startStar(3);
    expect(star.use()).toEqual([]);
    const done = world(specs);
    done.racers[1].finished = true;
    expect(done.use()).toEqual([]);
    const air = world(specs);
    air.karts[1].grounded = false;
    expect(air.karts[1].airborne).toBe(true);
    expect(air.use()).toEqual([]);
    const strong = world(specs);
    strong.karts[1].applyBoost(0.2, 1.4);
    expect(strong.use()).toEqual([]);
    expect(strong.karts[1].boostTime).toBeLessThan(0.21);
    expect(world([{ z: 0 }, { z: 5 }]).use()).toEqual([]);
  });
  it('un bot attend un allié à portée, 3 s au plus', () => {
    const usedAt = (z: number): number => {
      const w = world([{ z: 0, team: 'gauche' }, { z, team: 'gauche' }]);
      const brain = createBotBrain({ difficulty: '150cc', lineOffset: 0, seed: 3, skill: 0.85 });
      w.ctx.phase = 'racing';
      w.racers[0].item = 'coalition';
      for (let t = 0; t < 12; t += DT) {
        w.ctx.raceTime = 20 + t;
        w.racers[0].input.useItem = false;
        brain.update(DT, w.racers[0], w.ctx);
        if (w.racers[0].input.useItem) return t;
        w.karts[0].step(DT, w.racers[0].input);
        w.karts[1].position.z = w.karts[0].position.z + z;
      }
      return Infinity;
    };
    expect(usedAt(8)).toBeLessThan(T.TEAM_BOT_COALITION_WAIT);
    expect(usedAt(60)).toBeGreaterThanOrEqual(T.TEAM_BOT_COALITION_WAIT - 0.05);
    expect(usedAt(60)).toBeLessThan(T.TEAM_BOT_COALITION_WAIT + 2);
  });
});

describe('15. changement de tête', () => {
  /** Suite de [durée (s), camp en tête] ; renvoie [instant, camp] des messages. */
  const run = (...parts: [number, TeamId][]): [number, TeamId][] => {
    const w = new LeadWatch();
    const out: [number, TeamId][] = [];
    let t = 0;
    for (const [d, lead] of parts)
      for (const end = t + d; t < end; t += DT) {
        const m = w.update(t, lead === 'gauche' ? 20 : 19, lead === 'gauche' ? 19 : 20);
        if (m) out.push([t, m]);
      }
    return out;
  };
  it('muet si l’avance dure moins de 1,5 s, affiché dès qu’elle tient', () => {
    expect(run([20, 'gauche'], [1.4, 'droite'], [10, 'gauche'])).toEqual([]);
    const m = run([20, 'gauche'], [1.7, 'droite'], [1, 'gauche']);
    expect(m).toHaveLength(1);
    expect(m[0][0]).toBeCloseTo(21.5, 1);
    expect(m[0][1]).toBe('droite');
  });
  it('rien avant 10 s de course ; au plus un toutes les 12 s, et seulement s’il est encore vrai', () => {
    expect(run([4, 'gauche'], [5.9, 'droite'], [30, 'droite'])).toEqual([]);
    const m = run([20, 'gauche'], [4, 'droite'], [30, 'gauche']);
    expect(m.map((x) => x[1])).toEqual(['droite', 'gauche']);
    expect(m[1][0] - m[0][0]).toBeCloseTo(T.TEAM_LEAD_MSG_GAP, 1);
    expect(run([20, 'gauche'], [4, 'droite'], [4, 'gauche'], [30, 'droite'])).toHaveLength(1);
  });
});

describe('13. à deux sur un écran', () => {
  const by = (id: string) => CHARACTERS.find((c) => c.id === id)!;
  it('« alliés » ou « adversaires » annoncé = camps réellement composés, et places de grille', () => {
    const pilots = [by('merkel'), by('macron'), by('melenchon'), by('lepen')];
    for (const a of pilots)
      for (const b of pilots) {
        if (a === b) continue;
        for (const ca of ['gauche', 'auto', 'droite'] as const)
          for (const cb of ['gauche', 'auto', 'droite'] as const)
            for (let seed = 1; seed < 6; seed++) {
              const { teams } = composeTeams([a, b], [ca, cb], seed);
              const same = teams[0] === teams[1];
              expect(duoAllied(resolveChoice(a, ca), resolveChoice(b, cb))).toBe(same);
              expect(teamGrid(teams, [0, 1]).slice(0, 2)).toEqual([7, same ? 4 : 6]);
            }
      }
  });
});

describe('11 et 12. marques de camp', () => {
  const setup = (team: boolean) => {
    const scene = new THREE.Scene();
    const models = CHARACTERS.slice(0, 8).map((c, i) => new KartModel(c, { team: team ? (i % 2 ? 'droite' : 'gauche') : undefined }));
    for (const m of models) scene.add(m.root);
    return { scene, models, batch: new KartBatch(scene, models) };
  };
  it('un seul lot de plus pour 8 karts ; aucun hors du mode', () => {
    expect(setup(false).batch.root.children.map((c) => c.name)).toEqual(['kart-bodies', 'kart-wheels', 'kart-faces']);
    expect(setup(false).models[0].markParts).toHaveLength(0);
    const { batch, models } = setup(true);
    expect(batch.root.children.map((c) => c.name)).toEqual(['kart-bodies', 'kart-wheels', 'kart-teams', 'kart-faces']);
    expect(batch.root.children[2].castShadow).toBe(false);
    for (const m of models) for (const p of m.markParts) expect(p.layers.mask).toBe(0);
  });
  it('kart estompé : les plaques s’effacent, le liseré reste', () => {
    const { scene, models, batch } = setup(true);
    const marks = batch.root.children[2] as THREE.BatchedMesh;
    models[0].setOpacity(0.3);
    scene.updateMatrixWorld();
    expect([marks.getVisibleAt(0), marks.getVisibleAt(1), marks.getVisibleAt(2)]).toEqual([false, true, true]);
    models[0].setOpacity(1);
    scene.updateMatrixWorld();
    expect(marks.getVisibleAt(0)).toBe(true);
  });
  it('posées hors de la carrosserie de chaque pilote, sans dépasser le liseré de beaucoup', () => {
    for (const c of CHARACTERS) {
      const m = new KartModel(c);
      const { plates } = buildTeamMarks(m.bodyParts[0].geometry, 'gauche');
      plates.geometry.computeBoundingBox();
      const b = plates.geometry.boundingBox!;
      expect(b.max.y, c.id).toBeLessThan(1);
      expect(-b.min.z, c.id).toBeGreaterThan(0.9);
      expect(-b.min.z, c.id).toBeLessThan(2.4);
      expect(b.max.x, c.id).toBeLessThan(1.4);
    }
  });
  it('en gris et dans les trois daltonismes, les deux couleurs gardent des clartés distinctes', () => {
    const lin = (hex: string): number[] => new THREE.Color(hex).toArray();
    // Machado et al. 2009, sévérité 1 (RVB linéaire).
    const sims: Record<string, number[]> = {
      normal: [1, 0, 0, 0, 1, 0, 0, 0, 1],
      protanopie: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
      deutéranopie: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
      tritanopie: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
    };
    for (const [name, m] of Object.entries(sims)) {
      const lum = (['gauche', 'droite'] as const).map((t) => {
        const [r, g, b] = lin(T.TEAM_COLORS[t]);
        const o = [0, 3, 6].map((i) => Math.max(0, m[i] * r + m[i + 1] * g + m[i + 2] * b));
        return 0.2126 * o[0] + 0.7152 * o[1] + 0.0722 * o[2];
      });
      // La protanopie assombrit la framboise : l'écart de clarté y est le plus faible, le chevron et la pointe font foi.
      expect((lum[0] + 0.05) / (lum[1] + 0.05), name).toBeGreaterThan(name === 'protanopie' ? 1.35 : 1.7);
    }
  });
});
