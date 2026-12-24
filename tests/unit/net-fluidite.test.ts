/**
 * Fluidité chez l'invité (retour joueur : « ça saccade, resynchronise bizarrement, même avec les deux sur le même wifi »).
 * Vrais pilotes d'hôte et d'invité, réseau simulé, temps virtuel, graines fixes : même résultat sur toute machine.
 */
import { describe, expect, it } from 'vitest';
import { createTrack as createParis } from '../../src/track/cities/paris';
import { PROFILES, simulate, type NetProfile, type NetReport } from './helpers/netSim';
import { ringTrack } from './helpers/ringTrack';

const profile = (name: string): NetProfile => PROFILES.find((p) => p.name === name)!;
const ring = (name: string, seed = 1, seconds = 30): NetReport => simulate(profile(name), { track: () => ringTrack(90), seed, seconds });

describe('le kart de l’invité avance sans à-coup', () => {
  // `pulled` : mètres de correction par minute (85 à 390 avant le correctif) ; `refJerks` : chocs et bosses, vus aussi chez l'hôte.
  it.each([
    ['Wi-Fi propre', 40],
    ['Wi-Fi ordinaire', 45],
    ['Wi-Fi à rafales', 45],
    ['relais', 130],
    ['hôte 60 / invité 120', 45],
    ['hôte 120 / invité 45', 45],
    ['dérive 200 ppm', 40],
    ['hôte : image de 120 ms / 5 s', 45],
    ['invité : image de 120 ms / 5 s', 60],
  ] as const)('%s', (name, pulled) => {
    const r = ring(name);
    expect(r.snaps).toBe(0);
    expect(r.pulled).toBeLessThan(pulled);
    expect(r.maxJerk).toBeLessThan(0.5);
    // Réactivité chez les autres : l'hôte ne garde que quelques ticks d'avance (relais : un envoi toutes les 90 ms).
    expect(r.queue).toBeLessThan(name === 'relais' ? 12 : 6);
  });

  it.each([
    ['relais → direct', 'relais', 'Wi-Fi ordinaire'],
    ['direct → relais', 'Wi-Fi ordinaire', 'relais'],
  ])('%s en pleine course : aucun saut, ni pour lui ni pour les autres', (_n, a, b) => {
    const r = simulate(profile(a), { track: () => ringTrack(90), seed: 1, seconds: 30, change: { at: 10, to: profile(b) } });
    expect(r.snaps).toBe(0);
    expect(r.maxJerk).toBeLessThan(0.5);
    expect(r.otherMaxJerk).toBeLessThan(2); // 2,5 à 3,4 m avant
  });

  // Graines qui faisaient sauter le kart de l'invité de 3 à 8 m : choc avec un kart qui ne reculait pas, ou vu par l'hôte seul.
  it.each([
    ['Wi-Fi ordinaire', 7, null],
    ['Wi-Fi à rafales', 17, null],
    ['Wi-Fi à rafales', 24, null],
    ['relais', 5, 'Wi-Fi ordinaire'],
    ['relais', 38, 'Wi-Fi ordinaire'],
  ] as const)('chocs en peloton, %s, graine %i (puis %s) : aucun saut', (name, seed, to) => {
    const r = simulate(profile(name), { track: () => ringTrack(90), seed, seconds: 30, change: to ? { at: 10, to: profile(to) } : undefined });
    expect(r.snaps).toBe(0);
    expect(r.maxJerk).toBeLessThan(0.4);
    expect(r.otherMaxJerk).toBeLessThan(0.8); // les autres reculaient de 2 à 4 m après un blocage
  });

  it('replacé sur la piste par l’hôte seul : le kart y est remis d’un coup, sans glisser', () => {
    let at = 0;
    let far = 0;
    const r = simulate(profile('Wi-Fi ordinaire'), {
      track: () => ringTrack(90),
      seed: 2,
      seconds: 12,
      onFrame: ({ t, host, client }) => {
        const k = host.karts[1];
        if (!at && t > 10_000) {
          at = t;
          k.position.applyAxisAngle(k.position.clone().set(0, 1, 0), -15 / 90); // 15 m en arrière sur l'anneau
          k.resetToTrack();
        } else if (at && t > at + 250 && k.respawnTime > 0) far = Math.max(far, k.position.distanceTo(client.karts[0].position));
      },
    });
    expect(at).toBeGreaterThan(0);
    expect(r.snaps).toBeGreaterThan(0);
    expect(far).toBeLessThan(4);
  });

  it('blocages du Wi-Fi : les autres karts ne se figent presque plus', () => {
    expect(ring('Wi-Fi à rafales', 2).frozen).toBeLessThan(150); // ms par minute
  });

  it('un kart au contact est solide, à sa vraie place', () => {
    expect(ring('Wi-Fi propre', 2).overlap).toBeLessThan(200); // ms par minute
  });
});

describe('ville avec circulation', () => {
  it('l’hôte et l’invité heurtent les mêmes voitures, au même endroit', () => {
    let far = 0;
    const r = simulate(profile('Wi-Fi ordinaire'), {
      track: createParis,
      seed: 1,
      seconds: 25,
      onFrame: ({ host, client }) => {
        const a = host.track.movingObstacles![0].position;
        const b = client.track.movingObstacles![0].position;
        far = Math.max(far, a.distanceTo(b));
      },
    });
    expect(far).toBeLessThan(3); // l'avance de l'invité, à 13 m/s ; des dizaines de mètres avant
    expect(r.snaps).toBe(0);
    expect(r.pulled).toBeLessThan(45);
  }, 60_000);
});
