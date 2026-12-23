/** En ligne : cause du lag affichée au joueur, conseil d'hôte au salon. */
import { describe, expect, it } from 'vitest';
import { LagMonitor, betterHost, devicePower, parsePower, type LinkSample } from '../../src/net/health';
import { NET_LAG_CLEAR_S, NET_LAG_SHOW_S } from '../../src/physics/tuning';

const fine: LinkSample = { rtt: 20, jitter: 0.01, hostRate: 1, hostSaysSlow: false, relayed: false, clogged: false };
const second = (m: LagMonitor, l: Partial<LinkSample> = {}, frameMs = 16.7, budget = 16.7): void => {
  for (let t = 0; t < 1000; t += frameMs) m.frame(frameMs, budget);
  m.second({ ...fine, ...l });
};

describe('cause du lag', () => {
  it('rien à signaler, y compris à 30 images par seconde régulières', () => {
    const m = new LagMonitor();
    for (let i = 0; i < 5; i++) second(m);
    for (let i = 0; i < 5; i++) second(m, {}, 33.3, 33.3);
    expect(m.cause).toBe('');
  });

  it.each([
    ['network', { jitter: 0.2 }],
    ['network', { rtt: 300 }],
    ['network', { clogged: true }],
    ['host', { hostRate: 0.7 }],
    ['host', { hostSaysSlow: true, jitter: 0.2 }],
  ] as const)('%s : %o', (cause, l) => {
    const m = new LagMonitor();
    for (let i = 1; i < NET_LAG_SHOW_S; i++) second(m, l);
    expect(m.cause).toBe('');
    second(m, l);
    expect(m.cause).toBe(cause);
    for (let i = 1; i < NET_LAG_CLEAR_S; i++) second(m);
    expect(m.cause).toBe(cause);
    second(m);
    expect(m.cause).toBe('');
  });

  it('un appareil lent passe avant le réseau, dont il fausse la mesure', () => {
    const m = new LagMonitor();
    for (let i = 0; i < 3; i++) second(m, { jitter: 0.2 }, 40);
    expect(m.cause).toBe('device');
  });

  it('relais : sa latence normale n’est pas un défaut', () => {
    const m = new LagMonitor();
    for (let i = 0; i < 4; i++) second(m, { relayed: true, rtt: 450, jitter: 0.3 });
    expect(m.cause).toBe('');
  });
});

describe('qui devrait créer le salon', () => {
  it('puissance d’un poste', () => {
    expect(devicePower(true, 8)).toBe(0);
    expect(devicePower(false, 4)).toBe(1);
    expect(devicePower(false, 8)).toBe(2);
    expect(devicePower(false, undefined)).toBe(2);
    expect(devicePower(false, 8, 32)).toBe(1);
    expect(devicePower(false, 8, 29.9, 30)).toBe(2); // limité à 30 par choix
    expect(parsePower(7)).toBeUndefined();
  });

  it('conseil', () => {
    const p = (name: string, host: boolean, power?: 0 | 1 | 2) => ({ name, host, power });
    expect(betterHost([p('A', true, 2), p('B', false, 2)])).toBeNull();
    expect(betterHost([p('A', true, 0), p('B', false, 0), p('C', false, 2)])).toBe('C');
    expect(betterHost([p('A', true, 1), p('B', false, 2)])).toBe('B');
    expect(betterHost([p('A', true, 0), p('B', false, 1)])).toBe('');
    expect(betterHost([p('A', true, 1), p('B', false, 1)])).toBeNull();
    expect(betterHost([p('A', true), p('B', false, 2)])).toBeNull(); // hôte plus ancien
  });
});
