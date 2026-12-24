/**
 * Rome v2 (retouches visuelles) : palazzi fusionnés, piazza du Trastevere, Colisée à brèche en rampe,
 * ambiance chaude distincte de Venise, budgets (triangles, maillages), variante miroir.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ROME_LAYOUT, createTrack, type RomeTrack } from '../../src/track/cities/rome';
import { createTrack as createVenise } from '../../src/track/cities/venise';
import { mirrorTrack } from '../../src/track/variants/mirror';
import { colosseumWallTop, buildColosseum } from '../../src/track/props/rome/heroes';

const track = createTrack() as RomeTrack;
const sp = track.spline;
const W = track.wallHalfWidth;

function triangles(root: THREE.Object3D): { meshes: number; tris: number } {
  let meshes = 0;
  let tris = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    meshes++;
    const g = m.geometry;
    const n = g.index ? g.index.count / 3 : g.getAttribute('position').count / 3;
    const inst = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1;
    if (!/:(lo|suite)$/.test(m.name)) tris += n * inst;
  });
  return { meshes, tris };
}

describe('Rome v2 — bâti, petit centre, monuments, ambiance', () => {
  it('palazzi : un seul maillage fusionné, aucun sur la chaussée ni sur le couloir du Forum', () => {
    const town = track.root.getObjectByName('romeTown') as THREE.Mesh | undefined;
    expect(town?.isMesh).toBe(true);
    expect((town as THREE.InstancedMesh | undefined)?.isInstancedMesh).toBeFalsy();
    expect(track.root.getObjectByName('romeBuildings')).toBeUndefined();
    const full = track.palazzi;
    expect(full.length).toBeGreaterThan(60);
    // variété d'enduits romains (ocre, Sienne, rose, pompéien…)
    expect(new Set(full.map((p) => p.facade)).size).toBeGreaterThanOrEqual(6);
    const cut = track.forumCut;
    for (const p of full) {
      const ax = new THREE.Vector3(Math.cos(p.rotY), 0, -Math.sin(p.rotY));
      const az = new THREE.Vector3(Math.sin(p.rotY), 0, Math.cos(p.rotY));
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        const x = p.x + ax.x * u * p.w * 0.5 + az.x * v * p.d * 0.5;
        const z = p.z + ax.z * u * p.w * 0.5 + az.z * v * p.d * 0.5;
        expect(Math.abs(sp.lateralOf(x, z))).toBeGreaterThan(W + 0.5);
      }
      if (cut.locate(p.x, p.z) && cut.u > 0 && cut.u < cut.len) expect(Math.abs(cut.v)).toBeGreaterThan(cut.halfWidth);
    }
    // la façade sur rue regarde la piste
    for (const p of full) {
      const n = new THREE.Vector3(Math.sin(p.rotY), 0, Math.cos(p.rotY));
      const face = new THREE.Vector3(p.x, 0, p.z).addScaledVector(n, p.d / 2);
      expect(Math.abs(sp.lateralOf(face.x, face.z))).toBeLessThan(Math.abs(sp.lateralOf(p.x, p.z)));
    }
  });

  it('piazza du Trastevere : dans le virage des ruelles, dallée hors piste, fermée par des palazzi', () => {
    const c4 = ROME_LAYOUT.segs.get('alley4')?.center;
    expect(c4).toBeDefined();
    const pz = track.trastevere;
    // fontaine (rayon d'emmarchement 7,4 m) entièrement derrière le mur intérieur du virage (R 30 − 13)
    expect(Math.hypot(pz.x - (c4?.x ?? 0), pz.z - (c4?.z ?? 0)) + 7.4).toBeLessThan(30 - W);
    expect(Math.abs(sp.lateralOf(pz.x, pz.z))).toBeGreaterThan(W + 7.4);
    expect(pz.stats.pavingCells).toBeGreaterThan(60);
    expect(pz.palazzi.length).toBeGreaterThanOrEqual(2);
    expect(pz.pines.length).toBeGreaterThanOrEqual(1);
  });

  it('Colisée : attique plein au nord, brèche au sud, rampes continues (contreforts)', () => {
    expect(colosseumWallTop(-Math.PI / 2)).toBe(24);
    expect(colosseumWallTop(Math.PI / 2)).toBe(7);
    let prev = colosseumWallTop(0);
    for (let k = 1; k <= 360; k++) {
      const h = colosseumWallTop((k / 360) * Math.PI * 2);
      expect(Math.abs(h - prev)).toBeLessThan(1.5); // pas de marche : rampe
      prev = h;
    }
    const geo = buildColosseum();
    const n = (g: THREE.BufferGeometry): number => g.getAttribute('position').count / 3;
    // l'outline ne s'appuie que sur l'enveloppe extérieure (pas de bandes noires sur la cavea)
    expect(n(geo.shell)).toBeLessThan(n(geo.hi));
    const outline = track.root.getObjectByName('colosseo:outline') as THREE.Mesh;
    expect(outline.geometry.getAttribute('position').count).toBe(geo.shell.getAttribute('position').count);
    expect(n(geo.hi)).toBeLessThan(10_000);
  });

  it('ambiance : ciel bleu intense + soleil chaud, distincte de Venise', () => {
    const env = track.environment;
    const ven = createVenise().environment;
    expect(env?.skyColor).not.toBe(ven?.skyColor);
    expect(env?.fogColor).not.toBe(ven?.fogColor);
    const sky = new THREE.Color(env?.skyColor ?? 0);
    expect(sky.b).toBeGreaterThan(sky.r + 0.3); // bleu franc
    const sun = new THREE.Color(env?.light?.sunColor ?? 0xffffff);
    expect(sun.r).toBeGreaterThan(sun.b); // lumière chaude
  });

  it('budget : < 170 k triangles, ≤ 42 maillages (décor et arbres en secteurs, dessinés seulement s’ils sont visibles), miroir compris', () => {
    const base = triangles(track.root);
    // eslint-disable-next-line no-console
    console.info(`[rome v2] ${base.meshes} maillages, ${Math.round(base.tris)} triangles`);
    expect(base.tris).toBeLessThan(170_000);
    expect(base.meshes).toBeLessThanOrEqual(42);
    const mirror = mirrorTrack(createTrack());
    const mt = triangles(mirror.root);
    expect(mt.tris).toBeLessThan(170_000);
    expect(mt.meshes).toBe(base.meshes);
  });
});

describe('Rome — ville continue', () => {
  const v = new THREE.Vector3();
  const each = (prefix: string, fn: (x: number, y: number, z: number) => void): number => {
    let n = 0;
    track.root.updateMatrixWorld(true);
    track.root.traverse((o) => {
      const m = o as THREE.InstancedMesh;
      if (!m.isMesh || !m.name.startsWith(prefix)) return;
      n++;
      if (m.isInstancedMesh) {
        const e = m.instanceMatrix.array;
        for (let i = 0; i < m.count; i++) {
          v.set(e[i * 16 + 12], e[i * 16 + 13], e[i * 16 + 14]).applyMatrix4(m.matrixWorld);
          fn(v.x, v.y, v.z);
        }
      } else {
        const p = m.geometry.getAttribute('position');
        for (let i = 0; i < p.count; i++) fn(p.getX(i), p.getY(i), p.getZ(i));
      }
    });
    return n;
  };
  const nearest = (prefix: string, minY = -Infinity): number => {
    let d = Infinity;
    each(prefix, (x, y, z) => { if (y > minY) d = Math.min(d, Math.abs(sp.lateralOf(x, z))); });
    return d;
  };

  it('façades, arbres et passants restent derrière les murs de piste', () => {
    // le plus proche : le mur de soutènement de la rampe du château, bas, côté fleuve
    expect(nearest('romeTown', 0.5)).toBeGreaterThan(W + 0.9);
    expect(nearest('romeTown', 6)).toBeGreaterThan(W + 1.5);
    for (const t of ['romePines', 'romeCypresses', 'romePlaneTrees']) expect(nearest(t), t).toBeGreaterThan(W + 0.9);
    expect(nearest('passants:')).toBeGreaterThan(W + 0.7);
    expect(track.ville.people).toBeGreaterThan(300);
    expect(track.ville.houses).toBeGreaterThan(80);
    expect(track.ville.blocks).toBeGreaterThan(80);
  });

  it('le couloir du Forum reste dégagé : ni façade, ni arbre, ni passant', () => {
    const cut = track.forumCut;
    let inside = 0;
    for (const n of ['romeTown', 'romePines', 'romeCypresses', 'romePlaneTrees', 'passants:'])
      each(n, (x, y, z) => { if (y > -0.5 && cut.locate(x, z) && cut.u > 0 && cut.u < cut.len && Math.abs(cut.v) < cut.halfWidth + 1) inside++; });
    expect(inside).toBe(0);
  });
});
