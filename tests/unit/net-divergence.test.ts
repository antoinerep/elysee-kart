/**
 * Les deux postes ne racontent pas deux courses différentes. Liaison coupée : le kart de l'invité ralentit comme chez l'hôte
 * au lieu de rouler seul pendant 15 s. Liaison intacte mais écart qui ne se referme pas : recalage, quelle que soit la cause.
 */
import { describe, expect, it } from 'vitest';
import { NET_DIVERGE_TIME } from '../../src/physics/tuning';
import { createCorrection, type Reconciler } from '../../src/net/reconcile';
import { PROFILES, simulate, type NetProfile, type SimOptions } from './helpers/netSim';
import { ringTrack } from './helpers/ringTrack';

const wifi: NetProfile = PROFILES.find((p) => p.name === 'Wi-Fi ordinaire')!;
/** Feux et mise en route du banc, avant le début de la mesure (ms). */
const START = 300;

/** Écart (m) entre le kart de l'invité chez l'hôte et chez lui, à chaque image, `t` en secondes de course. */
function gaps(o: Partial<SimOptions> & { seconds: number }, meddle?: (t: number, rec: Reconciler, move: (m: number) => void) => void): { t: number; gap: number }[] {
  const out: { t: number; gap: number }[] = [];
  let go = 0;
  simulate(wifi, {
    track: () => ringTrack(90),
    seed: 1,
    bots: 1,
    ...o,
    onFrame: ({ t, host, client, cd }) => {
      if (!go && host.phase === 'racing') go = t;
      if (!go) return;
      const a = host.karts[1].position;
      const b = client.karts[0].position;
      const s = (t - go) / 1000;
      meddle?.(s, cd.reconcilers[0], (m) => void b.applyAxisAngle(b.clone().set(0, 1, 0), -m / 90));
      out.push({ t: s, gap: Math.hypot(a.x - b.x, a.z - b.z) });
    },
  });
  return out;
}
const worst = (g: { t: number; gap: number }[], from: number, to: number): number => Math.max(...g.filter((x) => x.t >= from && x.t < to).map((x) => x.gap));

describe('liaison coupée', () => {
  // Mesure commencée 1 s après le départ : coupure de 6 s à 6 + durée.
  it('15 s sans un paquet : l’écart reste borné, puis disparaît au retour', () => {
    const g = gaps({ seconds: 27, outage: { at: 5, ms: 15_000, way: 'both', lost: true } });
    expect(worst(g, 6, 21)).toBeGreaterThan(10); // la coupure a bien lieu
    expect(worst(g, 6, 21)).toBeLessThan(60); // 173 m quand le kart continuait plein gaz
    expect(worst(g, 21.5, 27)).toBeLessThan(8);
  });

  it('3 s : le kart revient en glissant, sans saut de 40 m', () => {
    const g = gaps({ seconds: 14, outage: { at: 5, ms: 3000, way: 'both', lost: true } });
    expect(worst(g, 6, 9)).toBeLessThan(28); // 38 m
    expect(worst(g, 10.5, 14)).toBeLessThan(8);
  });

  it('commandes coupées seules : l’hôte ne demande pas à l’invité d’accélérer', () => {
    const leads: number[] = [];
    simulate(wifi, {
      track: () => ringTrack(90), seed: 1, bots: 1, seconds: 14, outage: { at: 5, ms: 8000, way: 'toHost', lost: true },
      onFrame: ({ t, cd }) => void (t > START + 10_000 && t < START + 16_000 && leads.push(cd.rate)),
    });
    expect(leads.length).toBeGreaterThan(100);
    expect(Math.max(...leads)).toBeLessThanOrEqual(1);
  });
});

describe('garde-fou : un écart qui dure est effacé, quelle que soit la cause', () => {
  const AT = 6;
  const check = (g: { t: number; gap: number }[]): void => {
    expect(worst(g, AT, AT + 0.5)).toBeGreaterThan(10);
    expect(worst(g, AT + NET_DIVERGE_TIME + 0.5, 14)).toBeLessThan(8);
  };

  it('écart impossible à mesurer (tick acquitté inconnu)', () => {
    let done = false;
    check(gaps({ seconds: 13 }, (t, rec, move) => {
      if (t < AT) return;
      for (const h of (rec as unknown as { hist: { tick: number }[] }).hist) h.tick = -1;
      if (!done) move(15);
      done = true;
    }));
  });

  it('écart mesuré, mais jamais rattrapé', () => {
    let done = false;
    check(gaps({ seconds: 13 }, (t, rec, move) => {
      if (t < AT || done) return;
      done = true;
      move(15);
      rec.step = (_dt, out) => void Object.assign(out, createCorrection());
    }));
  });
});
