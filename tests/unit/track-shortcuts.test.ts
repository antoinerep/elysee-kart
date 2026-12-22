/**
 * Raccourcis signalés — circuit d'essai, Lille, Paris, Monistrol (retour PO « des raccourcis avec des
 * indices pour les trouver ») + vol plané des gorges de Monistrol.
 *
 * Pour chaque circuit : indices installés (≤ 3 draw calls), tracé praticable (sol jouable, entre les
 * butées), kart simulé qui suit le tracé sans mur ni respawn, gain 0.8–2 s face au tracé principal
 * (même pilote : poursuite pure + vitesse selon la courbure), tour complet par le raccourci valide
 * (logique de portes du RaceManager).
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { ShortcutInfo, TrackData } from '../../src/core/types';
import type { BuiltTrack } from '../../src/track/TrackBuilder';
import { KART_RADIUS } from '../../src/physics/tuning';
import { createTestTrack } from '../../src/track/testTrack';
import { createTrack as createLille } from '../../src/track/cities/lille';
import { createTrack as createParis } from '../../src/track/cities/paris';
import { createTrack as createMonistrol, MARMITE_JUMP_LAUNCH_UP } from '../../src/track/cities/monistrol';
import { centerPath, densify, gatesPassed, pilot, smooth } from './helpers/shortcutPilot';

interface Case {
  id: string;
  make: () => TrackData;
  /** Côté de l'entrée (signe du latéral d'approche). */
  side: 1 | -1;
  /** Surface attendue dans le raccourci. */
  surface: string;
}

const CASES: Case[] = [
  { id: 'essai', make: createTestTrack, side: 1, surface: 'dirt' },
  { id: 'lille', make: createLille, side: -1, surface: 'dirt' },
  { id: 'paris', make: createParis, side: -1, surface: 'boost' },
  { id: 'monistrol', make: createMonistrol, side: -1, surface: 'water' },
];

/** Tracé « raccourci » : ligne centrale → glissement vers l'entrée → raccourci → retour au centre. */
function shortcutRoute(track: BuiltTrack, sc: ShortcutInfo, side: number, s0: number, s1: number): THREE.Vector3[] {
  const L = track.length;
  const sIn = sc.entryT * L;
  let sOut = sc.exitT * L;
  if (sOut < sIn) sOut += L;
  const pre = centerPath(track.spline, s0, sIn - 10, (s) => side * 4 * Math.max(0, Math.min(1, (s - (sIn - 40)) / 28)));
  const post = centerPath(track.spline, sOut + 10, s1, (s) => side * 4 * Math.max(0, 1 - (s - (sOut + 10)) / 28));
  return smooth(densify([...pre, ...sc.path, ...post], 1), 3, 2);
}

function hintMeshes(track: TrackData): number {
  let n = 0;
  track.root.traverse((o) => {
    if (o.name.startsWith('shortcut:') && ((o as THREE.Mesh).isMesh || (o as THREE.Sprite).isSprite)) n++;
  });
  return n;
}

describe.each(CASES)('raccourci $id', ({ make, side, surface, id }) => {
  const track = make() as BuiltTrack;
  const L = track.length;
  const sc = track.shortcuts?.[0] as ShortcutInfo;

  it('indices installés : ShortcutInfo, ≤ 3 draw calls, update/touch', () => {
    expect(track.shortcuts?.length).toBe(1);
    expect(sc.path.length).toBeGreaterThanOrEqual(2);
    expect(sc.name.length).toBeGreaterThan(0);
    expect(hintMeshes(track)).toBeLessThanOrEqual(3);
    expect(() => track.update?.(1 / 60, 3)).not.toThrow();
    const mid = sc.path[Math.floor(sc.path.length / 2)];
    expect(track.touchShortcuts?.(mid)).toBe(0);
    expect(track.touchShortcuts?.(track.spawn.position)).toBe(-1);
    // fil d'Ariane : 5–7 tracts
    const tracts = track.root.getObjectByName('shortcut:tracts') as THREE.InstancedMesh;
    expect(tracts.count).toBeGreaterThanOrEqual(5);
    expect(tracts.count).toBeLessThanOrEqual(7);
    // entrée/sortie dans l'ordre de la course, raccourci plus court que la route
    let dT = sc.exitT - sc.entryT;
    if (dT < 0) dT += 1;
    expect(dT).toBeGreaterThan(0);
    expect(dT).toBeLessThan(0.2);
    let len = 0;
    for (let i = 1; i < sc.path.length; i++) len += sc.path[i].distanceTo(sc.path[i - 1]);
    expect(len).toBeLessThan(dT * L);
  });

  it('tracé praticable : sol jouable et entre les butées tout du long', () => {
    const pts = densify(sc.path, 0.5);
    const limit = track.wallHalfWidth - KART_RADIUS;
    const seen = new Set<string>();
    for (const p of pts) {
      const g = track.sampleGround(p.x, p.z);
      expect(g).not.toBeNull();
      seen.add(g!.surface);
      expect(Math.abs(track.project(p).lateral)).toBeLessThan(limit);
    }
    expect(seen.has(surface)).toBe(true);
  });

  it('kart simulé : passe sans mur ni respawn, gain 0.8–2 s, surface lente', () => {
    const sIn = sc.entryT * L;
    let sOut = sc.exitT * L;
    if (sOut < sIn) sOut += L;
    const s0 = sIn - 90;
    const s1 = sOut + 70;
    const route = shortcutRoute(track, sc, side, s0, s1);
    const r = pilot(track, route, { startSpeed: 24, latAcc: 20 });
    // Ligne principale de référence (centre lissé)
    const main = pilot(make(), smooth(densify(centerPath(track.spline, s0, s1), 1), 8, 3), { startSpeed: 24, latAcc: 20 });
    const gain = main.time - r.time;
    console.info(
      `[raccourci ${id}] ${sc.name} : route ${(sOut - sIn).toFixed(0)} m, principal ${main.time.toFixed(2)} s, raccourci ${r.time.toFixed(2)} s, gain ${gain.toFixed(2)} s, murs ${r.wallHits}, surfaces ${[...r.surfaces].join('/')}`,
    );
    expect(r.reached).toBe(true);
    expect(r.respawns).toBe(0);
    expect(r.wallHits).toBe(0);
    expect(main.reached).toBe(true);
    expect(r.surfaces.has(surface)).toBe(true);
    expect(gain).toBeGreaterThan(0.8);
    expect(gain).toBeLessThan(2);
    expect(r.maxTJump).toBeLessThan(0.02);
  });

  it('tour complet par le raccourci : toutes les portes franchies dans l’ordre', () => {
    const sIn = sc.entryT * L;
    let sOut = sc.exitT * L;
    if (sOut < sIn) sOut += L;
    const route = shortcutRoute(track, sc, side, 6, L + 25);
    const r = pilot(track, route, { startSpeed: 20, latAcc: 20, maxTime: 150 });
    expect(r.reached).toBe(true);
    expect(r.respawns).toBe(0);
    const gates = track.checkpoints ?? [];
    expect(gates.length).toBeGreaterThan(5);
    // départ juste après la ligne : porte 1 attendue ; la boucle se ferme sur la porte 0
    expect(gatesPassed(gates, r.ts, 1)).toBe(gates.length);
  });
});

describe('Monistrol — vol plané des gorges du Bilhard', () => {
  const track = createMonistrol() as BuiltTrack;
  const L = track.length;
  const big = track.resolvedRamps.reduce((a, b) => (b.launchUp > a.launchUp ? b : a));

  it('vol de 2 à 4 s en 150cc sans rien faire, réception sur la piste, sans respawn', () => {
    expect(big.launchUp).toBe(MARMITE_JUMP_LAUNCH_UP);
    for (const v0 of [22, 28]) {
      let airStart = -1;
      let longest = 0;
      let landing: THREE.Vector3 | null = null;
      let wasAir = false;
      const r = pilot(track, centerPath(track.spline, big.s0 - 80, big.s0 + 140), {
        startSpeed: v0,
        latAcc: 20,
        onStep: (k, time) => {
          if (k.airborne && !wasAir) airStart = time;
          if (!k.airborne && wasAir && time - airStart > longest) {
            longest = time - airStart;
            landing = k.position.clone();
          }
          wasAir = k.airborne;
        },
      });
      expect(r.respawns).toBe(0);
      expect(r.reached).toBe(true);
      expect(longest).toBeGreaterThanOrEqual(2);
      expect(longest).toBeLessThanOrEqual(4);
      const land = landing as unknown as THREE.Vector3;
      const g = track.sampleGround(land.x, land.z);
      expect(['cobbles', 'road']).toContain(g?.surface);
      const pr = track.project(land);
      expect(Math.abs(pr.lateral)).toBeLessThan(track.roadHalfWidth);
      expect(pr.t * L - big.s0).toBeGreaterThan(30);
      console.info(`[monistrol] saut à ${v0} m/s : vol ${longest.toFixed(2)} s, réception à ${(pr.t * L - big.s0).toFixed(0)} m, latéral ${pr.lateral.toFixed(1)} m (${g?.surface})`);
    }
  });
});
