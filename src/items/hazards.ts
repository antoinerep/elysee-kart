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

/** Entité d'un pouvoir (src/items/powers). `avoid` : l'IA la contourne. Transmise en ligne par événement, pas par l'instantané. */
export interface HazardPower extends HazardTrap {
  avoid: boolean;
}

/** Kart en fusée, étoilé ou en cage (minimap). */
export interface HazardBlast {
  kind: 'none' | 'fusee' | 'etoile' | 'cage';
  x: number;
  z: number;
}

export interface HazardCoup {
  readonly phase: 'idle' | 'warn' | 'wait' | 'fade';
  readonly by: number;
  readonly target: number;
  readonly left: number;
  /** Ce kart est l'un des deux (scène d'après comprise). */
  on(index: number): boolean;
  /** Kart que le n° `index` renverserait maintenant, ou −1. */
  targetOf(index: number): number;
  /** Noir (0..1) dans la vue de ce joueur. */
  veil(index: number): number;
}

export interface HazardView {
  readonly traps: readonly HazardTrap[];
  readonly projectiles: readonly HazardProjectile[];
  /** Index = kart. */
  readonly blasts?: readonly HazardBlast[];
  readonly powers?: readonly HazardPower[];
  /** Index = kart : temps restant d'éblouissement (Selfie-flash, s). Les bots éblouis zigzaguent. */
  readonly dazzle?: readonly number[];
  /** Index = kart : temps restant hors de la photo (Photo sans moi, s). Le rendu l'affiche translucide. */
  readonly ghost?: readonly number[];
  /** Index = kart : soulèvement affiché (Gravité lunaire, m), sans effet physique. */
  readonly lift?: readonly number[];
  /** Index = kart : temps restant dans la Vague de paix (s, 0 dès qu'il en sort). Objets et pouvoirs y sont retenus. */
  readonly truce?: readonly number[];
  /** Index = kart : état de la Valise et de la cage (`SUITCASE_*` de suitcase.ts), et Valise en main gagnante à coup sûr. */
  readonly suitcase?: readonly number[];
  readonly suitcaseSure?: readonly boolean[];
  /** Index = kart : hauteur (m) et angle de balancement (rad) de la cage, affichés seulement. */
  readonly cageLift?: readonly number[];
  readonly cageSway?: readonly number[];
  /** Nombre de karts qu'une Révolution lancée par le kart n° `index` viserait maintenant. */
  readonly revolutionTargets?: (index: number) => number;
  /** Coup d'État (`coup.ts`) : étape, qui, contre qui, secondes avant l'échange (0 = il attend), noir à l'écran d'un joueur. */
  readonly coup?: HazardCoup;
  /** Kart auquel le n° `index` s'accrocherait maintenant (Fusion), ou −1. */
  readonly fusionTarget?: (index: number) => number;
}

/** État de la Valise ou de la cage du kart n° `index` (0 = rien). */
export function suitcaseCode(track: TrackData, index: number): number {
  return registry.get(track)?.suitcase?.[index] ?? 0;
}

/** Valise en main du kart n° `index` : gagne-t-elle à coup sûr (juste après une cage) ? */
export function suitcaseSure(track: TrackData, index: number): boolean {
  return registry.get(track)?.suitcaseSure?.[index] ?? false;
}

/** Kart n° `index` retenu par la Vague de paix : rien ne part. */
export function truced(track: TrackData, index: number): boolean {
  return (registry.get(track)?.truce?.[index] ?? 0) > 0;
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
