import { describe, expect, it } from 'vitest';
import {
  F_AIR,
  F_DRIFT,
  INPUT_PACKET_BYTES,
  createDecodedInputs,
  createSnapshot,
  decodeInputs,
  decodeJson,
  decodeSnapshot,
  dequantizeAngle,
  encodeInputs,
  encodeJson,
  encodeSnapshot,
  neutralInput,
  quantize,
  dequantize,
  quantizeAngle,
  snapshotBytes,
} from '../../src/net/protocol';
import { PoseBuffer } from '../../src/net/interp';
import { Reconciler } from '../../src/net/reconcile';
import { ClockSync } from '../../src/net/clock';
import { generateRoomCode, normalizeRoomCode, roomFromUrl, inviteLink } from '../../src/net/roomCode';
import { swapId } from '../../src/net/NetRace';
import { firstFreeCharacter, sanitizeName } from '../../src/net/NetSession';
import type { KartInput } from '../../src/core/types';
import { NET_CORRECT_ACCEL, NET_CORRECT_SPEED, NET_GLIDE_DIST, NET_POS_QUANT, NET_SNAPSHOT_HZ, NET_TICK_STEPS, FIXED_DT } from '../../src/physics/tuning';

describe('net/protocol — quantification', () => {
  it('positions à 2 cm près, bornées', () => {
    for (const v of [0, 1.234, -57.891, 312.5, -600]) expect(Math.abs(dequantize(quantize(v, NET_POS_QUANT), NET_POS_QUANT) - v)).toBeLessThanOrEqual(NET_POS_QUANT / 2 + 1e-9);
    expect(quantize(1e6, NET_POS_QUANT)).toBe(32767);
    expect(quantize(-1e6, NET_POS_QUANT)).toBe(-32767);
  });
  it('angles sur 16 bits, repliés dans ]-π, π]', () => {
    for (const a of [0, 1, -1, 3.1, -3.1, 7, -10]) {
      const back = dequantizeAngle(quantizeAngle(a));
      let d = back - a;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      expect(Math.abs(d)).toBeLessThan(1e-4);
      expect(back).toBeGreaterThan(-Math.PI - 1e-9);
      expect(back).toBeLessThanOrEqual(Math.PI + 1e-9);
    }
  });
});

describe('net/protocol — inputs', () => {
  it('encode/décode les 4 derniers inputs (redondance), plus récent d’abord', () => {
    const hist: KartInput[] = [];
    for (let i = 0; i < 6; i++) hist.push({ steer: -1 + i * 0.4, throttle: i / 5, brake: 0.5, drift: i % 2 === 0, trick: i === 3, useItem: i === 1, useSignature: i === 2, trickDir: i === 3 ? 'backflip' : undefined });
    const buf = new ArrayBuffer(64);
    const tick = 1000;
    const len = encodeInputs(buf, tick, [3], 1, (_s: number, i: number) => hist[5 - i] ?? null);
    expect(len).toBe(INPUT_PACKET_BYTES);
    const out = createDecodedInputs();
    expect(decodeInputs(buf.slice(0, len), out)).toBe(true);
    expect(out.tick).toBe(tick);
    expect(out.count).toBe(4);
    for (let i = 0; i < 4; i++) {
      const src = hist[5 - i];
      const d = out.inputs[0][i];
      expect(d.steer).toBeCloseTo(src.steer, 1);
      expect(d.throttle).toBeCloseTo(src.throttle, 2);
      expect(d.drift).toBe(src.drift);
      expect(d.trick).toBe(src.trick);
      expect(d.useItem).toBe(src.useItem);
      expect(d.useSignature).toBe(src.useSignature);
      expect(d.trickDir).toBe(src.trickDir);
    }
  });
  it('rejette les paquets mal formés', () => {
    const out = createDecodedInputs();
    expect(decodeInputs(new ArrayBuffer(3), out)).toBe(false);
    const bad = new Uint8Array([1, 0, 0, 0, 1, 1, 9]);
    expect(decodeInputs(bad.buffer, out)).toBe(false);
  });
});

describe('net/protocol — snapshots', () => {
  it('aller-retour fidèle (8 karts + dangers) et taille dans le budget', () => {
    const s = createSnapshot(8);
    s.tick = 4242;
    s.ack = 4200;
    s.raceTime = 37.5;
    s.phase = 1;
    s.kartCount = 8;
    for (let i = 0; i < 8; i++) {
      const k = s.karts[i];
      k.x = 100 + i * 3.21;
      k.y = 2.5 + i * 0.1;
      k.z = -250 + i;
      k.yaw = -2 + i * 0.5;
      k.vx = 20.37;
      k.vy = -3.1;
      k.vz = -11.11;
      k.flags = i % 2 ? F_DRIFT | F_AIR : 0;
      k.lap = 2;
      k.nextCheckpoint = 7;
      k.rank = i + 1;
      k.item = i === 3 ? 'coalition' : null;
      k.roulette = i === 4;
      k.sigCharge = 0.5;
      k.progress = 1234.5;
      k.coins = 7;
      k.spinout = i === 5 ? 1.1 : 0;
      k.boost = 0.8;
      k.boostMult = 1.35;
    }
    s.hazardCount = 3;
    for (let i = 0; i < 3; i++) Object.assign(s.hazards[i], { kind: i + 1, owner: i, x: 10 * i, y: 1, z: -5 * i });
    const buf = new ArrayBuffer(2048);
    const ox = 50;
    const oy = 0;
    const oz = -100;
    const len = encodeSnapshot(buf, s, ox, oy, oz);
    expect(len).toBe(snapshotBytes(8, 3));
    // Budget : < 30 ko/s par client à NET_SNAPSHOT_HZ avec 16 dangers.
    expect(snapshotBytes(8, 16) * NET_SNAPSHOT_HZ).toBeLessThan(30_000);
    const d = createSnapshot(8);
    expect(decodeSnapshot(buf.slice(0, len), d, ox, oy, oz)).toBe(true);
    expect(d.tick).toBe(4242);
    expect(d.ack).toBe(4200);
    expect(d.raceTime).toBeCloseTo(37.5, 4);
    expect(d.kartCount).toBe(8);
    for (let i = 0; i < 8; i++) {
      const a = s.karts[i];
      const b = d.karts[i];
      expect(Math.abs(a.x - b.x)).toBeLessThanOrEqual(0.011);
      expect(Math.abs(a.z - b.z)).toBeLessThanOrEqual(0.011);
      expect(b.vx).toBeCloseTo(a.vx, 1);
      expect(b.flags).toBe(a.flags);
      expect(b.rank).toBe(a.rank);
      expect(b.item).toBe(a.item);
      expect(b.roulette).toBe(a.roulette);
      expect(b.progress).toBeCloseTo(1234.5, 1);
      expect(b.coins).toBe(7);
      expect(b.spinout).toBeCloseTo(a.spinout, 1);
      expect(b.boostMult).toBeCloseTo(1.35, 1);
    }
    expect(d.hazardCount).toBe(3);
    expect(d.hazards[2].kind).toBe(3);
    expect(d.hazards[2].x).toBeCloseTo(20, 1);
  });
  it('rejette un snapshot tronqué', () => {
    const s = createSnapshot(8);
    s.kartCount = 8;
    const buf = new ArrayBuffer(1024);
    const len = encodeSnapshot(buf, s, 0, 0, 0);
    expect(decodeSnapshot(buf.slice(0, len - 40), createSnapshot(8), 0, 0, 0)).toBe(false);
  });
  it('JSON fiable', () => {
    const m = { t: 'ev', e: { type: 'hit', racerId: 2, targetId: 0, label: 'Sondage Express !' } };
    expect(decodeJson(encodeJson(m))).toEqual(m);
    expect(decodeJson(new ArrayBuffer(1))).toBeNull();
  });
});

describe('net/interp — tampon d’interpolation', () => {
  it('interpole linéairement entre deux états', () => {
    const b = new PoseBuffer(8);
    b.push(1, 0, 0, 0, 0, 10, 0, 0);
    b.push(1.1, 1, 0, 0, 0.2, 10, 0, 0);
    const out = { t: 0, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0 };
    b.sample(1.05, out);
    expect(out.x).toBeCloseTo(0.5, 5);
    expect(out.yaw).toBeCloseTo(0.1, 5);
  });
  it('angle : le plus court chemin à travers ±π', () => {
    const b = new PoseBuffer(8);
    b.push(0, 0, 0, 0, 3.0, 0, 0, 0);
    b.push(1, 0, 0, 0, -3.0, 0, 0, 0);
    const out = { t: 0, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0 };
    b.sample(0.5, out);
    expect(Math.abs(Math.abs(out.yaw) - Math.PI)).toBeLessThan(0.01);
  });
  it('extrapole au plus NET_EXTRAPOLATE_MAX puis fige ; ignore les états anciens', () => {
    const b = new PoseBuffer(8);
    b.push(1, 0, 0, 0, 0, 10, 0, 0);
    b.push(2, 10, 0, 0, 0, 10, 0, 0);
    expect(b.push(1.5, 99, 0, 0, 0, 0, 0, 0)).toBe(false);
    const out = { t: 0, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0 };
    b.sample(2.1, out);
    expect(out.x).toBeCloseTo(11, 5);
    b.sample(5, out);
    expect(out.x).toBeCloseTo(11.5, 5); // 0.15 s max
  });
});

describe('net/reconcile — réconciliation', () => {
  const corr = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0 };
  it('ignore un écart < 0,5 m', () => {
    const r = new Reconciler(64);
    for (let t = 1; t <= 10; t++) r.record(t, t, 0, 0, 0);
    expect(r.onAuthoritative(5, 5.3, 0, 0, 0, corr)).toBe('none');
  });
  it('lisse un écart moyen sans le compter deux fois', () => {
    const r = new Reconciler(64);
    let x = 0;
    // le kart prédit avance d'1 m par tick ; l'hôte est 1 m devant (écart constant)
    for (let t = 1; t <= 10; t++) r.record(t, (x = t), 0, 0, 0);
    expect(r.onAuthoritative(5, 6, 0, 0, 0, corr)).toBe('smooth');
    let applied = 0;
    for (let t = 11; t <= 40; t++) {
      r.step(FIXED_DT * NET_TICK_STEPS, corr);
      applied += corr.x;
      x = t + applied;
      r.record(t, x, 0, 0, 0);
      // snapshots suivants : l'hôte reste 1 m devant la trajectoire non corrigée
      if (t % 2 === 0) r.onAuthoritative(t - 4, t - 4 + 1, 0, 0, 0, corr);
    }
    expect(applied).toBeGreaterThan(0.6);
    expect(applied).toBeLessThan(1.15);
  });
  it('replace d’un coup au-delà de NET_SNAP_DIST', () => {
    const r = new Reconciler(64);
    for (let t = 1; t <= 10; t++) r.record(t, t, 0, 0, 0);
    expect(r.onAuthoritative(8, 18, 0, 0, 0, corr)).toBe('snap');
    expect(corr.x).toBeCloseTo(10, 5);
    expect(r.onAuthoritative(99, 0, 0, 0, 0, corr)).toBe('unknown');
  });
  it('gros écart dû à un choc : rattrapé en glissant, sans secousse ni dépassement', () => {
    const r = new Reconciler(64);
    r.canGlide = () => true;
    for (let t = 1; t <= 10; t++) r.record(t, t, 0, 0, 0);
    expect(r.onAuthoritative(8, 16, 0, 0, 0, corr)).toBe('smooth');
    let done = 0;
    let speed = 0;
    for (let i = 0; i < 1.5 / FIXED_DT; i++) {
      r.step(FIXED_DT, corr);
      const v = corr.x / FIXED_DT;
      expect(Math.abs(v - speed)).toBeLessThanOrEqual(NET_CORRECT_ACCEL * FIXED_DT + 1e-6);
      expect(v).toBeLessThanOrEqual(NET_CORRECT_SPEED + 1e-6);
      done += corr.x;
      expect(done).toBeLessThan(8.3);
      speed = v;
    }
    expect(done).toBeCloseTo(8, 1);
  });
  it('replacement, chute ou écart énorme : toujours d’un coup', () => {
    const at = (x: number, y: number, glide: boolean): string => {
      const r = new Reconciler(64);
      r.canGlide = () => glide;
      r.record(1, 0, 0, 0, 0);
      return r.onAuthoritative(1, x, y, 0, 0, corr);
    };
    expect(at(8, 0, true)).toBe('smooth');
    expect(at(8, 0, false)).toBe('snap');
    expect(at(0, 8, true)).toBe('snap');
    expect(at(NET_GLIDE_DIST + 1, 0, true)).toBe('snap');
  });
});

describe('net — horloge, codes, ids', () => {
  it('ClockSync garde l’échantillon au RTT minimal', () => {
    const c = new ClockSync();
    c.onPong(0, 5050, 100); // rtt 100, offset 5000
    c.onPong(1000, 6100, 1300); // rtt 300 (moins fiable)
    expect(c.offset).toBeCloseTo(5000, 5);
    expect(c.toLocal(c.toHost(123))).toBeCloseTo(123, 5);
  });
  it('codes de salon : 5 lettres sans I ni O, liens ?room= et #/salon/', () => {
    for (let i = 0; i < 50; i++) {
      const c = generateRoomCode();
      expect(c).toMatch(/^[A-HJ-NP-Z]{5}$/);
    }
    expect(normalizeRoomCode(' abcde ')).toBe('ABCDE');
    expect(normalizeRoomCode('ABCDO')).toBeNull();
    expect(normalizeRoomCode('ABC')).toBeNull();
    expect(roomFromUrl('https://x.github.io/kart/?room=qwert')).toBe('QWERT');
    expect(roomFromUrl('https://x.github.io/kart/#/salon/ZXCVB')).toBe('ZXCVB');
    expect(roomFromUrl('https://x.github.io/kart/')).toBeNull();
    expect(inviteLink('https://x.github.io/kart/?net=loopback', 'ABCDE')).toBe('https://x.github.io/kart/?net=loopback&room=ABCDE');
  });
  it('swapId : le joueur local devient 0, involution', () => {
    for (const me of [1, 3, 7]) for (let i = 0; i < 8; i++) expect(swapId(swapId(i, me), me)).toBe(i);
    expect(swapId(0, 3)).toBe(3);
    expect(swapId(3, 3)).toBe(0);
    expect(swapId(5, 3)).toBe(5);
  });
  it('pseudo et pilote unique', () => {
    expect(sanitizeName('  Jean   Claude  ')).toBe('Jean Claude');
    expect(sanitizeName('x')).toMatch(/^Député·e n°\d+$/);
    expect(firstFreeCharacter('philippe', new Set(['philippe']))).not.toBe('philippe');
    expect(firstFreeCharacter('philippe', new Set())).toBe('philippe');
    expect(neutralInput().throttle).toBe(0);
  });
});

import { toArrayBuffer } from '../../src/net/trysteroTransport';
import { LOBBY_BUILD, generateRoomName, isGeneratedRoomName, mergeRoom, parseAnnouncement, sortedRooms, type PublicRoom } from '../../src/net/lobbyAnnounce';
import { NOSTR_RELAYS } from '../../src/net/relays';

describe('net/trysteroTransport — charge utile binaire', () => {
  it('accepte ArrayBuffer et Uint8Array (Trystero 0.27 livre des Uint8Array)', () => {
    const ab = new Uint8Array([1, 2, 3]).buffer;
    expect(toArrayBuffer(ab)).toBe(ab);
    const whole = new Uint8Array([7, 8, 9]);
    expect(new Uint8Array(toArrayBuffer(whole)!)).toEqual(new Uint8Array([7, 8, 9]));
    const big = new Uint8Array([0, 1, 2, 3, 4, 5]);
    const view = big.subarray(2, 5);
    expect([...new Uint8Array(toArrayBuffer(view)!)]).toEqual([2, 3, 4]);
    expect(toArrayBuffer('texte')).toBeNull();
    expect(toArrayBuffer({})).toBeNull();
  });
  it('relais explicites en wss://', () => {
    expect(NOSTR_RELAYS.length).toBeGreaterThanOrEqual(4);
    for (const r of NOSTR_RELAYS) expect(r.startsWith('wss://')).toBe(true);
  });
});

describe('net/lobbyAnnounce — liste publique', () => {
  const ok = { characters: new Set(['philippe', 'lepen']), tracks: new Set(['paris']) };
  const now = 1_800_000_000;
  const good = (over: Record<string, unknown> = {}): string =>
    JSON.stringify({ v: 1, code: 'ABCDE', name: 'Commission du Perchoir 42', host: 'philippe', track: 'paris', players: 2, max: 8, state: 'lobby', build: LOBBY_BUILD, ...over });

  it('noms générés uniquement', () => {
    let seed = 1;
    const rand = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 200; i++) expect(isGeneratedRoomName(generateRoomName(rand))).toBe(true);
    expect(isGeneratedRoomName('Commission du Perchoir 42')).toBe(true);
    expect(isGeneratedRoomName('<img src=x onerror=alert(1)> 4')).toBe(false);
    expect(isGeneratedRoomName('Commission du Perchoir 042')).toBe(false);
    expect(isGeneratedRoomName('Commission du Perchoir 100')).toBe(false);
  });
  it('valide une annonce correcte', () => {
    const r = parseAnnouncement(good(), now - 5, now + 55, now, ok);
    expect(r).toMatchObject({ code: 'ABCDE', players: 2, max: 8, state: 'lobby', at: now - 5 });
  });
  it('accepte un salon de 12 places, plein ou non', () => {
    for (const players of [9, 12]) expect(parseAnnouncement(good({ players, max: 12 }), now, null, now, ok)).toMatchObject({ players, max: 12 });
  });
  it('rejette tout champ hors liste blanche ou incohérent', () => {
    const bad: Record<string, unknown>[] = [
      { name: 'Salon libre' },
      { host: 'inconnu' },
      { track: 'atlantide' },
      { code: 'ABCDO' },
      { code: 'abcde' },
      { players: 9, max: 8 },
      { players: 0 },
      { max: 99 },
      { max: 13 },
      { state: 'open' },
      { build: 'p999' },
      { v: 2 },
    ];
    for (const b of bad) expect(parseAnnouncement(good(b), now, null, now, ok)).toBeNull();
    expect(parseAnnouncement('pas du json', now, null, now, ok)).toBeNull();
    expect(parseAnnouncement('[1,2]', now, null, now, ok)).toBeNull();
  });
  it('ignore les annonces périmées ou expirées', () => {
    expect(parseAnnouncement(good(), now - 120, null, now, ok)).toBeNull();
    expect(parseAnnouncement(good(), now - 5, now - 1, now, ok)).toBeNull();
    expect(parseAnnouncement(good(), now + 3600, null, now, ok)).toBeNull();
  });
  it('fusion par code (la plus récente gagne), salons ouverts en premier', () => {
    const m = new Map<string, PublicRoom>();
    const a = parseAnnouncement(good(), now - 10, null, now, ok)!;
    const a2 = parseAnnouncement(good({ players: 3 }), now - 2, null, now, ok)!;
    const b = parseAnnouncement(good({ code: 'FGHJK', state: 'racing' }), now - 1, null, now, ok)!;
    mergeRoom(m, a2);
    mergeRoom(m, a);
    mergeRoom(m, b);
    const list = sortedRooms(m, now, 10);
    expect(list.map((r) => r.code)).toEqual(['ABCDE', 'FGHJK']);
    expect(list[0].players).toBe(3);
  });
});
