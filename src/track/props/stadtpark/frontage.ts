/** Stadtpark : façades de rue décrites par quelques nombres (niveaux, baies, couleurs) et mobilier posé le long de la piste. */
import * as THREE from 'three';
import { Face, UP, type Skin } from '../caventou/kit';
import { balcony, door, F, grooves, hedge, mansard, pane, plainWall, saddle, shell, WHITE } from './kit';
import { V, type Site } from './site';

/** Façade parallèle à la piste entre deux abscisses, à `lat` d'elle (négatif : à gauche) ; u suit le sens de la course. */
export function facade(t: Site, s0: number, s1: number, lat: number): { f: Face; w: number } {
  const [a, b, i] = [t.on(s0, lat), t.on(s1, lat), t.on((s0 + s1) / 2, 0)];
  return { f: Face.on(t.mass, [a.x, a.z], [b.x, b.z], [i.x, i.z]), w: Math.hypot(b.x - a.x, b.z - a.z) };
}

/** Immeuble courant. Hauteur d'étage 3,1 m ; `lv` niveaux pleins sous le toit. */
export interface Front {
  lv: number;
  wall: number;
  skin?: Skin;
  roof?: 'flat' | 'mansard' | 'saddle' | 'attic';
  tiles?: number;
  /** Fenêtres : largeur, hauteur, écart entre axes, vantaux, traverses. */
  win?: { w: number; h: number; step: number; c?: number; r?: number; frame?: number; glass?: number; band?: number };
  /** Fenêtres en bandeau sur toute la largeur. */
  strip?: boolean;
  plinth?: number;
  /** Rez-de-chaussée vitré ; couleur des stores. */
  shop?: number;
  /** Balcons : rang des travées, garde-corps, plein ou à barreaux. */
  balc?: { at: readonly number[]; rail: number; solid?: boolean; slab?: number; out?: number };
  /** Longs balcons filants. */
  long?: { rail: number; slab: number };
  grooves?: number;
  depth?: number;
  door?: number;
  back?: number;
}

export function front(t: Site, s0: number, s1: number, side: 1 | -1, o: Front): Face {
  const { f, w } = facade(t, s0, s1, side * (F + 0.6 + (o.back ?? 0)));
  const d = o.depth ?? 11;
  const base = o.shop !== undefined ? 1.1 : 0.5;
  const H = base + o.lv * 3.1;
  shell(f, w, d, 0, H, o.wall, o.skin ?? 'none');
  if (o.plinth !== undefined) f.rect(0, w, 0, base + 0.4, 0.03, o.plinth);
  if (o.grooves !== undefined) grooves(f, w, 0.6, 3.4, o.grooves, 0.6);
  const win = o.win ?? { w: 1.4, h: 1.75, step: 3, c: 2 };
  const n = Math.max(1, Math.round((w - 0.8) / win.step));
  const step = w / n;
  const first = o.shop !== undefined ? 1 : 0;
  if (o.shop !== undefined) shop(f, w, o.shop);
  const entry = o.door !== undefined ? Math.floor(n / 2) : -1;
  for (let k = first; k < o.lv; k++) {
    const y = base + 0.75 + k * 3.1;
    if (o.long && k) {
      f.block(0.3, w - 0.3, y - 0.95, y - 0.75, 0, 1.5, o.long.slab);
      f.block(0.3, w - 0.3, y - 0.65, y + 0.3, 1.42, 1.5, o.long.rail, 'none', true);
    }
    if (o.strip) {
      f.rect(0.3, w - 0.3, y - 0.05, y + 1.65, 0.03, win.frame ?? WHITE);
      for (let i = 0; i < n * 2; i++) f.rect(0.42 + (i * (w - 0.84)) / (n * 2), 0.32 + ((i + 1) * (w - 0.84)) / (n * 2), y + 0.05, y + 1.55, 0.05, i % 3 ? 0x6b7c88 : 0x7f909c);
      continue;
    }
    for (let i = 0; i < n; i++) {
      const u = i * step + step / 2 - win.w / 2;
      if (!k && i === entry) continue;
      const b = k && o.balc?.at.includes(i);
      pane(f, u, b ? y - 0.7 : y, win.w, b ? win.h + 0.7 : win.h, { c: win.c ?? 2, r: win.r, frame: win.frame ?? WHITE, glass: win.glass, band: win.band, sill: b ? null : undefined });
      if (b && o.balc) balcony(f, u - 0.6, u + win.w + 0.6, y - 0.75, o.balc.out ?? 1.2, o.balc.rail, o.balc.solid ?? false, o.balc.slab ?? WHITE, 0.4);
    }
  }
  if (entry >= 0) door(f, entry * step + step / 2 - 0.75, 1.5, 2.7, o.door!, { frame: o.win?.band ?? WHITE, leaves: 2 });
  const tiles = o.tiles ?? 0x555b62;
  if (o.roof === 'mansard') {
    f.block(-0.15, w + 0.15, H - 0.1, H + 0.3, 0, 0.45, o.win?.band ?? 0xd8d4ca);
    mansard(f, w, d, H + 0.3, 2.9, tiles, Array.from({ length: Math.max(1, Math.floor(n / 2)) }, (_, i) => ((i + 0.5) * w) / Math.max(1, Math.floor(n / 2)) - 0.7));
  } else if (o.roof === 'saddle') saddle(f, w, d, H, 4, tiles, o.wall, 0.35, o.skin);
  else {
    f.block(-0.1, w + 0.1, H - 0.2, H + 0.3, -0.2, 0.2, 0xc9c5bb);
    if (o.roof === 'attic') {
      const a = f.at(1, -2, H);
      shell(a, w - 2, d - 3.5, 0, 2.8, tiles);
      for (let u = 0.8; u + 2.2 < w - 2; u += 3.6) pane(a, u, 0.4, 2.2, 1.9, { c: 2, sill: null });
    }
  }
  for (const e of [f.side(0, -1), f.side(w, 1)]) plainWall(e, d, 1.4, H);
  return f;
}

/** Rez-de-chaussée vitré et stores unis, sans inscription. */
export function shop(f: Face, w: number, awning: number): void {
  f.rect(0, w, 0, 3.7, 0.03, 0x4b5258);
  const n = Math.max(1, Math.round(w / 3.6));
  const q = w / n;
  for (let k = 0; k < n; k++) {
    f.rect(k * q + 0.2, (k + 1) * q - 0.2, 0.35, 2.8, 0.05, 0x8fa0aa);
    f.rect(k * q + 0.2, (k + 1) * q - 0.2, 0.35, 1.3, 0.06, 0x64737d);
    if (k % 3 !== 2) f.mass.poly([f.p(k * q + 0.1, 3.3, 0.05), f.p((k + 1) * q - 0.1, 3.3, 0.05), f.p((k + 1) * q - 0.1, 2.75, 1.3), f.p(k * q + 0.1, 2.75, 1.3)], awning, f.n.clone().add(UP));
  }
}

/** Haie taillée le long de la piste. */
export function hedgeRow(t: Site, s0: number, s1: number, lat: number, h: number, thick = 1, color = 0x46612f, step = 9): void {
  const n = Math.max(1, Math.round((s1 - s0) / step));
  for (let k = 0; k < n; k++) {
    const { f, w } = facade(t, s0 + ((s1 - s0) * k) / n, s0 + ((s1 - s0) * (k + 1)) / n, lat);
    hedge(f, 0, w, h, -thick, 0, color);
  }
}

/** Garde-corps de tube le long de la piste : `ys` hauteurs des lisses. */
export function tubeRail(t: Site, s0: number, s1: number, lat: number, ys: readonly number[], color: number, step = 2.6): void {
  const n = Math.max(1, Math.round((s1 - s0) / step));
  for (let k = 0; k < n; k++) {
    const [a, b] = [t.on(s0 + ((s1 - s0) * k) / n, lat), t.on(s0 + ((s1 - s0) * (k + 1)) / n, lat)];
    for (const y of ys) t.mass.tube(V(a.x, y, a.z), V(b.x, y, b.z), 0.035, color, 3);
    t.mass.tube(V(a.x, 0, a.z), V(a.x, ys[ys.length - 1] + 0.03, a.z), 0.04, color, 3);
  }
}

/** Balises rouges et blanches au bord de la chaussée. */
export function beacons(t: Site, spots: readonly (readonly [s: number, lat: number])[]): void {
  for (const [s, lat] of spots) {
    const p = t.on(s, lat);
    const yaw = t.yawAt(s);
    for (let k = 0; k < 4; k++) t.box(p.x, 0.25 + k * 0.26, p.z, 0.28, 0.26, 0.08, yaw, k % 2 ? WHITE : 0xc8352e);
    t.box(p.x, 0.06, p.z, 0.55, 0.12, 0.42, yaw, 0x3a3d40);
    t.box(p.x, 1.24, p.z, 0.16, 0.16, 0.12, yaw, 0xf2a52a);
  }
}

const PAINTS = [0x33383e, 0xc9cccd, 0x2c3f5c, 0x7f858b, 0x9a2430, 0x23262b, 0xe4e6e6, 0x5b6876, 0x3a4350, 0x9aa0a5] as const;
/** File de voitures garées ; `tilt` : angle de l'épi (rad), 0 = le long du trottoir. */
export function cars(t: Site, s0: number, s1: number, lat: number, o: { step?: number; tilt?: number; skip?: (k: number) => boolean; y?: number } = {}): void {
  const step = o.step ?? 5.2;
  for (let s = s0, k = 0; s < s1; s += step, k++) {
    if (o.skip?.(k)) continue;
    const p = t.on(s, lat);
    if (!t.free(p.x, p.z, o.tilt ? 10 : 8.7, 6.5)) continue;
    t.cars.push({ x: p.x, z: p.z, y: o.y ?? 0.09, yaw: t.yawAt(s) + (lat < 0 ? Math.PI : 0) + (o.tilt ?? 0), color: PAINTS[(k * 7 + Math.round(s0)) % PAINTS.length] });
  }
}

/** Alignement d'arbres. */
export function avenue(t: Site, s0: number, s1: number, lat: number, step: number, k: number, colors: readonly number[]): void {
  for (let s = s0; s < s1; s += step) {
    const p = t.on(s + (t.rand() - 0.5) * 1.6, lat);
    if (t.free(p.x, p.z, 9, 6)) t.trees.push({ x: p.x, z: p.z, yaw: s, s: k * (0.92 + t.rand() * 0.16), sy: k * (0.95 + t.rand() * 0.2), color: t.pick(colors) });
  }
}

/** Réverbères à crosse, bras vers la chaussée. */
export function lampsAlong(t: Site, s0: number, s1: number, lat: number, step: number): void {
  for (let s = s0; s < s1; s += step) {
    const p = t.on(s, lat);
    if (t.free(p.x, p.z, 8.4, 6)) t.lamps.push({ x: p.x, z: p.z, yaw: t.yawAt(s) + (lat < 0 ? -Math.PI / 2 : Math.PI / 2) });
  }
}

/** Fourgon ou camping-car uni, garé dans le sens de la rue. */
export function box(t: Site, s: number, lat: number, color: number, o: { l?: number; h?: number; w?: number } = {}): void {
  const p = t.on(s, lat);
  if (!t.free(p.x, p.z, 8.9)) return;
  const [l, h, w] = [o.l ?? 5.2, o.h ?? 2.1, o.w ?? 2];
  const yaw = t.yawAt(s) + (lat < 0 ? Math.PI : 0);
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const b = (dx: number, y: number, dz: number, bw: number, bh: number, bl: number, c: number): void => t.box(p.x + dx * cos + dz * sin, y, p.z - dx * sin + dz * cos, bw, bh, bl, yaw, c);
  b(0, 0.45 + h / 2, -0.4, w, h, l - 0.8, color);
  b(0, 0.95, l / 2 - 0.4, w * 0.96, 1, 1.1, color);
  b(0, 1.75, l / 2 - 0.45, w * 0.9, 0.75, 0.8, 0x2b343a);
  b(0, 1.7, l * 0.12, w + 0.04, 0.55, l * 0.3, 0x3a444a);
  for (const e of [-1, 1]) for (const q of [-0.3, 0.32]) t.mass.add(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 8), new THREE.Matrix4().makeRotationY(yaw).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)).setPosition(p.x + e * (w / 2 - 0.08) * cos + q * l * sin, 0.36, p.z - e * (w / 2 - 0.08) * sin + q * l * cos), 0x17181b);
}

/** Passage piéton peint en travers de la piste. */
export function zebra(t: Site, s: number, len = 3.4): void {
  for (let l = -5.6; l < 5.4; l += 1.3) t.strip(s, s + len, l, l + 0.68, 0.04, 0xe8e6de, 'none', t.paint, len);
}

/** Panneau bleu carré à triangle blanc, sans texte. */
export function crossingSign(t: Site, s: number, lat: number, h = 2.6): void {
  const p = t.on(s, lat);
  t.mass.tube(V(p.x, 0, p.z), V(p.x, h, p.z), 0.05, 0x8b9094, 5);
  sign(t, p.x, h, p.z, t.yawAt(s));
}
export function sign(t: Site, x: number, y: number, z: number, yaw: number): void {
  t.box(x, y, z, 0.85, 0.85, 0.06, yaw, 0x2a63b8);
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  for (const e of [-1, 1]) {
    const q = (a: number, b: number): THREE.Vector3 => V(x + a * c + e * 0.04 * s, y + b, z - a * s + e * 0.04 * c);
    t.mass.poly([q(-0.32, -0.28), q(0.32, -0.28), q(0, 0.3)], WHITE, V(e * s, 0, e * c));
  }
}
