/** Pièces « 1 € RF » (agent-engine-dev) : placement automatique sur les 7 circuits + règles (max, pertes, réapparition). */
import { describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three';
import type { KartInput } from '../../src/core/types';
import { TRACK_REGISTRY } from '../../src/track/registry';
import { placeCoins } from '../../src/coins/placement';
import { CoinSystem, COIN_IDLE, COIN_NONE } from '../../src/coins/CoinSystem';
import { Kart } from '../../src/physics/Kart';
import { RaceManager } from '../../src/core/RaceManager';
import * as T from '../../src/physics/tuning';
import { ringTrack } from './helpers/ringTrack';

const IDLE: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false };

describe('Pièces — placement automatique', () => {
  const entries = TRACK_REGISTRY.filter((e) => e.create);
  it('au moins 8 circuits disponibles (dont Berlin ; M7 en ajoute)', () => {
    expect(entries.length).toBeGreaterThanOrEqual(8);
  });
  for (const e of entries) {
    it(`${e.meta.id} : 10–14 groupes de 4–6 pièces, dans les murs, au-dessus du sol, loin des boîtes, déterministe`, () => {
      const track = e.create!();
      const lay = placeCoins(track);
      // Pièces en l'air posées par la ville (`airCoins`) : hors quota et hors règles de placement automatique.
      const auto = lay.groups.filter((g) => g.kind !== 'air');
      expect(auto.length, e.meta.id).toBeGreaterThanOrEqual(T.COIN_GROUPS_MIN);
      expect(auto.length, e.meta.id).toBeLessThanOrEqual(T.COIN_GROUPS_MAX);
      let total = 0;
      for (const g of auto) {
        expect(g.count).toBeGreaterThanOrEqual(T.COIN_GROUP_MIN);
        expect(g.count).toBeLessThanOrEqual(T.COIN_GROUP_MAX);
        total += g.count;
      }
      expect(lay.positions.length).toBe(total + (track.airCoins?.length ?? 0));
      if (track.ramps.length > 0) expect(lay.groups.some((g) => g.kind === 'ramp'), 'arc au-dessus d’un tremplin').toBe(true);
      if ((track.shortcuts ?? []).length > 0) expect(lay.groups.some((g) => g.kind === 'shortcut'), 'pièces sur le raccourci').toBe(true);
      const boxes = track.itemBoxes ?? [];
      for (const p of lay.positions.slice(0, total)) {
        const lat = track.project(p).lateral;
        expect(Math.abs(lat), `${e.meta.id} pièce dans le mur`).toBeLessThanOrEqual(track.wallHalfWidth - 1 + 1e-6);
        const g = track.sampleGround(p.x, p.z);
        if (g) expect(p.y - g.height, `${e.meta.id} hauteur`).toBeGreaterThanOrEqual(T.COIN_HEIGHT - 1e-3);
        for (const b of boxes) expect(Math.hypot(b.x - p.x, b.z - p.z)).toBeGreaterThanOrEqual(T.COIN_ITEMBOX_CLEARANCE - 1e-6);
      }
      const again = placeCoins(track);
      expect(again.positions.map((p) => p.toArray())).toEqual(lay.positions.map((p) => p.toArray()));
    }, 60_000);
  }
});

describe('Pièces — règles', () => {
  const track = ringTrack();
  /** Système avec une seule pièce posée à `pos`. */
  function single(kart: Kart, pos: Vector3): CoinSystem {
    return new CoinSystem(track, [kart], { positions: [pos.clone()], groups: [{ kind: 'line', start: 0, count: 1, t: 0 }] });
  }

  it('ramassage : +1 pièce, +1 % de vmax, mini-boost ; réapparition après COIN_RESPAWN_TIME', () => {
    const kart = new Kart(track);
    const sys = single(kart, kart.position.clone().setY(kart.position.y + T.COIN_HEIGHT));
    sys.update(T.FIXED_DT, [kart]);
    expect(sys.counts[0]).toBe(1);
    expect(kart.coinSpeedMult).toBeCloseTo(1 + T.COIN_SPEED_PER_COIN);
    expect(kart.boostTime).toBeGreaterThan(0);
    expect(sys.state[0]).toBe(COIN_NONE);
    // kart éloigné : la pièce réapparaît au bout de 12 s
    kart.position.x += 50;
    for (let t = 0; t < T.COIN_RESPAWN_TIME - 0.5; t += 0.1) sys.update(0.1, [kart]);
    expect(sys.state[0]).toBe(COIN_NONE);
    for (let t = 0; t < 1; t += 0.1) sys.update(0.1, [kart]);
    expect(sys.state[0]).toBe(COIN_IDLE);
  });

  it(`max ${T.COIN_MAX} pièces (+${T.COIN_MAX} % de vmax)`, () => {
    const kart = new Kart(track);
    const p = kart.position.clone().setY(kart.position.y + T.COIN_HEIGHT);
    const sys = single(kart, p);
    for (let i = 0; i < 15; i++) {
      sys.state[0] = COIN_IDLE;
      sys.update(T.FIXED_DT, [kart]);
    }
    expect(sys.counts[0]).toBe(T.COIN_MAX);
    expect(sys.collected[0]).toBe(15);
    expect(kart.coinSpeedMult).toBeCloseTo(1 + T.COIN_MAX * T.COIN_SPEED_PER_COIN);
  });

  it('touché (culbute / glissade) : −3 pièces éjectées, ramassables après 0.8 s ; mur fort : −1', () => {
    const kart = new Kart(track);
    const sys = single(kart, new Vector3(0, -100, 0));
    sys.counts[0] = 7;
    kart.applySpinout(1, 0.5);
    sys.update(T.FIXED_DT, [kart]);
    expect(sys.counts[0]).toBe(4);
    expect(kart.coinSpeedMult).toBeCloseTo(1 + 4 * T.COIN_SPEED_PER_COIN);
    const dropped = (): number => {
      let n = 0;
      for (let i = sys.fixedCount; i < sys.capacity; i++) if (sys.state[i] !== COIN_NONE) n++;
      return n;
    };
    expect(dropped()).toBe(3);
    kart.applySlip(1, 0.8);
    sys.update(T.FIXED_DT, [kart]);
    expect(sys.counts[0]).toBe(1);
    // un autre kart passe sur les pièces : rien avant 0.8 s, puis il les ramasse
    const other = new Kart(track);
    const sys2 = new CoinSystem(track, [kart, other], sys.layout);
    sys2.counts[0] = 5;
    kart.applySpinout(1, 0.5);
    sys2.update(T.FIXED_DT, [kart, other]);
    expect(sys2.counts[0]).toBe(2);
    const i0 = sys2.fixedCount;
    for (let t = 0; t < 0.5; t += T.FIXED_DT) sys2.update(T.FIXED_DT, [kart, other]);
    other.position.set(sys2.px[i0], sys2.py[i0] - T.COIN_HEIGHT, sys2.pz[i0]);
    kart.position.x += 100;
    sys2.update(T.FIXED_DT, [kart, other]);
    expect(sys2.counts[1]).toBe(0);
    for (let t = 0; t < 0.5; t += T.FIXED_DT) sys2.update(T.FIXED_DT, [kart, other]);
    expect(sys2.counts[1]).toBeGreaterThan(0);
    // mur fort
    sys2.counts[0] = 3;
    kart.lastWallHitSpeed = T.COIN_WALL_LOSS_MIN_SPEED + 1;
    kart.wallHitCount++;
    sys2.update(T.FIXED_DT, [kart, other]);
    expect(sys2.counts[0]).toBe(2);
    // choc léger : rien
    kart.lastWallHitSpeed = 2;
    kart.wallHitCount++;
    sys2.update(T.FIXED_DT, [kart, other]);
    expect(sys2.counts[0]).toBe(2);
  });

  it('RaceManager : pièces branchées, événements coin, compteur dans RacerState', () => {
    const race = new RaceManager(new Scene(), track, { playerCharacterId: 'philippe', difficulty: '150cc', skipCountdown: true, bots: 1 });
    expect(race.coins.fixedCount).toBeGreaterThan(0);
    const k = race.playerKart;
    const i = 0;
    k.position.set(race.coins.px[i], race.coins.py[i] - T.COIN_HEIGHT, race.coins.pz[i]);
    const evts: string[] = [];
    race.step(T.FIXED_DT, IDLE);
    race.drainEvents((e) => evts.push(e.type));
    expect(race.player.coins).toBeGreaterThan(0);
    expect(evts).toContain('coin');
  });
});
