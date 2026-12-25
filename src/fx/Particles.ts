/**
 * Particules pooled (un `THREE.Points` par effet, buffers pré-alloués, zéro allocation par frame) :
 * étincelles de drift (couleur du niveau), flammes de boost, poussière offroad, bursts.
 */
import * as THREE from 'three';
import type { SurfaceType } from '../core/types';
import type { KartModel } from '../render/KartModel';

/** État lu pour émettre les effets d'un kart (implémenté par `physics/Kart` et la vue de replay). */
export interface ParticleKart {
  readonly position: THREE.Vector3;
  readonly velocity: THREE.Vector3;
  readonly yaw: number;
  readonly speed: number;
  readonly drifting: boolean;
  readonly grounded: boolean;
  readonly driftLevel: number;
  readonly boostTime: number;
  readonly onSurface: SurfaceType;
  readonly slipstreamActive: boolean;
  readonly landingBoostCount: number;
  readonly miniTurboCount: number;
  readonly lastMiniTurboLevel: number;
  readonly boostPadCount: number;
  readonly hitCount: number;
  readonly bumpCount: number;
  readonly slipstreamBoostCount: number;
}

/** Mutable : le mode daltonien (src/ui/AccessibilitySettings.ts) y recopie sa palette. */
export const DRIFT_COLORS: number[] = [0xfff2c0, 0x3fa9ff, 0xff9a1f, 0xc04bff];

const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const _c = new THREE.Color();
const _back = new THREE.Vector3();

let spriteTex: THREE.Texture | null = null;
function sprite(): THREE.Texture {
  if (spriteTex) return spriteTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.35, 'rgba(255,255,255,0.85)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
  }
  spriteTex = new THREE.CanvasTexture(c);
  return spriteTex;
}

class Pool {
  readonly points: THREE.Points;
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly vel: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly base: Float32Array;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly colAttr: THREE.BufferAttribute;
  private cursor = 0;
  private alive = 0;

  constructor(
    private readonly count: number,
    size: number,
    additive: boolean,
    private readonly gravity: number,
    private readonly drag: number,
  ) {
    this.pos = new Float32Array(count * 3).fill(-9999);
    this.col = new Float32Array(count * 4);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.maxLife = new Float32Array(count).fill(1);
    this.base = new Float32Array(count * 3);
    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.pos, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(this.col, 4);
    this.colAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('color', this.colAttr);
    const mat = new THREE.PointsMaterial({
      size,
      map: sprite(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
    // Perf : pool vide → ni draw call ni upload.
    this.points.visible = false;
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, color: number): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.count;
    const i3 = i * 3;
    this.pos[i3] = x;
    this.pos[i3 + 1] = y;
    this.pos[i3 + 2] = z;
    this.vel[i3] = vx;
    this.vel[i3 + 1] = vy;
    this.vel[i3 + 2] = vz;
    if (this.life[i] <= 0) this.alive++;
    this.points.visible = true;
    this.life[i] = life;
    this.maxLife[i] = life;
    _c.setHex(color);
    this.base[i3] = _c.r;
    this.base[i3 + 1] = _c.g;
    this.base[i3 + 2] = _c.b;
  }

  /**
   * Part d'émission laissée aux rivaux, 1 tant que la réserve a de la place. Une réserve pleine remplace ses plus
   * anciennes particules : sans ce frein, douze karts effaceraient les effets du joueur.
   */
  get room(): number {
    return Math.min(1, (1 - this.alive / this.count) / FX_ROOM_SHARE);
  }

  get size(): number {
    return this.alive;
  }

  update(dt: number): void {
    if (this.alive === 0) {
      this.points.visible = false;
      return;
    }
    const dragK = Math.exp(-this.drag * dt);
    let alive = 0;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      const i3 = i * 3;
      const i4 = i * 4;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.pos[i3 + 1] = -9999;
        this.col[i4 + 3] = 0;
        continue;
      }
      alive++;
      this.vel[i3] *= dragK;
      this.vel[i3 + 1] = this.vel[i3 + 1] * dragK - this.gravity * dt;
      this.vel[i3 + 2] *= dragK;
      this.pos[i3] += this.vel[i3] * dt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      const f = this.life[i] / this.maxLife[i];
      this.col[i4] = this.base[i3];
      this.col[i4 + 1] = this.base[i3 + 1];
      this.col[i4 + 2] = this.base[i3 + 2];
      this.col[i4 + 3] = f;
    }
    this.alive = alive;
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
  }
}

/** Réserve presque pleine (mêlée) : sous cette part de places libres, les rivaux émettent de moins en moins. */
export const FX_ROOM_SHARE = 0.1;

function rnd(a: number): number {
  return (Math.random() * 2 - 1) * a;
}

/** État d'émission propre à un kart (accumulateurs + derniers compteurs lus). */
export class KartFx {
  sparkAcc = 0;
  flameAcc = 0;
  dustAcc = 0;
  /** Traînées d'air de l'aspiration (A11). */
  airAcc = 0;
  lastSlipBoosts = 0;
  lastLandingBoosts = 0;
  lastMiniTurbos = 0;
  lastBoostPads = 0;
  lastHits = 0;
  lastBumps = 0;
  /** Synchronise les compteurs (évite un burst parasite à la création). */
  sync(kart: ParticleKart): void {
    this.lastLandingBoosts = kart.landingBoostCount;
    this.lastMiniTurbos = kart.miniTurboCount;
    this.lastBoostPads = kart.boostPadCount;
    this.lastHits = kart.hitCount;
    this.lastBumps = kart.bumpCount;
    this.lastSlipBoosts = kart.slipstreamBoostCount;
  }
}

const CONFETTI_COLORS: readonly number[] = [0xffd23f, 0xff5a5a, 0x3fa9ff, 0xffffff, 0x58c97a];

/**
 * Particules de tous les karts : 5 pools partagés (≤ 5 draw calls, pools vides masqués, ≈ 2 760 particules max).
 * `emitFor` par kart (densité réduite pour les karts lointains), puis `update` une fois par frame.
 */
export class Particles {
  readonly root = new THREE.Group();
  private readonly sparks = new Pool(900, 0.28, true, 14, 2);
  private readonly flames = new Pool(600, 0.55, true, -1.5, 4);
  private readonly dust = new Pool(400, 0.9, false, -0.5, 2.5);
  private readonly burst = new Pool(500, 0.45, true, 6, 1.8);
  /** Filets d'air blancs de l'aspiration (A11) : petits points, sans gravité ni traînée. */
  private readonly air = new Pool(360, 0.16, false, 0, 0);
  /** Multiplicateur global d'émission (qualité : 0.5 sur mobile). */
  densityScale = 1;

  constructor() {
    this.root.add(this.sparks.points, this.flames.points, this.dust.points, this.burst.points, this.air.points);
  }

  /** Éclat de particules (bursts partagés) ; public pour les pièces (src/coins). */
  burstAt(p: THREE.Vector3, n: number, color: number, speed: number): void {
    n = Math.round(n * this.densityScale);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.5 + Math.random() * 0.5);
      this.burst.emit(p.x, p.y + 0.4, p.z, Math.cos(a) * s, 2 + Math.random() * 4, Math.sin(a) * s, 0.5 + Math.random() * 0.4, color);
    }
  }

  /** Relais : petit nuage de confettis autour du kart, qui disparaît en `life` secondes. */
  confetti(p: THREE.Vector3, life: number): void {
    const n = Math.round(36 * this.densityScale);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 1.5 + Math.random() * 3.5;
      this.burst.emit(p.x + Math.cos(a) * 0.8, p.y + 0.4 + Math.random(), p.z + Math.sin(a) * 0.8, Math.cos(a) * s, 1.5 + Math.random() * 3, Math.sin(a) * s, life * (0.75 + Math.random() * 0.25), CONFETTI_COLORS[i % CONFETTI_COLORS.length]);
    }
  }

  /** Émet les effets d'un kart. `density` ∈ ]0,1] réduit les taux (karts lointains). `own` : joueur de cet écran, jamais freiné. */
  emitFor(dt: number, kart: ParticleKart, model: KartModel, fx: KartFx, density = 1, own = false): void {
    density *= this.densityScale;
    _back.set(-Math.sin(kart.yaw), 0, -Math.cos(kart.yaw));
    const vx = kart.velocity.x;
    const vz = kart.velocity.z;

    // Étincelles de drift
    if (kart.drifting && kart.grounded) {
      const lvl = kart.driftLevel;
      const rate = (lvl === 0 ? 25 : 70 + lvl * 25) * density * (own ? 1 : this.sparks.room);
      fx.sparkAcc += rate * dt;
      const color = DRIFT_COLORS[lvl];
      while (fx.sparkAcc >= 1) {
        fx.sparkAcc -= 1;
        model.rearWheelL.getWorldPosition(_p);
        model.rearWheelR.getWorldPosition(_q);
        for (let w = 0; w < 2; w++) {
          const s = w === 0 ? _p : _q;
          this.sparks.emit(
            s.x,
            s.y + 0.05,
            s.z,
            vx * 0.6 + _back.x * 3 + rnd(2.5),
            2 + Math.random() * 3,
            vz * 0.6 + _back.z * 3 + rnd(2.5),
            0.25 + Math.random() * 0.2,
            color,
          );
        }
      }
    } else fx.sparkAcc = 0;

    // Flammes de boost
    if (kart.boostTime > 0) {
      fx.flameAcc += 110 * density * (own ? 1 : this.flames.room) * dt;
      while (fx.flameAcc >= 1) {
        fx.flameAcc -= 1;
        model.exhaustL.getWorldPosition(_p);
        model.exhaustR.getWorldPosition(_q);
        for (let w = 0; w < 2; w++) {
          const s = w === 0 ? _p : _q;
          const hot = Math.random() < 0.4;
          this.flames.emit(
            s.x,
            s.y,
            s.z,
            vx * 0.8 + _back.x * 6 + rnd(0.8),
            rnd(0.6) + 0.5,
            vz * 0.8 + _back.z * 6 + rnd(0.8),
            0.18 + Math.random() * 0.12,
            hot ? 0xfff07a : 0xff6a1a,
          );
        }
      }
    } else fx.flameAcc = 0;

    // Poussière hors route
    if (kart.grounded && kart.onSurface === 'offroad' && Math.abs(kart.speed) > 3) {
      fx.dustAcc += 40 * density * dt;
      while (fx.dustAcc >= 1) {
        fx.dustAcc -= 1;
        (Math.random() < 0.5 ? model.rearWheelL : model.rearWheelR).getWorldPosition(_p);
        this.dust.emit(_p.x, _p.y + 0.15, _p.z, vx * 0.3 + rnd(1.2), 0.8 + Math.random() * 1.2, vz * 0.3 + rnd(1.2), 0.6 + Math.random() * 0.4, 0xb8a27a);
      }
    } else fx.dustAcc = 0;

    // Traînées d'air (aspiration A11) : filets blancs de part et d'autre du kart, emportés vers l'arrière.
    if (kart.slipstreamActive) {
      fx.airAcc += 26 * density * dt;
      const rx = -_back.z;
      const rz = _back.x;
      while (fx.airAcc >= 1) {
        fx.airAcc -= 1;
        const side = Math.random() < 0.5 ? -1 : 1;
        const off = side * (0.75 + Math.random() * 0.45);
        const y = kart.position.y + 0.25 + Math.random() * 0.9;
        const ahead = 0.6 + Math.random() * 1.2;
        // Un filet = 4 points alignés, même vitesse (≈ 80 % de celle du kart : ils filent vers l'arrière).
        for (let s = 0; s < 4; s++) {
          const b = -ahead + s * 0.32;
          this.air.emit(
            kart.position.x + rx * off + _back.x * b,
            y,
            kart.position.z + rz * off + _back.z * b,
            vx * 0.8,
            0,
            vz * 0.8,
            0.22 + Math.random() * 0.08,
            0xffffff,
          );
        }
      }
    } else fx.airAcc = 0;

    // Bursts évènementiels
    const k = (density < 1 ? 0.5 : 1) * (own ? 1 : this.burst.room);
    if (kart.landingBoostCount !== fx.lastLandingBoosts) {
      fx.lastLandingBoosts = kart.landingBoostCount;
      this.burstAt(kart.position, Math.round(60 * k), 0xffd23f, 7);
      this.burstAt(kart.position, Math.round(30 * k), 0x3fa9ff, 5);
    }
    if (kart.miniTurboCount !== fx.lastMiniTurbos) {
      fx.lastMiniTurbos = kart.miniTurboCount;
      this.burstAt(kart.position, Math.round((25 + kart.lastMiniTurboLevel * 10) * k), DRIFT_COLORS[kart.lastMiniTurboLevel], 4);
    }
    if (kart.boostPadCount !== fx.lastBoostPads) {
      fx.lastBoostPads = kart.boostPadCount;
      this.burstAt(kart.position, Math.round(25 * k), 0x7fffd4, 4);
    }
    if (kart.hitCount !== fx.lastHits) {
      fx.lastHits = kart.hitCount;
      this.burstAt(kart.position, Math.round(40 * k), 0xffffff, 6);
      this.burstAt(kart.position, Math.round(20 * k), 0xff5a5a, 4);
    }
    if (kart.slipstreamBoostCount !== fx.lastSlipBoosts) {
      fx.lastSlipBoosts = kart.slipstreamBoostCount;
      this.burstAt(kart.position, Math.round(18 * k), 0xffffff, 4);
    }
    if (kart.bumpCount !== fx.lastBumps) {
      fx.lastBumps = kart.bumpCount;
      this.burstAt(kart.position, Math.round(12 * k), 0xfff2c0, 3);
    }
  }

  /** Intègre toutes les particules (une fois par frame). */
  update(dt: number): void {
    this.sparks.update(dt);
    this.flames.update(dt);
    this.dust.update(dt);
    this.burst.update(dt);
    this.air.update(dt);
  }
}
