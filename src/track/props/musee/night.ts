/**
 * Nuit au Lou-vroum — ce qui bouge : deux gardiens à lampe torche, un chariot à tableaux (obstacles amortis) et les
 * faisceaux d'alarme de la galerie dorée. Positions fonctions du seul temps de course : identiques pour tous en ligne.
 */
import * as THREE from 'three';
import type { SoftObstacle } from '../../../core/types';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import type { BuiltTrack } from '../../TrackBuilder';
import { C, MU, PropKit, Shell, V, type Mats } from './kit';
import { cakeCart, waiter } from './galaRound';
import { BEAMS, BEAM_SPEED_MULT, FLOOR_Y, GOLD, TERRACES } from './layout';

type Kind = 'gardien' | 'chariot';
interface Round {
  readonly kind: Kind;
  readonly from: readonly [number, number];
  readonly to: readonly [number, number];
  readonly y: number;
  readonly speed: number;
  readonly radius: number;
  /** Côté libre où glissent les karts (vers l'axe de la piste). */
  readonly free: readonly [number, number];
}
export const ROUNDS: readonly Round[] = [
  { kind: 'chariot', from: [96, 159.6], to: [22, 159.6], y: FLOOR_Y, speed: 4, radius: 1.5, free: [0, 1] },
  { kind: 'gardien', from: [-66, 170.4], to: [-96, 170.4], y: FLOOR_Y, speed: 2.4, radius: 0.9, free: [0, -1] },
  { kind: 'gardien', from: [-125.4, 82], to: [-125.4, 58], y: TERRACES[2], speed: 2.4, radius: 0.9, free: [1, 0] },
];
/** Pause au demi-tour (s). */
const TURN = 1.2;

function guard(): THREE.BufferGeometry {
  const k = new PropKit();
  const cloth = 0x3a62b8;
  for (const s of [-1, 1]) {
    k.box(s * 0.2, 0, 0, 0.27, 0.9, 0.3, 0x26386c);
    k.box(s * 0.2, 0, 0.1, 0.3, 0.14, 0.5, MU.black);
  }
  k.prim('cyl8', 0, 1.3, 0, 0.48, 0.95, 0.4, cloth);
  k.box(0, 1.1, 0, 0.98, 0.12, 0.84, MU.black);
  for (let i = 0; i < 3; i++) k.box(0, 1.25 + i * 0.17, 0.4, 0.07, 0.07, 0.05, MU.gold);
  k.prim('dome', 0, 2.05, 0, 0.32, 0.32, 0.32, 0xf0c49a);
  k.prim('dome', 0, 2.06, 0, 0.32, 0.3, 0.32, 0xf0c49a, 0, undefined, Math.PI);
  k.box(0, 1.9, 0.27, 0.36, 0.08, 0.12, 0x6b4526);
  for (const s of [-1, 1]) k.box(s * 0.12, 2.09, 0.28, 0.07, 0.08, 0.06, MU.black);
  k.cyl(0, 2.24, 0, 0.35, 0.22, cloth);
  k.cyl(0, 2.24, 0.14, 0.36, 0.05, MU.black);
  k.box(0, 2.3, 0.34, 0.12, 0.12, 0.05, MU.gold);
  k.beam(V(0.48, 1.6, 0), V(0.5, 1.35, 0.7), 0.2, cloth);
  k.beam(V(-0.5, 1.6, 0), V(-0.62, 1, 0.1), 0.2, cloth);
  k.prim('cyl6', 0.5, 1.36, 0.95, 0.1, 0.5, 0.1, MU.black, 0, undefined, Math.PI / 2);
  k.prim('cyl6', 0.5, 1.36, 1.22, 0.16, 0.1, 0.16, MU.lampHot, 0, undefined, Math.PI / 2);
  return k.batch.build();
}
function cart(): THREE.BufferGeometry {
  const k = new PropKit();
  k.box(0, 0.4, 0, 1.7, 0.25, 3.2, MU.wood);
  for (const x of [-0.7, 0.7]) for (const z of [-1.2, 1.2]) k.prim('cyl8', x, 0.3, z, 0.3, 0.2, 0.3, MU.black, 0, undefined, 0, Math.PI / 2);
  const tones = [0xd8473a, 0x3f7fc0, 0x4f9a5a];
  for (let i = 0; i < 3; i++) {
    const x = -0.5 + i * 0.5;
    k.box(x, 0.65, 0, 0.16, 2.4 - i * 0.3, 2.8 - i * 0.3, MU.gold);
    for (const s of [-1, 1]) k.box(x + s * 0.06, 0.9, 0, 0.1, 1.9 - i * 0.3, 2.3 - i * 0.3, tones[i]);
  }
  k.beam(V(-0.7, 0.5, -1.6), V(-0.7, 1.7, -2), 0.12, MU.gold);
  k.beam(V(0.7, 0.5, -1.6), V(0.7, 1.7, -2), 0.12, MU.gold);
  k.beam(V(-0.7, 1.7, -2), V(0.7, 1.7, -2), 0.14, MU.gold);
  k.cyl(0, 3.05, 0, 0.18, 0.1, MU.black, undefined, 6);
  k.prim('dome', 0, 3.15, 0, 0.22, 0.3, 0.22, 0xffa62e);
  return k.batch.build();
}
/** Halo de la lampe : flaque au sol en éventail et cône de lumière (repère du gardien). */
function torchlight(reach: number): THREE.BufferGeometry {
  const s = new Shell();
  const hot = C(0xfff0b8).multiplyScalar(0.6);
  const off = C(0);
  const o = V(0.5, 0.08, 1.2);
  for (let i = 0; i < 6; i++) {
    const p = (j: number): THREE.Vector3 => V(0.5 + reach * Math.sin((j / 6 - 0.5) * 0.9), 0.08, 1.2 + reach * Math.cos((j / 6 - 0.5) * 0.9));
    s.tri(o, p(i), p(i + 1), hot, off, off);
    const h = V(0.5, 1.36, 1.25);
    s.tri(h, p(i), p(i + 1), hot.clone().multiplyScalar(0.4), off, off);
  }
  return s.build();
}

/** Hauteur d'un faisceau : il monte et descend (m au-dessus du sol) ; sous 1,3 m il touche les karts. */
export function beamHeight(i: number, time: number): number {
  return 1.9 + 1.5 * Math.sin(time * 1.3 + i * 2.2);
}
const TOUCH = 1.3;
const FLASH = 0.7;

export class NightShift {
  readonly group = new THREE.Group();
  readonly obstacles: { position: THREE.Vector3; radius: number; soft: SoftObstacle }[] = [];
  private readonly bodies: THREE.Group[] = [];
  private readonly beams: THREE.Mesh[] = [];
  private readonly beamMats: THREE.MeshBasicMaterial[] = [];
  /** Faisceaux d'alarme : aucun pendant le vernissage. */
  private readonly lines: readonly number[];
  private readonly flashAt = new Float64Array(BEAMS.length).fill(-1e9);
  private time = 0;
  private on = true;

  /** `gala` : mêmes trajets et mêmes chocs, mais serveurs et chariot à desserts, sans lampe ni alarme. */
  constructor(mats: Mats, gala = false) {
    this.group.name = 'musee:ronde';
    this.lines = gala ? [] : BEAMS;
    const guardGeo = gala ? waiter() : guard();
    const light = gala ? null : torchlight(9);
    for (const round of ROUNDS) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(round.kind === 'gardien' ? guardGeo : gala ? cakeCart() : cart(), mats.toon);
      body.name = `musee:ronde:${gala ? (round.kind === 'gardien' ? 'serveur' : 'desserts') : round.kind}`;
      body.castShadow = true;
      body.userData.bankAware = true;
      if (round.kind === 'gardien') body.scale.setScalar(1.25);
      g.add(body);
      if (light && round.kind === 'gardien') {
        const cone = new THREE.Mesh(light, mats.halo);
        cone.name = 'musee:ronde:torche';
        cone.userData.bankAware = true;
        cone.renderOrder = 3;
        g.add(cone);
      }
      this.group.add(g);
      this.bodies.push(g);
      this.obstacles.push({ position: new THREE.Vector3(), radius: round.radius, soft: { vx: 0, vz: 0, sx: round.free[0], sz: round.free[1] } });
    }
    const bar = new THREE.BoxGeometry(GOLD.x1 - GOLD.x0 - 0.8, 0.12, 0.12);
    this.lines.forEach(() => {
      const mat = new THREE.MeshBasicMaterial({ color: 0xff2a44, transparent: true, opacity: 0.8, depthWrite: false });
      const m = new THREE.Mesh(bar, mat);
      m.name = 'musee:ronde:alarme';
      m.userData.bankAware = true;
      this.beams.push(m);
      this.beamMats.push(mat);
      this.group.add(m);
    });
    this.step(0);
  }

  setEnabled(on: boolean): void {
    this.on = on;
    this.group.visible = on;
    this.step(this.time);
  }

  /** À chaque pas fixe ; n'alloue rien. */
  step(time: number): void {
    this.time = time;
    for (let i = 0; i < ROUNDS.length; i++) {
      const r = ROUNDS[i];
      const o = this.obstacles[i];
      const dx = r.to[0] - r.from[0];
      const dz = r.to[1] - r.from[1];
      const len = Math.hypot(dx, dz);
      const leg = len / r.speed + TURN;
      const t = (Math.max(0, time) + i * 3) % (2 * leg);
      const back = t >= leg;
      const u = Math.min(1, ((back ? t - leg : t) * r.speed) / len);
      const k = back ? 1 - u : u;
      const v = u < 1 ? (back ? -r.speed : r.speed) / len : 0;
      const x = r.from[0] + dx * k;
      const z = r.from[1] + dz * k;
      o.position.set(x, this.on ? r.y : -1000, z);
      o.soft.vx = dx * v;
      o.soft.vz = dz * v;
      const g = this.bodies[i];
      g.position.set(x, r.y, z);
      const yaw = Math.atan2(back ? -dx : dx, back ? -dz : dz);
      g.rotation.y = yaw + (u >= 1 ? Math.PI * Math.min(1, ((back ? t - leg : t) - len / r.speed) / TURN) : 0);
    }
    for (let i = 0; i < this.lines.length; i++) this.beams[i].position.set(190, FLOOR_Y + beamHeight(i, time), BEAMS[i]);
  }

  /** Coefficient de vitesse en (x, z) : léger frein sous un faisceau bas. */
  slow(x: number, z: number): number {
    if (!this.on || x < GOLD.x0 || x > GOLD.x1) return 1;
    for (let i = 0; i < this.lines.length; i++) if (Math.abs(z - BEAMS[i]) < 0.8 && beamHeight(i, this.time) < TOUCH) return BEAM_SPEED_MULT;
    return 1;
  }

  /** Éclair des faisceaux touchés (une fois par image). */
  react(time: number, karts: readonly THREE.Vector3[], count: number): void {
    const calm = reducedMotionActive();
    for (let i = 0; i < this.lines.length; i++) {
      if (this.flashAt[i] > time) this.flashAt[i] = -1e9;
      if (beamHeight(i, time) < TOUCH)
        for (let k = 0; k < count; k++) if (Math.abs(karts[k].z - BEAMS[i]) < 1.6 && karts[k].x > GOLD.x0 && karts[k].x < GOLD.x1) this.flashAt[i] = time;
      const f = Math.max(0, 1 - (time - this.flashAt[i]) / FLASH);
      this.beamMats[i].opacity = 0.75 + 0.25 * f;
      this.beamMats[i].color.setRGB(1, 0.03 + 0.2 * f * (calm ? 0.4 : 1), 0.06 + 0.12 * f);
      this.beams[i].scale.set(1, 1 + 1.2 * f, 1 + 1.2 * f);
    }
  }
}

export function installNight(track: BuiltTrack, mats: Mats, gala = false): NightShift {
  const night = new NightShift(mats, gala);
  track.decor.add(night.group);
  track.movingObstacles = night.obstacles;
  track.stepObstacles = (time) => night.step(time);
  track.setRoadHazards = (on) => night.setEnabled(on);
  track.updateCrowd = (time, karts, count) => night.react(time, karts, count);
  const base = track.sampleGround.bind(track);
  track.sampleGround = (x, z) => {
    const hit = base(x, z);
    if (hit) {
      const k = night.slow(x, z);
      if (k !== 1) hit.speedMult = (hit.speedMult ?? 1) * k;
    }
    return hit;
  };
  return night;
}
