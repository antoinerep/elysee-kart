/**
 * Vue en lecture seule des dangers actifs (pièges, projectiles) publiée par l'ItemSystem
 * pour l'IA (évitement, décision du bouclier). Indexée par circuit : pas de changement de contrat.
 */
import type { TrackData } from '../core/types';

export interface HazardTrap {
  active: boolean;
  x: number;
  z: number;
  radius: number;
  ownerId: number;
  /** Barrière (Douane !) : ne couvre qu'une partie de la largeur ; l'IA vise alors le passage libre. */
  barrier: boolean;
  /** Barrière : décalage latéral (m, + = droite) du centre du passage libre. Sans objet sinon. */
  freeLat: number;
}

export interface HazardProjectile {
  active: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  ownerId: number;
  /** Cible verrouillée (-1 : aucune). */
  targetId: number;
}

/** Kart en fusée ou étoilé (minimap). */
export interface HazardBlast {
  kind: 'none' | 'fusee' | 'etoile';
  x: number;
  z: number;
}

export interface HazardView {
  readonly traps: readonly HazardTrap[];
  readonly projectiles: readonly HazardProjectile[];
  /** Index = kart. */
  readonly blasts?: readonly HazardBlast[];
}

const registry = new WeakMap<TrackData, HazardView>();

export function publishHazards(track: TrackData, view: HazardView): void {
  registry.set(track, view);
}

export function unpublishHazards(track: TrackData, view: HazardView): void {
  if (registry.get(track) === view) registry.delete(track);
}

export function getHazards(track: TrackData): HazardView | undefined {
  return registry.get(track);
}
