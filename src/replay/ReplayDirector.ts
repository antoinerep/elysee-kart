/**
 * Réalisateur du replay : caméras cinématiques automatiques qui s'enchaînent toutes les `SHOT_LEN` s de replay
 * (poursuite basse, plan fixe en bord de piste placé là où le pilote va passer, orbite lente autour du pilote),
 * ralenti ×SLOWMO autour du moment clé (coup reçu, ligne d'arrivée). Le plan du moment clé est choisi exprès :
 * plan fixe pour l'arrivée, orbite pour un coup. Zéro allocation par frame.
 */
import * as THREE from 'three';
import type { TrackData } from '../core/types';
import { F, STRIDE, type ReplayBuffer } from './ReplayBuffer';

/** Réglages visuels du replay (présentation, hors gameplay). */
export const REPLAY_CAM = {
  SHOT_LEN: 2.6,
  SLOWMO: 0.4,
  /** Demi-fenêtre (s de replay) du ralenti autour du moment clé. */
  SLOWMO_HALF: 0.9,
  SLOWMO_BLEND: 6,
  FOV: 52,
  CHASE_BACK: 4.2,
  CHASE_UP: 1.05,
  CHASE_LOOK_AHEAD: 2.5,
  CHASE_RATE: 7,
  ORBIT_RADIUS: 5.2,
  ORBIT_UP: 1.7,
  ORBIT_SPEED: 0.45,
  TRACKSIDE_SIDE: 6.5,
  TRACKSIDE_UP: 1.5,
  /** Avance (fraction du plan) du point de passage visé par le plan fixe. */
  TRACKSIDE_LEAD: 0.55,
  WALL_MARGIN: 1.2,
} as const;

export type ShotKind = 'chase' | 'trackside' | 'orbit';
const KINDS: readonly ShotKind[] = ['chase', 'trackside', 'orbit'];

const _s = new Float32Array(STRIDE);
const _look = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _p = new THREE.Vector3();

function damp(cur: number, target: number, rate: number, dt: number): number {
  return target + (cur - target) * Math.exp(-rate * dt);
}

export class ReplayDirector {
  /** Bornes du clip (temps de replay) et moment clé (NaN = aucun). */
  start = 0;
  end = 0;
  key = NaN;
  focus = 0;
  /** Plan courant (lecture / tests). */
  shot: ShotKind = 'chase';
  shotIndex = -1;
  /** Facteur de vitesse lissé (1 = temps réel). */
  timeScale = 1;
  private keyKind = 0;
  private shotStart = 0;
  private orbit0 = 0;
  private side = 1;
  private readonly anchor = new THREE.Vector3();
  private readonly camPos = new THREE.Vector3();

  /** Prépare un clip : `keyKind` = plan voulu au moment clé. */
  begin(start: number, end: number, key: number, focus: number, keyShot: ShotKind): void {
    this.start = start;
    this.end = end;
    this.key = key;
    this.focus = focus;
    this.keyKind = KINDS.indexOf(keyShot);
    this.shotIndex = -1;
    this.timeScale = Number.isFinite(key) && Math.abs(start - key) < REPLAY_CAM.SLOWMO_HALF ? REPLAY_CAM.SLOWMO : 1;
  }

  /** Vitesse cible : ralenti près du moment clé. */
  targetScale(t: number): number {
    return Number.isFinite(this.key) && Math.abs(t - this.key) < REPLAY_CAM.SLOWMO_HALF ? REPLAY_CAM.SLOWMO : 1;
  }

  /** Avance le lissage du ralenti (dt réel) ; renvoie le facteur courant. */
  updateScale(t: number, dt: number): number {
    this.timeScale = damp(this.timeScale, this.targetScale(t), REPLAY_CAM.SLOWMO_BLEND, dt);
    return this.timeScale;
  }

  /** Plan du clip à l'instant `t`. */
  shotAt(t: number): { index: number; kind: ShotKind } {
    const L = REPLAY_CAM.SHOT_LEN;
    const index = Math.max(0, Math.floor((t - this.start) / L));
    const keyIdx = Number.isFinite(this.key) ? Math.max(0, Math.floor((this.key - this.start) / L)) : 0;
    const kind = KINDS[(((index - keyIdx + this.keyKind) % 3) + 3) % 3];
    return { index, kind };
  }

  /** Place la caméra pour l'instant `t` du replay (dt = temps réel écoulé, lissage). */
  update(camera: THREE.PerspectiveCamera, buf: ReplayBuffer, track: TrackData, t: number, dt: number): void {
    const L = REPLAY_CAM.SHOT_LEN;
    const index = Math.max(0, Math.floor((t - this.start) / L));
    let snap = false;
    if (index !== this.shotIndex) {
      this.shotIndex = index;
      const keyIdx = Number.isFinite(this.key) ? Math.max(0, Math.floor((this.key - this.start) / L)) : 0;
      this.shot = KINDS[(((index - keyIdx + this.keyKind) % 3) + 3) % 3];
      this.shotStart = this.start + index * L;
      this.side = -this.side;
      snap = true;
      buf.sample(t, this.focus, _s);
      this.orbit0 = _s[F.YAW] + Math.PI * 0.75 * this.side;
      if (this.shot === 'trackside') this.placeAnchor(buf, track, Math.min(this.end, this.shotStart + L * REPLAY_CAM.TRACKSIDE_LEAD));
    }
    buf.sample(t, this.focus, _s);
    const kx = _s[F.PX];
    const ky = _s[F.PY];
    const kz = _s[F.PZ];
    const yaw = _s[F.YAW];
    _fwd.set(Math.sin(yaw), 0, Math.cos(yaw));
    const C = REPLAY_CAM;
    if (this.shot === 'chase') {
      _p.set(kx - _fwd.x * C.CHASE_BACK, ky + C.CHASE_UP, kz - _fwd.z * C.CHASE_BACK);
      if (snap) this.camPos.copy(_p);
      else {
        const k = 1 - Math.exp(-C.CHASE_RATE * dt);
        this.camPos.lerp(_p, k);
      }
      _look.set(kx + _fwd.x * C.CHASE_LOOK_AHEAD, ky + 0.7, kz + _fwd.z * C.CHASE_LOOK_AHEAD);
    } else if (this.shot === 'orbit') {
      const a = this.orbit0 + (t - this.shotStart) * C.ORBIT_SPEED * this.side;
      this.camPos.set(kx + Math.sin(a) * C.ORBIT_RADIUS, ky + C.ORBIT_UP, kz + Math.cos(a) * C.ORBIT_RADIUS);
      _look.set(kx, ky + 1.0, kz);
    } else {
      this.camPos.copy(this.anchor);
      _look.set(kx, ky + 0.8, kz);
    }
    camera.position.copy(this.camPos);
    camera.lookAt(_look);
    if (Math.abs(camera.fov - C.FOV) > 0.01) {
      camera.fov = C.FOV;
      camera.updateProjectionMatrix();
    }
  }

  /** Plan fixe : au bord de la piste, à hauteur d'homme, en face du point où le pilote passera à `tPass`. */
  private placeAnchor(buf: ReplayBuffer, track: TrackData, tPass: number): void {
    buf.sample(tPass, this.focus, _s);
    _p.set(_s[F.PX], _s[F.PY], _s[F.PZ]);
    const pr = track.project(_p);
    const max = Math.max(1, track.wallHalfWidth - REPLAY_CAM.WALL_MARGIN);
    let lat = pr.lateral + this.side * REPLAY_CAM.TRACKSIDE_SIDE;
    if (lat > max) lat = max;
    else if (lat < -max) lat = -max;
    // vecteur « droite » orienté comme `lateral` (vérifié sur la position du pilote elle-même)
    let rx = -pr.tangent.z;
    let rz = pr.tangent.x;
    if (((_p.x - pr.point.x) * rx + (_p.z - pr.point.z) * rz) * pr.lateral < 0) {
      rx = -rx;
      rz = -rz;
    }
    const sx = pr.point.x + rx * lat;
    const sz = pr.point.z + rz * lat;
    const g = track.sampleGround(sx, sz);
    this.anchor.set(sx, (g ? g.height : _s[F.PY]) + REPLAY_CAM.TRACKSIDE_UP, sz);
  }
}
