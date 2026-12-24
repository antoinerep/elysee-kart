import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createTestTrack,
  TEST_TRACK_CHECKPOINTS,
  TEST_TRACK_ITEM_ROWS,
  TEST_TRACK_PADS,
  TEST_TRACK_RAMPS_T,
} from '../../src/track/testTrack';
import { normalizeCheckpoints } from '../../src/track/TrackBuilder';
import type { BuiltTrack } from '../../src/track/TrackBuilder';

const track = createTestTrack() as BuiltTrack;
const L = track.length;

function frame(t: number): { p: THREE.Vector3; tan: THREE.Vector3; right: THREE.Vector3 } {
  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  track.spline.frameAt(t * L, p, tan, right);
  return { p, tan, right };
}

function tDist(a: number, b: number): number {
  const d = Math.abs(a - b) % 1;
  return Math.min(d, 1 - d);
}

describe('circuit d’essai', () => {
  it('a une longueur dans la plage 900–1200 m', () => {
    expect(L).toBeGreaterThan(900);
    expect(L).toBeLessThan(1200);
  });

  it('project : un point de la spline donne |lateral| < 0.5 et un t cohérent', () => {
    for (let k = 0; k < 200; k++) {
      const t = (k * 0.6180339887) % 1;
      const p = track.centerline.getPointAt(t);
      const pr = track.project(p);
      expect(Math.abs(pr.lateral)).toBeLessThan(0.5);
      expect(tDist(pr.t, t)).toBeLessThan(2 / L);
      expect(pr.t).toBeGreaterThanOrEqual(0);
      expect(pr.t).toBeLessThan(1);
      expect(Math.abs(pr.tangent.length() - 1)).toBeLessThan(1e-6);
    }
  });

  it('project : lateral est + à droite du pilote (droite = tangente × up)', () => {
    // Ligne droite de départ : cap +X ⇒ la droite du pilote est +Z.
    const { p, tan } = frame(0.1);
    expect(tan.x).toBeGreaterThan(0.99);
    const pr = track.project(new THREE.Vector3(p.x, p.y, p.z + 5));
    expect(pr.lateral).toBeGreaterThan(4.5);
    expect(pr.lateral).toBeLessThan(5.5);
    // Vérification générique sur toute la boucle
    for (let k = 0; k < 50; k++) {
      const f = frame(k / 50);
      const right = new THREE.Vector3().crossVectors(f.tan, new THREE.Vector3(0, 1, 0));
      const q = f.p.clone().addScaledVector(right, 6);
      expect(track.project(q).lateral).toBeGreaterThan(5);
      const q2 = f.p.clone().addScaledVector(right, -6);
      expect(track.project(q2).lateral).toBeLessThan(-5);
    }
  });

  it('project : robuste aux sauts (repli global)', () => {
    const a = frame(0.05).p;
    const b = frame(0.6).p;
    expect(tDist(track.project(a).t, 0.05)).toBeLessThan(0.005);
    expect(tDist(track.project(b).t, 0.6)).toBeLessThan(0.005);
    expect(tDist(track.project(a).t, 0.05)).toBeLessThan(0.005);
  });

  it('sampleGround : route au spawn, bas-côté à côté, null hors du monde', () => {
    const s = track.spawn.position;
    const hit = track.sampleGround(s.x, s.z);
    expect(hit).not.toBeNull();
    expect(hit?.surface).toBe('road');
    expect(Math.abs((hit?.height ?? 99) - s.y)).toBeLessThan(0.05);
    const { p, right } = frame(0.15);
    const off = track.sampleGround(p.x + right.x * 12, p.z + right.z * 12);
    expect(off?.surface).toBe('offroad');
    const far = track.sampleGround(p.x + right.x * -200, p.z + right.z * -200);
    expect(far).toBeNull();
  });

  it('spawn : face au sens de la course, sur la ligne de départ', () => {
    const pr = track.project(track.spawn.position);
    expect(Math.abs(pr.lateral)).toBeLessThan(0.5);
    expect(track.spawn.forward.dot(pr.tangent)).toBeGreaterThan(0.99);
    expect(tDist(pr.t, 0) * L).toBeLessThan(8);
  });

  it('tremplins : surface ramp, plus haute que la route, profil linéaire', () => {
    expect(track.ramps.length).toBe(2);
    TEST_TRACK_RAMPS_T.forEach((t, i) => {
      const ramp = track.resolvedRamps[i];
      const { p, tan } = frame(t);
      const road = track.sampleGround(p.x - tan.x * 4, p.z - tan.z * 4);
      expect(road?.surface).toBe('road');
      const roadH = road?.height ?? 0;
      const mid = track.sampleGround(p.x + tan.x * 3, p.z + tan.z * 3);
      expect(mid?.surface).toBe('ramp');
      expect(mid?.height ?? 0).toBeGreaterThan(roadH + 0.5);
      // normale inclinée vers l'arrière (opposée au sens de la course)
      expect(mid?.normal.dot(tan) ?? 0).toBeLessThan(-0.15);
      const top = track.sampleGround(p.x + tan.x * 5.9, p.z + tan.z * 5.9);
      expect((top?.height ?? 0) - p.y).toBeGreaterThan(ramp.height * 0.9);
      expect(track.ramps[i].launchUp).toBeGreaterThan(5);
    });
  });

  it('pads de boost : surface boost', () => {
    for (const pad of TEST_TRACK_PADS) {
      const { p, right, tan } = frame(pad.t);
      const x = p.x + right.x * pad.lateral + tan.x * 4;
      const z = p.z + right.z * pad.lateral + tan.z * 4;
      expect(track.sampleGround(x, z)?.surface).toBe('boost');
    }
  });

  it('dénivelé 0–6 m, pentes < 10 % et portions non adjacentes bien séparées', () => {
    const sp = track.spline;
    let minY = Infinity;
    let maxY = -Infinity;
    let maxG = 0;
    for (let i = 0; i < sp.n; i++) {
      minY = Math.min(minY, sp.py[i]);
      maxY = Math.max(maxY, sp.py[i]);
      maxG = Math.max(maxG, Math.abs(sp.grade[i]));
    }
    expect(minY).toBeGreaterThan(-0.2);
    expect(maxY).toBeLessThan(6.2);
    expect(maxG).toBeLessThan(0.1);
    // Hypothèse de la recherche locale : séparation > 2·(W + 4)
    let minSep = Infinity;
    for (let i = 0; i < sp.n; i += 4) {
      for (let j = i + 4; j < sp.n; j += 4) {
        let arcLen = (j - i) * sp.ds;
        arcLen = Math.min(arcLen, L - arcLen);
        if (arcLen < 90) continue;
        minSep = Math.min(minSep, Math.hypot(sp.px[i] - sp.px[j], sp.pz[i] - sp.pz[j]));
      }
    }
    expect(minSep).toBeGreaterThan(2 * (track.wallHalfWidth + 4));
  });

  it('budget de draw calls < 60', () => {
    let meshes = 0;
    track.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++;
    });
    expect(meshes).toBeLessThan(60);
  });

  it('project / sampleGround sans allocation : objets réutilisés', () => {
    const p = frame(0.3).p;
    const a = track.project(p);
    const b = track.project(p);
    expect(a).toBe(b);
    const g1 = track.sampleGround(p.x, p.z);
    const g2 = track.sampleGround(p.x + 1, p.z);
    expect(g1).toBe(g2);
  });

  it('update anime sans erreur', () => {
    expect(() => track.update?.(1 / 60, 1.5)).not.toThrow();
  });

  it('M2 boîtes à objets : rangées de 4–5, sur la route, sol + 1 m', () => {
    const boxes = track.itemBoxes ?? [];
    const expected = TEST_TRACK_ITEM_ROWS.reduce((n, r) => n + r.count, 0);
    expect(boxes.length).toBe(expected);
    let idx = 0;
    for (const row of TEST_TRACK_ITEM_ROWS) {
      expect(row.count).toBeGreaterThanOrEqual(4);
      expect(row.count).toBeLessThanOrEqual(5);
      for (const r of TEST_TRACK_RAMPS_T) expect(tDist(row.t, r) * L).toBeGreaterThan(25);
      for (const p of TEST_TRACK_PADS) expect(tDist(row.t, p.t) * L).toBeGreaterThan(15);
      const lats: number[] = [];
      for (let k = 0; k < row.count; k++) {
        const b = boxes[idx++];
        const pr = track.project(b);
        expect(tDist(pr.t, row.t) * L).toBeLessThan(0.5);
        expect(Math.abs(pr.lateral)).toBeLessThan(track.roadHalfWidth);
        expect(Math.abs(pr.lateral)).toBeLessThanOrEqual(track.roadHalfWidth - 1.5 + 0.05);
        const g = track.sampleGround(b.x, b.z);
        expect(g?.surface).toBe('road');
        expect(b.y - (g?.height ?? 0)).toBeGreaterThan(0.95);
        expect(b.y - (g?.height ?? 0)).toBeLessThan(1.05);
        lats.push(pr.lateral);
      }
      // espacement régulier
      const gap = lats[1] - lats[0];
      for (let k = 1; k < lats.length; k++) expect(Math.abs(lats[k] - lats[k - 1] - gap)).toBeLessThan(0.1);
    }
  });

  it('M2 checkpoints : 8–16 portes, croissantes, porte 0 à t = 0', () => {
    const cps = track.checkpoints ?? [];
    expect(cps).toEqual([...TEST_TRACK_CHECKPOINTS]);
    expect(cps.length).toBeGreaterThanOrEqual(8);
    expect(cps.length).toBeLessThanOrEqual(16);
    expect(cps[0]).toBe(0);
    for (let i = 1; i < cps.length; i++) expect(cps[i]).toBeGreaterThan(cps[i - 1]);
    expect(cps[cps.length - 1]).toBeLessThan(1);
    // défaut : 12 portes uniformes
    const def = normalizeCheckpoints(undefined);
    expect(def.length).toBe(12);
    expect(def[0]).toBe(0);
    expect(() => normalizeCheckpoints([0, 0.5, 0.4])).toThrow();
  });

  it('M2 checkpoints : aucun raccourci à travers l’herbe ne saute zéro porte', () => {
    // Pour toute paire de points proches à vol d'oiseau (< 80 m) mais dont le trajet le long de la
    // piste est > 2× plus long, au moins 2 portes doivent se trouver entre les deux.
    const sp = track.spline;
    const cps = track.checkpoints ?? [];
    for (let i = 0; i < sp.n; i += 5) {
      for (let j = i + 5; j < sp.n; j += 5) {
        const ti = i / sp.n;
        const tj = j / sp.n;
        const fwd = (tj - ti) * L;
        const d = Math.hypot(sp.px[i] - sp.px[j], sp.pz[i] - sp.pz[j]);
        if (d > 80) continue;
        // raccourci i → j : rentable si le chemin par la piste fait plus du double du vol d'oiseau
        if (fwd > 40 && fwd > 2 * d) {
          // au moins 2 portes sautées : détection sans ambiguïté
          expect(cps.filter((c) => c > ti && c < tj).length).toBeGreaterThanOrEqual(2);
        }
        // raccourci j → i (en passant par la ligne)
        if (L - fwd > 40 && L - fwd > 2 * d) {
          expect(cps.filter((c) => c > tj || c < ti).length).toBeGreaterThanOrEqual(2);
        }
      }
    }
  });

  it('M2 grille : 12 slots sur la route, derrière la ligne, au sol, ±2 m, rangs à 6 m', () => {
    const slots = track.gridSlots ?? [];
    expect(slots.length).toBe(12);
    const behind: number[] = [];
    slots.forEach((slot, i) => {
      const g = track.sampleGround(slot.position.x, slot.position.z);
      expect(g?.surface).toBe('road');
      expect(Math.abs((g?.height ?? 99) - slot.position.y)).toBeLessThan(0.05);
      const pr = track.project(slot.position);
      // derrière la ligne : t juste avant 1 (dans le dernier quart)
      expect(pr.t).toBeGreaterThan(0.9);
      expect(Math.abs(Math.abs(pr.lateral) - 2)).toBeLessThan(0.1);
      expect(Math.sign(pr.lateral)).toBe(i % 2 === 0 ? -1 : 1);
      expect(slot.forward.dot(pr.tangent)).toBeGreaterThan(0.99);
      behind.push((1 - pr.t) * L);
    });
    for (let i = 0; i < 8; i++) {
      expect(behind[i]).toBeGreaterThan(0);
      if (i >= 2) expect(Math.abs(behind[i] - behind[i - 2] - 6)).toBeLessThan(0.2);
      if (i % 2 === 1) expect(Math.abs(behind[i] - behind[i - 1] - 3)).toBeLessThan(0.2);
    }
    // les boîtes de la dernière ligne droite sont derrière les 8 places normales (12e place : ItemSystem retarde la boîte, douze-karts.test.ts)
    const lastRowT = TEST_TRACK_ITEM_ROWS[TEST_TRACK_ITEM_ROWS.length - 1].t;
    expect((1 - lastRowT) * L).toBeGreaterThan(Math.max(...behind.slice(0, 8)) + 5);
  });
});
