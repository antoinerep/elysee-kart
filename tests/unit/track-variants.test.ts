/**
 * Variantes de circuits : Miroir (générique), Lyon de nuit, Hambourg sous la pluie, Paris un jour de grève.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { ShortcutInfo, TrackData } from '../../src/core/types';
import type { BuiltTrack } from '../../src/track/TrackBuilder';
import { KART_RADIUS, VARIANT_RAIN_GRIP_MULT, VARIANT_RAIN_PUDDLE_GRIP } from '../../src/physics/tuning';
import { Kart } from '../../src/physics/Kart';
import { TRACK_REGISTRY, getTrackEntry, parseVariantTrackId, trackVariants, variantTrackId } from '../../src/track/registry';
import { createTrack as createLille } from '../../src/track/cities/lille';
import { createTrack as createMonistrol } from '../../src/track/cities/monistrol';
import { createTrack as createChambre } from '../../src/track/cities/chambre';
import { createTrack as createMusee } from '../../src/track/cities/musee';
import { createTrack as createStade } from '../../src/track/cities/stade';
import { createTrack as createVenise } from '../../src/track/cities/venise';
import { createTrack as createCaventou } from '../../src/track/cities/caventou';
import { createTrack as createMarseille } from '../../src/track/cities/marseille';
import { createTrack as createRome } from '../../src/track/cities/rome';
import { createTrack as createBruxelles } from '../../src/track/cities/bruxelles';
import { createTrack as createBerlin } from '../../src/track/cities/berlin';
import { createTrack as createMarches } from '../../src/track/cities/marches';
import { createTrack as createLondres } from '../../src/track/cities/londres';
import { createTrack as createRepas } from '../../src/track/cities/repas';
import { createTrack as createStadtpark } from '../../src/track/cities/stadtpark';
import { flipTriangleU, mirrorTrack, type MirroredTrack } from '../../src/track/variants/mirror';
import { createTestTrack } from '../../src/track/testTrack';
import { createParisTrack } from '../../src/track/cities/paris';
import { createTrack as createHambourg, type HambourgTrack } from '../../src/track/cities/hambourg';
import { createTrack as createLyon } from '../../src/track/cities/lyon';
import { buildParisLayout } from '../../src/track/props/paris/layout';
import { recordTrackKey, categoryKey } from '../../src/records/Records';
import { centerPath, densify, gatesPassed, pilot, smooth } from './helpers/shortcutPilot';

/** Tests lourds (construction de plusieurs circuits) : marge pour la suite complète en parallèle. */
const SLOW = 90_000;

const mx = (v: THREE.Vector3): THREE.Vector3 => new THREE.Vector3(-v.x, v.y, v.z);

/** Même tracé que tests/unit/track-shortcuts : centre → entrée → raccourci → centre. */
function shortcutRoute(track: BuiltTrack, sc: ShortcutInfo, side: number, s0: number, s1: number): THREE.Vector3[] {
  const L = track.length;
  const sIn = sc.entryT * L;
  let sOut = sc.exitT * L;
  if (sOut < sIn) sOut += L;
  const pre = centerPath(track.spline, s0, sIn - 10, (s) => side * 4 * Math.max(0, Math.min(1, (s - (sIn - 40)) / 28)));
  const post = centerPath(track.spline, sOut + 10, s1, (s) => side * 4 * Math.max(0, 1 - (s - (sOut + 10)) / 28));
  return smooth(densify([...pre, ...sc.path, ...post], 1), 3, 2);
}

describe('registre : variantes et identifiants', { timeout: SLOW }, () => {
  it('Normal + Miroir partout, variantes spéciales déclarées', () => {
    for (const e of TRACK_REGISTRY) {
      const v = trackVariants(e.meta);
      expect(v.slice(0, 2)).toEqual(['normal', 'mirror']);
    }
    expect(trackVariants(getTrackEntry('lyon')!.meta)).toContain('night');
    expect(trackVariants(getTrackEntry('hambourg')!.meta)).toContain('rain');
    expect(trackVariants(getTrackEntry('hambourg')!.meta)).toContain('hafenfest');
    expect(trackVariants(getTrackEntry('paris')!.meta)).toContain('strike');
    expect(trackVariants(getTrackEntry('lille')!.meta)).toContain('braderie');
    expect(trackVariants(getTrackEntry('monistrol')!.meta)).toEqual(expect.arrayContaining(['conscrits', 'burle']));
    expect(trackVariants(getTrackEntry('stade')!.meta)).toContain('concert');
    expect(trackVariants(getTrackEntry('musee')!.meta)).toContain('vernissage');
    expect(trackVariants(getTrackEntry('venise')!.meta)).toEqual(expect.arrayContaining(['carnaval', 'acqua']));
    expect(trackVariants(getTrackEntry('londres')!.meta)).toContain('couronnement');
    expect(trackVariants(getTrackEntry('stadtpark')!.meta)).toContain('oldtimer');
    expect(trackVariants(getTrackEntry('chambre')!.meta)).toContain('noel');
    expect(trackVariants(getTrackEntry('caventou')!.meta)).toContain('ecole');
    expect(trackVariants(getTrackEntry('marseille')!.meta)).toContain('sardine');
    expect(trackVariants(getTrackEntry('rome')!.meta)).toContain('antique');
    expect(trackVariants(getTrackEntry('bruxelles')!.meta)).toContain('fleurs');
    expect(trackVariants(getTrackEntry('repas')!.meta)).toContain('dessert');
    expect(trackVariants(getTrackEntry('berlin')!.meta)).toContain('nuit89');
  });
  it('identifiants composites et clés de records rétro-compatibles', () => {
    expect(variantTrackId('lyon', 'normal')).toBe('lyon');
    expect(variantTrackId('lyon')).toBe('lyon');
    expect(variantTrackId('lyon', 'mirror')).toBe('lyon:mirror');
    expect(parseVariantTrackId('lyon:night')).toEqual({ trackId: 'lyon', variant: 'night' });
    expect(parseVariantTrackId('paris')).toEqual({ trackId: 'paris', variant: 'normal' });
    expect(parseVariantTrackId('paris:bogus').variant).toBe('normal');
    expect(recordTrackKey('lyon')).toBe('lyon');
    expect(recordTrackKey('lyon', 'normal')).toBe('lyon');
    expect(categoryKey(recordTrackKey('lyon', 'mirror'), '150cc', 'lap')).toBe('lyon:mirror|150cc|lap');
  });
});

describe('Miroir — générique (tous les circuits du registre)', { timeout: SLOW }, () => {
  for (const e of TRACK_REGISTRY.filter((x) => x.create)) {
    it(`${e.meta.id} : longueur identique, checkpoints valides, géométrie symétrique`, () => {
      const base = e.create!();
      const m = e.create!({ variant: 'mirror' }) as MirroredTrack;
      expect(m.variant).toBe('mirror');
      expect(m.root.scale.x).toBe(-1);
      expect(m.length).toBeCloseTo(base.length, 6);
      expect(Math.abs(m.centerline.getLength() - base.length) / base.length).toBeLessThan(1e-3);
      expect(m.checkpoints).toEqual(base.checkpoints);
      expect(m.gridSlots?.length).toBe(base.gridSlots?.length);
      // Chaque porte : le point miroir de la porte d'origine se projette au même t, au centre
      for (const t of m.checkpoints ?? []) {
        const p = m.centerline.getPointAt(t);
        const pb = base.centerline.getPointAt(t);
        expect(p.x).toBeCloseTo(-pb.x, 3);
        expect(p.z).toBeCloseTo(pb.z, 3);
        const pr = m.project(p);
        let dt = Math.abs(pr.t - t);
        dt = Math.min(dt, 1 - dt);
        expect(dt).toBeLessThan(2e-3);
        expect(Math.abs(pr.lateral)).toBeLessThan(0.5);
      }
      // Spawn et sol : symétrie X, normale symétrisée, latéral inversé
      expect(m.spawn.position.x).toBeCloseTo(-base.spawn.position.x, 6);
      expect(m.spawn.forward.x).toBeCloseTo(-base.spawn.forward.x, 6);
      const probe = base.centerline.getPointAt(0.37);
      const right = base.project(probe.clone()).tangent.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
      const off = probe.clone().addScaledVector(right, 3);
      const gb = base.sampleGround(off.x, off.z);
      const latB = base.project(off).lateral;
      const gm = m.sampleGround(-off.x, off.z);
      expect(gm?.height).toBeCloseTo(gb!.height, 6);
      expect(gm?.normal.x).toBeCloseTo(-gb!.normal.x, 6);
      expect(gm?.surface).toBe(gb!.surface);
      expect(m.project(mx(off)).lateral).toBeCloseTo(-latB, 6);
      // Tremplins, boîtes, raccourcis
      m.ramps.forEach((r, i) => expect(r.position.x).toBeCloseTo(-base.ramps[i].position.x, 6));
      m.itemBoxes?.forEach((b, i) => expect(b.x).toBeCloseTo(-base.itemBoxes![i].x, 6));
      m.shortcuts?.forEach((s, i) => {
        expect(s.entryT).toBe(base.shortcuts![i].entryT);
        expect(s.path[0].x).toBeCloseTo(-base.shortcuts![i].path[0].x, 6);
      });
      expect(() => m.update?.(1 / 60, 2)).not.toThrow();
      m.movingObstacles?.forEach((o, i) => expect(o.position.x).toBeCloseTo(-m.mirrorOf.movingObstacles![i].position.x, 6));
    });
  }

  it('textes : UV inversées en u triangle par triangle (région d’atlas conservée)', () => {
    const g = new THREE.PlaneGeometry(2, 1);
    const uv = g.getAttribute('uv');
    // atlas : quad mappé sur u ∈ [0.25, 0.75]
    for (let i = 0; i < uv.count; i++) uv.setX(i, 0.25 + uv.getX(i) * 0.5);
    const f = flipTriangleU(g);
    const fu = f.getAttribute('uv');
    const pos = f.getAttribute('position');
    for (let i = 0; i < fu.count; i++) {
      expect(fu.getX(i)).toBeGreaterThanOrEqual(0.25 - 1e-6);
      expect(fu.getX(i)).toBeLessThanOrEqual(0.75 + 1e-6);
      // gauche (x < 0) ↔ u élevé après inversion
      expect(pos.getX(i) < 0 ? fu.getX(i) > 0.5 : fu.getX(i) < 0.5).toBe(true);
    }
  });

  for (const id of ['test', 'paris'] as const) {
    it(`${id} miroir : raccourci praticable et tour complet valide`, () => {
      const base = (id === 'test' ? createTestTrack() : createParisTrack()) as BuiltTrack;
      const m = mirrorTrack((id === 'test' ? createTestTrack() : createParisTrack()) as BuiltTrack);
      const sc = base.shortcuts![0];
      const msc = m.shortcuts![0];
      const L = base.length;
      // tracé praticable dans le miroir
      const limit = m.wallHalfWidth - KART_RADIUS;
      for (const p of densify(msc.path, 0.5)) {
        expect(m.sampleGround(p.x, p.z)).not.toBeNull();
        expect(Math.abs(m.project(p).lateral)).toBeLessThan(limit);
      }
      const side = base.project(sc.path[Math.floor(sc.path.length / 2)].clone()).lateral > 0 ? 1 : -1;
      const route = shortcutRoute(base, sc, side, 6, L + 25).map(mx);
      const r = pilot(m, route, { startSpeed: 20, latAcc: 20, maxTime: 150 });
      expect(r.reached).toBe(true);
      expect(r.respawns).toBe(0);
      const gates = m.checkpoints ?? [];
      expect(gatesPassed(gates, r.ts, 1)).toBe(gates.length);
    });
  }
});

describe('Paris un jour de grève', { timeout: SLOW }, () => {
  const normal = createParisTrack();
  const track = createParisTrack({ variant: 'strike' });
  const lay = buildParisLayout(true);
  const layN = buildParisLayout(false);

  it('variante construite : détour, rue barrée hors piste, décor de grève', () => {
    expect(track.variant).toBe('strike');
    expect(track.strike).toBeDefined();
    expect(track.strike!.barriers).toBeGreaterThan(10);
    expect(track.strike!.bins).toBeGreaterThan(4);
    expect(track.strike!.placards).toBeGreaterThanOrEqual(5);
    expect(track.root.getObjectByName('paris:strike')).toBeTruthy();
    expect(track.root.getObjectByName('paris:strikeTexts')).toBeTruthy();
    // tracé normal inchangé
    expect(normal.strike).toBeUndefined();
    expect(layN.markers.greve).toBeUndefined();
    // détour plus long, rue parallèle décalée de 2r + jog
    expect(track.length).toBeGreaterThan(normal.length);
    expect(Math.abs(lay.markers.greve.z - layN.markers.descent.z)).toBeGreaterThan(40);
    // le milieu de la rue barrée est hors piste (au-delà des murs) dans la variante
    const midX = (track.strike!.x0 + track.strike!.x1) / 2;
    expect(Math.abs(track.project(new THREE.Vector3(midX, 0, track.strike!.z)).lateral)).toBeGreaterThan(track.wallHalfWidth);
    // checkpoints strictement croissants, 16 portes
    const cps = track.checkpoints!;
    expect(cps.length).toBe(16);
    for (let i = 1; i < cps.length; i++) expect(cps[i]).toBeGreaterThan(cps[i - 1]);
  });

  it('tour complet valide via le détour (portes dans l’ordre, sans respawn)', () => {
    const L = track.length;
    const route = smooth(densify(centerPath(track.spline, 6, L + 25), 1), 4, 2);
    let sawDetour = false;
    const g = lay.markers.greve;
    const r = pilot(track, route, {
      startSpeed: 20,
      latAcc: 20,
      maxTime: 200,
      onStep: (k) => {
        if (Math.abs(k.position.z - g.z) < 6 && k.position.x > g.x - 2 && k.position.x < g.x + 30) sawDetour = true;
      },
    });
    expect(r.reached).toBe(true);
    expect(r.respawns).toBe(0);
    expect(sawDetour).toBe(true);
    const gates = track.checkpoints ?? [];
    expect(gatesPassed(gates, r.ts, 1)).toBe(gates.length);
    console.info(`[grève] tour ${L.toFixed(0)} m (normal ${normal.length.toFixed(0)} m), ${r.time.toFixed(1)} s, murs ${r.wallHits}`);
  });
});

describe('Hambourg sous la pluie', { timeout: SLOW }, () => {
  const dry = createHambourg();
  const wet = createHambourg({ variant: 'rain' }) as HambourgTrack;

  it('ambiance : ciel gris, brouillard plus dense, pluie et flaques (2 maillages)', () => {
    expect(wet.variant).toBe('rain');
    expect(wet.environment!.fogFar).toBeLessThan(dry.environment!.fogFar);
    expect(wet.environment!.light).toBeDefined();
    expect(wet.root.getObjectByName('variant:rain')).toBeTruthy();
    expect(wet.root.getObjectByName('rain:puddles')).toBeTruthy();
    expect(wet.rain!.puddles.length).toBeGreaterThanOrEqual(10);
    expect(() => wet.update(1 / 60, 3)).not.toThrow();
  });

  it('grip réduit sur tout le circuit, flaques glissantes', () => {
    let n = 0;
    for (let k = 0; k < 40; k++) {
      const p = dry.centerline.getPointAt((k + 0.5) / 40);
      const a = dry.sampleGround(p.x, p.z);
      const gripDry = a?.grip ?? 1;
      const surfDry = a?.surface;
      const b = wet.sampleGround(p.x, p.z);
      if (!b || !a) continue;
      if (b.surface === 'water') continue;
      expect(b.surface).toBe(surfDry);
      expect(b.grip!).toBeCloseTo(gripDry * VARIANT_RAIN_GRIP_MULT, 6);
      n++;
    }
    expect(n).toBeGreaterThan(30);
    const pd = wet.rain!.puddles[0];
    const h = wet.sampleGround(pd.x, pd.z)!;
    expect(h.surface).toBe('water');
    expect(h.grip!).toBeCloseTo(VARIANT_RAIN_PUDDLE_GRIP * VARIANT_RAIN_GRIP_MULT, 6);
    // Le kart lit bien le grip réduit
    const kart = new Kart(wet, { difficulty: '150cc' });
    const p = wet.centerline.getPointAt(0.02);
    const g = wet.sampleGround(p.x, p.z)!;
    const tan = wet.project(p).tangent;
    kart.reset(p.clone().setY(g.height), Math.atan2(tan.x, tan.z));
    kart.step(1 / 120, { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false });
    expect(kart.surfaceGrip).toBeLessThanOrEqual(VARIANT_RAIN_GRIP_MULT + 1e-6);
  });
});

describe('Lyon de nuit — Fête des Lumières', { timeout: SLOW }, () => {
  const t = createLyon({ variant: 'night' });
  it('ciel nuit, lumière faible bleutée, phares, lumignons, projections', () => {
    expect(t.variant).toBe('night');
    const env = t.environment!;
    expect(env.headlights).toBe(true);
    expect(env.light!.sunIntensity).toBeLessThan(1);
    const c = new THREE.Color(env.light!.sunColor);
    expect(c.b).toBeGreaterThan(c.r);
    expect(new THREE.Color(env.skyColor).getHSL({ h: 0, s: 0, l: 0 }).l).toBeLessThan(0.15);
    const info = t.lyon.night!;
    expect(info.lumignons).toBeGreaterThan(300);
    expect(info.lampPools).toBeGreaterThan(10);
    expect(info.litWindows).toBeGreaterThan(0);
    expect(info.animatedFacades).toBeGreaterThan(100);
    expect(t.root.getObjectByName('lyon:night:faisceaux')).toBeTruthy();
  });
});

/** Compte des maillages rendus d'un circuit (borne supérieure des draw calls du décor). */
function meshCount(tr: TrackData): number {
  let n = 0;
  tr.root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh || (o as THREE.Sprite).isSprite || (o as THREE.Points).isPoints) n++;
  });
  return n;
}

describe('budget de draw calls des variantes', { timeout: SLOW }, () => {
  // Paris en grève : la manifestation (cortèges, trottoirs, CRS, orchestre…), découpée pour ne dessiner que les lots proches.
  const EXTRA: Record<string, number> = { 'paris:strike': 48, 'marches:tempete': 18, 'lille:braderie': 102, 'hambourg:hafenfest': 12, 'monistrol:conscrits': 70, 'monistrol:burle': 24, 'stade:concert': 5, 'venise:carnaval': 45, 'venise:acqua': 8, 'chambre:noel': 11, 'londres:couronnement': 50, 'caventou:ecole': 28, 'stadtpark:oldtimer': 40, 'marseille:sardine': 13, 'rome:antique': 44, 'bruxelles:fleurs': 26, 'repas:dessert': 14, 'berlin:nuit89': 44 };
  it('chaque variante ajoute ≤ 3 maillages au circuit normal (grève et braderie : tronçons écartés par la distance)', () => {
    const pairs: Array<[string, TrackData, TrackData]> = [
      ['lyon:night', createLyon(), createLyon({ variant: 'night' })],
      ['hambourg:rain', createHambourg(), createHambourg({ variant: 'rain' })],
      ['hambourg:hafenfest', createHambourg(), createHambourg({ variant: 'hafenfest' })],
      ['paris:strike', createParisTrack(), createParisTrack({ variant: 'strike' })],
      ['lille:braderie', createLille(), createLille({ variant: 'braderie' })],
      ['monistrol:conscrits', createMonistrol(), createMonistrol({ variant: 'conscrits' })],
      ['monistrol:burle', createMonistrol(), createMonistrol({ variant: 'burle' })],
      ['stade:concert', createStade(), createStade({ variant: 'concert' })],
      ['venise:carnaval', createVenise(), createVenise({ variant: 'carnaval' })],
      ['venise:acqua', createVenise(), createVenise({ variant: 'acqua' })],
      ['chambre:noel', createChambre(), createChambre({ variant: 'noel' })],
      ['londres:couronnement', createLondres(), createLondres({ variant: 'couronnement' })],
      ['caventou:ecole', createCaventou(), createCaventou({ variant: 'ecole' })],
      ['stadtpark:oldtimer', createStadtpark(), createStadtpark({ variant: 'oldtimer' })],
      ['marseille:sardine', createMarseille(), createMarseille({ variant: 'sardine' })],
      ['rome:antique', createRome(), createRome({ variant: 'antique' })],
      ['bruxelles:fleurs', createBruxelles(), createBruxelles({ variant: 'fleurs' })],
      ['repas:dessert', createRepas(), createRepas({ variant: 'dessert' })],
      ['berlin:nuit89', createBerlin(), createBerlin({ variant: 'nuit89' })],
      ['marches:tempete', createMarches(), createMarches({ variant: 'tempete' })],
      ['musee:vernissage', createMusee(), createMusee({ variant: 'vernissage' })],
      ['test:mirror', createTestTrack(), mirrorTrack(createTestTrack())],
    ];
    for (const [id, a, b] of pairs) {
      const d = meshCount(b) - meshCount(a);
      console.info(`[variantes] ${id} : ${meshCount(a)} → ${meshCount(b)} maillages`);
      expect(d).toBeLessThanOrEqual(EXTRA[id] ?? 3);
    }
  });
});
