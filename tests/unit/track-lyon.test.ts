import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack, meta } from '../../src/track/cities/lyon';
import { triangleCount } from '../../src/track/props/lyon/kit';
import { BOUCHON_SPOT } from '../../src/track/props/lyon/details';
import {
  BELLECOUR,
  COBBLES,
  HAIRPIN_R,
  ITEM_ROWS_S,
  LACETS,
  PADS_S,
  PUDDLES,
  RAMPS_S,
  RHONE,
  SAONE,
  TUNNEL,
} from '../../src/track/props/lyon/layout';

const t0 = performance.now();
const track = createTrack();

/** Modulateurs de base au point (bonus des virages relevés, TrackSpline) : les surfaces spéciales les multiplient. */
const bankGrip = (x: number, z: number): number => track.spline.sampleGround(x, z)?.grip ?? 1;
const buildMs = performance.now() - t0;
const L = track.length;
const sp = track.spline;

function frame(s: number): { p: THREE.Vector3; tan: THREE.Vector3; right: THREE.Vector3 } {
  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  sp.frameAt(s, p, tan, right);
  return { p, tan, right };
}
const at = (s: number, lat: number): THREE.Vector3 => {
  const f = frame(s);
  return f.p.addScaledVector(f.right, lat);
};

describe('Lyon — Circuit des Deux Fleuves', () => {
  it('meta + construction + longueur ≈ 1 700 m', () => {
    expect(meta.id).toBe('lyon');
    expect(L).toBeGreaterThan(1550);
    expect(L).toBeLessThan(1800);
    // eslint-disable-next-line no-console
    console.log(`[lyon] L=${L.toFixed(1)} m, build ${buildMs.toFixed(0)} ms, bâtiments ${track.lyon.buildingCount}, arbres ${track.lyon.treeCount}, réverbères ${track.lyon.lampCount}`);
  });

  it('spawn et grille sur la route', () => {
    const s = track.spawn.position;
    expect(track.sampleGround(s.x, s.z)?.surface).toBe('road');
    expect(track.gridSlots?.length).toBe(12);
    for (const g of track.gridSlots ?? []) expect(track.sampleGround(g.position.x, g.position.z)?.surface).toBe('road');
  });

  it('boîtes à objets sur la route (surface road), sol + 1 m', () => {
    const boxes = track.itemBoxes ?? [];
    expect(boxes.length).toBe(ITEM_ROWS_S.reduce((n, r) => n + r.count, 0));
    for (const b of boxes) {
      const g = track.sampleGround(b.x, b.z);
      expect(g?.surface).toBe('road');
      expect(b.y - (g?.height ?? 0)).toBeGreaterThan(0.9);
      expect(Math.abs(track.project(b).lateral)).toBeLessThan(track.roadHalfWidth);
    }
  });

  it('checkpoints : 8–16 portes strictement croissantes, porte 0 à t = 0', () => {
    const cps = track.checkpoints ?? [];
    expect(cps.length).toBeGreaterThanOrEqual(8);
    expect(cps.length).toBeLessThanOrEqual(16);
    expect(cps[0]).toBe(0);
    for (let i = 1; i < cps.length; i++) expect(cps[i]).toBeGreaterThan(cps[i - 1]);
    expect(cps[cps.length - 1]).toBeLessThan(1);
  });

  it('pas de portions de piste à moins de 40 m (lacets : ≥ 2·(W+4), sans croisement)', () => {
    const W = track.wallHalfWidth;
    let minSep = Infinity;
    let minLacet = Infinity;
    for (let i = 0; i < sp.n; i += 3) {
      for (let j = i + 3; j < sp.n; j += 3) {
        let arc = (j - i) * sp.ds;
        arc = Math.min(arc, L - arc);
        if (arc < 100) continue;
        const d = Math.hypot(sp.px[i] - sp.px[j], sp.pz[i] - sp.pz[j]);
        const si = i * sp.ds;
        const sj = j * sp.ds;
        const lacet = si >= LACETS.s0 && si <= LACETS.s1 && sj >= LACETS.s0 && sj <= LACETS.s1;
        if (lacet) minLacet = Math.min(minLacet, d);
        else minSep = Math.min(minSep, d);
      }
    }
    expect(minSep).toBeGreaterThanOrEqual(40);
    expect(minLacet).toBeGreaterThanOrEqual(2 * (W + 4));
  });

  it('pentes ≤ 15 %, lacets serrés (R ≥ 15 m) mais présents (R ≈ 18 m)', () => {
    let maxG = 0;
    for (let i = 0; i < sp.n; i++) maxG = Math.max(maxG, Math.abs(sp.grade[i]));
    expect(maxG).toBeLessThan(0.15);
    let minR = Infinity;
    let minRLacet = Infinity;
    const k = 6;
    for (let i = 0; i < sp.n; i++) {
      const a = (i - k + sp.n) % sp.n;
      const b = (i + k) % sp.n;
      const da = Math.atan2(sp.tz[b], sp.tx[b]) - Math.atan2(sp.tz[a], sp.tx[a]);
      const r = (2 * k * sp.ds) / Math.max(1e-6, Math.abs(Math.atan2(Math.sin(da), Math.cos(da))));
      const s = i * sp.ds;
      if (s >= LACETS.s0 && s <= LACETS.s1) minRLacet = Math.min(minRLacet, r);
      else minR = Math.min(minR, r);
    }
    expect(minR).toBeGreaterThan(17);
    expect(minRLacet).toBeGreaterThan(15);
    expect(minRLacet).toBeLessThan(HAIRPIN_R + 3);
    // Fourvière : on monte d'au moins 15 m
    let top = 0;
    for (let i = 0; i < sp.n; i++) top = Math.max(top, sp.py[i]);
    expect(top).toBeGreaterThan(15);
  });

  it('zones pavées (cobbles) dans le Vieux-Lyon, grip réduit', () => {
    let n = 0;
    for (let s = COBBLES.s0 + 2; s < COBBLES.s1 - 2; s += 10) {
      const p = at(s, 2);
      const g = track.sampleGround(p.x, p.z);
      expect(g?.surface).toBe('cobbles');
      expect(g?.grip ?? 1).toBeLessThan(1);
      n++;
    }
    expect(n).toBeGreaterThan(10);
    // hors zone : route normale, grip par défaut
    const p = at(COBBLES.s0 - 30, 0);
    const g = track.sampleGround(p.x, p.z);
    expect(g?.surface).toBe('road');
    expect(g?.grip ?? 1).toBe(1);
  });

  it('flaques des berges : surface water, grip 0.7', () => {
    for (const pd of PUDDLES) {
      const p = at(pd.s, pd.lat);
      const g = track.sampleGround(p.x, p.z);
      expect(g?.surface).toBe('water');
      const grip = g?.grip ?? 1;
      expect(grip).toBeCloseTo(0.7 * bankGrip(p.x, p.z));
    }
  });

  it('2 tremplins (11 et 16), 3 pads', () => {
    expect(track.ramps.map((r) => r.launchUp)).toEqual(RAMPS_S.map((r) => r.launchUp));
    expect(track.ramps.some((r) => r.launchUp === 16)).toBe(true);
    for (const r of RAMPS_S) {
      const f = frame(r.s + 3);
      expect(track.sampleGround(f.p.x, f.p.z)?.surface).toBe('ramp');
    }
    for (const pd of PADS_S) {
      const p = at(pd.s + 4, pd.lat);
      expect(track.sampleGround(p.x, p.z)?.surface).toBe('boost');
    }
    // 2 pads dans le tube néon
    expect(PADS_S.filter((p) => p.s >= TUNNEL.sNeon && p.s + 8 <= TUNNEL.s1).length).toBe(2);
  });

  it('4 ponts (2 sur le Rhône, 2 sur la Saône)', () => {
    const br = track.lyon.bridges;
    expect(br.length).toBe(4);
    expect(br.filter((b) => b.river.name === 'Rhône').length).toBe(2);
    expect(br.filter((b) => b.river.name === 'Saône').length).toBe(2);
  });

  it('traboule : raccourci plus court, pavé, t continu, murs et pilier', () => {
    const tr = track.lyon.traboule;
    expect(tr.mainLength - tr.len).toBeGreaterThan(15);
    // milieu du passage (à côté du pilier) : capturé, hors du couloir principal
    const mid = tr.a.clone().lerp(tr.b, 0.5).addScaledVector(tr.right, 2.4);
    expect(Math.abs(track.spline.lateralOf(mid.x, mid.z))).toBeGreaterThan(track.wallHalfWidth);
    const g = track.sampleGround(mid.x, mid.z);
    expect(g?.surface).toBe('cobbles');
    const pr = track.project(mid);
    expect(pr.t).toBeGreaterThan(tr.tA);
    expect(pr.t).toBeLessThan(tr.tB);
    // butée du Kart (|lat| ≤ W − rayon) ⇔ murs de la traboule
    expect(Math.abs(pr.lateral)).toBeLessThan(track.wallHalfWidth - 0.9);
    const wall = tr.a.clone().lerp(tr.b, 0.5).addScaledVector(tr.right, tr.halfWidth + 0.5);
    expect(Math.abs(track.project(wall).lateral)).toBeGreaterThan(track.wallHalfWidth - 0.9);
    // t croissant le long du passage
    let prev = -1;
    for (let k = 1; k < 10; k++) {
      const q = tr.a.clone().lerp(tr.b, k / 10).addScaledVector(tr.right, -2);
      const t = track.project(q).t;
      expect(t).toBeGreaterThan(prev);
      prev = t;
    }
    expect(track.movingObstacles?.length).toBe(1);
    // la route principale n'est pas « aspirée » par la traboule
    const road = at(900, 0);
    expect(track.sampleGround(road.x, road.z)?.surface).toBe('cobbles');
    expect(Math.abs(track.project(road).lateral)).toBeLessThan(0.5);
  });

  it('immeubles répartis : Presqu\'île et Vieux-Lyon bâtis, rien sur la piste ni sur le bouchon', () => {
    const W = track.wallHalfWidth;
    const bf = frame(BOUCHON_SPOT.s);
    let presqu = 0;
    let vieux = 0;
    let croix = 0;
    for (const p of track.lyon.decor.ville.maisons) {
      const half = Math.min(p.w, p.d) / 2 - 0.6;
      // les immeubles de la Croix-Rousse coiffent le tunnel : seuls ceux-là sont au-dessus du tracé
      const s = track.project(new THREE.Vector3(p.x, 0, p.z)).t * L;
      if (s < TUNNEL.s0 || s > TUNNEL.s1) expect(Math.abs(track.spline.lateralOf(p.x, p.z)) - half).toBeGreaterThan(W);
      else if (Math.abs(track.spline.lateralOf(p.x, p.z)) < W + 5) expect(p.y).toBeGreaterThan(9.4);
      // bouchon (repère de la piste)
      const du = (p.x - bf.p.x) * bf.tan.x + (p.z - bf.p.z) * bf.tan.z;
      const dv = (p.x - bf.p.x) * bf.right.x + (p.z - bf.p.z) * bf.right.z;
      const inBouchon =
        Math.abs(du) < BOUCHON_SPOT.halfAlong + half && dv < -(W + BOUCHON_SPOT.latInner) + half && dv > -(W + BOUCHON_SPOT.latOuter) - half;
      expect(inBouchon).toBe(false);
      const inBellecour = p.x > BELLECOUR.x0 && p.x < BELLECOUR.x1 && p.z > BELLECOUR.z0 && p.z < BELLECOUR.z1;
      expect(inBellecour).toBe(false);
      if (p.x > SAONE.x + SAONE.halfWidth && p.x < RHONE.x - RHONE.halfWidth && p.z > -30 && p.z < 300) presqu++;
      if (p.x < SAONE.x - SAONE.halfWidth && p.x > -200 && p.z > -40 && p.z < 200) vieux++;
      if (p.x > -25 && p.x < 138 && p.z < -60) croix++;
    }
    // eslint-disable-next-line no-console
    console.log(`[lyon] immeubles : Presqu'île ${presqu}, Vieux-Lyon ${vieux}, Croix-Rousse ${croix}`);
    // rangées seules : les îlots de remplissage (4 façades et plus chacun) ne sont plus comptés ici
    expect(presqu).toBeGreaterThan(90);
    expect(vieux).toBeGreaterThan(40);
    expect(croix).toBeGreaterThan(30);
  });

  it('budget : < 80 draw calls, ≤ 170 k triangles', () => {
    let meshes = 0;
    track.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++;
    });
    const tris = triangleCount(track.root);
    // eslint-disable-next-line no-console
    console.log(`[lyon] draw calls=${meshes}, triangles=${tris}`);
    expect(meshes).toBeLessThan(80);
    expect(tris).toBeLessThanOrEqual(170_000);
  });

  it('géométries instanciées avec attribut color (sinon rendu noir)', () => {
    track.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.Material & { vertexColors?: boolean };
      if (mat.vertexColors) expect(m.geometry.getAttribute('color')).toBeDefined();
    });
  });

  it('update anime sans erreur ; requêtes sans allocation', () => {
    expect(() => track.update(1 / 60, 2.5)).not.toThrow();
    const p = at(500, 1);
    expect(track.sampleGround(p.x, p.z)).toBe(track.sampleGround(p.x + 0.5, p.z));
    expect(track.project(p)).toBe(track.project(p));
  });
});
