/**
 * Saint-Quentin : la basilique, à sa vraie place dans le plan. Tour-porche blanche unique à l'ouest (portail en plein cintre,
 * trois étages d'arcs, clocheton), grande nef d'ardoise, deux transepts, arcs-boutants, flèche fine à la croisée, chevet
 * arrondi à chapelles rondes. Traitée avec respect : aucun gag sur elle ni devant elle.
 */
import * as THREE from 'three';
import { Face, UP, type Skin } from '../caventou/kit';
import { real, type P2 } from './layout';
import type { Ville } from './ville';

const WEST = real(147, -372);
const EAST = real(263, -337);
const SPAN = Math.hypot(EAST[0] - WEST[0], EAST[1] - WEST[1]);
const A: P2 = [(EAST[0] - WEST[0]) / SPAN, (EAST[1] - WEST[1]) / SPAN];
/** Repère de l'édifice : `u` de l'ouest vers l'est, `v` vers le sud. */
export const nave = (u: number, v: number): P2 => [WEST[0] + A[0] * u - A[1] * v, WEST[1] + A[1] * u + A[0] * v];

const WHITE = 0xf3efe4;
const STONE = 0xdccfb2;
const SHADE = 0xc3b594;
const SLATE = 0x566272;
const GLASS = 0x2e3a4c;
const LEAD = 0x7f93a3;

/** Hauteurs (m) et cotes du plan. */
export const BASILICA = { length: SPAN, eaves: 24, ridge: 32, aisle: 10.5, tower: 44, spire: 66, cross: 43, apse: 67.5 } as const;
const { eaves: E, ridge: R, aisle: LOW } = BASILICA;
const IN = 6.2;
const OUT = 11;
const PIER = 14;

export function buildBasilique(t: Ville): void {
  const m = t.mass;
  const P = (u: number, y: number, v: number): THREE.Vector3 => {
    const [x, z] = nave(u, v);
    return new THREE.Vector3(x, y, z);
  };
  const dir = (du: number, dv: number, y = 0): THREE.Vector3 => new THREE.Vector3(A[0] * du - A[1] * dv, y, A[1] * du + A[0] * dv);
  /** Mur vertical entre deux points du plan, tourné vers (du, dv) ; renvoie sa façade. */
  const wall = (u0: number, v0: number, u1: number, v1: number, y0: number, y1: number, du: number, dv: number, color: number = STONE, skin: Skin = 'rough'): Face => {
    m.poly([P(u0, y0, v0), P(u1, y0, v1), P(u1, y1, v1), P(u0, y1, v0)], color, dir(du, dv), skin);
    const a = nave(u0, v0);
    return Face.on(m, a, nave(u1, v1), nave((u0 + u1) / 2 + du, (v0 + v1) / 2 + dv));
  };
  const box = (u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, color: number): void => {
    wall(u0, v0, u1, v0, y0, y1, 0, -1, color);
    wall(u0, v1, u1, v1, y0, y1, 0, 1, color);
    wall(u0, v0, u0, v1, y0, y1, -1, 0, color);
    wall(u1, v0, u1, v1, y0, y1, 1, 0, color);
    m.poly([P(u0, y1, v0), P(u1, y1, v0), P(u1, y1, v1), P(u0, y1, v1)], color, UP);
  };
  const spike = (u: number, v: number, y: number, r: number, h: number, color: number, k = 4): void => {
    const [x, z] = nave(u, v);
    m.add(new THREE.ConeGeometry(r, h, k, 1, true), new THREE.Matrix4().makeRotationY(Math.PI / 4 - Math.atan2(A[1], A[0])).setPosition(x, y + h / 2, z), color);
  };
  /** Baie gothique (`point`) ou en plein cintre : ébrasement clair, verre sombre, meneaux. */
  const bay = (f: Face, u: number, y: number, w: number, h: number, o: { point?: boolean; trim?: number; glass?: number; bars?: number } = {}): void => {
    const point = o.point ?? true;
    const arch = (g: number, up: number): [number, number][] => {
      const [a, b, top] = [u - g, u + w + g, y + h];
      const r = (w / 2 + g) * (point ? 1.55 : 1);
      const out: [number, number][] = [[a, y], [b, y]];
      for (const k of [0, 0.35, 0.68, 1]) out.push([b - (w / 2 + g) * (point ? k ** 1.6 : 1 - Math.cos((k * Math.PI) / 2)), top + r * (point ? k ** 0.85 : Math.sin((k * Math.PI) / 2)) + up]);
      for (const k of [0.68, 0.35, 0]) out.push([a + (w / 2 + g) * (point ? k ** 1.6 : 1 - Math.cos((k * Math.PI) / 2)), top + r * (point ? k ** 0.85 : Math.sin((k * Math.PI) / 2)) + up]);
      return out;
    };
    f.shape(arch(0.38, 0), 0.05, o.trim ?? 0xf1e7cf);
    f.shape(arch(0, 0), 0.09, o.glass ?? GLASS);
    const n = o.bars ?? 1;
    for (let k = 1; k <= n; k++) {
      const c = u + (w * k) / (n + 1);
      f.rect(c - 0.09, c + 0.09, y, y + h + w * 0.35, 0.12, o.trim ?? 0xf1e7cf);
    }
  };
  /** Contrefort, arc-boutant double et pinacle, dans le plan vertical (`o`, direction `du, dv`). */
  const flyer = (u: number, v: number, du: number, dv: number, rIn: number, rOut: number): void => {
    const [tu, tv] = [-dv * 0.55, du * 0.55];
    const q = (r: number, y: number, s: number): THREE.Vector3 => P(u + du * r + tu * s, y, v + dv * r + tv * s);
    const slab = (pts: readonly (readonly [number, number])[], top: number): void => {
      for (const s of [-1, 1]) m.poly(pts.map(([r, y]) => q(r, y, s)), STONE, dir(tu * s, tv * s), 'rough');
      for (let i = 0; i < pts.length; i++) {
        const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
        const n = dir(du * (b[1] - a[1]), dv * (b[1] - a[1]), a[0] - b[0]);
        if (i < top) m.poly([q(a[0], a[1], -1), q(b[0], b[1], -1), q(b[0], b[1], 1), q(a[0], a[1], 1)], SHADE, n);
      }
    };
    // pile : trois ressauts
    slab([[rOut + 0.9, 0], [rOut + 0.9, 8], [rOut + 0.4, 9], [rOut + 0.4, 17], [rOut - 1.3, 17], [rOut - 1.3, 0]], 4);
    const [px, pz] = [u + du * (rOut - 0.45), v + dv * (rOut - 0.45)];
    spike(px, pz, 17, 1.05, 4.2, WHITE);
    // deux volées
    for (const y of [12.6, 17.2]) {
      const [lo, hi] = [y, y + 4.6];
      const mid = (rIn + rOut) / 2 - 0.4;
      slab([[rOut - 1.2, lo + 1.1], [mid, (lo + hi) / 2 + 1.25], [mid, (lo + hi) / 2 + 0.5], [rOut - 1.2, lo - 0.9]], 3);
      slab([[mid, (lo + hi) / 2 + 1.25], [rIn, hi + 1.1], [rIn, hi + 0.2], [mid, (lo + hi) / 2 + 0.5]], 3);
      if (hi + 1.1 > E) break;
    }
  };

  m.keep(() => {
    // ------------------------------------------------ travées droites : bas-côtés, claire-voie, combles
    const run = (u0: number, u1: number, n: number): void => {
      const b = (u1 - u0) / n;
      for (const s of [-1, 1]) {
        for (let i = 0; i < n; i++) {
          const [a, c] = [u0 + i * b, u0 + (i + 1) * b];
          bay(wall(a, s * OUT, c, s * OUT, 0, LOW, 0, s), b / 2 - 1.1, 3, 2.2, 3.4);
          m.poly([P(a, LOW, s * (OUT + 0.3)), P(c, LOW, s * (OUT + 0.3)), P(c, LOW + 2.6, s * IN), P(a, LOW + 2.6, s * IN)], SLATE, dir(0, s, 2), 'tile');
          bay(wall(a, s * IN, c, s * IN, LOW + 2.4, E, 0, s), b / 2 - 1.45, LOW + 3.6, 2.9, 5.4, { bars: 2 });
          if (i > 0 || u0 > 12) flyer(a, 0, 0, s, IN, PIER);
        }
        wall(u0, s * (IN + 0.15), u1, s * (IN + 0.15), E - 0.5, E + 0.35, 0, s, WHITE, 'none');
        m.poly([P(u0, E, s * (IN + 0.4)), P(u1, E, s * (IN + 0.4)), P(u1, R, 0), P(u0, R, 0)], SLATE, dir(0, s, 1), 'tile');
      }
    };
    run(10, 38, 4);
    run(48, 58, 2);
    run(63, BASILICA.apse, 1);

    // ------------------------------------------------ transepts : pignons à rose, tourelles
    const transept = (u0: number, u1: number, v: number, eaves: number, ridge: number): void => {
      const c = (u0 + u1) / 2;
      const w = u1 - u0;
      for (const s of [-1, 1]) {
        const g = wall(u0, s * v, u1, s * v, 0, eaves, 0, s);
        g.shape([[0, eaves], [w, eaves], [w / 2, ridge + 1]], 0, STONE, 'rough');
        const rose = eaves - w * 0.2;
        const disc = (r: number, d: number, color: number, k = 14): void => g.shape(Array.from({ length: k }, (_, i) => [w / 2 + r * Math.cos((i * 2 * Math.PI) / k), rose + r * Math.sin((i * 2 * Math.PI) / k)] as const), d, color);
        disc(w * 0.32, 0.05, 0xf1e7cf);
        disc(w * 0.27, 0.09, GLASS);
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 4;
          const [x, y] = [Math.cos(a) * w * 0.27, Math.sin(a) * w * 0.27];
          g.shape([[w / 2 - x - y * 0.05, rose - y + x * 0.05], [w / 2 + x - y * 0.05, rose + y + x * 0.05], [w / 2 + x + y * 0.05, rose + y - x * 0.05], [w / 2 - x + y * 0.05, rose - y - x * 0.05]], 0.12, 0xf1e7cf);
        }
        disc(w * 0.08, 0.14, 0xf1e7cf, 8);
        for (const k of [0.2, 0.5, 0.8]) bay(g, w * k - 0.75, 4.2, 1.5, eaves * 0.36);
        for (const [e, u] of [[-1, u0], [1, u1]] as const) {
          bay(wall(u, s * OUT, u, s * v, 0, eaves, e, 0), (v - OUT) / 2 - 0.9, eaves * 0.5, 1.8, 4);
          wall(u, s * IN, u, s * OUT, LOW, eaves, e, 0);
          box(u - 0.9, u + 0.9, s > 0 ? v - 0.9 : -v - 0.9, s > 0 ? v + 0.9 : -v + 0.9, 0, eaves + 1.4, WHITE);
          spike(u, s * v, eaves + 1.4, 1.3, 5.4, WHITE);
          m.poly([P(u + e * 0.35, eaves, s * v), P(u + e * 0.35, eaves, 0), P(c, ridge, 0), P(c, ridge, s * v)], SLATE, dir(e, 0, 1), 'tile');
        }
      }
    };
    transept(38, 48, 18, E, R);
    transept(58, 63, 15.5, 20, 27);

    // ------------------------------------------------ chevet : abside, déambulatoire, chapelles rondes
    const C = BASILICA.apse;
    const N = 7;
    const ring = (r: number, a: number): [number, number] => [C + r * Math.cos(a), r * Math.sin(a)];
    const ang = (i: number): number => -Math.PI / 2 + (i * Math.PI) / N;
    for (let i = 0; i < N; i++) {
      const [a, b] = [ang(i), ang(i + 1)];
      const mid = (a + b) / 2;
      const [cu, cv] = [Math.cos(mid), Math.sin(mid)];
      const [p, q, r, s] = [ring(IN, a), ring(IN, b), ring(OUT, a), ring(OUT, b)];
      const hi = wall(...p, ...q, LOW + 2, E, cu, cv);
      bay(hi, 1.38 - 0.85, LOW + 3.6, 1.7, 5.8);
      wall(...ring(IN + 0.15, a), ...ring(IN + 0.15, b), E - 0.5, E + 0.35, cu, cv, WHITE, 'none');
      m.poly([P(ring(IN + 0.4, a)[0], E, ring(IN + 0.4, a)[1]), P(ring(IN + 0.4, b)[0], E, ring(IN + 0.4, b)[1]), P(C, R, 0)], SLATE, dir(cu, cv, 1), 'tile');
      wall(...r, ...s, 0, LOW, cu, cv);
      m.poly([P(r[0], LOW, r[1]), P(s[0], LOW, s[1]), P(q[0], LOW + 2.6, q[1]), P(p[0], LOW + 2.6, p[1])], SLATE, dir(cu, cv, 2), 'tile');
      if (i > 0) flyer(C, 0, Math.cos(a), Math.sin(a), IN, PIER);
      // chapelle ronde au milieu du pan
      const [hu, hv] = ring(OUT + 0.7, mid);
      const k = 6;
      for (let j = 0; j < k; j++) {
        const [e, g] = [mid - 1.75 + (3.5 * j) / k, mid - 1.75 + (3.5 * (j + 1)) / k];
        const rr = 2.5;
        const [e0, e1] = [[hu + rr * Math.cos(e), hv + rr * Math.sin(e)], [hu + rr * Math.cos(g), hv + rr * Math.sin(g)]] as const;
        const z = (e + g) / 2;
        const f = wall(e0[0], e0[1], e1[0], e1[1], 0, 8.4, Math.cos(z), Math.sin(z));
        if (j === 1 || j === 4) bay(f, 0.26, 2.8, 0.9, 3.2, { bars: 0 });
        m.poly([P(hu + 2.75 * Math.cos(e), 8.4, hv + 2.75 * Math.sin(e)), P(hu + 2.75 * Math.cos(g), 8.4, hv + 2.75 * Math.sin(g)), P(hu, 12.4, hv)], SLATE, dir(Math.cos(z), Math.sin(z), 1), 'tile');
      }
    }

    // ------------------------------------------------ flèche fine à la croisée
    {
      const [x, z] = nave(BASILICA.cross, 0);
      const put = (g: THREE.BufferGeometry, y: number, c: number): void => m.add(g, new THREE.Matrix4().setPosition(x, y, z), c);
      put(new THREE.CylinderGeometry(1.7, 2.1, 4, 8, 1, true), R + 1.4, LEAD);
      put(new THREE.CylinderGeometry(2.1, 2.1, 0.4, 8), R + 3.6, 0xb9c6cf);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + 0.39;
        const p = new THREE.Vector3(x + 1.5 * Math.cos(a), R + 3.8, z + 1.5 * Math.sin(a));
        m.tube(p, p.clone().setY(R + 7.4), 0.2, LEAD, 4);
        m.add(new THREE.ConeGeometry(0.34, 2.4, 4, 1, true), new THREE.Matrix4().setPosition(p.x, R + 8.7, p.z), 0xb9c6cf);
      }
      put(new THREE.CylinderGeometry(1.8, 1.8, 0.4, 8), R + 7.5, 0xb9c6cf);
      put(new THREE.ConeGeometry(1.55, BASILICA.spire - R - 7.6, 8, 1, true), (BASILICA.spire + R + 7.6) / 2, LEAD);
      put(new THREE.BoxGeometry(0.16, 2.6, 0.16), BASILICA.spire + 0.8, 0xe2c46a);
      m.add(new THREE.BoxGeometry(1.3, 0.16, 0.16), new THREE.Matrix4().setPosition(x, BASILICA.spire + 1.3, z), 0xe2c46a);
    }

    // ------------------------------------------------ tour-porche blanche de l'ouest
    const H = 5.6;
    const T0 = -1;
    const T1 = 10;
    const levels = [0, 13.5, 22.5, 30.5] as const;
    const faces = (inset: number, y0: number, y1: number): Face[] => [
      wall(T0 + inset, H - inset, T0 + inset, -H + inset, y0, y1, -1, 0, WHITE),
      wall(T0 + inset, H - inset, T1 - inset, H - inset, y0, y1, 0, 1, WHITE),
      wall(T1 - inset, -H + inset, T0 + inset, -H + inset, y0, y1, 0, -1, WHITE),
      wall(T1 - inset, -H + inset, T1 - inset, H - inset, y0, y1, 1, 0, WHITE),
    ];
    const cap = (inset: number, y: number): void => box(T0 + inset - 0.35, T1 - inset + 0.35, -H + inset - 0.35, H - inset + 0.35, y - 0.3, y + 0.35, 0xfffaf0);
    const [front, south, north] = faces(0, 0, levels[1]);
    // portail en plein cintre : trois voussures, ombre du porche, vantaux
    for (const [g, d, c] of [[1.35, 0, 0xfffaf0], [0.9, 0.05, SHADE], [0.45, 0.1, 0xfffaf0]] as const) bay(front.at(0, d), H - 2.1 - g, 0, 4.2 + 2 * g, 5.2, { point: false, trim: c, glass: c, bars: 0 });
    const door = front.at(0, 0.15);
    bay(door, H - 2.1, 0, 4.2, 5.2, { point: false, trim: SHADE, glass: 0x4a4038, bars: 0 });
    door.rect(H - 1.75, H - 0.06, 0.1, 4.6, 0.2, 0x7b2f28);
    door.rect(H + 0.06, H + 1.75, 0.1, 4.6, 0.2, 0x7b2f28);
    door.rect(H - 1.95, H + 1.95, 4.65, 4.95, 0.2, 0xfffaf0);
    front.shape(Array.from({ length: 10 }, (_, i) => [H + 0.8 * Math.cos((i * Math.PI) / 5), 10.9 + 0.8 * Math.sin((i * Math.PI) / 5)] as const), 0.08, GLASS);
    for (const f of [south, north]) bay(f, 4, 3.4, 3, 5, { point: false });
    cap(0, levels[1]);
    // trois étages d'arcs
    const stage = (k: number, inset: number, y1: number, n: number, w: number, h: number): void => {
      const y0 = levels[k];
      for (const [i, f] of faces(inset, y0, y1).entries()) {
        const L = i === 0 || i === 3 ? 2 * (H - inset) : T1 - T0 - 2 * inset;
        for (let j = 0; j < n; j++) bay(f, (L * (j + 1)) / (n + 1) - w / 2 + (j - (n - 1) / 2) * 0.35, y0 + 1.6, w, h, { point: false, trim: 0xd6cbb2, glass: 0x39434f, bars: 0 });
        f.rect(0.4, L - 0.4, y0 + 0.75, y0 + 1.05, 0.06, 0xd6cbb2);
      }
      cap(inset, y1);
    };
    stage(1, 0.25, levels[2], 2, 2.1, 4.2);
    stage(2, 0.5, levels[3], 2, 1.9, 3.5);
    stage(3, 0.9, 36.6, 3, 1.3, 2.4);
    // contreforts d'angle, à deux ressauts
    for (const [u, du] of [[T0, -1], [T1, 1]] as const) for (const s of [-1, 1]) {
      const at = (a: number, b: number, y0: number, y1: number): void => {
        const [p, q] = [[u - du * 0.9, u + du * a].sort((x, y) => x - y), [s * (H - 0.9), s * (H + b)].sort((x, y) => x - y)];
        box(p[0], p[1], q[0], q[1], y0, y1, WHITE);
      };
      at(1.3, 1.3, 0, 13);
      at(0.8, 0.8, 13, 26);
      at(0.4, 0.4, 26, 33);
      spike(u, s * H, 33, 0.95, 3.2, WHITE);
    }
    // clocher-mur : trois arcs, puis un seul sous un petit fronton
    const top = 36.9;
    box(1.4, 3.4, -3.5, 3.5, top, top + 4.2, WHITE);
    const g = wall(1.38, 3.5, 1.38, -3.5, top, top + 0.1, -1, 0, WHITE);
    for (const k of [1.4, 3.5, 5.6]) bay(g, k - 0.6, top + 0.8, 1.2, 1.7, { point: false, trim: 0xd6cbb2, glass: 0x5b6b7a, bars: 0 });
    box(1.4, 3.4, -1.7, 1.7, top + 4.2, top + 7, WHITE);
    bay(g, 2.95, top + 4.7, 1.1, 1.2, { point: false, trim: 0xd6cbb2, glass: 0x5b6b7a, bars: 0 });
    for (const [u, e] of [[1.38, -1], [3.42, 1]] as const) m.poly([P(u, top + 7, -2), P(u, top + 7, 2), P(u, top + 9, 0)], WHITE, dir(e, 0));
    for (const s of [-1, 1]) m.poly([P(1.3, top + 6.95, s * 2.1), P(3.5, top + 6.95, s * 2.1), P(3.5, top + 9.05, 0), P(1.3, top + 9.05, 0)], 0xd6cbb2, dir(0, s, 1));
    // comble bas de la tour, vers la nef
    m.poly([P(4.4, 37, -4.4), P(4.4, 37, 4.4), P(6.4, 41, 0)], SLATE, dir(-1, 0, 1), 'tile');
    m.poly([P(8.6, 37, -4.4), P(8.6, 37, 4.4), P(6.4, 41, 0)], SLATE, dir(1, 0, 1), 'tile');
    for (const s of [-1, 1]) m.poly([P(4.4, 37, s * 4.4), P(8.6, 37, s * 4.4), P(6.4, 41, 0)], SLATE, dir(0, s, 1), 'tile');
  });
  // emprise : nef et tour, puis chevet
  t.claim([nave(-2.5, -19), nave(66, -19), nave(66, 19), nave(-2.5, 19)]);
  t.claim([nave(66, -15), nave(SPAN - 1, -11), nave(SPAN - 1, 11), nave(66, 15)]);
}
