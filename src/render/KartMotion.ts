/**
 * Mouvements d'un kart et de son pilote, à l'image seulement : caisse sur ses suspensions (roulis, tangage, hauteur) et
 * buste du pilote, par ressorts amortis. Tout se déduit de la position et du cap affichés et de l'état déjà connu : les
 * karts des autres joueurs en ligne et ceux du replay bougent comme les autres. Zéro allocation par image.
 *
 * Accélérations : écart entre la valeur affichée et sa moyenne glissante, donc sans le bruit d'une dérivée par image.
 */
import type * as THREE from 'three';
import * as T from '../physics/tuning';

/** Sous-ensemble de l'état lu. */
export interface MotionSource {
  readonly speed: number;
  readonly drifting: boolean;
  readonly driftDir: number;
  readonly hitCount: number;
  readonly trickActive: boolean;
  readonly grounded?: boolean;
  readonly gliding?: boolean;
  readonly boostTime?: number;
  readonly bumpCount?: number;
  readonly spinoutTime?: number;
  readonly slipTime?: number;
}

/** Sous-pas maximal d'un ressort (s) et temps rattrapé au plus en une image (s). */
const STEP = 1 / 120;
const MAX_DT = 0.1;

/** Ressort amorti borné. */
export class Spring {
  x = 0;
  v = 0;
  constructor(private readonly omega: number, private readonly zeta: number, private readonly lo: number, private readonly hi: number) {}

  step(target: number, dt: number): void {
    const n = Math.ceil(Math.min(dt, MAX_DT) / STEP - 1e-6);
    const h = Math.min(dt, MAX_DT) / Math.max(1, n);
    const k = this.omega * this.omega;
    const c = 2 * this.zeta * this.omega;
    for (let i = 0; i < n; i++) {
      this.v += (k * (target - this.x) - c * this.v) * h;
      this.x += this.v * h;
    }
    if (this.x < this.lo) {
      this.x = this.lo;
      if (this.v < 0) this.v = 0;
    } else if (this.x > this.hi) {
      this.x = this.hi;
      if (this.v > 0) this.v = 0;
    }
  }

  reset(): void {
    this.x = this.v = 0;
  }
}

/** Approche `max` sans jamais l'atteindre ni casser la courbe. */
function soft(x: number, max: number): number {
  return max * Math.tanh(x / max);
}

function wrap(a: number): number {
  return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a;
}

export class KartMotion {
  /** « Mouvements réduits », relu de temps en temps par `Game`. */
  static calm = false;

  /** Roulis (+ = vers la droite du kart), tangage (+ = nez en bas) et hauteur de la caisse sur ses roues. */
  readonly roll: Spring;
  readonly pitch: Spring;
  readonly heave: Spring;
  /** Buste du pilote : penché de côté, d'avant en arrière, soulevé du siège. */
  readonly lean: Spring;
  readonly nod: Spring;
  readonly hop: Spring;
  /** Accélérations lissées (m/s²) : longitudinale, latérale (+ = virage à gauche). */
  accLong = 0;
  accLat = 0;
  /** Part des mouvements montrée : 1, moins en « Mouvements réduits ». */
  scale = 1;
  /** Kart lointain ou qualité réduite : seul le roulis reste. */
  simple = false;

  private readonly amp: number;
  /** Ampleur des impulsions : un ressort plus vif s'écarte moins pour la même vitesse. */
  private readonly kick: number;
  private detail = 1;
  private ready = false;
  private px = 0;
  private py = 0;
  private pz = 0;
  private speedAvg = 0;
  private yawAvg = 0;
  private boost = 0;
  private hits = 0;
  private hurt = false;
  private wasGrounded = true;
  private wasTrick = false;
  private trickDone = false;
  private fall = 0;
  private landWait = 0;
  private boostWait = 0;
  private shockWait = 0;
  private cheerTime = 0;
  private cheerWait = 0;

  /** `weight` 1 (léger, vif) … 5 (lourd, posé). */
  constructor(weight: number) {
    const w = 3 - weight;
    this.amp = 1 + w * T.MOTION_WEIGHT_AMP;
    const f = 1 + w * T.MOTION_WEIGHT_RATE;
    this.kick = this.amp * f;
    this.roll = new Spring(T.MOTION_BODY_OMEGA * f, T.MOTION_BODY_ZETA, -T.MOTION_ROLL_LIMIT, T.MOTION_ROLL_LIMIT);
    this.pitch = new Spring(T.MOTION_BODY_OMEGA * f, T.MOTION_BODY_ZETA, -T.MOTION_PITCH_UP_LIMIT, T.MOTION_PITCH_DOWN_LIMIT);
    this.heave = new Spring(T.MOTION_HEAVE_OMEGA * f, T.MOTION_HEAVE_ZETA, -T.MOTION_HEAVE_DOWN_LIMIT, T.MOTION_HEAVE_UP_LIMIT);
    this.lean = new Spring(T.MOTION_DRIVER_OMEGA * f, T.MOTION_DRIVER_ZETA, -T.MOTION_LEAN_LIMIT, T.MOTION_LEAN_LIMIT);
    this.nod = new Spring(T.MOTION_DRIVER_OMEGA * f, T.MOTION_DRIVER_ZETA, -T.MOTION_NOD_LIMIT, T.MOTION_NOD_LIMIT);
    // Jamais sous l'assise : le pilote ne s'enfonce pas dans sa caisse.
    this.hop = new Spring(T.MOTION_DRIVER_OMEGA * f, T.MOTION_DRIVER_ZETA, 0, T.MOTION_HOP_LIMIT);
  }

  /** Repart de l'état du kart à la prochaine image, au repos (réapparition, changement de pilote, saut du replay). */
  reset(): void {
    this.ready = false;
    this.roll.reset();
    this.pitch.reset();
    this.heave.reset();
    this.lean.reset();
    this.nod.reset();
    this.hop.reset();
    this.accLong = this.accLat = 0;
    this.cheerTime = this.landWait = 0;
    this.trickDone = false;
  }

  /** Joie du pilote pendant `time` secondes : buste redressé, petits sauts sur le siège. */
  cheer(time: number): void {
    this.cheerTime = Math.max(this.cheerTime, time);
    this.cheerWait = 0;
  }

  get cheering(): boolean {
    return this.cheerTime > 0;
  }

  update(k: MotionSource, pos: THREE.Vector3, yaw: number, dt: number): void {
    if (dt <= 0) return;
    const dx = pos.x - this.px;
    const dy = pos.y - this.py;
    const dz = pos.z - this.pz;
    this.px = pos.x;
    this.py = pos.y;
    this.pz = pos.z;
    const hits = k.hitCount + (k.bumpCount ?? 0);
    const hurt = (k.spinoutTime ?? 0) > 0 || (k.slipTime ?? 0) > 0;
    const boost = k.boostTime ?? 0;
    const grounded = k.grounded ?? true;
    if (this.ready && dx * dx + dy * dy + dz * dz > T.MOTION_TELEPORT * T.MOTION_TELEPORT) this.reset();
    if (!this.ready) {
      this.ready = true;
      this.speedAvg = k.speed;
      this.yawAvg = yaw;
      this.boost = boost;
      this.hits = hits;
      this.hurt = hurt;
      this.wasGrounded = grounded;
      this.wasTrick = k.trickActive;
      this.fall = 0;
      this.scale = KartMotion.calm ? T.MOTION_REDUCED : 1;
      this.detail = this.simple ? 0 : 1;
      return;
    }

    const a = 1 - Math.exp(-T.MOTION_FILTER_RATE * dt);
    this.speedAvg += (k.speed - this.speedAvg) * a;
    this.yawAvg = wrap(this.yawAvg + wrap(yaw - this.yawAvg) * a);
    this.accLong = (k.speed - this.speedAvg) * T.MOTION_FILTER_RATE;
    this.accLat = k.speed * wrap(yaw - this.yawAvg) * T.MOTION_FILTER_RATE;

    // Passages en fondu : un kart qui s'éloigne ou un réglage changé ne saute pas d'une pose à l'autre.
    const fade = 1 - Math.exp(-T.MOTION_FADE_RATE * dt);
    this.scale += ((KartMotion.calm ? T.MOTION_REDUCED : 1) - this.scale) * fade;
    this.detail += ((this.simple ? 0 : 1) - this.detail) * fade;

    const amp = this.amp * this.scale;
    const drift = k.drifting && grounded ? k.driftDir : 0;
    // La caisse verse vers l'extérieur du virage, le pilote se penche vers l'intérieur.
    const side = grounded ? this.accLat : this.accLat * T.MOTION_AIR_SHARE;
    this.roll.step((soft(side * T.MOTION_ROLL_PER_ACC, T.MOTION_ROLL_TURN) - drift * T.MOTION_ROLL_DRIFT) * amp, dt);

    this.events(k, dy / dt, grounded, hits, hurt, boost, dt);
    if (this.simple && this.detail < 0.02) {
      this.pitch.reset();
      this.heave.reset();
      this.lean.reset();
      this.nod.reset();
      this.hop.reset();
      return;
    }
    const m = amp * this.detail;
    const long = soft(-this.accLong * T.MOTION_PITCH_PER_ACC, T.MOTION_PITCH_ACC);
    const air = !grounded && k.gliding !== true;
    this.pitch.step(((air ? long * T.MOTION_AIR_SHARE : long) - (boost > 0 ? T.MOTION_PITCH_BOOST : 0)) * m, dt);
    this.heave.step(air ? T.MOTION_HEAVE_AIR * m : 0, dt);
    this.lean.step((-soft(side * T.MOTION_LEAN_PER_ACC, T.MOTION_LEAN_TURN) + drift * T.MOTION_LEAN_DRIFT) * m, dt);
    this.nod.step((soft(-this.accLong * T.MOTION_NOD_PER_ACC, T.MOTION_NOD_ACC) - (this.cheerTime > 0 ? T.MOTION_NOD_CHEER : 0)) * m, dt);
    this.hop.step(0, dt);
  }

  /** Impulsions : atterrissage, choc, départ d'un turbo, figure réussie, victoire. */
  private events(k: MotionSource, vy: number, grounded: boolean, hits: number, hurt: boolean, boost: number, dt: number): void {
    const m = this.kick * this.scale * this.detail;

    // En ligne, « au sol » arrive un peu avant l'image du contact : on attend que la chute affichée s'arrête.
    if (!grounded) {
      this.fall = this.wasGrounded ? Math.min(0, vy) : Math.min(vy, this.fall + T.GRAVITY * dt);
      this.landWait = 0;
    } else if (!this.wasGrounded) this.landWait = T.MOTION_LAND_WAIT;
    if (this.landWait > 0) {
      this.landWait -= dt;
      if (this.landWait <= 0 || vy > this.fall * 0.5) {
        this.landWait = 0;
        const impact = -this.fall;
        if (impact > T.MOTION_LAND_MIN) {
          this.heave.v -= Math.min(impact * T.MOTION_LAND_KICK, T.MOTION_LAND_KICK_MAX) * m;
          this.hop.v += Math.min(impact * T.MOTION_LAND_HOP, T.MOTION_HOP_KICK) * m;
        }
        if (this.trickDone) this.cheer(T.MOTION_CHEER_TRICK);
        this.trickDone = false;
      }
    }
    // Figure finie encore en l'air = réussie (ratée, elle s'arrête au contact du sol).
    if (this.wasTrick && !k.trickActive) this.trickDone = !grounded;
    this.wasTrick = k.trickActive;
    this.wasGrounded = grounded;

    this.boostWait -= dt;
    if (boost > this.boost + T.MOTION_BOOST_RISE && this.boostWait <= 0) {
      this.pitch.v -= T.MOTION_BOOST_KICK * m;
      this.boostWait = T.MOTION_KICK_GAP;
    }
    this.boost = boost;

    this.shockWait -= dt;
    if ((hits > this.hits || (hurt && !this.hurt) || this.accLong < -T.MOTION_SHOCK_ACC) && this.shockWait <= 0) {
      this.heave.v -= T.MOTION_SHOCK_KICK * m;
      this.hop.v += T.MOTION_HOP_KICK * m;
      this.shockWait = T.MOTION_KICK_GAP;
    }
    this.hits = hits;
    this.hurt = hurt;

    if (this.cheerTime > 0) {
      this.cheerTime -= dt;
      this.cheerWait -= dt;
      if (this.cheerWait <= 0) {
        this.cheerWait = T.MOTION_CHEER_GAP;
        this.hop.v += T.MOTION_HOP_KICK * m;
      }
    }
  }
}
