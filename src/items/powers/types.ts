/**
 * Contrat des pouvoirs « un fichier par pouvoir » (src/items/powers/<id>.ts, table dans index.ts).
 *
 * Un pouvoir pose une ou plusieurs ENTITÉS (flaque, livre, avion…) prises dans un pool commun. L'ItemSystem les fait
 * vivre (`step` à chaque pas fixe, `draw` à chaque image), les publie à l'IA (`hazards.ts`) et les transmet aux invités :
 * l'événement `signature` porte leur état de départ (`GameEvent.fx`), l'invité les rejoue avec le MÊME `step`.
 * Tout ce qui dépend du hasard doit donc être décidé dans `fire` et rangé dans l'entité.
 */
import type * as THREE from 'three';
import type { GameEffect, RaceContext, RacerState } from '../../core/types';
import type { HazardPower } from '../hazards';

/** Résultat d'un contact : ignoré (rien ne se passe), bloqué (bouclier, leurre…), appliqué. */
export const TOUCH_IGNORED = 0;
export const TOUCH_BLOCKED = 1;
export const TOUCH_APPLIED = 2;

export interface PowerEntity extends HazardPower {
  /** `signature.id` du pouvoir. */
  power: string;
  /** Sous-type libre (0 par défaut). */
  part: number;
  y: number;
  yaw: number;
  age: number;
  life: number;
  /** Rejouée chez un invité : décor et effets de zone prédits, jamais de coup (c'est l'hôte qui décide). */
  remote: boolean;
  /** Kart visé (-1 : aucun). */
  targetId: number;
  /** Paramètres libres, transmis en ligne. */
  a: number;
  b: number;
  c: number;
  /** Bit i : kart i déjà touché / déjà protégé (au choix du pouvoir). */
  mask: number;
  mask2: number;
  /** Tirade : balayée par une onde de choc (faux pour ce qui n'est pas posé au sol). */
  posed: boolean;
}

/** Point au sol et cap de la piste (sortie des aides de placement, réutilisée). */
export interface Spot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Faux : pas de sol à cet endroit (vide). */
  ground: boolean;
}

export interface TouchOptions {
  label: string;
  /** Piège posé au sol : le 49.3 et la fusée le traversent sans bruit. */
  trap?: boolean;
  effect: { kind: GameEffect['kind']; duration: number; mult?: number; count?: number };
}

/** Ce que l'ItemSystem offre aux pouvoirs. */
export interface PowerHost {
  readonly ctx: RaceContext;
  racer(id: number): RacerState | null;
  /** Nouvelle entité (la plus ancienne est recyclée si le pool est plein). */
  spawn(r: RacerState, power: string, life: number): PowerEntity;
  /**
   * Ancre l'entité à `dist` m devant (négatif : derrière) et `side` m à droite du kart, au sol et entre les murs : le
   * long de la piste, ou droit devant en arène, hors route et à contresens. Remplit x, y, z, yaw et a, b, c (`follow`).
   */
  anchor(e: PowerEntity, r: RacerState, dist: number, side: number): void;
  /** Kart dans le repère d'une entité ancrée : `out.z` = m depuis l'ancre, `out.x` = écart latéral. Faux : trop haut ou trop loin. */
  along(e: PowerEntity, r: RacerState, out: Spot): boolean;
  /** Intouchable (fusée, étoile, Remaniement, Photo sans moi), arrivé ou en vol plané. */
  immune(r: RacerState): boolean;
  /**
   * Contact d'une entité avec un kart : applique les protections (intouchable, vol plané, 49.3, hologramme, bouclier,
   * langue de bois) et annonce le coup. L'effet lui-même est appliqué par le pouvoir si le résultat est TOUCH_APPLIED.
   * Chez un invité : aucune conséquence ni annonce, seulement le résultat probable.
   */
  touch(e: PowerEntity, r: RacerState, o: TouchOptions): number;
  /** Donne un objet tout de suite (Tournée du facteur). Faux si l'emplacement est déjà pris. */
  deliver(r: RacerState): boolean;
  /** Éblouit un kart pendant `duration` s (voile à l'écran, bot qui zigzague). */
  dazzle(r: RacerState, duration: number): void;
  /** Rend un kart intouchable pendant `duration` s (Photo sans moi) : kart translucide, pièges, tirs et ralentissements ignorés. */
  ghost(r: RacerState, duration: number): void;
  /** Prendre de la hauteur : même protection que `ghost`, sans rendre le kart translucide. */
  soar(r: RacerState, duration: number): void;
  /** Éteint les entités `boostOnly` d'un kart dont le boost vient d'être coupé (barque, pédale). */
  extinguish(r: RacerState): void;
  /** Vague de paix : objets et pouvoirs du kart retenus pendant ce pas ; `left` = temps restant (s), affiché. */
  truce(r: RacerState, left: number): void;
  /** Soulève un kart de `height` m pour ce pas (visuel seul). */
  lift(r: RacerState, height: number): void;
  /** Retire pièges et entités posées dans le cône (m, cosinus du demi-angle). Coalitions : épargne ceux du camp de `by`. */
  sweep(by: RacerState, x: number, z: number, yaw: number, range: number, cos: number): void;
}

/** Lot d'instances d'une même géométrie (1 draw call, 0 si vide). */
export interface PowerBatch {
  readonly mesh: THREE.InstancedMesh;
  /** Ajoute une instance ; `sx, sy, sz` = échelle ; `pitch`, `roll` en radians. */
  put(x: number, y: number, z: number, yaw: number, sx: number, sy?: number, sz?: number, pitch?: number, roll?: number): void;
  /** Teinte de la dernière instance ajoutée (lots créés avec `tinted`). */
  tint(hex: number, k?: number): void;
}

export interface ViewKit {
  /** Couleurs de sommet, éclairage toon (partagé par tous les objets). */
  readonly toon: THREE.Material;
  /** Lumière additive sans ombre (s'efface en s'assombrissant : `tint(couleur, k)`). */
  readonly glow: THREE.Material;
  /** Marque translucide au sol. */
  readonly mark: THREE.Material;
  batch(name: string, geo: THREE.BufferGeometry, mat: THREE.Material, max: number, tinted?: boolean): PowerBatch;
}

/** Position affichée (interpolée) du kart porteur ou visé. */
export interface KartPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface DrawContext {
  readonly time: number;
  /** Âge affiché de l'entité (interpolé, s). */
  age: number;
  /** Demi-largeur de la route (m) ; `arena` : Bataille, pas de route. */
  readonly roadHalfWidth: number;
  readonly arena: boolean;
  pose(id: number): KartPose | null;
  /** Point au sol à `dist` m de l'ancre d'une entité (`PowerHost.anchor`), en suivant la piste. */
  follow(e: PowerEntity, dist: number, out: Spot): void;
}

export type PowerDraw = (e: PowerEntity, d: DrawContext) => void;

export interface PowerDef {
  readonly id: string;
  /**
   * Propriétés communes à toutes ses entités : rayon (m), contournée par l'IA, balayée par la Tirade ;
   * `single` : disparaît au premier contact (chez l'invité, quand l'hôte l'annonce) ;
   * `boostOnly` : n'accompagne que le boost de son porteur, s'éteint s'il est coupé (Sobriété).
   */
  readonly traits?: { radius?: number; avoid?: boolean; posed?: boolean; single?: boolean; boostOnly?: boolean };
  /** Déclenche le pouvoir : pose les entités, renvoie la durée active (s) et un libellé éventuel. */
  fire(h: PowerHost, r: RacerState): { active: number; label?: string };
  /** Un pas fixe de vie d'une entité (`e.age` déjà avancé). */
  step?(h: PowerHost, e: PowerEntity, dt: number): void;
  /** Chez l'invité : l'hôte annonce que ce pouvoir, lancé par `by`, vient de toucher `victim`. */
  remoteHit?(h: PowerHost, by: RacerState, victim: RacerState): void;
  /** Le bouclier (`shieldTime`) du porteur vient d'encaisser un coup pendant que l'entité vit. Renvoie le libellé de la parade (null : ce bouclier n'est pas le sien). */
  absorbed?(e: PowerEntity): string | null;
  /** Crée les meshes (une fois, si un pilote de la course a ce pouvoir) et renvoie la fonction de dessin. */
  view(kit: ViewKit): PowerDraw;
}
