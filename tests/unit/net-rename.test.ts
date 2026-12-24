/**
 * Changement de pseudo dans le salon : validation par l'hôte, J2 par défaut qui suit le J1, refus en course.
 * Hôte et invités reliés par un transport en mémoire (sans réseau).
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { NetSession, renamePlayer, type NetGameApi } from '../../src/net/NetSession';
import { encodeJson } from '../../src/net/protocol';
import type { NetTransport } from '../../src/net/transport';
import { NET_NAME_MAX } from '../../src/physics/tuning';

/** Pairs du salon en mémoire : livraison immédiate. */
function hub(): (id: string) => NetTransport {
  const all = new Map<string, NetTransport>();
  return (id) => {
    const t: NetTransport = {
      kind: 'test',
      selfId: id,
      join: async () => {
        for (const [o, x] of all) {
          x.onPeerJoin(id);
          t.onPeerJoin(o);
        }
        all.set(id, t);
      },
      onPeerJoin: () => {},
      onPeerLeave: () => {},
      onMessage: () => {},
      onError: () => {},
      onLog: () => {},
      diag: () => ({ strategies: [], relaysOpen: 0, relaysTotal: 0 }),
      send: (peer, ch, data, len) => {
        for (const [o, x] of [...all]) if (o !== id && (peer === null || peer === o)) x.onMessage(id, data.slice(0, len ?? data.byteLength), ch);
      },
      fastOpen: () => true,
      close: () => void all.delete(id),
      stats: { bytesOut: 0, bytesIn: 0 } as NetTransport['stats'],
    };
    return t;
  };
}

const game = { notify() {}, net: null } as unknown as NetGameApi;
const settings = { trackId: 'test', laps: 1, difficulty: '150cc' as const, bots: true };
const open: NetSession[] = [];

async function salon(): Promise<{ host: NetSession; a: NetSession; b: NetSession; rawA: NetTransport }> {
  const make = hub();
  const rawA = make('A');
  const host = new NetSession('host', 'ABCDE', make('H'), game, 'Hôtesse', 'philippe', settings);
  const a = new NetSession('client', 'ABCDE', rawA, game, 'Alice', 'attal', settings);
  const b = new NetSession('client', 'ABCDE', make('B'), game, 'Bob', 'bardella', settings);
  open.push(host, a, b);
  for (const s of open) await s.start();
  return { host, a, b, rawA };
}

const names = (s: NetSession): (string | undefined)[] => s.state.players.flatMap((p) => (p.duo ? [p.name, p.duo.name] : [p.name]));

describe('net — changer de pseudo dans le salon', () => {
  beforeAll(() => {
    vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} });
  });
  afterEach(() => {
    for (const s of open.splice(0)) s.close();
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it('hôte et invité se renomment, tout le monde le voit', async () => {
    const { host, a, b } = await salon();
    expect(names(host)).toEqual(['Hôtesse', 'Alice', 'Bob']);
    expect(host.setName('Marianne')).toBe(true);
    expect(a.setName('  Zoé   L ')).toBe(true);
    for (const s of [host, a, b]) expect(names(s)).toEqual(['Marianne', 'Zoé L', 'Bob']);
    // Doublons permis, comme à l'entrée dans le salon.
    b.setName('Marianne');
    expect(names(host)).toEqual(['Marianne', 'Zoé L', 'Marianne']);
    // Trop court : nom tiré au sort, comme à l'accueil, identique chez tous.
    a.setName('');
    expect(names(host)[1]).toMatch(/^Député·e n°/);
    expect(names(b)).toEqual(names(host));
  });

  it('l’hôte valide le pseudo reçu et ne renomme que l’expéditeur', async () => {
    const { host, b, rawA } = await salon();
    const send = (m: unknown): void => rawA.send('H', 'rel', encodeJson(m));
    send({ t: 'name', name: 'x'.repeat(5000), s: 0 });
    expect(names(host)).toEqual(['Hôtesse', 'x'.repeat(NET_NAME_MAX), 'Bob']);
    send({ t: 'name', name: 'Pirate', s: 0, id: 'B', peer: 'H' });
    expect(names(host)).toEqual(['Hôtesse', 'Pirate', 'Bob']);
    // Types invalides, place inconnue, J2 absent : rien ne change.
    for (const m of [{ name: 42 }, { name: { a: 1 } }, {}, { name: 'Autre', s: 7 }, { name: 'Autre', s: '1' }, { name: 'Autre', s: 1 }]) send({ t: 'name', ...m });
    expect(names(host)).toEqual(['Hôtesse', 'Pirate', 'Bob']);
    expect(names(b)).toEqual(names(host));
  });

  it('J2 par défaut : suit J1, sauf s’il a saisi son pseudo ; vide = retour au défaut', async () => {
    const { host, a, b } = await salon();
    for (const [s, i] of [[host, 0], [a, 1]] as const) {
      s.setDuo(true);
      s.setName('Marianne');
      expect(b.state.players[i].duo?.name).toBe('Marianne (J2)');
      s.setName('Zoé', 1);
      s.setName('Jeanne');
      expect([b.state.players[i].name, b.state.players[i].duo?.name]).toEqual(['Jeanne', 'Zoé']);
      s.setName('', 1);
      expect(b.state.players[i].duo?.name).toBe('Jeanne (J2)');
      s.setName('Léa');
      expect(b.state.players[i].duo?.name).toBe('Léa (J2)');
      expect(s.state.players[i].duo?.name).toBe('Léa (J2)');
    }
  });

  it('refusé pendant une course, même si l’invité insiste', async () => {
    const { host, a, rawA } = await salon();
    host.state.inRace = true;
    host.broadcastState();
    expect(host.canRename).toBe(false);
    expect(host.setName('Marianne')).toBe(false);
    expect(a.setName('Zoé')).toBe(false);
    rawA.send('H', 'rel', encodeJson({ t: 'name', name: 'Zoé', s: 0 }));
    expect(names(host)).toEqual(['Hôtesse', 'Alice', 'Bob']);
  });

  it('renamePlayer : sans J2, la place 1 est refusée', () => {
    const p = { name: 'Bob', duo: null };
    expect(renamePlayer(p, 'Zoé', 1)).toBe(false);
    expect(renamePlayer(p, 'Zoé')).toBe(true);
    expect(p.name).toBe('Zoé');
  });
});
