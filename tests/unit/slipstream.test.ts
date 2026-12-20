import { describe, expect, it } from 'vitest';
import { CatmullRomCurve3, Group, Vector3 } from 'three';
import type { GroundHit, KartInput, TrackData, TrackProjection } from '../../src/core/types';
import { Kart } from '../../src/physics/Kart';
import { resolveKartCollisions } from '../../src/physics/collisions';
import { inSlipstreamOf, updateSlipstream, type SlipstreamKart } from '../../src/physics/slipstream';
import * as T from '../../src/physics/tuning';

const DT = T.FIXED_DT;
const LEN = 4000;

/** Kart factice : avance selon (sin yaw, cos yaw) ; trackT = z / LEN (piste droite le long de +Z). */
function mock(x: number, z: number, opts: Partial<{ yaw: number; speed: number; grounded: boolean; trackT: number }> = {}): SlipstreamKart & {
  boosts: number[][];
} {
  const boosts: number[][] = [];
  return {
    position: { x, z },
    yaw: opts.yaw ?? 0,
    speed: opts.speed ?? 25,
    vmax: 28,
    grounded: opts.grounded ?? true,
    respawnTime: 0,
    trackT: opts.trackT ?? (((z % LEN) + LEN) % LEN) / LEN,
    slipstreamCharge: 0,
    slipstreamActive: false,
    slipstreamCooldown: 0,
    slipstreamBoostCount: 0,
    boosts,
    applyBoost(d: number, m: number) {
      boosts.push([d, m]);
    },
  };
}

function steps(karts: SlipstreamKart[], seconds: number): void {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) updateSlipstream(karts, DT, LEN);
}

describe('Aspiration (A11) — conditions', () => {
  const leader = mock(0, 100);

  it('distance : ≤ 14 m derrière oui, au-delà non', () => {
    expect(inSlipstreamOf(mock(0, 100 - 13.9), leader, LEN)).toBe(true);
    expect(inSlipstreamOf(mock(0, 100 - 14.2), leader, LEN)).toBe(false);
  });

  it('cône ±12° autour de l’axe arrière', () => {
    const d = 10;
    const ok = (11 * Math.PI) / 180;
    const ko = (13 * Math.PI) / 180;
    expect(inSlipstreamOf(mock(d * Math.sin(ok), 100 - d * Math.cos(ok)), leader, LEN)).toBe(true);
    expect(inSlipstreamOf(mock(-d * Math.sin(ok), 100 - d * Math.cos(ok)), leader, LEN)).toBe(true);
    expect(inSlipstreamOf(mock(d * Math.sin(ko), 100 - d * Math.cos(ko)), leader, LEN)).toBe(false);
    // devant le kart de tête : non
    expect(inSlipstreamOf(mock(0, 105), leader, LEN)).toBe(false);
    // le cône suit le cap du kart de tête
    const turned = mock(0, 100, { yaw: Math.PI / 2 }); // avance vers +X
    expect(inSlipstreamOf(mock(-8, 100, { yaw: Math.PI / 2, trackT: 100 / LEN }), turned, LEN)).toBe(false); // trackT égal ⇒ pas devant sur la piste
    expect(inSlipstreamOf(mock(-8, 100 - 0.01), turned, 0)).toBe(true); // sans test de piste
    expect(inSlipstreamOf(mock(0, 92), turned, 0)).toBe(false);
  });

  it('vitesse ≥ 50 % de vmax requise', () => {
    expect(inSlipstreamOf(mock(0, 92, { speed: 13 }), leader, LEN)).toBe(false);
    expect(inSlipstreamOf(mock(0, 92, { speed: 14.5 }), leader, LEN)).toBe(true);
  });

  it('pas d’aspiration en l’air (suiveur ou kart de tête)', () => {
    expect(inSlipstreamOf(mock(0, 92, { grounded: false }), leader, LEN)).toBe(false);
    expect(inSlipstreamOf(mock(0, 92), mock(0, 100, { grounded: false }), LEN)).toBe(false);
  });

  it('pas d’aspiration derrière un mur (autre branche d’une épingle : écart curviligne incohérent)', () => {
    // Géométriquement 8 m derrière, mais 150 m plus loin sur la piste (de l'autre côté du mur).
    expect(inSlipstreamOf(mock(0, 92, { trackT: (100 - 150) / LEN + 1 }), leader, LEN)).toBe(false);
    // Ou « devant » sur la piste (le kart de tête vient d'être dépassé en abscisse curviligne).
    expect(inSlipstreamOf(mock(0, 92, { trackT: 101 / LEN }), leader, LEN)).toBe(false);
    // Passage de la ligne : trackT 0.999 → 0.001 reste cohérent.
    const a = mock(0, 4, { trackT: 4 / LEN });
    expect(inSlipstreamOf(mock(0, -4, { trackT: 1 - 4 / LEN }), a, LEN)).toBe(true);
  });
});

describe('Aspiration (A11) — jauge', () => {
  it('se remplit en 1.5 s puis mini-boost 0.8 s ×1.15 et cooldown 2 s', () => {
    const lead = mock(0, 100);
    const f = mock(0, 92);
    steps([lead, f], 1.4);
    expect(f.slipstreamActive).toBe(true);
    expect(f.slipstreamCharge).toBeCloseTo(1.4 / 1.5, 2);
    expect(f.boosts.length).toBe(0);
    steps([lead, f], 0.11);
    expect(f.boosts).toEqual([[T.SLIPSTREAM_BOOST_DURATION, T.SLIPSTREAM_BOOST_MULT]]);
    expect(T.SLIPSTREAM_BOOST_DURATION).toBe(0.8);
    expect(T.SLIPSTREAM_BOOST_MULT).toBe(1.15);
    expect(f.slipstreamBoostCount).toBe(1);
    expect(f.slipstreamCharge).toBe(0);
    // cooldown : rien ne se recharge pendant 2 s
    steps([lead, f], 1.9);
    expect(f.slipstreamActive).toBe(false);
    expect(f.slipstreamCharge).toBe(0);
    steps([lead, f], 0.2);
    expect(f.slipstreamActive).toBe(true);
    expect(f.slipstreamCharge).toBeGreaterThan(0);
    // le kart de tête, lui, n'aspire rien
    expect(lead.slipstreamCharge).toBe(0);
  });

  it('se vide en 0.5 s quand les conditions cessent', () => {
    const lead = mock(0, 100);
    const f = mock(0, 92);
    steps([lead, f], 1.2); // 80 %
    f.position.x = 5; // sort du cône
    steps([lead, f], 0.2);
    expect(f.slipstreamActive).toBe(false);
    expect(f.slipstreamCharge).toBeCloseTo(0.8 - 0.2 / 0.5, 2);
    steps([lead, f], 0.25);
    expect(f.slipstreamCharge).toBe(0);
    expect(f.boosts.length).toBe(0);
  });
});

// ───────────── Test de course : vrais karts en ligne droite ─────────────

function straightTrack(): TrackData {
  const hit: GroundHit = { height: 0, normal: new Vector3(0, 1, 0), surface: 'road' };
  const proj: TrackProjection = { t: 0, point: new Vector3(), tangent: new Vector3(0, 0, 1), lateral: 0 };
  return {
    name: 'straight-test',
    root: new Group(),
    centerline: new CatmullRomCurve3([new Vector3(0, 0, 0), new Vector3(0, 0, 10), new Vector3(0, 0, 20)]),
    roadHalfWidth: 8,
    wallHalfWidth: 10,
    length: LEN,
    spawn: { position: new Vector3(0, 0, 0), forward: new Vector3(0, 0, 1) },
    ramps: [],
    sampleGround() {
      return hit;
    },
    project(p: Vector3) {
      proj.point.set(0, 0, p.z);
      proj.lateral = -p.x;
      proj.t = (((p.z % LEN) + LEN) % LEN) / LEN;
      return proj;
    },
  };
}

function inp(steer = 0): KartInput {
  return { steer, throttle: 1, brake: 0, drift: false, trick: false, useItem: false };
}

/** Course en ligne droite, karts identiques : `follower` part `gap` m derrière, à la même vitesse (vmax). */
function duel(gap: number, slipstream: boolean): { lead: Kart; follower: Kart; passedAt: number } {
  const track = straightTrack();
  const lead = new Kart(track);
  const follower = new Kart(track);
  lead.reset(new Vector3(0, 0, 50 + gap), 0);
  follower.reset(new Vector3(0, 0, 50), 0);
  const v = lead.vmax;
  lead.velocity.set(0, 0, v);
  follower.velocity.set(0, 0, v);
  lead.speed = follower.speed = v;
  const karts = [lead, follower];
  const li = inp();
  const fi = inp();
  let passedAt = -1;
  const n = Math.round(20 / DT);
  for (let i = 0; i < n; i++) {
    // Pilote du suiveur : reste dans l'axe du kart de tête (aspiration), déboîte à 2.4 m pour éviter le contact.
    const dz = lead.position.z - follower.position.z;
    const targetX = dz < 2.4 ? 2.6 : lead.position.x;
    // steer > 0 ⇒ vers la droite du pilote (−X quand on regarde +Z)
    fi.steer = Math.max(-1, Math.min(1, -(targetX - follower.position.x) * 0.6 + follower.velocity.x * 0.15));
    lead.step(DT, li);
    follower.step(DT, fi);
    resolveKartCollisions(karts);
    if (slipstream) updateSlipstream(karts, DT, track.length);
    if (passedAt < 0 && follower.position.z > lead.position.z + 1) passedAt = i * DT;
  }
  return { lead, follower, passedAt };
}

describe('Aspiration (A11) — course', () => {
  it('un kart derrière un autre en ligne droite le rattrape et le double grâce à l’aspiration', () => {
    const r = duel(8, true);
    expect(r.follower.slipstreamBoostCount).toBeGreaterThanOrEqual(1);
    expect(r.passedAt).toBeGreaterThan(0);
    expect(r.follower.position.z).toBeGreaterThan(r.lead.position.z + 1);
  });

  it('sans aspiration, le même kart ne rattrape pas', () => {
    const r = duel(10, false);
    expect(r.passedAt).toBe(-1);
    expect(r.lead.position.z - r.follower.position.z).toBeGreaterThan(8);
  });
});
