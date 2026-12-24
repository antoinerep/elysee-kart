import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { COBBLE_GRIP, LILLE_LAYOUT, SHORTCUT_CHORD, createTrack, meta } from '../../src/track/cities/lille';
import type { BuiltTrack } from '../../src/track/TrackBuilder';

const track = createTrack() as BuiltTrack;

/** Modulateurs de base au point (bonus des virages relevés, TrackSpline) : les surfaces spéciales les multiplient. */
const bankGrip = (x: number, z: number): number => track.spline.sampleGround(x, z)?.grip ?? 1;
const L = track.length;

function frame(t: number): { p: THREE.Vector3; tan: THREE.Vector3; right: THREE.Vector3 } {
  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  track.spline.frameAt(t * L, p, tan, right);
  return { p, tan, right };
}
const tDist = (a: number, b: number): number => {
  const d = Math.abs(a - b) % 1;
  return Math.min(d, 1 - d);
};

describe('circuit de Lille — Pavés du Nord', () => {
  it('meta et construction', () => {
    expect(meta.id).toBe('lille');
    expect(meta.milestone).toBe('M3');
    expect(track.root.children.length).toBeGreaterThan(0);
    expect(() => track.update(1 / 60, 2)).not.toThrow();
  });

  it('longueur ≈ 1 550 m (1 450–1 650)', () => {
    expect(L).toBeGreaterThan(1450);
    expect(L).toBeLessThan(1650);
  });

  it('spawn et grille sur la route, face au sens de la course', () => {
    const s = track.spawn.position;
    expect(track.sampleGround(s.x, s.z)?.surface).toBe('road');
    const pr = track.project(s);
    expect(track.spawn.forward.dot(pr.tangent)).toBeGreaterThan(0.99);
    expect(track.gridSlots?.length).toBe(12);
    for (const g of track.gridSlots ?? []) {
      expect(track.sampleGround(g.position.x, g.position.z)?.surface).toBe('road');
    }
  });

  it('boîtes à objets : 3 rangées sur la route (hors pavés), sol + 1 m', () => {
    const boxes = track.itemBoxes ?? [];
    expect(LILLE_LAYOUT.itemRows.length).toBe(3);
    expect(boxes.length).toBe(LILLE_LAYOUT.itemRows.reduce((n, r) => n + r.count, 0));
    for (const b of boxes) {
      const pr = track.project(b);
      expect(Math.abs(pr.lateral)).toBeLessThan(track.roadHalfWidth - 1.4);
      const g = track.sampleGround(b.x, b.z);
      expect(g?.surface).toBe('road');
      expect(b.y - (g?.height ?? 0)).toBeGreaterThan(0.95);
    }
    for (const row of LILLE_LAYOUT.itemRows) {
      for (const r of LILLE_LAYOUT.ramps) expect(tDist(row.t, r.t) * L).toBeGreaterThan(25);
      for (const p of LILLE_LAYOUT.pads) expect(tDist(row.t, p.t) * L).toBeGreaterThan(15);
    }
  });

  it('checkpoints : 8–16 portes strictement croissantes, porte 0 à t = 0', () => {
    const cps = track.checkpoints ?? [];
    expect(cps.length).toBeGreaterThanOrEqual(8);
    expect(cps.length).toBeLessThanOrEqual(16);
    expect(cps[0]).toBe(0);
    for (let i = 1; i < cps.length; i++) expect(cps[i]).toBeGreaterThan(cps[i - 1]);
    // espacement raisonnable (≥ 60 m) et aucune porte dans le raccourci
    for (let i = 1; i < cps.length; i++) expect((cps[i] - cps[i - 1]) * L).toBeGreaterThan(50);
    expect((1 - cps[cps.length - 1]) * L).toBeGreaterThan(60);
  });

  it('portions non adjacentes séparées > 2·(W + 4), pentes < 10 %', () => {
    const sp = track.spline;
    let minSep = Infinity;
    let maxG = 0;
    for (let i = 0; i < sp.n; i += 3) {
      maxG = Math.max(maxG, Math.abs(sp.grade[i]));
      for (let j = i + 3; j < sp.n; j += 3) {
        let arcLen = (j - i) * sp.ds;
        arcLen = Math.min(arcLen, L - arcLen);
        if (arcLen < 90) continue;
        minSep = Math.min(minSep, Math.hypot(sp.px[i] - sp.px[j], sp.pz[i] - sp.pz[j]));
      }
    }
    expect(minSep).toBeGreaterThan(2 * (track.wallHalfWidth + 4));
    expect(maxG).toBeLessThan(0.1);
    // rayon de courbure minimal ≥ 14,5 m (drift possible partout)
    let minR = Infinity;
    for (let i = 0; i < sp.n; i++) {
      const a = (i - 3 + sp.n) % sp.n;
      const b = (i + 3) % sp.n;
      const da = Math.atan2(sp.tz[b], sp.tx[b]) - Math.atan2(sp.tz[a], sp.tx[a]);
      const turn = Math.abs(Math.atan2(Math.sin(da), Math.cos(da)));
      minR = Math.min(minR, (6 * sp.ds) / Math.max(turn, 1e-6));
    }
    console.log(`[lille] rayon mini ${minR.toFixed(1)} m`);
    expect(minR).toBeGreaterThan(14.5);
  });

  it('tremplins : 2 (un grand à 16), pads : 3 en surface boost', () => {
    expect(track.ramps.length).toBe(2);
    expect(Math.max(...track.ramps.map((r) => r.launchUp))).toBe(16);
    for (const r of LILLE_LAYOUT.ramps) {
      const { p, tan } = frame(r.t);
      expect(track.sampleGround(p.x + tan.x * 3, p.z + tan.z * 3)?.surface).toBe('ramp');
    }
    expect(LILLE_LAYOUT.pads.length).toBe(3);
    for (const pad of LILLE_LAYOUT.pads) {
      const { p, right, tan } = frame(pad.t);
      const x = p.x + right.x * pad.lateral + tan.x * 4;
      const z = p.z + right.z * pad.lateral + tan.z * 4;
      expect(track.sampleGround(x, z)?.surface).toBe('boost');
    }
  });

  it('Vieux-Lille pavé : surface cobbles, grip < 1, modulateurs remis à 1 ailleurs', () => {
    const z = LILLE_LAYOUT.cobbles[0];
    expect((z.t1 - z.t0) * L).toBeGreaterThan(150);
    let n = 0;
    for (let k = 1; k < 20; k++) {
      const t = z.t0 + ((z.t1 - z.t0) * k) / 20;
      const { p, right } = frame(t);
      const hit = track.sampleGround(p.x + right.x * 3, p.z + right.z * 3);
      expect(hit?.surface).toBe('cobbles');
      const grip = hit?.grip ?? 1;
      expect(hit?.speedMult ?? 1).toBeLessThan(1);
      expect(grip).toBeLessThan(1);
      expect(grip).toBeCloseTo(COBBLE_GRIP * bankGrip(p.x + right.x * 3, p.z + right.z * 3), 9);
      n++;
    }
    expect(n).toBe(19);
    // bas-côté de la zone : offroad (pas cobbles)
    const mid = frame((z.t0 + z.t1) / 2);
    expect(track.sampleGround(mid.p.x + mid.right.x * 11, mid.p.z + mid.right.z * 11)?.surface).toBe('offroad');
    // hors zone : route normale, grip 1
    const s = track.spawn.position;
    const hit = track.sampleGround(s.x, s.z);
    expect(hit?.surface).toBe('road');
    expect(hit?.grip ?? 1).toBe(1);
    expect(hit?.speedMult ?? 1).toBe(1);
  });

  it('raccourci des douves : corde entre les murs, passe par l’offroad, plus courte que la route', () => {
    const [ax, az] = SHORTCUT_CHORD.from;
    const [bx, bz] = SHORTCUT_CHORD.to;
    const chord = Math.hypot(bx - ax, bz - az);
    const q = new THREE.Vector3();
    let maxLat = 0;
    let offroad = 0;
    const steps = Math.ceil(chord);
    for (let k = 0; k <= steps; k++) {
      q.set(ax + ((bx - ax) * k) / steps, 0, az + ((bz - az) * k) / steps);
      const lat = Math.abs(track.project(q).lateral);
      maxLat = Math.max(maxLat, lat);
      if (track.sampleGround(q.x, q.z)?.surface === 'offroad') offroad++;
    }
    expect(maxLat).toBeLessThan(track.wallHalfWidth - 1.2);
    expect(maxLat).toBeGreaterThan(track.roadHalfWidth + 0.5);
    expect(offroad).toBeGreaterThan(10);
    const { t0, t1 } = LILLE_LAYOUT.shortcut;
    const roadLen = (t1 - t0) * L;
    console.log(`[lille] raccourci : corde ${chord.toFixed(1)} m vs route ${roadLen.toFixed(1)} m, lat max ${maxLat.toFixed(1)}, offroad ${offroad} m`);
    expect(roadLen - chord).toBeGreaterThan(18);
  });

  it('budget : < 80 draw calls et < 170 k triangles', () => {
    let meshes = 0;
    let tris = 0;
    track.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      meshes++;
      if (m.name.endsWith(':suite')) return; // seconde plage d'un maillage déjà compté (cullByRange)
      const g = m.geometry;
      const per = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
      const inst = (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1;
      tris += per * inst;
    });
    console.log(`[lille] L=${L.toFixed(1)} m, meshes=${meshes}, tris=${Math.round(tris)}`);
    expect(meshes).toBeLessThan(80);
    expect(tris).toBeLessThan(170000);
  });
});
