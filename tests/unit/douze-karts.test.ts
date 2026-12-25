/**
 * Course jusqu'à 12 karts : grille de tous les circuits et variantes, nombre de karts, objets des derniers.
 * La course normale reste à 8 : mêmes places, mêmes bots.
 */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import * as THREE from 'three';
import type { KartInput } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import { createBotBrain } from '../../src/ai/BotDriver';
import { createItemSystem } from '../../src/items/ItemSystem';
import { CHARACTERS } from '../../src/data/characters';
import { HUMAN_COLORS } from '../../src/core/humans';
import { itemWeights } from '../../src/items/roulette';
import { ITEM_ORDER, ITEM_WEIGHTS_BY_RANK } from '../../src/items/itemTuning';
import { TrackSpline } from '../../src/track/TrackBuilder';
import { createTestTrack } from '../../src/track/testTrack';
import { TRACK_REGISTRY, trackVariants } from '../../src/track/registry';
import * as T from '../../src/physics/tuning';

const IDLE: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false };
const HALF = T.KART_COLLISION_RADIUS;

describe('grille de 12 places', () => {
  for (const e of TRACK_REGISTRY) {
    if (!e.create) continue;
    for (const variant of trackVariants(e.meta)) {
      it(`${e.meta.id}:${variant}`, () => {
        const track = e.create!({ variant });
        track.setRoadHazards?.(true);
        const slots = track.gridSlots!;
        expect(slots).toHaveLength(T.RACE_MAX_RACERS);
        const sign = variant === 'mirror' ? -1 : 1;
        for (let i = 0; i < slots.length; i++) {
          const p = slots[i].position;
          const g = track.sampleGround(p.x, p.z);
          expect(g, `sol ${i}`).not.toBeNull();
          expect(['road', 'cobbles'], `route ${i}`).toContain(g!.surface);
          expect(Math.abs(g!.height - p.y), `au sol ${i}`).toBeLessThan(0.05);
          expect(g!.normal.y, `pente ${i}`).toBeGreaterThan(0.95);
          const pr = track.project(p);
          const lateral = pr.lateral;
          expect(Math.abs(lateral) + HALF, `dans la piste ${i}`).toBeLessThan(track.roadHalfWidth);
          // Place exacte : règle inchangée depuis les 8 places (2 colonnes, 6 m entre rangs, 2e colonne reculée de 3 m).
          const behind = (1 - pr.t) * track.length;
          expect(behind, `recul ${i}`).toBeCloseTo((1 - track.project(slots[0].position).t) * track.length + Math.floor(i / 2) * 6 + (i % 2) * 3, 0);
          expect(lateral * sign, `colonne ${i}`).toBeCloseTo(i % 2 === 0 ? -2 : 2, 0);
          for (const r of track.ramps) expect(r.position.distanceTo(p), `tremplin ${i}`).toBeGreaterThan(8);
          for (let j = 0; j < i; j++) expect(slots[j].position.distanceTo(p), `${j} et ${i}`).toBeGreaterThan(2 * HALF + 0.5);
        }
        // Obstacles mobiles : pendant les feux et les 3 premières secondes, aucun ne traverse la grille.
        for (let t = -T.COUNTDOWN_LIGHTS; t <= 3; t += 0.1) {
          track.update?.(0.1, t);
          track.stepObstacles?.(t);
          for (const o of track.movingObstacles ?? [])
            for (const s of slots)
              if (Math.abs(o.position.y - s.position.y) < T.OBSTACLE_MAX_DY)
                expect(Math.hypot(o.position.x - s.position.x, o.position.z - s.position.z), 'obstacle mobile').toBeGreaterThan(o.radius + HALF);
        }
        if (variant !== 'normal') return;
        const spline = (track as unknown as { spline?: TrackSpline }).spline;
        expect(spline).toBeInstanceOf(TrackSpline);
        // Départ réel à 12 : aucun kart tombé ni replacé dans les 10 premières secondes, sauf un bot qui rate un raccourci fou qu'il a choisi de tenter.
        const race = new RaceManager(new Scene(), track, { playerCharacterId: 'philippe', difficulty: '150cc', demo: true, seed: 5, bots: 11 }, { createBotBrain, createItemSystem });
        let bumps = 0;
        let early = 0;
        for (let i = 0; i < Math.round(13 / T.FIXED_DT); i++) {
          race.step(T.FIXED_DT, IDLE);
          race.drainEvents(() => undefined);
          // Aucune boîte ramassée sur la grille.
          if (race.raceTime > 0 && race.raceTime < 0.6) early += race.racers.filter((r) => r.rouletteTime > 0 || r.item !== null).length;
        }
        expect(early, 'objet au départ').toBe(0);
        race.karts.forEach((k, i) => {
          bumps += k.bumpCount;
          expect(k.respawnCount, 'replacé').toBe(race.hard?.fails[i] ?? 0);
        });
        expect(race.karts).toHaveLength(12);
        expect(new Set(race.racers.map((r) => r.rank)).size).toBe(12);
        console.log(`[12 karts] ${e.meta.id} largeur ${(track.roadHalfWidth * 2).toFixed(1)} m, chocs en 10 s : ${bumps}`);
        race.dispose();
      }, 60_000);
    }
  }
});

describe('nombre de karts', () => {
  const track = createTestTrack();
  const ids = CHARACTERS.slice(0, 14).map((c) => c.id);
  const count = (humans: number, bots?: number): RaceManager =>
    new RaceManager(new THREE.Scene(), track, { playerCharacterId: ids[0], coPlayerCharacterIds: ids.slice(1, humans), difficulty: '100cc', seed: 3, bots });

  it('les bots complètent à 8, jamais au-delà ; plus de 8 humains agrandissent la course, 12 au plus', () => {
    for (const h of [1, 2, 7, 8]) expect(count(h).racers, `${h} humains`).toHaveLength(8);
    for (const h of [9, 10, 12]) {
      const r = count(h);
      expect(r.racers).toHaveLength(h);
      expect(r.humanIds).toHaveLength(h);
      expect(r.racers.every((x) => x.isPlayer)).toBe(true);
    }
    expect(count(14).racers).toHaveLength(12);
    expect(count(1, 11).racers).toHaveLength(12);
    expect(count(1, 30).racers).toHaveLength(12);
  });

  it('Coalitions, Relais et règles spéciales restent à 8', () => {
    const base = { playerCharacterId: ids[0], difficulty: '100cc' as const, seed: 3, bots: 11 };
    expect(new RaceManager(new THREE.Scene(), track, { ...base, teams: ['auto'] }).racers).toHaveLength(8);
    expect(new RaceManager(new THREE.Scene(), track, { ...base, relais: { partnerId: ids[1] } }).racers).toHaveLength(8);
  });

  it('12 pilotes différents et 12 couleurs de joueur différentes', () => {
    expect(new Set(count(1, 11).racers.map((r) => r.character.id)).size).toBe(12);
    expect(new Set(HUMAN_COLORS).size).toBe(HUMAN_COLORS.length);
    expect(HUMAN_COLORS.length).toBeGreaterThanOrEqual(T.RACE_MAX_RACERS);
  });
});

describe('objets à 12', () => {
  const value = (rank: number, gap: number, n: number): number => {
    const w: number[] = [];
    const total = itemWeights(rank, 60, false, w, gap, n);
    // Force d'un objet : ligne moyenne (0 = 1er … 7 = 8e) où la table le donne.
    let v = 0;
    ITEM_ORDER.forEach((_, i) => {
      let s = 0;
      let m = 0;
      ITEM_WEIGHTS_BY_RANK.forEach((row, r) => {
        s += row[i];
        m += row[i] * r;
      });
      if (s > 0) v += (w[i] / total) * (m / s); // Révolution : hors de la table (tirage à part)
    });
    return v;
  };

  it('du 8e au 12e, jamais moins fort que la place précédente, et le dernier vaut le 8e d’une course à 8', () => {
    for (const gap of [0, 4, 8, 20]) {
      for (let r = 9; r <= 12; r++) expect(value(r, gap, 12), `rang ${r}, écart ${gap}`).toBeGreaterThanOrEqual(value(r - 1, gap, 12) - 1e-9);
      expect(value(12, gap, 12)).toBeCloseTo(value(8, gap, 8), 6);
    }
    console.log('[objets] force moyenne à 12, écart 4 s :', [8, 9, 10, 11, 12].map((r) => `${r}e ${value(r, 4, 12).toFixed(2)}`).join(', '), '; 8e sur 8 :', value(8, 4, 8).toFixed(2));
  });
});
