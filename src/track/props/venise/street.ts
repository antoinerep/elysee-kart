/**
 * Venise — mobilier et embarcations : balcons de pierre, cheminées évasées, stores, garde-corps à colonnettes, petits ponts
 * de pierre, pontons et pieux rayés, gondoles, barques de livraison, canots d'acajou, étals de marché, fournaise du souffleur
 * de verre, silhouettes costumées. Tout est générique et inventé. Repère local : base y = 0, avant ou façade vers +z.
 */
import * as THREE from 'three';
import { ledge } from '../londres/street';
import { VEN, placeY, type PropKit } from './kit';

const LAMP = 0xffe6ae;

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const _n = new THREE.Vector3();
const quad = (k: PropKit, m: THREE.Matrix4, p: ReadonlyArray<readonly [number, number, number]>, color: number, n: readonly [number, number, number]): void => {
  [_a, _b, _c, _d].forEach((v, i) => v.set(...p[i]).applyMatrix4(m));
  k.quad(_a, _b, _c, _d, color, _n.set(...n).transformDirection(m));
};

/** Dalle et garde-corps à colonnettes, de x0 à x1, plancher à `y`. */
export function stoneBalcony(k: PropKit, m: THREE.Matrix4, x0: number, x1: number, y: number, deep: number, fine = true): void {
  ledge(k, m, x0, x1, y - 0.24, y, 0, deep, VEN.istria, true);
  ledge(k, m, x0, x1, y + 0.72, y + 0.88, deep - 0.16, deep, VEN.istria);
  if (!fine) return; // de l'autre côté de l'eau, les colonnettes peintes suffisent
  const n = Math.max(3, Math.round((x1 - x0) / 0.8));
  for (let i = 0; i <= n; i++) k.face(x0 + 0.08 + ((x1 - x0 - 0.16) * i) / n, y, deep - 0.06, 0.16, 0.74, VEN.istria, 0, m);
}

/** Cheminée vénitienne en entonnoir, base à y = 0 (posée sur le toit). */
export function flaredChimney(k: PropKit, m: THREE.Matrix4, s: number): void {
  ledge(k, m, -0.28 * s, 0.28 * s, 0, 1.9 * s, -0.28 * s, 0.28 * s, 0xe0b49a);
  k.face(0, 0, -0.28 * s, 0.56 * s, 1.9 * s, 0xcf9f86, Math.PI, m);
  {
    const [lo, hi, a, b] = [1.85 * s, 2.9 * s, 0.24 * s, 0.6 * s];
    for (const [ax, az, bx, bz] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]] as const)
      quad(k, m, [[ax * a, lo, az * a], [bx * a, lo, bz * a], [bx * b, hi, bz * b], [ax * b, hi, az * b]], 0xb5553c, [(ax + bx) / 2, -0.4, (az + bz) / 2]);
    quad(k, m, [[-b, hi, -b], [b, hi, -b], [b, hi, b], [-b, hi, b]], 0x8f4632, [0, 1, 0]);
  }
}

/** Store de toile rayé, pente vers +z. */
export function stripedAwning(k: PropKit, m: THREE.Matrix4, x0: number, x1: number, y: number, tone: number): void {
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = x0 + ((x1 - x0) * i) / n;
    const b = x0 + ((x1 - x0) * (i + 1)) / n;
    const c = i % 2 ? 0xfbf4e4 : tone;
    quad(k, m, [[a, y, 0.04], [b, y, 0.04], [b, y - 0.5, 1.15], [a, y - 0.5, 1.15]], c, [0, 1, 0.5]);
    quad(k, m, [[a, y - 0.5, 1.15], [b, y - 0.5, 1.15], [b, y - 0.74, 1.15], [a, y - 0.74, 1.15]], c, [0, 0, 1]);
  }
}

/** Trois flancs d'un poteau (ni dessus ni dessous). */
function shaft(k: PropKit, m: THREE.Matrix4, r: number, y0: number, y1: number, color: number): void {
  const [w, f, b] = [r * 1.1, r * 0.75, -r * 1.1];
  for (const [ax, az, bx, bz, nx, nz] of [[-w, f, w, f, 0, 1], [w, f, 0, b, 1, -0.6], [0, b, -w, f, -1, -0.6]] as const)
    quad(k, m, [[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]], color, [nx, 0, nz]);
}

const LINEN = [0xfbf7ee, 0xf2c9b8, 0x8fb8c8, 0xe8d48a, 0xb8c79a] as const;

/** Linge étendu devant une fenêtre, de x0 à x1 : pièces à plat. */
export function wash(k: PropKit, m: THREE.Matrix4, x0: number, x1: number, y: number, z: number, rand: () => number): void {
  k.face((x0 + x1) / 2, y, z, x1 - x0, 0.05, 0xe8e2d4, 0, m);
  for (let x = x0 + 0.1; x < x1 - 0.6; ) {
    const w = 0.45 + rand() * 0.5;
    const h = 0.7 + rand() * 0.6;
    k.face(x + w / 2, y - h, z + 0.02, w, h, LINEN[Math.floor(rand() * LINEN.length)], 0, m);
    x += w + 0.16;
  }
}

/** Pieu d'amarrage rayé, planté dans l'eau, avec son reflet (prolongé sous l'eau). */
export function palo(k: PropKit, x: number, z: number, waterY: number, h: number, tone: number, lean = 0): void {
  const m = placeY(x, waterY, z, lean * 9).multiply(new THREE.Matrix4().makeRotationZ(lean));
  shaft(k, m, 0.15, -h * 0.75, 0.3, 0x8f9f94);
  shaft(k, m, 0.15, 0.3, h * 0.4, VEN.white);
  for (let i = 0; i < 4; i++) shaft(k, m, 0.15, h * (0.4 + i * 0.15), h * (0.55 + i * 0.15), i & 1 ? VEN.white : tone);
  shaft(k, m, 0.21, h * 0.96, h + 0.04, VEN.gold);
}

/** Coque effilée : largeur `w`, longueur `l`, bordé jusqu'à `h`, pointes relevées de `rise`. */
function hull(k: PropKit, m: THREE.Matrix4, w: number, l: number, h: number, rise: number, color: number, inside: number, square = false): void {
  const half = l / 2;
  const st = [
    [-half, square ? w * 0.36 : 0.04, h + (square ? 0.05 : rise)],
    [-half * 0.55, w * 0.46, h + 0.04],
    [half * 0.4, w * 0.5, h],
    [half * 0.75, w * 0.3, h + rise * 0.35],
    [half, 0.04, h + rise],
  ] as const;
  for (let i = 0; i + 1 < st.length; i++) {
    const [z0, w0, y0] = st[i];
    const [z1, w1, y1] = st[i + 1];
    for (const s of [-1, 1]) quad(k, m, [[s * w0 * 0.8, -0.2, z0], [s * w1 * 0.8, -0.2, z1], [s * w1, y1, z1], [s * w0, y0, z0]], color, [s, 0.1, 0]);
    quad(k, m, [[-w0, y0 - 0.12, z0], [w0, y0 - 0.12, z0], [w1, y1 - 0.12, z1], [-w1, y1 - 0.12, z1]], inside, [0, 1, 0]);
  }
  if (square) quad(k, m, [[-w * 0.3, -0.2, -half], [w * 0.3, -0.2, -half], [w * 0.36, h + 0.05, -half], [-w * 0.36, h + 0.05, -half]], color, [0, 0, -1]);
}

/** Gondole noire, 10 m, fer de proue ; bâchée de bleu à l'amarre, ou menée par son gondolier. */
export function gondola(k: PropKit, m: THREE.Matrix4, crew: boolean): void {
  hull(k, m, 1.5, 10.4, 0.5, 0.75, VEN.gondola, crew ? 0x3a2a26 : 0x2f62a8);
  ledge(k, m, -0.05, 0.05, 1.1, 2.0, 5.05, 5.2, 0xe2e2e2);
  ledge(k, m, -0.05, 0.05, 1.75, 2.0, 4.8, 5.5, 0xe2e2e2);
  for (let i = 0; i < (crew ? 3 : 1); i++) ledge(k, m, -0.04, 0.04, 1.12 + i * 0.2, 1.2 + i * 0.2, 5.2, 5.45, 0xe2e2e2);
  if (!crew) {
    ledge(k, m, -0.42, 0.42, 0.4, 0.62, -2.4, 2.2, 0x3f76c0);
    return;
  }
  ledge(k, m, -0.5, 0.5, 0.4, 0.62, -0.7, 0.7, 0xb3202a);
  ledge(k, m, -0.5, 0.5, 0.5, 1.15, -0.95, -0.7, VEN.gold);
  const z = -3.4;
  k.box(0, 0.5, z, 0.36, 0.9, 0.28, VEN.black, 0, m);
  for (let i = 0; i < 4; i++) k.box(0, 1.4 + i * 0.18, z, 0.52, 0.18, 0.34, i % 2 ? 0x1f3a93 : VEN.white, 0, m);
  k.box(0, 2.12, z, 0.28, 0.3, 0.28, 0xf1c9a5, 0, m);
  k.cyl(0, 2.42, z, 0.4, 0.05, 0xf2d27a, m, 6);
  k.box(0, 2.46, z, 0.34, 0.16, 0.34, VEN.red, 0, m);
  k.beam(new THREE.Vector3(0.35, 1.75, z + 0.3).applyMatrix4(m), new THREE.Vector3(0.95, -0.5, z - 2.4).applyMatrix4(m), 0.09, VEN.woodLight);
}

/** Barque de livraison : cageots, tonneaux ou ballots. */
export function topo(k: PropKit, m: THREE.Matrix4, color: number, rand: () => number): void {
  hull(k, m, 2.3, 9.4, 0.65, 0.4, color, 0x9a7048, true);
  ledge(k, m, -1.18, -1.02, 0.6, 0.74, -4.2, 2, VEN.white);
  ledge(k, m, 1.02, 1.18, 0.6, 0.74, -4.2, 2, VEN.white);
  const goods = [0xe8742e, 0x6fae3f, 0xd8343a, 0xf2c53d, 0xd9b98a, 0xffffff];
  for (let i = 0; i < 6; i++) {
    const x = i % 2 ? 0.5 : -0.5;
    const z = -1.8 + Math.floor(i / 2) * 1.35;
    const h = 0.35 + rand() * 0.55;
    ledge(k, m, x - 0.42, x + 0.42, 0.5, 0.5 + h, z - 0.45, z + 0.45, 0xb98a58);
    ledge(k, m, x - 0.34, x + 0.34, 0.5 + h, 0.66 + h, z - 0.37, z + 0.37, goods[Math.floor(rand() * goods.length)]);
  }
  k.box(0, 0.5, -3.4, 0.5, 1.3, 0.5, VEN.white, 0, m);
}

/** Canot d'acajou, cabine vitrée. */
export function launch(k: PropKit, m: THREE.Matrix4): void {
  hull(k, m, 2.2, 8.6, 0.7, 0.2, 0x8a4524, 0xb87340, true);
  ledge(k, m, -0.85, 0.85, 0.6, 1.5, -2.8, 0.9, 0xf4ecdc);
  ledge(k, m, -0.87, 0.87, 0.95, 1.35, -2.7, 0.92, 0x3b5566);
  ledge(k, m, -0.95, 0.95, 1.5, 1.6, -3, 1.1, 0x9a5230);
}

/** Petit pont de pierre en dos d'âne : portée `len` selon x, largeur `w`, marches, parapets ; arche ouverte sur l'eau. */
export function stoneBridge(k: PropKit, m: THREE.Matrix4, len: number, w: number, rise: number, waterY: number, brick = 0xc4755a): void {
  const n = 10;
  const half = len / 2;
  const deck = (u: number): number => rise * Math.cos((u / half) * (Math.PI / 2)) ** 0.8;
  const arch = (u: number): number => {
    const a = Math.abs(u) / (half - 1);
    return a >= 1 ? waterY : waterY + (rise - 0.55 - waterY) * Math.sqrt(1 - a * a);
  };
  for (let i = 0; i < n; i++) {
    const a = -half + (len * i) / n;
    const b = -half + (len * (i + 1)) / n;
    const [ya, yb] = [Math.max(0, deck(a)), Math.max(0, deck(b))];
    const [ra, rb] = [arch(a), arch(b)];
    quad(k, m, [[a, ya, -w / 2], [b, yb, -w / 2], [b, yb, w / 2], [a, ya, w / 2]], i % 2 ? 0xd9cfba : 0xc9bda6, [0, 1, 0]);
    for (const s of [-1, 1]) {
      const z = (s * w) / 2;
      quad(k, m, [[a, ra, z], [b, rb, z], [b, yb, z], [a, ya, z]], brick, [0, 0, s]);
      quad(k, m, [[a, ra, z + s * 0.06], [b, rb, z + s * 0.06], [b, rb + 0.34, z + s * 0.06], [a, ra + 0.34, z + s * 0.06]], VEN.istria, [0, 0, s]);
      // l'arche se referme en rond dans l'eau
      quad(k, m, [[a, 2 * waterY - ra - 0.34, z], [b, 2 * waterY - rb - 0.34, z], [b, 2 * waterY - rb, z], [a, 2 * waterY - ra, z]], 0xc8d0c0, [0, 0, s]);
      quad(k, m, [[a, ya, z], [b, yb, z], [b, yb + 0.85, z], [a, ya + 0.85, z]], brick, [0, 0, s]);
      quad(k, m, [[a, ya, z - s * 0.3], [b, yb, z - s * 0.3], [b, yb + 0.85, z - s * 0.3], [a, ya + 0.85, z - s * 0.3]], brick, [0, 0, -s]);
      quad(k, m, [[a, ya + 0.85, z - s * 0.36], [b, yb + 0.85, z - s * 0.36], [b, yb + 0.85, z + s * 0.08], [a, ya + 0.85, z + s * 0.08]], VEN.istria, [0, 1, 0]);
    }
    quad(k, m, [[a, ra, -w / 2], [b, rb, -w / 2], [b, rb, w / 2], [a, ra, w / 2]], 0x9d8674, [0, -1, 0]);
  }
}

/** Ponton de planches vers +z, longueur `l`, sur pilotis. */
export function jetty(k: PropKit, m: THREE.Matrix4, w: number, l: number, waterY: number): void {
  const n = Math.round(l / 1.2);
  for (let i = 0; i < n; i++) ledge(k, m, -w / 2, w / 2, -0.2, -0.06, (l * i) / n, (l * (i + 1)) / n - 0.06, i % 2 ? 0xa87c52 : 0x96693f);
  for (const x of [-w / 2, w / 2]) for (let z = 1; z < l; z += 2.6) k.box(x, waterY - 1, z, 0.22, 2, 0.22, 0x6a4a32, 0, m);
}

/** Station flottante : ponton blanc et jaune, abri vitré, banc. L'enseigne est posée par la ville. */
export function boatStop(k: PropKit, m: THREE.Matrix4, waterY: number): void {
  k.box(0, waterY - 0.2, 0, 11, 0.75, 4.4, 0xe9e2d2, 0, m);
  for (let i = 0; i < 9; i++) ledge(k, m, -5.5 + (i * 11) / 9, -5.5 + ((i + 1) * 11) / 9, waterY + 0.1, waterY + 0.56, 2.2, 2.24, i % 2 ? 0x2a2b30 : 0xf2c53d);
  for (const x of [-4.6, 0, 4.6]) for (const z of [-1.7, 1.7]) k.box(x, waterY + 0.5, z, 0.14, 2.6, 0.14, 0xf4f0e6, 0, m);
  k.box(0, waterY + 1.2, -1.75, 9.2, 1.7, 0.06, 0x9fc6cc, 0, m);
  k.box(0, waterY + 3.1, 0, 10.4, 0.22, 4.4, 0xf4f0e6, 0, m);
  k.box(0, waterY + 0.9, -1.2, 7, 0.12, 0.6, 0x96693f, 0, m);
}

/** Réverbère de Venise : fût rosé, trois lanternes de verre. */
export function lantern(k: PropKit, m: THREE.Matrix4): void {
  ledge(k, m, -0.3, 0.3, 0, 0.45, -0.3, 0.3, VEN.istria);
  ledge(k, m, -0.08, 0.08, 0.45, 3.7, -0.08, 0.08, 0x2b3a38);
  ledge(k, m, -0.7, 0.7, 3.3, 3.4, -0.04, 0.04, 0x2b3a38, true);
  for (const [x, y] of [[-0.7, 3.4], [0.7, 3.4], [0, 3.7]] as const) {
    ledge(k, m, x - 0.18, x + 0.18, y, y + 0.48, -0.18, 0.18, LAMP, true);
    k.prim('cone4', x, y + 0.6, 0, 0.3, 0.26, 0.3, 0x2b3a38, Math.PI / 4, m);
  }
}

/** Étal de marché : bâche rayée, cagettes de poissons, de fruits ou de légumes. */
export function stall(k: PropKit, m: THREE.Matrix4, tone: number, kind: 'poisson' | 'fruits', rand: () => number): void {
  for (const x of [-1.9, 1.9]) for (const z of [-1, 1.1]) k.box(x, 0, z, 0.1, 2.4, 0.1, 0x7a5236, 0, m);
  for (let i = 0; i < 6; i++) {
    const a = -2.2 + (i * 4.4) / 6;
    const c = i % 2 ? 0xfbf4e4 : tone;
    quad(k, m, [[a, 2.9, -1.3], [a + 4.4 / 6, 2.9, -1.3], [a + 4.4 / 6, 2.25, 1.6], [a, 2.25, 1.6]], c, [0, 1, 0.2]);
    quad(k, m, [[a, 2.25, 1.6], [a + 4.4 / 6, 2.25, 1.6], [a + 4.4 / 6, 1.95, 1.6], [a, 1.95, 1.6]], c, [0, 0, 1]);
  }
  ledge(k, m, -2, 2, 0, 0.75, -0.6, 1, kind === 'poisson' ? 0x8fb4bc : 0x9a7048);
  const tones = kind === 'poisson' ? [0xc4d4dc, 0xf08a72, 0xe8eef0, 0x9fb4c4, 0xf4a890] : [0xe8742e, 0x6fae3f, 0xd8343a, 0xf2c53d, 0x7a4a8a, 0xa8c84a];
  for (let i = 0; i < 8; i++) {
    const x = -1.5 + (i % 4);
    const z = i < 4 ? -0.15 : 0.55;
    ledge(k, m, x - 0.42, x + 0.42, 0.75, 0.92 + (i < 4 ? 0.22 : 0), z - 0.32, z + 0.32, 0xd9b98a);
    ledge(k, m, x - 0.36, x + 0.36, 0.92 + (i < 4 ? 0.22 : 0), 1.02 + (i < 4 ? 0.22 : 0) + rand() * 0.1, z - 0.26, z + 0.26, tones[Math.floor(rand() * tones.length)]);
  }
}

/** Silhouette de carnaval : longue cape, collerette, masque blanc, tricorne ou soleil de plumes. */
export function reveller(k: PropKit, m: THREE.Matrix4, cape: number, trim: number, sun: boolean): void {
  k.prim('cone8', 0, 0.8, 0, 0.62, 1.6, 0.55, cape, 0, m);
  k.prim('cone8', 0, 1.36, 0, 0.42, 0.3, 0.36, trim, 0, m);
  k.box(0, 1.42, 0, 0.3, 0.36, 0.28, 0xfffaf0, 0, m);
  for (const x of [-0.07, 0.07]) k.face(x, 1.58, 0.145, 0.07, 0.05, 0x1b1b20, 0, m);
  k.face(0, 1.47, 0.145, 0.08, 0.04, 0xc8302c, 0, m);
  if (sun) {
    k.prim('circle', 0, 1.72, -0.1, 0.52, 0.52, 1, trim, 0, m);
    k.prim('circle', 0, 1.72, -0.11, 0.52, 0.52, 1, cape, Math.PI, m);
    k.prim('circle', 0, 1.7, -0.08, 0.34, 0.34, 1, cape, 0, m);
  } else {
    k.box(0, 1.78, 0, 0.62, 0.08, 0.5, trim, 0, m);
    k.box(0, 1.84, 0, 0.3, 0.2, 0.28, cape, 0, m);
  }
}

/** Atelier du souffleur : four de brique rougeoyant, canne et boule de verre, étagères de vases. Emprise 9 × 5 m. */
export function furnace(k: PropKit, m: THREE.Matrix4): void {
  k.box(0, 0, -2.2, 9, 3.6, 0.4, 0xb5654a, 0, m);
  for (const x of [-4.3, 4.3]) k.box(x, 0, 1.6, 0.3, 3.4, 0.3, 0x7a5236, 0, m);
  quad(k, m, [[-4.8, 4.6, -2.4], [4.8, 4.6, -2.4], [4.8, 3.4, 2.2], [-4.8, 3.4, 2.2]], 0xc4654a, [0, 1, 0.2]);
  quad(k, m, [[-4.8, 3.4, 2.2], [4.8, 3.4, 2.2], [4.8, 3.1, 2.2], [-4.8, 3.1, 2.2]], 0x7a5236, [0, 0, 1]);
  // four
  k.box(-2.3, 0, -1, 2.6, 1.9, 2, 0x9a4a36, 0, m);
  k.dome(-2.3, 1.9, -1, 1.3, 0.9, 0x8a4030, m);
  k.box(-2.3, 2.6, -1.2, 0.6, 3.6, 0.6, 0x9a4a36, 0, m);
  k.face(-2.3, 0.7, 0.02, 1.1, 0.8, 0xffa02e, 0, m);
  k.face(-2.3, 0.85, 0.04, 0.7, 0.5, 0xffe9a0, 0, m);
  // artisan, canne et boule en fusion
  k.box(0.2, 0, 0.4, 0.4, 0.9, 0.3, 0x3a4250, 0, m);
  k.box(0.2, 0.9, 0.4, 0.52, 0.7, 0.34, 0xf4f0e6, 0, m);
  k.box(0.2, 1.6, 0.4, 0.28, 0.32, 0.28, 0xe0ac84, 0, m);
  k.beam(new THREE.Vector3(0.1, 1.72, 0.6).applyMatrix4(m), new THREE.Vector3(-0.9, 1.35, 1.7).applyMatrix4(m), 0.06, 0x9aa0a6);
  k.dome(-0.95, 1.3, 1.75, 0.3, 0.32, 0xff7a2e, m);
  k.prim('dome', -0.95, 1.3, 1.75, 0.3, 0.3, 0.3, 0xffb04a, 0, m, Math.PI);
  // vases de couleur
  const cols = [0x29b6f6, 0xff5a8a, 0xffd740, 0x69d8a8, 0xb060e0, 0xff7a4a, 0x3f8fe0];
  for (const [row, y] of [1, 1.95].entries()) {
    ledge(k, m, 1.4, 4.1, y - 0.1, y, -1.9, -1.2, 0x7a5236, true);
    for (let i = 0; i < 6; i++) {
      const c = cols[(i + row * 3) % cols.length];
      k.prim('cone4', 1.65 + i * 0.45, y + 0.18, -1.5, 0.17, 0.36, 0.17, c, 0, m, Math.PI);
      k.prim('cone4', 1.65 + i * 0.45, y + 0.42, -1.5, 0.14, 0.26, 0.14, c, 0.5, m, i % 2 ? Math.PI : 0);
    }
  }
}
