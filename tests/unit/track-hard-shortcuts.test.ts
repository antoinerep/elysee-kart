/**
 * Raccourcis fous (DESIGN §7.0.2) : réussite, raté, gain, perte, dépose, portes, fermeture, variantes et bots des trois
 * circuits équipés. Temps mesurés par simulation contre la route normale (helpers/hardDrive.ts).
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createBotBrain } from '../../src/ai/BotDriver';
import { getBotHardShortcuts } from '../../src/ai/shortcutPaths';
import { BOT_HARD_CHANCE } from '../../src/ai/aiTuning';
import { RaceManager } from '../../src/core/RaceManager';
import type { TrackData, TrackVariantId } from '../../src/core/types';
import type { BuiltTrack } from '../../src/track/TrackBuilder';
import { CHARACTERS } from '../../src/data/characters';
import * as T from '../../src/physics/tuning';
import { FIXED_DT } from '../../src/physics/tuning';
import { getTrackEntry } from '../../src/track/registry';
import { hardRun, mainTime, type HardPlan } from './helpers/hardDrive';
import { mulberry32 } from '../../src/core/rng';
import { splineOf } from './helpers/shortcutGain';

const make = (id: string, variant: TrackVariantId = 'normal'): TrackData => getTrackEntry(id)!.create!({ variant });

interface Pilot {
  id: string;
  win: HardPlan;
  misses: HardPlan[];
  variants: TrackVariantId[];
}
const DRIFT = { at: 45, dir: 1, level: 1 };
const PILOTS: Pilot[] = [
  { id: 'chambre', win: { blendIn: 15, latAcc: 30 }, misses: [{ shift: 4 }, { shift: -4 }], variants: ['mirror', 'noel'] },
  { id: 'berlin', win: { blendIn: 25, latAcc: 30 }, misses: [{ shift: 3.3 }, { shift: -3.3 }], variants: ['mirror', 'nuit89'] },
  { id: 'lyon', win: { blendIn: 25, latAcc: 30, drift: DRIFT }, misses: [{ drift: undefined, shift: 3.3 }], variants: ['mirror', 'night'] },
];

for (const pilot of PILOTS)
  describe(`raccourci fou : ${pilot.id}`, () => {
    const track = make(pilot.id);
    const h = track.hardShortcuts![0];
    const s = splineOf(track);
    const main = mainTime(track, h);

    it('pris sur sa ligne : réussi, gain dans la cible', () => {
      const r = hardRun(track, h, pilot.win);
      expect(r).toMatchObject({ reached: true, wins: 1, fails: 0, respawns: 0, events: ['ok'] });
      expect(main - r.time).toBeGreaterThanOrEqual(T.HARD_GAIN_MIN);
      expect(main - r.time).toBeLessThanOrEqual(T.HARD_GAIN_MAX);
    });

    it('raté : une seule annonce, dépose avant l’entrée, aucune porte gagnée, perte dans la cible', () => {
      for (const miss of pilot.misses) {
        const r = hardRun(track, h, { ...pilot.win, ...miss });
        expect(r).toMatchObject({ reached: true, wins: 0, fails: 1, respawns: 1, events: [h.kind] });
        expect(r.gateAfter).toBe(r.gateBefore);
        expect(r.dropT).toBeLessThan(h.entryT);
        expect(r.dropT).toBeGreaterThan(h.entryT - 45 / track.length);
        expect(r.time - main).toBeGreaterThanOrEqual(T.HARD_LOSS_MIN);
        expect(r.time - main).toBeLessThanOrEqual(T.HARD_LOSS_MAX);
      }
    });

    it('pilotes le plus lent et le plus rapide, 50cc et Élysée : même issue', () => {
      const bySpeed = [...CHARACTERS].sort((a, b) => a.stats.speed - b.stats.speed);
      for (const character of [bySpeed[0].id, bySpeed[bySpeed.length - 1].id])
        for (const difficulty of ['50cc', '150cc', 'elysee'] as const) {
          // Chaque pilote a son geste (départ et niveau du dérapage, ligne d'approche) : l'un d'eux doit passer.
          const tries: HardPlan[] = pilot.win.drift
            ? [1, 2].flatMap((level) => [45, 50, 55, 60].map((at) => ({ ...pilot.win, latIn: level === 2 ? -4 : 0, drift: { ...DRIFT, at, level } })))
            : [0, 4, -4].flatMap((latIn) => [15, 25].flatMap((blendIn) => [30, 12, 7].map((latAcc) => ({ ...pilot.win, latIn, blendIn, latAcc }))));
          expect(tries.some((p) => hardRun(track, h, { ...p, character }, { difficulty }).wins === 1), `${character} ${difficulty}`).toBe(true);
          const miss = hardRun(track, h, { ...pilot.win, ...pilot.misses[0], character }, { difficulty });
          expect([miss.wins, miss.fails, miss.reached], `${character} ${difficulty}`).toEqual([0, 1, true]);
        }
    });

    it('dix ratés de suite : aucune porte, aucun tour', () => {
      const race = new RaceManager(new THREE.Scene(), track, { playerCharacterId: 'macron', difficulty: '150cc', bots: 0, laps: 3, skipCountdown: true });
      const k = race.karts[0];
      const r = race.racers[0];
      const gate = r.nextCheckpoint;
      const lap = r.lap;
      const mid = Math.round((((h.failFrom + h.failTo) / 2) * (h.path.length - 1)) / h.length);
      const input = { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false, useSignature: false };
      for (let n = 1; n <= 10; n++) {
        const a = h.path[mid];
        const b = h.path[mid + 1];
        const yaw = Math.atan2(b.x - a.x, b.z - a.z);
        k.reset(new THREE.Vector3(a.x - Math.cos(yaw) * 2.5, a.y, a.z + Math.sin(yaw) * 2.5), yaw);
        for (let i = 0; i < 6 / FIXED_DT && (race.hard!.fails[0] < n || k.hardReturnT >= 0); i++) race.step(FIXED_DT, input);
        race.step(FIXED_DT, input);
        expect(race.hard!.fails[0]).toBe(n);
        expect(Math.abs(s.lateralOf(k.position.x, k.position.z))).toBeLessThan(track.roadHalfWidth);
      }
      expect([r.nextCheckpoint, r.lap]).toEqual([gate, lap]);
      race.dispose();
    });

    it('jamais bloqué : entrées au hasard, freins, marche arrière, commandes lâchées', () => {
      const race = new RaceManager(new THREE.Scene(), track, { playerCharacterId: 'macron', difficulty: '150cc', bots: 0, laps: 3, skipCountdown: true });
      const k = race.karts[0];
      const rand = mulberry32(702);
      const input = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false, useSignature: false };
      for (let n = 0; n < 60; n++) {
        const i = Math.floor(rand() * (h.path.length - 1));
        const a = h.path[i];
        const b = h.path[i + 1];
        const yaw = Math.atan2(b.x - a.x, b.z - a.z);
        const v = (rand() - 0.5) * 2 * (h.halfWidth - 1);
        k.reset(new THREE.Vector3(a.x - Math.cos(yaw) * v, a.y + 0.2, a.z + Math.sin(yaw) * v), yaw + (rand() - 0.5) * 3);
        k.speed = rand() * 30;
        input.steer = rand() * 2 - 1;
        input.throttle = rand() < 0.6 ? 1 : 0;
        input.brake = input.throttle ? 0 : rand() < 0.5 ? 1 : 0;
        let free = false;
        for (let q = 0; q < 15 / FIXED_DT && !free; q++) {
          race.step(FIXED_DT, input);
          free = !k.returning && !k.disabled && k.hardReturnT < 0 && Math.abs(s.lateralOf(k.position.x, k.position.z)) < track.wallHalfWidth;
        }
        expect(free, `essai ${n}`).toBe(true);
        expect(k.position.y).toBeGreaterThan(h.path[0].y - 2);
      }
      race.dispose();
    });

    it('fermé : la piste est celle sans raccourci, rien ne se déclenche', () => {
      h.setOpen(false);
      const p = new THREE.Vector3();
      for (const q of h.path)
        for (const d of [-4, 0, 4]) {
          p.set(q.x + d, 0, q.z + d);
          const want = (track as BuiltTrack).spline.project(p);
          const [t, lat] = [want.t, want.lateral];
          const got = track.project(p);
          expect([got.t, got.lateral]).toEqual([t, lat]);
          expect(h.locate(p.x, p.z, { u: 0, v: 0 })).toBe(false);
        }
      expect(track.root.getObjectByName('hard:shut')!.visible).toBe(true);
      const r = hardRun(track, h, pilot.win, { hardShortcuts: false });
      expect([r.wins, r.fails, r.respawns]).toEqual([0, 0, 0]);
      h.setOpen(true);
      expect(track.root.getObjectByName('hard:shut')!.visible).toBe(false);
    });

    it.each(pilot.variants)('variante %s : même issue', (variant) => {
      const tv = make(pilot.id, variant);
      const hv = tv.hardShortcuts![0];
      const flip = variant === 'mirror' ? -1 : 1;
      const turn = (p: HardPlan): HardPlan => (p.drift ? { ...p, drift: { ...p.drift, dir: p.drift.dir * flip } } : p);
      expect(hardRun(tv, hv, turn(pilot.win))).toMatchObject({ wins: 1, fails: 0, respawns: 0 });
      expect(hardRun(tv, hv, turn({ ...pilot.win, ...pilot.misses[0] }))).toMatchObject({ wins: 0, fails: 1, reached: true });
    });

    it('bots : course complète, essais rares, aucun bot perdu', () => {
      const race = new RaceManager(new THREE.Scene(), track, { playerCharacterId: 'macron', difficulty: '150cc', bots: 7, laps: 2, skipCountdown: true, seed: 5 }, { createBotBrain });
      const idle = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false, useSignature: false };
      const bots = race.racers.slice(1);
      for (let i = 0; i < 260 / FIXED_DT && !bots.every((b) => b.finished); i++) race.step(FIXED_DT, idle);
      expect(bots.every((b) => b.finished)).toBe(true);
      expect(race.hard!.tries.slice(1).reduce((a, b) => a + b, 0)).toBeLessThan(6);
      race.dispose();
    });
  });

describe('raccourcis fous : règles communes', () => {
  it('pardonnés (PO, 2026-12-25) : 1,5 m d’écart passe, et Lyon se saute sans mini-turbo', () => {
    for (const id of ['chambre', 'berlin']) {
      const track = make(id);
      for (const shift of [1.5, -1.5]) expect(hardRun(track, track.hardShortcuts![0], { blendIn: 20, latAcc: 30, shift }).wins, `${id} ${shift}`).toBe(1);
    }
    const lyon = make('lyon');
    for (const difficulty of ['50cc', '150cc', 'elysee'] as const)
      expect(hardRun(lyon, lyon.hardShortcuts![0], { blendIn: 25, latAcc: 30 }, { difficulty }).wins, difficulty).toBe(1);
  });

  it('bots : jamais en 50cc, de plus en plus souvent ensuite', () => {
    expect(BOT_HARD_CHANCE['50cc']).toBe(0);
    expect(BOT_HARD_CHANCE['100cc']).toBeLessThan(BOT_HARD_CHANCE['150cc']);
    expect(BOT_HARD_CHANCE['150cc']).toBeLessThan(BOT_HARD_CHANCE.elysee);
  });

  it.each(['chambre', 'berlin', 'lyon'])('%s : un bot décidé réussit sur la bonne route et rate sur l’autre', (id) => {
    const track = make(id);
    for (const hardPolicy of ['good', 'bad'] as const) {
      const race = new RaceManager(new THREE.Scene(), track, { playerCharacterId: 'macron', difficulty: '150cc', bots: 1, laps: 3, skipCountdown: true, seed: 9 }, { createBotBrain: (o) => createBotBrain({ ...o, hardPolicy }) });
      const idle = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false, useSignature: false };
      for (let i = 0; i < 300 / FIXED_DT && !race.racers[1].finished; i++) race.step(FIXED_DT, idle);
      const hard = race.hard!;
      const what = `${hardPolicy} : ${hard.tries[1]} essais, ${hard.wins[1]} réussis, ${hard.fails[1]} ratés`;
      expect(race.racers[1].finished, what).toBe(true);
      if (track.hardShortcuts![0].kind === 'trap') expect(hard.tries[1], what).toBeGreaterThan(0);
      if (hardPolicy === 'good') expect(hard.fails[1], what).toBe(0);
      else expect(hard.wins[1], what).toBe(0);
      race.dispose();
    }
    expect(getBotHardShortcuts(track)).toHaveLength(1);
  });
});
