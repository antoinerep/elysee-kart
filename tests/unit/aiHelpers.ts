/** Outils de test partagés IA / objets : faux circuit circulaire, faux KartControl, contexte de course. */
import { CatmullRomCurve3, Group, Scene, Vector3 } from 'three';
import type {
  CharacterDef,
  Difficulty,
  GameEvent,
  GroundHit,
  KartControl,
  KartInput,
  RaceContext,
  RacerState,
  TrackData,
  TrackProjection,
} from '../../src/core/types';
import { Kart } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';

/** Circuit circulaire de rayon R, sens trigonométrique en XZ (θ croissant). lateral + = intérieur. */
export function circleTrack(R = 40, roadHalfWidth = 9, wallHalfWidth = 14): TrackData {
  const pts: Vector3[] = [];
  const N = 64;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    pts.push(new Vector3(R * Math.cos(a), 0, R * Math.sin(a)));
  }
  const curve = new CatmullRomCurve3(pts, true, 'centripetal');
  const hit: GroundHit = { height: 0, normal: new Vector3(0, 1, 0), surface: 'road' };
  const proj: TrackProjection = { t: 0, point: new Vector3(), tangent: new Vector3(), lateral: 0 };
  const length = curve.getLength();
  function locate(x: number, z: number): void {
    let a = Math.atan2(z, x);
    if (a < 0) a += Math.PI * 2;
    proj.t = a / (Math.PI * 2);
    proj.point.set(R * Math.cos(a), 0, R * Math.sin(a));
    proj.tangent.set(-Math.sin(a), 0, Math.cos(a));
    // right = (-tz, 0, tx)
    proj.lateral = (x - proj.point.x) * -proj.tangent.z + (z - proj.point.z) * proj.tangent.x;
  }
  return {
    name: 'circle-test',
    root: new Group(),
    centerline: curve,
    roadHalfWidth,
    wallHalfWidth,
    length,
    spawn: { position: new Vector3(R, 0, 0), forward: new Vector3(0, 0, 1) },
    ramps: [],
    itemBoxes: [],
    sampleGround(x: number, z: number) {
      locate(x, z);
      hit.surface = Math.abs(proj.lateral) <= roadHalfWidth ? 'road' : 'offroad';
      return hit;
    },
    project(p: Vector3) {
      locate(p.x, p.z);
      return proj;
    },
  };
}

/** Ligne droite le long de +Z (x ∈ [−wall, wall]) de 2 km, plate. lateral + = droite du pilote = −X. */
export function straightTrack(roadHalfWidth = 9, wallHalfWidth = 14): TrackData {
  const L = 2000;
  const hit: GroundHit = { height: 0, normal: new Vector3(0, 1, 0), surface: 'road' };
  const proj: TrackProjection = { t: 0, point: new Vector3(), tangent: new Vector3(0, 0, 1), lateral: 0 };
  const pts: Vector3[] = [];
  for (let i = 0; i <= 20; i++) pts.push(new Vector3(0, 0, (i / 20) * L));
  return {
    name: 'straight-test',
    root: new Group(),
    centerline: new CatmullRomCurve3(pts),
    roadHalfWidth,
    wallHalfWidth,
    length: L,
    spawn: { position: new Vector3(0, 0, 0), forward: new Vector3(0, 0, 1) },
    ramps: [],
    itemBoxes: [],
    sampleGround(x: number) {
      hit.surface = Math.abs(x) <= roadHalfWidth ? 'road' : 'offroad';
      return hit;
    },
    project(p: Vector3) {
      proj.point.set(0, 0, Math.min(L, Math.max(0, p.z)));
      proj.lateral = -p.x;
      proj.t = Math.min(0.9999, Math.max(0, p.z / L));
      return proj;
    },
  };
}

/** Faux KartControl purement cinématique (pour les tests d'objets). Enregistre les effets subis. */
export class FakeKart implements KartControl {
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  yaw = 0;
  speed = 0;
  maxSpeed = T.MAX_SPEED;
  airborne = false;
  boosting = false;
  drifting = false;
  disabled = false;
  externalSpeedMult = 1;
  readonly log: string[] = [];
  applyBoost(duration: number, mult: number): void {
    this.boosting = true;
    this.log.push(`boost:${duration.toFixed(2)}:${mult}`);
  }
  applySpinout(duration: number, speedMult: number): void {
    this.log.push(`spinout:${duration.toFixed(2)}:${speedMult}`);
  }
  applySlip(duration: number, speedMult: number): void {
    this.log.push(`slip:${duration.toFixed(2)}:${speedMult}`);
  }
  applySlow(duration: number, vmaxMult: number): void {
    this.log.push(`slow:${duration.toFixed(2)}:${vmaxMult}`);
  }
  applyGripMult(duration: number, mult: number): void {
    this.log.push(`grip:${duration.toFixed(2)}:${mult}`);
  }
  push(impulse: Vector3): void {
    this.velocity.add(impulse);
  }
  /** Place le kart sur (x, z) face au cap `yaw`, à la vitesse v. */
  place(x: number, z: number, yaw: number, v = 0): this {
    this.position.set(x, 0, z);
    this.yaw = yaw;
    this.speed = v;
    this.velocity.set(Math.sin(yaw) * v, 0, Math.cos(yaw) * v);
    return this;
  }
  /** Intégration triviale. */
  step(dt: number): void {
    this.position.addScaledVector(this.velocity, dt);
  }
}

/** KartControl branché sur le vrai `Kart` (physique M1) ; les effets d'objets sont ignorés. */
export class RealKartControl implements KartControl {
  externalSpeedMult = 1;
  constructor(readonly kart: Kart) {}
  get position(): Vector3 {
    return this.kart.position;
  }
  get velocity(): Vector3 {
    return this.kart.velocity;
  }
  get yaw(): number {
    return this.kart.yaw;
  }
  get speed(): number {
    return this.kart.speed;
  }
  get maxSpeed(): number {
    return T.MAX_SPEED;
  }
  get airborne(): boolean {
    return this.kart.airborne;
  }
  get boosting(): boolean {
    return this.kart.boostTime > 0;
  }
  get drifting(): boolean {
    return this.kart.drifting;
  }
  get disabled(): boolean {
    return false;
  }
  applyBoost(): void {}
  applySpinout(): void {}
  applySlip(): void {}
  applySlow(): void {}
  applyGripMult(): void {}
  push(): void {}
}

export function makeInput(): KartInput {
  return { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false, useSignature: false };
}

export function makeCharacter(id: string, weight = 3): CharacterDef {
  return {
    id,
    name: id,
    status: 'test',
    category: 'moyen',
    stats: { speed: 3, acceleration: 3, handling: 3, weight },
    colors: { body: 0xff0000, accent: 0xffffff, driver: 0xffccaa },
    kartShape: 'default',
    signature: { id, name: `sig-${id}`, description: '', cooldown: 30 },
    unlocked: true,
  };
}

export function makeRacer(id: number, kart: KartControl, charId = 'attal'): RacerState {
  return {
    id,
    isPlayer: id === 0,
    character: makeCharacter(charId),
    kart,
    input: makeInput(),
    lap: 1,
    nextCheckpoint: 1,
    progress: 0,
    rank: id + 1,
    finished: false,
    finishTime: 0,
    item: null,
    rouletteTime: 0,
    signatureCharge: 0,
    signatureActiveTime: 0,
    shieldTime: 0,
  };
}

export function makeContext(track: TrackData, racers: RacerState[], difficulty: Difficulty = '100cc'): RaceContext & { events: GameEvent[] } {
  const events: GameEvent[] = [];
  return {
    scene: new Scene(),
    track,
    racers,
    difficulty,
    raceTime: 0,
    phase: 'racing',
    events,
    emit(e: GameEvent) {
      events.push({ ...e });
    },
  };
}
