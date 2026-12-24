/** Bilan réseau de fin de course : la bonne cause, et rien de personnel. */
import { describe, expect, it } from 'vitest';
import type { LagCause } from '../../src/net/health';
import type { NetRaceDebug } from '../../src/net/NetRace';
import { RaceReport } from '../../src/net/report';
import type { PeerPath } from '../../src/net/transport';

const debug = (d: Partial<NetRaceDebug> = {}): NetRaceDebug => ({ tick: 0, snapshotsSent: 0, snapshotsReceived: 0, lastSnapshotBytes: 0, reconcileError: 0, corrections: 6, snaps: 1, started: true, ...d });

/** `s` secondes de course ; `each` : images longues (ms) et silences du réseau (ms) de chaque seconde. */
function race(host: boolean, s: number, each: (i: number) => { frame?: number; gap?: number; cause?: LagCause; path?: PeerPath }, d?: Partial<NetRaceDebug>): RaceReport {
  const r = new RaceReport(host);
  let now = 0;
  for (let i = 0; i < s; i++) {
    const e = each(i);
    for (let f = 0; f < 60; f++) r.frame(f === 30 ? (e.frame ?? 16.7) : 16.7);
    for (let k = 0; k < 30; k++) r.packet('secret-peer-id', (now += k === 10 ? (e.gap ?? 33) : 33));
    r.second({ dt: 1, rtt: 10 + i, jitter: 0.008, path: e.path ?? 'direct', cause: e.cause ?? '' }, debug(d));
  }
  return r;
}

describe('bilan réseau', () => {
  it('distingue réseau, appareil et hôte', () => {
    expect(race(false, 60, () => ({})).verdict).toBe('ok');
    expect(race(false, 60, (i) => ({ gap: i % 4 ? 33 : 200 })).verdict).toBe('network');
    // Page figée : le silence n'est que sa conséquence.
    expect(race(false, 60, (i) => (i % 4 ? {} : { frame: 220, gap: 230 })).verdict).toBe('device');
    expect(race(false, 60, (i) => ({ cause: i % 5 ? '' : 'host' })).verdict).toBe('host');
    expect(race(false, 60, (i) => (i === 7 ? { gap: 300 } : {})).verdict).toBe('ok'); // un incident isolé
    // Relais : 200 ms entre deux envois, c'est son rythme.
    expect(race(false, 60, () => ({ path: 'relay', gap: 250 })).verdict).toBe('ok');
  });

  it('texte à copier : mesures de l’invité et de l’hôte, sans donnée personnelle', () => {
    const g = race(false, 60, (i) => ({ path: i < 15 ? 'relay' : 'direct', frame: i === 3 ? 90 : 16 })).text();
    expect(g).toContain('Bilan réseau Élysée Kart (invité)');
    expect(g).toContain('Liaison : directe 75 % + par relais public (plus lente) 25 %');
    expect(g).toContain('Images : 60 par seconde · la plus longue : 90 ms');
    expect(g).toContain('Corrections de votre kart : 6,0 par minute · replacements : 1');
    const h = race(true, 10, () => ({}), { inputsMissing: 12, inputsDropped: 3 }).text();
    expect(h).toContain('(hôte)');
    expect(h).toContain('Commandes des invités : 12 en retard · 3 sautées · 0 recalages');
    for (const x of [g, h]) expect(x).not.toContain('secret');
  });

  it('arrivé, au tableau final : attendre un retardataire ne fait pas passer l’appareil pour lent', () => {
    const r = race(false, 30, () => ({}));
    for (let i = 0; i < 60; i++) {
      r.packet('a', 1e6 + i * 1000);
      r.second({ dt: 1, rtt: 10, jitter: 0, path: 'direct', cause: '' }, debug());
    }
    expect(r.verdict).toBe('ok');
    expect(r.text()).toContain('Images : 60 par seconde');
    expect(r.text()).toContain('(sur 30 s)');
  });

  it('pause et feux : ni images ni silence comptés', () => {
    const r = race(false, 10, () => ({}));
    for (let i = 0; i < 500; i++) r.frame(400);
    r.idle();
    r.packet('a', 1e9);
    r.second({ dt: 1, rtt: 10, jitter: 0, path: 'direct', cause: '' }, debug());
    expect(r.verdict).toBe('ok');
    expect(r.text()).not.toContain('400 ms');
  });
});
