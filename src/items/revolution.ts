/**
 * Révolution (DESIGN §5.6, docs/objets-2.md §2.3, §3.2 et §5.1) : le premier tiers de la course passe 3 s dans la cage dorée
 * (`SuitcaseSystem.cage`), sauf le lanceur. Ici : le tirage très rare et ses verrous, le choix des cibles, la fête affichée.
 *
 * Mise en scène : cocardes, bonnets et confettis. Aucune violence, aucune foule, aucun lien avec une personne ou un mouvement.
 */
import * as THREE from 'three';
import type { ItemKind, RaceContext, RacerState } from '../core/types';
import { createRng } from '../ai/rng';
import { allied } from '../core/teams';
import * as T from '../physics/tuning';
import * as I from './itemTuning';
import { createRevolutionMeshes, type RevolutionMeshes } from './revolutionVisuals';
import { SUITCASE_CAGED, SUITCASE_WARN, type SuitcaseSystem } from './suitcase';

/** Décale la graine : le tirage rare ne change ni la roulette, ni la Valise, ni les bots. */
const SEED_SALT = 0x4e701;

/** Nombre de places visées : le tiers de la course, arrondi (3 sur 8, 4 sur 12). */
export function revolutionPlaces(racerCount: number): number {
  return Math.max(1, Math.round(racerCount / 3));
}

/** Chance (0..1) par tirage à cette place : `REVOLUTION_CHANCE_SUM` partagée entre les places concernées, 0 ailleurs. */
export function revolutionChance(rank: number, racerCount: number): number {
  if (racerCount < I.RARE_MIN_KARTS || rank > racerCount || I.rankOutOf8(rank, racerCount) < I.REVOLUTION_MIN_RANK) return 0;
  let places = 0;
  for (let k = 1; k <= racerCount; k++) if (I.rankOutOf8(k, racerCount) >= I.REVOLUTION_MIN_RANK) places++;
  return I.REVOLUTION_CHANCE_SUM / places;
}

const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const smooth = (v: number): number => {
  const k = v < 0 ? 0 : v > 1 ? 1 : v;
  return k * k * (3 - 2 * k);
};
const frac = (v: number): number => v - Math.floor(v);

export class RevolutionSystem {
  readonly meshes: RevolutionMeshes;
  /** Karts mis en cage par le dernier appui (index). */
  readonly caged: number[] = [];
  /** Tirages rares tentés (équilibrage). */
  tries = 0;
  private drawn = false;
  private readonly rng: () => number;
  /** Par kart : progression à la dernière boîte, tirage rare permis, fête du lanceur (s restantes). */
  private readonly mark: number[] = [];
  private readonly far: boolean[] = [];
  private readonly party: number[] = [];
  private readonly found: number[] = [];

  constructor(
    private ctx: RaceContext,
    seed: number,
    private readonly suitcase: SuitcaseSystem,
    /** Intouchable pour l'instant (fusée, étoile, Remaniement, Photo sans moi). */
    private readonly exempt: (r: RacerState) => boolean,
    /** Bouclier ou Langue de Bois : pare et se consomme (vrai = paré). */
    private readonly parry: (r: RacerState, sourceId: number) => boolean,
  ) {
    this.rng = createRng((ctx.seed ?? seed) ^ SEED_SALT);
    this.meshes = createRevolutionMeshes(Math.max(8, ctx.racers.length));
  }

  // ───────────────────────── Tirage ─────────────────────────

  /** Boîte ramassée : tourner autour d'une rangée ne donne pas de tirage rare en plus. */
  box(index: number, progress: number): void {
    this.far[index] = progress - (this.mark[index] ?? -Infinity) >= I.RARE_MIN_PROGRESS;
    this.mark[index] = progress;
  }

  /** Tours restants au premier (0 = arrivé). */
  private leaderLeft(): number {
    if (this.ctx.laps === undefined) return Infinity;
    let best = -Infinity;
    for (const o of this.ctx.racers) if (o.progress > best) best = o.progress;
    return this.ctx.laps - best / this.ctx.track.length;
  }

  /** Tirage rare, avant la table ordinaire. Vrai : Révolution (une seule par course, objet encore en main compris). */
  draw(r: RacerState, index: number): boolean {
    const c = this.ctx;
    const chance = revolutionChance(r.rank, c.racers.length);
    // `allowedItems` : liste réduite d'un circuit (docs/objets-2.md §2.4) ; absente = tous les objets.
    const allowed = (c.track as { allowedItems?: readonly ItemKind[] }).allowedItems;
    if (this.drawn || chance <= 0 || c.arena || c.noGamble || (allowed && !allowed.includes('revolution'))) return false;
    if (!this.far[index] || c.raceTime < I.RARE_MIN_RACE_TIME || this.leaderLeft() < I.RARE_DRAW_END) return false;
    // En 50cc, un bot ne la tire jamais.
    if (c.difficulty === '50cc' && !r.isPlayer) return false;
    this.tries++;
    if (this.rng() >= chance) return false;
    this.drawn = true;
    return true;
  }

  /** Fin de course trop proche : l'objet en main devient un Coalition Boost. */
  expired(): boolean {
    return this.leaderLeft() < I.RARE_USE_END;
  }

  // ───────────────────────── Usage ─────────────────────────

  /** Cibles possibles pour le kart n° `index` (index écrits dans `found`), boucliers compris. */
  targets(index: number): number {
    const racers = this.ctx.racers;
    const r = racers[index];
    const last = revolutionPlaces(racers.length);
    let n = 0;
    for (let i = 0; i < racers.length; i++) {
      const o = racers[i];
      if (o === r || o.rank > last || allied(o, r) || (o.kart.respawnTime ?? 0) > 0 || this.ctx.isOut?.(o.id)) continue;
      if (this.exempt(o) || !this.suitcase.canCage(i)) continue;
      this.found[n++] = i;
    }
    return n;
  }

  /** Appui : nombre de karts mis en cage (liste dans `caged`), ou −1 si personne ne peut l'être (l'objet reste en main). */
  fire(index: number): number {
    const n = this.targets(index);
    this.caged.length = 0;
    if (n === 0) return -1;
    const r = this.ctx.racers[index];
    for (let k = 0; k < n; k++) {
      const i = this.found[k];
      if (this.parry(this.ctx.racers[i], r.id)) continue;
      if (this.suitcase.cage(i, I.REVOLUTION_CAGE_TIME, I.REVOLUTION_WARN, r.id)) this.caged.push(i);
    }
    this.celebrate(index, 0);
    return this.caged.length;
  }

  /** Fête du lanceur (image seulement) ; `age` : retard du réseau (s). */
  celebrate(index: number, age: number): void {
    this.party[index] = I.REVOLUTION_SHOW_TIME - Math.max(0, Math.min(I.REVOLUTION_SHOW_TIME, age));
  }

  update(dt: number, ctx: RaceContext): void {
    this.ctx = ctx;
    for (let i = 0; i < this.party.length; i++) if (this.party[i] > 0) this.party[i] = Math.max(0, this.party[i] - dt);
  }

  // ───────────────────────── Rendu ─────────────────────────

  render(alpha: number, time: number): void {
    const m = this.meshes;
    const back = (1 - alpha) * T.FIXED_DT;
    const racers = this.ctx.racers;
    const max = m.confetti.instanceMatrix.count;
    let nRose = 0;
    let nCap = 0;
    let nConf = 0;
    for (let i = 0; i < racers.length; i++) {
      const k = racers[i].kart;
      const code = this.suitcase.codes[i];
      const party = this.party[i] ?? 0;
      // La cage d'une Révolution se reconnaît à sa durée : même règle chez l'hôte et chez l'invité.
      const caged = code === SUITCASE_CAGED && Math.abs((k.cageTotal ?? 0) - I.REVOLUTION_CAGE_TIME) < 0.1;
      if (code !== SUITCASE_WARN && !caged && party <= 0) continue;
      const x = k.position.x - k.velocity.x * back;
      const y = k.position.y;
      const z = k.position.z - k.velocity.z * back;

      if (party > 0) {
        // Lanceur : un bonnet qui saute de joie, assez haut pour laisser voir la route, sous une gerbe de confettis.
        const age = I.REVOLUTION_SHOW_TIME - party;
        const pop = smooth(age / 0.25) * smooth(party / 0.3);
        _p.set(x, y + 3 + Math.abs(Math.sin(age * 6)) * 0.6, z);
        _q.setFromAxisAngle(UP, k.yaw + Math.sin(age * 5) * 0.5);
        m.caps.setMatrixAt(nCap++, _m.compose(_p, _q, _s.setScalar(Math.max(0.01, 1.35 * pop))));
        for (let j = 0; j < I.REVOLUTION_CONFETTI && nConf < max; j++) {
          const h = frac(j * 0.6180339);
          const u = frac(time * (0.55 + 0.3 * h) + h * 5.1);
          const a = j * 2.399963;
          const r = (0.6 + 3.2 * frac(j * 0.7548777)) * Math.sqrt(u);
          _p.set(x + Math.cos(a) * r, y + 1 + Math.sin(Math.min(1, u * 1.1 + 0.15) * Math.PI) * (3 + 1.4 * h), z + Math.sin(a) * r);
          nConf = this.paper(nConf, time, j, pop * Math.min(1, (1 - u) * 5));
        }
      }
      if (code === SUITCASE_WARN) {
        // Visé : une cocarde tourne au-dessus du kart et descend jusqu'à la chute de la cage.
        const u = smooth(this.suitcase.warned(i));
        _p.set(x, y + 4.4 - 1.1 * u, z);
        _q.setFromAxisAngle(UP, k.yaw + Math.sin(time * 9) * 0.55);
        m.cockades.setMatrixAt(nRose++, _m.compose(_p, _q, _s.setScalar(1.1 + 0.9 * u + 0.12 * Math.sin(time * 18))));
      } else if (caged && (k.cageTime ?? 0) > I.CAGE_OPEN_TIME * 0.4) {
        // En cage : cocarde au sommet, bonnet pour l'oiseau, quelques confettis.
        const sway = this.suitcase.sway[i];
        const lx = Math.cos(k.yaw);
        const lz = -Math.sin(k.yaw);
        const on = smooth(((k.cageTotal ?? 0) - (k.cageTime ?? 0) - T.CAGE_STOP_TIME * 0.7) / 0.2);
        if (on <= 0) continue;
        _p.set(x + lx * Math.sin(sway) * I.CAGE_ROPE, y + this.suitcase.lift[i], z + lz * Math.sin(sway) * I.CAGE_ROPE);
        _q.setFromEuler(_e.set(0, k.yaw, sway));
        _m.compose(_p, _q, _s.setScalar(1));
        _q2.identity();
        m.cockades.setMatrixAt(nRose++, _m2.compose(_p.set(0, 3.1, -0.45), _q2, _s.setScalar(1.05 * on)).premultiply(_m));
        m.caps.setMatrixAt(nCap++, _m2.compose(_p.set(0.45, 2.68, -I.CAGE_RADIUS * 0.62 - 0.05), _q2.setFromAxisAngle(UP, Math.PI), _s.setScalar(0.45 * on)).premultiply(_m));
        for (let j = 0; j < I.REVOLUTION_CONFETTI_CAGE && nConf < max; j++) {
          const h = frac(j * 0.6180339 + i * 0.37);
          const u = frac(time * (0.28 + 0.12 * h) + h * 3.7);
          const a = j * 2.399963 + i;
          const r = 1 + 1.7 * frac(j * 0.7548777);
          _p.set(x + Math.cos(a) * r, y + this.suitcase.lift[i] + 4.2 - u * 6, z + Math.sin(a) * r);
          nConf = this.paper(nConf, time, j, on * Math.min(1, u * 6, (1 - u) * 6));
        }
      }
    }
    m.show(nRose, nCap, nConf);
  }

  /** Un confetti qui tournoie à `_p`. */
  private paper(n: number, time: number, j: number, scale: number): number {
    _q.setFromEuler(_e.set(time * 6 + j, time * 4 + j * 1.7, time * 5 + j * 0.9));
    this.meshes.confetti.setMatrixAt(n, _m2.compose(_p, _q, _s.setScalar(Math.max(0.01, scale))));
    return n + 1;
  }

  dispose(): void {
    this.meshes.dispose();
  }
}
