/**
 * Berlin, variante « Nuit du 9 novembre 1989 » (DESIGN §7.0.0 quaterdecies) : le Mur s'ouvre, toute la ville est dans la rue.
 * Mur peint à brèches, foule qui danse dessus et se hisse, files de petites voitures, retrouvailles, soupe et thermos, porte de
 * Brandebourg illuminée ; au dernier tour, deux pans s'écartent sur une vague de lumière, feu d'artifice et confettis.
 *
 * Ton : joie et émotion. Ni arme, ni mirador, ni emblème, ni slogan, ni personne réelle ; les deux gardes ont la casquette à la
 * main et reçoivent des fleurs. Décor seulement : tout le monde est derrière les murs de piste. Mouvements : fonctions pures
 * du temps de course (`updateShow`), pause comprise.
 */
import * as THREE from 'three';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import { mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { Skin } from '../bruxelles/skin';
import type { XZ } from '../common/occupancy';
import type { PropKit } from '../londres/kit';
import { skyBeams } from '../lyon/lumignons';
import { FestaConfetti, releaseAt } from '../venise/carnavalFx';
import { placeY } from './kit';
import { BERLIN } from './layout';
import { CarQueue, type Lane, type Parked } from './nuit89Cars';
import { BerlinerKit, HAND, SEAT, type Act, type Berliner, type Item, type NightClock } from './nuit89Figures';
import { SHELL, SPARK, SparkField, glowOwn, lampPools, lightWave, type Door, type Pool } from './nuit89Lights';
import { MURAL_NAMES, PartyWall, WALL, slidingPan } from './nuit89Wall';
import type { BerlinVille, CrowdZone } from './ville';

export const N89 = 'berlin:nuit89:';
/** Écart (m) entre le mur de piste et le pied du Mur ; entre l'axe d'une file de voitures et le mur de piste. */
export const WALL_GAP = 1;
export const LANE_LAT = 2.45;
/** Personne à moins de (m) du mur de piste, bras compris. */
export const KEEP_OUT = 0.72;

const COATS = [0x3f6f9e, 0x9a4a3a, 0xd9a441, 0x5f8a6a, 0x7a5a8a, 0xb8b2a4, 0xc8584a, 0x4a5a6e, 0xe0b48a, 0x8a6a4a, 0x2f8a8a, 0xd87a9a] as const;
const SCARVES = [0xe8364f, 0xffcf4a, 0xffffff, 0x4fc0a0, 0xff9a3a, 0x8fd0f0, 0xe85fa0] as const;
const HATS = [0xc8283a, 0x2f6fae, 0xf2c53d, 0x3f8a5a, 0xf4ead2, 0xd8782a, 0x7a3f9a] as const;
const HAIRS = [0x2b1d14, 0x5a3b22, 0xc79a54, 0xa8a4a0, 0x8c4a2a, 0x1c1a1a] as const;
const TROUSERS = [0x3a4a6a, 0x4a4038, 0x2c3440, 0x6b5a48, 0x5a6a8a] as const;
const SKINS = [0xf0c8a4, 0xd9a37a, 0xa86f4a, 0x7a4b32, 0xf6d7bb] as const;
const CONFETTI = [0xffcf4a, 0xff5a6e, 0xffffff, 0x5fc0f0, 0x6fd08a, 0xff9a3a, 0xffa0c8, 0xffe9a8] as const;
const WARM = 0xffc070;

interface Stretch {
  side: 1 | -1;
  /** Pans pleins (abscisses, m). */
  solid: Array<readonly [number, number]>;
}

export interface Nuit89Info {
  people: number;
  /** Places de toute la foule (tests). */
  crowd: readonly Berliner[];
  wall: number;
  cars: readonly CarQueue[];
  pans: ReadonlyArray<{ mesh: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; at: readonly [number, number] }>;
  sparks: SparkField;
  confetti: FestaConfetti;
  clock: NightClock;
  open: readonly number[];
}

/** Ouverture d'un pan (0 à 1), selon l'avancement du meneur dans son dernier tour. */
export function openAt(leadLaps: number, laps: number, [a, b]: readonly [number, number]): number {
  if (laps <= 0) return 0;
  const u = Math.max(0, Math.min(1, (leadLaps - (laps - 1) - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

export class Nuit89 {
  private readonly W: number;
  private readonly L: number;
  private readonly rand = mulberry32(19891109);
  private readonly walls: Stretch[] = [];
  private readonly lanes: Lane[] = [];
  private readonly parked: Parked[] = [];
  private readonly people: Berliner[] = [];
  private readonly pools: Pool[] = [];
  private readonly sparks = new SparkField();
  private readonly doors: Array<Door & { at: readonly [number, number]; pans: Array<{ from: THREE.Vector3; to: THREE.Vector3; yaw: number; w: number; cell: string }> }> = [];
  private readonly party: PartyWall;
  private readonly v = new THREE.Vector3();

  constructor(
    private readonly track: BuiltTrack,
    private readonly ville: BerlinVille,
    private readonly kit: PropKit,
    private readonly ground: number,
    private readonly sAt: (x: number, z: number) => number,
    private readonly corridor: { x0: number; x1: number; z: number; half: number },
  ) {
    this.W = track.wallHalfWidth;
    this.L = track.length;
    this.party = new PartyWall(ville.skin, kit, ground);
  }

  private pick<T>(a: readonly T[]): T {
    return a[Math.floor(this.rand() * a.length) % a.length];
  }

  // -------------------------------------------------------------------------
  // Terrains : à appeler avant les rangées et le mobilier
  // -------------------------------------------------------------------------

  /** Pose le plan : pans du Mur, files de voitures. Leurs terrains sont interdits au reste du décor. */
  reserve(): void {
    const { sAt, ville, W } = this;
    const strip = (s0: number, s1: number, side: number, lat0: number, lat1: number): void => {
      for (let s = s0; s <= s1; s += 0.8) for (let l = lat0; l <= lat1; l += 0.6) {
        const [x, z] = ville.at(s, side * (W + l));
        ville.reserveDisk(x, z, 0.4);
      }
    };
    const stretch = (side: 1 | -1, a: number, b: number, gaps: ReadonlyArray<readonly [number, number]>): void => {
      const solid: Array<readonly [number, number]> = [];
      let s = a;
      for (const [g0, g1] of gaps) {
        solid.push([s, g0]);
        s = g1;
      }
      solid.push([s, b]);
      this.walls.push({ side, solid });
      strip(a - 1, b + 1, side, 0.4, WALL_GAP + WALL.t + 0.6);
    };
    // le long de la Spree, au bord de l'eau, à Potsdamer Platz, puis autour du Checkpoint
    const e = (x: number): number => sAt(x, BERLIN.esg.z);
    stretch(-1, e(BERLIN.esg.x0 + 2), e(BERLIN.esg.x1), [[e(42), e(51)], [e(94), e(106)], [e(150), e(159)], [e(202), e(211)]]);
    const [p0, p1] = [sAt(-316, 56), sAt(-293, 146)];
    stretch(-1, p0, p1, [[p0 + 24, p0 + 33], [p0 + 62, p0 + 72]]);
    const [c0, c1] = [sAt(-158, 228), sAt(-57, 230)];
    stretch(1, c0, c1, [[c0 + 34, c0 + 43], [c1 - 43, c1 - 34]]);

    // files de voitures : Unter den Linden (vers la Porte) et Kiez
    const lane = (s0: number, s1: number, side: 1 | -1): void => {
      const P = (s: number): THREE.Vector3 => {
        const [x, z] = ville.at(s, side * (W + LANE_LAT));
        return new THREE.Vector3(x, this.ground, z);
      };
      this.lanes.push({ a: P(s0), b: P(s1) });
      strip(s0 - 2, s1 + 2, side, 0.4, LANE_LAT + 1.2);
    };
    lane(sAt(122, 0), sAt(-3, 0), -1);
    lane(sAt(27, 200), sAt(111, 200), 1);

    // pans perpendiculaires de part et d'autre de la chaussée, juste après la Porte
    for (const g of [-1, 1]) {
      for (let z = W + 0.6; z < W + 10.6; z += 0.7) for (const x of [-39, -38.2, -37.4, -36.6, -35.8, -35]) ville.reserveDisk(x, g * z, 0.5);
    }
  }

  // -------------------------------------------------------------------------
  // Foule
  // -------------------------------------------------------------------------

  private who(x: number, y: number, z: number, yaw: number, act: Act, o: Partial<Berliner> = {}): Berliner {
    const bare = this.rand() < 0.45;
    const p: Berliner = {
      x, y, z, yaw, act, item: 'none', phase: this.rand(), coat: this.pick(COATS), scarf: this.pick(SCARVES), hat: bare ? this.pick(HAIRS) : this.pick(HATS), bare,
      pants: this.pick(TROUSERS), skin: this.pick(SKINS), scale: 0.95 + this.rand() * 0.14, range: 0, scene: false, ...o,
    };
    this.people.push(p);
    return p;
  }

  /** Place libre pour un passant de la foule : hors de portée des karts, raccourci compris, et pas dans un mur. */
  private free(x: number, z: number, solid = true): boolean {
    const c = this.corridor;
    if (this.ville.dist(x, z) < this.W + KEEP_OUT + 0.05 || (solid && !this.ville.clear(x, z, KEEP_OUT)) || this.ville.wet(x, z)) return false;
    return !(Math.abs(z - c.z) < c.half + 1.1 && x > c.x0 - 2 && x < c.x1 + 2);
  }

  /** Quelqu'un de la foule, le long de la rue, tourné vers la piste. Ignoré si la place est prise. */
  private bystander(s: number, side: 1 | -1, lat: number, act: Act, item: Item = 'none', scene = false): void {
    const m = this.ville.frame(s, side * (this.W + lat), (this.rand() - 0.5) * 0.7);
    const e = m.elements;
    if (!this.free(e[12], e[14])) return;
    const p = this.who(e[12], this.ground, e[14], Math.atan2(e[8], e[10]), act, { item, scene });
    if (item === 'sparkler') this.sparkler(p);
  }

  private sparkler(p: Berliner): void {
    const [c, s] = [Math.cos(p.yaw) * p.scale, Math.sin(p.yaw) * p.scale];
    this.sparks.add(SPARK.cierge, p.x + HAND.x * c + HAND.z * s, p.y + (HAND.y + 0.44) * p.scale, p.z - HAND.x * s + HAND.z * c, 0.95, this.pick([0xffd27a, 0xffe2a0, 0xffc060]), p.phase, this.rand() < 0.5);
  }

  /** Rangs de spectateurs serrés. */
  private packed(s0: number, s1: number, side: 1 | -1, lats: readonly number[], gap: number): void {
    const step = gap * 1.9;
    for (const [k, lat] of lats.entries()) for (let s = s0 + (k % 2) * step * 0.5; s < s1; s += step * (0.75 + this.rand() * 0.5)) {
      const r = this.rand();
      this.bystander(s, side, lat + this.rand() * 0.25, r < 0.4 ? 'cheer' : r < 0.55 ? 'clap' : r < 0.68 ? 'dance' : 'idle', r > 0.8 ? 'sparkler' : r > 0.76 ? 'cup' : r > 0.72 ? 'flowers' : 'none');
    }
  }

  /** Personne d'une scène, dans le repère `m` (+z vers la piste). */
  private actor(m: THREE.Matrix4, x: number, z: number, yaw: number, act: Act, o: Partial<Berliner> = {}, y = 0): Berliner {
    this.v.set(x, y, z).applyMatrix4(m);
    return this.who(this.v.x, this.v.y, this.v.z, Math.atan2(m.elements[8], m.elements[10]) + yaw, act, { scene: true, ...o });
  }

  private hug(m: THREE.Matrix4, x: number, z: number, turn = 0, a: Partial<Berliner> = {}, b: Partial<Berliner> = {}): void {
    const d = 0.24;
    const [c, s] = [Math.cos(turn) * d, Math.sin(turn) * d];
    const phase = this.rand();
    this.actor(m, x - c, z + s, turn + Math.PI / 2, 'hug', { phase, ...a });
    this.actor(m, x + c, z - s, turn - Math.PI / 2, 'hug', { phase, ...b });
  }

  /** Grand-mère et petit-fils, valise posée. */
  private family(m: THREE.Matrix4, x: number, z: number): void {
    this.hug(m, x, z, 0.3, { coat: 0x7a4a6a, hat: 0xeae6de, bare: true, scale: 0.94, scarf: 0xffffff }, { coat: 0xe8b03a, hat: 0xc8283a, bare: false, scale: 0.7 });
    this.actor(m, x + 1, z - 0.5, -0.9, 'clap', { coat: 0x3f6f9e });
    this.kit.box(x - 0.9, 0, z - 0.2, 0.7, 0.5, 0.24, 0x9a5a34, 0.4, m);
  }

  // -------------------------------------------------------------------------
  // Le Mur
  // -------------------------------------------------------------------------

  private edge(s: number, side: number, lat: number): XZ {
    return this.ville.at(s, side * (this.W + lat));
  }

  private buildWalls(): void {
    const { party, ville, ground } = this;
    const top = ground + WALL.h;
    let k = 0;
    for (const { side, solid } of this.walls) {
      for (const [s0, s1] of solid) {
        const n = Math.max(1, Math.round((s1 - s0) / 3));
        const S = Array.from({ length: n + 1 }, (_, i) => s0 + ((s1 - s0) * i) / n);
        if (side > 0) S.reverse(); // de gauche à droite pour qui regarde le Mur depuis la piste
        party.run(S.map((s) => this.edge(s, side, WALL_GAP)), S.map((s) => this.edge(s, side, WALL_GAP + WALL.t)));
        this.atop(s0 + 1.6, s1 - 1.6, side, top);
      }
      // brèches : lumière, retrouvailles, on se hisse, on fait sauter des éclats
      for (let i = 0; i + 1 < solid.length; i++) {
        const [a, b] = [solid[i][1], solid[i + 1][0]];
        const mid = (a + b) / 2;
        const [x, z] = this.edge(mid, side, 3.4);
        this.pools.push({ x, y: 0.04, z, r: 8.5, color: 0x8a6030 });
        for (const e of [a + 0.4, b - 0.4]) {
          const [hx, hz] = this.edge(e, side, WALL_GAP + WALL.t + 0.4);
          this.kit.cyl(hx, ground, hz, 0.07, 3.9, 0x3a4048, undefined, 6);
          this.kit.box(hx, ground + 3.8, hz, 0.4, 0.3, 0.4, 0xffe6b0);
          this.sparks.add(SPARK.halo, hx, ground + 3.95, hz, 3, WARM, this.rand());
        }
        this.climb(a, side, 1);
        this.climb(b, side, -1);
        const m = ville.frame(mid, side * (this.W + 2.6));
        if (this.isDoor(mid, side)) continue;
        const wide = b - a;
        if (k % 2) this.family(m, -wide * 0.14, 0);
        else this.hug(m, -wide * 0.12, 0.3, 0.2, {}, { item: 'suitcase' });
        for (let j = 0; j < 4; j++) this.actor(m, (j - 1.2) * 0.95, -4.6 - (j % 2) * 1.2, 0, 'walk', { range: 2.6, item: this.pick(['suitcase', 'none', 'flowers'] as const), scene: false });
        this.actor(m, wide * 0.2, 0.7, -0.4, 'cheer');
        k++;
      }
    }
    this.gateWalls(top);
    this.banners(top);
  }

  private isDoor(s: number, side: number): boolean {
    const [x, z] = this.edge(s, side, 0);
    return this.doors.some((d) => Math.hypot(d.x - x, d.z - z) < 8);
  }

  /** Foule debout, assise et dansante sur le Mur. */
  private atop(s0: number, s1: number, side: number, y: number): void {
    for (let s = s0; s < s1; s += 1.6 + this.rand() * 1.1) {
      const r = this.rand();
      const sits = r < 0.42;
      const lat = sits ? WALL_GAP + 0.42 : WALL_GAP + 0.62 + this.rand() * 0.35;
      const m = this.ville.frame(s, side * (this.W + lat), (this.rand() - 0.5) * (sits ? 0.3 : 0.8));
      const e = m.elements;
      const act: Act = sits ? 'sit' : r < 0.7 ? 'dance' : r < 0.85 ? 'cheer' : r < 0.93 ? 'clap' : 'idle';
      const item: Item = this.rand() < (sits ? 0.24 : 0) || act === 'idle' ? 'sparkler' : 'none';
      const p = this.who(e[12], y, e[14], Math.atan2(e[8], e[10]), act, { item });
      if (sits) p.y = y + 0.06 - SEAT * p.scale;
      if (item === 'sparkler') this.sparkler(p);
    }
  }

  /** Au bord d'une brèche : là-haut on tend la main, en bas on grimpe sur une caisse ; à côté, un petit marteau. */
  private climb(s: number, side: number, way: 1 | -1): void {
    const [ax, az] = this.edge(s, side, 1.75);
    const [bx, bz] = this.edge(s + way * 0.5, side, 1.75);
    const along = Math.atan2(bx - ax, bz - az);
    const m = placeY(ax, this.ground, az, along);
    this.actor(m, 0, -0.42, 0, 'reach', {}, WALL.h);
    this.kit.box(0.12, 0, 0.92, 0.8, 0.95, 0.75, 0xa8743a, 0, m);
    this.actor(m, 0.12, 0.95, Math.PI, 'climb', { phase: 0.4 }, 0.95);
    // marteau : la figure tourne le dos à la brèche, les éclats sautent vers elle
    this.actor(m, -0.42 * side * way, 0.62, Math.PI, 'hammer', { item: 'hammer', scale: 0.95 });
    for (let i = 0; i < 5; i++) {
      this.v.set(-0.42 * side * way + 0.2 * (i - 2) * 0.3, 1.15, 0.06).applyMatrix4(m);
      const go = 0.5 + this.rand() * 0.7;
      this.sparks.add(SPARK.eclat, this.v.x, this.v.y, this.v.z, 0.07 + this.rand() * 0.05, this.pick([0xe8dcc8, 0xff9a3a, 0x5fb0e0, 0xe85f7a]), i * 0.03 + 0.2, i > 2, [Math.sin(along) * go + (this.rand() - 0.5), 1.4 + this.rand() * 1.4, Math.cos(along) * go + (this.rand() - 0.5), 1.5708]);
    }
  }

  /** Deux pans en travers, de part et d'autre de la chaussée : ils s'ouvrent au dernier tour. */
  private gateWalls(top: number): void {
    const { W, ground, ville } = this;
    const [xf, xb] = [-35.2, -36.7];
    const at: readonly [number, number] = [-0.02, 0.03];
    for (const g of [-1, 1] as const) {
      const [z0, z1] = [W + 6.1, W + 10.4]; // pan fixe, côté façades
      const zs = [g * z0, g * (z0 + z1) * 0.5, g * z1].sort((a, b) => b - a); // vu de l'est, la gauche est au sud
      this.party.run(zs.map((z) => [xf, z] as const), zs.map((z) => [xb, z] as const), [false, false], true);
      const w = 5.2;
      const zc = g * (W + 0.85 + w / 2);
      const from = new THREE.Vector3(-37.1, ground, zc);
      this.doors.push({ x: -37.6, z: zc, yaw: Math.PI / 2, w, at, pans: [{ from, to: from.clone().add(this.v.set(0, 0, g * 4.6)), yaw: Math.PI / 2, w, cell: MURAL_NAMES[g > 0 ? 1 : 0] }] });
      ville.skin.panel(placeY(-37.45, ground, zc, Math.PI / 2), 0.25 - w / 2, w / 2 - 0.25, 0, WALL.h, 0, 'lueur');
      for (let i = 0; i < 3; i++) {
        const p = this.who(-36, top, g * (z0 + 0.7 + i * 1.3), Math.PI / 2 + (this.rand() - 0.5) * 0.6, (['dance', 'cheer', 'dance'] as const)[i], { scene: true });
        p.y = top;
      }
    }
  }

  /** Banderoles tendues au-dessus du Mur, et pancartes. */
  private banners(top: number): void {
    const { ville, W, kit, sAt } = this;
    const flag = (s: number, side: number, cell: string, w: number): void => {
      const m = ville.frame(s, side * (W + WALL_GAP + 1.05));
      const y = top - this.ground + 2.35;
      for (const x of [-w / 2, w / 2]) kit.box(x, WALL.h, 0, 0.1, 3.85, 0.1, 0x8a6a44, 0, m);
      ville.skin.panel(m, -w / 2, w / 2, y, y + 1.45, 0.07, cell);
      ville.skin.panel(m.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI)), -w / 2, w / 2, y, y + 1.45, 0.07, cell);
    };
    const e = (x: number): number => sAt(x, BERLIN.esg.z);
    flag(e(28), -1, 'willkommen', 7.6);
    flag(e(74), -1, 'herzen', 6);
    flag(e(128), -1, 'willkommen', 7.6);
    flag(e(182), -1, 'haende', 6);
    flag(e(230), -1, 'hallo', 4.6);
    const [p0, p1] = [sAt(-316, 56), sAt(-293, 146)];
    flag(p0 + 12, -1, 'willkommen', 7.6);
    flag(p0 + 48, -1, 'herzen', 6);
    flag(p1 - 9, -1, 'hallo', 4.6);
    const [c0, c1] = [sAt(-158, 228), sAt(-57, 230)];
    flag(c0 + 16, 1, 'haende', 6);
    flag((c0 + c1) / 2, 1, 'willkommen', 7.6);
    flag(c1 - 16, 1, 'hallo', 4.6);
  }

  /** Pancarte de carton sur un manche, plantée devant quelqu'un. */
  private placard(s: number, side: 1 | -1, lat: number, cell: 'willkommen' | 'hallo' | 'herzen'): void {
    const m = this.ville.frame(s, side * (this.W + lat), side * -0.35);
    if (!this.free(m.elements[12], m.elements[14])) return;
    const w = cell === 'hallo' ? 1.5 : 2.3;
    this.kit.box(0.27, 0.85, 0.32, 0.05, 1.5, 0.05, 0x9a6a3a, 0, m);
    this.ville.skin.panel(m, 0.27 - w / 2, 0.27 + w / 2, 2.1, 2.1 + w * 0.27, 0.36, cell);
    this.kit.box(0.27, 2.08, 0.32, w + 0.06, w * 0.27 + 0.04, 0.03, 0xb08a5a, 0, m);
    this.actor(m, 0, 0, 0, 'give', {});
    this.ville.reserveDisk(m.elements[12], m.elements[14], 0.7);
  }

  // -------------------------------------------------------------------------
  // Scènes de rue
  // -------------------------------------------------------------------------

  /** Brasero : tonneau, flammes, chaleur. */
  private brazier(x: number, z: number): void {
    const g = this.ground;
    this.kit.cyl(x, g, z, 0.42, 0.85, 0x5a4a44, undefined, 8);
    for (const [r, h, c] of [[0.36, 0.9, 0xff8a2a], [0.22, 1.2, 0xffd25a]] as const) this.kit.prim('cone4', x, g + 0.85 + h / 2, z, r, h, r, c, r * 3);
    this.sparks.add(SPARK.halo, x, g + 1.25, z, 4.4, 0xff9a3a, this.rand());
    this.sparks.add(SPARK.fumee, x, g + 2, z, 2.2, 0x9a94a8, this.rand(), false, [0.2, 1.1, 0.12, 4.5]);
    this.pools.push({ x, y: 0.02, z, r: 6.5, color: 0x7a4218 });
    this.ville.reserveDisk(x, z, 0.8);
  }

  /** Comptoir de soupe et de thé : marmites, gobelets, thermos, enseigne peinte. */
  private soup(m: THREE.Matrix4): void {
    const k = this.kit;
    k.box(0, 0, 0, 3.4, 0.95, 0.9, 0xd9a441, 0, m);
    k.box(0, 0.95, 0, 3.6, 0.08, 1.1, 0xfbf3de, 0, m);
    for (const x of [-1.05, -0.2]) {
      k.cyl(x, 1.03, 0, 0.34, 0.5, 0x8a9098, m, 8);
      k.cyl(x, 1.53, 0, 0.3, 0.02, 0xe8a03a, m, 8);
    }
    for (let i = 0; i < 4; i++) k.cyl(0.4 + i * 0.22, 1.03, 0.2 - (i % 2) * 0.3, 0.07, 0.16, [0xe2574a, 0xffffff, 0x3f9fd8, 0xffcf4a][i], m, 6);
    k.cyl(1.4, 1.03, -0.1, 0.12, 0.45, 0xc8283a, m, 6);
    k.cyl(1.4, 1.48, -0.1, 0.09, 0.12, 0xe8e2d6, m, 6);
    for (const x of [-1.75, 1.75]) k.box(x, 0, -0.35, 0.09, 3, 0.09, 0x6a4a32, 0, m);
    k.box(0, 2.25, -0.35, 3.6, 0.9, 0.06, 0x6a4a32, 0, m);
    this.ville.skin.panel(m, -1.7, 1.7, 2.28, 3.12, -0.31, 'suppe');
    this.v.set(-0.6, 1.7, 0).applyMatrix4(m);
    this.sparks.add(SPARK.fumee, this.v.x, this.v.y, this.v.z, 1.3, 0xd8dcec, 0.2, false, [0.1, 0.5, 0.08, 3]);
    this.pools.push({ x: this.v.x, y: 0.02, z: this.v.z, r: 5, color: 0x6a4824 });
    this.actor(m, -0.5, -0.8, 0, 'give', { item: 'cup', coat: 0xfbf3de });
    this.actor(m, 0.8, -0.85, 0, 'idle', { item: 'cup' });
    for (const [x, act, item] of [[-1.1, 'idle', 'cup'], [0.1, 'give', 'none'], [1.2, 'idle', 'cup']] as const) this.actor(m, x, 1, Math.PI, act, { item });
    this.ville.reserveDisk(m.elements[12], m.elements[14], 2.2);
  }

  /** Une musicienne sur sa chaise, son accordéon, et ceux qui battent des mains autour. */
  private musician(x: number, z: number, yaw: number, circle = true): void {
    const m = this.ville.put(x, z, yaw);
    const k = this.kit;
    k.box(0, 0.42, -0.02, 0.5, 0.06, 0.5, 0xa8743a, 0, m);
    k.box(0, 0.48, -0.26, 0.5, 0.6, 0.05, 0xa8743a, 0, m);
    for (const a of [-0.2, 0.2]) for (const b of [-0.22, 0.18]) k.box(a, 0, b, 0.05, 0.42, 0.05, 0x7a5228, 0, m);
    const p = this.actor(m, 0, 0, 0, 'play', { item: 'accordion', coat: 0x2f6fae, scarf: 0xffcf4a, hat: 0x5a3b22, bare: true, scale: 1.05 });
    p.y = this.ground + 0.5 - SEAT * p.scale;
    this.pools.push({ x, y: 0.02, z, r: 5, color: 0x7a5428 });
    if (circle) for (let i = 0; i < 7; i++) {
      const a = -1.5 + i * 0.5;
      this.actor(m, Math.sin(a) * 2.6, Math.cos(a) * 2.6, a + Math.PI, i % 3 === 1 ? 'dance' : 'clap');
    }
    this.ville.reserveDisk(x, z, 1);
  }

  /** Ronde : `n` personnes se tiennent par la main et tournent. */
  private ring(x: number, z: number, r: number, n: number): void {
    for (let i = 0; i < n; i++) this.who(x, this.ground, z, (i / n) * Math.PI * 2, 'ring', { range: r, scale: 1, phase: (i % 2) * 0.02 + 0.3, scene: true });
    this.ville.reserveDisk(x, z, r + 0.6);
  }

  /** Voiture à l'arrêt au bord de la rue ; `pops` : celle qui pétarade, entourée de rieurs. */
  private halted(m: THREE.Matrix4, pops: boolean): void {
    this.parked.push({ m, pops });
    this.ville.reserveDisk(m.elements[12], m.elements[14], 2);
    this.actor(m, -1.5, 0.5, Math.PI / 2, 'tap');
    this.actor(m, 1.55, -0.3, -Math.PI / 2, pops ? 'clap' : 'give', { item: pops ? 'none' : 'banana' });
    this.actor(m, 0.5, 2.5, Math.PI, 'give', { item: 'flowers' });
    if (!pops) return;
    for (let i = 0; i < 6; i++) {
      const [x, z] = [-2.4 + i * 0.95, i % 2 ? 3.4 : -3.1];
      this.v.set(x, 0, z).applyMatrix4(m);
      if (this.free(this.v.x, this.v.z, false)) this.actor(m, x, z, i % 2 ? Math.PI : 0, i % 3 ? 'clap' : 'cheer');
    }
    this.v.set(-0.5, 0.35, -1.85).applyMatrix4(m);
    const e = m.elements;
    for (let i = 0; i < 6; i++) this.sparks.add(SPARK.fumee, this.v.x, this.v.y, this.v.z, 1.3, 0xb8b4c4, i / 6, false, [-e[8] * 0.7 + (i % 3) * 0.12, 0.55, -e[10] * 0.7, 2.2]);
  }

  private streets(): void {
    const { sAt, ville, W, kit, ground } = this;
    // --- Files de voitures : passages illuminés aux deux bouts, passants qui tapent sur les capots
    for (const { a, b } of this.lanes) {
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      for (const [q, way] of [[a, 1], [b, -1]] as const) {
        const m = placeY(q.x, ground, q.z, yaw + (way > 0 ? 0 : Math.PI)).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.75));
        ville.skin.panel(m, -1.15, 1.15, 0, 2.55, 0, 'lueur');
        ville.skin.panel(m.clone().multiply(placeY(0, 0, -0.3, Math.PI)), -1.15, 1.15, 0, 2.55, 0, 'lueur');
        for (const x of [-1.24, 1.24]) kit.box(x, 0, -0.15, 0.2, 3.5, 0.5, 0xd8d0c0, 0, m);
        kit.box(0, 2.55, -0.15, 2.7, 0.2, 0.5, 0xd8d0c0, 0, m);
        for (const [f, z] of [[0, 0.12], [Math.PI, -0.42]] as const) ville.skin.panel(m.clone().multiply(placeY(0, 0, z, f)), -1.7, 1.7, 2.8, 3.45, 0, 'willkommen');
        this.pools.push({ x: m.elements[12], y: 0.03, z: m.elements[14], r: 4.5, color: 0x8a6030 });
      }
      const n = Math.floor(a.distanceTo(b) / 3.1);
      for (let i = 1; i < n; i++) {
        this.v.lerpVectors(a, b, i / n);
        const s = sAt(this.v.x, this.v.z);
        const side = this.track.spline.lateralOf(this.v.x, this.v.z) > 0 ? 1 : -1;
        const r = i % 5;
        const m = ville.frame(s, side * (W + LANE_LAT + 1.45));
        if (!this.free(m.elements[12], m.elements[14], false)) continue;
        this.actor(m, 0, 0, 0, r === 0 || r === 3 ? 'tap' : r === 4 ? 'cheer' : 'give', { item: r === 1 ? 'flowers' : r === 2 ? 'banana' : 'none', scene: i % 2 === 0 });
      }
    }

    // --- Autour de la Porte et sur Unter den Linden : la foule immense
    const lin = (x: number): number => sAt(x, 0);
    for (const [x, side, cell] of [[34, 1, 'willkommen'], [16, 1, 'hallo'], [58, 1, 'herzen'], [84, 1, 'willkommen'], [-24, 1, 'hallo'], [-24, -1, 'willkommen'], [-62, -1, 'hallo']] as const) this.placard((lin(x) + this.L) % this.L, side, 1.1, cell);
    this.packed(lin(116), lin(52), 1, [0.95, 1.95], 2);
    this.packed(lin(52), this.L - 0.5, 1, [0.95, 1.75, 2.6, 3.5], 1.25);
    this.packed(lin(52), this.L - 0.5, -1, [5, 5.8], 1.5);
    this.packed(17, 33, 1, [0.95, 1.75, 2.6, 3.5, 4.4], 1.1);
    this.packed(23, 33, -1, [0.95, 1.75, 2.6, 3.5, 4.4], 1.1);
    this.packed(41, 92, 1, [0.95, 1.8, 2.7], 1.4);
    this.packed(41, 92, -1, [0.95, 1.8, 2.7], 1.4);
    // Platz der Republik : rondes, brasero, accordéon, soupe
    this.ring(-98, -70, 3.8, 12);
    this.ring(-104, -102, 4, 13);
    this.musician(-111, -84, -Math.PI / 2);
    this.brazier(-116, -63);
    this.brazier(-115, -112);
    this.soup(ville.frame(sAt(-135, -96), W + 4.2));
    this.packed(sAt(-135, -46), sAt(-135, -124), 1, [0.95, 1.9], 2);
    // --- Großer Stern, Tiergarten : on arrive de partout
    this.packed(sAt(-214, -170), sAt(-292, -170), 1, [0.95], 3.4);
    this.packed(sAt(-374, -110), sAt(-346, -76), -1, [0.95], 3);
    this.halted(ville.frame(sAt(-246, -170), W + 3, -1.25), false);

    // --- Potsdamer Platz, en 1989 un grand terrain vide : bal autour des braseros
    this.packed(sAt(-324, 16), sAt(-292, 160), 1, [0.95, 1.8], 2.1);
    this.ring(-236, 62, 5.4, 17);
    this.ring(-246, 92, 4, 13);
    this.musician(-226, 80, -1.6);
    for (const [x, z] of [[-256, 76], [-222, 50], [-252, 52]] as const) this.brazier(x, z);
    this.packed(sAt(-322, 40), sAt(-316, 54), -1, [0.95, 1.8], 1.5);

    // --- Checkpoint : la guérite fleurie, deux gardes à la casquette basse, barrière levée
    const hut = ville.put(BERLIN.checkpointHut[0], this.corridor.z - this.corridor.half - 3.2);
    const guard = { coat: 0x7a8a78, scarf: 0x7a8a78, bare: true, pants: 0x5a6a5c } as const;
    this.actor(hut, 2.6, 1.6, 0.25, 'give', { ...guard, item: 'cap', hat: 0x5a3b22 });
    this.actor(hut, 3.5, 1.7, -0.9, 'give', { item: 'flowers', coat: 0xc8584a });
    this.actor(hut, -2.6, 1.6, 0.3, 'give', { ...guard, item: 'cap', hat: 0xa8a4a0 });
    this.hug(hut, -3.9, 1.3, 0.2);
    for (const [i, x] of [-1.5, -0.75, 0, 0.75, 1.5].entries()) {
      kit.prim('cone4', x, 2.98, 1.6, 0.26, 0.2, 0.2, [0xe8364f, 0xffcf4a, 0xffffff, 0xff9fc4, 0xffcf4a][i], 0, hut);
      kit.box(x, 2.6, 1.72, 0.5, 0.16, 0.08, 0x4f8a3f, 0, hut);
    }
    ville.skin.panel(hut, -1.55, 1.55, 3.3, 4.1, 0.1, 'willkommen');
    ville.skin.panel(hut.clone().multiply(placeY(0, 0, 0, Math.PI)), -1.55, 1.55, 3.3, 4.1, 0.02, 'willkommen');
    this.sparks.add(SPARK.halo, hut.elements[12], 2.5, hut.elements[14] + 1.7, 3, WARM, 0.3);
    this.packed(sAt(-250, 200), sAt(-164, 218), 1, [0.95, 1.8], 2.2);
    this.packed(sAt(-52, 222), sAt(-30, 203), 1, [0.95, 1.8], 1.8);
    // on laisse la vue libre sur la voiturette qui pétarade
    const pop = sAt(-107, 260);
    this.packed(sAt(-142, 248), pop - 5, -1, [0.95, 1.8], 1.9);
    this.packed(pop + 5, sAt(-70, 246), -1, [0.95, 1.8], 1.9);
    this.halted(ville.frame(pop, -(W + 3.1), 1.1), true);
    this.musician(...ville.at(sAt(-84, 257), -(W + 3.6)), Math.atan2(84 - 107, 20), true);

    // --- Kiez, face au Mur
    this.packed(sAt(24, 200), sAt(112, 200), 1, [5.2], 2.4);
    this.packed(sAt(114, 200), sAt(240, 200), 1, [0.95, 1.85], 1.9);
    for (const [x, cell] of [[122, 'willkommen'], [172, 'hallo'], [206, 'willkommen']] as const) this.placard(sAt(x, 200), 1, 1.1, cell);
    this.musician(124, 219.5, Math.PI);
    this.soup(ville.frame(sAt(150, 200), W + 5));
    this.halted(ville.frame(sAt(190, 200), W + 3.3, -1.3), false);
    this.brazier(133, 221);
    // --- Alexanderplatz
    this.packed(sAt(290, 74), sAt(212, 0), -1, [0.95, 1.85], 2.2);
    this.packed(sAt(290, 74), sAt(212, 0), 1, [0.95], 2.4);
    this.halted(ville.frame(sAt(279, 10), -(W + 4), 1.2), false);
    this.ring(238, 30, 4.4, 14);
    this.brazier(246, 22);
  }

  /** Grande porte de la Spree : deux pans qui coulissent derrière leurs voisins. À déclarer avant les brèches. */
  private riverDoor(): void {
    const { ville, W, ground, sAt } = this;
    const mid = sAt(100, BERLIN.esg.z);
    const f = mid / this.L;
    const lat = -(W + WALL_GAP + WALL.t + 0.3);
    const m = ville.frame(mid, lat);
    const yaw = Math.atan2(m.elements[8], m.elements[10]);
    const pans = ([-1, 1] as const).map((g, i) => {
      const from = this.v.set(g * 3.05, 0, 0).applyMatrix4(m).clone();
      const to = this.v.set(g * 8.6, 0, 0).applyMatrix4(m).clone();
      return { from: from.setY(ground), to: to.setY(ground), yaw, w: 6.1, cell: MURAL_NAMES[i ? 3 : 1] };
    });
    this.doors.push({ x: m.elements[12], z: m.elements[14], yaw, w: 12, at: [f - 0.075, f - 0.012], pans });
    ville.skin.panel(ville.frame(mid, lat - 0.9), -7.5, 7.5, 0, WALL.h + 0.1, 0, 'lueur');
  }

  // -------------------------------------------------------------------------
  // Assemblage
  // -------------------------------------------------------------------------

  /** Tout ce qui s'écrit dans les lots de la ville. `lamps` : pieds des lanternes. */
  build(lamps: readonly XZ[]): void {
    this.riverDoor();
    this.buildWalls();
    this.streets();
    const { ground, ville, W, rand } = this;
    for (const [i, [x, z]] of lamps.entries()) {
      this.sparks.add(SPARK.halo, x, ground + 4.45, z, 3.4, WARM, (i * 0.37) % 1);
      this.pools.push({ x, y: 0.03, z, r: 5, color: 0x6a4a22 });
    }
    // passants du circuit normal, en manteau, à l'écart des scènes
    for (const zone of Object.keys(ville.crowds) as CrowdZone[]) for (const p of ville.crowds[zone].people) {
      if (rand() < 0.35 || !this.free(p.x, p.z) || this.people.some((q) => Math.abs(q.x - p.x) < 0.6 && Math.abs(q.z - p.z) < 0.6)) continue;
      let range = p.mode === 'walk' ? (p.look.range ?? 3) : 0;
      while (range > 0.4 && ![-range, range].every((d) => this.free(p.x + Math.sin(p.yaw) * d, p.z + Math.cos(p.yaw) * d))) range -= 0.3;
      const act: Act = range > 0.4 ? 'walk' : p.mode === 'cheer' ? (rand() < 0.5 ? 'cheer' : 'clap') : 'idle';
      const q = this.who(p.x, ground, p.z, p.yaw, act, { range: act === 'walk' ? range : 0, item: act === 'idle' && rand() < 0.35 ? 'sparkler' : act === 'walk' && rand() < 0.2 ? 'suitcase' : 'none' });
      if (q.item === 'sparkler') this.sparkler(q);
    }
    // haleine dans l'air froid
    for (const [i, p] of this.people.entries()) {
      if (i % 5 || p.act === 'walk' || p.act === 'ring' || p.act === 'dance' || ville.dist(p.x, p.z) > W + 6) continue;
      const [s, c] = [Math.sin(p.yaw), Math.cos(p.yaw)];
      this.sparks.add(SPARK.fumee, p.x + s * 0.28, p.y + 1.54 * p.scale, p.z + c * 0.28, 0.62, 0xc8d0e8, p.phase, i % 10 > 0, [s * 0.16, 0.14, c * 0.16, 3.4]);
    }
    // cheminées
    for (const [i, h] of ville.maisons.entries()) {
      if (i % 6 || ville.dist(h.x, h.z) > 62 || h.cell.startsWith('platte')) continue;
      for (let k = 0; k < 3; k++) this.sparks.add(SPARK.fumee, h.x, ground + h.h + 4.6, h.z, 6, 0x7a7c94, (i * 0.13 + k / 3) % 1, k > 0, [0.55, 1.15, 0.25, 9]);
    }
    // ciel de novembre, clair
    for (let i = 0; i < 150; i++) {
      const a = rand() * Math.PI * 2;
      const y = 150 + rand() * 460;
      const r = Math.sqrt(720 * 720 - y * y);
      this.sparks.add(SPARK.etoile, Math.cos(a) * r - 65, y, Math.sin(a) * r, 5 + rand() * 5, this.pick([0xdfe6ff, 0xfff2d8, 0xc8d4ff]), rand(), i % 2 === 1);
    }
    // feu d'artifice : au-dessus de la Porte, du Mur et de Potsdamer Platz
    const tones = [0xffc85a, 0xff6f7a, 0x7ad0ff, 0xb8f07a, 0xff9fd0, 0xffa040];
    for (const [i, [x, y, z]] of ([[-70, 62, -14], [-58, 74, 26], [-96, 66, -46], [120, 60, 150], [160, 72, 158], [84, 66, 146], [-236, 64, 70], [-120, 62, 214], [206, 64, 40]] as const).entries())
      this.sparks.shell(x, y, z, 46, 30, tones[i % 6], (i * 0.382) % 1, SHELL.life + (i % 3) * 0.7, rand);
  }

  /** Maillages propres à la nuit, matériaux éclairés, horloge. `town` : maillage des façades, pas encore découpé. */
  finish(town: THREE.Mesh, monuments: THREE.Mesh): Nuit89Info {
    const { track, ville } = this;
    const clock: NightClock = { uT: { value: 0 }, uCalm: { value: 1 }, uFin: { value: 0 } };
    const add = <T extends THREE.Object3D>(o: T): T => {
      o.userData.bankAware = true;
      track.decor.add(o);
      return o;
    };
    const facade = town.material as THREE.MeshToonMaterial;
    glowOwn(facade, 'facades', [0.13, 0.11, 0.12], { map: 1.25 });
    glowOwn(track.materials.structure, 'rue', [0.2, 0.17, 0.15]);
    glowOwn(monuments.material as THREE.MeshToonMaterial, 'monuments', [0.8, 0.6, 0.36], { up: 0.3 });

    // foule, par tronçon de 64 m : détail et portée choisis au plus près, rien derrière la caméra
    const figures = new BerlinerKit(clock);
    const blocks = Math.round(this.L / 64);
    const lots = new Map<number, Berliner[]>();
    for (const p of this.people) {
      const key = Math.floor(track.spline.project(this.v.set(p.x, 0, p.z)).t * blocks) % blocks;
      const list = lots.get(key);
      if (list) list.push(p);
      else lots.set(key, [p]);
    }
    for (const [key, list] of lots) add(figures.build(`${N89}foule:${key}`, list, 0.34, 95, -10));

    const cars = this.lanes.map((l, i) => new CarQueue(`${N89}voitures:${i}`, [l], [], clock));
    cars.push(new CarQueue(`${N89}voitures:garees`, [], this.parked, clock));
    for (const c of cars) add(c.mesh);

    const open = this.doors.map(() => 0);
    const pans = this.doors.flatMap((d, i) => d.pans.map((p) => {
      const skin = new Skin(ville.atlas);
      slidingPan(skin, p.w, p.cell);
      const g = new THREE.BufferGeometry();
      for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute([], n));
      const mesh = new THREE.Mesh(g, facade);
      skin.mergeInto(mesh);
      mesh.name = `${N89}pan:${i}`;
      mesh.position.copy(p.from);
      mesh.rotation.y = p.yaw;
      add(mesh);
      return { mesh, from: p.from, to: p.to, at: d.at, door: i };
    }));

    const pools = add(lampPools(`${N89}lampPools`, this.pools));
    pools.frustumCulled = false;
    const wave = add(lightWave(`${N89}vague`, this.doors, { value: open }));
    wave.visible = false;
    add(this.sparks.build(`${N89}lumignons`, clock.uT, clock.uFin));
    const [gx] = BERLIN.gate;
    const sky = skyBeams([[-22, 0.5], [22, -0.5], [-24, 0.15], [24, -0.15]].map(([z, sw], i) => ({ x: gx - 8, y: 1, z, az: (i % 2 ? Math.PI : 0) + sw, swing: 0.35, el: 1.15, len: 190, color: [0x8a6a3a, 0x7a4a4a, 0x4a5a8a, 0x8a6a3a][i], phase: i * 0.27 })), clock.uT);
    sky.name = `${N89}faisceaux`;
    add(sky);
    const confetti = new FestaConfetti(`${N89}confettis`, CONFETTI);
    confetti.mesh.visible = false;
    add(confetti.mesh);

    track.environment = {
      skyColor: 0x131c44,
      fogColor: 0x222a58,
      fogNear: 120,
      fogFar: 760,
      light: { sunColor: 0xa8b8ff, sunIntensity: 0.85, hemiSky: 0x6a78c0, hemiGround: 0x4a3834, hemiIntensity: 1.15 },
      headlights: true,
    };
    (track.materials.terrain as THREE.MeshToonMaterial).emissive = new THREE.Color(0x0c0d16);

    let calmAt = -1;
    track.updateShow = (time, leadLaps, laps) => {
      clock.uT.value = time;
      const fin = releaseAt(leadLaps, laps);
      clock.uFin.value = fin;
      if (time >= calmAt || time < calmAt - 2) {
        confetti.calm = reducedMotionActive();
        clock.uCalm.value = confetti.calm ? 0.35 : 1;
        calmAt = time + 1;
      }
      for (let i = 0; i < cars.length; i++) cars[i].update(time);
      let any = 0;
      for (let i = 0; i < open.length; i++) any += open[i] = openAt(leadLaps, laps, this.doors[i].at);
      for (let i = 0; i < pans.length; i++) pans[i].mesh.position.lerpVectors(pans[i].from, pans[i].to, open[pans[i].door]);
      wave.visible = any > 0;
      confetti.release = fin * 0.8;
      confetti.mesh.visible = fin > 0;
      confetti.tick(time);
    };
    track.updateShow(0, 0, 3);
    return { people: this.people.length, crowd: this.people, wall: this.party.length, cars, pans, sparks: this.sparks, confetti, clock, open };
  }
}
