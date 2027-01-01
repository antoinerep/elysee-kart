/**
 * Retour PO : « sur toutes les maps, des turbos dans les passages secrets qui ne raccourcissent pas
 * beaucoup » (docs/SHORTCUTS.md). Pour chaque circuit (hors Paris, traité à part) :
 *  - gain réel du raccourci (kart 150cc, meilleur pilote simulé, cf. helpers/shortcutGain) dans
 *    [1,0 ; 1,8] s (tolérance ±0,1 s), raccourci jamais dominant (< 2 s), sauf Marseille (plafond 2,5 s, voir CASES) ;
 *  - pads de boost présents sur le tracé conseillé là où ils ont été ajoutés (essai : aucun, etc.) ;
 *  - passage sans mur ni respawn, portes de checkpoint franchies dans l'ordre (pads hors portes) ;
 *  - mêmes garanties sur le miroir, Lyon de nuit et Hambourg sous la pluie ;
 *  - les pads de raccourci n'ajoutent aucun draw call (géométrie fusionnée au maillage `boostPads`) ;
 *  - Lyon, Lille, Rome, Marseille, Monistrol : le tracé suivi par un bot engagé dans le raccourci passe sur les pads, et un bot
 *    Élysée traverse la zone sans mur ni respawn.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { TrackData, TrackVariantId } from '../../src/core/types';
import { createTestTrack } from '../../src/track/testTrack';
import { createTrack as createLyon } from '../../src/track/cities/lyon';
import { createTrack as createHambourg } from '../../src/track/cities/hambourg';
import { createTrack as createLille } from '../../src/track/cities/lille';
import { createTrack as createRome } from '../../src/track/cities/rome';
import { createTrack as createBerlin } from '../../src/track/cities/berlin';
import { createTrack as createMarseille } from '../../src/track/cities/marseille';
import { createTrack as createMonistrol } from '../../src/track/cities/monistrol';
import { createTrack as createBruxelles } from '../../src/track/cities/bruxelles';
import { createTrack as createLondres } from '../../src/track/cities/londres';
import { createTrack as createVenise } from '../../src/track/cities/venise';
import { createTrack as createCaventou } from '../../src/track/cities/caventou';
import { createTrack as createStadtpark } from '../../src/track/cities/stadtpark';
import { createTrack as createSainteFoy } from '../../src/track/cities/saintefoy';
import { createTrack as createSaintQuentin } from '../../src/track/cities/saintquentin';
import { mirrorTrack } from '../../src/track/variants/mirror';
import { createBotBrain } from '../../src/ai/BotDriver';
import { getBotShortcuts } from '../../src/ai/shortcutPaths';
import { Kart } from '../../src/physics/Kart';
import { FIXED_DT } from '../../src/physics/tuning';
import { measureShortcut } from './helpers/shortcutGain';
import { makeContext, makeRacer, RealKartControl } from './aiHelpers';

interface Case {
  id: string;
  make: (variant?: TrackVariantId) => TrackData;
  /** Pads de boost ajoutés dans le passage (retour PO) ou déjà présents (Lyon). */
  pads: boolean;
  /** Variantes spéciales construites par la ville. */
  special?: TrackVariantId;
  /** Plafond de gain propre au circuit (défaut GAIN_MAX). */
  gainMax?: number;
}

const CASES: Case[] = [
  { id: 'essai', make: () => createTestTrack(), pads: false },
  { id: 'lyon', make: (v) => createLyon({ variant: v }), pads: true, special: 'night' },
  { id: 'hambourg', make: (v) => createHambourg({ variant: v }), pads: false, special: 'rain' },
  { id: 'lille', make: () => createLille(), pads: true },
  { id: 'rome', make: () => createRome(), pads: true },
  { id: 'berlin', make: () => createBerlin(), pads: false },
  // 2,40 s sans drift : au-dessus du plafond commun, pour que le passage soit gagnant (+0,21 s) face à un expert
  // qui enchaîne les mini-turbos sur la route (docs/SHORTCUTS.md § Marseille et Monistrol).
  { id: 'marseille', make: () => createMarseille(), pads: true, gainMax: 2.5 },
  { id: 'monistrol', make: () => createMonistrol(), pads: true },
  { id: 'bruxelles', make: () => createBruxelles(), pads: false },
  { id: 'londres', make: () => createLondres(), pads: false },
  { id: 'venise', make: () => createVenise(), pads: false },
  { id: 'caventou', make: () => createCaventou(), pads: true },
  { id: 'stadtpark', make: () => createStadtpark(), pads: true },
  { id: 'saintefoy', make: () => createSainteFoy(), pads: false },
  { id: 'saintquentin', make: () => createSaintQuentin(), pads: false },
];

/** Fourchette visée (docs/SHORTCUTS.md) : 1,0–1,8 s, tolérance de mesure ±0,1 s. */
const GAIN_MIN = 0.9;
const GAIN_MAX = 1.9;

function check(id: string, track: TrackData, pads: boolean, gainMax = GAIN_MAX): void {
  const m = measureShortcut(track);
  // eslint-disable-next-line no-console
  console.log(
    `[turbos ${id}] ${m.name} : principal ${m.mainTime.toFixed(2)} s, raccourci ${m.cutTime.toFixed(2)} s ⇒ gain ${m.gain.toFixed(2)} s · ` +
      `pads ${m.padSamples} pts · murs ${m.cut.wallHits} · portes ${m.gates.passed}/${m.gates.expected}`,
  );
  expect(m.cut.reached).toBe(true);
  expect(m.cut.respawns).toBe(0);
  expect(m.cut.wallHits).toBe(0);
  expect(m.gates.expected).toBeGreaterThan(0);
  expect(m.gates.passed).toBe(m.gates.expected);
  expect(m.gain).toBeGreaterThanOrEqual(GAIN_MIN);
  expect(m.gain).toBeLessThanOrEqual(gainMax);
  if (pads) {
    expect(m.padSamples).toBeGreaterThan(0);
    expect(m.cut.surfaces.has('boost')).toBe(true);
  } else {
    expect(m.padSamples).toBe(0);
  }
}

describe.each(CASES)('turbos des passages secrets — $id', ({ id, make, pads, special, gainMax }) => {
  it('normal : gain 1,0–1,8 s, pads présents si ajoutés, portes dans l’ordre', () => {
    check(id, make(), pads, gainMax);
  }, 60_000);

  // Le retournement est commun à toutes les villes, et ai-shortcuts.test.ts traverse chaque raccourci en miroir
  // (modèle de gain, mur, replacement, portes) : la mesure de gain n'est refaite ici que sur un circuit.
  if (id === 'lyon') {
    it('miroir : mêmes garanties', () => {
      check(`${id}:mirror`, mirrorTrack(make()), pads, gainMax);
    }, 60_000);
  }

  if (special) {
    it(`variante ${special} : mêmes garanties`, () => {
      check(`${id}:${special}`, make(special), pads, gainMax);
    }, 60_000);
  }
});

describe('pads de raccourci : rendu', () => {
  it('aucun draw call de plus : quads fusionnés dans l’unique maillage boostPads', () => {
    for (const make of [() => createLille(), () => createRome()]) {
      const t = make();
      const padsMesh = t.root.getObjectByName('boostPads') as THREE.Mesh;
      expect(padsMesh?.isMesh).toBe(true);
      let named = 0;
      t.root.traverse((o) => {
        if (o.name === 'boostPads') named++;
      });
      expect(named).toBe(1);
      // 3 pads de piste + 1 pad de raccourci, 8 tranches × 6 sommets chacun
      expect(padsMesh.geometry.getAttribute('position').count).toBe(4 * 8 * 6);
    }
  });
});

describe('bots Élysée : pads sur le tracé suivi, passage de la zone sans incident', () => {
  const BOT_CASES = [
    { id: 'lyon', make: () => createLyon() },
    { id: 'lille', make: () => createLille() },
    { id: 'rome', make: () => createRome() },
    { id: 'marseille', make: () => createMarseille() },
    { id: 'monistrol', make: () => createMonistrol() },
  ];
  it.each(BOT_CASES)('$id', ({ id, make }) => {
    const track = make();
    // 1) Le tracé que suit un bot engagé dans le raccourci (polyligne densifiée de shortcutPaths) passe sur les pads.
    const bsc = getBotShortcuts(track)[0];
    let onPad = 0;
    for (let i = 0; i < bsc.n; i++) if (track.sampleGround(bsc.xs[i], bsc.zs[i])?.surface === 'boost') onPad++;
    expect(onPad).toBeGreaterThan(0);
    // 2) Un bot Élysée traverse la zone (départ 150 m avant l'entrée) sans mur ni respawn.
    const sc = track.shortcuts?.[0];
    if (!sc) throw new Error('pas de raccourci');
    const L = track.length;
    const sIn = sc.entryT * L;
    let sOut = sc.exitT * L;
    if (sOut < sIn) sOut += L;
    const s0 = sIn - 150;
    const t0 = (((s0 / L) % 1) + 1) % 1;
    const p = track.centerline.getPointAt(t0);
    const ahead = track.centerline.getPointAt((t0 + 2 / L) % 1);
    const yaw = Math.atan2(ahead.x - p.x, ahead.z - p.z);
    const kart = new Kart(track, { difficulty: 'elysee' });
    kart.reset(p.setY(track.sampleGround(p.x, p.z)?.height ?? 0), yaw);
    kart.velocity.set(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(22);
    const racer = makeRacer(1, new RealKartControl(kart));
    racer.isPlayer = false;
    const ctx = makeContext(track, [racer], 'elysee');
    const brain = createBotBrain({ difficulty: 'elysee', lineOffset: 0, seed: 7, skill: 1 });
    let inside = false;
    let dist = 0;
    let prevT = kart.trackT;
    const walls0 = kart.wallHitCount;
    for (let i = 0; i < 30 * 120 && dist * L < sOut - s0 + 60; i++) {
      brain.update(FIXED_DT, racer, ctx);
      kart.step(FIXED_DT, racer.input);
      ctx.raceTime += FIXED_DT;
      let d = kart.trackT - prevT;
      if (d < -0.5) d += 1;
      if (d > 0.5) d -= 1;
      dist += d;
      prevT = kart.trackT;
      racer.progress = dist * L;
      if (track.touchShortcuts?.(kart.position) === 0) inside = true;
    }
    // eslint-disable-next-line no-console
    console.log(`[turbos bot ${id}] tracé bot sur pads ${onPad} pts · raccourci ${inside ? 'pris' : 'non pris'} · murs ${kart.wallHitCount - walls0} · respawns ${kart.respawnCount}`);
    expect(dist * L).toBeGreaterThan(sOut - s0 + 50);
    expect(kart.respawnCount).toBe(0);
    expect(kart.wallHitCount - walls0).toBe(0);
  }, 60_000);
});
