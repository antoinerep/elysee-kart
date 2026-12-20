/**
 * Occlusion de la vue par les karts rivaux (retour PO v0.2 : « un kart collé derrière cache la vue »).
 * Fonctions pures, sans allocation (scalaires), testées dans tests/unit/camera-occlusion.test.ts.
 */
import * as T from '../physics/tuning';

/** Carré de la distance du point P au segment [A, B] (paramètre clampé à [0, 1]). */
export function pointSegmentDistSq(
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  px: number, py: number, pz: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const len2 = dx * dx + dy * dy + dz * dz;
  let t = 0;
  if (len2 > 1e-9) {
    t = ((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
  }
  const qx = ax + dx * t - px;
  const qy = ay + dy * t - py;
  const qz = az + dz * t - pz;
  return qx * qx + qy * qy + qz * qz;
}

/** Points d'entrée minimaux (objets {x,y,z}) : compatibles THREE.Vector3 sans en dépendre. */
export interface P3 {
  x: number;
  y: number;
  z: number;
}

/**
 * Un rival (centre `kart`) occulte-t-il la vue ? Oui s'il est plus proche de la caméra que le joueur et
 * proche du segment caméra → joueur ou caméra → point visé, ou s'il est collé à la caméra.
 */
export function isOccluding(cam: P3, player: P3, look: P3, kart: P3): boolean {
  const dcx = kart.x - cam.x;
  const dcy = kart.y - cam.y;
  const dcz = kart.z - cam.z;
  const dCam2 = dcx * dcx + dcy * dcy + dcz * dcz;
  if (dCam2 < T.CAMERA_OCCLUSION_NEAR * T.CAMERA_OCCLUSION_NEAR) return true;
  const pcx = player.x - cam.x;
  const pcy = player.y - cam.y;
  const pcz = player.z - cam.z;
  const dPlayer = Math.sqrt(pcx * pcx + pcy * pcy + pcz * pcz);
  // Un kart au-delà du joueur (devant lui) n'est jamais estompé : c'est ce qu'on veut voir.
  if (Math.sqrt(dCam2) > dPlayer - 0.3) return false;
  const r2 = T.CAMERA_OCCLUSION_RADIUS * T.CAMERA_OCCLUSION_RADIUS;
  if (pointSegmentDistSq(cam.x, cam.y, cam.z, player.x, player.y, player.z, kart.x, kart.y, kart.z) < r2) return true;
  return pointSegmentDistSq(cam.x, cam.y, cam.z, look.x, look.y, look.z, kart.x, kart.y, kart.z) < r2;
}

/** L'étiquette de nom d'un rival doit-elle être masquée (rival plus proche de la caméra que le joueur, et près) ? */
export function shouldHideTag(cam: P3, player: P3, kart: P3, occluding: boolean): boolean {
  if (occluding) return true;
  const dCam = Math.hypot(kart.x - cam.x, kart.y - cam.y, kart.z - cam.z);
  if (dCam > T.CAMERA_OCCLUSION_TAG_DIST) return false;
  const dPlayer = Math.hypot(player.x - cam.x, player.y - cam.y, player.z - cam.z);
  return dCam < dPlayer + T.CAMERA_OCCLUSION_TAG_MARGIN;
}

/** Rival « collé derrière » le joueur (cap `yaw`, avant = (sin, cos)) ? */
export function isTailgating(player: P3, yaw: number, kart: P3): boolean {
  const dx = kart.x - player.x;
  const dz = kart.z - player.z;
  if (Math.abs(kart.y - player.y) > 3) return false;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const along = dx * fx + dz * fz;
  if (along >= 0 || along < -T.CAMERA_OCCLUSION_TAILGATE_DIST) return false;
  const lateral = Math.abs(dx * fz - dz * fx);
  return lateral < T.CAMERA_OCCLUSION_TAILGATE_LATERAL;
}
