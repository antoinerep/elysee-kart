/**
 * Lyon v2 (retouches visuelles) : fronts bâtis continus, façades peintes, petit centre du
 * Vieux-Lyon (Saint-Jean, palais aux 24 colonnes, Tour Rose), lumière dorée, budgets.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack } from '../../src/track/cities/lyon';
import { triangleCount } from '../../src/track/props/lyon/kit';
import { CATHEDRAL, PALAIS, TOUR_ROSE, VIEUX_LYON_KEEP_OUT } from '../../src/track/props/lyon/vieuxLyon';

const day = createTrack();
const night = createTrack({ variant: 'night' });
const W = day.wallHalfWidth;

describe('Lyon v2 — ville et petit centre', () => {
  it('fronts bâtis continus (quais, rues) et îlots de remplissage', () => {
    expect(day.lyon.rowBuildingCount).toBeGreaterThan(200);
    expect(day.lyon.buildingCount).toBeGreaterThan(day.lyon.rowBuildingCount);
  });

  it('façades peintes : au moins 18 écritures, tous les quartiers présents', () => {
    const cells = new Set(day.lyon.decor.ville.maisons.map((m) => m.cell));
    expect(cells.size).toBeGreaterThanOrEqual(18);
    for (const k of ['presqu', 'bouchon', 'saint', 'canut', 'gauche', 'colline', 'fresque']) expect([...cells].some((c) => c.startsWith(k)), k).toBe(true);
  });

  it('petit centre du Vieux-Lyon : hors piste (marge ≥ 2 m derrière le mur), sans immeuble dedans', () => {
    for (const k of VIEUX_LYON_KEEP_OUT) {
      for (const [x, z] of [
        [k.x0, k.z0],
        [k.x1, k.z0],
        [k.x1, k.z1],
        [k.x0, k.z1],
      ] as const) {
        expect(Math.abs(day.spline.lateralOf(x, z))).toBeGreaterThan(W + 2);
      }
    }
    for (const p of [CATHEDRAL, PALAIS, TOUR_ROSE]) expect(Math.abs(day.spline.lateralOf(p.x, p.z))).toBeGreaterThan(W + 8);
    for (const p of day.lyon.decor.ville.maisons)
      for (const k of VIEUX_LYON_KEEP_OUT) expect(p.x > k.x0 && p.x < k.x1 && p.z > k.z0 && p.z < k.z1).toBe(false);
  });

  it('lumière dorée de jour (soleil chaud), nuit : façades éclairées', () => {
    const sun = new THREE.Color(day.environment!.light!.sunColor);
    expect(sun.r).toBeGreaterThan(sun.b);
    expect(day.lyon.facadeMaterial.emissive.getHex()).toBe(0);
    expect(night.lyon.facadeMaterial.emissive.getHex()).toBeGreaterThan(0);
    expect(night.lyon.night!.lampPools).toBe(night.lyon.lampSpots.length);
  });

  it('budgets : ≤ 45 maillages de jour (secteurs compris), ≤ 170 k triangles de jour et de nuit', () => {
    let meshes = 0;
    day.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++;
    });
    const tDay = triangleCount(day.root);
    const tNight = triangleCount(night.root);
    // eslint-disable-next-line no-console
    console.log(`[lyon v2] maillages=${meshes}, triangles jour=${tDay}, nuit=${tNight}, immeubles=${day.lyon.buildingCount} (rangées ${day.lyon.rowBuildingCount})`);
    expect(meshes).toBeLessThanOrEqual(45);
    expect(tDay).toBeLessThanOrEqual(170_000);
    expect(tNight).toBeLessThanOrEqual(170_000);
  });
});
