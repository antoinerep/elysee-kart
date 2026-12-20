import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { resolveKartCollisions, resolveObstacleCollisions, type CollidableKart } from '../../src/physics/collisions';
import * as T from '../../src/physics/tuning';

interface Body extends CollidableKart {
  position: Vector3;
  velocity: Vector3;
}
function body(x: number, z: number, vx: number, vz: number, mass = 1): Body {
  return { position: new Vector3(x, 0, z), velocity: new Vector3(vx, 0, vz), mass, respawnTime: 0, bumpCount: 0 };
}

describe('Collisions kart-kart (M2.7)', () => {
  it('sépare deux karts qui se chevauchent', () => {
    const a = body(0, 0, 0, 0);
    const b = body(1, 0, 0, 0);
    expect(resolveKartCollisions([a, b])).toBe(1);
    expect(a.position.distanceTo(b.position)).toBeCloseTo(T.KART_COLLISION_RADIUS * 2, 5);
  });

  it('le plus lourd est le moins déplacé et le moins dévié', () => {
    const light = body(0, 0, 10, 0, 0.5);
    const heavy = body(1.2, 0, -10, 0, 1.5);
    const l0 = light.position.clone();
    const h0 = heavy.position.clone();
    resolveKartCollisions([light, heavy]);
    expect(light.position.distanceTo(l0)).toBeGreaterThan(heavy.position.distanceTo(h0));
    // choc frontal : le léger repart en arrière plus vite que le lourd
    expect(light.velocity.x).toBeLessThan(0);
    expect(Math.abs(light.velocity.x)).toBeGreaterThan(Math.abs(heavy.velocity.x));
    expect(light.bumpCount).toBe(1);
  });

  it('impulsion conservée (sans perte) et perte de vitesse modérée', () => {
    const a = body(0, 0, 20, 0);
    const b = body(1.5, 0, 14, 0);
    const p0 = a.velocity.x * 1 + b.velocity.x * 1;
    resolveKartCollisions([a, b]);
    const p1 = a.velocity.x + b.velocity.x;
    expect(p1).toBeLessThanOrEqual(p0 + 1e-6);
    expect(p1).toBeGreaterThan(p0 * 0.85); // perte modérée
    expect(b.velocity.x).toBeGreaterThan(14); // le kart de devant est poussé
  });

  it('pas de collision entre deux karts à des hauteurs différentes ni pendant un respawn', () => {
    const a = body(0, 0, 0, 0);
    const b = body(0.5, 0, 0, 0);
    b.position.y = 3;
    expect(resolveKartCollisions([a, b])).toBe(0);
    b.position.y = 0;
    b.respawnTime = 0.5;
    expect(resolveKartCollisions([a, b])).toBe(0);
  });

  it('pas de blocage : deux karts collés côte à côte finissent par se séparer', () => {
    const a = body(0, 0, 0, 20);
    const b = body(1.0, 0, 0, 20);
    for (let i = 0; i < 10; i++) {
      resolveKartCollisions([a, b]);
      a.position.addScaledVector(a.velocity, T.FIXED_DT);
      b.position.addScaledVector(b.velocity, T.FIXED_DT);
    }
    expect(a.position.distanceTo(b.position)).toBeGreaterThanOrEqual(T.KART_COLLISION_RADIUS * 2 - 1e-6);
    expect(a.velocity.z).toBeGreaterThan(19);
  });

  it('obstacle mobile (cylindre) : le kart est repoussé et ralenti', () => {
    const k = body(0, -1.5, 0, 20);
    resolveObstacleCollisions([k], [{ position: new Vector3(0, 0, 0), radius: 1 }]);
    expect(Math.hypot(k.position.x, k.position.z)).toBeCloseTo(1 + T.KART_COLLISION_RADIUS, 5);
    expect(k.velocity.z).toBeLessThan(0);
  });
});
