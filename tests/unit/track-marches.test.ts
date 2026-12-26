/**
 * Les Marches du pouvoir (docs/circuit-tres-dur.md §8.5, critères du tracé) : géométrie, vide franc au bord, sauts et vol
 * avec le vrai `Kart` dans toutes les cylindrées, tours complets d'un pilote parfait, difficulté pour un humain moyen, reprises, repères.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Difficulty, KartInput, KartStats } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import { placeCoins } from '../../src/coins/placement';
import { CHARACTERS } from '../../src/data/characters';
import { CUPS } from '../../src/grandprix/cups';
import { rollItem } from '../../src/items/roulette';
import { deriveKartParams, Kart } from '../../src/physics/Kart';
import { resolveObstacleCollisions } from '../../src/physics/collisions';
import { simulateGlide } from '../../src/physics/glideSim';
import * as T from '../../src/physics/tuning';
import { fluidRule } from '../../src/render/FluidDecor';
import { createTrack, MARCHES_ALLOWED_ITEMS, meta } from '../../src/track/cities/marches';
import { CLOUD_PUFF_MAX, CLOUD_SEA_Y } from '../../src/track/props/marches/decor';
import { PENDULUM, PENDULUMS, PLANK } from '../../src/track/props/marches/layout';
import { pendulumLateral } from '../../src/track/props/marches/pendulums';
import { getTrackEntry } from '../../src/track/registry';
import { HUMAN, HumanPilot, Knowledge, PERFECT, trial } from './helpers/humanPilot';

const DT = T.FIXED_DT;
const CCS: readonly Difficulty[] = ['50cc', '100cc', '150cc', 'elysee'];
const track = createTrack();
const mirror = getTrackEntry('marches')!.create!({ variant: 'mirror' });
const lay = track.layout;
const L = track.length;
const [g1, g2, g3, g4, fly] = lay.gaps;
const jumps = [g1, g2, g3, g4];
const road = new Knowledge(track);
const mirrorRoad = new Knowledge(mirror);
const s = (x: number, z: number): number => lay.sAt([x, z]);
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
/** Abscisses d'où part la planche. */
const onPlank = (d: number): boolean => [PLANK.from, PLANK.to].some((z) => Math.abs(d - s(PLANK.x, z)) < PLANK.half + 1);
const inGap = (s: number, slack = 0): boolean => lay.gaps.some((g) => s > g.lip - slack && s < g.end + slack);
/** Les plus lents, les plus rapides, les plus légers et les plus lourds du jeu. */
const extreme = (key: keyof KartStats, sg: number): KartStats => [...CHARACTERS].sort((a, b) => sg * (a.stats[key] - b.stats[key]) || a.stats.handling - b.stats.handling)[0].stats;
const STATS: ReadonlyArray<readonly [string, KartStats]> = [
  ['lent', extreme('speed', 1)],
  ['rapide', extreme('speed', -1)],
  ['léger', extreme('weight', 1)],
  ['lourd', extreme('weight', -1)],
];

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
    expect(meta).toMatchObject({ id: 'marches', name: 'Les Marches du pouvoir', level: 'veryHard', fall: true, raceOnly: true });
    expect(CUPS.some((c) => (c.tracks as readonly string[]).includes('marches'))).toBe(false);
    for (const tr of [track, mirror]) {
      expect(tr.signatures).toBe(false);
      expect(tr.allowedItems).toEqual(MARCHES_ALLOWED_ITEMS);
      expect(tr.fall!.flags).toHaveLength(4);
      expect(tr.halfWidthAt!((g4.foot - 20) / L)).toBe(track.halfWidthAt!((g4.foot - 20) / L));
    }
    for (let n = 1; n <= 12; n++) expect(MARCHES_ALLOWED_ITEMS).toContain(rollItem(n, 60, false, 0.5, 4, 12, false, false, false, track.allowedItems));
  });

  it('longueur, montée, rayons, pentes, écart entre portions, aucun croisement', () => {
    const sp = track.spline;
    const n = sp.n;
    expect(L).toBeGreaterThan(1200);
    expect(L).toBeLessThan(1360);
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
        if (along > 45) gap = Math.min(gap, Math.hypot(sp.px[i] - sp.px[j], sp.pz[i] - sp.pz[j]));
      }
    }
    console.info(`[marches] ${L.toFixed(1)} m, rayon ${radius.toFixed(1)} m, pente ${(100 * grade).toFixed(1)} %, écart ${gap.toFixed(1)} m`);
    console.info(`[marches] trous ${lay.gaps.map((g) => `${g.foot.toFixed(0)}/${g.lip.toFixed(1)}→${g.end.toFixed(1)}`).join(', ')} ; vide dès ${lay.voidFrom.toFixed(0)} m ; bas du toboggan ${lay.slideEnd.toFixed(0)} m`);
    expect(radius).toBeGreaterThanOrEqual(8);
    expect(grade).toBeLessThanOrEqual(0.125);
    expect(gap).toBeGreaterThanOrEqual(19.5);
    // Départ et premier virage : larges.
    for (let d = -40; d < lay.funnelFrom; d += 2) expect(lay.half((d + L) % L)).toBe(8);
  });

  it('largeurs : 11, 9, 7 et 5,2 m, sans à-coup ; trous de 16 à 19 m', () => {
    const wide = (d: number): number => 2 * track.halfWidthAt!(d / L);
    expect([wide(lay.voidFrom + 10), wide(g1.foot - 5), wide(g2.foot - 5), wide(g3.foot - 5), wide(g4.foot - 10), wide(20)].map((x) => Math.round(10 * x) / 10)).toEqual([11, 9, 7, 7, 5.2, 16]);
    for (let d = 0; d < L; d += 0.5) expect(Math.abs(wide(d + 0.5) - wide(d)) / 0.5, `${d}`).toBeLessThan(0.65);
    [16.7, 17.7, 18.7, 19.7].forEach((d, i) => expect(Math.abs(lay.gaps[i].end - lay.gaps[i].lip - d)).toBeLessThan(0.4));
  });

  it('du début du vide au vol : le sol s’arrête au bord dessiné, à 10 cm près, et rien au-delà', () => {
    for (const s0 of Array.from({ length: Math.floor(fly.lip - lay.voidFrom) }, (_, i) => lay.voidFrom + 0.5 + i)) {
      const h = lay.half(s0);
      for (const sg of [-1, 1]) {
        if (!inGap(s0, 0.2)) expect(solid(s0, sg * (h - 0.1)), `${s0} dedans`).toBe(true);
        // Les bras de l'épingle sont à 20 m : plus loin que 6 m, on peut viser l'autre route.
        if (!onPlank(s0)) for (const d of [0.1, 1, 3, 6]) expect(solid(s0, sg * (h + d)), `${s0} +${d}`).toBe(false);
      }
      if (onPlank(s0)) continue;
      if (inGap(s0, -0.2)) expect(solid(s0, 0), `${s0} trou`).toBe(false);
    }
    // Le bord dessiné : les sommets du tablier les plus écartés tombent sur la largeur roulable.
    const pos = (track.root.getObjectByName('terrain') as THREE.Mesh).geometry.getAttribute('position');
    const far = new Map<number, number>();
    for (let i = 0; i < pos.count; i++) {
      const pr = track.spline.project(p.set(pos.getX(i), 0, pos.getZ(i)));
      const s = pr.t * L;
      if (s < lay.voidFrom + 1 || s > fly.lip - 1 || Math.abs(pos.getX(i) - PLANK.x) < 2) continue;
      expect(Math.abs(pr.lateral), `${s}`).toBeLessThanOrEqual(lay.half(s) + 0.1);
      far.set(Math.floor(s), Math.max(far.get(Math.floor(s)) ?? 0, Math.abs(pr.lateral) - lay.half(s)));
    }
    for (const [s, d] of far) expect(d, `${s}`).toBeGreaterThan(-0.1);
  });

  it('pied de tremplin et réception à la même hauteur, départ plat et droit, réception du vol sur le toboggan', () => {
    for (const g of jumps) for (const s of [g.foot, g.end, g.end + 14]) expect(Math.abs(track.spline.baseY(s) - track.spline.baseY(g.lip)), `${s}`).toBeLessThan(0.02);
    for (const g of track.gridSlots!) {
      expect(Math.abs(g.position.z - 220)).toBeLessThan(2.1);
      expect(g.position.y).toBeCloseTo(0, 2);
    }
    expect(track.gridSlots).toHaveLength(12);
    expect(track.ramps[4].glide!.landingT * L).toBeGreaterThan(fly.end);
  });

  it('portes hors des trous, drapeaux à 50 m au moins du tremplin suivant, boîtes et pièces loin du vide', () => {
    const gates = track.checkpoints!;
    expect(gates).toHaveLength(16);
    gates.forEach((g, i) => {
      expect(inGap(g * L, 1), `porte ${i}`).toBe(false);
      expect(((gates[i + 1] ?? 1) - g) * L).toBeLessThan(L / 10);
    });
    let prev = 0;
    for (const f of track.fall!.flags) {
      expect(f.t).toBeGreaterThan(prev);
      prev = f.t;
      expect(2 * lay.half(f.t * L)).toBeGreaterThanOrEqual(8);
      expect(lay.gaps.find((g) => g.foot > f.t * L)!.foot - f.t * L).toBeGreaterThan(50);
    }
    const coins = placeCoins(track);
    for (const [name, list] of [['boîte', track.itemBoxes!], ['pièce', coins.groups.filter((g) => g.kind !== 'ramp').flatMap((g) => coins.positions.slice(g.start, g.start + g.count))]] as const)
      for (const q of list) {
        const pr = track.project(q);
        const half = track.halfWidthAt!(pr.t);
        expect(half, `${name} ${pr.t * L}`).toBeGreaterThan(name === 'boîte' ? 4.4 : 5.8);
        expect(Math.abs(pr.lateral), `${name} ${pr.t * L}`).toBeLessThanOrEqual(half - 1.4);
      }
    // Pièces en l'air : au-dessus du vol final seulement.
    for (const g of coins.groups.filter((x) => x.kind === 'ramp')) expect(g.t * L).toBeGreaterThan(fly.foot);
  });
});

describe('Les Marches du pouvoir : sauts et vol', () => {
  /** Vitesse `v` tenue sur les 8 derniers mètres avant le tremplin `i`, cap et place au choix ; rend l'endroit où il se pose, ou −1. */
  function jump(i: number, cc: Difficulty, stats: KartStats, v: number, o: { lat?: number; yaw?: number } = {}): { land: number; lat: number } {
    const g = lay.gaps[i];
    const k = spawnAt(g.foot - 8, v, cc, stats, o.lat ?? 0);
    const cap = k.yaw + (o.yaw ?? 0);
    const inp = input();
    inp.throttle = 1;
    let flew = false;
    for (let n = 0; n < 600; n++) {
      if (!flew) {
        k.yaw = cap;
        k.velocity.set(Math.sin(cap) * v, 0, Math.cos(cap) * v);
      }
      k.step(DT, inp);
      if (k.returning) return { land: -1, lat: k.lateral };
      if (!k.grounded) flew = true;
      else if (flew) return { land: k.trackT * L, lat: k.lateral };
    }
    return { land: -1, lat: 0 };
  }

  it('chaque saut compte : raté à 75 % de la vitesse du plus lent en 50cc, réussi à 90 %', () => {
    const slow = STATS[0][1];
    const vmax = deriveKartParams(slow, '50cc').vmax;
    jumps.forEach((g, i) => {
      let need = 5;
      while (need < 40 && jump(i, '50cc', slow, need).land < 0) need += 0.1;
      console.info(`[marches] saut ${i + 1} : trou ${(g.end - g.lip).toFixed(1)} m, vitesse minimale ${need.toFixed(1)} m/s = ${((100 * need) / vmax).toFixed(0)} % du plus lent en 50cc`);
      expect(jump(i, '50cc', slow, 0.75 * vmax).land, `${i}`).toBe(-1);
      expect(jump(i, '50cc', slow, 0.9 * vmax).land, `${i}`).toBeGreaterThan(g.end);
    });
  });

  it('à pleine vitesse, chaque saut se pose sur la route avec de bons réglages ; de travers, il est raté', () => {
    jumps.forEach((_, i) => {
      for (const cc of CCS)
        for (const [name, stats] of STATS) {
          const v = deriveKartParams(stats, cc).vmax;
          const ok = [-0.08, -0.04, 0, 0.04, 0.08].filter((yaw) => jump(i, cc, stats, v, { yaw }).land > 0);
          expect(ok.length, `${i} ${cc} ${name}`).toBeGreaterThan(0);
          for (const yaw of [-0.2, 0.2]) expect(jump(i, cc, stats, v, { yaw }).land, `${i} ${cc} ${name} de travers ${yaw}`).toBe(-1);
        }
      // Jusqu'où tient-on un cap faux ? L'Élysée ne pardonne pas plus que le 50cc.
      const room = (cc: Difficulty): number => {
        let n = 0;
        for (let yaw = -0.3; yaw <= 0.3; yaw += 0.01) if (jump(i, cc, STATS[0][1], deriveKartParams(STATS[0][1], cc).vmax, { yaw }).land > 0) n++;
        return n;
      };
      const [a, b] = [room('50cc'), room('elysee')];
      console.info(`[marches] saut ${i + 1} : caps réussis ${(a * 0.57).toFixed(0)}° en 50cc, ${(b * 0.57).toFixed(0)}° en Élysée`);
      expect(b, `${i}`).toBeLessThanOrEqual(a);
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
                const f = simulateGlide(tr, 4, { difficulty: cc, stats, posture, entrySpeed, lateral });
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

describe('Les Marches du pouvoir : balanciers', () => {
  it('fonction du temps de course seul, d’un bord à l’autre, même place en miroir', () => {
    for (const time of [0, 0.4, 1.3, 77.7]) {
      mirror.stepObstacles!(time);
      track.stepObstacles!(time);
      PENDULUMS.forEach((q, i) => {
        const o = track.movingObstacles![i];
        const pr = track.project(o.position);
        expect(pr.t * L).toBeCloseTo(lay.sAt(q.at), 0);
        expect(pr.lateral).toBeCloseTo(pendulumLateral(i, time), 1);
        mirror.stepObstacles!(time);
        expect(mirror.movingObstacles![i].position.x).toBeCloseTo(-o.position.x, 5);
      });
    }
  });

  it('un passage s’ouvre toujours en moins de 2 s, d’un côté ou de l’autre', () => {
    const hit = PENDULUM.radius + T.KART_RADIUS;
    let longest = 0;
    PENDULUMS.forEach((q, i) => {
      const lane = lay.half(lay.sAt(q.at)) - 0.5;
      // Traverser le couloir de la boule, reparti de l'arrêt, prend environ 0,5 s.
      const free = (t0: number): boolean => [-lane, 0, lane].some((x) => [0, 0.1, 0.2, 0.3, 0.4, 0.5].every((d) => Math.abs(pendulumLateral(i, t0 + d) - x) > hit));
      for (let t0 = 0; t0 < q.period; t0 += 0.05) {
        let wait = 0;
        while (!free(t0 + wait) && wait < 9) wait += 0.05;
        longest = Math.max(longest, wait);
      }
    });
    console.info(`[marches] balanciers : attente la plus longue ${longest.toFixed(2)} s`);
    expect(longest).toBeLessThan(2);
  });

  it('toucher la boule pousse dans son sens, vers le bord ; à l’arrêt au milieu, on finit dans le vide', () => {
    const race = new RaceManager(new THREE.Scene(), track, { playerCharacterId: 'philippe', difficulty: '100cc', skipCountdown: true, bots: 0, laps: 1 });
    const k = race.playerKart;
    k.reset(at(lay.sAt(PENDULUMS[0].at), 0), Math.atan2(t.x, t.z));
    let far = 0;
    for (let n = 0; n < 4 / DT && !k.returning; n++) {
      race.step(DT, input());
      far = Math.max(far, Math.abs(k.lateral));
    }
    expect(far).toBeGreaterThan(2);
    expect(k.returning).toBe(true);
  });
});

describe('Les Marches du pouvoir : planche', () => {
  const [sa, sb] = [s(PLANK.x, PLANK.from), s(PLANK.x, PLANK.to)];
  it('3 m de large, vide des deux côtés, l’abscisse avance sans saut du bras 2 au bras 3', () => {
    for (const [tr, sg] of [[track, 1], [mirror, -1]] as const) {
      let last = sa / L;
      for (let z = PLANK.from; z >= PLANK.to; z -= 0.25) {
        expect(tr.sampleGround(sg * PLANK.x, z), `${z}`).not.toBeNull();
        const now = tr.project(p.set(sg * PLANK.x, 0, z)).t;
        expect(now).toBeGreaterThanOrEqual(last - 1e-3);
        expect(now - last).toBeLessThan(T.CHECKPOINT_MAX_STEP_T / 2);
        last = now;
        if (z < 14 && z > 6) for (const d of [-1.7, 1.7]) expect(tr.sampleGround(sg * PLANK.x + d, z)).toBeNull();
      }
      expect(last * L).toBeCloseTo(sb, 0);
    }
  });

  it('d’un bord à l’autre des deux bras, le sol est trouvé même si la dernière requête venait de l’autre bras', () => {
    for (const x of [-64, -80, -95, -108]) for (const [z, other] of [[20, 0], [0, 20]]) for (const d of [-4, 0, 4]) {
      if (Math.abs(d) > lay.half(s(x, z)) - 0.2) continue;
      track.project(p.set(x, 0, other));
      expect(track.sampleGround(x, z + d), `${x} ${z} ${d}`).not.toBeNull();
      track.project(p.set(x, 0, other));
      expect(Math.abs(track.project(p.set(x, 0, z + d)).lateral)).toBeCloseTo(Math.abs(d), 0);
    }
  });

  it('gagne du temps à qui la passe, dans les 4 cylindrées, et le tour compte', () => {
    // Au large, virage de 6 m, planche, virage de 6 m.
    const line: [number, number][] = [[-30, 23.5], [-44, 22.6], [-54, 21.8], [PLANK.x + 6, 21.4]];
    for (let a = 1; a <= 6; a++) line.push([PLANK.x + 6 - 6 * Math.sin((a * Math.PI) / 12), 15.4 + 6 * Math.cos((a * Math.PI) / 12)]);
    for (let a = 0; a <= 6; a++) line.push([PLANK.x + 6 - 6 * Math.cos((a * Math.PI) / 12), 4.4 - 6 * Math.sin((a * Math.PI) / 12)]);
    line.push([-51, -0.5]);
    const from = s(-40, 21);
    const to = s(-54, 0);
    for (const cc of CCS) {
      const time = (plank: boolean): number => {
        const race = new RaceManager(new THREE.Scene(), track, { playerCharacterId: 'philippe', difficulty: cc, skipCountdown: true, bots: 0, laps: 1 });
        const k = race.playerKart;
        const me = new HumanPilot(road, PERFECT, 1, race.player.character.stats, cc);
        let t0 = 0;
        let i = 1;
        const own = input();
        for (let n = 0; n < 90 / DT; n++) {
          let inp = me.drive(k, race.raceTime);
          const d = k.trackT * L;
          if (plank && d > from && d < to) {
            const v = Math.hypot(k.velocity.x, k.velocity.z);
            while (i < line.length - 1 && Math.hypot(line[i][0] - k.position.x, line[i][1] - k.position.z) < 2 + 0.12 * v) i++;
            let e = Math.atan2(line[i][0] - k.position.x, line[i][1] - k.position.z) - k.yaw;
            e -= Math.round(e / (2 * Math.PI)) * 2 * Math.PI;
            const vs = Math.sqrt(144 + 2 * 24 * Math.max(0, k.position.z > 15 ? k.position.x - PLANK.x - 9 : 0));
            own.steer = Math.max(-1, Math.min(1, -4 * e));
            own.throttle = v < vs ? 1 : 0;
            own.brake = v > vs + 0.5 ? 1 : 0;
            inp = own;
          }
          race.step(DT, inp);
          if (!t0 && d > from && d < to) t0 = race.raceTime;
          expect(k.returning, `${cc} planche ${plank} : chute en ${k.position.x.toFixed(1)}, ${k.position.z.toFixed(1)}`).toBe(false);
          if (d > to && d < to + 20) {
            const gate = track.checkpoints!.findIndex((g) => g > k.trackT);
            expect(race.player.nextCheckpoint).toBe(gate);
            return race.raceTime - t0;
          }
        }
        return NaN;
      };
      const [long, short] = [time(false), time(true)];
      console.info(`[marches] planche ${cc} : ${long.toFixed(2)} s par l'épingle, ${short.toFixed(2)} s par la planche, gain ${(long - short).toFixed(2)} s`);
      expect(long - short).toBeGreaterThan(1.5);
      expect(long - short).toBeLessThan(3.8);
    }
  });
});

describe('Les Marches du pouvoir : tours complets', () => {
  it('un pilote parfait boucle sans tomber, dans les 4 cylindrées, tous gabarits, miroir compris', () => {
    const who = ['philippe', ...['speed', 'weight', 'handling', 'acceleration'].flatMap((q) => [1, -1].map((sg) => [...CHARACTERS].sort((a, b) => sg * (a.stats[q as 'speed'] - b.stats[q as 'speed']))[0].id))].map((id) => CHARACTERS.find((c) => c.id === id)!);
    for (const cc of CCS) {
      const a = trial(road, cc, PERFECT, who.length, who);
      const b = trial(mirrorRoad, cc, PERFECT, who.length, who);
      expect([a.falls, b.falls, a.laps + b.laps], `${cc} ${a.where} ${b.where}`).toEqual([0, 0, 2 * who.length]);
      const clean = [...a.clean, ...b.clean];
      console.info(`[marches] tour ${cc} : ${Math.min(...clean).toFixed(1)}–${Math.max(...clean).toFixed(1)} s`);
    }
  });

  it('un humain moyen tombe, et de plus en plus avec la cylindrée : environ 0,5 / 1 / 1,5 / 2 chutes par tour', () => {
    const goal: Record<string, readonly [number, number]> = { '50cc': [0.15, 0.8], '100cc': [0.5, 1.4], '150cc': [0.9, 2.1], elysee: [1.4, 2.9] };
    for (const cc of CCS) {
      const h = trial(road, cc, HUMAN, 60, CHARACTERS);
      const rate = h.falls / h.laps;
      console.info(`[marches] humain moyen ${cc} : ${rate.toFixed(2)} chute par tour, ${h.clean.length} tours sur 60 sans chute`);
      expect(h.laps, cc).toBe(60);
      expect(rate, cc).toBeGreaterThan(goal[cc][0]);
      expect(rate, cc).toBeLessThan(goal[cc][1]);
    }
  }, 180_000);

  it('repartir à l’arrêt du départ ou de n’importe quel drapeau : le tour se finit, pour tous, dans toutes les cylindrées', () => {
    for (const cc of CCS)
      for (const [name, stats] of STATS)
        for (const s of [T.FALL_START_OFFSET, ...track.fall!.flags.map((f) => f.t * L)])
          // Une file à l'arrêt, l'autre lancée : chaque file et chaque élan sont vus à chaque drapeau.
          for (const [lane, v] of [[T.FALL_LANES[0], 0], [T.FALL_LANES[3], 0.4]] as const) {
              const half = lay.half(s);
              const k = spawnAt(s, 0, cc, stats, (lane * Math.min(4.5, half - T.FALL_LANE_MARGIN)) / 4.5);
              k.velocity.copy(t).multiplyScalar(v * k.vmax);
              const me = new HumanPilot(road, PERFECT, 1, stats, cc);
              const id = `${cc} ${name} drapeau ${s.toFixed(0)} file ${lane} v ${v}`;
              let left = false;
              for (let n = 0; n < 120 / DT && !(left && k.trackT < 0.05); n++) {
                track.stepObstacles!(n * DT);
                k.step(DT, me.drive(k, n * DT));
                resolveObstacleCollisions([k], track.movingObstacles);
                left ||= k.trackT > 0.9;
                if (k.returning) break;
              }
              expect([left, k.returning], `${id} en ${(k.trackT * L).toFixed(0)}`).toEqual([true, false]);
            }
  });

  it('quitter le bord, dans les virages comme sur le bras étroit, est une chute immédiate', () => {
    for (const s of [lay.voidFrom + 20, g1.foot - 10, lay.turns[2].from - 15, g4.foot - 10, g4.end + 5]) {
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

  it('décor : rien à moins de 2,2 m du bord ni à moins de 5 m au-dessus de la route, couloir du vol libre', () => {
    const v = new THREE.Vector3();
    const m = new THREE.Matrix4();
    const bad: string[] = [];
    let seen = 0;
    track.decor.updateMatrixWorld(true);
    track.decor.traverse((o) => {
      const g = o as THREE.InstancedMesh;
      if (!g.isMesh || /ciel|mer$|clouds|pigeons/.test(g.name)) return;
      const pos = g.geometry.getAttribute('position');
      for (let k = 0; k < (g.isInstancedMesh ? g.count : 1); k++) {
        if (g.isInstancedMesh) g.getMatrixAt(k, m);
        else m.identity();
        for (let i = 0; i < pos.count; i += 2) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m);
          seen++;
          const { x, y, z } = v;
          if (y > 18 && y < 60 && z > -7 && z < 100 && Math.abs(x + 150) < 11) bad.push(`vol ${g.name} ${x.toFixed(0)} ${y.toFixed(0)} ${z.toFixed(0)}`);
          const pr = track.spline.project(v);
          const d = pr.t * L;
          const up = y - track.spline.baseY(d);
          if (up < -0.3 || up > 5) continue;
          const room = d < lay.voidFrom || d > fly.end ? track.wallHalfWidth + 0.5 : lay.half(d) + 2.2;
          if (Math.abs(pr.lateral) < room) bad.push(`${g.name} ${x.toFixed(0)} ${y.toFixed(0)} ${z.toFixed(0)}`);
        }
      }
    });
    expect(seen).toBeGreaterThan(50_000);
    expect(bad.slice(0, 8)).toEqual([]);
  });

  it('nuages à 6 m au moins sous la route, repères jamais retirés par le mode Fluide, moins de 90 maillages', () => {
    expect(CLOUD_SEA_Y + CLOUD_PUFF_MAX).toBeLessThanOrEqual(Math.min(...track.spline.py) - 6);
    for (const n of ['marches:panneaux', 'marches:bornes', 'marches:drapeaux', 'marches:portiques', 'marches:balanciers', 'marches:ombres']) expect(track.root.getObjectByName(n)!.parent).toBe(track.root);
    // Mode Fluide : palais, viaduc, étages et ciel restent ; nuages, pigeons, montgolfières puis lustres s'en vont.
    for (const n of ['palais', 'viaduc', 'reperes', 'ecriteaux', 'ciel', 'mer']) expect(fluidRule(`marches:${n}`), n).toBe('keep');
    for (const n of ['clouds', 'pigeons', 'ballons', 'lustres-details']) expect(fluidRule(track.decor.getObjectByName(`marches:${n}`)!.name), n).not.toBe('keep');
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
