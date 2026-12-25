/**
 * Collisions kart-kart (M2.7) : sphères horizontales de rayon KART_COLLISION_RADIUS,
 * séparation au prorata des masses (poids §4.1), impulsion avec petit rebond, perte de vitesse modérée.
 * Zéro allocation : uniquement des scalaires.
 */
import type { SoftObstacle, TeamId } from '../core/types';
import * as T from './tuning';

/** Sous-ensemble du Kart utilisé ici (testable sans piste). */
export interface CollidableKart {
  readonly position: { x: number; y: number; z: number };
  readonly velocity: { x: number; y: number; z: number; multiplyScalar(s: number): unknown };
  readonly mass: number;
  respawnTime: number;
  bumpCount: number;
  /** Vitesse (m/s) du dernier choc compté dans `bumpCount` (vibrations). */
  lastBumpSpeed?: number;
  /** Vol plané en cours : passe au-dessus des obstacles (GLIDE_OBSTACLE_MAX_DY). */
  readonly glideFlight?: boolean;
  /** Fusée ou étoile : le choc est décidé par src/items (culbute de l'autre), pas de rebond physique. */
  readonly untouchable?: boolean;
  /** Prendre de la hauteur : passe au-dessus des autres karts. */
  readonly aloft?: boolean;
  /** Fusée : traverse les obstacles mobiles. */
  readonly rocketTime?: number;
  /** En cage ou tout juste sorti : traverse aussi les obstacles mobiles. */
  readonly cageSafe?: boolean;
  /** Mode Coalitions : deux alliés se séparent sans rebond ni perte de vitesse. */
  readonly team?: TeamId;
  /** Protection après une chute (s) : aucun choc, ni kart ni obstacle. */
  readonly protectTime?: number;
  /** Chute imputée à un autre pendant ce temps (s) : posé ici sur le kart percuté. */
  pushedTime?: number;
  /** Route étroite : part de la poussée latérale qui reste (1 = normale), mesurée par rapport au sens de la piste. */
  readonly bumpLateralMult?: number;
  readonly trackTangent?: { x: number; z: number };
  /** Fusion : tiré par un autre kart, qui prend les chocs pour deux. */
  readonly towed?: boolean;
  /** Fusion finie depuis peu : aucun choc avec ce kart. */
  readonly mate?: unknown;
}

/** Route étroite : rend une part de la poussée latérale reçue depuis la vitesse (vx, vz) d'avant le choc. */
function softenLateral(k: CollidableKart, vx: number, vz: number): void {
  const m = k.bumpLateralMult ?? 1;
  const t = k.trackTangent;
  if (m >= 1 || !t) return;
  const lat = ((k.velocity.x - vx) * -t.z + (k.velocity.z - vz) * t.x) * (1 - m);
  k.velocity.x -= -t.z * lat;
  k.velocity.z -= t.x * lat;
}

/**
 * Résout toutes les paires qui se chevauchent. Renvoie le nombre de contacts.
 * À appeler après la physique de tous les karts, à chaque pas fixe.
 */
export function resolveKartCollisions(karts: readonly CollidableKart[]): number {
  const r2 = T.KART_COLLISION_RADIUS * 2;
  const r2sq = r2 * r2;
  let contacts = 0;
  for (let i = 0; i < karts.length; i++) {
    const a = karts[i];
    if (a.respawnTime > 0 || (a.protectTime ?? 0) > 0 || a.towed) continue;
    for (let j = i + 1; j < karts.length; j++) {
      const b = karts[j];
      if (b.respawnTime > 0 || (b.protectTime ?? 0) > 0 || a.untouchable || b.untouchable || a.aloft || b.aloft || b.towed || a.mate === b) continue;
      const dx = b.position.x - a.position.x;
      const dz = b.position.z - a.position.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r2sq) continue;
      if (Math.abs(b.position.y - a.position.y) > T.KART_COLLISION_MAX_DY) continue;
      contacts++;
      let d = Math.sqrt(d2);
      let nx: number;
      let nz: number;
      if (d < 1e-5) {
        // Superposés : direction arbitraire mais déterministe.
        nx = 1;
        nz = 0;
        d = 0;
      } else {
        nx = dx / d;
        nz = dz / d;
      }
      const ima = 1 / a.mass;
      const imb = 1 / b.mass;
      const imSum = ima + imb;
      // Séparation : le plus lourd bouge le moins.
      const overlap = r2 - d;
      a.position.x -= nx * overlap * (ima / imSum);
      a.position.z -= nz * overlap * (ima / imSum);
      b.position.x += nx * overlap * (imb / imSum);
      b.position.z += nz * overlap * (imb / imSum);
      if (a.team !== undefined && a.team === b.team) continue;
      // Impulsion (seulement si les karts se rapprochent).
      const vrel = (b.velocity.x - a.velocity.x) * nx + (b.velocity.z - a.velocity.z) * nz;
      const ax = a.velocity.x;
      const az = a.velocity.z;
      const bx = b.velocity.x;
      const bz = b.velocity.z;
      if (vrel < 0) {
        // Poussé : celui vers qui l'autre fonçait au moins autant que lui-même.
        const toB = ax * nx + az * nz;
        const toA = -(bx * nx + bz * nz);
        if (toA >= toB) a.pushedTime = T.FALL_BLAME_TIME;
        if (toB >= toA) b.pushedTime = T.FALL_BLAME_TIME;
        const jImp = (-(1 + T.KART_BUMP_RESTITUTION) * vrel) / imSum;
        a.velocity.x -= nx * jImp * ima;
        a.velocity.z -= nz * jImp * ima;
        b.velocity.x += nx * jImp * imb;
        b.velocity.z += nz * jImp * imb;
        if (-vrel > T.KART_BUMP_MIN_SPEED) {
          a.velocity.multiplyScalar(T.KART_BUMP_SPEED_KEEP);
          b.velocity.multiplyScalar(T.KART_BUMP_SPEED_KEEP);
          a.bumpCount++;
          b.bumpCount++;
          a.lastBumpSpeed = b.lastBumpSpeed = -vrel;
        }
      }
      // Petit rebond latéral garanti pour décoller les karts (pas de blocage).
      const push = T.KART_BUMP_PUSH * (overlap / r2);
      a.velocity.x -= nx * push * (ima / imSum) * 2;
      a.velocity.z -= nz * push * (ima / imSum) * 2;
      b.velocity.x += nx * push * (imb / imSum) * 2;
      b.velocity.z += nz * push * (imb / imSum) * 2;
      softenLateral(a, ax, az);
      softenLateral(b, bx, bz);
    }
  }
  return contacts;
}

/** Obstacle mobile (TrackData.movingObstacles) : cylindre vertical solide. */
export interface CylinderObstacle {
  readonly position: { x: number; y: number; z: number };
  readonly radius: number;
  /** Véhicule lent : choc amorti, mesuré par rapport à sa vitesse, et glissade vers le côté libre. */
  readonly soft?: SoftObstacle;
}

/** Contact avec un véhicule lent ; (nx, nz) va de l'obstacle au kart. Le kart glisse toujours vers un côté : jamais coincé derrière. */
function softBump(k: CollidableKart, s: SoftObstacle, nx: number, nz: number): void {
  const vn = (k.velocity.x - s.vx) * nx + (k.velocity.z - s.vz) * nz;
  if (vn < 0) {
    k.velocity.x -= nx * vn * (1 + T.CONSCRITS_BUMP_RESTITUTION);
    k.velocity.z -= nz * vn * (1 + T.CONSCRITS_BUMP_RESTITUTION);
    if (-vn > T.WALL_HIT_MIN_NORMAL_SPEED) {
      k.velocity.multiplyScalar(T.CONSCRITS_BUMP_SPEED_KEEP);
      k.bumpCount++;
      k.lastBumpSpeed = -vn;
    }
  }
  // côté libre, sauf pour un kart déjà passé entre le char et le mur
  const dir = nx * s.sx + nz * s.sz >= -0.4 ? 1 : -1;
  const side = (k.velocity.x * s.sx + k.velocity.z * s.sz) * dir;
  if (side < T.CONSCRITS_SLIP_SPEED) {
    k.velocity.x += s.sx * dir * (T.CONSCRITS_SLIP_SPEED - side);
    k.velocity.z += s.sz * dir * (T.CONSCRITS_SLIP_SPEED - side);
  }
}

/**
 * Collision kart ↔ cylindres (obstacles mobiles M3) : le kart est repoussé hors du cylindre et perd la
 * composante de vitesse dirigée vers l'obstacle (choc franc ⇒ WALL_SPEED_KEEP, comme un mur).
 */
export function resolveObstacleCollisions(karts: readonly CollidableKart[], obstacles: readonly CylinderObstacle[] | undefined): number {
  if (!obstacles || obstacles.length === 0) return 0;
  let contacts = 0;
  for (let i = 0; i < karts.length; i++) {
    const k = karts[i];
    if (k.respawnTime > 0 || (k.protectTime ?? 0) > 0 || (k.rocketTime ?? 0) > 0 || k.cageSafe || k.towed) continue;
    for (let j = 0; j < obstacles.length; j++) {
      const o = obstacles[j];
      const rr = o.radius + T.KART_COLLISION_RADIUS;
      const dx = k.position.x - o.position.x;
      const dz = k.position.z - o.position.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= rr * rr) continue;
      if (Math.abs(k.position.y - o.position.y) > (k.glideFlight ? T.GLIDE_OBSTACLE_MAX_DY : T.OBSTACLE_MAX_DY)) continue;
      contacts++;
      const d = Math.sqrt(d2);
      const nx = d < 1e-5 ? 1 : dx / d;
      const nz = d < 1e-5 ? 0 : dz / d;
      k.position.x = o.position.x + nx * rr;
      k.position.z = o.position.z + nz * rr;
      if (o.soft) {
        softBump(k, o.soft, nx, nz);
        continue;
      }
      const vn = k.velocity.x * nx + k.velocity.z * nz;
      if (vn < 0) {
        k.velocity.x -= nx * vn * (1 + T.KART_BUMP_RESTITUTION);
        k.velocity.z -= nz * vn * (1 + T.KART_BUMP_RESTITUTION);
        if (-vn > T.WALL_HIT_MIN_NORMAL_SPEED) {
          k.velocity.multiplyScalar(T.WALL_SPEED_KEEP);
          k.bumpCount++;
          k.lastBumpSpeed = -vn;
        }
      }
    }
  }
  return contacts;
}
