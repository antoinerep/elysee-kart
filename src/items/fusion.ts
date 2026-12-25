/**
 * Fusion (DESIGN §5.9, docs/objets-2.md §7.1) : le kart s'accroche à celui classé juste devant. Ici : le tirage très rare et ses
 * verrous, le choix de la cible, et le gros nœud qui relie les deux karts. L'attelage lui-même est dans `src/core/fusion.ts`.
 */
import * as THREE from 'three';
import type { RaceContext, RacerState } from '../core/types';
import { createRng } from '../ai/rng';
import * as T from '../physics/tuning';
import { createToonMaterial } from '../track/TrackBuilder';
import * as I from './itemTuning';
import { mergeColored } from './itemVisuals';
import type { RareLocks } from './rare';

/** Décale la graine : ce tirage ne change ni la roulette, ni les autres objets, ni les bots. */
const SEED_SALT = 0xf0510;

/** Chance (0..1) par tirage à cette place : `FUSION_CHANCE_SUM` partagée entre les places concernées, 0 ailleurs. */
export function fusionChance(rank: number, racerCount: number): number {
  if (racerCount < I.RARE_MIN_KARTS || rank > racerCount || I.rankOutOf8(rank, racerCount) < T.FUSION_MIN_RANK) return 0;
  let places = 0;
  for (let k = 1; k <= racerCount; k++) if (I.rankOutOf8(k, racerCount) >= T.FUSION_MIN_RANK) places++;
  return T.FUSION_CHANCE_SUM / places;
}

const PINK = 0xff5fa2;
const DARK = 0xd93b80;
const GOLD = 0xffd23f;

/** Gros nœud couché sur le ruban qui relie les karts ; le ruban est le long de Z, de longueur 1. */
function bowGeometry(): THREE.BufferGeometry {
  const parts = [
    { geo: new THREE.BoxGeometry(0.34, 0.1, 1), color: PINK },
    { geo: new THREE.BoxGeometry(0.1, 0.12, 1), color: GOLD },
    { geo: new THREE.SphereGeometry(0.2, 8, 6).translate(0, 0.16, 0), color: GOLD },
  ];
  for (const s of [-1, 1]) {
    parts.push(
      { geo: new THREE.SphereGeometry(0.36, 10, 7).scale(1.25, 0.5, 0.75).rotateZ(s * 0.35).translate(s * 0.5, 0.3, 0), color: PINK },
      { geo: new THREE.SphereGeometry(0.2, 8, 6).scale(1.25, 0.56, 0.8).rotateZ(s * 0.35).translate(s * 0.56, 0.35, 0), color: DARK },
    );
  }
  return mergeColored(parts);
}

const _dir = new THREE.Vector3();
const _z = new THREE.Vector3(0, 0, 1);

export class FusionSystem {
  readonly bow: THREE.Mesh;
  /** Déjà sortie dans cette course (encore en main comprise). */
  drawn = false;
  /** Tirages tentés (équilibrage). */
  tries = 0;
  private readonly rng: () => number;

  constructor(
    private readonly ctx: RaceContext,
    seed: number,
    private readonly rare: RareLocks,
    busy: (index: number) => boolean,
  ) {
    this.rng = createRng((ctx.seed ?? seed) ^ SEED_SALT);
    if (ctx.fusion) ctx.fusion.busy = busy;
    this.bow = new THREE.Mesh(ctx.fusion ? bowGeometry() : new THREE.BufferGeometry(), createToonMaterial({ vertexColors: true }));
    this.bow.visible = this.bow.frustumCulled = false;
  }

  /** Tirage à part, avant la table ordinaire. Vrai : Fusion. */
  draw(r: RacerState, index: number): boolean {
    const chance = this.ctx.fusion ? fusionChance(r.rank, this.ctx.racers.length) : 0;
    if (chance <= 0 || !this.rare.open(index, 'fusion', this.drawn)) return false;
    this.tries++;
    if (this.rng() >= chance) return false;
    this.drawn = true;
    return true;
  }

  /** Kart auquel le n° `index` s'accrocherait maintenant, ou −1. En 50cc, un bot ne s'accroche jamais à un joueur. */
  target(index: number): number {
    const c = this.ctx;
    const to = c.fusion?.target(index) ?? -1;
    return to >= 0 && c.difficulty === '50cc' && !c.racers[index].isPlayer && c.racers[to].isPlayer ? -1 : to;
  }

  /** Appui : renvoie le n° du kart accroché, −1 si personne (l'objet reste en main). */
  fire(index: number): number {
    const to = this.target(index);
    return to >= 0 && this.ctx.fusion?.hook(index, to) ? to : -1;
  }

  /** `back` : retard de l'image sur le dernier pas (s). */
  render(back: number, time: number): void {
    const u = this.ctx.fusion;
    this.bow.visible = !!u && u.phase !== 'idle';
    if (!u || !this.bow.visible) return;
    const a = this.ctx.racers[u.front].kart;
    const b = this.ctx.racers[u.rear].kart;
    const ax = a.position.x - a.velocity.x * back;
    const az = a.position.z - a.velocity.z * back;
    const bx = b.position.x - b.velocity.x * back;
    const bz = b.position.z - b.velocity.z * back;
    _dir.set(ax - bx, a.position.y - b.position.y, az - bz);
    const d = Math.max(0.01, _dir.length());
    this.bow.position.set((ax + bx) / 2, (a.position.y + b.position.y) / 2 + 0.75 + Math.sin(time * 9) * 0.03, (az + bz) / 2);
    this.bow.quaternion.setFromUnitVectors(_z, _dir.divideScalar(d));
    // Pendant l'accroche, le ruban s'étire jusqu'au kart de derrière ; le nœud grandit en arrivant.
    this.bow.scale.set(u.phase === 'hook' ? 0.7 : 1, u.phase === 'hook' ? 0.7 : 1, d);
  }

  dispose(): void {
    if (this.ctx.fusion) this.ctx.fusion.busy = null;
    this.bow.geometry.dispose();
    (this.bow.material as THREE.Material).dispose();
  }
}
