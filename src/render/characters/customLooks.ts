/**
 * Registre des apparences de pilotes PERSONNELS (Atelier, src/custom) : fiche pilote, visage peint, carrosserie
 * et type de roues, résolus par id comme ceux des 28 pilotes (`driverSpecFor`, `faceSpecFor`, `kartBuilderFor`).
 * Enregistrer à nouveau un id (pilote modifié) incrémente sa révision et notifie les caches abonnés
 * (géométries, atlas de visage, portraits, médaillons de minimap) pour qu'ils l'oublient.
 * Code de construction uniquement (hors boucle chaude).
 */
import type { DriverSpec } from './driver';
import type { FaceSpec } from './faces';
import type { KartBuilderFn } from './karts';

export interface CustomLook {
  driver: DriverSpec;
  face: FaceSpec;
  /** Carrosserie COMPLÈTE (plancher, siège, volant, échappements compris : remplace `baseChassis`). */
  kart: KartBuilderFn;
  /** Type de roues (0 standard, 1 larges, 2 jantes dorées). */
  wheel: number;
  /** Motif du capot (indice de DECALS), repris sur le parachute (vol plané). */
  decal?: number;
}

const looks = new Map<string, CustomLook>();
const revisions = new Map<string, number>();
const listeners: ((id: string) => void)[] = [];

/** Enregistre (ou remplace) l'apparence d'un pilote perso ; invalide les caches de cet id. */
export function registerCustomLook(id: string, look: CustomLook): void {
  looks.set(id, look);
  bump(id);
}

/** Oublie l'apparence d'un pilote perso supprimé. */
export function unregisterCustomLook(id: string): void {
  if (!looks.delete(id)) return;
  bump(id);
}

function bump(id: string): void {
  revisions.set(id, (revisions.get(id) ?? 0) + 1);
  for (const l of listeners) l(id);
}

export function customLook(id: string): CustomLook | undefined {
  return looks.get(id);
}

/** Révision de l'apparence (0 = jamais enregistrée) : à inclure dans les clés de cache par instance. */
export function lookRevision(id: string): number {
  return revisions.get(id) ?? 0;
}

/** Abonnement aux changements d'apparence (caches internes des modules de rendu). */
export function onCustomLookChange(cb: (id: string) => void): void {
  listeners.push(cb);
}
