/**
 * En ligne à 2 joueurs sur un même poste (protocole v2) : INPUT multi-slots, places du salon, permutation des ids,
 * ack par pair et prédiction/réconciliation des DEUX karts locaux (hôte et client simulés en mémoire).
 */
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import type { KartInput } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import {
  INPUT_PACKET_BYTES,
  MSG_INPUT,
  createDecodedInputs,
  decodeInputs,
  encodeInputs,
  inputPacketBytes,
  neutralInput,
} from '../../src/net/protocol';
import { ClientRaceDriver, HostRaceDriver, swapId, type NetLink } from '../../src/net/NetRace';
import { canAddDuo, defaultDuoName, expandSeats, localPermutation, seatCount, takenChars, type SeatPlayer } from '../../src/net/seats';
import { sanitizeDuoName, versionMismatchText } from '../../src/net/NetSession';
import { roomId } from '../../src/net/roomCode';
import { LOBBY_BUILD } from '../../src/net/lobbyAnnounce';
import * as T from '../../src/physics/tuning';
import { ringTrack } from './helpers/ringTrack';

const inp = (steer: number, throttle: number, extra: Partial<KartInput> = {}): KartInput => ({ ...neutralInput(), steer, throttle, ...extra });

describe('net/protocol v2 — INPUT multi-karts', () => {
  it('1 ou 2 slots, id global par slot, redondance conservée', () => {
    const h0 = [inp(-1, 1), inp(-0.5, 1, { drift: true }), inp(0, 0.5), inp(0.5, 0, { trick: true, trickDir: 'backflip' })];
    const h1 = [inp(1, 0, { useItem: true }), inp(0.25, 0.25), inp(0, 1, { useSignature: true }), inp(-1, 0)];
    const buf = new ArrayBuffer(64);
    const len = encodeInputs(buf, 500, [3, 4], 2, (s, i) => (s === 0 ? h0[i] : h1[i]) ?? null);
    expect(len).toBe(inputPacketBytes(2));
    expect(new Uint8Array(buf)[0]).toBe(MSG_INPUT);
    const out = createDecodedInputs();
    expect(decodeInputs(buf.slice(0, len), out)).toBe(true);
    expect(out.tick).toBe(500);
    expect(out.slots).toBe(2);
    expect(out.count).toBe(T.NET_INPUT_REDUNDANCY);
    expect(out.kartIds.slice(0, 2)).toEqual([3, 4]);
    for (let i = 0; i < 4; i++) {
      expect(out.inputs[0][i].steer).toBeCloseTo(h0[i].steer, 1);
      expect(out.inputs[0][i].drift).toBe(h0[i].drift);
      expect(out.inputs[0][i].trickDir).toBe(h0[i].trickDir);
      expect(out.inputs[1][i].steer).toBeCloseTo(h1[i].steer, 1);
      expect(out.inputs[1][i].useItem).toBe(h1[i].useItem);
      expect(out.inputs[1][i].useSignature).toBe(h1[i].useSignature);
    }
    // 1 slot : taille historique d'un poste solo.
    const len1 = encodeInputs(buf, 9, [2], 1, (_s, i) => h0[i] ?? null);
    expect(len1).toBe(INPUT_PACKET_BYTES);
    expect(decodeInputs(buf.slice(0, len1), out)).toBe(true);
    expect(out.slots).toBe(1);
    expect(out.kartIds[0]).toBe(2);
  });

  it('historique court (début de course) : n < redondance, trous du slot 2 écrits neutres', () => {
    const buf = new ArrayBuffer(64);
    const len = encodeInputs(buf, 2, [1, 2], 2, (s, i) => (i < 2 && (s === 0 || i === 0) ? inp(0.5, 1) : null));
    expect(len).toBe(7 + 2 * (1 + 2 * 4));
    const out = createDecodedInputs();
    expect(decodeInputs(buf.slice(0, len), out)).toBe(true);
    expect(out.count).toBe(2);
    expect(out.inputs[1][1].throttle).toBe(0);
  });

  it('rejette : 0 ou 3 slots, tronqué, redondance excessive', () => {
    const out = createDecodedInputs();
    expect(decodeInputs(new Uint8Array([MSG_INPUT, 0, 0, 0, 1, 0, 0]).buffer, out)).toBe(false);
    expect(decodeInputs(new Uint8Array([MSG_INPUT, 0, 0, 0, 1, 3, 0, 1, 2, 3]).buffer, out)).toBe(false);
    expect(decodeInputs(new Uint8Array([MSG_INPUT, 0, 0, 0, 1, 2, 1, 1, 0, 0, 0, 0]).buffer, out)).toBe(false);
    expect(decodeInputs(new Uint8Array([MSG_INPUT, 0, 0, 0, 1, 1, 5]).buffer, out)).toBe(false);
  });

  it('version : protocole v27, rooms dans un espace de noms figé, annonces p27, message « rechargez la page »', () => {
    expect(T.NET_PROTOCOL_VERSION).toBe(27);
    expect(roomId('ABCDE')).toBe(`elysee-kart/v${T.NET_ROOM_NAMESPACE}/ABCDE`);
    expect(LOBBY_BUILD).toBe('p27');
    expect(versionMismatchText(8, 7)).toContain('Rechargez la page');
    expect(versionMismatchText(4, 5)).toContain('ancienne version');
  });
});

describe('net/seats — places du salon', () => {
  const players: SeatPlayer[] = [
    { id: 'H', name: 'Hôte', char: 'philippe', host: true, duo: { name: 'Hôte (J2)', char: 'bardella' } },
    { id: 'A', name: 'Alice', char: 'attal', host: false },
    { id: 'B', name: 'Bob', char: 'melenchon', host: false, duo: { name: 'Bob (J2)', char: 'zemmour' } },
  ];
  it('un poste à 2 compte pour 2 places ; ordre global = poste par poste, J1 puis J2', () => {
    expect(seatCount(players)).toBe(5);
    const seats = expandSeats(players, 8);
    expect(seats.map((s) => `${s.peerId}${s.local}`)).toEqual(['H0', 'H1', 'A0', 'B0', 'B1']);
    expect(seats[1].name).toBe('Hôte (J2)');
    expect(expandSeats(players, 4)).toHaveLength(4);
  });
  it('pilotes uniques J2 compris, places max respectées', () => {
    expect([...takenChars(players)].sort()).toEqual(['attal', 'bardella', 'melenchon', 'philippe', 'zemmour']);
    expect(takenChars(players, 'B', 1).has('zemmour')).toBe(false);
    expect(takenChars(players, 'B', 1).has('melenchon')).toBe(true);
    expect(canAddDuo(players, 'A', 8)).toBe(true); // 5 + 1 ≤ 8
    expect(canAddDuo(players, 'A', 5)).toBe(false);
    expect(canAddDuo(players, 'B', 5)).toBe(true); // déjà en duo
    const full: SeatPlayer[] = [];
    for (let i = 0; i < 7; i++) full.push({ id: `P${i}`, name: `P${i}`, char: `c${i}`, host: i === 0 });
    expect(canAddDuo(full, 'P3', 8)).toBe(true); // 7 + 1 = 8
    full.push({ id: 'P7', name: 'P7', char: 'c7', host: false });
    expect(canAddDuo(full, 'P3', 8)).toBe(false);
  });
  it('pseudo du J2 : « <pseudo> (J2) » par défaut, ≤ NET_NAME_MAX caractères', () => {
    expect(defaultDuoName('Alice')).toBe('Alice (J2)');
    expect(defaultDuoName('Maximilienne').length).toBeLessThanOrEqual(T.NET_NAME_MAX);
    expect(defaultDuoName('Maximilienne').endsWith('(J2)')).toBe(true);
    expect(sanitizeDuoName('  ', 'Bob')).toBe('Bob (J2)');
    expect(sanitizeDuoName('  Zoé   L ', 'Bob')).toBe('Zoé L');
  });
  it('permutation global ↔ local : mes karts = 0 et 1 ; un seul kart = swapId', () => {
    const p = localPermutation([3, 4], 8);
    expect(p.toGlobal.slice(0, 2)).toEqual([3, 4]);
    for (let g = 0; g < 8; g++) expect(p.toGlobal[p.toLocal[g]]).toBe(g);
    expect(new Set(p.toLocal).size).toBe(8);
    for (const me of [1, 3, 7]) {
      const q = localPermutation([me], 8);
      for (let i = 0; i < 8; i++) expect(q.toLocal[i]).toBe(swapId(i, me));
    }
  });
});

/* ─────────── Hôte + client simulés : un poste distant à 2 joueurs ─────────── */

interface Wire {
  now: number;
  toHost: ArrayBuffer[];
  toClient: ArrayBuffer[];
  ackSeen: number[];
}

function makeLinks(w: Wire): { host: NetLink; client: NetLink } {
  return {
    host: {
      sendFast: (_peer, buf, len) => {
        w.toClient.push(buf.slice(0, len));
        w.ackSeen.push(new DataView(buf).getUint32(5));
      },
      sendJson: () => {},
      rtt: () => 0,
      now: () => w.now,
    },
    client: {
      sendFast: (_peer, buf, len) => w.toHost.push(buf.slice(0, len)),
      sendJson: () => {},
      rtt: () => 0,
      now: () => w.now,
    },
  };
}

describe('net — poste distant à 2 joueurs (hôte autoritaire)', () => {
  it('les 2 karts du poste sont pilotés séparément, ack par pair, réconciliation des deux', () => {
    const chars = ['philippe', 'bardella', 'attal'];
    const track = ringTrack();
    // Hôte : J1 local (0), invité B avec 2 karts (1 = J1 de B, 2 = J2 de B), sans bots.
    const host = new RaceManager(new Scene(), track, { playerCharacterId: chars[0], coPlayerCharacterIds: chars.slice(1), difficulty: '150cc', bots: 0, seed: 7 });
    const w: Wire = { now: 0, toHost: [], toClient: [], ackSeen: [] };
    const links = makeLinks(w);
    const hd = new HostRaceDriver(host, [{ peerId: null, name: 'H' }, { peerId: 'B', name: 'B' }, { peerId: 'B', name: 'B (J2)' }], links.host, 0, undefined);
    expect(hd.localCount).toBe(1);
    // Client : course permutée (mes karts 1, 2 → ids locaux 0, 1).
    const perm = localPermutation([1, 2], 3);
    const localChars = perm.toGlobal.map((g) => chars[g]);
    const client = new RaceManager(new Scene(), ringTrack(), { playerCharacterId: localChars[0], coPlayerCharacterIds: localChars.slice(1), difficulty: '150cc', bots: 0, seed: 7 });
    const cd = new ClientRaceDriver(client, [1, 2], links.client, 0);
    expect(cd.localCount).toBe(2);
    expect(client.racers[0].character.id).toBe('bardella');
    expect(client.racers[1].character.id).toBe('attal');
    cd.applyPoses(host.karts.map((k) => [k.position.x, k.position.y, k.position.z, k.yaw]));

    const idle = neutralInput();
    const gas = inp(0, 1);
    const start = host.karts.map((k) => k.position.clone());
    const steps = Math.round((T.COUNTDOWN_LIGHTS * T.COUNTDOWN_STEP + 3) / T.FIXED_DT);
    for (let i = 0; i < steps; i++) {
      w.now += T.FIXED_DT * 1000;
      // Client : J1 accélère, J2 reste immobile.
      cd.step(T.FIXED_DT, gas, idle);
      for (const b of w.toHost.splice(0)) expect(hd.onInput('B', b)).toBe(true);
      hd.step(T.FIXED_DT, idle, null);
      for (const b of w.toClient.splice(0)) cd.onSnapshot(b);
    }
    // Chez l'hôte : le kart 1 (J1 de B) roule ; le kart 2 (J2 de B) et l'hôte (input neutre) restent sur la grille
    // (à une bousculade près : le J1 démarre derrière eux).
    expect(host.karts[1].speed).toBeGreaterThan(8);
    expect(host.karts[1].position.distanceTo(start[1])).toBeGreaterThan(15);
    const d1 = host.karts[1].position.distanceTo(start[1]);
    expect(host.karts[2].position.distanceTo(start[2])).toBeLessThan(d1 * 0.6);
    expect(host.karts[0].position.distanceTo(start[0])).toBeLessThan(d1 * 0.6);
    // Ack par pair : un seul ack par snapshot, croissant, proche du tick client.
    expect(w.ackSeen.length).toBeGreaterThan(50);
    expect(w.ackSeen[w.ackSeen.length - 1]).toBeGreaterThan(w.ackSeen[10]);
    // Prédiction : les deux karts locaux suivent l'hôte (réconciliation sans écart notable).
    for (let l = 0; l < 2; l++) {
      const g = perm.toGlobal[l];
      const d = client.karts[l].position.distanceTo(host.karts[g].position);
      expect(d, `kart local ${l} ≈ kart hôte ${g}`).toBeLessThan(1.5);
    }
    expect(client.karts[0].speed).toBeGreaterThan(8);
    expect(cd.reconcilers).toHaveLength(2);
    expect(cd.debug.reconcileError).toBeLessThan(1.5);
    // L'hôte (global 0) est interpolé côté client à sa place locale.
    expect(client.karts[perm.toLocal[0]].position.distanceTo(host.karts[0].position)).toBeLessThan(2);
  });

  it('un pair ne peut pas piloter un kart qui n’est pas à lui', () => {
    const chars = ['philippe', 'bardella', 'attal'];
    const host = new RaceManager(new Scene(), ringTrack(), { playerCharacterId: chars[0], coPlayerCharacterIds: chars.slice(1), difficulty: '150cc', bots: 0 });
    const w: Wire = { now: 1, toHost: [], toClient: [], ackSeen: [] };
    const hd = new HostRaceDriver(host, [{ peerId: null, name: 'H' }, { peerId: 'A', name: 'A' }, { peerId: 'B', name: 'B' }], makeLinks(w).host, 0, undefined);
    const buf = new ArrayBuffer(64);
    const len = encodeInputs(buf, 1, [2], 1, () => inp(0, 1));
    expect(hd.onInput('A', buf.slice(0, len))).toBe(false); // kart 2 = B
    expect(hd.onInput('B', buf.slice(0, len))).toBe(true);
    const len0 = encodeInputs(buf, 2, [0], 1, () => inp(0, 1));
    expect(hd.onInput('B', buf.slice(0, len0))).toBe(false); // kart de l'hôte
  });

  it('hôte à 2 joueurs : J2 = kart 1 piloté par l’input local 2 ; déconnexion d’un poste à 2 → 2 stagiaires', () => {
    const chars = ['philippe', 'bardella', 'attal', 'melenchon'];
    const host = new RaceManager(new Scene(), ringTrack(), { playerCharacterId: chars[0], coPlayerCharacterIds: chars.slice(1), difficulty: '150cc', bots: 0, skipCountdown: true });
    const w: Wire = { now: 1, toHost: [], toClient: [], ackSeen: [] };
    const hd = new HostRaceDriver(host, [{ peerId: null, name: 'H' }, { peerId: null, name: 'H (J2)' }, { peerId: 'B', name: 'B' }, { peerId: 'B', name: 'B2' }], makeLinks(w).host, 0, undefined);
    expect(hd.localCount).toBe(2);
    const idle = neutralInput();
    const gas = inp(0, 1);
    for (let i = 0; i < Math.round(2 / T.FIXED_DT); i++) hd.step(T.FIXED_DT, idle, gas);
    expect(host.karts[1].speed).toBeGreaterThan(5);
    expect(Math.abs(host.karts[0].speed)).toBeLessThan(0.5);
    expect(hd.peerLeft('B')).toBe(2);
    expect(hd.isBot(2)).toBe(true);
    expect(hd.isBot(3)).toBe(true);
    expect(hd.isBot(1)).toBe(false);
  });
});
