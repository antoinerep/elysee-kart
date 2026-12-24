import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DISK, cheaperPcf } from '../../src/render/shadowShader';
import { LIGHT_OFFSET, SHADOW_HALF, SHADOW_MAP, focusShadow } from '../../src/render/shadowFocus';
import { batteryLow, shouldOfferEco } from '../../src/ui/EcoPrompt';

describe('ombres', () => {
  it('le code de three r187 est reconnu et remplacé (à revoir si three est mis à jour)', () => {
    const out = cheaperPcf(THREE.ShaderChunk.shadowmap_pars_fragment);
    expect(out).not.toBeNull();
    expect(out).toContain('mat2 rot');
    expect(cheaperPcf('void main() {}')).toBeNull();
    for (const [x, y] of DISK) expect(Math.hypot(x, y)).toBeLessThanOrEqual(1);
  });

  it('zone : en avant du kart, centre calé sur la grille de texels', () => {
    const sun = new THREE.DirectionalLight();
    const c = sun.shadow.camera;
    c.left = c.bottom = -SHADOW_HALF;
    c.right = c.top = SHADOW_HALF;
    sun.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
    const texel = (2 * SHADOW_HALF) / SHADOW_MAP;
    const at = new THREE.Vector3(12.3, 1, -40.7);
    focusShadow(sun, at, new THREE.Vector3(0, -0.4, 2), 10);
    expect(sun.target.position.distanceTo(new THREE.Vector3(12.3, 1, -30.7))).toBeLessThan(texel);
    expect(sun.position.clone().sub(sun.target.position).distanceTo(LIGHT_OFFSET)).toBeLessThan(1e-9);
    // un déplacement inférieur au texel ne bouge pas la zone, sauf franchissement d'une ligne de la grille
    const p0 = sun.target.position.clone();
    focusShadow(sun, at.clone().add(new THREE.Vector3(texel * 5, 0, 0)), new THREE.Vector3(0, -0.4, 2), 10);
    const right = new THREE.Vector3().setFromMatrixColumn(new THREE.Matrix4().lookAt(LIGHT_OFFSET, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), 0);
    const steps = sun.target.position.clone().sub(p0).dot(right) / texel;
    expect(Math.abs(steps - Math.round(steps))).toBeLessThan(1e-3);
  });
});

it('économie de batterie : proposée débranché et sous 30 %, une seule fois', () => {
  expect(shouldOfferEco({ charging: false, level: 0.25 }, false, false)).toBe(true);
  expect(shouldOfferEco({ charging: true, level: 0.25 }, false, false)).toBe(false);
  expect(shouldOfferEco({ charging: false, level: 0.6 }, false, false)).toBe(false);
  expect(shouldOfferEco({ charging: false, level: 0.25 }, true, false)).toBe(false);
  expect(shouldOfferEco({ charging: false, level: 0.25 }, false, true)).toBe(false);
  expect(batteryLow({ charging: false, level: 0.2 })).toBe(true);
  expect(batteryLow({ charging: false, level: 0.21 })).toBe(false);
  expect(batteryLow({ charging: true, level: 0.1 })).toBe(false);
  expect(batteryLow(null)).toBe(false); // Safari, Firefox : niveau inconnu
});
