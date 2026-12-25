/**
 * « Le Grand Stade » : noms inventés, étages séparés, volume de roulage libre, raccourci, spectacle fonction du seul
 * temps de course et sans effet sur la chaussée, obstacles contournables, courses de bots.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createBotBrain } from '../../src/ai/BotDriver';
import { RaceManager } from '../../src/core/RaceManager';
import type { Difficulty } from '../../src/core/types';
import type { Kart } from '../../src/physics/Kart';
import { FIXED_DT } from '../../src/physics/tuning';
import { createTrack, meta } from '../../src/track/cities/stade';
import { LAWN_LIFT, lawnUp, LID, LID_THICK, PIT_Y, roofOpen, SECRET, secretDistance, SHOW, WALL_HALF_WIDTH } from '../../src/track/props/stade/layout';
import { JACKS } from '../../src/track/props/stade/show';
import { BOARD, boardState, SIGNS } from '../../src/track/props/stade/signs';
import { measureShortcut } from './helpers/shortcutGain';

const track = createTrack();
const P = new THREE.Vector3();

describe('Le Grand Stade — circuit', { timeout: 120_000 }, () => {
  it('se nomme sans stade, club ni parrain réels', () => {
    expect(meta).toMatchObject({ id: 'stade', name: 'Le Grand Stade' });
    expect(track.name).toBe(meta.name);
    const texts = [track.name, meta.city, ...Object.values(SIGNS).map((s) => s.text), ...BOARD.flatMap((b) => [b[1], b[2]])];
    for (const s of texts) expect(s).not.toMatch(/mauroy|decathlon|losc|dogue|villeneuve|lille|lens|uefa|fifa|ligue|bi[eè]re/i);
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
    const check = (name: string, y: number): void => {
      if (Math.abs(track.spline.lateralOf(P.x, P.z)) > WALL_HALF_WIDTH - 0.3) return;
      const up = y - track.spline.project(P).point.y;
      if (up > 0.25 && up < 4.5) hits.push(`${name} (${P.x.toFixed(0)}, ${y.toFixed(1)}, ${P.z.toFixed(0)})`);
    };
    const m = new THREE.Matrix4();
    track.decor.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      if (/^stade:(gradins|foule)/.test(o.name)) {
        const crowd = o as THREE.InstancedMesh;
        for (let i = 0; i < crowd.instanceMatrix.count; i++) {
          crowd.getMatrixAt(i, m);
          for (const h of [0, 1.4, 2.8]) check(o.name, P.setFromMatrixPosition(m).y + h);
        }
        return;
      }
      if (o.parent !== track.decor || !/^stade:(bati|lueurs|panneaux|tableau|arbitres)/.test(o.name)) return;
      const pos = o.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i += 3) {
        for (let k = 0; k < 3; k++) a[k].fromBufferAttribute(pos, i + k);
        for (let u = 0; u <= 4; u++)
          for (let v = 0; u + v <= 4; v++) {
            P.set(0, 0, 0).addScaledVector(a[0], u / 4).addScaledVector(a[1], v / 4).addScaledVector(a[2], (4 - u - v) / 4);
            check(o.name, P.y);
          }
      }
    });
    expect([...new Set(hits)].slice(0, 14)).toEqual([]);
  });

  it('le raccourci fait gagner une à deux secondes, sans mur ni porte manquée', () => {
    const m = measureShortcut(track);
    expect(m.gain).toBeGreaterThan(0.9);
    expect(m.gain).toBeLessThan(1.9);
    expect(m.cut.wallHits).toBe(0);
    expect(m.gates.passed).toBe(m.gates.expected);
  });

  it('le couloir de la friterie est vide : ni décor ni public à hauteur de kart', () => {
    const [p, m, q] = [new THREE.Vector3(), new THREE.Matrix4(), new THREE.Matrix4()];
    const inside = new Set<string>();
    track.root.updateMatrixWorld(true);
    track.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.name.startsWith('stade:') || /ciel|confettis/.test(o.name)) return;
      const pos = o.geometry.getAttribute('position');
      for (let k = 0; k < (o instanceof THREE.InstancedMesh ? o.count : 1); k++) {
        m.copy(o.matrixWorld);
        if (o instanceof THREE.InstancedMesh) m.multiply((o.getMatrixAt(k, q), q));
        for (let i = 0; i < pos.count; i++) {
          p.fromBufferAttribute(pos, i).applyMatrix4(m);
          if (p.y > 0.35 && p.y < 3.6 && p.z > 303 && p.x < -14 && secretDistance(p.x, p.z) < SECRET.half) inside.add(`${o.name} ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
        }
      }
    });
    expect([...inside]).toEqual([]);
  });

  it('moins de 70 maillages', () => {
    let n = 0;
    track.root.traverse((o) => void (o instanceof THREE.Mesh && n++));
    expect(n).toBeLessThan(70);
  });
});

describe('Le Grand Stade — le spectacle', () => {
  it('toit et demi-pelouse : fonctions du seul temps de course, sans à-coup, finis au premier tour ou presque', () => {
    expect([roofOpen(0), lawnUp(0)]).toEqual([0, 0]);
    expect([roofOpen(SHOW.roof[1]), lawnUp(SHOW.lawn[1])]).toEqual([1, 1]);
    for (let t = 0; t < 70; t += 0.1) {
      expect(lawnUp(t + 0.1)).toBeGreaterThanOrEqual(lawnUp(t));
      expect((lawnUp(t + 0.1) - lawnUp(t)) * LAWN_LIFT).toBeLessThan(0.15);
    }
    track.updateShow?.(90, 1.2, 3);
    expect(track.show.state).toEqual({ roof: 1, lawn: 1 });
    // nouvelle partie, ou retour en arrière d'un replay : tout revient en place
    track.updateShow?.(0, 0, 3);
    expect(track.show.state).toEqual({ roof: 0, lawn: 0 });
    expect(boardState(25)).toBe(boardState(25));
    expect(new Set([0, 15, 25, 40, 60, 75, 85, 98].map(boardState)).size).toBe(BOARD.length);
    expect(boardState(98 + 36)).toBe(boardState(98));
  });

  it('la chaussée ne change pas ; pelouse fermée à plus de 5 m, vérins hors piste', () => {
    const sp = track.spline;
    const read = (): number[] => Array.from({ length: 90 }, (_, i) => track.sampleGround(sp.px[i * 20], sp.pz[i * 20])?.height ?? NaN);
    track.updateShow?.(0, 0, 3);
    const before = read();
    track.updateShow?.(80, 1, 3);
    expect(read()).toEqual(before);
    for (let i = 0; i < sp.n; i++) if (sp.px[i] > LID.x0 && sp.px[i] < LID.x1 && sp.pz[i] < LID.z1 && sp.pz[i] > LID.z0) expect(-LID_THICK - 0.7 - sp.py[i]).toBeGreaterThan(3.9);
    for (const [x, z] of JACKS) {
      expect(Math.abs(sp.lateralOf(x, z)), `vérin ${x}, ${z}`).toBeGreaterThan(WALL_HALF_WIDTH + 2);
      expect(PIT_Y).toBeLessThan(0);
    }
  });

  it('ballon et tondeuse : fonction du seul temps de course, sur la chaussée, passage toujours libre', () => {
    const at = (t: number): number[] => {
      track.stepObstacles?.(t);
      return (track.movingObstacles ?? []).flatMap((o) => [o.position.x, o.position.y, o.position.z]);
    };
    const first = at(47.3);
    at(3);
    expect(at(47.3)).toEqual(first);
    for (let t = 0; t < 90; t += 0.3) {
      at(t);
      for (const o of track.movingObstacles ?? []) {
        const lat = Math.abs(track.spline.lateralOf(o.position.x, o.position.z));
        expect(lat + o.radius).toBeLessThan(8);
        expect(lat + 7.5 - o.radius, 'passage libre').toBeGreaterThan(5);
        expect(o.soft).toBeDefined();
      }
    }
  });
});

describe('Le Grand Stade — courses', { timeout: 300_000 }, () => {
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
