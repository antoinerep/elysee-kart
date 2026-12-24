/**
 * Les Marches du pouvoir (docs/circuit-tres-dur.md §8.5, critères du tracé) : géométrie, vide franc au bord, sauts et vol
 * avec le vrai `Kart` dans toutes les cylindrées, tours complets d'un pilote qui suit l'axe, reprises au drapeau, repères.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Difficulty, KartInput, KartStats, TrackData } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import { placeCoins } from '../../src/coins/placement';
import { CHARACTERS } from '../../src/data/characters';
import { CUPS } from '../../src/grandprix/cups';
import { rollItem } from '../../src/items/roulette';
import { Kart } from '../../src/physics/Kart';
import { simulateGlide } from '../../src/physics/glideSim';
import * as T from '../../src/physics/tuning';
import { createTrack, MARCHES_ALLOWED_ITEMS, meta } from '../../src/track/cities/marches';
import { CLOUD_PUFF_MAX, CLOUD_SEA_Y } from '../../src/track/props/marches/decor';
import { JUMPS } from '../../src/track/props/marches/layout';
import { getTrackEntry } from '../../src/track/registry';

const DT = T.FIXED_DT;
const CCS: readonly Difficulty[] = ['50cc', '100cc', '150cc', 'elysee'];
const track = createTrack();
const mirror = getTrackEntry('marches')!.create!({ variant: 'mirror' });
const lay = track.layout;
const L = track.length;
const [g1, g2, g3, fly] = lay.gaps;
const p = new THREE.Vector3();
const t = new THREE.Vector3();
const r = new THREE.Vector3();
const at = (s: number, lat: number): THREE.Vector3 => {
  track.spline.frameAt(s, p, t, r);
  return p.clone().addScaledVector(r, lat);
};
const solid = (s: number, lat: number): boolean => {
  const q = at(s, lat);
  return track.sampleGround(q.x, q.z) !== null;
};
const inGap = (s: number, slack = 0): boolean => lay.gaps.some((g) => s > g.lip - slack && s < g.end + slack);
/** Les plus lents, les plus rapides, les plus légers et les plus lourds du jeu. */
const extreme = (key: keyof KartStats, sg: number): KartStats => [...CHARACTERS].sort((a, b) => sg * (a.stats[key] - b.stats[key]) || a.stats.handling - b.stats.handling)[0].stats;
const STATS: ReadonlyArray<readonly [string, KartStats]> = [
  ['lent', extreme('speed', 1)],
  ['rapide', extreme('speed', -1)],
  ['léger', extreme('weight', 1)],
  ['lourd', extreme('weight', -1)],
];

/** Pilote qui vise la ligne centrale un peu plus loin ; ni drift, ni frein, ni objet. */
function chase(k: Kart, on: TrackData, out: KartInput): KartInput {
  const s = k.trackT * on.length + 5 + Math.hypot(k.velocity.x, k.velocity.z) * 0.22;
  on.centerline.getPointAt((s / on.length) % 1, p);
  let e = Math.atan2(p.x - k.position.x, p.z - k.position.z) - k.yaw;
  e -= Math.round(e / (2 * Math.PI)) * 2 * Math.PI;
  out.steer = Math.max(-1, Math.min(1, -4 * e));
  out.throttle = 1;
  return out;
}
const input = (): KartInput => ({ steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false });
function spawnAt(s: number, v: number, cc: Difficulty, stats?: KartStats, lat = 0): Kart {
  const k = new Kart(track, { difficulty: cc, stats });
  const q = at(s, lat);
  k.reset(q, Math.atan2(t.x, t.z));
  k.velocity.copy(t).multiplyScalar(v);
  k.trackT = s / L;
  return k;
}

describe('Les Marches du pouvoir : tracé', () => {
  it('fiche : très difficile, règle de chute, hors Grand Prix, objets réduits, signatures coupées', () => {
    expect(meta).toMatchObject({ id: 'marches', name: 'Les Marches du pouvoir', veryHard: true, fall: true, raceOnly: true });
    expect(CUPS.some((c) => (c.tracks as readonly string[]).includes('marches'))).toBe(false);
    for (const tr of [track, mirror]) {
      expect(tr.signatures).toBe(false);
      expect(tr.allowedItems).toEqual(MARCHES_ALLOWED_ITEMS);
      expect(tr.fall!.flags).toHaveLength(4);
      expect(tr.halfWidthAt!((g3.foot - 30) / L)).toBe(track.halfWidthAt!((g3.foot - 30) / L));
    }
    for (let n = 1; n <= 12; n++) expect(MARCHES_ALLOWED_ITEMS).toContain(rollItem(n, 60, false, 0.5, 4, 12, false, false, track.allowedItems));
  });

  it('longueur, montée, rayons, pentes, écart entre portions, aucun croisement', () => {
    const sp = track.spline;
    const n = sp.n;
    expect(L).toBeGreaterThan(1150);
    expect(L).toBeLessThan(1250);
    expect(Math.max(...sp.py) - Math.min(...sp.py)).toBeCloseTo(26, 0);
    let radius = Infinity;
    let grade = 0;
    let gap = Infinity;
    const w = Math.round(3 / sp.ds);
    for (let i = 0; i < n; i++) {
      const s = i * sp.ds;
      const a = (i - w + n) % n;
      const b = (i + w) % n;
      const turn = Math.abs(Math.atan2(sp.tx[a] * sp.tz[b] - sp.tz[a] * sp.tx[b], sp.tx[a] * sp.tx[b] + sp.tz[a] * sp.tz[b]));
      radius = Math.min(radius, (2 * w * sp.ds) / Math.max(turn, 1e-9));
      if (!(s > fly.lip && s < fly.end)) grade = Math.max(grade, Math.abs(sp.grade[i]));
      for (let j = i + 10; j < n; j += 5) {
        const along = Math.min((j - i) * sp.ds, L - (j - i) * sp.ds);
        if (along > 70) gap = Math.min(gap, Math.hypot(sp.px[i] - sp.px[j], sp.pz[i] - sp.pz[j]));
      }
    }
    console.info(`[marches] ${L.toFixed(1)} m, rayon ${radius.toFixed(1)} m, pente ${(100 * grade).toFixed(1)} %, écart ${gap.toFixed(1)} m`);
    console.info(`[marches] trous ${lay.gaps.map((g) => `${g.foot.toFixed(0)}/${g.lip.toFixed(1)}→${g.end.toFixed(1)}`).join(', ')} ; vide dès ${lay.voidFrom.toFixed(0)} m ; bas du toboggan ${lay.slideEnd.toFixed(0)} m`);
    expect(radius).toBeGreaterThanOrEqual(19.5);
    expect(grade).toBeLessThanOrEqual(0.125);
    expect(gap).toBeGreaterThanOrEqual(34);
  });

  it('largeurs : 12, 9 et 7 m, sans à-coup ; trous de 8, 10 et 12 m', () => {
    const wide = (s: number): number => 2 * track.halfWidthAt!(s / L);
    expect([wide(220), wide(g1.foot - 5), wide(g2.foot - 5), wide(g3.foot - 40), wide(20)].map((x) => Math.round(10 * x) / 10)).toEqual([12, 9, 9, 7, 16]);
    for (let s = 0; s < L; s += 0.5) expect(Math.abs(wide(s + 0.5) - wide(s)) / 0.5, `${s}`).toBeLessThan(0.65);
    [8, 10, 12].forEach((d, i) => expect(Math.abs(lay.gaps[i].end - lay.gaps[i].lip - d)).toBeLessThan(0.3));
  });

  it('du début du vide au vol : le sol s’arrête au bord dessiné, à 10 cm près, et rien au-delà', () => {
    for (const s0 of Array.from({ length: Math.floor(fly.lip - lay.voidFrom) }, (_, i) => lay.voidFrom + 0.5 + i)) {
      const h = lay.half(s0);
      for (const sg of [-1, 1]) {
        if (!inGap(s0, 0.2)) expect(solid(s0, sg * (h - 0.1)), `${s0} dedans`).toBe(true);
        for (const d of [0.1, 1, 3, 6, 12]) expect(solid(s0, sg * (h + d)), `${s0} +${d}`).toBe(false);
      }
      if (inGap(s0, -0.2)) expect(solid(s0, 0), `${s0} trou`).toBe(false);
    }
    // Le bord dessiné : les sommets du tablier les plus écartés tombent sur la largeur roulable.
    const pos = (track.root.getObjectByName('terrain') as THREE.Mesh).geometry.getAttribute('position');
    const far = new Map<number, number>();
    for (let i = 0; i < pos.count; i++) {
      const pr = track.spline.project(p.set(pos.getX(i), 0, pos.getZ(i)));
      const s = pr.t * L;
      if (s < lay.voidFrom + 1 || s > fly.lip - 1) continue;
      expect(Math.abs(pr.lateral), `${s}`).toBeLessThanOrEqual(lay.half(s) + 0.1);
      far.set(Math.floor(s), Math.max(far.get(Math.floor(s)) ?? 0, Math.abs(pr.lateral) - lay.half(s)));
    }
    for (const [s, d] of far) expect(d, `${s}`).toBeGreaterThan(-0.1);
  });

  it('pied de tremplin et réception à la même hauteur, départ plat et droit, réception du vol sur le toboggan', () => {
    for (const g of [g1, g2, g3]) for (const s of [g.foot, g.end, g.end + 15]) expect(Math.abs(track.spline.baseY(s) - track.spline.baseY(g.lip)), `${s}`).toBeLessThan(0.02);
    for (const g of track.gridSlots!) {
      expect(Math.abs(g.position.z - 220)).toBeLessThan(2.1);
      expect(g.position.y).toBeCloseTo(0, 2);
    }
    expect(track.gridSlots).toHaveLength(12);
    expect(track.ramps[3].glide!.landingT * L).toBeGreaterThan(fly.end);
  });

  it('portes hors des trous, drapeaux larges et à 50 m au moins du tremplin suivant, boîtes et pièces loin du vide', () => {
    const gates = track.checkpoints!;
    expect(gates).toHaveLength(14);
    gates.forEach((g, i) => {
      expect(inGap(g * L, 1), `porte ${i}`).toBe(false);
      expect(((gates[i + 1] ?? 1) - g) * L).toBeLessThan(L / 10);
    });
    let prev = 0;
    for (const f of track.fall!.flags) {
      expect(f.t).toBeGreaterThan(prev);
      prev = f.t;
      expect(2 * lay.half(f.t * L)).toBeGreaterThanOrEqual(12);
      expect(lay.gaps.find((g) => g.foot > f.t * L)!.foot - f.t * L).toBeGreaterThan(50);
    }
    const coins = placeCoins(track);
    for (const [name, list] of [['boîte', track.itemBoxes!], ['pièce', coins.groups.filter((g) => g.kind !== 'ramp').flatMap((g) => coins.positions.slice(g.start, g.start + g.count))]] as const)
      for (const q of list) {
        const pr = track.project(q);
        const half = track.halfWidthAt!(pr.t);
        expect(half, `${name} ${pr.t * L}`).toBeGreaterThan(5.8);
        expect(Math.abs(pr.lateral), `${name} ${pr.t * L}`).toBeLessThanOrEqual(half - 1.4);
      }
    // Pièces en l'air : au-dessus du vol final seulement.
    for (const g of coins.groups.filter((x) => x.kind === 'ramp')) expect(g.t * L).toBeGreaterThan(fly.foot);
  });
});

describe('Les Marches du pouvoir : sauts et vol', () => {
  /** Lancé 45 m avant le tremplin `i` (ou à l'arrêt au drapeau) ; rend l'endroit où il se pose, ou −1. */
  function jump(i: number, cc: Difficulty, stats: KartStats, o: { v?: number; boost?: boolean; slow?: number; hold?: boolean; lat?: number } = {}): { land: number; lat: number } {
    const g = lay.gaps[i];
    const k = spawnAt(g.foot - 45, o.v ?? 0, cc, stats, 0);
    if (o.v === undefined) k.velocity.setLength(0);
    if (o.v === undefined) k.velocity.copy(t).multiplyScalar(k.vmax);
    const inp = input();
    let flew = false;
    let boosted = false;
    for (let n = 0; n < 1500; n++) {
      if (o.boost && !boosted && k.trackT * L > g.foot - 10) {
        boosted = true;
        k.setBoost(T.TT_BOOST_DURATION, T.TT_BOOST_MULT);
      }
      if (o.slow) k.applySlow(1, o.slow);
      chase(k, track, inp);
      if (o.hold && k.grounded) k.velocity.setLength(o.v!);
      k.step(DT, inp);
      if (k.returning) return { land: -1, lat: k.lateral };
      if (!k.grounded) flew = true;
      else if (flew) return { land: k.trackT * L, lat: k.lateral };
    }
    return { land: -1, lat: 0 };
  }

  it('chaque saut passe à la vitesse normale, avec et sans turbo, et sous Référendum, pour tous les gabarits et cylindrées', () => {
    const turnAfter = [lay.turns[2].from, lay.turns[3].from, lay.turns[4].from];
    for (let i = 0; i < 3; i++) {
      const rows: string[] = [];
      for (const cc of CCS) {
        const reach: number[] = [];
        for (const [name, stats] of STATS)
          for (const o of [{}, { boost: true }, { slow: 0.65 }]) {
            const j = jump(i, cc, stats, o);
            const id = `saut ${i + 1} ${cc} ${name} ${JSON.stringify(o)}`;
            expect(j.land, id).toBeGreaterThan(lay.gaps[i].end + 0.5);
            expect(j.land, id).toBeLessThan(turnAfter[i] - 5);
            expect(Math.abs(j.lat), id).toBeLessThan(1.5);
            reach.push(j.land - lay.gaps[i].lip);
          }
        rows.push(`${cc} ${Math.min(...reach).toFixed(1)}–${Math.max(...reach).toFixed(1)} m`);
      }
      console.info(`[marches] saut ${i + 1} (${(lay.gaps[i].end - lay.gaps[i].lip).toFixed(1)} m) : ${rows.join(', ')}`);
    }
  });

  it('trop lentement, chaque saut est raté : 1 m/s sous la vitesse minimale', () => {
    JUMPS.forEach((j, i) => {
      const air = (j.launchUp + Math.sqrt(j.launchUp ** 2 + 2 * T.GRAVITY * j.height)) / T.GRAVITY;
      const vMin = (lay.gaps[i].end - lay.gaps[i].lip) / air;
      console.info(`[marches] saut ${i + 1} : vitesse minimale ${vMin.toFixed(1)} m/s`);
      for (const cc of CCS) {
        expect(jump(i, cc, STATS[0][1], { v: vMin + 0.5, hold: true }).land, `${i} ${cc}`).toBeGreaterThan(0);
        expect(jump(i, cc, STATS[0][1], { v: vMin - 1, hold: true }).land, `${i} ${cc}`).toBe(-1);
      }
    });
  });

  it('vol : posé sur le toboggan, 4 cylindrées, 3 postures, avec ou sans turbo, d’un bord à l’autre, miroir compris', () => {
    for (const [name, tr] of [['normal', track], ['miroir', mirror]] as const) {
      const rows: string[] = [];
      for (const cc of CCS) {
        const land: number[] = [];
        for (const posture of [0, 1, -1] as const)
          for (const entrySpeed of [0.75, 1, 1.35])
            for (const lateral of [-4, 0, 4])
              for (const stats of [STATS[0][1], STATS[1][1]]) {
                const f = simulateGlide(tr, 3, { difficulty: cc, stats, posture, entrySpeed, lateral });
                const id = `${name} ${cc} ${posture} ×${entrySpeed} ${lateral}`;
                expect(f.outcome, id).toBe('land');
                expect(f.landT * L, id).toBeGreaterThan(fly.end + 2);
                expect(f.landT * L, id).toBeLessThan(lay.slideEnd - 25);
                land.push(f.landT * L - fly.lip);
              }
        rows.push(`${cc} ${Math.min(...land).toFixed(0)}–${Math.max(...land).toFixed(0)} m`);
      }
      console.info(`[marches] vol ${name} (vide ${(fly.end - fly.lip).toFixed(0)} m) : ${rows.join(', ')}`);
    }
  });
});

describe('Les Marches du pouvoir : tours complets', () => {
  it('un pilote qui suit l’axe boucle deux tours sans tomber, dans les 4 cylindrées, tous gabarits, miroir compris', () => {
    for (const cc of CCS) {
      const times: number[] = [];
      for (const [name, tr] of [['normal', track], ['miroir', mirror]] as const)
        for (const id of ['philippe', ...['speed', 'weight'].flatMap((q) => [1, -1].map((sg) => [...CHARACTERS].sort((a, b) => sg * (a.stats[q as 'speed'] - b.stats[q as 'speed']))[0].id))]) {
          const race = new RaceManager(new THREE.Scene(), tr, { playerCharacterId: id, difficulty: cc, skipCountdown: true, bots: 0, laps: 2 });
          const inp = input();
          for (let n = 0; n < 200 / DT && !race.player.finished; n++) race.step(DT, chase(race.playerKart, tr, inp));
          const what = `${name} ${cc} ${id}`;
          expect(race.player.finished, what).toBe(true);
          expect([race.player.falls, race.playerKart.returnCount, race.playerKart.wallHitCount], what).toEqual([0, 0, 0]);
          times.push(race.raceTime / 2);
        }
      console.info(`[marches] tour ${cc} : ${Math.min(...times).toFixed(1)}–${Math.max(...times).toFixed(1)} s`);
    }
  });

  it('après chaque chute, reprise au drapeau, au départ ou à l’arrêt complet : le tour se finit, même en 50cc', () => {
    for (const cc of CCS)
      for (const [name, stats] of STATS)
        for (const s of [T.FALL_START_OFFSET, ...track.fall!.flags.map((f) => f.t * L)])
          for (const lane of [T.FALL_LANES[0], T.FALL_LANES[3]])
            for (const v of [0, 0.4]) {
              const half = lay.half(s);
              const k = spawnAt(s, 0, cc, stats, (lane * Math.min(4.5, half - T.FALL_LANE_MARGIN)) / 4.5);
              k.velocity.copy(t).multiplyScalar(v * k.vmax);
              const inp = input();
              const id = `${cc} ${name} drapeau ${s.toFixed(0)} file ${lane} v ${v}`;
              let left = false;
              for (let n = 0; n < 120 / DT && !(left && k.trackT < 0.05); n++) {
                k.step(DT, chase(k, track, inp));
                left ||= k.trackT > 0.9;
                if (k.returning) break;
              }
              expect([left, k.returning], id).toEqual([true, false]);
            }
  });

  it('quitter le bord, dans les virages comme sur le bras étroit, est une chute immédiate', () => {
    for (const s of [220, g1.foot - 10, lay.turns[2].from + 20, g3.foot - 40, g3.end + 30]) {
      const k = spawnAt(s, 15, '100cc', undefined, lay.half(s) - 0.5);
      k.yaw -= 0.5; // cap vers l'extérieur droit
      for (let n = 0; n < 120 && !k.returning; n++) k.step(DT, input());
      expect([k.returning, k.wallHitCount], `${s}`).toEqual([true, 0]);
    }
  });
});

describe('Les Marches du pouvoir : repères et poids', () => {
  it('drapeaux : seuls les validés se lèvent, en douceur, et redescendent au tour suivant', () => {
    const cloth = track.root.getObjectByName('marches:drapeaux') as THREE.InstancedMesh;
    const m = new THREE.Matrix4();
    const spread = (i: number): number => {
      cloth.getMatrixAt(i, m);
      return new THREE.Vector3().setFromMatrixScale(m).x;
    };
    const run = (): number[] => {
      for (let i = 0; i < 90; i++) track.update(1 / 60, i / 60);
      return Array.from({ length: 4 }, (_, i) => Math.round(spread(2 * i)));
    };
    expect(cloth.count).toBe(8);
    track.fall!.showFlags!(2);
    track.update(1 / 60, 0);
    expect(spread(0)).toBeLessThan(0.5);
    expect(run()).toEqual([1, 1, 0, 0]);
    mirror.fall!.showFlags!(0);
    track.fall!.showFlags!(0);
    expect(run()).toEqual([0, 0, 0, 0]);
  });

  it('nuages à 6 m au moins sous la route, repères jamais retirés par le mode Fluide, moins de 90 maillages', () => {
    expect(CLOUD_SEA_Y + CLOUD_PUFF_MAX).toBeLessThanOrEqual(Math.min(...track.spline.py) - 6);
    for (const n of ['marches:panneaux', 'marches:bornes', 'marches:drapeaux']) expect(track.root.getObjectByName(n)!.parent).toBe(track.root);
    let meshes = 0;
    let tris = 0;
    track.root.traverse((o) => {
      const g = o as THREE.InstancedMesh;
      if (!g.isMesh) return;
      meshes++;
      tris += ((g.geometry.index?.count ?? g.geometry.getAttribute('position').count) / 3) * (g.isInstancedMesh ? g.count : 1);
    });
    console.info(`[marches] ${meshes} maillages, ${Math.round(tris / 1000)} k triangles`);
    expect(meshes).toBeLessThan(90);
    expect(tris).toBeLessThan(130_000);
  });
});
