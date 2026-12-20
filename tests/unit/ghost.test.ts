import { describe, expect, it } from 'vitest';
import {
  GhostRecorder,
  decodeGhost,
  decodeGhostBytes,
  encodeGhost,
  encodeGhostBytes,
  formatGhostTime,
  rleZeros,
  unrleZeros,
  type GhostData,
  type GhostSource,
} from '../../src/ghost/GhostData';
import { GhostPlayback, createPose } from '../../src/ghost/GhostPlayback';
import { GHOSTS_STORAGE_KEY, GhostStore } from '../../src/ghost/GhostStore';
import { decodeGhostParam, encodeGhostParam, makeGhostLink } from '../../src/ghost/share';
import { createTimeTrialItems } from '../../src/ghost/TimeTrialItems';
import type { StorageLike } from '../../src/records/Records';
import type { RaceContext, RacerState, TrickKind } from '../../src/core/types';
import { FIXED_DT, GHOST_MAX_LINK_CHARS, GHOST_MAX_STORED_CHARS, TT_BOOSTS } from '../../src/physics/tuning';

class MemStorage implements StorageLike {
  map = new Map<string, string>();
  quota = Infinity;
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    if (v.length > this.quota) throw new DOMException('quota', 'QuotaExceededError');
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

/** Kart synthétique : boucle « stade » de ~1 km, vitesse variable, drifts, sauts et figures. */
class FakeKart implements GhostSource {
  position = { x: 0, y: 0, z: 0 };
  prevPosition = { x: 0, y: 0, z: 0 };
  yaw = 0;
  prevYaw = 0;
  visualUp = { x: 0, y: 1, z: 0 };
  drifting = false;
  driftDir = 0;
  driftVisualYaw = 0;
  boostTime = 0;
  trickActive = false;
  trickKind: TrickKind = 'spin';
  trickProgress = 0;
  airborne = false;
  private s = 0;
  private t = 0;
  step(dt: number): void {
    this.prevPosition = { ...this.position };
    this.prevYaw = this.yaw;
    this.t += dt;
    const v = 24 + 6 * Math.sin(this.t * 0.3);
    this.s += v * dt;
    const R = 60;
    const ang = this.s / R;
    const wob = Math.sin(this.t * 1.7) * 2;
    this.position.x = Math.cos(ang) * (R + wob) * 3;
    this.position.z = Math.sin(ang) * (R + wob);
    this.position.y = 2 + Math.max(0, Math.sin(this.t * 0.9) * 3);
    this.yaw = Math.atan2(-Math.sin(ang) * 3, Math.cos(ang));
    this.visualUp.x = Math.sin(this.t) * 0.08;
    this.visualUp.z = Math.cos(this.t * 0.7) * 0.05;
    this.drifting = Math.sin(this.t * 0.5) > 0.4;
    this.driftDir = this.drifting ? (Math.sin(this.t * 0.11) > 0 ? 1 : -1) : 0;
    this.driftVisualYaw = this.drifting ? this.driftDir * 0.3 : 0;
    this.boostTime = Math.sin(this.t * 0.8) > 0.9 ? 0.5 : 0;
    this.airborne = Math.sin(this.t * 0.9) > 0.2;
    this.trickActive = this.airborne && Math.sin(this.t * 0.9) > 0.5;
    this.trickProgress = this.trickActive ? (this.t * 2) % 1 : 0;
  }
}

/** Enregistre `duration` s à pas fixe, avec un passage de porte toutes les 4 s et un tour toutes les `lapLen` s. */
function record(duration: number, lapLen = 60, gates = 12): { rec: GhostRecorder; kart: FakeKart } {
  const rec = new GhostRecorder();
  const kart = new FakeKart();
  let t = 0;
  let nextGate = 1;
  let lap = 1;
  const gateDt = lapLen / gates;
  while (t < duration) {
    kart.step(FIXED_DT);
    t += FIXED_DT;
    rec.step(t, FIXED_DT, kart);
    if (t >= nextGate * gateDt) {
      const g = nextGate % gates;
      rec.addPass(g, t, lap);
      if (g === 0) {
        lap++;
        rec.setLapStart(lap, t);
      }
      nextGate++;
    }
  }
  return { rec, kart };
}

function expectClose(a: GhostData, b: GhostData): void {
  expect(b.count).toBe(a.count);
  expect(b.kind).toBe(a.kind);
  expect(b.trackId).toBe(a.trackId);
  expect(b.characterId).toBe(a.characterId);
  expect(b.time).toBeCloseTo(a.time, 3);
  expect(b.splits.length).toBe(a.splits.length);
  for (let i = 0; i < a.splits.length; i++) expect(Math.abs(b.splits[i] - a.splits[i])).toBeLessThan(0.0011);
  for (let i = 0; i < a.count; i++) {
    expect(Math.abs(b.x[i] - a.x[i])).toBeLessThan(0.006);
    expect(Math.abs(b.y[i] - a.y[i])).toBeLessThan(0.006);
    expect(Math.abs(b.z[i] - a.z[i])).toBeLessThan(0.006);
    let dy = Math.abs(b.yaw[i] - a.yaw[i]);
    if (dy > Math.PI) dy = Math.PI * 2 - dy;
    expect(dy).toBeLessThan(0.001);
    expect(Math.abs(b.ux[i] - a.ux[i])).toBeLessThan(0.0006);
    expect(b.flags[i]).toBe(a.flags[i]);
    expect(b.trick[i]).toBe(a.trick[i]);
  }
}

describe('fantôme — enregistrement & encodage', () => {
  it('échantillonne à 30 Hz depuis le feu vert (rien pendant le compte à rebours)', () => {
    const rec = new GhostRecorder();
    const k = new FakeKart();
    for (let t = -1; t < 0; t += FIXED_DT) rec.step(t, FIXED_DT, k);
    expect(rec.count).toBe(0);
    const { rec: r2 } = record(10);
    expect(r2.count).toBeGreaterThanOrEqual(300);
    expect(r2.count).toBeLessThanOrEqual(302);
  });

  it('encode / décode un tour sans perte au-delà de la quantification', () => {
    const { rec } = record(130);
    const lap = rec.extractLap(2, rec.lapStart[2], rec.lapStart[3], { trackId: 'lyon', characterId: 'merkel', date: 1_700_000_000_000 });
    expect(lap.splits.length).toBe(12);
    expect(lap.splits[11]).toBeCloseTo(lap.time, 4);
    expect(lap.t0).toBeLessThanOrEqual(0);
    const back = decodeGhost(encodeGhost(lap));
    expect(back).not.toBeNull();
    expectClose(lap, back as GhostData);
  });

  it('course de 3 tours (~3 min) < 60 ko, tour (60 s) partageable par lien < 8 ko', async () => {
    const { rec } = record(185);
    const race = rec.extractRace(3, 180, { trackId: 'paris', characterId: 'macron' });
    const enc = encodeGhost(race);
    expect(enc.length).toBeLessThan(GHOST_MAX_STORED_CHARS);
    expectClose(race, decodeGhost(enc) as GhostData);
    const lap = rec.extractLap(2, rec.lapStart[2], rec.lapStart[3], { trackId: 'paris', characterId: 'macron' });
    const link = await makeGhostLink(lap, 'http://127.0.0.1:4173/?foo=1#x');
    expect(link.ok).toBe(true);
    expect(link.length).toBeLessThan(GHOST_MAX_LINK_CHARS);
    expect(link.url.startsWith('http://127.0.0.1:4173/?ghost=')).toBe(true);
    const fromLink = await decodeGhostParam(new URL(link.url).searchParams.get('ghost') ?? '');
    expectClose(lap, fromLink as GhostData);
  });

  it('lien trop long → refusé ; paramètre brut « r… » accepté', async () => {
    const { rec } = record(400, 400);
    const long = rec.extractRace(1, 395, { trackId: 'rome', characterId: 'meloni' });
    const res = await makeGhostLink(long, 'http://x/');
    expect(res.ok).toBe(false);
    const { rec: r2 } = record(20, 20);
    const g = r2.extractRace(1, 19, { trackId: 'rome', characterId: 'meloni' });
    const p = await encodeGhostParam(g);
    expect(['z', 'r']).toContain(p[0]);
    const raw = `r${Buffer.from(encodeGhostBytes(g)).toString('base64url')}`;
    expectClose(g, (await decodeGhostParam(raw)) as GhostData);
  });

  it('données corrompues → null, jamais d\'exception', async () => {
    expect(decodeGhost('!!!')).toBeNull();
    expect(decodeGhost('')).toBeNull();
    expect(decodeGhostBytes(new Uint8Array([0x47, 9, 1, 2]))).toBeNull();
    const { rec } = record(5, 5);
    const b = encodeGhostBytes(rec.extractRace(1, 4, { trackId: 't', characterId: 'c' }));
    expect(decodeGhostBytes(b.subarray(0, b.length - 5))).toBeNull();
    expect(await decodeGhostParam('zzzz')).toBeNull();
    expect(await decodeGhostParam('q' + 'A'.repeat(10))).toBeNull();
  });

  it('RLE des octets nuls réversible', () => {
    const src = new Uint8Array(1000);
    for (let i = 0; i < 1000; i += 37) src[i] = i % 255 || 1;
    const r = rleZeros(src);
    expect(r.length).toBeLessThan(src.length / 3);
    expect(Array.from(unrleZeros(r))).toEqual(Array.from(src));
  });

  it('format « 1:12.48 »', () => {
    expect(formatGhostTime(72.48)).toBe('1:12.48');
    expect(formatGhostTime(5.005)).toBe('0:05.01');
  });
});

describe('fantôme — lecture', () => {
  function tiny(): GhostData {
    return {
      kind: 'lap',
      trackId: 't',
      characterId: 'c',
      time: 0.1,
      laps: 1,
      rate: 10,
      t0: -0.05,
      date: 0,
      splits: new Float32Array([0.1]),
      count: 3,
      x: new Float32Array([0, 1, 3]),
      y: new Float32Array([0, 0, 0]),
      z: new Float32Array([0, 2, 2]),
      yaw: new Float32Array([3.1, -3.1, -3.0]),
      ux: new Float32Array([0, 0, 0]),
      uz: new Float32Array([0, 0, 0]),
      dvy: new Float32Array([0, 0.2, 0]),
      flags: new Uint8Array([0, 2 | 4, 0]),
      trick: new Uint8Array([0, 0, 0]),
    };
  }

  it('interpole position et cap (passage ±π) entre deux échantillons', () => {
    const pb = new GhostPlayback(tiny());
    const out = createPose();
    pb.sampleAt(-0.05 + 0.05, out); // u = 0.5
    expect(out.x).toBeCloseTo(0.5, 5);
    expect(out.z).toBeCloseTo(1, 5);
    // 3.1 → −3.1 = +0.083 rad par le court chemin : milieu ≈ ±π
    expect(Math.abs(Math.abs(out.yaw) - Math.PI)).toBeLessThan(0.01);
    expect(out.before).toBe(false);
    pb.sampleAt(-0.05 + 0.1, out);
    expect(out.driftDir).toBe(1);
    expect(out.boosting).toBe(true);
    pb.sampleAt(-1, out);
    expect(out.before).toBe(true);
    expect(out.x).toBe(0);
    pb.sampleAt(5, out);
    expect(out.ended).toBe(true);
    expect(out.x).toBeCloseTo(3, 5);
    expect(pb.endTime).toBeCloseTo(0.15, 5);
  });

  it('zéro allocation : tampons pré-alloués et pose réutilisée', () => {
    const rec = new GhostRecorder();
    const k = new FakeKart();
    const bufs = [rec.x, rec.y, rec.z, rec.yaw, rec.flags, rec.trick, rec.passTime];
    const cap = rec.capacity;
    let t = 0;
    for (let i = 0; i < 120 * 60; i++) {
      k.step(FIXED_DT);
      t += FIXED_DT;
      rec.step(t, FIXED_DT, k);
    }
    expect([rec.x, rec.y, rec.z, rec.yaw, rec.flags, rec.trick, rec.passTime]).toEqual(bufs);
    bufs.forEach((b, i) => expect(b).toBe([rec.x, rec.y, rec.z, rec.yaw, rec.flags, rec.trick, rec.passTime][i]));
    expect(rec.capacity).toBe(cap);
    const pb = new GhostPlayback(rec.extractRace(1, 59, { trackId: 't', characterId: 'c' }));
    const pose = createPose();
    for (let i = 0; i < 10000; i++) expect(pb.sampleAt(i * 0.006, pose)).toBe(pose);
  });

  it('enregistrement plein : s\'arrête sans dépasser la capacité', () => {
    const rec = new GhostRecorder(30, 2);
    const k = new FakeKart();
    let t = 0;
    for (let i = 0; i < 120 * 5; i++) {
      k.step(FIXED_DT);
      t += FIXED_DT;
      rec.step(t, FIXED_DT, k);
    }
    expect(rec.full).toBe(true);
    expect(rec.count).toBe(rec.capacity);
  });
});

describe('fantôme — stockage', () => {
  function lapGhost(time: number, trackId = 'lyon'): GhostData {
    const { rec } = record(time + 1, time);
    const g = rec.extractLap(1, 0, time, { trackId, characterId: 'merkel' });
    return g;
  }

  it('garde le meilleur tour / la meilleure course, relu après rechargement', () => {
    const st = new MemStorage();
    const s = new GhostStore(st);
    expect(s.submit(lapGhost(30)).saved).toBe(true);
    expect(s.submit(lapGhost(35)).saved).toBe(false);
    const r = s.submit(lapGhost(28));
    expect(r).toMatchObject({ saved: true, persisted: true, previous: 30 });
    const s2 = new GhostStore(st);
    expect(s2.bestTime('lyon', 'lap')).toBeCloseTo(28, 3);
    const g = s2.get('lyon', 'lap');
    expect(g?.count).toBeGreaterThan(800);
    expect(s2.get('paris', 'lap')).toBeNull();
  });

  it('quota plein → seuls les meilleurs tours sont gardés', () => {
    const st = new MemStorage();
    const s = new GhostStore(st);
    s.submit(lapGhost(20));
    const { rec } = record(70, 20);
    const race = rec.extractRace(3, 60, { trackId: 'lyon', characterId: 'merkel' });
    const lapOnly = st.getItem(GHOSTS_STORAGE_KEY)?.length ?? 0;
    st.quota = lapOnly + 200; // la course ne tient pas
    const r = s.submit(race);
    expect(r.saved).toBe(true);
    expect(r.persisted).toBe(true);
    expect(s.droppedRaces).toBe(true);
    const s2 = new GhostStore(st);
    expect(s2.keys()).toEqual(['lyon|lap']);
  });

  it('JSON corrompu → reset propre', () => {
    const st = new MemStorage();
    st.setItem(GHOSTS_STORAGE_KEY, '{oops');
    const s = new GhostStore(st);
    expect(s.keys()).toEqual([]);
    expect(st.getItem(GHOSTS_STORAGE_KEY)).toBeNull();
  });
});

describe('contre-la-montre — Petit Turbo de campagne', () => {
  it('3 boosts sur front montant de la touche Objet, seulement en course', () => {
    const boosts: number[] = [];
    const kart = { disabled: false, applyBoost: (d: number) => boosts.push(d) };
    const racer = { id: 0, isPlayer: true, finished: false, kart, input: { useItem: false } } as unknown as RacerState;
    const events: string[] = [];
    const ctx = { racers: [racer], phase: 'countdown', emit: (e: { label?: string }) => events.push(e.label ?? '') } as unknown as RaceContext;
    const items = createTimeTrialItems()(ctx);
    const press = (): void => {
      racer.input.useItem = true;
      items.update(FIXED_DT, ctx);
      items.update(FIXED_DT, ctx); // maintenu : pas de 2e boost
      racer.input.useItem = false;
      items.update(FIXED_DT, ctx);
    };
    press();
    expect(boosts.length).toBe(0);
    (ctx as { phase: string }).phase = 'racing';
    for (let i = 0; i < 5; i++) press();
    expect(boosts.length).toBe(TT_BOOSTS);
    expect(items.boostsLeft(0)).toBe(0);
    expect(events.every((e) => e === 'PETIT TURBO !')).toBe(true);
  });
});
