/**
 * La Chambre — zone de vol « Du bureau au lit » : vrais vols (`simulateGlide`) aux 4 cylindrées, dans les 3 postures,
 * en normal et en miroir ; anneaux et pièces, ligne risquée, chutes (replacement sur le bureau, jamais au-delà du
 * tremplin), portes dans l'ordre, réception dégagée, rien dans le couloir de vol.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Difficulty, GlidePosture, TrackData } from '../../src/core/types';
import { COIN_NONE, CoinSystem } from '../../src/coins/CoinSystem';
import { CHAMBRE_COINS_RISKY, CHAMBRE_COINS_SAFE, CHAMBRE_LANDING, CHAMBRE_RINGS, createTrack } from '../../src/track/cities/chambre';
import { BED, BED_Y, DESK, DESK_Y, FLY_RESPAWN_X, FLY_Z } from '../../src/track/props/chambre/layout';
import { getTrackEntry } from '../../src/track/registry';
import { Kart } from '../../src/physics/Kart';
import { simulateGlide } from '../../src/physics/glideSim';
import * as T from '../../src/physics/tuning';
import { replayGates } from './helpers/shortcutDrive';

const CCS: readonly Difficulty[] = ['50cc', '100cc', '150cc', 'elysee'];
const POSTURES: ReadonlyArray<[string, GlidePosture]> = [['neutre', 0], ['piqué', 1], ['redressé', -1]];
const track = createTrack();
const mirror = getTrackEntry('chambre')!.create!({ variant: 'mirror' });
const L = track.length;
const FOOT = track.features.jumpT * L;
const rampOf = (t: TrackData): number => t.ramps.findIndex((r) => r.glide);
const wrap = (e: number): number => e - Math.round(e / (2 * Math.PI)) * 2 * Math.PI;

/** Clavier : tout ou rien vers l'axe de la piste, avec un seuil (joueur moyen). */
const keys = (k: Kart): number => {
  const e = wrap(Math.atan2(k.trackTangent.x, k.trackTangent.z) - k.yaw) + 0.05 * k.lateral;
  return e > 0.12 ? -1 : e < -0.12 ? 1 : 0;
};

interface Lap {
  time: number;
  crashes: number;
  rings: number;
  ts: number[];
  landU: number;
  /** Pièces en l'air ramassées (`CoinSystem` réel), rangs dans `track.airCoins`. */
  coins: number[];
}
/** Temps de −22 m avant le pied à +140 m, en suivant un latéral (poursuite) avec une posture. `hitAt` : choc en vol (s). */
function section(cc: Difficulty, lane: number, posture: GlidePosture, o: { hitAt?: number; crash?: boolean; mirrored?: boolean } = {}): Lap {
  const circuit = o.mirrored ? mirror : track;
  const flip = o.mirrored ? -1 : 1;
  const k = new Kart(circuit, { difficulty: cc });
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  track.spline.frameAt(FOOT - 22, p, t, r);
  p.x *= flip;
  t.x *= flip;
  k.reset(p, Math.atan2(t.x, t.z));
  k.velocity.copy(t).setY(0).multiplyScalar(k.vmax);
  const out: Lap = { time: 0, crashes: 0, rings: 0, ts: [circuit.project(p).t], landU: 0, coins: [] };
  const purse = new CoinSystem(circuit, [k]);
  const airStart = purse.layout.positions.length - (circuit.airCoins ?? []).length;
  let air = 0;
  let hit = false;
  while (out.time < 20 && k.trackT * L - FOOT < 140) {
    const u = k.trackT * L - FOOT;
    const la = Math.max(8, Math.hypot(k.velocity.x, k.velocity.z)) * 0.55;
    track.spline.frameAt(k.trackT * L + la, p, t, r);
    p.addScaledVector(r, u < -1 ? lane * 0.5 : lane); // décoller déjà à gauche
    p.x *= flip;
    const e = wrap(Math.atan2(p.x - k.position.x, p.z - k.position.z) - k.yaw);
    // Vol volontairement raté : plein droite dès l'ouverture, une seule fois
    const steer = o.crash && k.glideFlight && k.glideCrashCount === 0 ? 1 : Math.max(-1, Math.min(1, -3 * e));
    const was = k.glideFlight;
    k.step(T.FIXED_DT, { steer, throttle: 1, brake: k.gliding && posture < 0 ? 1 : 0, drift: k.gliding && posture > 0, trick: false, useItem: false });
    purse.update(T.FIXED_DT, [k]);
    out.time += T.FIXED_DT;
    if (k.glideFlight) air += T.FIXED_DT;
    if (o.hitAt !== undefined && !hit && air >= o.hitAt) {
      hit = true;
      k.applySpinout(1, 0.3);
    }
    if (was && !k.glideFlight) out.landU = k.trackT * L - FOOT;
    out.ts.push(k.trackT);
  }
  for (let i = airStart; i < purse.layout.positions.length; i++) if (purse.state[i] === COIN_NONE) out.coins.push(i - airStart);
  out.crashes = k.glideCrashCount;
  out.rings = k.airRingCount;
  return out;
}

describe('La Chambre — vol plané', () => {
  it('un seul tremplin de vol, atterrissage après le vide, 3 anneaux', () => {
    expect(track.ramps.filter((r) => r.glide)).toHaveLength(1);
    const g = track.ramps[rampOf(track)].glide!;
    expect(g.landingT * L).toBeGreaterThan(track.features.gap[1]);
    expect(track.airRings).toHaveLength(CHAMBRE_RINGS.length);
    expect(mirror.airRings).toHaveLength(CHAMBRE_RINGS.length);
    expect(mirror.ramps[rampOf(mirror)].glide).toEqual(g);
  });

  for (const [name, t] of [['normal', track], ['miroir', mirror]] as const)
    it(`${name} : 4 cylindrées × 3 postures × élan × latéral, joueur moyen au clavier : toujours posé sur le lit`, () => {
      const i = rampOf(t);
      const lines: string[] = [];
      for (const cc of CCS)
        for (const [pn, posture] of POSTURES) {
          const d: number[] = [];
          const tm: number[] = [];
          for (const entrySpeed of [0.75, 1, 1.35])
            for (const lateral of [-5, 0, 5]) {
              const r = simulateGlide(t, i, { difficulty: cc, entrySpeed, posture, lateral: name === 'miroir' ? -lateral : lateral, steer: keys });
              const id = `${cc} ${pn} ×${entrySpeed} lat ${lateral}`;
              expect(r.outcome, id).toBe('land');
              const s = r.landT * L - FOOT;
              expect(s, id).toBeGreaterThan(CHAMBRE_LANDING[0]);
              expect(s, id).toBeLessThan(CHAMBRE_LANDING[1]);
              if (posture !== 1) expect(r.time, id).toBeGreaterThan(2);
              expect(r.time, id).toBeLessThan(4);
              expect(r.apex, id).toBeLessThan(9);
              if (lateral === 0) {
                d.push(r.distance);
                tm.push(r.time);
              }
            }
          lines.push(`${cc} ${pn} : ${Math.min(...tm).toFixed(2)}–${Math.max(...tm).toFixed(2)} s, ${Math.min(...d).toFixed(0)}–${Math.max(...d).toFixed(0)} m`);
        }
      // eslint-disable-next-line no-console
      console.log(`[chambre vol] ${name}\n  ${lines.join('\n  ')}`);
    });

  it('braquage tardif (0,7 s après l’ouverture), à vitesse normale : posé, aux 4 cylindrées', () => {
    for (const cc of CCS) {
      const r = simulateGlide(track, rampOf(track), { difficulty: cc, steer: (k) => (k.glideTime > 0.7 ? keys(k) : 0) });
      expect(r.outcome, cc).toBe('land');
    }
  });

  it('chute dans le vide (élan trop faible, bord franchi au pas, choc) : replacé sur le bureau, avant le tremplin, face au vol', () => {
    for (const [name, t] of [['normal', track], ['miroir', mirror]] as const) {
      const flip = name === 'miroir' ? -1 : 1;
      for (const cc of CCS)
        for (const x of [-9, -2.2])
          for (const v of [1.5, 5, 9]) {
            const k = new Kart(t, { difficulty: cc });
            k.reset(new THREE.Vector3(flip * x, t.sampleGround(flip * x, FLY_Z)!.height, FLY_Z), (flip * Math.PI) / 2);
            k.velocity.set(flip * v, 0, 0);
            const id = `${name} ${cc} x ${x} à ${v} m/s`;
            let i = 0;
            // moteur coupé et freiné : le kart bascule dans le vide
            for (; i < 1200 && k.respawnCount === 0; i++) {
              k.velocity.x = k.grounded ? flip * v : k.velocity.x;
              k.step(T.FIXED_DT, { steer: 0, throttle: 0, brake: 0, drift: k.gliding, trick: false, useItem: false });
              if (k.grounded && flip * k.position.x > BED.x0) break;
            }
            expect(k.respawnCount, id).toBe(1);
            expect(flip * k.position.x, id).toBeCloseTo(FLY_RESPAWN_X, 0);
            for (let j = 0; j < T.RESPAWN_TIME / T.FIXED_DT + 5; j++) k.step(T.FIXED_DT, { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false });
            expect(k.position.y, id).toBeCloseTo(DESK_Y, 1);
            expect(flip * Math.sin(k.yaw), id).toBeGreaterThan(0.99);
          }
    }
  });

  it('ligne risquée (corde + piqué) : au moins 2 anneaux, gain net inférieur à celui du passage secret', () => {
    const rows: string[] = [];
    for (const cc of CCS) {
      const safe = section(cc, 0, 0);
      const risky = section(cc, -5.5, 1);
      rows.push(`${cc} sûre ${safe.time.toFixed(2)} s, risquée ${risky.time.toFixed(2)} s (${risky.rings} anneaux), gain ${(safe.time - risky.time).toFixed(2)} s`);
      expect(safe.crashes + risky.crashes, cc).toBe(0);
      expect(safe.rings, cc).toBe(0);
      expect(risky.rings, cc).toBeGreaterThanOrEqual(2);
      expect(safe.time - risky.time, cc).toBeGreaterThan(0.2);
      expect(safe.time - risky.time, cc).toBeLessThan(1);
    }
    // eslint-disable-next-line no-console
    console.log(`[chambre vol] lignes\n  ${rows.join('\n  ')}`);
  });

  for (const mirrored of [false, true])
    it(`pièces du vol réellement ramassées aux 4 cylindrées (${mirrored ? 'miroir' : 'normal'})`, () => {
      const n = CHAMBRE_COINS_SAFE.length;
      const circuit = mirrored ? mirror : track;
      expect(circuit.airCoins).toHaveLength(n + CHAMBRE_COINS_RISKY.length);
      const rows: string[] = [];
      for (const cc of CCS) {
        const safe = section(cc, 0, 0, { mirrored }).coins;
        const risky = section(cc, -5.5, 1, { mirrored }).coins;
        rows.push(`${cc} sûre ${safe.join('')} · risquée ${risky.join('')}`);
        expect(safe, cc).toEqual([0, 1, 2, 3]);
        expect(risky, cc).toEqual([4, 5, 6, 7, 8, 9]);
      }
      // eslint-disable-next-line no-console
      console.log(`[chambre vol] pièces ${mirrored ? 'miroir' : 'normal'}\n  ${rows.join('\n  ')}`);
    });

  it('raté (vol manqué ou choc en l’air) : plus lent que la ligne sûre, portes dans l’ordre', () => {
    const gates = track.checkpoints ?? [];
    for (const cc of CCS) {
      const safe = section(cc, 0, 0);
      const crash = section(cc, 0, 0, { crash: true });
      expect(crash.crashes, cc).toBe(1);
      expect(crash.time, cc).toBeGreaterThan(safe.time + 1.5);
      const runs = [safe, section(cc, -5.5, 1), section(cc, 0, -1)];
      for (const hitAt of [0.2, 0.8, 1.4]) {
        const h = section(cc, 0, 0, { hitAt });
        expect(h.time, `${cc} choc ${hitAt}`).toBeGreaterThan(safe.time);
        runs.push(h);
      }
      for (const r of runs) {
        const g = replayGates(gates, r.ts, T.CHECKPOINT_MAX_STEP_T);
        expect(g.expected).toBeGreaterThanOrEqual(2);
        expect(g.passed).toBe(g.expected);
        for (let i = 1; i < r.ts.length; i++) expect((r.ts[i] - r.ts[i - 1]) * L).toBeLessThan(T.GLIDE_MAX_STEP_DIST);
      }
    }
  });

  it('réception dégagée : ni boîte, ni pad, ni pilier entre le poser le plus court et le plus long', () => {
    const inZone = (p: THREE.Vector3, r: number): boolean => {
      const pr = track.project(p);
      const u = pr.t * L - FOOT;
      return Math.abs(pr.lateral) < track.wallHalfWidth + r && u > CHAMBRE_LANDING[0] - 8 - r && u < CHAMBRE_LANDING[1] + r;
    };
    for (const b of track.itemBoxes ?? []) expect(inZone(b, 1)).toBe(false);
    for (const b of track.boostPads) expect(b.s0 + b.length > FOOT + CHAMBRE_LANDING[0] - 8 && b.s0 < FOOT + CHAMBRE_LANDING[1]).toBe(false);
    for (const o of track.movingObstacles) expect(inZone(o.position, o.radius)).toBe(false);
  });

  it('vide entre les meubles, bords nets, aucun décor bas dans le couloir de vol', () => {
    for (const x of [DESK.x1 + 0.5, 18, BED.x0 - 0.5]) for (const z of [FLY_Z - 9, FLY_Z, FLY_Z + 9]) expect(track.sampleGround(x, z)).toBeNull();
    expect(track.sampleGround(DESK.x1 - 0.5, FLY_Z)?.height).toBeCloseTo(DESK_Y, 1);
    expect(track.sampleGround(BED.x0 + 0.5, FLY_Z)?.height).toBeCloseTo(BED_Y, 1);
    // Rien entre 0,8 m et 11 m au-dessus de la ligne, du bord du bureau à la fin de la réception
    const ray = new THREE.Raycaster();
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    track.root.updateMatrixWorld(true);
    const meshes = track.decor.children.filter((o) => (o as THREE.Mesh).isMesh);
    expect(meshes.length).toBeGreaterThan(0);
    for (let u = 2; u < CHAMBRE_LANDING[1]; u += 6)
      for (const lat of [-10, -5, 0, 5, 10]) {
        track.spline.frameAt(FOOT + u, p, t, r);
        const y = Math.max(p.y, BED_Y);
        ray.set(p.clone().addScaledVector(r, lat).setY(y + 11), new THREE.Vector3(0, -1, 0));
        ray.far = 10.2;
        expect(ray.intersectObjects(meshes, false).length, `u ${u} lat ${lat}`).toBe(0);
      }
  }, 30_000);
});
