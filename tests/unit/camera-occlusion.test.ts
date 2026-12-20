import { describe, expect, it } from 'vitest';
import { isOccluding, isTailgating, pointSegmentDistSq, shouldHideTag } from '../../src/render/occlusion';
import * as T from '../../src/physics/tuning';

const v = (x: number, y: number, z: number) => ({ x, y, z });

describe('occlusion caméra', () => {
  // joueur en (0, 0.7, 0) cap +Z ; caméra 6,2 m derrière et 2,6 m au-dessus
  const player = v(0, 0.7, 0);
  const cam = v(0, 3.3, -6.2);
  const look = v(0, 1, 4);

  it('distance point-segment', () => {
    expect(pointSegmentDistSq(0, 0, 0, 10, 0, 0, 5, 2, 0)).toBeCloseTo(4);
    expect(pointSegmentDistSq(0, 0, 0, 10, 0, 0, -3, 0, 0)).toBeCloseTo(9);
  });

  it('un kart collé derrière le joueur occulte la vue et masque son étiquette', () => {
    const behind = v(0, 0.7, -3);
    expect(isOccluding(cam, player, look, behind)).toBe(true);
    expect(shouldHideTag(cam, player, behind, true)).toBe(true);
    expect(isTailgating(player, 0, behind)).toBe(true);
  });

  it('un kart devant ou loin sur le côté n’est pas estompé', () => {
    expect(isOccluding(cam, player, look, v(0, 0.7, 6))).toBe(false);
    expect(isOccluding(cam, player, look, v(8, 0.7, -2))).toBe(false);
    expect(shouldHideTag(cam, player, v(0, 0.7, 10), false)).toBe(false);
    expect(isTailgating(player, 0, v(0, 0.7, 3))).toBe(false);
    expect(isTailgating(player, 0, v(0, 0.7, -T.CAMERA_OCCLUSION_TAILGATE_DIST - 1))).toBe(false);
  });

  it('un kart collé à la caméra est toujours estompé', () => {
    expect(isOccluding(cam, player, look, v(cam.x + 1, cam.y - 1, cam.z))).toBe(true);
  });

  it('constantes cohérentes', () => {
    expect(T.CAMERA_OCCLUSION_OPACITY).toBeGreaterThan(0);
    expect(T.CAMERA_OCCLUSION_OPACITY).toBeLessThan(0.5);
    expect(T.CAMERA_OCCLUSION_MIN_PLAYER_DIST).toBeLessThan(T.CAMERA_DISTANCE);
  });
});
