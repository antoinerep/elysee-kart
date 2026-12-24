/**
 * Moteur commun des pouvoirs de `powers/` : pool d'entités, aides de placement et de contact, dessin, relecture chez
 * un invité. Aucune allocation dans `update` / `render` ; seuls les déclenchements (rares) en font.
 */
import * as THREE from 'three';
import type { GameEvent, PowerSpawn, RaceContext, RacerState, TeamId } from '../../core/types';
import { alliedIds } from '../../core/teams';
import type { TrackSampler } from '../../ai/trackSampler';
import { FIXED_DT, RACE_MAX_RACERS, RACE_RACERS } from '../../physics/tuning';
import { createToonMaterial } from '../../track/TrackBuilder';
import * as I from '../itemTuning';
import { POWERS } from './index';
import {
  TOUCH_APPLIED,
  TOUCH_BLOCKED,
  TOUCH_IGNORED,
  type DrawContext,
  type KartPose,
  type PowerBatch,
  type PowerDef,
  type PowerDraw,
  type PowerEntity,
  type PowerHost,
  type Spot,
  type TouchOptions,
} from './types';

/** Services de l'ItemSystem (protections, pièges communs). */
export interface PowerHooks {
  /** Applique les protections : TOUCH_APPLIED = rien n'arrête le coup. */
  guard(target: RacerState, sourceId: number, trap: boolean): number;
  immune(r: RacerState): boolean;
  /** Traverse les pièges posés (49.3, Traversée du Delaware). */
  trapProof(r: RacerState): boolean;
  /** Tournée du facteur : objet immédiat, faux si l'emplacement est pris. */
  deliver(r: RacerState): boolean;
  sweepTraps(inside: (x: number, z: number) => boolean, spares: (ownerId: number) => boolean): void;
}

const _p = new THREE.Vector3();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _c = new THREE.Color();
const _spot: Spot = { x: 0, y: 0, z: 0, yaw: 0, ground: false };
/** Cap du kart à moins de 60° de la piste : on suit la piste. */
const FOLLOW_COS = 0.5;
/** Écart vertical max (m) entre un kart et un tapis. */
const ALONG_MAX_DY = 1.2;
/** Bouclier d'un invité touché près d'un objet à usage unique : distance (m) qui absorbe le retard du réseau. */
const REMOTE_USED_RANGE = 8;
/** Entités acceptées au plus par événement reçu. */
const REMOTE_MAX = RACE_MAX_RACERS;

class Batch implements PowerBatch {
  readonly mesh: THREE.InstancedMesh;
  private readonly max: number;

  constructor(name: string, geo: THREE.BufferGeometry, mat: THREE.Material, max: number, tinted: boolean) {
    this.max = max;
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.name = name;
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (tinted) this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
  }

  put(x: number, y: number, z: number, yaw: number, sx: number, sy = sx, sz = sx, pitch = 0, roll = 0): void {
    if (this.mesh.count >= this.max) return;
    _e.set(pitch, yaw, roll);
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(sx, sy, sz));
    this.mesh.setMatrixAt(this.mesh.count++, _m);
  }

  tint(hex: number, k = 1): void {
    if (this.mesh.count > 0) this.mesh.setColorAt(this.mesh.count - 1, _c.setHex(hex).multiplyScalar(k));
  }

  flush(): void {
    const on = this.mesh.count > 0;
    this.mesh.visible = on;
    if (!on) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

const cm = (v: number): number => Math.round(v * 100) / 100;

export class PowerSystem implements PowerHost {
  readonly entities: PowerEntity[] = [];
  /** Index = kart. */
  readonly dazzleTime: number[] = [];
  readonly ghostTime: number[] = [];
  readonly soarTime: number[] = [];
  readonly liftHeight: number[] = [];
  readonly truceTime: number[] = [];
  /** Invité : trêve décidée par l'hôte (les positions des autres karts sont en retard ici, donc pas de calcul local). */
  readonly hostTruce: boolean[] = [];
  /** À ajouter sous la racine des objets. */
  readonly root = new THREE.Group();
  private readonly batches: Batch[] = [];
  private readonly draws = new Map<string, PowerDraw>();
  private readonly materials: THREE.Material[] = [];
  private readonly poses: KartPose[] = [];
  private readonly draw: DrawContext & { time: number };
  /** Entités créées par le déclenchement en cours (null hors déclenchement). */
  private spawned: PowerEntity[] | null = null;
  private sx = 0;
  private sz = 0;
  private sfx = 0;
  private sfz = 0;
  private srange = 0;
  private scos = 0;
  private sweepTeam: TeamId | undefined;

  constructor(
    public ctx: RaceContext,
    private readonly smp: TrackSampler,
    private readonly hooks: PowerHooks,
  ) {
    for (let i = 0; i < I.MAX_POWER_ENTITIES; i++) {
      this.entities.push({
        active: false, x: 0, z: 0, radius: 0, ownerId: -1, barrier: false, freeLat: 0, avoid: false, power: '', part: 0, y: 0, yaw: 0, age: 0, life: 0,
        remote: false, targetId: -1, a: 0, b: 0, c: 0, mask: 0, mask2: 0, posed: false,
      });
    }
    this.draw = {
      time: 0,
      age: 0,
      roadHalfWidth: ctx.track.roadHalfWidth,
      arena: !!ctx.arena,
      pose: (id) => this.poses[id] ?? null,
      follow: (e, dist, out) => this.follow(e, dist, out),
    };
    this.root.name = 'powers';
    this.createViews();
  }

  /** Meshes des seuls pouvoirs présents dans la course. */
  private createViews(): void {
    const toon = createToonMaterial({ vertexColors: true });
    const glow = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const mark = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
    this.materials.push(toon, glow, mark);
    // Tailles prévues pour 8 karts jouant tous le même pilote : agrandies au-delà.
    const room = Math.max(1, this.ctx.racers.length / RACE_RACERS);
    for (const c of this.ctx.racers.flatMap((r) => r.relais?.drivers ?? [r.character])) {
      const def = POWERS[c.signature.id];
      if (!def || this.draws.has(def.id)) continue;
      this.draws.set(
        def.id,
        def.view({
          toon,
          glow,
          mark,
          batch: (name, geo, mat, max, tinted = false) => {
            const b = new Batch(name, geo, mat, Math.ceil(max * room), tinted);
            this.batches.push(b);
            this.root.add(b.mesh);
            return b;
          },
        }),
      );
    }
  }

  // ─────────────────────────────────────────── Déclenchement ───────────────────────────────────────────

  fire(def: PowerDef, r: RacerState): { active: number; label?: string; fx: PowerSpawn[] } {
    this.spawned = [];
    const res = def.fire(this, r);
    const list = this.spawned;
    this.spawned = null;
    const fx = list.map((e) => {
      const s: PowerSpawn = { p: e.part, l: cm(e.life), x: cm(e.x), y: cm(e.y), z: cm(e.z), w: Math.round(e.yaw * 1e4) / 1e4, a: cm(e.a), b: cm(e.b), c: cm(e.c) };
      if (e.targetId >= 0) s.t = e.targetId;
      return s;
    });
    return { active: res.active, label: res.label, fx };
  }

  spawn(r: RacerState, power: string, life: number): PowerEntity {
    let e = this.entities[0];
    for (const o of this.entities) {
      if (!o.active) {
        e = o;
        break;
      }
      if (o.age > e.age) e = o;
    }
    const k = r.kart;
    e.active = true;
    e.power = power;
    e.ownerId = r.id;
    e.life = life;
    e.x = k.position.x;
    e.y = k.position.y;
    e.z = k.position.z;
    e.yaw = k.yaw;
    e.age = e.part = e.a = e.b = e.c = e.mask = e.mask2 = 0;
    e.targetId = -1;
    e.remote = false;
    const traits = POWERS[power].traits;
    e.radius = traits?.radius ?? 0;
    e.avoid = traits?.avoid ?? false;
    e.posed = traits?.posed ?? false;
    e.barrier = false;
    e.freeLat = 0;
    this.spawned?.push(e);
    return e;
  }

  /** Bouclier de `r` consommé : libellé du pouvoir qui l'avait donné, sinon null. */
  absorbed(r: RacerState): string | null {
    for (const e of this.entities) {
      if (!e.active || e.ownerId !== r.id) continue;
      const label = POWERS[e.power].absorbed?.(e);
      if (label) return label;
    }
    return null;
  }

  /** Invité : l'hôte annonce un contact ; l'objet à usage unique (fauteuil) qui l'a causé disparaît. */
  private remoteContact(ev: GameEvent): void {
    const hit = ev.type === 'hit';
    const ownerId = hit ? ev.racerId : ev.targetId;
    const victim = this.racer((hit ? ev.targetId : ev.racerId) ?? -1);
    if (!victim) return;
    if (hit && ev.power?.startsWith('sig:')) {
      const id = ev.power.slice(4);
      const by = this.racer(ownerId ?? -1);
      if (by && this.draws.has(id)) POWERS[id].remoteHit?.(this, by, victim);
    }
    const p = victim.kart.position;
    let best: PowerEntity | null = null;
    let bestD = hit ? Infinity : REMOTE_USED_RANGE;
    for (const e of this.entities) {
      if (!e.active || !e.remote || e.ownerId !== ownerId || !POWERS[e.power].traits?.single || (hit && ev.power !== `sig:${e.power}`)) continue;
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d > bestD) continue;
      best = e;
      bestD = d;
    }
    if (best) best.active = false;
  }

  /** Invité : recrée les entités annoncées par l'hôte (données vérifiées : elles viennent du réseau). */
  applyRemote(ev: GameEvent, age: number): void {
    if (ev.type === 'hit' || ev.type === 'shieldBlock') {
      this.remoteContact(ev);
      return;
    }
    const r = this.racer(ev.racerId);
    const id = ev.power?.startsWith('sig:') ? ev.power.slice(4) : '';
    if (!r || !this.draws.has(id) || !Array.isArray(ev.fx)) return;
    for (const s of ev.fx.slice(0, REMOTE_MAX)) {
      if (!s || ![s.p, s.l, s.x, s.y, s.z, s.w, s.a, s.b, s.c].every(Number.isFinite)) continue;
      const e = this.spawn(r, id, Math.min(I.SIG_FONDUE_LIFE * 2, s.l));
      e.part = s.p;
      e.x = s.x;
      e.y = s.y;
      e.z = s.z;
      e.yaw = s.w;
      e.a = s.a;
      e.b = s.b;
      e.c = s.c;
      e.targetId = typeof s.t === 'number' && this.racer(s.t) ? s.t : -1;
      e.age = Math.max(0, Math.min(e.life, Number.isFinite(age) ? age : 0));
      e.remote = true;
    }
  }

  // ─────────────────────────────────────────── Simulation ───────────────────────────────────────────

  update(dt: number, ctx: RaceContext): void {
    this.ctx = ctx;
    for (let i = 0; i < ctx.racers.length; i++) {
      this.dazzleTime[i] = Math.max(0, (this.dazzleTime[i] ?? 0) - dt);
      this.ghostTime[i] = Math.max(0, (this.ghostTime[i] ?? 0) - dt);
      this.soarTime[i] = Math.max(0, (this.soarTime[i] ?? 0) - dt);
      this.liftHeight[i] = 0;
      this.truceTime[i] = this.hostTruce[i] ? dt : 0;
    }
    for (const e of this.entities) {
      if (!e.active) continue;
      e.age += dt;
      if (e.age >= e.life) {
        e.active = false;
        continue;
      }
      POWERS[e.power].step?.(this, e, dt);
    }
  }

  racer(id: number): RacerState | null {
    const racers = this.ctx.racers;
    if (id >= 0 && id < racers.length && racers[id].id === id) return racers[id];
    for (const r of racers) if (r.id === id) return r;
    return null;
  }

  anchor(e: PowerEntity, r: RacerState, dist: number, side: number): void {
    const track = this.ctx.track;
    const k = r.kart;
    const fx = Math.sin(k.yaw);
    const fz = Math.cos(k.yaw);
    const pr = track.project(k.position);
    const lim = track.wallHalfWidth - 1;
    if (!this.ctx.arena && Math.abs(pr.lateral) <= track.roadHalfWidth && pr.tangent.x * fx + pr.tangent.z * fz > FOLLOW_COS) {
      e.a = this.smp.wrap(pr.t * this.smp.length + dist);
      e.b = Math.max(-lim, Math.min(lim, pr.lateral + side));
      e.c = 1;
    } else {
      e.x = k.position.x + fx * dist - fz * side;
      e.z = k.position.z + fz * dist + fx * side;
      e.yaw = k.yaw;
      e.c = 0;
      // Rabattu à l'intérieur des murs.
      const q = track.project(_p.set(e.x, k.position.y, e.z));
      if (Math.abs(q.lateral) > lim) {
        const d = Math.sign(q.lateral) * lim - q.lateral;
        e.x -= q.tangent.z * d;
        e.z += q.tangent.x * d;
      }
      e.y = k.position.y;
    }
    this.follow(e, 0, _spot);
    e.x = _spot.x;
    e.y = _spot.y;
    e.z = _spot.z;
    e.yaw = _spot.yaw;
  }

  private follow(e: PowerEntity, dist: number, out: Spot): void {
    if (e.c === 1) {
      this.smp.pointAt(e.a + dist, e.b, _p);
      this.smp.tangentAt(e.a + dist, _v);
      out.yaw = Math.atan2(_v.x, _v.z);
    } else {
      _p.set(e.x + Math.sin(e.yaw) * dist, e.y, e.z + Math.cos(e.yaw) * dist);
      out.yaw = e.yaw;
    }
    const g = this.ctx.track.sampleGround(_p.x, _p.z);
    out.x = _p.x;
    out.z = _p.z;
    out.ground = !!g;
    out.y = g ? g.height : _p.y;
  }

  along(e: PowerEntity, r: RacerState, out: Spot): boolean {
    const p = r.kart.position;
    const dx = p.x - e.x;
    const dz = p.z - e.z;
    if (dx * dx + dz * dz > 625) return false;
    const g = this.ctx.track.sampleGround(p.x, p.z);
    if (!g || p.y - g.height > ALONG_MAX_DY) return false;
    if (e.c === 1) {
      const pr = this.ctx.track.project(p);
      let d = pr.t * this.smp.length - e.a;
      const L = this.smp.length;
      if (d > L / 2) d -= L;
      else if (d < -L / 2) d += L;
      out.z = d;
      out.x = pr.lateral - e.b;
    } else {
      const fx = Math.sin(e.yaw);
      const fz = Math.cos(e.yaw);
      out.z = dx * fx + dz * fz;
      out.x = dx * -fz + dz * fx;
    }
    return true;
  }

  immune(r: RacerState): boolean {
    return r.finished || !!r.kart.glideFlight || this.hooks.immune(r);
  }

  touch(e: PowerEntity, r: RacerState, o: TouchOptions): number {
    // Arrivé, éliminé ou en vol plané : jamais touché (pas de culbute en l'air).
    if (r.finished || r.kart.glideFlight || this.ctx.isOut?.(r.id)) return TOUCH_IGNORED;
    if (alliedIds(this.ctx.racers, e.ownerId, r.id)) return TOUCH_IGNORED;
    if (e.remote) return this.hooks.immune(r) || (o.trap && this.hooks.trapProof(r)) ? TOUCH_IGNORED : r.shieldTime > 0 ? TOUCH_BLOCKED : TOUCH_APPLIED;
    const res = this.hooks.guard(r, e.ownerId, !!o.trap);
    if (res === TOUCH_APPLIED) this.ctx.emit({ type: 'hit', racerId: e.ownerId, targetId: r.id, label: o.label, power: `sig:${e.power}`, effect: o.effect });
    return res;
  }

  deliver(r: RacerState): boolean {
    return this.hooks.deliver(r);
  }

  dazzle(r: RacerState, duration: number): void {
    const i = this.ctx.racers.indexOf(r);
    this.dazzleTime[i] = Math.max(this.dazzleTime[i] ?? 0, duration * (r.kart.resistMult ?? 1));
  }

  ghost(r: RacerState, duration: number): void {
    const i = this.ctx.racers.indexOf(r);
    this.ghostTime[i] = Math.max(this.ghostTime[i] ?? 0, duration);
  }

  soar(r: RacerState, duration: number): void {
    const i = this.ctx.racers.indexOf(r);
    this.soarTime[i] = Math.max(this.soarTime[i] ?? 0, duration);
  }

  extinguish(r: RacerState): void {
    for (const e of this.entities) if (e.active && e.ownerId === r.id && POWERS[e.power].traits?.boostOnly) e.active = false;
  }

  truce(r: RacerState, left: number): void {
    const i = this.ctx.racers.indexOf(r);
    this.truceTime[i] = Math.max(this.truceTime[i] ?? 0, left);
  }

  lift(r: RacerState, height: number): void {
    this.liftHeight[this.ctx.racers.indexOf(r)] = height;
  }

  private readonly inSweep = (x: number, z: number): boolean => {
    const dx = x - this.sx;
    const dz = z - this.sz;
    const d = Math.hypot(dx, dz);
    return d <= this.srange && (d < 1e-3 || (dx * this.sfx + dz * this.sfz) / d >= this.scos);
  };

  /** Coalitions : le balayage épargne les objets de son propre camp. */
  private readonly spares = (ownerId: number): boolean => this.sweepTeam !== undefined && this.racer(ownerId)?.team === this.sweepTeam;

  sweep(by: RacerState, x: number, z: number, yaw: number, range: number, cos: number): void {
    this.sweepTeam = by.team;
    this.sx = x;
    this.sz = z;
    this.sfx = Math.sin(yaw);
    this.sfz = Math.cos(yaw);
    this.srange = range;
    this.scos = cos;
    this.hooks.sweepTraps(this.inSweep, this.spares);
    for (const e of this.entities) if (e.active && e.posed && !this.spares(e.ownerId) && this.inSweep(e.x, e.z)) e.active = false;
  }

  // ─────────────────────────────────────────── Rendu ───────────────────────────────────────────

  render(alpha: number, time: number): void {
    if (this.batches.length === 0) return;
    for (const b of this.batches) b.mesh.count = 0;
    const back = (1 - alpha) * FIXED_DT;
    const racers = this.ctx.racers;
    let ready = false;
    for (const e of this.entities) {
      if (!e.active) continue;
      const draw = this.draws.get(e.power);
      if (!draw) continue;
      if (!ready) {
        ready = true;
        for (let i = 0; i < racers.length; i++) {
          const k = racers[i].kart;
          const p = (this.poses[racers[i].id] ??= { x: 0, y: 0, z: 0, yaw: 0 });
          p.x = k.position.x - k.velocity.x * back;
          p.y = k.position.y - (k.verticalVel ?? 0) * (k.airborne ? back : 0);
          p.z = k.position.z - k.velocity.z * back;
          p.yaw = k.yaw;
        }
        this.draw.time = time;
      }
      this.draw.age = Math.max(0, e.age - back);
      draw(e, this.draw);
    }
    for (const b of this.batches) b.flush();
  }

  dispose(): void {
    this.root.parent?.remove(this.root);
    for (const b of this.batches) {
      b.mesh.geometry.dispose();
      b.mesh.dispose();
    }
    for (const m of this.materials) m.dispose();
  }
}
