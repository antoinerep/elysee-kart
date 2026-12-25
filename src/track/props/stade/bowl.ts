/**
 * Le Grand Stade — la cuvette : tribunes basse et haute, loges, coursive, tunnels sous la tribune sud, façade et toit fixe.
 * Les tribunes suivent le contour intérieur (`ringPoints`) ; elles s'ouvrent là où passe la piste.
 */
import * as THREE from 'three';
import type { TrackSpline } from '../../TrackBuilder';
import type { Steps } from '../../../core/steps';
import { C, CLUBS, Part, ST, V } from './kit';
import { bowlDistance, BOWL, EXIT_X, LID, PIT_Y, RING_Y, ringPoints, TIER, TUNNEL_X, type RingPoint } from './layout';
import type { Signs } from './signs';

export interface Site {
  readonly spline: TrackSpline;
  /** Écart à l'axe de la piste (m, positif à droite) et hauteur de la chaussée au plus près de (x, z) ; objet réutilisé. */
  road(x: number, z: number): { lat: number; y: number };
}
export function createSite(spline: TrackSpline): Site {
  const out = { lat: 0, y: 0 };
  const probe = new THREE.Vector3();
  return {
    spline,
    road: (x, z) => {
      const p = spline.project(probe.set(x, 0, z));
      out.lat = p.lateral;
      out.y = p.point.y;
      return out;
    },
  };
}

export const LOW_ROWS = 8;
export const HIGH_ROWS = 7;
export const rowD = (tier: 0 | 1, k: number): number => (tier === 0 ? TIER.d0 + ((TIER.d1 - TIER.d0) * k) / LOW_ROWS : TIER.d2 + 0.5 + ((TIER.d3 - TIER.d2 - 0.5) * k) / HIGH_ROWS);
export const rowY = (tier: 0 | 1, k: number): number => (tier === 0 ? TIER.y0 + ((TIER.y1 - TIER.y0) * k) / (LOW_ROWS - 1) : TIER.y2 + ((TIER.y3 - TIER.y2) * k) / (HIGH_ROWS - 1));
/** Club des tribunes à l'abscisse réduite `u` (0 = sud-est, sens est, nord, ouest, sud). */
export function clubAt(u: number): 0 | 1 {
  return u < 0.33 || u > 0.93 ? 1 : 0;
}
/** Hauteur libre exigée au-dessus de la chaussée (caméra comprise). */
export const HEADROOM = 7.4;
/** Un sol à la hauteur `y` gênerait-il la piste en (x, z) ? */
export function blocks(site: Site, x: number, z: number, y: number): boolean {
  const r = site.road(x, z);
  return Math.abs(r.lat) < 11 && y > r.y - 0.6 && y < r.y + HEADROOM;
}

/** Même question pour tout un segment du contour (bouts et milieu), à la distance `d`. */
function blocksSpan(site: Site, a: RingPoint, b: RingPoint, d0: number, d1: number, y: number): boolean {
  for (const f of [0, 0.5, 1])
    for (const d of [d0, d1]) {
      const x = (a.x + a.nx * d) * (1 - f) + (b.x + b.nx * d) * f;
      const z = (a.z + a.nz * d) * (1 - f) + (b.z + b.nz * d) * f;
      if (blocks(site, x, z, y)) return true;
    }
  return false;
}

/** Mur de soutènement qui longe la piste à `lat`, entre les abscisses s0 et s1 (m) : de `low` à `high` selon le point. */
export function flank(part: Part, site: Site, s0: number, s1: number, lat: number, span: (x: number, z: number, y: number) => readonly [number, number] | null, color: (i: number) => readonly [number, number], outward = false, step = 3): void {
  const sp = site.spline;
  const [p, t, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const n = Math.max(1, Math.round((s1 - s0) / step));
  const at = (i: number): { x: number; z: number; y: number } => {
    sp.frameAt((((s0 + ((s1 - s0) * i) / n) % sp.length) + sp.length) % sp.length, p, t, r);
    return { x: p.x + r.x * lat, z: p.z + r.z * lat, y: p.y };
  };
  for (let i = 0; i < n; i++) {
    const [a, b] = [at(i), at(i + 1)];
    const [ha, hb] = [span(a.x, a.z, a.y), span(b.x, b.z, b.y)];
    if (!ha || !hb || (ha[1] - ha[0] < 0.05 && hb[1] - hb[0] < 0.05)) continue;
    sp.frameAt((((s0 + ((s1 - s0) * (i + 0.5)) / n) % sp.length) + sp.length) % sp.length, p, t, r);
    const k = outward ? 2 * lat : 0;
    const [lo, hi] = color(i);
    part.wall(a.x, a.z, b.x, b.z, ha[0], ha[1], [p.x + r.x * k, p.z + r.z * k], lo, hi, hb[0], hb[1]);
  }
}

/** Point du contour `p` (pris à d = 0) reporté à la distance `d`, hauteur `y`. */
const out = (p: RingPoint, d: number, y: number): THREE.Vector3 => V(p.x + p.nx * d, y, p.z + p.nz * d);

export function* bowlSteps(site: Site, signs: Signs): Steps<Part[]> {
  const parts: Part[] = [];
  const ring = ringPoints(0, 4.2);
  const n = ring.length;
  const inward = (a: RingPoint, y: number): THREE.Vector3 => V(a.x - a.nx * 30, y + 6, a.z - a.nz * 30);
  // --- Tribunes : gradins, dessous
  for (const tier of [0, 1] as const) {
    const p = new Part(tier === 0 ? 'tribune-basse' : 'tribune-haute', 'tribune');
    const rows = tier === 0 ? LOW_ROWS : HIGH_ROWS;
    for (let i = 0; i < n; i++) {
      const [a, b] = [ring[i], ring[(i + 1) % n]];
      const aisle = i % 7 === 0;
      const club = CLUBS[clubAt(a.u)];
      for (let k = 0; k < rows; k++) {
        const [d0, d1] = [rowD(tier, k), rowD(tier, k + 1)];
        const [y0, y1] = [k === 0 ? rowY(tier, 0) - (tier === 0 ? 1.7 : 0.6) : rowY(tier, k - 1), rowY(tier, k)];
        if (blocksSpan(site, a, b, d0, d1, y1)) continue;
        const seat = C(aisle ? ST.concrete : club[(i * 3 + k * 5) % 7 < 3 ? 1 : 0]).multiplyScalar(aisle ? 0.9 : 0.62 + 0.1 * ((i + k) % 3));
        const tread = C(ST.concreteDark).lerp(seat, 0.35);
        const eye = inward(a, y1);
        p.shell.quad(out(a, d0, y0), out(b, d0, y0), out(b, d0, y1), out(a, d0, y1), eye, seat);
        p.shell.quad(out(a, d0, y1), out(b, d0, y1), out(b, d1, y1), out(a, d1, y1), eye, tread);
      }
      // dessous des gradins, en pente douce
      const [d0, d1, y0, y1] = tier === 0 ? [TIER.d0, TIER.d1, TIER.y0 - 0.4, TIER.y1 - 0.4] : [TIER.d2, TIER.d3, TIER.y2 - 0.8, TIER.y3 - 1.4];
      for (const [f0, f1] of [[0, 0.5], [0.5, 1]] as const) {
        const [da, db, ya, yb] = [d0 + (d1 - d0) * f0, d0 + (d1 - d0) * f1, y0 + (y1 - y0) * f0, y0 + (y1 - y0) * f1];
        if (blocksSpan(site, a, b, da, db, (ya + yb) / 2)) continue;
        p.shell.quad(out(a, da, ya), out(b, da, ya), out(b, db, yb), out(a, db, yb), out(a, (da + db) / 2, -20), C(ST.concreteDeep));
      }
    }
    parts.push(p);
    yield;
  }
  // --- Coursive (sol des côtés sans piste), loges vitrées, garde-corps
  const hall = new Part('coursive', 'tribune');
  for (let i = 0; i < n; i++) {
    const [a, b] = [ring[i], ring[(i + 1) % n]];
    const y = RING_Y - 0.62;
    // côté est, au nord de la sortie de la boîte : la piste monte à ciel ouvert
    const open = a.nx > 0.02 && a.z <= -2 ? true : a.nz < -0.02 && a.nx > 0.02;
    if (!open) {
      const eye = V(a.x, y + 9, a.z);
      hall.shell.quad(out(a, TIER.d1, y), out(b, TIER.d1, y), out(b, TIER.d2, y), out(a, TIER.d2, y), eye, C(i % 2 ? ST.concrete : ST.concreteDark));
      hall.shell.quad(out(a, TIER.d1, y - 0.4), out(b, TIER.d1, y - 0.4), out(b, TIER.d2, y - 0.4), out(a, TIER.d2, y - 0.4), V(a.x, y - 20, a.z), C(ST.concreteDeep));
      hall.shell.quad(out(a, TIER.d1, TIER.y1 - 0.4), out(b, TIER.d1, TIER.y1 - 0.4), out(b, TIER.d1, y), out(a, TIER.d1, y), inward(a, y), C(CLUBS[clubAt(a.u)][i % 2]));
    }
    // mur des loges : bandeau du club, vitres allumées
    const club = CLUBS[clubAt(a.u)];
    hall.shell.quad(out(a, TIER.d2, RING_Y - 1), out(b, TIER.d2, RING_Y - 1), out(b, TIER.d2, TIER.y2 - 0.6), out(a, TIER.d2, TIER.y2 - 0.6), inward(a, 16), C(ST.concreteDeep), undefined, C(club[0]));
    const m = out(a, TIER.d2 - 0.12, RING_Y + 2.6).add(out(b, TIER.d2 - 0.12, RING_Y + 2.6)).multiplyScalar(0.5);
    const inwardN = V(-(a.nx + b.nx), 0, -(a.nz + b.nz)).normalize();
    const w = out(a, TIER.d2, 0).distanceTo(out(b, TIER.d2, 0));
    if (i % 5 !== 4) hall.pane(m, inwardN, V(inwardN.z, 0, -inwardN.x), w * 0.8, 2.9, [ST.lamp, ST.lampHot, 0xffc46b][(i * 7) % 3]);
  }
  parts.push(hall);
  yield;
  parts.push(climbWalls(site, signs));
  yield;
  parts.push(tunnels(site, signs));
  yield;
  yield* facade(parts, signs);
  yield* roof(parts);
  return parts;
}

const CLIMB_SIGNS = ['chaussettes', 'matelas', 'sifflets', 'lacets', 'plier', 'bancs'] as const;
/** Parois de la montée est, mur du fond de la boîte côté tribune, pignon qui ferme la coursive. */
function climbWalls(site: Site, signs: Signs): Part {
  const p = new Part('montee', 'tribune');
  const sp = site.spline;
  const probe = new THREE.Vector3();
  const sAt = (x: number, z: number): number => sp.project(probe.set(x, 0, z)).t * sp.length;
  const s0 = sAt(70, -14.8);
  const s1 = sAt(-40, -141);
  const bands = (i: number): readonly [number, number] => (i % 8 < 4 ? [ST.orangeDark, ST.orange] : [ST.tealDark, ST.teal]);
  // côté gradins bas (à gauche) : muret jusqu'au sommet de la tribune, puis soubassement de la coursive
  flank(p, site, s0, s1, -10.55, (x, z, y) => (bowlDistance(x, z) < 18.6 ? null : y < TIER.y1 ? [Math.min(y, TIER.y1) - 0.3, TIER.y1 + 0.2] : null), bands);
  flank(p, site, s0, s1, -10.6, (x, z, y) => (bowlDistance(x, z) < 12 || y < TIER.y1 ? null : [TIER.y1 - 1.6, y]), () => [ST.concreteDeep, ST.concreteDark], true);
  // côté extérieur (à droite) : grand mur jusqu'aux loges
  flank(p, site, s0, s1, 10.55, (x, z, y) => (y > RING_Y - 0.9 ? null : bowlDistance(x, z) < 30 ? [y - 0.3, 13] : [y - 0.3, RING_Y]), bands);
  // paroi qui ferme la boîte à l'est, au nord de la sortie
  p.wall(LID.x1, -27, LID.x1, LID.z0, PIT_Y - 0.2, 0, [0, -50], ST.violetDark, ST.violet);
  p.wall(LID.x1, -0.2, LID.x1, -4, PIT_Y - 0.2, 0, [0, -50], ST.violetDark, ST.violet);
  p.wall(LID.x1 - 1, -2.6, 118, -2.6, PIT_Y - 0.2, 13, [80, -40], ST.tealDark, ST.teal);
  p.flat(LID.x1, 92, -120, -2, PIT_Y - 0.15, ST.concreteDeep);
  p.wall(LID.x1 + 0.2, -27, LID.x1 + 0.2, LID.z0, PIT_Y - 0.2, 1.4, [90, -50], ST.concreteDeep, ST.concreteDark);
  // lampes en applique tout au long de la montée
  const [q, t, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let k = 0;
  for (let s = s0 + 8; s < s1 - 40; s += 11) {
    sp.frameAt(s, q, t, r);
    if (q.y > RING_Y - 3) break;
    const c = q.clone().addScaledVector(r, 10.4).setY(q.y + 3.2);
    p.pane(c, r.clone().negate(), t.clone(), 5, 0.9, ST.lampHot);
    // un écriteau absurde sous une lampe sur deux
    if (k > 0 && k % 2 === 0 && k / 2 <= CLIMB_SIGNS.length) {
      const b = q.clone().addScaledVector(r, 9.6);
      const ry = Math.atan2(-r.x, -r.z);
      sp.frameAt(s + 9, q, t, r); // la route monte : le bas du panneau se règle sur son bout le plus haut
      signs.add(CLIMB_SIGNS[k / 2 - 1], b.x, q.y + 6.1, b.z, ry, 11);
    }
    k++;
  }
  return p;
}

/** Les deux tunnels sous la tribune sud : vestiaires (à l'entrée de la pelouse) et sortie des supporters. */
function tunnels(site: Site, signs: Signs): Part {
  const p = new Part('tunnels', 'tunnel');
  const [z0, z1] = [BOWL.z1 - 2, BOWL.z1 + TIER.facade + 0.4];
  const top = 7.3;
  for (const [cx, lo, hi, lamp] of [[TUNNEL_X, ST.violetDark, ST.mint, ST.mint], [EXIT_X, ST.tealDark, ST.orange, ST.orange]] as const) {
    const n = 16;
    for (let i = 0; i < n; i++) {
      const [za, zb] = [z0 + ((z1 - z0) * i) / n, z0 + ((z1 - z0) * (i + 1)) / n];
      const [ya, yb] = [site.road(cx, za).y - 0.5, site.road(cx, zb).y - 0.5];
      for (const s of [-1, 1]) {
        const x = cx + s * 10.7;
        const mid = 2.6;
        p.wall(x, za, x, zb, ya, mid, [cx, (za + zb) / 2], lo, lo, yb, mid);
        p.wall(x, za, x, zb, mid, top, [cx, (za + zb) / 2], i % 2 ? hi : ST.white, i % 2 ? hi : ST.white);
      }
      p.shell.quad(V(cx - 10.7, top, za), V(cx + 10.7, top, za), V(cx + 10.7, top, zb), V(cx - 10.7, top, zb), V(cx, 0, za), C(i % 2 ? ST.concrete : ST.concreteDark));
      if (i % 2) for (const s of [-1, 1]) p.glow.box(cx + s * 4.5, top - 0.25, (za + zb) / 2, 0.8, 0.2, 2.6, ST.lampHot);
      if (i % 2 === 0) p.glow.box(cx, top - 0.3, (za + zb) / 2, 14, 0.18, 0.5, lamp);
    }
    // massif de béton autour du tunnel : cache les bords découpés des gradins
    for (const s of [-1, 1]) {
      p.solid.box(cx + s * 13.3, -0.4, z0 + 14, 5.1, top + 1.6, 28, ST.concrete);
      p.solid.box(cx + s * 13.3, -0.4, z1 - 1.6, 5.1, top + 1.6, 3.4, ST.concrete);
      p.solid.box(cx + s * 10.9, -0.3, z0 - 0.4, 1, top + 1.4, 1, hi);
    }
    p.solid.box(cx, top + 0.05, z0 + 14, 31.7, 1.3, 28, ST.concrete);
    p.solid.box(cx, top + 0.05, z1 - 1.2, 31.7, 3.6, 3.4, lo);
    p.solid.box(cx, top + 0.4, z0 - 0.3, 23, 0.7, 1, hi);
  }
  // enseignes : côté parvis, et au-dessus des débouchés sur la pelouse
  signs.add('vestiaires', TUNNEL_X, top + 2, z1 + 0.6, 0, 13);
  signs.add('sortie', EXIT_X, top + 2.6, z0 - 1, Math.PI, 20);
  signs.add('sortie', EXIT_X, top + 2, z1 + 0.6, 0, 13);
  signs.add('vestiaires', TUNNEL_X, top + 2.6, z0 - 1, Math.PI, 20);
  return p;
}

/** Façade : lames de lumière verticales aux couleurs des deux clubs, en vague, portées par une peau sombre. */
function* facade(parts: Part[], signs: Signs): Steps<void> {
  const p = new Part('facade', 'parvis');
  const ring = ringPoints(TIER.facade, 5.6);
  const n = ring.length;
  const ramp = [ST.violet, ST.pink, ST.orange, ST.fry, ST.mint, ST.teal].map(C);
  for (let i = 0; i < n; i++) {
    const [a, b] = [ring[i], ring[(i + 1) % n]];
    const mx = (a.x + b.x) / 2;
    const portal = a.nz > 0.5 && (Math.abs(mx - TUNNEL_X) < 13.5 || Math.abs(mx - EXIT_X) < 13.5);
    const y0 = portal ? 10 : -0.4;
    const eye = V(a.x + a.nx * 20, 20, a.z + a.nz * 20);
    const wave = 3 * Math.sin(a.u * Math.PI * 18);
    const bulge = (d: number, y: number, q: RingPoint): THREE.Vector3 => V(q.x + q.nx * d, y, q.z + q.nz * d);
    const top = TIER.top + wave * 0.5;
    p.shell.quad(bulge(0, y0, a), bulge(0, y0, b), bulge(3, 24, b), bulge(3, 24, a), eye, C(0x3c4aa0), undefined, C(0x5a6cd0));
    p.shell.quad(bulge(3, 24, a), bulge(3, 24, b), bulge(0.5, top, b), bulge(0.5, top, a), eye, C(0x5a6cd0), undefined, C(0x2f3c86));
    if (a.nz < -0.4) continue; // le côté nord n'est jamais vu de près
    const f = (a.u * 24) % ramp.length;
    const c = ramp[Math.floor(f)].clone().lerp(ramp[(Math.floor(f) + 1) % ramp.length], f % 1).getHex();
    const [lo, hi] = [Math.max(y0 + 0.6, 6 + wave), 37 + wave];
    p.glow.beam(bulge(1.2 + (3 * (lo - y0)) / 24, lo, a), bulge(3.6, 24, a), 0.75, c);
    p.glow.beam(bulge(3.6, 24, a), bulge(1.8, hi, a), 0.75, c);
    if (i % 16 === 15) yield;
  }
  const z = BOWL.z1 + TIER.facade;
  signs.add('stade', -4, 21, z + 5.4, 0, 62, 15.5);
  p.solid.box(-4, 12.6, z + 3.4, 64.6, 16.8, 3.2, ST.steel);
  signs.add('pantoufles', TUNNEL_X, 16.5, z + 4.9, 0, 18);
  signs.add('moustaches', EXIT_X, 16.5, z + 4.9, 0, 18);
  parts.push(p);
  yield;
}

/** Toit fixe : couronne au-dessus des tribunes, deux méga-poutres, rampes de projecteurs. Les moitiés mobiles : `show.ts`. */
function* roof(parts: Part[]): Steps<void> {
  const p = new Part('toit-fixe', 'tribune');
  const ring = ringPoints(0, 9);
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const [a, b] = [ring[i], ring[(i + 1) % n]];
    for (const [d0, d1, y0, y1] of [[-3, 28, 48, 47], [28, TIER.facade + 1.5, 47, TIER.top]] as const) {
      p.shell.quad(out(a, d0, y0), out(b, d0, y0), out(b, d1, y1), out(a, d1, y1), V(a.x, -40, a.z), C(i % 2 ? 0x46528e : 0x3a4580));
      p.shell.quad(out(a, d0, y0 + 1), out(b, d0, y0 + 1), out(b, d1, y1 + 1), out(a, d1, y1 + 1), V(a.x, 140, a.z), C(ST.steelDark));
    }
    p.shell.quad(out(a, -3, 48), out(b, -3, 48), out(b, -3, 50.5), out(a, -3, 50.5), V(0, 48, 0), C(ST.steel));
    if (i % 2 === 0) p.solid.beam(out(a, -2, 47.4), out(a, 56, 45.6), 0.7, ST.steel);
    // projecteurs tournés vers la pelouse
    const m = out(a, -1.4, 46.4);
    p.pane(m, V(-a.nx, -0.8, -a.nz).normalize(), V(a.nz, 0, -a.nx), 5.4, 1.6, i % 3 ? ST.lampHot : ST.cool);
  }
  yield;
  // méga-poutres nord-sud, en treillis : le toit mobile coulisse dessous
  for (const x of [-73.5, 73.5]) {
    const [z0, z1] = [-172, 172];
    const h = (z: number): number => 54.5 + 12 * Math.sqrt(Math.max(0, 1 - (z / 176) ** 2));
    p.solid.beam(V(x, 54.5, z0), V(x, 54.5, z1), 1.4, ST.steel);
    for (let k = 0; k < 14; k++) {
      const [za, zb] = [z0 + ((z1 - z0) * k) / 14, z0 + ((z1 - z0) * (k + 1)) / 14];
      p.solid.beam(V(x, h(za), za), V(x, h(zb), zb), 1.3, ST.steel);
      p.solid.beam(V(x, 54.5, za), V(x, h(zb), zb), 0.6, ST.steelDark);
      if (k) p.solid.beam(V(x, 54.5, za), V(x, h(za), za), 0.6, ST.steelDark);
    }
    for (const z of [z0, z1]) p.solid.box(x, 44, z, 3, 11, 3, ST.steel);
  }
  parts.push(p);
  yield;
}
