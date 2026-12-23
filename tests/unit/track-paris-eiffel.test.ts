import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createParisTrack } from '../../src/track/cities/paris';
import { EIFFEL, eiffelHalfWidth, eiffelLegSide } from '../../src/track/props/paris/eiffel';
import { FACADE_HEIGHT, facadeModuleGeometry } from '../../src/track/props/paris/facade';

const track = createParisTrack();
const tri = (g: THREE.BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

/** Draw calls et triangles d'un sous-arbre (niveau 0 des LOD). */
function budget(root: THREE.Object3D): { calls: number; tris: number } {
  let calls = 0;
  let tris = 0;
  const visit = (o: THREE.Object3D): void => {
    if (o instanceof THREE.LOD) {
      visit(o.levels[0].object);
      return;
    }
    const m = o as THREE.InstancedMesh;
    if ((m as THREE.Mesh).isMesh) {
      calls++;
      tris += tri(m.geometry) * (m.isInstancedMesh ? m.count : 1);
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
  return { calls, tris };
}

describe('Paris — Tour Eiffel et îlots haussmanniens', () => {
  const tower = track.root.getObjectByName('tourEiffel') as THREE.LOD;

  it('tour Eiffel : ≤ 6 draw calls, ≤ 12 k triangles, LOD à 2 niveaux', () => {
    expect(tower).toBeInstanceOf(THREE.LOD);
    expect(tower.levels.length).toBe(2);
    const b = budget(tower);
    expect(b.calls).toBeLessThanOrEqual(6);
    expect(b.tris).toBeLessThanOrEqual(12_000);
    // treillis texturé (uv) + structure pleine
    const lattice = tower.getObjectByName('eiffelLattice') as THREE.Mesh;
    expect(lattice.geometry.getAttribute('uv')).toBeDefined();
  });

  it('proportions : étages à 57,6 / 115,7 / 276 m sur 330 m, profil évasé concave', () => {
    const k = EIFFEL.height / 330;
    expect(EIFFEL.floor1 / k).toBeCloseTo(57.6, 0);
    expect(EIFFEL.floor2 / k).toBeCloseTo(115.7, 0);
    expect(EIFFEL.floor3 / k).toBeCloseTo(276, 0);
    // demi-largeur décroissante, pente qui s'adoucit en montant (évasement de la base)
    let prev = Infinity;
    let prevSlope = Infinity;
    for (let y = 0; y <= EIFFEL.lantern; y += 4) {
      const h = eiffelHalfWidth(y);
      expect(h).toBeLessThan(prev);
      const slope = eiffelHalfWidth(y) - eiffelHalfWidth(y + 4);
      expect(slope).toBeLessThanOrEqual(prevSlope + 0.05);
      prev = h;
      prevSlope = slope;
    }
    // base ≈ 3,5 × la largeur au 2e étage (125 m vs ≈ 40 m réels)
    expect(eiffelHalfWidth(0) / eiffelHalfWidth(EIFFEL.floor2)).toBeGreaterThan(3);
    // les piliers se rejoignent au 2e étage
    expect(eiffelLegSide(EIFFEL.floor2)).toBeCloseTo(eiffelHalfWidth(EIFFEL.floor2), 3);
  });

  it('la piste passe entre les piliers (pas de pilier sur la chaussée)', () => {
    const p = new THREE.Vector3();
    tower.getWorldPosition(p);
    const pr = track.project(p);
    expect(Math.abs(pr.lateral)).toBeLessThan(1);
    const inner = eiffelHalfWidth(0.5) - eiffelLegSide(0.5);
    expect(inner).toBeGreaterThan(track.wallHalfWidth);
  });

  it('tour visible (< brouillard lointain, ligne de vue dégagée au-dessus des immeubles) sur une bonne part du tour', () => {
    const p = new THREE.Vector3();
    tower.getWorldPosition(p);
    const top = p.clone().setY(p.y + EIFFEL.floor2);
    const sp = track.spline;
    const fogFar = 900;
    let seen = 0;
    let n = 0;
    const pos = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const right = new THREE.Vector3();
    for (let i = 0; i < 200; i++) {
      sp.frameAt((i / 200) * track.length, pos, tan, right);
      n++;
      const eye = pos.clone().setY(pos.y + 2.5);
      const to = top.clone().sub(eye);
      const d = to.length();
      if (d > fogFar * 0.85) continue;
      // dans le champ de la caméra (FOV horizontal ≈ 100°) en regardant vers l'avant
      to.y = 0;
      if (to.normalize().dot(tan) < Math.cos((50 * Math.PI) / 180)) continue;
      // les immeubles (≈ 24 m) ne masquent pas le 2e étage au-delà de ~25 m
      const elev = (top.y - eye.y) / d;
      if (elev < 24 / 25 && d < 25) continue;
      seen++;
    }
    console.info(`[paris] tour Eiffel visible sur ${Math.round((100 * seen) / n)} % du tour`);
    expect(seen / n).toBeGreaterThan(0.25);
  });

  it('îlots haussmanniens : modules jointifs instanciés (façades A/B + angles), hauteur ~6 niveaux', () => {
    const mods = track.root.children.flatMap((c) => c.children).filter((o) => o.name === 'haussmann' || o.name === 'haussmannCorner');
    expect(mods.length).toBe(3);
    const count = mods.reduce((s, m) => s + (m as THREE.InstancedMesh).count, 0);
    expect(count).toBeGreaterThan(60);
    for (const m of mods) {
      const g = (m as THREE.InstancedMesh).geometry;
      expect(g.getAttribute('uv')).toBeDefined();
      expect(g.getAttribute('color')).toBeDefined();
    }
    expect(FACADE_HEIGHT).toBeGreaterThan(18);
    expect(tri(facadeModuleGeometry(0, false))).toBeLessThan(260);
    expect(tri(facadeModuleGeometry(0, true))).toBeLessThan(480);
  });

  it('budget du circuit complet : ≤ 155 k triangles', () => {
    const b = budget(track.root);
    expect(b.tris).toBeLessThanOrEqual(155_000);
    expect(b.calls).toBeLessThan(90);
  });
});
