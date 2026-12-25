/**
 * Nuit au Lou-vroum : tracé, volume libre au-dessus de la piste, raccourci, ronde de nuit, cambrioleur, et les bots
 * qui bouclent trois tours dans les quatre difficultés.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createBotBrain } from '../../src/ai/BotDriver';
import { RaceManager } from '../../src/core/RaceManager';
import type { Difficulty } from '../../src/core/types';
import type { Kart } from '../../src/physics/Kart';
import { FIXED_DT } from '../../src/physics/tuning';
import { createTrack, meta } from '../../src/track/cities/musee';
import { BEAMS, BEAM_SPEED_MULT, WALL_HALF_WIDTH } from '../../src/track/props/musee/layout';
import { beamHeight, ROUNDS } from '../../src/track/props/musee/night';
import { SIGNS } from '../../src/track/props/musee/paintings';
import { SPOTS } from '../../src/track/props/musee/thief';
import { measureShortcut } from './helpers/shortcutGain';

const track = createTrack();
const P = new THREE.Vector3();

describe('Nuit au Lou-vroum — circuit', { timeout: 120_000 }, () => {
  it('se nomme sans la marque, ni à l’écran ni dans les écriteaux', () => {
    expect(meta).toMatchObject({ id: 'musee', name: 'Nuit au Lou-vroum' });
    expect(track.name).toBe(meta.name);
    for (const s of [track.name, meta.city, ...SIGNS]) expect(s).not.toMatch(/louvre|lupin|ars[eè]ne/i);
  });

  it('branches éloignées : aucun étage ne passe au-dessus d’un autre', () => {
    const sp = track.spline;
    let min = Infinity;
    for (let i = 0; i < sp.n; i += 6)
      for (let j = i + 6; j < sp.n; j += 6) {
        const ds = Math.min(j - i, sp.n - j + i) * sp.ds;
        if (ds > 110) min = Math.min(min, Math.hypot(sp.px[i] - sp.px[j], sp.pz[i] - sp.pz[j]));
      }
    expect(min).toBeGreaterThan(2 * WALL_HALF_WIDTH + 4);
  });

  it('rien ne traverse le volume de roulage (4,5 m au-dessus de la chaussée)', () => {
    const hits: string[] = [];
    const a = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    track.decor.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !/^musee:(salle|lueurs|tableaux)/.test(o.name)) return;
      const pos = o.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i += 3) {
        for (let k = 0; k < 3; k++) a[k].fromBufferAttribute(pos, i + k);
        for (let u = 0; u <= 4; u++)
          for (let v = 0; u + v <= 4; v++) {
            P.set(0, 0, 0).addScaledVector(a[0], u / 4).addScaledVector(a[1], v / 4).addScaledVector(a[2], (4 - u - v) / 4);
            const y = P.y;
            if (Math.abs(track.spline.lateralOf(P.x, P.z)) > WALL_HALF_WIDTH - 0.3) continue;
            const p = track.spline.project(P);
            const up = y - p.point.y;
            if (up > 0.25 && up < 4.5) hits.push(`${o.name} (${P.x.toFixed(0)}, ${y.toFixed(1)}, ${P.z.toFixed(0)})`);
          }
      }
    });
    expect([...new Set(hits)].slice(0, 40)).toEqual([]);
  });

  it('le raccourci fait gagner une à deux secondes, sans mur ni porte manquée', () => {
    const m = measureShortcut(track);
    expect(m.gain).toBeGreaterThan(0.9);
    expect(m.gain).toBeLessThan(1.9);
    expect(m.cut.wallHits).toBe(0);
    expect(m.gates.passed).toBe(m.gates.expected);
  });

  it('moins de 70 maillages', () => {
    let n = 0;
    track.root.traverse((o) => void (o instanceof THREE.Mesh && n++));
    expect(n).toBeLessThan(70);
  });
});

describe('Nuit au Lou-vroum — la nuit', () => {
  it('quatre apparitions du cambrioleur, quatre butins, jamais sur la piste', () => {
    expect(new Set(SPOTS.map((s) => s.loot)).size).toBe(4);
    for (const s of SPOTS) expect(Math.abs(track.spline.lateralOf(s.x, s.z)), s.loot).toBeGreaterThan(WALL_HALF_WIDTH + 1);
  });

  it('ronde : fonction du seul temps de course, sur la chaussée, passage toujours libre', () => {
    const at = (t: number): number[] => {
      track.stepObstacles?.(t);
      return (track.movingObstacles ?? []).flatMap((o) => [o.position.x, o.position.y, o.position.z]);
    };
    const first = at(47.3);
    at(3);
    expect(at(47.3)).toEqual(first);
    for (let t = 0; t < 90; t += 0.7) {
      at(t);
      (track.movingObstacles ?? []).forEach((o, i) => {
        const lat = Math.abs(track.spline.lateralOf(o.position.x, o.position.z));
        expect(lat + o.radius, `${ROUNDS[i].kind} à ${t}`).toBeLessThan(8);
        expect(lat + 7.5 - o.radius, 'passage libre').toBeGreaterThan(8);
      });
    }
  });

  it('faisceaux d’alarme : léger frein quand ils sont bas, rien en Conjugaison', () => {
    let low = 0;
    while (beamHeight(0, low) > 1) low += 0.05;
    track.stepObstacles?.(low);
    expect(track.sampleGround(190, BEAMS[0])?.speedMult).toBeCloseTo(BEAM_SPEED_MULT);
    track.setRoadHazards?.(false);
    expect(track.sampleGround(190, BEAMS[0])?.speedMult).toBeCloseTo(1);
    expect((track.movingObstacles ?? []).every((o) => o.position.y < -100)).toBe(true);
    track.setRoadHazards?.(true);
  });
});

describe('Nuit au Lou-vroum — courses', { timeout: 300_000 }, () => {
  for (const difficulty of ['50cc', '100cc', '150cc', 'elysee'] as Difficulty[])
    it(`${difficulty} : huit pilotes, trois tours`, () => {
      const t = createTrack();
      const rm = new RaceManager(new THREE.Scene(), t, { playerCharacterId: 'philippe', difficulty, bots: 7, laps: 3, demo: true, seed: 3 }, { createBotBrain });
      for (let i = 0; i < 280 / FIXED_DT && !rm.racers.every((r) => r.finished); i++) {
        rm.step(FIXED_DT, rm.player.input);
        t.update?.(FIXED_DT, i * FIXED_DT);
      }
      const laps = rm.racers.map((r) => r.finishTime / 3).sort((a, b) => a - b);
      console.info(`${difficulty} : tour moyen ${laps[0].toFixed(1)} à ${laps[laps.length - 1].toFixed(1)} s, replacements ${rm.racers.map((r) => (r.kart as Kart).respawnCount).join(' ')}`);
      for (const r of rm.racers) {
        expect(r.finished, r.character.id).toBe(true);
        expect((r.kart as Kart).respawnCount, r.character.id).toBeLessThanOrEqual(1);
      }
      if (difficulty === '150cc') {
        expect(laps[0]).toBeGreaterThan(45);
        expect(laps[laps.length - 1]).toBeLessThan(60);
      }
    });
});
