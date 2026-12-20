/**
 * Virages relevés (dévers) — TrackBuilder (agent-track-artist).
 * Profil automatique plafonné, zones plates (départ, tremplins, ouvrages), surface/normale cohérentes,
 * miroir, objets posés au sol, karts collés et plus rapides en virage relevé.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { KartInput, TrackData } from '../../src/core/types';
import * as T from '../../src/physics/tuning';
import { Kart } from '../../src/physics/Kart';
import { TRACK_REGISTRY } from '../../src/track/registry';
import { ITEM_BOX_HEIGHT, buildTrack, type BuiltTrack, type ControlPoint, type TrackSpec } from '../../src/track/TrackBuilder';
import { mirrorTrack } from '../../src/track/variants/mirror';
import { placeCoins } from '../../src/coins/placement';

const SLOW = 120_000;
/** Circuits relevés par défaut (demande PO). */
const BANKED_IDS = ['test', 'lyon', 'monistrol', 'paris', 'hambourg', 'rome', 'lille', 'berlin'];
const DEG = Math.PI / 180;

/** Ovale : deux droites de 120 m + deux demi-cercles de rayon r (virages à droite en sens horaire vu du dessus). */
function ovalPoints(r: number, straight = 120): ControlPoint[] {
  const pts: ControlPoint[] = [];
  const h = straight / 2;
  for (let x = -h; x < h; x += 20) pts.push([x, 0, -r]);
  for (let k = 0; k < 12; k++) {
    const a = -Math.PI / 2 + (k / 12) * Math.PI;
    pts.push([h + r * Math.cos(a), 0, r * Math.sin(a)]);
  }
  for (let x = h; x > -h; x -= 20) pts.push([x, 0, r]);
  for (let k = 0; k < 12; k++) {
    const a = Math.PI / 2 + (k / 12) * Math.PI;
    pts.push([-h + r * Math.cos(a), 0, r * Math.sin(a)]);
  }
  return pts;
}

function oval(bank: TrackSpec['bank'], r = 30, extra: Partial<TrackSpec> = {}): BuiltTrack {
  return buildTrack({
    name: 'oval',
    controlPoints: ovalPoints(r),
    roadHalfWidth: 9,
    wallHalfWidth: 13,
    ramps: [],
    boostPads: [],
    bank,
    ...extra,
  });
}

/** Pilote « suiveur » : vise un point 10 m devant sur la ligne centrale, plein gaz. */
function drive(track: TrackData, kart: Kart, seconds: number, onStep?: (k: Kart) => void): void {
  const input: KartInput = { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false };
  const target = new THREE.Vector3();
  const L = track.length;
  for (let i = 0; i < Math.round(seconds / T.FIXED_DT); i++) {
    const pr = track.project(kart.position);
    const t = (pr.t + 10 / L) % 1;
    track.centerline.getPointAt(t, target);
    const want = Math.atan2(target.x - kart.position.x, target.z - kart.position.z);
    let d = want - kart.yaw;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    // steer > 0 = droite ⇒ lacet décroissant (Kart : yawRate = −steer·rate)
    input.steer = Math.max(-1, Math.min(1, -d * 3));
    kart.step(T.FIXED_DT, input);
    onStep?.(kart);
  }
}

describe('dévers : profil', { timeout: SLOW }, () => {
  it('ovale r 30 m : virages relevés (> 3°), lignes droites plates, signe = sens du virage, ≤ TRACK_BANK_MAX', () => {
    const tr = oval(undefined);
    const sp = tr.spline;
    let maxB = 0;
    let minB = 0;
    for (let i = 0; i < sp.n; i++) {
      maxB = Math.max(maxB, sp.bank[i]);
      minB = Math.min(minB, sp.bank[i]);
    }
    // Sens horaire vu du dessus (z vers le bas) : x croissant à z = −r puis demi-cercle vers +z ⇒ virages à droite.
    expect(maxB).toBeGreaterThan(3 * DEG);
    expect(maxB).toBeLessThanOrEqual(T.TRACK_BANK_MAX + 1e-9);
    expect(minB).toBeGreaterThanOrEqual(-1e-9);
    const flatS = tr.length * 0.02; // juste après la ligne (zone de départ)
    expect(Math.abs(sp.bankTanAt(flatS))).toBe(0);
  });

  it('bank: false ⇒ circuit plat ; facteur ×2 ⇒ dévers plus fort (plafonné)', () => {
    const flat = oval(false);
    expect(flat.spline.banked).toBe(false);
    for (let i = 0; i < flat.spline.n; i++) expect(flat.spline.bank[i]).toBe(0);
    const a = oval(undefined);
    const b = oval({ factor: 2 });
    const mA = Math.max(...a.spline.bank);
    const mB = Math.max(...b.spline.bank);
    expect(mB).toBeGreaterThan(mA * 1.5);
    expect(mB).toBeLessThanOrEqual(T.TRACK_BANK_MAX + 1e-9);
  });

  it('dévers explicite par point de contrôle (4e valeur), interpolé et plafonné', () => {
    const pts = ovalPoints(30).map((p, i) => (i === 3 ? ([p[0], p[1], p[2], -8 * DEG] as const) : p));
    const tr = buildTrack({ name: 'oval-explicit', controlPoints: pts, roadHalfWidth: 9, wallHalfWidth: 13, ramps: [], boostPads: [], bank: { factor: 0 } });
    // Point 3 = sur la 1re droite (x = 0, z = −30) : dévers explicite (hors zone de départ).
    const g = tr.spline.project(new THREE.Vector3(pts[3][0], 0, pts[3][2]));
    expect(tr.spline.bankTanAt(g.t * tr.length)).toBeCloseTo(Math.tan(-8 * DEG), 3);
    const big = ovalPoints(30).map((p, i) => (i === 3 ? ([p[0], p[1], p[2], 40 * DEG] as const) : p));
    const tb = buildTrack({ name: 'oval-big', controlPoints: big, roadHalfWidth: 9, wallHalfWidth: 13, ramps: [], boostPads: [], bank: { factor: 0 } });
    expect(Math.max(...tb.spline.bank)).toBeLessThanOrEqual(T.TRACK_BANK_MAX + 1e-9);
  });

  it('circuits : dévers automatique présent (8 circuits d’origine), plafonné, nul sur la grille et sur les tremplins', () => {
    const entries = TRACK_REGISTRY.filter((e) => e.create && BANKED_IDS.includes(e.meta.id));
    expect(entries.length).toBe(BANKED_IDS.length);
    for (const e of entries) {
      const tr = e.create!() as BuiltTrack;
      const sp = tr.spline;
      let max = 0;
      for (let i = 0; i < sp.n; i++) max = Math.max(max, Math.abs(sp.bank[i]));
      expect(max, `${e.meta.id} dévers max`).toBeGreaterThan(4 * DEG);
      expect(max, `${e.meta.id} plafond`).toBeLessThanOrEqual(T.TRACK_BANK_MAX + 1e-9);
      for (const g of tr.gridSlots ?? []) {
        const s = tr.spline.project(g.position).t * tr.length;
        expect(sp.bankTanAt(s), `${e.meta.id} grille`).toBe(0);
      }
      for (const r of tr.resolvedRamps) {
        for (let d = -2; d <= r.length + 2; d += 1) expect(sp.bankTanAt(r.s0 + d), `${e.meta.id} tremplin`).toBe(0);
      }
    }
  });
});

describe('dévers : surface, normale, miroir', { timeout: SLOW }, () => {
  const tr = oval(undefined);
  const sp = tr.spline;
  // Abscisse du dévers maximal.
  let iMax = 0;
  for (let i = 0; i < sp.n; i++) if (sp.bank[i] > sp.bank[iMax]) iMax = i;
  const s = iMax * sp.ds;
  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  sp.frameAt(s, p, tan, right);
  const at = (lat: number): THREE.Vector3 => p.clone().addScaledVector(right, lat);

  it('extérieur relevé, intérieur inchangé, au-delà des murs inchangé ; normale = gradient', () => {
    const tb = Math.tan(sp.bank[iMax]);
    const R = tr.roadHalfWidth;
    const hIn = tr.sampleGround(at(R).x, at(R).z)!.height; // virage à droite : intérieur = droite
    const hOut = tr.sampleGround(at(-R).x, at(-R).z)!.height;
    expect(hIn).toBeCloseTo(p.y, 2);
    expect(hOut - hIn).toBeCloseTo(2 * R * tb, 1);
    // bas-côté extérieur au niveau du bord, talus extérieur au niveau d'origine (mur de soutènement)
    expect(tr.sampleGround(at(-tr.wallHalfWidth + 0.5).x, at(-tr.wallHalfWidth + 0.5).z)!.height).toBeCloseTo(hOut, 2);
    expect(tr.sampleGround(at(-tr.wallHalfWidth - 0.5).x, at(-tr.wallHalfWidth - 0.5).z)!.height).toBeLessThanOrEqual(p.y + 1e-6);
    // normale : inclinée vers l'intérieur (droite), cohérente avec les différences finies
    const g0 = tr.sampleGround(at(0).x, at(0).z)!;
    const g = { height: g0.height, speedMult: g0.speedMult, grip: g0.grip };
    const n = g0.normal.clone();
    expect(n.dot(right)).toBeGreaterThan(0.03);
    const e = 0.25;
    const q = at(0);
    const hx = (tr.sampleGround(q.x + e, q.z)!.height - tr.sampleGround(q.x - e, q.z)!.height) / (2 * e);
    const hz = (tr.sampleGround(q.x, q.z + e)!.height - tr.sampleGround(q.x, q.z - e)!.height) / (2 * e);
    const fd = new THREE.Vector3(-hx, 1, -hz).normalize();
    expect(fd.angleTo(n)).toBeLessThan(1.5 * DEG);
    // projection : point de la ligne centrale posé sur la chaussée relevée
    expect(tr.project(q).point.y).toBeCloseTo(g.height, 2);
    // bonus de dévers sur la chaussée
    expect(g.speedMult ?? 1).toBeGreaterThan(1);
    expect(g.grip ?? 1).toBeGreaterThan(1);
  });

  it('miroir : même hauteur au point symétrique, normale symétrique ⇒ dévers inversé (virage à gauche)', () => {
    const m = mirrorTrack(oval(undefined));
    for (const lat of [-8, -3, 0, 4, 8]) {
      const q = at(lat);
      const a = tr.sampleGround(q.x, q.z)!;
      const ha = a.height;
      const na = a.normal.clone();
      const b = m.sampleGround(-q.x, q.z)!;
      expect(b.height).toBeCloseTo(ha, 5);
      expect(b.normal.x).toBeCloseTo(-na.x, 5);
      expect(b.normal.z).toBeCloseTo(na.z, 5);
    }
    // Dans le miroir, l'intérieur (plus bas) est à gauche du pilote.
    const pr = m.project(new THREE.Vector3(-p.x, 0, p.z));
    const rgt = new THREE.Vector3(-pr.tangent.z, 0, pr.tangent.x);
    const hl = m.sampleGround(-p.x - rgt.x * 8, p.z - rgt.z * 8)!.height;
    const hr = m.sampleGround(-p.x + rgt.x * 8, p.z + rgt.z * 8)!.height;
    expect(hr).toBeGreaterThan(hl + 1);
  });

  it('tremplins : hauteur identique avec et sans dévers', () => {
    const spec = { ramps: [{ t: 0.4, halfWidth: 4.5, length: 6, height: 1.4, launchUp: 11 }] };
    const a = oval(undefined, 30, spec);
    const b = oval(false, 30, spec);
    const r = a.resolvedRamps[0];
    const pp = new THREE.Vector3();
    for (let d = 0; d <= r.length; d += 0.5) {
      for (const lat of [-4, 0, 4]) {
        a.spline.frameAt(r.s0 + d, pp, tan, right);
        pp.addScaledVector(right, lat);
        const ga = a.sampleGround(pp.x, pp.z)!;
        const ha = ga.height;
        const sa = ga.surface;
        const gb = b.sampleGround(pp.x, pp.z)!;
        expect(ha).toBeCloseTo(gb.height, 6);
        expect(sa).toBe(gb.surface);
      }
    }
  });
});

describe('dévers : karts et objets', { timeout: SLOW }, () => {
  it('kart collé à la chaussée relevée et plus rapide dans le virage relevé', () => {
    const ref = oval(undefined); // zones relevées (même géométrie)
    const run = (bank: TrackSpec['bank']): { avg: number; maxGap: number; air: number } => {
      const tr = oval(bank);
      const kart = new Kart(tr);
      const g0 = tr.gridSlots![0];
      kart.reset(g0.position, Math.atan2(g0.forward.x, g0.forward.z));
      drive(tr, kart, 4); // lancé
      let sum = 0;
      let cnt = 0;
      let maxGap = 0;
      let air = 0;
      drive(tr, kart, 12, (k) => {
        const s = tr.project(k.position).t * tr.length;
        if (Math.abs(ref.spline.bankTanAt(s)) < Math.tan(3 * DEG)) return; // seulement les virages relevés
        sum += k.speed;
        cnt++;
        if (k.airborne) air++;
        else maxGap = Math.max(maxGap, Math.abs(k.position.y - tr.sampleGround(k.position.x, k.position.z)!.height));
      });
      expect(cnt).toBeGreaterThan(200);
      return { avg: sum / cnt, maxGap, air };
    };
    const flat = run(false);
    const banked = run(undefined);
    expect(banked.air).toBe(0);
    expect(banked.maxGap).toBeLessThan(0.02);
    expect(banked.avg).toBeGreaterThan(flat.avg * 1.012);
    expect(flat.air).toBe(0);
  });

  it('circuits : boîtes et pièces ni flottantes ni enfoncées (sol relevé compris)', () => {
    for (const e of TRACK_REGISTRY.filter((x) => x.create && BANKED_IDS.includes(x.meta.id))) {
      const tr = e.create!();
      for (const b of tr.itemBoxes ?? []) {
        const g = tr.sampleGround(b.x, b.z)!;
        const dy = b.y - g.height;
        expect(dy, `${e.meta.id} boîte`).toBeGreaterThan(ITEM_BOX_HEIGHT - 0.15);
        expect(dy, `${e.meta.id} boîte`).toBeLessThan(ITEM_BOX_HEIGHT + 0.15);
      }
      for (const c of placeCoins(tr).positions) {
        const g = tr.sampleGround(c.x, c.z);
        if (!g) continue;
        const dy = c.y - g.height;
        expect(dy, `${e.meta.id} pièce`).toBeGreaterThanOrEqual(T.COIN_HEIGHT - 1e-3);
      }
    }
  });
});
