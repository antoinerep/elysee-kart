/**
 * Lyon — ouvrages : tunnel de la Croix-Rousse (voûte, portails, éclairage orange, tube néon),
 * ponts (façades à arches sur le Rhône et la Saône), passerelle du Palais de Justice, traboule
 * (murs, passage couvert, pilier central, portes d'entrée).
 */
import * as THREE from 'three';
import { GeometryBatch, type TrackSpline } from '../../TrackBuilder';
import { Kit, PAL } from './kit';
import { BRIDGE_DECK_Y, CITY_Y, RIVERS, SAONE, TUNNEL, WATER_Y, type River } from './layout';
import type { Traboule } from './surfaces';

const UP = new THREE.Vector3(0, 1, 0);

/** Point (s, lat) de la piste à la hauteur absolue y (ou relative si `rel`). */
function makeCorner(spline: TrackSpline) {
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  return (s: number, lat: number, y: number, rel: boolean, out: THREE.Vector3): THREE.Vector3 => {
    spline.frameAt(s, p, t, r);
    return out.set(p.x + r.x * lat, rel ? p.y + y : y, p.z + r.z * lat);
  };
}

// ---------------------------------------------------------------------------
// Tunnel
// ---------------------------------------------------------------------------

/** Profil de la voûte (lat, h) d'un pied à l'autre : piédroits puis demi-ellipse. */
export function vaultProfile(halfW: number, wallH = 4.5, rise = 4): Array<[number, number]> {
  const out: Array<[number, number]> = [[halfW, -0.2], [halfW, wallH]];
  const n = 10;
  for (let k = 1; k < n; k++) {
    const a = (k / n) * Math.PI;
    out.push([halfW * Math.cos(a), wallH + rise * Math.sin(a)]);
  }
  out.push([-halfW, wallH], [-halfW, -0.2]);
  return out;
}

export const NEON_COLORS = [0xff3fd2, 0x3ff0ff, 0xffe23f, 0x7dff5a] as const;

export function buildTunnel(spline: TrackSpline, kit: Kit, glow: GeometryBatch, neon: GeometryBatch): void {
  const W = spline.wallHalfWidth;
  const Wv = W + 0.6;
  const prof = vaultProfile(Wv);
  const corner = makeCorner(spline);
  const a0 = new THREE.Vector3();
  const a1 = new THREE.Vector3();
  const b0 = new THREE.Vector3();
  const b1 = new THREE.Vector3();
  const face = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const c = new THREE.Color();
  const step = 2;
  const batch = kit.batch;

  for (let s = TUNNEL.s0; s < TUNNEL.s1 - 1e-6; s += step) {
    const s1 = Math.min(TUNNEL.s1, s + step);
    const neonPart = s >= TUNNEL.sNeon;
    for (let k = 0; k + 1 < prof.length; k++) {
      const [la, ha] = prof[k];
      const [lb, hb] = prof[k + 1];
      corner(s, la, ha, true, a0);
      corner(s1, la, ha, true, a1);
      corner(s1, lb, hb, true, b1);
      corner(s, lb, hb, true, b0);
      corner(s, 0, 3.5, true, centre);
      // normale vers l'axe du tunnel
      face.set(centre.x - (a0.x + b0.x) / 2, centre.y - (a0.y + b0.y) / 2, centre.z - (a0.z + b0.z) / 2);
      const midH = (ha + hb) / 2;
      const hex = neonPart
        ? midH > 5 ? PAL.neonCeil : PAL.neonWall
        : midH < 1.4 ? PAL.tunnelLow : midH > 5.2 ? PAL.tunnelCeil : PAL.tunnelWall;
      c.setHex(hex);
      batch.quad(a0, a1, b1, b0, c, face);
    }
    // Rampe lumineuse orange (sodium) sur les deux piédroits
    if (!neonPart) {
      c.setHex(PAL.sodium);
      for (const side of [-1, 1]) {
        const lat = side * (Wv - 0.06);
        corner(s, lat, 3.9, true, a0);
        corner(s1, lat, 3.9, true, a1);
        corner(s1, lat, 4.3, true, b1);
        corner(s, lat, 4.3, true, b0);
        corner(s, 0, 4.1, true, centre);
        face.subVectors(centre, a0);
        glow.quad(a0, a1, b1, b0, c, face);
      }
    }
  }

  // Tube néon : anneaux colorés tous les 6 m (projections lumineuses)
  const inner = vaultProfile(Wv - 0.08);
  let ring = 0;
  for (let s = TUNNEL.sNeon + 2; s < TUNNEL.s1 - 2; s += 6, ring++) {
    c.setHex(NEON_COLORS[ring % NEON_COLORS.length]);
    for (let k = 1; k + 2 < inner.length; k++) {
      const [la, ha] = inner[k];
      const [lb, hb] = inner[k + 1];
      corner(s, la, ha, true, a0);
      corner(s + 0.7, la, ha, true, a1);
      corner(s + 0.7, lb, hb, true, b1);
      corner(s, lb, hb, true, b0);
      corner(s, 0, 3.5, true, centre);
      face.set(centre.x - (a0.x + b0.x) / 2, centre.y - (a0.y + b0.y) / 2, centre.z - (a0.z + b0.z) / 2);
      neon.quad(a0, a1, b1, b0, c, face);
    }
  }

  // Portails (façade de pierre percée de la voûte)
  for (const [s, dir] of [
    [TUNNEL.s0 - 0.4, -1],
    [TUNNEL.s1 + 0.4, 1],
  ] as const) {
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    spline.frameAt(s, p, t, r);
    const zAxis = t.clone().multiplyScalar(dir);
    const xAxis = new THREE.Vector3().crossVectors(UP, zAxis);
    const m = new THREE.Matrix4().makeBasis(xAxis, UP, zAxis).setPosition(p);
    const half = W + 16;
    const top = 15;
    const shape = new THREE.Shape();
    shape.moveTo(-half, -1);
    shape.lineTo(half, -1);
    shape.lineTo(half, top);
    shape.lineTo(-half, top);
    shape.closePath();
    const hole = new THREE.Path();
    const hp = vaultProfile(Wv + 0.1);
    hole.moveTo(hp[0][0], hp[0][1]);
    for (let k = 1; k < hp.length; k++) hole.lineTo(hp[k][0], hp[k][1]);
    hole.closePath();
    shape.holes.push(hole);
    const geo = new THREE.ShapeGeometry(shape, 1);
    batch.add(geo, m, 0xd8cbb3);
    geo.dispose();
    // Corniche, bandeau sombre (inscription), pilastres, archivolte
    kit.put(kit.box, 0, top + 0.4, 0.2, 2 * half + 1, 0.8, 1.4, PAL.stone, 0, m);
    kit.put(kit.box, 0, 10.6, 0.15, 14, 1.4, 0.3, 0x3a3f47, 0, m);
    for (const x of [-Wv - 2.2, Wv + 2.2, -half + 1.2, half - 1.2]) kit.put(kit.box, x, top / 2 - 0.5, 0.3, 1.8, top + 1, 0.8, 0xc9b99d, 0, m);
    for (let k = 0; k <= 8; k++) {
      const a = (k / 8) * Math.PI;
      kit.put(kit.box, (Wv + 0.6) * Math.cos(a), 4.5 + 4.6 * Math.sin(a), 0.25, 1.3, 1.3, 0.5, 0xc9b99d, 0, m, 0, a + Math.PI / 2);
    }
  }
}

// ---------------------------------------------------------------------------
// Ponts
// ---------------------------------------------------------------------------

export interface BridgeSpan {
  river: River;
  s0: number;
  s1: number;
}

/** Plages d'abscisse où la piste survole un fleuve. */
export function findBridges(spline: TrackSpline): BridgeSpan[] {
  const out: BridgeSpan[] = [];
  const L = spline.length;
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  for (const river of RIVERS) {
    let cur: BridgeSpan | null = null;
    for (let s = 0; s <= L; s += 0.5) {
      spline.frameAt(s, p, t, r);
      const over = Math.abs(p.x - river.x) <= river.halfWidth + 0.5;
      if (over && !cur) cur = { river, s0: s, s1: s };
      else if (over && cur) cur.s1 = s;
      else if (!over && cur) {
        out.push(cur);
        cur = null;
      }
    }
    if (cur) out.push(cur);
  }
  return out.sort((a, b) => a.s0 - b.s0);
}

const BRIDGE_STYLES = [
  { facade: 0x6d7f8f, band: 0x9aa8b4, arches: 2 }, // Winston-Churchill (métal)
  { facade: PAL.ocre, band: PAL.stone, arches: 4 }, // Guillotière (pierre ocre)
  { facade: 0xe4dccb, band: PAL.stone, arches: 3 }, // Kitchener (pierre claire)
  { facade: 0xddd2bc, band: PAL.stone, arches: 3 }, // Bonaparte (pierre)
];

export function buildBridges(spline: TrackSpline, kit: Kit, bridges: BridgeSpan[]): void {
  const W = spline.wallHalfWidth;
  const corner = makeCorner(spline);
  const batch = kit.batch;
  const a0 = new THREE.Vector3();
  const a1 = new THREE.Vector3();
  const b0 = new THREE.Vector3();
  const b1 = new THREE.Vector3();
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const c = new THREE.Color();
  const dark = new THREE.Color(0x2f3a40);
  const yWater = WATER_Y - 0.3;

  bridges.forEach((br, bi) => {
    const style = BRIDGE_STYLES[bi % BRIDGE_STYLES.length];
    const sa = br.s0 - 4;
    const sb = br.s1 + 4;
    for (const side of [-1, 1]) {
      const lat = side * (W + 2.05);
      const step = 1.5;
      for (let s = sa; s < sb - 1e-6; s += step) {
        const s1 = Math.min(sb, s + step);
        spline.frameAt(s, p, t, r);
        const face = r.clone().multiplyScalar(side);
        c.setHex(style.facade);
        corner(s, lat, yWater, false, a0);
        corner(s1, lat, yWater, false, a1);
        corner(s1, lat, -0.2, true, b1);
        corner(s, lat, -0.2, true, b0);
        batch.quad(a0, a1, b1, b0, c, face);
        c.setHex(style.band);
        corner(s, lat, -0.2, true, a0);
        corner(s1, lat, -0.2, true, a1);
        corner(s1, lat, 0.3, true, b1);
        corner(s, lat, 0.3, true, b0);
        batch.quad(a0, a1, b1, b0, c, face);
        corner(s, side * (W + 0.5), 0.3, true, a0);
        corner(s1, side * (W + 0.5), 0.3, true, a1);
        corner(s1, lat, 0.3, true, b1);
        corner(s, lat, 0.3, true, b0);
        batch.quad(a0, a1, b1, b0, c, UP);
      }
      // arches (ouvertures sombres) entre les piles
      const span = br.s1 - br.s0;
      const n = style.arches;
      const pier = 1.8;
      const w = (span - pier * (n - 1)) / n;
      const latA = side * (W + 2.12);
      for (let k = 0; k < n; k++) {
        const s0 = br.s0 + k * (w + pier);
        const sm = s0 + w / 2;
        spline.frameAt(sm, p, t, r);
        const face = r.clone().multiplyScalar(side);
        const deckY = p.y;
        const spring = WATER_Y + 0.6;
        const crown = Math.max(spring + 0.8, deckY - 0.7);
        const outline: THREE.Vector3[] = [];
        outline.push(corner(s0, latA, yWater, false, new THREE.Vector3()));
        outline.push(corner(s0 + w, latA, yWater, false, new THREE.Vector3()));
        const m = 8;
        for (let j = 0; j <= m; j++) {
          const a = (j / m) * Math.PI;
          const ss = sm + (w / 2) * Math.cos(a);
          outline.push(corner(ss, latA, spring + (crown - spring) * Math.sin(a), false, new THREE.Vector3()));
        }
        const centreP = corner(sm, latA, (spring + yWater) / 2, false, new THREE.Vector3());
        for (let j = 0; j < outline.length; j++) {
          batch.tri(centreP, outline[j], outline[(j + 1) % outline.length], dark, face);
        }
        if (k < n - 1) {
          const sp = s0 + w + pier / 2;
          spline.frameAt(sp, p, t, r);
          const yaw = Math.atan2(t.x, t.z);
          const pos = corner(sp, side * (W + 2.6), WATER_Y + 0.6, false, new THREE.Vector3());
          kit.put(kit.cone4, pos.x, pos.y, pos.z, 1.2, 2.6, 1.2, style.facade, yaw + Math.PI / 4);
        }
      }
    }
  });
}

/** Passerelle piétonne blanche (Palais de Justice) sur la Saône, entre deux ponts. */
export function buildPasserelle(kit: Kit, z: number): void {
  const x0 = SAONE.x - SAONE.halfWidth - 3;
  const x1 = SAONE.x + SAONE.halfWidth + 3;
  const y = BRIDGE_DECK_Y + 2.2;
  const white = 0xf6f4ee;
  kit.put(kit.box, (x0 + x1) / 2, y, z, x1 - x0, 0.5, 3, white);
  for (const x of [x0 + 1, x1 - 1]) kit.put(kit.box, x, (y + CITY_Y) / 2, z, 2.5, y - CITY_Y, 3.4, 0xe2ddd2);
  const mx = SAONE.x - 4;
  kit.put(kit.cyl6, mx, y + 7, z, 0.35, 14, 0.35, white, 0, undefined, 0, -0.12);
  const top = new THREE.Vector3(mx - 0.8, y + 13.6, z);
  for (const f of [0.15, 0.35, 0.65, 0.85]) {
    const x = x0 + (x1 - x0) * f;
    kit.beam(top, new THREE.Vector3(x, y + 0.2, z - 1.3), 0.08, 0.08, 0xdedede);
    kit.beam(top, new THREE.Vector3(x, y + 0.2, z + 1.3), 0.08, 0.08, 0xdedede);
  }
  for (const dz of [-1.4, 1.4]) kit.put(kit.box, (x0 + x1) / 2, y + 0.6, z + dz, x1 - x0, 0.8, 0.08, white);
}

// ---------------------------------------------------------------------------
// Traboule
// ---------------------------------------------------------------------------

const TRABOULE_FACADES = [PAL.ocre, PAL.rose, PAL.orange, PAL.yellow, PAL.ochreDark];

export function buildTraboule(spline: TrackSpline, kit: Kit, glow: GeometryBatch, trab: Traboule): void {
  const batch = kit.batch;
  const W = spline.wallHalfWidth;
  const hw = trab.halfWidth;
  const P = (u: number, v: number, y: number): THREE.Vector3 =>
    new THREE.Vector3(trab.a.x + trab.dir.x * u + trab.right.x * v, trab.floorY(u) + y, trab.a.z + trab.dir.z * u + trab.right.z * v);
  const c = new THREE.Color();
  const wallH = 10;
  const du = 3;
  const covered0 = trab.len * 0.3;
  const covered1 = trab.len * 0.7;

  // Murs latéraux (façades intérieures et extérieures), seulement hors du couloir principal
  let k = 0;
  for (let u = 0; u < trab.len - 1e-6; u += du, k++) {
    const u1 = Math.min(trab.len, u + du);
    for (const side of [-1, 1]) {
      const v = side * (hw + 0.05);
      const mid = P((u + u1) / 2, v, 0);
      if (spline.lateralOf(mid.x, mid.z) <= W + 0.6) continue;
      c.setHex(TRABOULE_FACADES[(k + (side > 0 ? 2 : 0)) % TRABOULE_FACADES.length]);
      const inward = trab.right.clone().multiplyScalar(-side);
      batch.quad(P(u, v, -0.1), P(u1, v, -0.1), P(u1, v, wallH), P(u, v, wallH), c, inward);
      const vo = side * (hw + 0.6);
      batch.quad(P(u, vo, -0.1), P(u1, vo, -0.1), P(u1, vo, wallH), P(u, vo, wallH), c, inward.clone().negate());
      batch.quad(P(u, v, wallH), P(u1, v, wallH), P(u1, vo, wallH), P(u, vo, wallH), new THREE.Color(PAL.tile), UP);
      if (u1 - u > 2) {
        const wc = new THREE.Color(PAL.window);
        const vi = side * (hw - 0.02);
        for (const y of [5.6, 8]) {
          batch.quad(P(u + 0.8, vi, y), P(u1 - 0.8, vi, y), P(u1 - 0.8, vi, y + 1.4), P(u + 0.8, vi, y + 1.4), wc, inward);
        }
      }
    }
  }

  // Passage couvert : immeuble enjambant la traboule, arcs transversaux, lanternes
  const yaw = Math.atan2(trab.dir.x, trab.dir.z);
  {
    const mid = (covered0 + covered1) / 2;
    const len = covered1 - covered0;
    const pm = P(mid, 0, 0);
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(pm);
    kit.put(kit.box, 0, 7.5, 0, 2 * hw + 1.3, 5, len, PAL.rose, 0, m);
    kit.gable(new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 10, 0)), 2 * hw + 2, 3, len + 0.6, PAL.tile);
    for (let u = covered0; u <= covered1 + 1e-6; u += 4) {
      const z = u - mid;
      kit.put(kit.box, 0, 4.8, z, 2 * hw + 0.2, 0.6, 0.6, 0xc9b99d, 0, m);
      for (const s of [-1, 1]) kit.put(kit.box, s * (hw - 0.25), 2.4, z, 0.5, 4.8, 0.6, 0xc9b99d, 0, m);
    }
    // Pilier central (obstacle) avec chapiteau et base
    const pil = new THREE.Matrix4().makeTranslation(trab.pillar.x, trab.floorY(trab.len / 2), trab.pillar.z);
    kit.put(kit.cyl8, 0, 2.5, 0, trab.pillarRadius, 5, trab.pillarRadius, PAL.stone, 0, pil);
    kit.put(kit.box, 0, 4.85, 0, 1.6, 0.5, 1.6, 0xc9b99d, 0, pil);
    kit.put(kit.box, 0, 0.2, 0, 1.4, 0.4, 1.4, 0xc9b99d, 0, pil);
    const lc = new THREE.Color(PAL.sodium);
    for (const u of [covered0 + 2, mid - 6, mid + 6, covered1 - 2]) {
      const q = P(u, 0, 4.3);
      const s = 0.3;
      glow.quad(
        new THREE.Vector3(q.x - s, q.y, q.z - s),
        new THREE.Vector3(q.x + s, q.y, q.z - s),
        new THREE.Vector3(q.x + s, q.y, q.z + s),
        new THREE.Vector3(q.x - s, q.y, q.z + s),
        lc,
        new THREE.Vector3(0, -1, 0),
      );
    }
  }

  // Portes d'entrée : là où l'axe franchit le mur principal
  const gateAt = (fromStart: boolean): number => {
    for (let i = 0; i <= 200; i++) {
      const u = fromStart ? (i / 200) * trab.len : trab.len * (1 - i / 200);
      const q = P(u, 0, 0);
      if (spline.lateralOf(q.x, q.z) > W + 0.5) return u;
    }
    return fromStart ? 0 : trab.len;
  };
  const gateIn = gateAt(true);
  for (const u of [gateIn, gateAt(false)]) {
    const q = P(u, 0, 0);
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(q);
    for (const s of [-1, 1]) kit.put(kit.box, s * (hw + 0.4), 3, 0, 1, 6, 1.2, 0xc9b99d, 0, m);
    kit.put(kit.box, 0, 6.3, 0, 2 * hw + 1.8, 0.9, 1.3, 0xc9b99d, 0, m);
    kit.put(kit.box, 0, 7.2, 0, 3.4, 0.9, 0.5, PAL.ochreDark, 0, m);
  }

  buildTrabouleSlabs(glow, trab, P);
  buildTrabouleDoor(kit, glow, P(gateIn, 0, 0), yaw, hw);
}

/** Dalles à chevrons (surface 'boost' de la traboule) : flèches lumineuses au sol, dans le lot des lumières. */
function buildTrabouleSlabs(glow: GeometryBatch, trab: Traboule, P: (u: number, v: number, y: number) => THREE.Vector3): void {
  const up = new THREE.Vector3(0, 1, 0);
  const cA = new THREE.Color(0xffc23a);
  const cB = new THREE.Color(0xff8a1f);
  // deux rangées : entrée (retour PO, docs/SHORTCUTS.md) et après le pilier (v0.3)
  for (const [a, b] of [
    [trab.entryPadU0, trab.entryPadU1],
    [trab.padU0, trab.padU1],
  ] as const) {
    const len = b - a;
    // fond sombre sous les flèches
    glow.quad(P(a, -3.6, 0.05), P(b, -3.6, 0.05), P(b, 3.6, 0.05), P(a, 3.6, 0.05), new THREE.Color(0x3a2a1a), up);
    for (let k = 0; k < 3; k++) {
      const u0 = a + 0.4 + (k * (len - 0.8)) / 3;
      const u1 = u0 + (len - 0.8) / 3 - 0.3;
      for (const vc of [-1.8, 1.8]) {
        // chevron « > » pointant dans le sens du passage : deux bras
        const c = k % 2 === 0 ? cA : cB;
        glow.quad(P(u0, vc - 1.5, 0.08), P(u0 + 0.6, vc - 1.5, 0.08), P(u1, vc, 0.08), P(u1 - 0.6, vc, 0.08), c, up);
        glow.quad(P(u1 - 0.6, vc, 0.08), P(u1, vc, 0.08), P(u0 + 0.6, vc + 1.5, 0.08), P(u0, vc + 1.5, 0.08), c, up);
      }
    }
  }
}

/**
 * Indice thématique (v0.3) : porte cochère de traboule ouverte vers la rue (deux vantaux de bois),
 * lanterne allumée au-dessus et plaque émaillée « Traboule » sur le pilier amont.
 * Repère local : +Z = sens du passage, X = −droite.
 */
function buildTrabouleDoor(kit: Kit, glow: GeometryBatch, q: THREE.Vector3, yaw: number, hw: number): void {
  const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(q);
  const wood = 0x6b3f22;
  const woodDark = 0x4a2a16;
  const leafW = hw - 0.1;
  // Vantaux ouverts vers la rue, hors du passage : 125° (rabattu) et 100° (entrebâillé)
  for (const [s, deg] of [
    [-1, 125],
    [1, 100],
  ] as const) {
    const a = (deg * Math.PI) / 180;
    const hx = s * hw;
    const dx = -s * Math.cos(a);
    const dz = -Math.sin(a);
    // décalage du gond vers la rue (le vantail reste devant la porte, hors du passage)
    const cx = hx + dx * (leafW / 2) + s * 0.2;
    const cz = -0.75 + dz * (leafW / 2);
    const ry = Math.atan2(-dz, dx);
    kit.put(kit.box, cx, 2.4, cz, leafW, 4.8, 0.16, wood, ry, m);
    for (const f of [0.28, 0.72]) {
      const px = hx + dx * leafW * f + s * 0.2;
      const pz = -0.75 + dz * leafW * f;
      kit.put(kit.box, px, 1.5, pz, leafW * 0.32, 1.6, 0.22, woodDark, ry, m);
      kit.put(kit.box, px, 3.5, pz, leafW * 0.32, 1.6, 0.22, woodDark, ry, m);
    }
  }
  // Lanterne en applique sur le linteau, côté rue
  kit.put(kit.box, 0, 5.4, -0.9, 0.12, 0.12, 0.9, 0x2b2b2b, 0, m);
  kit.put(kit.box, 0, 4.95, -1.3, 0.62, 0.12, 0.62, 0x2b2b2b, 0, m);
  kit.put(kit.cone4, 0, 5.85, -1.3, 0.5, 0.4, 0.5, 0x2b2b2b, Math.PI / 4, m);
  glow.add(kit.box, new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().compose(new THREE.Vector3(0, 5.35, -1.3), new THREE.Quaternion(), new THREE.Vector3(0.5, 0.7, 0.5))), 0xffc46b);
  // Plaque émaillée « Traboule » (bleu, liseré blanc, lignes de texte stylisées) sur le pilier amont
  const px = hw + 0.4;
  kit.put(kit.box, px, 2.9, -0.63, 0.95, 0.5, 0.04, 0xf4f1e8, 0, m);
  kit.put(kit.box, px, 2.9, -0.66, 0.85, 0.4, 0.04, 0x1f4f9a, 0, m);
  for (const y of [2.98, 2.84]) kit.put(kit.box, px, y, -0.69, y > 2.9 ? 0.6 : 0.42, 0.05, 0.02, 0xf4f1e8, 0, m);
}
