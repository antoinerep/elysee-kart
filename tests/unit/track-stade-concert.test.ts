/**
 * Le Grand Stade, « Soir de concert » : tracé inchangé, plus rien du match, vagues de basses annoncées et identiques pour tous,
 * petit bond et boost si elles sont bien prises, simple tremblement sinon, plus doux en 50cc et avec l'aide ; lumières calmes ;
 * bots qui bouclent au même rythme ; stade normal intact après le concert.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createBotBrain } from '../../src/ai/BotDriver';
import { RaceManager } from '../../src/core/RaceManager';
import type { KartInput } from '../../src/core/types';
import { bassCue } from '../../src/physics/bass';
import { Kart } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';
import { createTrack as create, type StadeTrack } from '../../src/track/cities/stade';
import { BASS_SITES } from '../../src/track/props/stade/bass';
import { toneAt } from '../../src/track/props/stade/concert';
import { CONCERT_BOARD, CONCERT_SIGNS, SCREENS } from '../../src/track/props/stade/concertArt';
import { BOARD } from '../../src/track/props/stade/signs';

const normal = create();
const track = create({ variant: 'concert' });
const L = track.length;
const sp = track.spline;
const GO: KartInput = { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false };
const names = (t: StadeTrack): string[] => {
  const out: string[] = [];
  t.root.traverse((o) => void ((o as THREE.Mesh).isMesh && out.push(o.name)));
  return out;
};
const DIFFS = ['50cc', '100cc', '150cc', 'elysee'] as const;

/** Kart au milieu de la portion `i`, à la rencontre d'une vague ; `press` : saut demandé tant de secondes avant le front (instant du contact relevé d'abord sans sauter). */
function meet(i: number, press: number | null, difficulty: '50cc' | '150cc', assisted = false, hit = press === null ? 0 : meet(i, null, difficulty, assisted).hit): { hit: number; kart: Kart; lost: number; after: number; top: number; boosted: boolean } {
  const w = track.bass!.waves[i];
  const s = ((w.from + w.to) / 2) * L;
  const [p, t, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let time = 20;
  do track.stepObstacles!((time += T.FIXED_DT));
  while (!(w.front > 0 && w.front < 2) && time < 40);
  sp.frameAt(s - 8, p, t, r);
  const k = new Kart(track, { difficulty });
  k.assisted = assisted;
  k.reset(new THREE.Vector3(p.x, sp.surfaceY(s - 8, 0), p.z), Math.atan2(t.x, t.z));
  k.velocity.copy(t).multiplyScalar(12);
  k.speed = 12;
  k.protectTime = 0;
  // `lost` : part de vitesse perdue au pas de la secousse ; `after` : vitesse juste après (la suite dépend du virage)
  let [lost, after, top, boosted, met] = [0, 0, 0, false, 0];
  for (let n = 0; n < 2.4 / T.FIXED_DT; n++) {
    track.stepObstacles!((time += T.FIXED_DT));
    const gap = Math.hypot(k.position.x - w.x, k.position.z - w.z) - w.front;
    if (w.front > 0 && !met && Math.abs(gap) <= T.BASS_HALF_BAND) met = n;
    const at = press === null ? Infinity : hit - Math.round(press / T.FIXED_DT);
    const before = k.velocity.length();
    const bad = k.bassBadCount;
    k.step(T.FIXED_DT, { ...GO, drift: n >= at && n < at + 8 });
    if (k.bassBadCount > bad) [lost, after] = [1 - k.velocity.length() / before, k.velocity.length()];
    top = Math.max(top, k.position.y - sp.surfaceY(k.trackT * L, k.lateral));
    boosted ||= k.boostTime > 0;
  }
  return { hit: met, kart: k, lost, after, top, boosted };
}

describe('Le Grand Stade — soir de concert', { timeout: 180_000 }, () => {
  it('même tracé, mêmes éléments de jeu ; le match est fini, le stade normal revient intact', () => {
    expect(track.variant).toBe('concert');
    expect(L).toBe(normal.length);
    for (const k of ['itemBoxes', 'boostPads', 'checkpoints', 'ramps', 'gridSlots', 'environment'] as const) expect(track[k]).toEqual(normal[k]);
    const n = names(track);
    for (const gone of ['stade:arbitres', 'stade:cartons', 'stade:mascotte', 'stade:ballon', 'stade:tondeuse']) {
      expect(n).not.toContain(gone);
      expect(names(normal)).toContain(gone);
    }
    for (const here of ['stade:groupe', 'stade:ecrans', 'stade:lampes', 'stade:membranes', 'stade:basses', 'stade:boule', 'stade:caisse']) expect(n).toContain(here);
    const again = create(); // construit après le concert : rien ne déteint
    expect(again.bass).toBeUndefined();
    expect(names(again)).toEqual(names(normal));
    for (const name of ['stade:bati:pelouse', 'stade:gradins:pres:0', 'stade:panneaux', 'stade:bati:village']) {
      const geo = (t: StadeTrack): THREE.BufferGeometry => (t.root.getObjectByName(name) as THREE.Mesh).geometry;
      expect(geo(again).getAttribute('position').array, name).toEqual(geo(normal).getAttribute('position').array);
      const tint = (t: StadeTrack): string => ((t.root.getObjectByName(name) as THREE.Mesh).material as THREE.MeshToonMaterial).color.getHexString();
      expect(tint(again), name).toBe(tint(normal));
    }
    let tris = 0;
    track.root.traverse((o) => {
      const m = o as THREE.InstancedMesh;
      if (m.isMesh) tris += ((m.geometry.index ?? m.geometry.getAttribute('position')).count / 3) * (m.isInstancedMesh ? m.count : 1);
    });
    console.info(`[concert] ${n.length} maillages (normal ${names(normal).length}), ${Math.round(tris)} triangles`);
    expect(n.length).toBeLessThan(90);
  });

  it('scène, enceintes et stands hors de la chaussée et du passage des karts', () => {
    track.updateShow!(0, 0, 3);
    const v = new THREE.Vector3();
    for (const name of ['stade:demi-pelouse', 'stade:membranes']) {
      const g = track.root.getObjectByName(name)!;
      g.updateMatrixWorld(true);
      g.traverse((o) => {
        const m = o as THREE.InstancedMesh;
        if (!m.isMesh || o.name === 'stade:lueurs:demi-pelouse') return; // halo de la fosse, déjà là sans concert
        const p = m.geometry.getAttribute('position');
        const im = new THREE.Matrix4();
        for (let i = 0; i < (m.isInstancedMesh ? m.count : 1); i++)
          for (let k = 0; k < p.count; k += 3) {
            v.fromBufferAttribute(p, k);
            if (m.isInstancedMesh) v.applyMatrix4((m.getMatrixAt(i, im), im));
            v.applyMatrix4(m.matrixWorld);
            const q = track.project(v);
            const h = v.y - q.point.y;
            if (Math.abs(q.lateral) < track.wallHalfWidth) expect(h > 5 || h < -0.5, `${m.name} ${v.toArray().map(Math.round)}`).toBe(true);
          }
      });
    }
  });

  it('vagues : fonction pure du temps, annoncées 1,5 s avant, sur le temps, calmes au départ', () => {
    const other = create({ variant: 'concert' });
    const [a, b] = [track.bass!.waves, other.bass!.waves];
    expect(a).toHaveLength(BASS_SITES.length);
    const heard = a.map(() => 0);
    const warned = a.map(() => 0);
    for (let k = 0; k < 60 * 120; k++) {
      const time = k / 120;
      track.stepObstacles!(time);
      if (k % 11 === 0) {
        other.stepObstacles!(time * 2.3);
        other.stepObstacles!(time);
        expect(b).toEqual(a);
      }
      a.forEach((w, i) => {
        warned[i] = w.warn > 0 ? warned[i] + 1 / 120 : 0;
        if (time < T.BASS_CALM_START) expect(w.warn).toBe(0);
        if (w.front >= w.near && w.front < w.near + T.BASS_SPEED / 120) {
          heard[i]++;
          expect(warned[i]).toBeGreaterThan(T.BASS_WARN - 0.03);
        }
      });
    }
    for (const n of heard) expect(n).toBeGreaterThanOrEqual(13);
    expect((T.BASS_PERIOD * T.CONCERT_BPM) / 60 % 4).toBe(0); // un nombre entier de mesures
    // aucune vague au pied d'un tremplin
    for (const r of track.ramps) for (const w of a) expect(track.project(r.position).t < w.from || track.project(r.position).t > w.to).toBe(true);
    track.setRoadHazards!(false);
    track.stepObstacles!(30);
    for (const w of a) expect(w.warn).toBe(0);
    track.setRoadHazards!(true);
  });

  it('bien prise : petit bond puis boost ; mal prise : tremblement, sans arrêt ni tête-à-queue ; plus doux en 50cc et avec l’aide', () => {
    for (let i = 0; i < BASS_SITES.length; i++) {
      const good = meet(i, 0.12, '150cc');
      expect(good.kart.bassGoodCount, `site ${i}`).toBe(1);
      expect(good.boosted).toBe(true);
      expect(good.top).toBeGreaterThan(0.25);
      expect(good.top).toBeLessThan(0.9);
      const bad = meet(i, null, '150cc');
      expect(bad.kart.bassBadCount, `site ${i}`).toBe(1);
      expect(bad.kart.spinoutTime).toBe(0);
      expect(bad.lost).toBeGreaterThan(0.03);
      expect(bad.lost).toBeLessThan(0.1);
      expect(bad.after).toBeGreaterThan(7); // parti à 12 m/s dans un virage pris tout droit
      for (const k of [meet(i, null, '50cc'), meet(i, null, '150cc', true)]) expect(k.lost).toBeLessThan(0.02);
    }
    // trop tôt pour 150cc, encore bon avec l'aide
    expect(meet(0, 0.7, '150cc').kart.bassGoodCount).toBe(0);
    expect(meet(0, 0.7, '150cc', true).kart.bassGoodCount).toBe(1);
    expect(meet(0, 0.7, '50cc').kart.bassGoodCount).toBe(1);
  });

  it('annonce au joueur : seulement devant la vague, puis « Saute ! »', () => {
    const w = track.bass!.waves[1];
    const p = track.centerline.getPointAt((w.from + w.to) / 2);
    const seen = new Set<number>();
    for (let k = 0; k < 600; k++) {
      track.stepObstacles!(20 + k / 120);
      seen.add(bassCue(track, { trackT: (w.from + w.to) / 2, position: p }));
      expect(bassCue(track, { trackT: 0, position: p })).toBe(0);
    }
    expect([...seen].sort()).toEqual([0, 1, 2]);
    expect(bassCue(normal, { trackT: 0.2, position: p })).toBe(0);
  });

  it('lumières : au plus une couleur par seconde, en fondu ; quatre fois moins en mouvements réduits', () => {
    for (const calm of [false, true]) {
      let changes = 0;
      let last = 0;
      for (let k = 1; k <= 24 * 120; k++) {
        const v = toneAt(k / 120, calm);
        const d = (v - last + 4) % 4;
        expect(Math.min(d, 4 - d)).toBeLessThan(0.05); // jamais de saut
        if (Math.floor(v) !== Math.floor(last)) changes++;
        last = v;
      }
      expect(changes / 24).toBeLessThanOrEqual(calm ? 0.5 : 2);
    }
    expect(CONCERT_BOARD.map((b) => b[0])).toEqual(BOARD.map((b) => b[0]));
    expect(SCREENS).toBe(8);
    for (const s of Object.values(CONCERT_SIGNS)) expect(s.text).not.toMatch(/PANTOUFLES|MOUSTACHES|BUT |BALLON|bière|vin\b/i);
  });

  it('bots (8 karts, 3 tours, 4 difficultés) : même rythme que le stade normal à 5 % près, sans chute répétée', () => {
    for (const difficulty of DIFFS) {
      const lap: number[] = [];
      for (const t of [normal, track]) {
        const rm = new RaceManager(new THREE.Scene(), t, { playerCharacterId: 'philippe', difficulty, bots: 7, laps: 3, demo: true, seed: 3 }, { createBotBrain });
        for (let k = 0; rm.phase !== 'finished' && k < 330 / T.FIXED_DT; k++) rm.step(T.FIXED_DT, GO);
        expect(rm.phase).toBe('finished');
        const karts = rm.racers.map((r) => r.kart as Kart);
        lap.push(rm.racers.reduce((a, r) => a + r.finishTime / 3, 0) / rm.racers.length);
        expect(Math.max(...karts.map((k) => k.respawnCount))).toBeLessThanOrEqual(1);
        if (t === track) {
          const sum = (f: (k: Kart) => number): number => karts.reduce((a, k) => a + f(k), 0);
          console.info(`[concert] ${difficulty} : tour ${lap[0].toFixed(1)} s → ${lap[1].toFixed(1)} s ; vagues bien prises ${sum((k) => k.bassGoodCount)}, mal ${sum((k) => k.bassBadCount)} ; remises ${sum((k) => k.respawnCount)}`);
          expect(sum((k) => k.bassGoodCount)).toBeGreaterThan(8);
        }
        rm.dispose();
      }
      expect(Math.abs(lap[1] / lap[0] - 1)).toBeLessThan(0.05);
    }
  });
});
