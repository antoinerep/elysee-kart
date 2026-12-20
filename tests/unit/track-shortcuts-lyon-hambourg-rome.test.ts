/**
 * Raccourcis signalés de Lyon (traboule), Hambourg (allée des conteneurs) et Rome (Forum de Trajan) :
 * indices posés, tracé praticable (pas d'éjection, pas de mur, pas de respawn), portes de checkpoint
 * franchies dans l'ordre, et gain en ligne idéale entre 0,8 et 2 s (kart 150cc, sans objet ni drift).
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack as createLyon, type LyonTrack } from '../../src/track/cities/lyon';
import { createTrack as createHambourg, type HambourgTrack } from '../../src/track/cities/hambourg';
import { createTrack as createRome, type RomeTrack } from '../../src/track/cities/rome';
import type { TrackData } from '../../src/core/types';
import type { TrackSpline } from '../../src/track/TrackBuilder';
import { CHECKPOINT_MAX_STEP_T } from '../../src/physics/tuning';
import { centerPath, drivePath, extendPath, replayGates } from './helpers/shortcutDrive';

type Built = TrackData & { spline: TrackSpline };

interface Case {
  id: string;
  make: () => Built;
  /** Surface attendue dans le raccourci. */
  surface: string;
}

const CASES: Case[] = [
  { id: 'lyon', make: () => createLyon() as LyonTrack, surface: 'cobbles' },
  { id: 'hambourg', make: () => createHambourg() as HambourgTrack, surface: 'cobbles' },
  { id: 'rome', make: () => createRome() as RomeTrack, surface: 'dirt' },
];

function meshCount(o: THREE.Object3D): number {
  let n = 0;
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh || (c as THREE.Sprite).isSprite) n++;
  });
  return n;
}

/** Ligne de référence la plus rapide sur la piste principale (5 lignes parallèles). */
function bestMainTime(track: Built, s0: number, s1: number): number {
  let best = Infinity;
  for (const lat of [-6, -3, 0, 3, 6]) {
    const r = drivePath(track, centerPath(track.spline, s0, s1, (s) => lat * Math.min(1, (s - s0) / 20, (s1 - s) / 20)));
    if (r.reached && r.respawns === 0) best = Math.min(best, r.time);
  }
  return best;
}

describe.each(CASES)('raccourci signalé — $id', ({ id, make, surface }) => {
  const track = make();
  const L = track.length;
  const sc = track.shortcuts?.[0];

  it('ShortcutInfo renseigné, indices ajoutés (≤ 3 draw calls)', () => {
    expect(track.shortcuts?.length).toBe(1);
    expect(sc).toBeDefined();
    if (!sc) return;
    expect(sc.path.length).toBeGreaterThanOrEqual(2);
    let span = sc.exitT - sc.entryT;
    if (span < 0) span += 1;
    expect(span).toBeGreaterThan(0);
    expect(span).toBeLessThan(0.2);
    // l'entrée est au bord du mur (brèche), hors de la chaussée
    expect(Math.abs(track.spline.lateralOf(sc.entry.x, sc.entry.z))).toBeGreaterThan(track.roadHalfWidth);
    const group = track.root.children.find((c) => c.name.startsWith('shortcut:'));
    expect(group).toBeDefined();
    if (group) expect(meshCount(group)).toBeLessThanOrEqual(3);
    // le milieu du tracé est reconnu par touchShortcuts
    const mid = sc.path[Math.floor(sc.path.length / 2)];
    expect(track.touchShortcuts?.(mid)).toBe(0);
    expect(track.touchShortcuts?.(track.spawn.position)).toBe(-1);
    // surface jouable sur tout le tracé conseillé
    for (const p of sc.path) {
      const g = track.sampleGround(p.x, p.z);
      expect(g).not.toBeNull();
      expect(['road', 'cobbles', 'dirt', 'boost']).toContain(g?.surface);
    }
  });

  it('un kart qui suit le tracé passe sans éjection, portes franchies, gain 0,8–2 s', () => {
    if (!sc) throw new Error('pas de raccourci');
    const sIn = sc.entryT * L;
    let sOut = sc.exitT * L;
    if (sOut < sIn) sOut += L;
    const s0 = sIn - 80;
    const s1 = sOut + 70;
    const ext = extendPath(sc.path, 8, 3);
    const approach = centerPath(track.spline, s0, sIn - 45);
    const leave = centerPath(track.spline, sOut + 40, s1);
    const cut = drivePath(track, [...approach, ...ext.before, ...sc.path, ...ext.after, ...leave]);
    const main = bestMainTime(track, s0, s1);
    const gates = replayGates(track.checkpoints ?? [], cut.ts, CHECKPOINT_MAX_STEP_T);
    const gain = main - cut.time;
    // eslint-disable-next-line no-console
    console.log(
      `[${id}] raccourci « ${sc.name} » : ${cut.time.toFixed(2)} s vs ${main.toFixed(2)} s ⇒ gain ${gain.toFixed(2)} s · murs ${cut.wallHits} · ` +
        `portes ${gates.passed}/${gates.expected} · surfaces ${[...cut.surfaces].join(',')} · saut t max ${cut.maxTJump.toFixed(4)}`,
    );
    expect(cut.reached).toBe(true);
    expect(cut.respawns).toBe(0);
    expect(cut.wallHits).toBe(0);
    expect(cut.surfaces.has(surface)).toBe(true);
    expect(cut.maxTJump).toBeLessThan(CHECKPOINT_MAX_STEP_T / 10);
    expect(gates.expected).toBeGreaterThan(0);
    expect(gates.passed).toBe(gates.expected);
    expect(gain).toBeGreaterThanOrEqual(0.8);
    expect(gain).toBeLessThanOrEqual(2);
  }, 30_000);

  it('update anime les indices sans erreur', () => {
    expect(() => track.update?.(1 / 60, 3.2)).not.toThrow();
  });
});

describe('raccourcis — détails propres aux villes', () => {
  it('Lyon : dalles à chevrons (boost) dans la traboule, pas sur la route principale', () => {
    const t = createLyon();
    const tr = t.lyon.traboule;
    const u = (tr.padU0 + tr.padU1) / 2;
    const p = tr.a.clone().addScaledVector(tr.dir, u).addScaledVector(tr.right, 2);
    expect(t.sampleGround(p.x, p.z)?.surface).toBe('boost');
    const q = tr.a.clone().addScaledVector(tr.dir, tr.len * 0.4).addScaledVector(tr.right, 2);
    expect(t.sampleGround(q.x, q.z)?.surface).toBe('cobbles');
  });

  it('Rome : couloir du Forum hors du corridor principal, murets à ±(4 m − rayon), tambour à l’apex', () => {
    const t = createRome() as RomeTrack;
    const cut = t.forumCut;
    const W = t.wallHalfWidth;
    const mid = cut.pointAt((cut.uWallIn + cut.uWallOut) / 2, -1);
    expect(t.spline.lateralOf(mid.x, mid.z)).toBeGreaterThan(W);
    const g = t.sampleGround(mid.x, mid.z);
    expect(g?.surface).toBe('dirt');
    const limit = W - 0.9;
    expect(Math.abs(t.project(mid).lateral)).toBeLessThan(limit);
    const wall = cut.pointAt((cut.uWallIn + cut.uWallOut) / 2, -(cut.halfWidth - 0.9 + 0.3));
    expect(Math.abs(t.project(wall).lateral)).toBeGreaterThan(limit);
    // t continu et croissant le long du couloir
    let prev = -1;
    for (let k = 1; k < 20; k++) {
      const u = cut.uIn + ((cut.uOut - cut.uIn) * k) / 20;
      const tt = t.project(cut.pointAt(u, 0)).t;
      expect(tt).toBeGreaterThan(prev);
      prev = tt;
    }
    // la chaussée de la place reste la chaussée
    const ven = t.project(cut.pointAt(cut.uWallIn, 0));
    expect(ven.t).toBeGreaterThan(0);
    // aucun bâtiment sur le couloir
    const b = t.root.getObjectByName('romeBuildings') as THREE.InstancedMesh | undefined;
    const m = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    if (b) {
      for (let i = 0; i < b.count; i++) {
        b.getMatrixAt(i, m);
        pos.setFromMatrixPosition(m);
        if (cut.locate(pos.x, pos.z) && cut.u > 0 && cut.u < cut.len) expect(Math.abs(cut.v)).toBeGreaterThan(cut.halfWidth);
      }
    }
  });

  it('Hambourg : le tracé conseillé suit l’axe de l’allée (praticable, murs à ±2 m)', () => {
    const t = createHambourg();
    const sc = t.shortcuts?.[0];
    const a = t.features.alley;
    expect(sc).toBeDefined();
    for (const p of sc?.path ?? []) {
      const v = p.clone().sub(a.origin).dot(a.right);
      expect(Math.abs(v)).toBeLessThan(0.5);
    }
  });
});
