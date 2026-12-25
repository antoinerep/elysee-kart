/** « Tempête au sommet » (DESIGN §7.11.1) : annonces, vent contrable, jets évitables, même tempête pour tous, circuit normal intact. */
import { describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three';
import type { KartInput, TrackCreateOptions } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import { gustSide, resolveStorm } from '../../src/physics/storm';
import * as T from '../../src/physics/tuning';
import { createTrack, type MarchesTrack } from '../../src/track/cities/marches';
import { PENDULUMS, PLANK } from '../../src/track/props/marches/layout';
import { JUMP_CLEAR, type Storm } from '../../src/track/props/marches/storm';
import { CHARACTERS } from '../../src/data/characters';
import { Knowledge, PERFECT, trial } from './helpers/humanPilot';

const make = (variant: TrackCreateOptions['variant']): MarchesTrack => createTrack({ variant });
const track = make('tempete');
const plain = make('normal');
const storm = track.storm as Storm;
const lay = track.layout;
const L = lay.length;
const DT = T.FIXED_DT;
const p = new Vector3();
const t = new Vector3();
const r = new Vector3();
const race = (tr: MarchesTrack): RaceManager => new RaceManager(new Scene(), tr, { playerCharacterId: 'philippe', difficulty: '100cc', skipCountdown: true, bots: 0, laps: 3 });
const go: KartInput = { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false };

/** Pose le kart à l'abscisse `s`, lancé dans l'axe. */
function put(rm: RaceManager, s: number, lateral: number, speed: number): void {
  const k = rm.playerKart;
  rm.track.centerline.getPointAt(s / L, p);
  track.spline.frameAt(s, p, t, r);
  k.reset(p.clone().addScaledVector(r, lateral), Math.atan2(t.x, t.z));
  k.velocity.copy(t).multiplyScalar(speed);
}

describe('Vent', () => {
  it('toute rafale est annoncée au moins 1 s, monte et descend sans à-coup, et le départ est calme', () => {
    let warned = 0;
    let before = 0;
    let gusts = 0;
    for (let i = 0; i < (3 * T.STORM_GUST_CYCLE) / DT; i++) {
      storm.step(i * DT);
      if (i * DT < T.STORM_CALM_START) expect(storm.warn).toBe(0);
      if (storm.force > 0 && before === 0) {
        gusts++;
        expect(warned).toBeGreaterThanOrEqual(1);
      }
      warned = storm.warn > 0 ? warned + DT : 0;
      expect(Math.abs(storm.force - before)).toBeLessThan(0.03);
      expect(Math.hypot(storm.windX, storm.windZ)).toBeCloseTo(storm.force * T.STORM_WIND_SPEED, 6);
      before = storm.force;
    }
    expect(gusts).toBeGreaterThanOrEqual(3 * T.STORM_GUSTS - 1);
  });

  it('abri aux sauts, sur la planche et aux balanciers', () => {
    for (const g of lay.gaps) for (let s = g.foot - T.STORM_SHELTER_BEFORE; s <= g.end + T.STORM_SHELTER_AFTER; s++) expect(storm.exposure(s / L), `${s}`).toBeLessThan(0.01);
    for (let z = PLANK.to - 6; z <= PLANK.from + 6; z++) expect(storm.exposure(track.project(p.set(PLANK.x, 0, z)).t)).toBe(0);
    for (const q of PENDULUMS) expect(storm.exposure(lay.sAt(q.at) / L)).toBe(0);
    let open = 0;
    for (let s = 0; s < L; s++) if (storm.exposure(s / L) > 0.5) open++;
    expect(open / L).toBeGreaterThan(0.25);
  });

  it('un kart qui braque reste sur la route ; sans braquer, il est vraiment déporté', () => {
    // Bout droit du sommet au toboggan : pire rafale du cycle, lancée au pire moment.
    const s0 = lay.sAt([-150, 112]);
    let still = 0;
    let held = 0;
    for (const g of storm.gusts)
      for (const steering of [false, true]) {
        const rm = race(track);
        put(rm, s0, 0, 18);
        const k = rm.playerKart;
        (rm as unknown as { ctx: { raceTime: number } }).ctx.raceTime = T.STORM_GUST_CYCLE + g.at + T.STORM_GUST_WARN - DT;
        let side = 0;
        for (let i = 0; i < 2.7 / DT; i++) {
          const lat = track.project(k.position).lateral;
          track.spline.frameAt(k.trackT * L, p, t, r);
          const off = Math.atan2(k.velocity.x * r.x + k.velocity.z * r.z, 15);
          go.steer = steering ? Math.max(-1, Math.min(1, -lat * 0.5 - off * 2)) : 0;
          go.throttle = k.speed < 18 ? 1 : 0;
          rm.step(DT, go);
          side = Math.max(side, Math.abs(track.project(k.position).lateral));
        }
        if (steering) held = Math.max(held, side);
        else still = Math.max(still, side);
      }
    console.info(`[tempete] écart sans braquer ${still.toFixed(1)} m, en braquant ${held.toFixed(1)} m`);
    expect(still).toBeGreaterThan(4);
    expect(held).toBeLessThan(2.6);
  });

  it('un pilote sans faute finit le tour dans les 4 cylindrées', () => {
    const road = new Knowledge(track);
    for (const cc of ['50cc', '100cc', '150cc', 'elysee'] as const) {
      const a = trial(road, cc, PERFECT, 8, CHARACTERS);
      expect(a.laps, cc).toBe(8);
      expect(a.falls, cc).toBeLessThanOrEqual(1);
    }
  }, 120_000);

  it('la flèche donne le sens de la poussée', () => {
    const rm = race(track);
    put(rm, lay.sAt([-150, 112]), 0, 18);
    const g = storm.gusts[2];
    storm.step(T.STORM_GUST_CYCLE + g.at + 0.5);
    rm.playerKart.step(DT, go);
    expect(storm.force).toBe(0);
    const k = rm.playerKart;
    expect(gustSide(track, k)).toBe(Math.sign(g.x * -k.trackTangent.z + g.z * k.trackTangent.x));
    storm.step(0);
    expect(gustSide(track, k)).toBe(0);
  });
});

describe('Pluie, flaques et jets', () => {
  it('sol glissant partout sauf sur les tremplins et la planche ; flaques et jets loin des sauts', () => {
    track.spline.frameAt(60, p, t, r);
    const wet = track.sampleGround(p.x, p.z)!;
    expect(wet.grip).toBeCloseTo(T.VARIANT_RAIN_GRIP_MULT);
    expect(wet.slide).toBe(T.STORM_SLIDE);
    const q = storm.puddles[0];
    expect(track.sampleGround(q.x, q.z)!.slide).toBe(T.STORM_PUDDLE_SLIDE);
    expect(track.sampleGround(PLANK.x, (PLANK.from + PLANK.to) / 2)!.slide).toBe(0);
    const spots = [...storm.puddles.map((d) => d.s), ...storm.posts.map((d) => d.s)];
    for (const s of spots) for (const g of lay.gaps) expect((g.foot - s + L) % L, `${s}`).toBeGreaterThan(JUMP_CLEAR);
    for (const d of storm.puddles) expect(plain.sampleGround(d.x, d.z)).not.toBeNull();
  });

  it('chaque jet se voit 1,6 s avant l’impact, ne bouge plus, et laisse la place de passer', () => {
    const at = storm.marks.map(() => new Vector3());
    const seen = storm.marks.map(() => 0);
    let sides = 0;
    for (let i = 0; i < 90 / DT; i++) {
      storm.step(i * DT);
      storm.marks.forEach((m, k) => {
        const on = m.liveIn !== Infinity && m.goneIn > 0;
        if (!on) return void (seen[k] = 0);
        if (seen[k] === 0) at[k].copy(m.position);
        seen[k] += DT;
        expect(m.position.distanceTo(at[k])).toBeLessThan(1e-6);
        if (m.liveIn > 0) return;
        expect(seen[k]).toBeGreaterThan(1.55);
        const half = lay.half(storm.posts[k].s);
        // Couloir libre d'un côté : un kart entier et 60 cm.
        const free = Math.max(half - m.lateral, half + m.lateral) - m.radius - T.KART_RADIUS * 0.5;
        expect(free).toBeGreaterThan(T.KART_RADIUS + 0.6);
        sides |= m.lateral > 0 ? 1 : 2;
      });
    }
    expect(sides).toBe(3);
  });

  it('touché : petit ralentissement et écran sali, cap et élan intacts, pas de second jet, survit au JSON', () => {
    const rm = race(track);
    const k = rm.playerKart;
    const m = storm.marks[0];
    let time = 0;
    while (!(m.liveIn <= 0 && m.goneIn > 0.2)) storm.step((time += DT));
    k.position.copy(m.position);
    const [v, yaw] = [k.velocity.clone(), k.yaw];
    resolveStorm(track, rm.karts, () => true);
    expect(k.splatCount).toBe(0);
    resolveStorm(track, rm.karts, () => false);
    resolveStorm(track, rm.karts, () => false);
    expect(k.splatCount).toBe(1);
    expect(k.creamTime + k.flourTime).toBe(T.STORM_SCREEN_TIME);
    expect(k.velocity.equals(v)).toBe(true);
    expect(k.yaw).toBe(yaw);
    const state = JSON.parse(JSON.stringify(k.getState()));
    const other = race(track).playerKart;
    other.setState(state);
    expect([other.splatCount, other.creamTime, other.flourTime, other.surfaceSlide]).toEqual([k.splatCount, k.creamTime, k.flourTime, k.surfaceSlide]);
  });
});

describe('Même tempête pour tous', () => {
  const snap = (s: Storm): string => JSON.stringify([s.windX, s.windZ, s.force, s.warn, s.marks.map((m) => [m.lateral, m.liveIn, m.goneIn]), Array.from(s.swing)]);
  it('identique sur deux postes, à rebours et après rejeu', () => {
    const other = make('tempete').storm as Storm;
    const times = Array.from({ length: 300 }, (_, i) => i * 0.731);
    const first = times.map((x) => (storm.step(x), snap(storm)));
    for (let i = times.length - 1; i >= 0; i--) {
      other.step(times[i]);
      expect(snap(other)).toBe(first[i]);
    }
    storm.step(times[40]);
    expect(snap(storm)).toBe(first[40]);
  });

  it('deux courses aux mêmes commandes se suivent au millimètre', () => {
    const run = (): number[] => {
      const rm = race(make('tempete'));
      for (let i = 0; i < 25 / DT; i++) rm.step(DT, { ...go, throttle: 0.6, steer: Math.sin(i * DT) * 0.1 });
      const k = rm.playerKart;
      return [k.position.x, k.position.z, k.yaw, k.speed];
    };
    expect(run()).toEqual(run());
  });
});

describe('Circuit normal', () => {
  it('ni vent, ni glisse, ni maillage ajouté ; même tracé, mêmes sauts, mêmes cadeaux', () => {
    expect(plain.storm).toBeUndefined();
    expect(plain.variant ?? 'normal').toBe('normal');
    plain.root.traverse((o) => expect(o.name).not.toMatch(/tempete|variant:rain/));
    for (let s = 0; s < L; s += 7) {
      track.spline.frameAt(s, p, t, r);
      const a = plain.sampleGround(p.x, p.z);
      const b = track.sampleGround(p.x, p.z);
      expect(a === null).toBe(b === null);
      if (!a || !b) continue;
      expect(a.slide).toBeUndefined();
      expect(b.height).toBe(a.height);
    }
    expect(track.allowedItems).toEqual(plain.allowedItems);
    expect(track.length).toBe(plain.length);
    expect(track.ramps.length).toBe(plain.ramps.length);
  });
});
