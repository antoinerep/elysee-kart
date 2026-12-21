/**
 * Lyon v2 (retouches visuelles) : fronts bâtis continus, façades procédurales, petit centre du
 * Vieux-Lyon (Saint-Jean, palais aux 24 colonnes, Tour Rose), lumière dorée, budgets.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack } from '../../src/track/cities/lyon';
import { triangleCount } from '../../src/track/props/lyon/kit';
import { BUILDING_BUDGET } from '../../src/track/props/lyon/city';
import { FacadeKind, type FacadeMaterial } from '../../src/track/props/lyon/facades';
import { CATHEDRAL, PALAIS, TOUR_ROSE, VIEUX_LYON_KEEP_OUT } from '../../src/track/props/lyon/vieuxLyon';

const day = createTrack();
const night = createTrack({ variant: 'night' });
const W = day.wallHalfWidth;

describe('Lyon v2 — ville et petit centre', () => {
  it('fronts bâtis continus (quais, rues) + îlots, dans le budget d’instances', () => {
    expect(day.lyon.rowBuildingCount).toBeGreaterThan(200);
    expect(day.lyon.buildingCount).toBeLessThanOrEqual(BUILDING_BUDGET);
    expect(day.lyon.buildingCount).toBeGreaterThan(day.lyon.rowBuildingCount);
  });

  it('façades procédurales : attribut de style par instance, 4 écritures présentes', () => {
    const b = day.root.getObjectByName('lyon:buildings') as THREE.InstancedMesh;
    const st = b.geometry.getAttribute('aStyle') as THREE.InstancedBufferAttribute;
    expect(st).toBeDefined();
    expect(st.itemSize).toBe(4);
    const kinds = new Set<number>();
    for (let i = 0; i < b.count; i++) {
      kinds.add(st.getX(i));
      expect(st.getZ(i)).toBeGreaterThanOrEqual(0); // mur enterré sous le sol (pentes)
    }
    for (const k of Object.values(FacadeKind)) expect(kinds.has(k)).toBe(true);
    // une boîte sans dessous : 10 triangles par immeuble
    expect(b.geometry.getAttribute('position').count / 3).toBe(10);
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
    const b = day.root.getObjectByName('lyon:buildings') as THREE.InstancedMesh;
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    for (let i = 0; i < b.count; i++) {
      b.getMatrixAt(i, m);
      p.setFromMatrixPosition(m);
      for (const k of VIEUX_LYON_KEEP_OUT) expect(p.x > k.x0 && p.x < k.x1 && p.z > k.z0 && p.z < k.z1).toBe(false);
    }
  });

  it('lumière dorée de jour (soleil chaud), nuit : fenêtres allumées par le shader', () => {
    const sun = new THREE.Color(day.environment!.light!.sunColor);
    expect(sun.r).toBeGreaterThan(sun.b);
    const dm = day.lyon.facadeMaterial as FacadeMaterial;
    const nm = night.lyon.facadeMaterial as FacadeMaterial;
    expect(dm.userData.night.value).toBe(0);
    expect(nm.userData.night.value).toBe(1);
    expect(night.lyon.night!.lampPools).toBe(night.lyon.lampSpots.length);
  });

  it('budgets : ≤ 16 maillages de jour, < 140 k triangles (jour) et < 155 k (nuit)', () => {
    let meshes = 0;
    day.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++;
    });
    const tDay = triangleCount(day.root);
    const tNight = triangleCount(night.root);
    // eslint-disable-next-line no-console
    console.log(`[lyon v2] maillages=${meshes}, triangles jour=${tDay}, nuit=${tNight}, immeubles=${day.lyon.buildingCount} (rangées ${day.lyon.rowBuildingCount})`);
    expect(meshes).toBeLessThanOrEqual(16);
    expect(tDay).toBeLessThan(140_000);
    expect(tNight).toBeLessThan(155_000);
  });
});
