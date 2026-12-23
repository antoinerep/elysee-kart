import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { releaseTrack, staleTracks } from '../../src/core/trackMemory';

const spy = (o: THREE.EventDispatcher<{ dispose: object }>): ReturnType<typeof vi.fn> => {
  const f = vi.fn();
  o.addEventListener('dispose', f);
  return f;
};

describe('circuits déjà joués', () => {
  it('les plus anciens partent, jamais le circuit courant', () => {
    const cache = new Map([['a', 1], ['b', 2], ['c', 3], ['d', 4]]);
    expect(staleTracks(cache, 3, 4)).toEqual(['a']);
    expect(staleTracks(cache, 1, 4)).toEqual(['a', 'b', 'c']);
    expect(staleTracks(cache, 1, 1)).toEqual(['b', 'c', 'd']);
    expect(staleTracks(cache, 4, 4)).toEqual([]);
  });

  it('libère géométrie, matériau, textures et instances, sauf ce qui sert ailleurs', () => {
    const map = new THREE.Texture();
    const shared = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    const uniform = new THREE.Texture();
    const mat = new THREE.MeshToonMaterial({ map, gradientMap: shared });
    const shader = new THREE.ShaderMaterial({ uniforms: { uTex: { value: uniform } } });
    const geo = new THREE.BoxGeometry();
    const inst = new THREE.InstancedMesh(geo, mat, 3);
    const root = new THREE.Group().add(inst, new THREE.Mesh(new THREE.PlaneGeometry(), [shader, mat]));
    // Une autre géométrie, vivante, réutilise les sommets de celle-ci.
    const common = new THREE.SphereGeometry(1, 4, 3);
    root.add(new THREE.Mesh(common, mat));
    const alias = new THREE.BufferGeometry();
    alias.setAttribute('position', common.getAttribute('position'));
    const alive = new THREE.Group().add(new THREE.Mesh(alias, new THREE.MeshToonMaterial({ gradientMap: shared })));
    const gone = [map, uniform, mat, shader, geo, inst].map((o) => spy(o as never));
    const kept = [shared, common].map((o) => spy(o as never));
    expect(releaseTrack(root, [alive])).toBe(6);
    for (const f of gone) expect(f).toHaveBeenCalledTimes(1);
    for (const f of kept) expect(f).not.toHaveBeenCalled();
  });
});
