/** Vol plané « Parachute doré » (DESIGN §15) sur circuits synthétiques. */
import { AWAITING_LOOK } from './helpers/awaitingLook';
import { describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three';
import { Kart } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';
import { glidePosture, predictGlide } from '../../src/physics/glide';
import { simulateGlide } from '../../src/physics/glideSim';
import { resolveKartCollisions, resolveObstacleCollisions } from '../../src/physics/collisions';
import { glideStick, Input } from '../../src/core/Input';
import { GlideWatcher } from '../../src/core/glideEvents';
import { RaceManager } from '../../src/core/RaceManager';
import type { Difficulty, GlideEvent, KartInput, TrackData } from '../../src/core/types';
import { createFlatTrack } from '../../src/track/flatTrack';
import { mirrorTrack } from '../../src/track/variants/mirror';
import { CANOPY_IDS, canopyGeometry } from '../../src/render/characters/canopies';
import { CHARACTERS } from '../../src/data/characters';
import { FLAG_GLIDE, packFlags } from '../../src/ghost/GhostData';
import { createSnapshot, decodeSnapshot, encodeSnapshot, F_GLIDE } from '../../src/net/protocol';
import { gi, glideTrack, GT_LENGTH, GT_LIP_Z, GT_RAMP_Z, type GlideTrackOptions } from './helpers/glideTrack';

const DT = T.FIXED_DT;
const LAND = 220;
const opts = (o: GlideTrackOptions = {}): GlideTrackOptions => ({ launchUp: T.GLIDE_LAUNCH_UP, glide: { landingZ: LAND }, ...o });

/** Kart lancé juste avant le tremplin, arrêté au premier pas de vol. */
function launch(o: GlideTrackOptions = {}, difficulty: Difficulty = '150cc', x = 0): Kart {
  const k = new Kart(glideTrack(opts(o)), { difficulty });
  k.reset(new Vector3(x, 0, GT_RAMP_Z - 5), 0);
  k.velocity.set(0, 0, k.vmax);
  until(k, () => k.airborne);
  return k;
}
function until(k: Kart, stop: () => boolean, inp: KartInput | (() => KartInput) = gi(), max = 1200): number {
  for (let i = 1; i <= max; i++) {
    k.step(DT, typeof inp === 'function' ? inp() : inp);
    if (stop()) return i * DT;
  }
  throw new Error('condition jamais atteinte');
}
const landed = (k: Kart) => (): boolean => !k.glideFlight;

describe('vol plané — ouverture', () => {
  it('s’ouvre seul après 0,5 s', () => {
    const k = launch();
    expect(k.glideFlight).toBe(true);
    expect(k.gliding).toBe(false);
    expect(until(k, () => k.gliding)).toBeCloseTo(T.GLIDE_OPEN_DELAY, 1);
    expect(k.glideOpenCount).toBe(1);
  });

  it('une figure se termine avant l’ouverture ; une seule figure, aucune ensuite', () => {
    const k = launch();
    until(k, () => k.airTime >= 0.4);
    k.step(DT, gi({ trick: true, trickDir: 'backflip' }));
    expect(k.trickActive).toBe(true);
    let i = 0;
    const open = until(k, () => k.gliding, () => gi({ trick: i++ % 6 < 3 }));
    expect(0.4 + open).toBeGreaterThan(0.4 + T.TRICK_DURATION - 0.02);
    expect(k.trickCount).toBe(1);
    until(k, landed(k), () => gi({ trick: i++ % 6 < 3 }));
    expect(k.trickStartCount).toBe(1);
    expect(k.trickFailCount).toBe(0);
  });

  it('tremplin ordinaire, ou pris à l’envers : pas de parachute', () => {
    const k = new Kart(glideTrack({ launchUp: 16 }));
    k.reset(new Vector3(0, 0, GT_RAMP_Z - 5), 0);
    k.velocity.set(0, 0, 28);
    until(k, () => k.airborne);
    until(k, () => k.grounded);
    expect(k.glideOpenCount).toBe(0);
    const b = new Kart(glideTrack(opts()));
    b.reset(new Vector3(0, 0, GT_LIP_Z + 5), Math.PI);
    b.velocity.set(0, 0, -28);
    for (let i = 0; i < 240; i++) b.step(DT, gi());
    expect(b.glideOpenCount).toBe(0);
  });

  it('drift pressé sur le tremplin : l’envol a lieu quand même', () => {
    for (const z of [GT_RAMP_Z - 7, GT_RAMP_Z - 3, GT_RAMP_Z + 1, GT_LIP_Z - 0.5]) {
      const k = new Kart(glideTrack(opts({ gap: [GT_LIP_Z + 2, 200] })));
      k.reset(new Vector3(0, 0, GT_RAMP_Z - 12), 0);
      k.velocity.set(0, 0, 28);
      until(k, () => k.gliding, () => gi({ drift: k.position.z > z }));
      expect(k.glideOpenCount, `appui à z=${z}`).toBe(1);
    }
  });
});

describe('vol plané — postures', () => {
  it('drift + frein, seuil de frein, réarmement', () => {
    expect(glidePosture(true, 0, true)).toBe(1);
    expect(glidePosture(true, 0, false)).toBe(0);
    expect(glidePosture(false, 1, true)).toBe(-1);
    expect(glidePosture(true, 1, true)).toBe(0);
    expect(glidePosture(false, 0.1, true)).toBe(0);
  });

  it('le drift tenu depuis la figure ne fait pas piquer ; un nouvel appui, si', () => {
    const k = launch();
    until(k, () => k.gliding, gi({ drift: true }));
    for (let i = 0; i < 40; i++) k.step(DT, gi({ drift: true }));
    expect(k.glidePosture).toBe(0);
    k.step(DT, gi());
    k.step(DT, gi({ drift: true }));
    expect(k.glidePosture).toBe(1);
  });

  it('durée et portée : piqué < neutre < redressé, 2 à 4,6 s, prédiction fidèle', () => {
    for (const d of ['50cc', '100cc', '150cc', 'elysee'] as Difficulty[]) {
      const [dive, flat, pull] = ([1, 0, -1] as const).map((posture) => simulateGlide(glideTrack(opts()), 0, { difficulty: d, posture }));
      for (const r of [dive, flat, pull]) expect(r.outcome).toBe('land');
      expect(dive.distance).toBeLessThan(flat.distance * 0.75);
      expect(pull.distance).toBeGreaterThan(flat.distance + 5);
      expect(dive.landSpeed).toBeGreaterThan(flat.landSpeed);
      expect(pull.time).toBeGreaterThan(flat.time);
      expect(flat.time).toBeGreaterThan(2);
      expect(flat.time).toBeLessThan(4);
      expect(pull.time).toBeLessThan(T.GLIDE_OPEN_DELAY + T.GLIDE_MAX_TIME + 0.7);
      const vmax = new Kart(glideTrack(), { difficulty: d }).vmax;
      for (const [posture, r] of [[1, dive], [0, flat], [-1, pull]] as const) {
        const p = predictGlide({ height: 1.8, vmax, posture });
        expect(Math.abs(p.distance - r.distance), `${d} posture ${posture}`).toBeLessThan(2);
        expect(Math.abs(p.time - r.time)).toBeLessThan(0.1);
      }
    }
  });

  it('gauche / droite dirige la trajectoire', () => {
    const go = (steer: number): Kart => {
      const k = launch({ wallHalfWidth: 200 });
      until(k, landed(k), gi({ steer }));
      return k;
    };
    expect(go(0.4).position.x).toBeLessThan(-5); // droite du pilote = −X
    expect(go(-0.4).position.x).toBeGreaterThan(5);
  });

  it('stick : franc et vertical seulement', () => {
    expect(glideStick(0, -1)).toBe(1);
    expect(glideStick(0.2, 0.9)).toBe(-1);
    expect(glideStick(1, -0.7)).toBe(0);
    expect(glideStick(0, 0.4)).toBe(0);
  });
});

describe('vol plané — plafonds', () => {
  it('durée max du tremplin, puis chute', () => {
    const k = launch({ glide: { landingZ: LAND, maxTime: 1 } });
    until(k, () => k.gliding);
    until(k, () => !k.gliding);
    expect(k.glideTime).toBeCloseTo(1, 1);
    expect(k.lastGlideClose).toBe('timeout');
    expect(k.glideClosed).toBe(true);
    until(k, landed(k));
    expect(k.respawnTime).toBe(0);
  });

  it('un maxTime plus long que le plafond est ignoré', () => {
    const k = launch({ glide: { landingZ: 400, maxTime: 60 }, step: { z: GT_LIP_Z + 1, height: -200 } });
    until(k, () => k.gliding);
    until(k, () => !k.gliding);
    expect(k.glideTime).toBeCloseTo(T.GLIDE_MAX_TIME, 1);
  });

  it('se referme au-delà de l’atterrissage prévu', () => {
    const k = launch({ glide: { landingZ: GT_LIP_Z + 5 }, step: { z: GT_LIP_Z + 1, height: -200 } });
    until(k, () => k.gliding);
    until(k, () => !k.gliding);
    expect(k.lastGlideClose).toBe('overshoot');
    expect(k.position.z).toBeLessThan(GT_LIP_Z + 5 + T.GLIDE_OVERSHOOT_MAX + 1);
  });
});

describe('vol plané — atterrissage', () => {
  it('aligné : boost ; de travers : rien', () => {
    const k = launch();
    until(k, landed(k));
    expect(k.lastGlideAligned).toBe(true);
    expect(k.boostTime).toBeGreaterThan(T.GLIDE_LAND_BOOST_DURATION - 0.05);
    const c = launch({ wallHalfWidth: 200 });
    until(c, landed(c), () => gi({ steer: c.position.y < 5 ? 1 : 0 }));
    expect(c.lastGlideAligned).toBe(false);
    expect(c.boostTime).toBe(0);
  });

  it('figure + atterrissage aligné : le meilleur boost, jamais la somme ; de travers, celui de la figure reste', () => {
    const run = (steer: number): Kart => {
      const k = launch({ wallHalfWidth: 200 });
      k.step(DT, gi({ trick: true }));
      until(k, landed(k), () => gi({ steer: k.gliding && k.position.y < 5 ? steer : 0 }));
      return k;
    };
    const best = Math.max(T.LANDING_BOOST_BASE, T.GLIDE_LAND_BOOST_DURATION);
    expect(run(0).boostTime).toBeLessThanOrEqual(best);
    expect(run(0).boostTime).toBeGreaterThan(best - 0.05);
    const c = run(1);
    expect(c.lastGlideAligned).toBe(false);
    expect(c.boostTime).toBeGreaterThan(0);
    expect(c.boostTime).toBeLessThanOrEqual(T.LANDING_BOOST_BASE);
  });
});

describe('vol plané — chocs', () => {
  it('culbute et tête-à-queue ferment le parachute ; le kart retombe et repart', () => {
    for (const hit of [(k: Kart) => k.applySpinout(1, 0.5), (k: Kart) => k.applySlip(0.8, 0.8)]) {
      const k = launch();
      until(k, () => k.gliding);
      hit(k);
      expect(k.gliding).toBe(false);
      expect(k.lastGlideClose).toBe('hit');
      expect(until(k, landed(k))).toBeLessThan(1.6);
      expect(k.glideOpenCount).toBe(1);
      expect(k.lastGlideAligned).toBe(false);
      for (let i = 0; i < 360; i++) k.step(DT, gi());
      expect(k.speed).toBeGreaterThan(15);
    }
  });

  it('choc avant l’ouverture : pas d’ouverture', () => {
    const k = launch();
    k.applySpinout(0.3, 1);
    until(k, landed(k));
    expect(k.glideOpenCount).toBe(0);
  });

  it('un ralentissement global ralentit sans fermer', () => {
    const k = launch();
    until(k, () => k.gliding);
    k.applySlow(3, 0.6);
    for (let i = 0; i < 120; i++) k.step(DT, gi());
    expect(k.gliding).toBe(true);
    expect(k.speed).toBeLessThan(k.vmax * 0.75);
  });

  it('passe au-dessus des karts et des obstacles', () => {
    const k = launch();
    until(k, () => k.gliding);
    const below = new Kart(k.track);
    below.position.set(k.position.x, 0, k.position.z);
    expect(resolveKartCollisions([k, below])).toBe(0);
    const o = { position: new Vector3(k.position.x, k.position.y - 2, k.position.z), radius: 2, velocity: new Vector3() };
    expect(resolveObstacleCollisions([k], [o] as unknown as NonNullable<TrackData['movingObstacles']>)).toBe(0);
  });
});

describe('vol plané — replacement', () => {
  it('chute dans le vide : reposé avant le tremplin, face à la piste', () => {
    const k = launch({ gap: [GT_LIP_Z + 2, 400] });
    until(k, () => k.respawnTime > 0, gi({ brake: 0 }));
    expect(k.glideCrashCount).toBe(1);
    expect(k.position.z).toBeCloseTo(GT_RAMP_Z - T.GLIDE_RESPAWN_BACK, 3);
    expect(k.glideFlight).toBe(false);
    until(k, () => k.gliding, gi(), 1200);
    expect(k.glideOpenCount).toBe(2);
  });

  it('arrivée plus basse que le départ : le vol continue jusqu’en bas', () => {
    const k = launch({ gap: [GT_LIP_Z + 2, 215], step: { z: 215, height: -14 }, glide: { landingZ: 218 } });
    until(k, landed(k), () => gi({ drift: k.gliding && k.position.z > 215 }));
    // la ligne centrale du circuit d'essai est à y = 0 : plancher de chute à −GLIDE_FALL_DEPTH dans le vide seulement
    expect(k.respawnTime).toBe(0);
    expect(k.position.y).toBeCloseTo(-14, 1);
  });

  it('mur pris de face, face d’un palier, touche R en vol : jamais de gain', () => {
    const wall = launch({ wallHalfWidth: 12 });
    until(wall, () => !wall.glideFlight, gi({ steer: 1 }));
    expect(wall.glideCrashCount).toBe(1);
    expect(wall.position.z).toBeLessThan(GT_RAMP_Z);
    const step = launch({ step: { z: 185, height: 30 } });
    until(step, landed(step));
    expect(step.glideCrashCount).toBe(1);
    expect(step.position.z).toBeLessThan(GT_RAMP_Z);
    const r = launch();
    until(r, () => r.gliding && r.glideTime > 1);
    r.resetToTrack();
    expect(r.position.z).toBeLessThan(GT_RAMP_Z);
    expect(r.gliding).toBe(false);
  });

  it('couloir de vol plus large que la piste : se poser hors des murs = replacement', () => {
    const t = glideTrack(opts({ wallHalfWidth: 10 }));
    (t.ramps[0].glide as { halfWidth?: number }).halfWidth = 40;
    const out = simulateGlide(t, 0, { steer: (k) => (k.glideTime < 0.8 ? 0.8 : 0) });
    expect(out.outcome).toBe('crash');
    const back = simulateGlide(t, 0, { steer: (k) => (k.glideTime < 0.5 ? 0.3 : Math.max(-1, Math.min(1, 2.5 * k.yaw - 0.12 * k.lateral))) });
    expect(back.outcome).toBe('land');
    expect(Math.abs(back.lateral)).toBeLessThan(10);
  });
});

describe('vol plané — état, anneaux, événements', () => {
  it('setState(getState()) en plein vol : même suite, au bit près', () => {
    const a = launch({ wallHalfWidth: 200 });
    a.step(DT, gi({ trick: true }));
    until(a, () => a.gliding && a.glideTime > 0.3, gi({ steer: 0.3 }));
    const s = JSON.parse(JSON.stringify(a.getState())) as ReturnType<Kart['getState']>;
    const b = new Kart(a.track, { difficulty: '150cc' });
    b.setState(s);
    for (let i = 0; i < 500; i++) {
      const inp = gi({ steer: Math.sin(i / 30), drift: i % 90 > 50, brake: i % 70 > 60 ? 1 : 0 });
      a.step(DT, inp);
      b.step(DT, inp);
    }
    expect(b.getState()).toEqual(a.getState());
    expect(a.glideLandCount).toBe(1);
  });

  it('anneau : un boost par vol, dans le bon sens, rien hors du rayon', () => {
    const t = glideTrack(opts());
    const z = 190;
    const probe = new Kart(t);
    probe.reset(new Vector3(0, 0, GT_RAMP_Z - 5), 0);
    probe.velocity.set(0, 0, 28);
    until(probe, () => probe.position.z >= z);
    const y = probe.position.y + T.GLIDE_RING_KART_Y;
    t.airRings = [
      { position: new Vector3(0, y, z), forward: new Vector3(0, 0, 1), radius: T.GLIDE_RING_RADIUS },
      { position: new Vector3(8, y, z), forward: new Vector3(0, 0, 1), radius: T.GLIDE_RING_RADIUS },
      { position: new Vector3(0, y, z), forward: new Vector3(0, 0, -1), radius: T.GLIDE_RING_RADIUS },
    ];
    const r = simulateGlide(t, 0);
    expect(r.rings).toBe(1);
    expect(r.distance).toBeGreaterThan(simulateGlide(glideTrack(opts()), 0).distance);
  });

  it('événements : open, close, land une fois chacun', () => {
    const k = launch();
    const w = new GlideWatcher();
    const seen: string[] = [];
    w.on((e: GlideEvent) => seen.push(`${e.type}:${e.reason}:${e.aligned}:${e.local}`));
    w.bind([k]);
    until(k, landed(k), () => (w.update([k], 1), gi()));
    w.update([k], 1);
    w.update([k], 1);
    expect(seen.map((s) => s.split(':')[0])).toEqual(['open', 'close', 'land']);
    expect(seen[2]).toBe('land:land:true:true');
  });
});

describe('vol plané — course, miroir, réseau, fantôme, rendu', () => {
  /** Circuit plat réel, tremplin transformé en mémoire. */
  function flat(): TrackData {
    const t = createFlatTrack();
    const r = t.ramps[0];
    r.launchUp = T.GLIDE_LAUNCH_UP;
    r.glide = { landingT: (t.project(r.position).t + 60 / t.length) % 1 };
    return t;
  }

  it('portes dans l’ordre pendant le vol, et après un vol raté', () => {
    const t = flat();
    const race = new RaceManager(new Scene(), t, { playerCharacterId: 'philippe', difficulty: '150cc', bots: 0, skipCountdown: true });
    const k = race.karts[0];
    const r = race.racers[0];
    const steer = (): number => {
      const g = k.trackTangent;
      let e = Math.atan2(g.x, g.z) - k.yaw;
      e -= Math.round(e / (2 * Math.PI)) * 2 * Math.PI;
      return Math.max(-1, Math.min(1, -2.5 * e - 0.08 * k.lateral));
    };
    const n = race.gates.length;
    let prev = r.nextCheckpoint;
    let failed = false;
    let atCrash = 0;
    for (let i = 0; i < 120 * 60 && r.lap < 2; i++) {
      race.step(DT, gi({ steer: steer() }));
      if (r.nextCheckpoint !== prev) {
        expect(r.nextCheckpoint).toBe((prev + 1) % n);
        prev = r.nextCheckpoint;
      }
      if (!failed && k.glideTime > 1) {
        failed = true;
        atCrash = r.nextCheckpoint;
        k.resetToTrack();
        expect(k.trackT).toBeLessThan(t.project(t.ramps[0].position).t);
      }
    }
    expect(failed).toBe(true);
    expect(atCrash).toBeGreaterThanOrEqual(0);
    expect(k.glideOpenCount).toBeGreaterThanOrEqual(2);
    expect(r.lap).toBe(2);
  });

  it('miroir : tremplin, anneaux et vol symétriques', () => {
    const t = flat();
    const rp = t.ramps[0];
    t.airRings = [{ position: rp.position.clone().addScaledVector(rp.forward, 40).add(new Vector3(0, 8, 0)), forward: rp.forward.clone(), radius: 3 }];
    const m = mirrorTrack(t);
    expect(m.ramps[0].glide).toEqual(rp.glide);
    expect(m.airRings?.[0].position.x).toBeCloseTo(-t.airRings[0].position.x, 9);
    const a = simulateGlide(t, 0);
    const b = simulateGlide(m, 0);
    expect(a.outcome).toBe('land');
    expect(b.distance).toBeCloseTo(a.distance, 3);
    expect(b.lateral).toBeCloseTo(-a.lateral, 3);
  });

  it('snapshot : état de vol dans les octets réservés', () => {
    const s = createSnapshot(1);
    s.kartCount = 1;
    Object.assign(s.karts[0], { flags: F_GLIDE, glideTime: 1.24, glidePitch: -0.5, glideRamp: 2 });
    const buf = new ArrayBuffer(512);
    const len = encodeSnapshot(buf, s, 0, 0, 0);
    const o = createSnapshot(1);
    expect(decodeSnapshot(buf.slice(0, len), o, 0, 0, 0)).toBe(true);
    expect(o.karts[0].glideTime).toBeCloseTo(1.24, 2);
    expect(o.karts[0].glidePitch).toBeCloseTo(-0.5, 2);
    expect(o.karts[0].glideRamp).toBe(2);
    expect(o.karts[0].flags & F_GLIDE).toBe(F_GLIDE);
  });

  it('kart distant : ouverture, fermeture et atterrissage comptés une fois', () => {
    const k = new Kart(glideTrack(opts()));
    k.position.set(0, 6, 180);
    k.grounded = false;
    k.syncGlide(true, false, false, 0, 0, 0);
    for (let i = 0; i < 3; i++) k.syncGlide(true, true, false, 0.5 + i * 0.1, 1, 0);
    expect([k.glideOpenCount, k.gliding, k.glidePitch]).toEqual([1, true, 1]);
    k.grounded = true;
    for (let i = 0; i < 3; i++) k.syncGlide(false, false, false, 0, 0, -1);
    expect([k.gliding, k.glideCloseCount, k.glideLandCount]).toEqual([false, 1, 1]);
  });

  it('fantôme : bit 7, absent des anciens', () => {
    const k = launch();
    expect(packFlags(k) & FLAG_GLIDE).toBe(0);
    until(k, () => k.gliding);
    expect(packFlags(k) & FLAG_GLIDE).toBe(FLAG_GLIDE);
  });

  it('un parachute par pilote, une géométrie fusionnée légère', () => {
    expect([...CANOPY_IDS].sort()).toEqual(CHARACTERS.filter((c) => !c.custom && !AWAITING_LOOK.includes(c.id)).map((c) => c.id).sort());
    for (const c of CHARACTERS) {
      const g = canopyGeometry(c);
      expect(canopyGeometry(c)).toBe(g);
      const tris = g.getAttribute('position').count / 3;
      expect(tris, c.id).toBeLessThan(1400);
      const p = g.getAttribute('position').array;
      expect(Array.from(p).every(Number.isFinite), c.id).toBe(true);
    }
  });
});

void GT_LENGTH;

describe('vol plané — commandes', () => {
  class FakeWindow {
    private readonly ls = new Map<string, ((e: unknown) => void)[]>();
    addEventListener(t: string, fn: (e: unknown) => void): void {
      this.ls.set(t, [...(this.ls.get(t) ?? []), fn]);
    }
    fire(t: string, code: string): void {
      for (const fn of this.ls.get(t) ?? []) fn({ code, repeat: false, preventDefault: () => undefined });
    }
  }

  it('parachute ouvert : drift, directions et gestes ne lancent plus de figure ; drift et frein passent', () => {
    const w = new FakeWindow();
    const input = new Input(w as unknown as Window);
    input.setAirborne(true);
    w.fire('keydown', 'Space');
    expect(input.poll().trick).toBe(true);
    w.fire('keyup', 'Space');
    input.setGliding(true);
    expect(input.poll().trick).toBe(false);
    w.fire('keydown', 'Space');
    w.fire('keydown', 'KeyA');
    w.fire('keydown', 'KeyS');
    input.pushTrick('spin');
    const o = input.poll();
    expect([o.trick, o.drift, o.brake]).toEqual([false, true, 1]);
  });

  it('manette : stick avant = piquer, arrière = se redresser, sans figure, et rien au sol', () => {
    const w = new FakeWindow();
    const input = new Input(w as unknown as Window);
    const pad = { index: 0, connected: true, id: 'pad', mapping: 'standard', axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    const old = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { getGamepads: () => [pad] } });
    try {
      input.poll();
      pad.axes = [0, -1];
      expect(input.poll().drift).toBe(false);
      pad.axes = [0, 0];
      input.setAirborne(true);
      input.setGliding(true);
      input.poll();
      pad.axes = [0, -1];
      let o = input.poll();
      expect([o.trick, o.drift, o.brake]).toEqual([false, true, 0]);
      pad.axes = [0, 1];
      o = input.poll();
      expect([o.trick, o.drift, o.brake]).toEqual([false, false, 1]);
      pad.axes = [1, -0.5];
      o = input.poll();
      expect([o.drift, o.brake]).toEqual([false, 0]);
    } finally {
      if (old) Object.defineProperty(globalThis, 'navigator', old);
    }
  });
});
