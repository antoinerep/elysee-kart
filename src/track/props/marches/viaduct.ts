/**
 * Les Marches du pouvoir — le viaduc qui porte la route : piles, deux étages d'arches, corniche sous le tablier.
 * Tout reste sous la route (la corniche commence 1,5 m plus bas) : le bord du vide garde sa bande blanche et bleu nuit.
 */
import * as THREE from 'three';
import type { TrackSpline } from '../../TrackBuilder';
import { DECK_THICKNESS } from './road';
import type { MarchesLayout } from './layout';
import { Kit, PA } from './kit';

/** Écart visé entre deux piles (m). */
const SPAN = 23;
const SLICES = 8;
/** Au-delà de cette hauteur sous l'arche, un second étage. */
const TWO_TIERS = 15;

export function buildViaduct(k: Kit, spline: TrackSpline, lay: MarchesLayout, floor: number): void {
  const b = k.batch;
  const C = (hex: number): THREE.Color => new THREE.Color(hex);
  const [stone, shade, dark] = [C(PA.stone), C(PA.stoneShade), C(PA.stoneDark)];
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const down = new THREE.Vector3(0, -1, 0);
  const at = (s: number, lat: number, y: number): THREE.Vector3 => {
    spline.frameAt(s, p, t, r);
    return new THREE.Vector3(p.x + r.x * lat, y, p.z + r.z * lat);
  };
  const deck = (s: number): number => spline.baseY(s) - DECK_THICKNESS;
  /** Demi-largeur de la maçonnerie : en retrait du bord. */
  const wide = (s: number): number => Math.min(6.5, lay.half(s) * 0.78);
  const out = (s: number, sg: number): THREE.Vector3 => {
    spline.frameAt(s, p, t, r);
    return r.clone().multiplyScalar(sg);
  };

  const pier = (s: number, w: number, thick: number): void => {
    spline.frameAt(s, p, t, r);
    const top = deck(s);
    k.place(p.x, 0, p.z, Math.atan2(t.x, t.z));
    k.box(0, floor, 0, 2 * w + 0.4, top - floor, thick, PA.stoneShade);
    k.box(0, top - 1.5, 0, 2 * w + 1, 0.7, thick + 0.7, PA.stone);
    k.box(0, floor, 0, 2 * w + 1.6, 7, thick + 1.6, PA.stoneDark);
  };

  /** Arche entre deux piles : tympans des deux côtés, dessous de voûte. */
  const arch = (a: number, z: number, top: (s: number) => number, w: (s: number) => number, clear: number): number => {
    const rise = Math.min(8, (z - a) * 0.4);
    let low = Infinity;
    for (let i = 0; i < SLICES; i++) {
      const [u0, u1] = [i / SLICES, (i + 1) / SLICES];
      const [s0, s1] = [a + (z - a) * u0, a + (z - a) * u1];
      const y = (u: number, s: number): number => top(s) - clear - rise * (1 - Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)));
      const [y0, y1] = [y(u0, s0), y(u1, s1)];
      low = Math.min(low, y0, y1);
      for (const sg of [-1, 1]) {
        const n = out((s0 + s1) / 2, sg);
        b.quad(at(s0, sg * w(s0), y0), at(s1, sg * w(s1), y1), at(s1, sg * w(s1), top(s1)), at(s0, sg * w(s0), top(s0)), stone, n);
      }
      b.quad(at(s0, -w(s0), y0), at(s1, -w(s1), y1), at(s1, w(s1), y1), at(s0, w(s0), y0), dark, down);
    }
    return low;
  };

  const solids = [...lay.gaps, { lip: lay.length }].map((g, i) => [i ? lay.gaps[i - 1].end : 0, g.lip] as const);
  for (const [from, to] of solids) {
    const a = from + (from ? 1.4 : 0);
    const z = to - (to === lay.length ? 0 : 1.4);
    const n = Math.max(1, Math.round((z - a) / SPAN));
    for (let i = 0; i <= n; i++) {
      const s = a + ((z - a) * i) / n;
      const last = i === n && to === lay.length;
      if (!last) pier(s, wide(s), (i === 0 && from) || i === n ? 2.8 : 1.8);
      if (i === n) break;
      const e = a + ((z - a) * (i + 1)) / n;
      const low = arch(s, e, deck, wide, 0.9);
      const belt = low - 2.2;
      if (belt - floor > TWO_TIERS) {
        // Second étage : un bandeau, puis une arche plus basse.
        const flat = (): number => belt;
        for (const sg of [-1, 1]) {
          const w = (q: number): number => wide(q) + 0.25;
          b.quad(at(s, sg * w(s), belt), at(e, sg * w(e), belt), at(e, sg * w(e), belt + 0.7), at(s, sg * w(s), belt + 0.7), shade, out((s + e) / 2, sg));
        }
        arch(s, e, flat, wide, 0.7);
        b.quad(at(s, -wide(s), belt), at(e, -wide(e), belt), at(e, wide(e), belt), at(s, wide(s), belt), shade, new THREE.Vector3(0, 1, 0));
      }
    }
    // Corniche : une moulure sous le tablier, plus foncée que la bande du bord.
    const m = Math.max(1, Math.round((to - from) / 3));
    for (let i = 0; i < m; i++) {
      const [s0, s1] = [from + ((to - from) * i) / m, from + ((to - from) * (i + 1)) / m];
      const g = (s: number): number => {
        const q = lay.ground(Math.min(to - 0.01, Math.max(from + 0.01, s)));
        return q < 0 ? lay.half(s) : q;
      };
      const [g0, g1] = [g(s0), g(s1)];
      for (const sg of [-1, 1]) {
        const n0 = out((s0 + s1) / 2, sg);
        const [d0, d1] = [deck(s0), deck(s1)];
        b.quad(at(s0, sg * (g0 + 0.22), d0), at(s1, sg * (g1 + 0.22), d1), at(s1, sg * (g1 + 0.22), d1 - 0.45), at(s0, sg * (g0 + 0.22), d0 - 0.45), shade, n0);
        b.quad(at(s0, sg * (g0 + 0.22), d0 - 0.45), at(s1, sg * (g1 + 0.22), d1 - 0.45), at(s1, sg * (g1 - 0.7), d1 - 1), at(s0, sg * (g0 - 0.7), d0 - 1), dark, n0.clone().add(down));
      }
    }
  }
}
