import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createParisTrack, createTrack, meta, PARIS_PASSAGE } from '../../src/track/cities/paris';
import { buildParisLayout } from '../../src/track/props/paris/layout';
import { Kart } from '../../src/physics/Kart';
import { CHECKPOINT_MAX_STEP_T, ENGINE_ACCEL, FIXED_DT, KART_RADIUS, MAX_SPEED, TURN_RATE_HIGH } from '../../src/physics/tuning';
import { getBotShortcuts, shortcutGain } from '../../src/ai/shortcutPaths';
import { getRacingLine } from '../../src/ai/racingLine';
import { AI_LEVELS, AI_SHORTCUT_MIN_GAIN } from '../../src/ai/aiTuning';
import { resolveObstacleCollisions } from '../../src/physics/collisions';
import { centerPath, densify, gatesPassed, pilot, smooth } from './helpers/shortcutPilot';

const track = createParisTrack();
const gp = track.gameplay;
const L = track.length;
const sp = track.spline;

function frame(t: number): { p: THREE.Vector3; tan: THREE.Vector3; right: THREE.Vector3 } {
  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  sp.frameAt(t * L, p, tan, right);
  return { p, tan, right };
}
/** Zone documentée de l'épingle du Sacré-Cœur : branches volontairement proches (terre-plein entre les deux). */
const inButte = (t: number): boolean => {
  const a = gp.butte.t0 - 40 / L;
  const b = gp.butte.t1 + 30 / L;
  return t >= a && t <= b;
};

const _q = new THREE.Vector3();
/** Le segment direct entre deux échantillons reste-t-il entre les murs (pas de saut de mur) ? */
function drivable(i: number, j: number): boolean {
  for (let k = 1; k < 12; k++) {
    const f = k / 12;
    _q.set(sp.px[i] + (sp.px[j] - sp.px[i]) * f, 0, sp.pz[i] + (sp.pz[j] - sp.pz[i]) * f);
    if (Math.abs(track.project(_q).lateral) > track.wallHalfWidth - 0.5) return false;
  }
  return true;
}

describe('Paris — Grand Prix de l’Étoile', () => {
  it('meta conforme au registre, createTrack exporté', () => {
    expect(meta.id).toBe('paris');
    expect(meta.milestone).toBe('M4');
    expect(typeof createTrack).toBe('function');
  });

  it('longueur ≈ 2 200 m', () => {
    expect(L).toBeGreaterThan(2050);
    expect(L).toBeLessThan(2400);
  });

  it('spawn et grille sur la route, face au sens de la course', () => {
    const s = track.spawn.position;
    const hit = track.sampleGround(s.x, s.z);
    expect(hit?.surface).toBe('road');
    expect(Math.abs((hit?.height ?? 99) - s.y)).toBeLessThan(0.05);
    const pr = track.project(s);
    expect(track.spawn.forward.dot(pr.tangent)).toBeGreaterThan(0.99);
    const slots = track.gridSlots ?? [];
    expect(slots.length).toBe(12);
    for (const slot of slots) {
      expect(track.sampleGround(slot.position.x, slot.position.z)?.surface).toBe('road');
      expect(track.project(slot.position).t).toBeGreaterThan(0.95);
    }
  });

  it('pentes < 10 % et portions non adjacentes séparées (sauf épingle de la Butte, documentée)', () => {
    let maxG = 0;
    for (let i = 0; i < sp.n; i++) maxG = Math.max(maxG, Math.abs(sp.grade[i]));
    expect(maxG).toBeLessThan(0.1);
    const W = track.wallHalfWidth;
    for (let i = 0; i < sp.n; i += 4) {
      for (let j = i + 4; j < sp.n; j += 4) {
        let arc = (j - i) * sp.ds;
        arc = Math.min(arc, L - arc);
        if (arc < 90) continue;
        const d = Math.hypot(sp.px[i] - sp.px[j], sp.pz[i] - sp.pz[j]);
        if (inButte(i / sp.n) && inButte(j / sp.n)) {
          // seules exceptions : les deux branches de l'épingle (raccourci des escaliers), même hauteur
          if (d < 2 * W) expect(Math.abs(sp.py[i] - sp.py[j])).toBeLessThan(3);
          continue;
        }
        expect(d).toBeGreaterThan(2 * (W + 4));
      }
    }
  }, 30000); // ≈ 360 k assertions : lent quand toute la suite tourne en parallèle

  it('tremplins (11 et 16) et pads (3) détectés au sol', () => {
    expect(track.ramps.map((r) => r.launchUp).sort()).toEqual([11, 16]);
    for (const r of gp.ramps) {
      const { p, tan } = frame(r.t);
      expect(track.sampleGround(p.x + tan.x * 3, p.z + tan.z * 3)?.surface).toBe('ramp');
    }
    expect(gp.pads.length).toBe(3);
    for (const pad of gp.pads) {
      const { p, right, tan } = frame(pad.t);
      const x = p.x + right.x * pad.lateral + tan.x * 4;
      const z = p.z + right.z * pad.lateral + tan.z * 4;
      expect(track.sampleGround(x, z)?.surface).toBe('boost');
    }
  });

  it('3 rangées de boîtes sur la piste (route ou pavés), à 1 m du sol', () => {
    const boxes = track.itemBoxes ?? [];
    expect(gp.itemRows.length).toBe(3);
    expect(boxes.length).toBe(gp.itemRows.reduce((n, r) => n + r.count, 0));
    for (const b of boxes) {
      const pr = track.project(b);
      expect(Math.abs(pr.lateral)).toBeLessThan(track.roadHalfWidth - 1.4);
      const g = track.sampleGround(b.x, b.z);
      expect(['road', 'cobbles']).toContain(g?.surface);
      expect(b.y - (g?.height ?? 0)).toBeGreaterThan(0.95);
    }
  });

  it('checkpoints croissants, aucun dans l’épingle, anti-raccourci ailleurs', () => {
    const cps = track.checkpoints ?? [];
    expect(cps.length).toBeGreaterThanOrEqual(8);
    expect(cps.length).toBeLessThanOrEqual(16);
    expect(cps[0]).toBe(0);
    for (let i = 1; i < cps.length; i++) expect(cps[i]).toBeGreaterThan(cps[i - 1]);
    for (const c of cps) expect(c > gp.butte.t0 && c < gp.butte.t1).toBe(false);
    for (let i = 0; i < sp.n; i += 6) {
      for (let j = i + 6; j < sp.n; j += 6) {
        const ti = i / sp.n;
        const tj = j / sp.n;
        if (inButte(ti) && inButte(tj)) continue;
        const fwd = (tj - ti) * L;
        const d = Math.hypot(sp.px[i] - sp.px[j], sp.pz[i] - sp.pz[j]);
        if (d > 80) continue;
        // raccourci physiquement possible seulement si le trajet direct reste entre les murs
        if (!drivable(i, j)) continue;
        if (fwd > 40 && fwd > 2 * d) expect(cps.filter((c) => c > ti && c < tj).length).toBeGreaterThanOrEqual(2);
        if (L - fwd > 40 && L - fwd > 2 * d) expect(cps.filter((c) => c > tj || c < ti).length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('montée de Montmartre en pavés (cobbles, grip < 1) ; ailleurs route à grip 1', () => {
    const [a, b] = gp.cobbles;
    let n = 0;
    for (let k = 1; k < 10; k++) {
      const t = a + ((b - a) * k) / 10;
      const { p } = frame(t);
      const g = track.sampleGround(p.x, p.z);
      if (g?.surface === 'ramp') continue;
      expect(g?.surface).toBe('cobbles');
      expect(g?.grip ?? 1).toBeLessThan(1);
      n++;
    }
    expect(n).toBeGreaterThan(5);
    const { p } = frame(0.1);
    const g = track.sampleGround(p.x, p.z);
    expect(g?.surface).toBe('road');
    expect(g?.grip ?? 1).toBe(1);
    expect(g?.speedMult ?? 1).toBe(1);
  });

  it('obstacles mobiles de l’Étoile : 6 voitures qui tournent via update, jamais sous l’Arc', () => {
    // 6 voitures, les colonnes fixes de la Galerie de la Madeleine, puis la douane (deux fûts, barrière, guérite)
    expect(track.movingObstacles.length).toBe(6 + PARIS_PASSAGE.pillars.length + 14);
    const obs = track.movingObstacles.slice(0, 6);
    track.update(1 / 60, 0);
    const before = obs.map((o) => o.position.clone());
    track.update(1 / 60, 2);
    const et = gp.etoile;
    obs.forEach((o, i) => {
      const moved = o.position.distanceTo(before[i]);
      expect(moved).toBeGreaterThan(15); // ≈ 10 m/s × 2 s (corde)
      expect(moved).toBeLessThan(21);
      const r = Math.hypot(o.position.x - et.x, o.position.z - et.z);
      expect(r).toBeGreaterThan(et.r - track.roadHalfWidth);
      expect(r).toBeLessThan(et.r + track.roadHalfWidth);
    });
    // sens de course : la voiture avance comme la tangente de la piste
    const o = obs[0];
    const p0 = o.position.clone();
    track.update(1 / 60, 2.1);
    const v = o.position.clone().sub(p0);
    const pr = track.project(p0);
    if (Math.abs(pr.lateral) < track.roadHalfWidth) expect(v.dot(pr.tangent)).toBeGreaterThan(0);
  });

  it('budget : < 90 draw calls et ≤ 155 k triangles (dont ≈ 5 k pour le Louvre)', () => {
    let calls = 0;
    let tris = 0;
    const count = (o: THREE.Object3D): void => {
      if (o instanceof THREE.LOD) {
        count(o.levels[0].object);
        return;
      }
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        calls++;
        const g = m.geometry;
        const t = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
        tris += t * ((o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1);
      }
      for (const c of o.children) count(c);
    };
    count(track.root);
    console.info(`[paris] longueur ${L.toFixed(0)} m, draw calls ${calls}, triangles ${Math.round(tris)}`);
    expect(calls).toBeLessThan(90);
    expect(tris).toBeLessThanOrEqual(155_000);
  });

  it('géométries d’InstancedMesh avec attribut color (sinon rendu noir)', () => {
    track.root.traverse((o) => {
      const im = o as THREE.InstancedMesh;
      if (im.isInstancedMesh) expect(im.geometry.getAttribute('color')).toBeDefined();
    });
  });
});

describe('Paris — raccourci « Galerie de la Madeleine » (passage couvert à pads)', () => {
  const ps = track.passage;
  const sc = track.shortcuts?.[0];

  it('déclaré pour la minimap, les pièces et les bots ; entrée avant la sortie, chemin plus court', () => {
    expect(track.shortcuts?.length).toBe(1);
    expect(sc?.name).toBe(PARIS_PASSAGE.name);
    let dT = ps.exitT - ps.entryT;
    if (dT < 0) dT += 1;
    expect(dT * L).toBeGreaterThan(ps.length + 15);
    expect(dT).toBeLessThan(0.05);
    // aucune porte de checkpoint n'est sautée : t interpolé dans le couloir (pas de saut de t)
    const mid = ps.path[Math.floor(ps.path.length / 2)];
    const tm = track.project(mid).t;
    expect(tm).toBeGreaterThan(ps.entryT);
    expect(tm).toBeLessThan(ps.exitT);
    expect(track.touchShortcuts?.(mid)).toBe(0);
  });

  it('praticable (sol route/boost, entre les butées) et hors de la chaussée en son milieu', () => {
    const limit = track.wallHalfWidth - KART_RADIUS;
    for (const p of densify(ps.path, 0.5)) {
      const g = track.sampleGround(p.x, p.z);
      expect(['road', 'boost']).toContain(g?.surface);
      expect(Math.abs((g?.height ?? 99) - p.y)).toBeLessThan(0.3);
      expect(Math.abs(track.project(p).lateral)).toBeLessThan(limit);
    }
    const mid = ps.path[Math.floor(ps.path.length / 2)];
    expect(Math.abs(ps.corridor.baseProject(mid).lateral)).toBeGreaterThan(track.wallHalfWidth);
  });

  it('contient des pads de boost (au moins 2), hors de la chaussée principale', () => {
    expect(ps.pads.length).toBeGreaterThanOrEqual(2);
    for (const pad of ps.pads) {
      const g = track.sampleGround(pad.center.x, pad.center.z);
      expect(g?.surface).toBe('boost');
      // le pad est dans le passage : un kart qui reste sur la route ne peut pas l'attraper
      for (const u of [-pad.halfLength, 0, pad.halfLength]) {
        for (const v of [-pad.halfWidth, 0, pad.halfWidth]) {
          const x = pad.center.x + pad.dir.x * u - pad.dir.z * v;
          const z = pad.center.z + pad.dir.z * u + pad.dir.x * v;
          expect(Math.abs(ps.corridor.baseProject(new THREE.Vector3(x, 0, z)).lateral)).toBeGreaterThan(track.roadHalfWidth);
        }
      }
    }
    // ailleurs dans le passage : pas de boost
    const p0 = ps.path[1];
    expect(track.sampleGround(p0.x, p0.z)?.surface).not.toBe('boost');
  });

  it('gain 1,0–1,8 s en 150cc (même pilote), pads franchis, colonnes évitées', () => {
    const sIn = ps.entryT * L;
    let sOut = ps.exitT * L;
    if (sOut < sIn) sOut += L;
    const s0 = sIn - 90;
    const s1 = sOut + 70;
    const side = -1; // entrée à gauche
    const pre = centerPath(sp, s0, sIn - 10, (s) => side * 4 * Math.max(0, Math.min(1, (s - (sIn - 40)) / 28)));
    const post = centerPath(sp, sOut + 10, s1, (s) => side * 4 * Math.max(0, 1 - (s - (sOut + 10)) / 28));
    const route = smooth(densify([...pre, ...ps.path, ...post], 1), 3, 2);
    let pads = 0;
    let bumps = 0;
    const cut = pilot(track, route, {
      startSpeed: 24,
      latAcc: 20,
      onStep: (k) => {
        const b0 = k.bumpCount;
        resolveObstacleCollisions([k], track.movingObstacles);
        bumps += k.bumpCount - b0;
        pads = k.boostPadCount;
      },
    });
    const main = pilot(createParisTrack(), smooth(densify(centerPath(sp, s0, s1), 1), 8, 3), { startSpeed: 24, latAcc: 20 });
    const gain = main.time - cut.time;
    console.info(
      `[paris] ${PARIS_PASSAGE.name} : passage ${ps.length.toFixed(0)} m pour ${(sOut - sIn).toFixed(0)} m de route ; principal ${main.time.toFixed(2)} s, raccourci ${cut.time.toFixed(2)} s ⇒ gain ${gain.toFixed(2)} s · pads ${pads} · colonnes touchées ${bumps} · murs ${cut.wallHits}`,
    );
    expect(cut.reached).toBe(true);
    expect(main.reached).toBe(true);
    expect(cut.respawns).toBe(0);
    expect(cut.wallHits).toBe(0);
    expect(bumps).toBe(0);
    expect(pads).toBe(ps.pads.length);
    expect(cut.surfaces.has('boost')).toBe(true);
    expect(cut.maxTJump).toBeLessThan(CHECKPOINT_MAX_STEP_T / 5);
    expect(gain).toBeGreaterThanOrEqual(1.0);
    expect(gain).toBeLessThanOrEqual(1.8);
    // (tour complet par la Galerie, portes dans l'ordre : tests/unit/track-shortcuts.test.ts)
  });

  it('risque : couper la corde du virage central fait percuter les colonnes de fonte', () => {
    expect(ps.pillars.length).toBe(PARIS_PASSAGE.pillars.length);
    // ligne « trop serrée » : l'axe décalé vers l'intérieur du virage, au niveau des colonnes
    const inner = ps.path.map((p, i) => {
      const a = ps.path[Math.max(0, i - 1)];
      const b = ps.path[Math.min(ps.path.length - 1, i + 1)];
      const d = new THREE.Vector3().subVectors(b, a).setY(0).normalize();
      const pl = ps.pillars[0].position;
      const n = new THREE.Vector3(-d.z, 0, d.x);
      const sgn = Math.sign((pl.x - p.x) * n.x + (pl.z - p.z) * n.z) || 1;
      const f = Math.sin((Math.PI * i) / (ps.path.length - 1));
      return p.clone().addScaledVector(n, sgn * 3.3 * f * f);
    });
    let bumps = 0;
    pilot(track, smooth(densify(inner, 1), 2, 1), {
      startSpeed: 18,
      latAcc: 20,
      onStep: (k) => {
        const b0 = k.bumpCount;
        resolveObstacleCollisions([k], track.movingObstacles);
        bumps += k.bumpCount - b0;
      },
    });
    expect(bumps).toBeGreaterThan(0);
  });

  it('terre-plein de l’épingle du Sacré-Cœur : impossible de couper d’une branche à l’autre', () => {
    const h = buildParisLayout(false).centers.butte;
    for (const [x, fromZ, dir] of [
      [h.x + 12, h.z + 8, -1],
      [h.x + 25, h.z - 8, 1],
      [h.x + 6, h.z + 7, -1],
    ] as const) {
      const k = new Kart(track, { difficulty: '150cc' });
      const g = track.sampleGround(x, fromZ);
      k.reset(new THREE.Vector3(x, g?.height ?? 17, fromZ), dir < 0 ? Math.PI : 0);
      for (let i = 0; i < 240; i++) k.step(FIXED_DT, { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false });
      // le kart reste de son côté du muret
      expect((k.position.z - h.z) * -dir).toBeGreaterThan(1.0);
    }
  });

  /** Simulation partagée : 3 bots Élysée (115 s, physique + obstacles), usage de la Galerie et pads du passage. */
  let botRun: Promise<{ dist: number[]; used: boolean[]; padsIn: number[]; respawns: number[]; gates: number[] }> | null = null;
  const runBots = (): Promise<{ dist: number[]; used: boolean[]; padsIn: number[]; respawns: number[]; gates: number[] }> => {
    botRun ??= (async () => {
      const { createBotBrain } = await import('../../src/ai/BotDriver');
      const { makeContext, makeRacer } = await import('./aiHelpers');
      const t = createParisTrack();
      const slots = t.gridSlots ?? [];
      const karts: Kart[] = [];
      const racers = [];
      for (let i = 0; i < 3; i++) {
        const k = new Kart(t, { difficulty: 'elysee' });
        k.reset(slots[i].position, Math.atan2(slots[i].forward.x, slots[i].forward.z));
        karts.push(k);
        const r = makeRacer(i, k);
        r.isPlayer = false;
        racers.push(r);
      }
      const ctx = makeContext(t, racers, 'elysee');
      const brains = racers.map((_, i) => createBotBrain({ difficulty: 'elysee', lineOffset: (i - 1) * 2, seed: 7 + i, skill: 1 }));
      const prevT = karts.map((k) => t.project(k.position).t);
      const dist = karts.map(() => 0);
      const ts: number[][] = karts.map((k) => [t.project(k.position).t]);
      const used = karts.map(() => false);
      const padsIn = karts.map(() => 0);
      const cor = t.passage.corridor;
      let time = 0;
      for (let step = 0; step < 115 * 120; step++) {
        time += FIXED_DT;
        t.update(FIXED_DT, time);
        for (let i = 0; i < karts.length; i++) brains[i].update(FIXED_DT, racers[i], ctx);
        for (let i = 0; i < karts.length; i++) {
          const k = karts[i];
          const before = k.boostPadCount;
          k.step(FIXED_DT, racers[i].input);
          const inPassage = cor.captures(k.position.x, k.position.z, cor.baseProject(k.position).lateral);
          if (inPassage) used[i] = true;
          if (inPassage && k.boostPadCount > before) padsIn[i]++;
        }
        resolveObstacleCollisions(karts, t.movingObstacles);
        for (let i = 0; i < karts.length; i++) {
          const k = karts[i];
          let d = k.trackT - prevT[i];
          if (d < -0.5) d += 1;
          if (d > 0.5) d -= 1;
          dist[i] += d;
          prevT[i] = k.trackT;
          ts[i].push(k.trackT);
          racers[i].progress = dist[i] * t.length;
        }
        ctx.raceTime += FIXED_DT;
      }
      const cps = t.checkpoints ?? [];
      const out = { dist, used, padsIn, respawns: karts.map((k) => k.respawnCount), gates: ts.map((list) => gatesPassed(cps, list, 1)) };
      console.info(
        `[paris] bots Élysée en 115 s : tours ${dist.map((d) => d.toFixed(2)).join(' / ')} · Galerie prise ${used.join('/')} · pads du passage ${padsIn.join('/')} · respawns ${out.respawns.join('/')}`,
      );
      return out;
    })();
    return botRun;
  };

  it('bots Élysée : bouclent un tour valide (portes dans l’ordre) avec la Galerie installée', async () => {
    const r = await runBots();
    for (const d of r.dist) expect(d).toBeGreaterThan(1.0);
    for (const n of r.respawns) expect(n).toBe(0);
    for (const g of r.gates) expect(g).toBeGreaterThanOrEqual((track.checkpoints ?? []).length);
  }, 120_000);

  // Les bots ne prennent un raccourci que si leur modèle (src/ai/shortcutPaths.ts, `shortcutGain`, fichier de
  // agent-ai-gameplay) le juge rentable : ce test suit ce verdict (il est actif avec le modèle actuel).
  const botGain = shortcutGain(track, getBotShortcuts(track)[0], getRacingLine(track), MAX_SPEED, ENGINE_ACCEL, TURN_RATE_HIGH * AI_LEVELS.elysee.turnSafety);
  it.skipIf(botGain <= AI_SHORTCUT_MIN_GAIN)('bots Élysée : prennent la Galerie et ses pads', async () => {
    const r = await runBots();
    expect(r.used.some(Boolean)).toBe(true);
    expect(r.padsIn.some((n) => n > 0)).toBe(true);
  }, 120_000);
});
