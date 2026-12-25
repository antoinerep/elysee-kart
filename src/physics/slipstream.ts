/**
 * Aspiration / slipstream (A11, DESIGN §A11). Appelé une fois par pas fixe, après la physique des karts
 * et les collisions (RaceManager.step). O(n²) sur les karts (8 → 56 paires), zéro allocation.
 *
 * Un kart « suiveur » est dans l'aspiration d'un kart « de tête » si :
 *  - les deux sont au sol et hors respawn ;
 *  - le suiveur roule à ≥ SLIPSTREAM_MIN_SPEED_FRAC × sa vmax ;
 *  - il est à ≤ SLIPSTREAM_MAX_DIST derrière, dans le cône ±SLIPSTREAM_CONE_HALF_ANGLE autour de l'axe arrière du kart de tête ;
 *  - pas de mur entre eux : le kart de tête est devant sur la piste (abscisse curviligne via la projection
 *    `trackT`) et l'écart curviligne reste cohérent avec la distance à vol d'oiseau (sinon c'est l'autre
 *    branche d'une épingle, derrière un mur).
 * Jauge : se remplit en SLIPSTREAM_FILL_TIME (vmax ×SLIPSTREAM_VMAX_MULT pendant ce temps), se vide en
 * SLIPSTREAM_DRAIN_TIME ; pleine ⇒ mini-boost (applyBoost) puis SLIPSTREAM_COOLDOWN.
 */
import * as T from './tuning';

/** Sous-ensemble du Kart utilisé ici (testable sans piste). */
export interface SlipstreamKart {
  readonly position: { x: number; z: number };
  readonly yaw: number;
  readonly speed: number;
  readonly vmax: number;
  readonly grounded: boolean;
  readonly respawnTime: number;
  /** En cage (> 0) : ni aspiré, ni aspirant. */
  readonly cageTime?: number;
  readonly trackT: number;
  slipstreamCharge: number;
  slipstreamActive: boolean;
  slipstreamCooldown: number;
  slipstreamBoostCount: number;
  /** Mode Coalitions : camp (absent = pas d'équipes). */
  readonly team?: string;
  /** L'Accordéon : aspiration plus longue, plus large et plus vite remplie. */
  readonly draftWide?: boolean;
  applyBoost(duration: number, mult: number): void;
  /** Fusion : tiré par un autre kart. */
  readonly towed?: boolean;
}

const COS_CONE = Math.cos(T.SLIPSTREAM_CONE_HALF_ANGLE);
const MAX_D2 = T.SLIPSTREAM_MAX_DIST * T.SLIPSTREAM_MAX_DIST;
const WIDE_COS_CONE = Math.cos(T.SLIPSTREAM_WIDE_HALF_ANGLE);
const WIDE_MAX_D2 = T.SLIPSTREAM_WIDE_DIST * T.SLIPSTREAM_WIDE_DIST;

/** `follower` est-il dans l'aspiration de `leader` ? `trackLength` (m) sert au test anti-mur. */
export function inSlipstreamOf(follower: SlipstreamKart, leader: SlipstreamKart, trackLength: number): boolean {
  if (follower === leader) return false;
  if (!follower.grounded || !leader.grounded) return false;
  if (follower.respawnTime > 0 || leader.respawnTime > 0 || (leader.cageTime ?? 0) > 0 || (follower.cageTime ?? 0) > 0) return false;
  if (follower.speed < follower.vmax * T.SLIPSTREAM_MIN_SPEED_FRAC) return false;
  const dx = follower.position.x - leader.position.x;
  const dz = follower.position.z - leader.position.z;
  const d2 = dx * dx + dz * dz;
  if (d2 > (follower.draftWide ? WIDE_MAX_D2 : MAX_D2) || d2 < 1e-6) return false;
  const d = Math.sqrt(d2);
  // Cône autour de l'axe arrière du kart de tête : back = -(sin yaw, cos yaw).
  const dot = -(dx * Math.sin(leader.yaw) + dz * Math.cos(leader.yaw));
  if (dot < (follower.draftWide ? WIDE_COS_CONE : COS_CONE) * d) return false;
  // Anti-mur via la projection sur la piste.
  if (trackLength > 0) {
    let dt = leader.trackT - follower.trackT;
    dt -= Math.round(dt); // ramené dans [-0.5, 0.5]
    const ds = dt * trackLength;
    if (ds <= 0) return false;
    if (ds > d * T.SLIPSTREAM_TRACK_RATIO + T.SLIPSTREAM_TRACK_SLACK) return false;
  }
  return true;
}

/** Met à jour la jauge d'aspiration de chaque kart (un pas fixe `dt`). */
export function updateSlipstream(karts: readonly SlipstreamKart[], dt: number, trackLength: number): void {
  for (let i = 0; i < karts.length; i++) {
    const f = karts[i];
    if (f.towed) continue; // Fusion : collé au kart de devant, il n'aspire rien
    if (f.slipstreamCooldown > 0) {
      f.slipstreamCooldown = Math.max(0, f.slipstreamCooldown - dt);
      f.slipstreamCharge = 0;
      f.slipstreamActive = false;
      continue;
    }
    let drafting = false;
    let fill = T.SLIPSTREAM_FILL_TIME;
    let near = Infinity;
    for (let j = 0; j < karts.length; j++) {
      const o = karts[j];
      if (j === i || !inSlipstreamOf(f, o, trackLength)) continue;
      drafting = true;
      if (f.team === undefined) break;
      // Coalitions : la charge dépend du kart suivi, c'est-à-dire du plus proche dans le cône.
      const dx = o.position.x - f.position.x;
      const dz = o.position.z - f.position.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= near) continue;
      near = d2;
      fill = o.team === f.team ? T.TEAM_DRAFT_FILL_TIME : T.SLIPSTREAM_FILL_TIME;
    }
    if (f.draftWide) fill = T.SLIPSTREAM_WIDE_FILL_TIME;
    f.slipstreamActive = drafting;
    if (drafting) {
      f.slipstreamCharge += dt / fill;
      if (f.slipstreamCharge >= 1 - 1e-9) {
        f.applyBoost(T.SLIPSTREAM_BOOST_DURATION, T.SLIPSTREAM_BOOST_MULT);
        f.slipstreamCharge = 0;
        f.slipstreamActive = false;
        f.slipstreamCooldown = T.SLIPSTREAM_COOLDOWN;
        f.slipstreamBoostCount++;
      }
    } else if (f.slipstreamCharge > 0) {
      f.slipstreamCharge = Math.max(0, f.slipstreamCharge - dt / T.SLIPSTREAM_DRAIN_TIME);
    }
  }
}
