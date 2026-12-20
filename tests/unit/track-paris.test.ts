import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createParisTrack, createTrack, meta, PARIS_STAIRS_SPEED } from '../../src/track/cities/paris';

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
/** Zone documentée de l'épingle du Sacré-Cœur (escaliers de la Butte) : branches volontairement proches. */
const inButte = (t: number): boolean => {
  const a = gp.stairs.t0 - 40 / L;
  const b = gp.stairs.t1 + 30 / L;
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
    expect(slots.length).toBe(8);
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
    for (const c of cps) expect(c > gp.stairs.t0 && c < gp.stairs.t1).toBe(false);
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

  it('escaliers de la Butte : raccourci praticable entre les branches (cobbles lents)', () => {
    const st = gp.stairs;
    const mx = (st.ax + st.bx) / 2;
    const g = track.sampleGround(mx, st.az);
    expect(g).not.toBeNull();
    expect(g?.surface).toBe('cobbles');
    expect(g?.speedMult).toBe(PARIS_STAIRS_SPEED);
    // le point milieu est entre les murs (raccourci physiquement possible)
    expect(Math.abs(track.project(new THREE.Vector3(mx, 0, st.az)).lateral)).toBeLessThan(track.wallHalfWidth - 0.5);
  });

  it('obstacles mobiles de l’Étoile : 6 voitures qui tournent via update, jamais sous l’Arc', () => {
    const obs = track.movingObstacles;
    expect(obs.length).toBe(6);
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

  it('budget : < 90 draw calls et < 180 k triangles', () => {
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
    expect(tris).toBeLessThan(180_000);
  });

  it('géométries d’InstancedMesh avec attribut color (sinon rendu noir)', () => {
    track.root.traverse((o) => {
      const im = o as THREE.InstancedMesh;
      if (im.isInstancedMesh) expect(im.geometry.getAttribute('color')).toBeDefined();
    });
  });
});
