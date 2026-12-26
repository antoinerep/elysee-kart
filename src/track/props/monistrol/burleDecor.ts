/**
 * Monistrol, « La burle » — ce que l'hiver ajoute au bord de la route : bancs de neige au pied des murs, jalons rouges et jaunes,
 * étable ouverte et ses vaches en bonnet, chasse-neige garé, bonhomme de neige à l'écharpe tricolore, stalactites des gorges,
 * habitants emmitouflés, soupe et panneaux. Tout est inventé ; personne ni rien de solide sur la chaussée.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GeometryBatch, createToonMaterial, mulberry32 } from '../../TrackBuilder';
import { BURLE_ICE, BURLE_OPEN } from './burleWind';
import { snowOver } from './burleSnow';
import { cow } from './details';
import { MARMITE_LANDING_T, MONISTROL_RAMPS, MONISTROL_ZONES, WALL_HALF_WIDTH, inRange } from './layout';
import { PAL, PRIM, addGable, put, roadsideFrame, worldAt, type DecorCtx } from './shared';
import { STREAM_SHORTCUT } from './stream';

const W = WALL_HALF_WIDTH;
const RED = 0xd8322f;
const YELLOW = 0xffc72e;
const BLUE = 0x2456b8;
const WHITE = 0xf8fafd;
const ORANGE = 0xf2761b;
const DARK = 0x26303f;
const WOOD = 0x7d5a3c;
const WOOD_DARK = 0x5b402b;
const BALL = new THREE.IcosahedronGeometry(1, 1);
const SMOOTH_BALL = new THREE.IcosahedronGeometry(1, 2);

/** Grands éléments : abscisse (m), côté (+1 à droite), recul du mur (m). */
export const BURLE_SPOTS = {
  soup: { s: -4, side: 1, back: 4.2 },
  plough: { s: 1016, side: -1, back: 5.4 },
  barn: { s: 1120, side: 1, back: 9 },
  snowman: { s: 1190, side: -1, back: 3.2 },
  signs: [{ s: 306, side: -1 }, { s: 974, side: 1 }],
} as const;

/** Habitants [abscisse, côté, recul du mur, pose] : `soupe` = bol à deux mains, `chapeau` = une main sur le chapeau. */
type Pose = 'soupe' | 'chapeau' | 'salut';
const PEOPLE: ReadonlyArray<readonly [number, 1 | -1, number, Pose]> = [
  [-8.4, 1, 2.6, 'soupe'], [-6.6, 1, 2, 'soupe'], [-1.2, 1, 2.1, 'chapeau'], [1, 1, 2.8, 'soupe'], [-4, 1, 5.6, 'salut'],
  [66, 1, 0.9, 'chapeau'], [68, 1, 1, 'soupe'], [112, -1, 0.9, 'salut'], [226, 1, 0.9, 'chapeau'], [228, 1, 1, 'chapeau'],
  [345, 1, 1.4, 'chapeau'], [347, 1, 1.5, 'chapeau'], [396, -1, 1.4, 'salut'], [398, -1, 1.5, 'chapeau'],
  [1022, -1, 1.8, 'soupe'], [1024, -1, 1.6, 'chapeau'], [1062, 1, 1.5, 'chapeau'], [1064, 1, 1.4, 'chapeau'],
  [1111, 1, 2.6, 'soupe'], [1113, 1, 2.2, 'soupe'], [1129, 1, 2.4, 'chapeau'], [1186, -1, 1.6, 'salut'], [1194, -1, 1.7, 'chapeau'],
  [1236, 1, 1.4, 'chapeau'], [1238, 1, 1.5, 'soupe'], [1296, -1, 1.2, 'salut'], [1404, 1, 0.9, 'chapeau'], [1450, -1, 1, 'soupe'],
];

/** Manches à air des parties ouvertes [abscisse, côté]. */
export const BURLE_SOCKS: ReadonlyArray<readonly [number, 1 | -1]> = [
  [324, 1], [374, -1], [424, 1], [474, -1], [988, 1], [1040, -1], [1092, 1], [1144, -1], [1202, 1], [1252, -1],
];

const wrap = (s: number, L: number): number => ((s % L) + L) % L;

/** Places réservées avant la construction du reste (arbres, murets). */
export function reserveBurle(ctx: DecorCtx): void {
  const p = new THREE.Vector3();
  const keep = (s: number, lat: number, r: number): void => {
    worldAt(ctx, wrap(s, ctx.L), lat, p);
    ctx.keepOut.push({ x: p.x, z: p.z, r });
  };
  const { plough, barn, snowman, signs } = BURLE_SPOTS;
  keep(plough.s, plough.side * (W + plough.back), 5.5);
  for (const d of [-6, 0, 6]) keep(barn.s + d, barn.side * (W + 7), 6.5);
  keep(snowman.s, snowman.side * (W + snowman.back), 4);
  for (const q of signs) keep(q.s, q.side * (W + 2.6), 4);
  for (const q of BURLE_ICE) keep(q.s - 26, Math.sign(q.lat) * (W + 1.6), 2);
  for (const [s, side, back] of PEOPLE) if (s > 300) keep(s, side * (W + back), 1.6);
}

/** Repère posé au bord de la route, `turn` : rotation vers le kart qui arrive (0 = face à la route). */
function spot(ctx: DecorCtx, s: number, side: number, back: number, turn = 0, y?: number): THREE.Matrix4 {
  const m = roadsideFrame(ctx, wrap(s, ctx.L), side * (W + back), new THREE.Matrix4(), y);
  return turn ? m.multiply(new THREE.Matrix4().makeRotationY(side * turn)) : m;
}

const roadY = (ctx: DecorCtx, s: number, lat = 0): number => ctx.spline.surfaceY(wrap(s, ctx.L), lat);

// ── Bancs de neige

function addBanks(ctx: DecorCtx, b: GeometryBatch): void {
  const { spline, L } = ctx;
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const at = (s: number, lat: number, dy: number): THREE.Vector3 => {
    spline.frameAt(wrap(s, L), p, t, r);
    return new THREE.Vector3(p.x + r.x * lat, spline.surfaceY(wrap(s, L), Math.max(-W, Math.min(W, lat))) + dy, p.z + r.z * lat);
  };
  const near = (s: number, a: number, e: number): boolean => s >= a && s <= e;
  const closed = (s: number): boolean =>
    MONISTROL_RAMPS.some((q) => near(s, q.t * L - 5, q.t * L + q.length + 5)) ||
    near(s, STREAM_SHORTCUT.sIn - 16, STREAM_SHORTCUT.sIn + 20) ||
    near(s, STREAM_SHORTCUT.sOut - 20, STREAM_SHORTCUT.sOut + 16) ||
    near(s, 890, MARMITE_LANDING_T * L + 6) ||
    near(s, MONISTROL_ZONES.chateau * L - 34, MONISTROL_ZONES.chateau * L + 34) ||
    near(s, L - 3, L) || s < 4;
  const tall = (s: number, side: number): number => 0.5 + 0.5 * Math.sin(s * 0.23 + side) * Math.cos(s * 0.071 + 1 + side * 2);
  const up = new THREE.Vector3(0, 1, 0);
  const light = new THREE.Color(0xf6faff);
  const shade = new THREE.Color(0xd6e4f3);
  const STEP = 3;
  for (let s = 0; s < L - STEP; s += STEP) {
    const tt = s / L;
    const open = BURLE_OPEN.some(([a, e]) => near(s, a, e));
    const place = inRange(tt, MONISTROL_ZONES.place);
    const town = !place && MONISTROL_ZONES.town.some((z) => inRange(tt, z));
    for (const side of [-1, 1]) {
      if (closed(s) || closed(s + STEP)) continue;
      const h = (u: number): number => (open ? 0.2 + 0.75 * tall(u, side) : town || place ? 0.12 + 0.4 * tall(u, side) : 0.1 + 0.35 * tall(u, side));
      const c = Math.floor(s / STEP) % 2 ? light : shade;
      const foot = W - 1.5;
      b.quad(at(s, side * foot, 0.03), at(s + STEP, side * foot, 0.03), at(s + STEP, side * (W - 0.05), h(s + STEP)), at(s, side * (W - 0.05), h(s)), c, up);
      if (!town) continue;
      // congère contre les façades
      const k = (u: number): number => 0.35 + 1.1 * tall(u + 40, side);
      b.quad(at(s, side * (W + 0.45), 0), at(s + STEP, side * (W + 0.45), 0), at(s + STEP, side * (W + 1.6), k(s + STEP)), at(s, side * (W + 1.6), k(s)), c, up);
      b.quad(at(s, side * (W + 1.6), k(s)), at(s + STEP, side * (W + 1.6), k(s + STEP)), at(s + STEP, side * (W + 3), -0.5), at(s, side * (W + 3), -0.5), shade, up);
    }
  }
}

// ── Jalons, mâts, panneaux de verglas (repères de conduite : jamais retirés)

function addMarkers(ctx: DecorCtx, b: GeometryBatch, socks: THREE.Vector3[]): void {
  for (const [a, e] of BURLE_OPEN)
    for (let s = a + 4; s < e; s += 13)
      for (const side of [-1, 1]) {
        const lat = side * (W - 0.25);
        const f = roadsideFrame(ctx, s, lat, new THREE.Matrix4(), roadY(ctx, s, lat));
        put(b, f, PRIM.box, 0, 0.75, 0, 0.17, 1.5, 0.17, RED);
        put(b, f, PRIM.box, 0, 1.75, 0, 0.17, 0.5, 0.17, YELLOW);
        put(b, f, PRIM.box, 0, 2.25, 0, 0.17, 0.5, 0.17, RED);
      }
  for (const [s, side] of BURLE_SOCKS) {
    const f = spot(ctx, s, side, 1, 0, roadY(ctx, s, side * W));
    put(b, f, PRIM.cyl8, 0, 2, 0, 0.1, 6.4, 0.1, WHITE);
    put(b, f, BALL, 0, 5.25, 0, 0.18, 0.18, 0.18, YELLOW);
    socks.push(new THREE.Vector3(0, 4.8, 0).applyMatrix4(f));
  }
  // Losange jaune au flocon : verglas dans 26 m, de ce côté.
  for (const q of BURLE_ICE) {
    const side = Math.sign(q.lat);
    const f = spot(ctx, q.s - 26, side, 0.9, 1.25, roadY(ctx, q.s - 26, side * W));
    put(b, f, PRIM.box, 0, 1.2, -0.08, 0.14, 4.4, 0.14, DARK);
    put(b, f, PRIM.box, 0, 3.5, 0, 1.9, 1.9, 0.08, DARK, 0, 0, Math.PI / 4);
    put(b, f, PRIM.box, 0, 3.5, 0.03, 1.68, 1.68, 0.08, YELLOW, 0, 0, Math.PI / 4);
    for (let k = 0; k < 3; k++) {
      put(b, f, PRIM.box, 0, 3.5, 0.09, 1.7, 0.17, 0.05, BLUE, 0, 0, Math.PI / 2 + (k * Math.PI) / 3);
      for (const d of [-0.55, 0.55]) {
        const a = Math.PI / 2 + (k * Math.PI) / 3;
        put(b, f, PRIM.box, Math.cos(a) * d, 3.5 + Math.sin(a) * d, 0.1, 0.46, 0.13, 0.05, BLUE, 0, 0, a + Math.PI / 2);
      }
    }
  }
}

// ── Scènes

function addBarn(ctx: DecorCtx, out: GeometryBatch, dry: GeometryBatch): THREE.Matrix4 {
  const { s, side, back } = BURLE_SPOTS.barn;
  const f = spot(ctx, s, side, back);
  // sol posé au plus haut des quatre coins, soubassement jusqu'au plus bas
  const c = new THREE.Vector3();
  let top = -Infinity;
  for (const x of [-7, 0, 7]) for (const z of [-3.5, 3.5]) {
    c.set(x, 0, z).applyMatrix4(f);
    top = Math.max(top, ctx.height(c.x, c.z));
  }
  f.setPosition(f.elements[12], top + 0.1, f.elements[14]);
  put(out, f, PRIM.box, 0, -2.6, 0, 15, 5, 8, PAL.granite);
  put(dry, f, PRIM.box, 0, -0.05, 0.1, 14.4, 0.16, 7.6, 0xd9b765); // litière de paille
  put(dry, f, PRIM.box, 0, 2.3, -3.6, 14.4, 4.6, 0.3, 0xffc877); // fond éclairé par les lampes
  for (const x of [-7.2, 7.2]) put(out, f, PRIM.box, x, 2.3, 0, 0.4, 4.6, 7.6, WOOD);
  for (const x of [-7, -2.4, 2.4, 7]) put(dry, f, PRIM.box, x, 2.3, 3.6, 0.35, 4.6, 0.35, WOOD_DARK);
  put(dry, f, PRIM.box, 0, 4.45, 3.7, 14.8, 0.5, 0.4, WOOD_DARK);
  const roof = f.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, 4.7, 0));
  addGable(out, roof, 9.6, 2.6, 16.2, PAL.tileDark);
  put(dry, f, PRIM.box, 0, 0.55, 3.5, 13.8, 0.16, 0.14, WOOD); // barrière basse
  put(dry, f, PRIM.box, 0, 1.05, 3.5, 13.8, 0.16, 0.14, WOOD);
  const caps = [RED, BLUE, 0x2f9a5c, YELLOW];
  [-5.2, -1.7, 1.8, 5.2].forEach((x, i) => {
    const m = f.clone().multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2 + (i % 2 ? 0.25 : -0.2)).scale(new THREE.Vector3(1.55, 1.55, 1.55)).setPosition(x, 0, 0.4));
    cow(dry, m, i % 3 === 1);
    // bonnet rabattu jusqu'aux cornes, pompon, écharpe
    put(dry, m, PRIM.cyl8, 1.24, 1.68, 0, 0.32, 0.16, 0.32, WHITE);
    put(dry, m, PRIM.cone8, 1.24, 1.96, 0, 0.29, 0.46, 0.29, caps[i]);
    put(dry, m, BALL, 1.24, 2.24, 0, 0.13, 0.13, 0.13, WHITE);
    put(dry, m, PRIM.box, 0.98, 1.24, 0, 0.16, 0.66, 0.76, caps[(i + 1) % 4]);
  });
  for (const x of [-3.5, 3.6]) put(dry, f, PRIM.cyl8, x, 0.6, -2.4, 0.9, 1.2, 0.9, PAL.hay);
  return f.clone().multiply(new THREE.Matrix4().makeTranslation(0, 5.75, 4.6));
}

/** Chasse-neige inventé : cabine ronde, étrave large à bandes, gyrophare (animé à part). */
function addPlough(ctx: DecorCtx, dry: GeometryBatch): { beacon: THREE.Vector3; board: THREE.Matrix4 } {
  const { s, side, back } = BURLE_SPOTS.plough;
  const f = spot(ctx, s, side, back, -(Math.PI + 0.45)).scale(new THREE.Vector3(1.5, 1.5, 1.5));
  f.setPosition(f.elements[12], Math.max(f.elements[13], roadY(ctx, s, side * W) - 0.1), f.elements[14]);
  // avant du véhicule vers +x local, face aux karts qui arrivent
  put(dry, f, PRIM.box, -0.3, 0.95, 0, 5, 0.5, 1.9, DARK);
  put(dry, f, PRIM.box, 1.2, 2.1, 0, 1.8, 1.9, 2, ORANGE);
  put(dry, f, PRIM.box, 1.45, 2.5, 0, 1.6, 0.85, 2.04, 0x9fd3ee);
  put(dry, f, PRIM.box, 1.2, 3.12, 0, 2, 0.16, 2.2, WHITE);
  put(dry, f, PRIM.box, -1.35, 1.95, 0, 2.7, 1.4, 2.1, ORANGE);
  put(dry, f, PRIM.box, -1.35, 2.75, 0, 2.5, 0.3, 1.9, WHITE);
  for (const x of [-1.9, 1.3]) for (const z of [-1, 1]) {
    put(dry, f, PRIM.cyl12, x, 0.62, z, 0.62, 0.45, 0.62, 0x1c1f27, 0, Math.PI / 2);
    put(dry, f, PRIM.cyl8, x, 0.62, z * 1.24, 0.28, 0.06, 0.28, YELLOW, 0, Math.PI / 2);
  }
  for (const z of [-1, 1]) {
    // étrave en V, rayée
    for (let k = 0; k < 4; k++) put(dry, f, PRIM.box, 3.35 - k * 0.24, 0.8, z * (0.35 + k * 0.52), 0.18, 1.35, 0.62, k % 2 ? WHITE : RED, z * 0.42, 0, -0.18);
    put(dry, f, PRIM.cyl8, 2.15, 1.7, z * 0.7, 0.2, 0.1, 0.2, 0xfff2b0, 0, 0, Math.PI / 2);
  }
  // congère poussée devant l'étrave
  for (const [x, z, r] of [[4, -0.9, 0.7], [4.2, 0.2, 0.85], [3.9, 1.1, 0.65]] as const) put(dry, f, BALL, x, 0.25, z, r, r * 0.75, r, WHITE);
  const boardAt = f.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI).setPosition(-1.35, 1.95, -1.07));
  return { beacon: new THREE.Vector3(1.2, 3.35, 0).applyMatrix4(f), board: boardAt };
}

function addSnowman(ctx: DecorCtx, dry: GeometryBatch): void {
  const { s, side, back } = BURLE_SPOTS.snowman;
  const f = spot(ctx, s, side, back, 0.55).scale(new THREE.Vector3(1.25, 1.25, 1.25));
  const body = 0xeaf2fb;
  put(dry, f, SMOOTH_BALL, 0, 0.95, 0, 1.25, 1.15, 1.2, body);
  put(dry, f, SMOOTH_BALL, 0, 2.45, 0, 0.9, 0.82, 0.88, body);
  put(dry, f, SMOOTH_BALL, 0, 3.55, 0, 0.62, 0.6, 0.6, body);
  // écharpe bleu, blanc, rouge : trois tours, un pan qui part dans le vent
  [BLUE, WHITE, RED].forEach((c, k) => {
    put(dry, f, PRIM.cyl12, 0, 3.12 - k * 0.15, 0, 0.66 + k * 0.05, 0.16, 0.66 + k * 0.05, c);
    put(dry, f, PRIM.box, 0.32 + k * 0.17, 2.5, 0.84, 0.17, 1.1, 0.1, c, 0, -0.1);
    put(dry, f, PRIM.box, -1.2, 3.1 - k * 0.17, 0.35, 1.5, 0.17, 0.09, c, 0.3, 0, -0.2);
  });
  put(dry, f, PRIM.cone8, 0, 3.55, 0.85, 0.12, 0.7, 0.12, ORANGE, 0, Math.PI / 2);
  for (const x of [-0.22, 0.22]) put(dry, f, BALL, x, 3.75, 0.52, 0.09, 0.09, 0.07, DARK);
  for (let k = -2; k <= 2; k++) put(dry, f, BALL, k * 0.13, 3.3 + Math.abs(k) * 0.05, 0.56, 0.05, 0.05, 0.05, DARK);
  for (const y of [2.1, 2.5]) put(dry, f, BALL, 0, y, 0.87, 0.09, 0.09, 0.06, DARK);
  // seau en guise de chapeau
  put(dry, f, PRIM.cyl12, 0, 4.25, 0, 0.46, 0.62, 0.46, 0xc23b3b);
  put(dry, f, PRIM.cyl12, 0, 3.98, 0, 0.56, 0.08, 0.56, 0x8f2828);
  put(dry, f, PRIM.box, -1.35, 2.85, 0.1, 1.5, 0.1, 0.1, WOOD_DARK, 0, 0, -0.5);
  put(dry, f, PRIM.box, 1.35, 2.7, 0.1, 1.5, 0.1, 0.1, WOOD_DARK, 0, 0, 0.35);
  // balai
  put(dry, f, PRIM.box, 2, 2.1, 0.2, 0.1, 3.6, 0.1, WOOD);
  put(dry, f, PRIM.cone8, 2, 4.1, 0.2, 0.42, 0.9, 0.42, 0xd9b04c, 0, Math.PI);
}

function addSoup(ctx: DecorCtx, out: GeometryBatch, dry: GeometryBatch): THREE.Matrix4 {
  const { s, side, back } = BURLE_SPOTS.soup;
  const f = spot(ctx, s, side, back, 0.25, roadY(ctx, s) + 0.06);
  put(dry, f, PRIM.box, 0, 0.95, 0, 4.4, 0.12, 1.3, WOOD);
  put(dry, f, PRIM.box, 0, 0.5, 0.6, 4.3, 0.85, 0.06, RED);
  for (const x of [-2.1, 2.1]) put(dry, f, PRIM.box, x, 1.7, -0.5, 0.12, 3.4, 0.12, WOOD_DARK);
  put(out, f, PRIM.box, 0, 3.4, 0.1, 5, 0.12, 2.4, 0x2f7d8c, 0, 0.16);
  put(dry, f, PRIM.cyl12, -0.7, 1.45, 0, 0.62, 0.85, 0.62, 0x3c4450);
  put(dry, f, PRIM.cyl12, -0.7, 1.88, 0, 0.54, 0.05, 0.54, 0xe58a2c);
  for (let k = 0; k < 4; k++) put(dry, f, PRIM.cyl8, 0.4 + k * 0.42, 1.1, 0.15, 0.17, 0.16, 0.17, k % 2 ? WHITE : BLUE);
  return f.clone().multiply(new THREE.Matrix4().makeTranslation(0, 2.95, 1.32));
}

/** Rochers en surplomb et leurs stalactites, au bord de la route des gorges. */
function addIcicles(ctx: DecorCtx, out: GeometryBatch, dry: GeometryBatch): number {
  const rnd = mulberry32(977);
  let n = 0;
  for (const [s, side] of [[566, 1], [590, -1], [676, 1], [700, -1], [724, 1], [746, 1], [822, 1], [838, -1], [856, 1], [872, -1]] as const) {
    const y = roadY(ctx, s, side * W);
    const f = spot(ctx, s, side, 3.4, 0, y);
    put(out, f, BALL, 0, 1.4, -1.6, 3, 5.6, 2.6, PAL.graniteDark, rnd() * 3);
    put(out, f, BALL, -2.4, 0.6, -1.9, 2.4, 4.4, 2.2, PAL.granite, rnd() * 3);
    put(out, f, PRIM.box, -0.3, 5.7, 0.1, 6.4, 1, 3.6, PAL.granite, 0.06, 0.05);
    for (let k = 0; k < 9; k++) {
      const h = 0.9 + rnd() * 2.1;
      put(dry, f, PRIM.cone8, -3.1 + k * 0.72 + rnd() * 0.2, 5.25 - h / 2, 1.5 - (k % 2) * 0.4, 0.16 + h * 0.06, h, 0.16 + h * 0.06, k % 3 ? 0xbfe6f7 : 0xe9f8ff, 0, Math.PI);
      n++;
    }
  }
  return n;
}

// ── Habitants

const COATS = [0xc8443c, 0x2f6fa8, 0x3f8a5a, 0xe0a030, 0x7a4f9a, 0x2f7f86, 0xb8562f, 0x4a5f9a];
const HATS = [0x5b3a2a, 0x3a4456, 0x8a3040, 0x2f5a48];
const SKINS = [0xf0c3a0, 0xb97a55, 0x8d5a3c, 0xe2a988];

/** Un adulte debout (1,75 m avant échelle), face à +z ; `scarf` : pan d'écharpe, qui bat davantage au vent. */
function person(i: number, pose: Pose): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const tail = new GeometryBatch();
  const o = new THREE.Matrix4();
  const coat = COATS[i % COATS.length];
  const scarf = COATS[(i * 3 + 2) % COATS.length];
  const skin = SKINS[i % SKINS.length];
  for (const x of [-0.13, 0.13]) put(b, o, PRIM.box, x, 0.22, 0, 0.18, 0.46, 0.24, DARK);
  put(b, o, PRIM.cyl8, 0, 0.85, 0, 0.32, 0.9, 0.28, coat);
  put(b, o, PRIM.cone8, 0, 1.32, 0, 0.36, 0.3, 0.3, coat);
  put(b, o, PRIM.cyl8, 0, 1.4, 0, 0.23, 0.17, 0.23, scarf);
  put(b, o, BALL, 0, 1.62, 0, 0.2, 0.22, 0.2, skin);
  put(b, o, PRIM.box, 0, 1.57, 0.2, 0.06, 0.06, 0.06, 0xe58a72);
  for (const x of [-0.08, 0.08]) put(b, o, PRIM.box, x, 1.67, 0.18, 0.04, 0.05, 0.04, DARK);
  const hat = HATS[i % HATS.length];
  if (pose === 'chapeau') {
    put(b, o, PRIM.cyl8, 0, 1.8, 0, 0.36, 0.05, 0.36, hat);
    put(b, o, PRIM.cyl8, 0, 1.92, 0, 0.21, 0.24, 0.21, hat);
  } else {
    put(b, o, PRIM.cyl8, 0, 1.78, 0, 0.22, 0.1, 0.22, WHITE);
    put(b, o, PRIM.cone8, 0, 1.95, 0, 0.21, 0.3, 0.21, scarf);
    put(b, o, BALL, 0, 2.12, 0, 0.09, 0.09, 0.09, WHITE);
  }
  const arm = (x: number, y: number, z: number, rx: number, rz: number): void => put(b, o, PRIM.box, x, y, z, 0.15, 0.58, 0.16, coat, 0, rx, rz);
  if (pose === 'soupe') {
    for (const x of [-1, 1]) arm(x * 0.27, 1.1, 0.2, -1.05, x * -0.35);
    put(b, o, PRIM.cyl8, 0, 1.2, 0.46, 0.19, 0.14, 0.19, i % 2 ? WHITE : BLUE);
    put(b, o, PRIM.cyl8, 0, 1.28, 0.46, 0.16, 0.03, 0.16, 0xe58a2c);
  } else {
    arm(0.36, 1.68, 0.02, 0, pose === 'salut' ? -0.35 : 0.32); // main sur le chapeau, ou salut
    arm(-0.36, 1.02, 0.04, -0.2, -0.22);
  }
  put(tail, o, PRIM.box, -0.36, 1.36, -0.12, 0.62, 0.14, 0.05, scarf, 0.3);
  const parts = [b.build(), tail.build()];
  parts.forEach((g, q) => {
    const y = g.getAttribute('position');
    const a = new Float32Array(y.count);
    for (let k = 0; k < a.length; k++) a[k] = q ? 0.16 + 0.5 * Math.max(0, -y.getX(k) - 0.1) : 0.12 * (y.getY(k) / 1.75) ** 2;
    g.setAttribute('aPlie', new THREE.BufferAttribute(a, 1));
  });
  return mergeGeometries(parts, false)!;
}

/** `bend` : poussée du vent sur les silhouettes (x, z du monde, horloge). */
function addPeople(ctx: DecorCtx, bend: THREE.Vector3): THREE.Mesh {
  const parts = PEOPLE.map(([s, side, back, pose], i) => {
    const onPaving = s < 10;
    const y = onPaving ? roadY(ctx, s) + 0.06 : back < 1.3 ? roadY(ctx, s, side * W) + 0.04 : undefined;
    const f = spot(ctx, s, side, back, 0.35 + ((i * 7) % 5) * 0.12, y);
    // en contrebas du muret, on se tient sur la congère : le buste dépasse toujours
    f.setPosition(f.elements[12], Math.max(f.elements[13], roadY(ctx, s, side * W) - 0.25), f.elements[14]);
    f.scale(new THREE.Vector3(1.3, 1.3, 1.3));
    return person(i, pose).applyMatrix4(f);
  });
  const mat = createToonMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPlie = { value: bend };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aPlie;\nuniform vec3 uPlie;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz += uPlie.xy * aPlie * ( 1.0 + 0.3 * sin( uPlie.z * 8.0 + position.x + position.z ) );\ntransformed.y += 0.1 * aPlie * sin( uPlie.z * 2.0 + position.x );');
  };
  mat.customProgramCacheKey = () => 'monistrol-burle-habitants';
  const mesh = new THREE.Mesh(mergeGeometries(parts, false)!, mat);
  for (const g of parts) g.dispose();
  mesh.name = 'monistrol:burle:habitants';
  mesh.castShadow = true;
  return mesh;
}

// ── Panneaux peints

const TW = 1024;
const TH = 512;
/** Cases de la texture [x, y, l, h, texte, fond, encre]. */
const CELLS = {
  burle: [0, 0, 1024, 256, ['BURLE :', 'TENEZ VOTRE ÉCHARPE'], '#1f3f86', '#ffffff'],
  soupe: [0, 256, 512, 128, ['SOUPE CHAUDE'], '#fff4d6', '#a4271f'],
  chasse: [512, 256, 512, 128, ['DÉNEIGE-TOUT'], '#ffffff', '#1f2c52'],
  etable: [0, 384, 1024, 128, ['CORNES AU CHAUD'], '#6b3f22', '#ffe6b0'],
} as const satisfies Record<string, readonly [number, number, number, number, readonly string[], string, string]>;
type Board = keyof typeof CELLS;

function boardTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = TW;
  cv.height = TH;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const [x, y, w, h, lines, paper, ink] of Object.values(CELLS)) {
    g.fillStyle = paper;
    g.fillRect(x, y, w, h);
    g.strokeStyle = ink;
    g.lineWidth = 8;
    g.strokeRect(x + 9, y + 9, w - 18, h - 18);
    g.fillStyle = ink;
    lines.forEach((line, i) => {
      const room = h / lines.length;
      g.font = `900 ${Math.round(room * 0.68)}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
      const k = Math.min(1, (w - 60) / g.measureText(line).width);
      g.save();
      g.translate(x + w / 2, y + room * (i + 0.5) + (lines.length > 1 ? (i ? -8 : 8) : 3));
      g.scale(k, 1);
      g.fillText(line, 0, 0);
      g.restore();
    });
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.userData.text = true;
  return tex;
}

function addBoards(list: ReadonlyArray<readonly [Board, THREE.Matrix4, number]>): THREE.Mesh {
  const pos: number[] = [];
  const uv: number[] = [];
  const v = new THREE.Vector3();
  for (const [id, m, w] of list) {
    const [x, y, cw, ch] = CELLS[id];
    const h = (w * ch) / cw;
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      v.set((a - 0.5) * w, (b - 0.5) * h, 0).applyMatrix4(m);
      pos.push(v.x, v.y, v.z);
      uv.push((x + a * cw) / TW, 1 - (y + ch - b * ch) / TH);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const map = boardTexture();
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial(map ? { map } : { color: 0x1f3f86 }));
  mesh.name = 'monistrol:burle:panneaux';
  return mesh;
}

// ── Assemblage

export interface BurleDecor {
  scenery: THREE.Mesh;
  markers: THREE.Mesh;
  people: THREE.Mesh;
  boards: THREE.Mesh;
  /** Attaches des manches à air ; gyrophare du chasse-neige. */
  socks: THREE.Vector3[];
  beacon: THREE.Vector3;
  icicles: number;
  count: number;
}

export function buildBurleDecor(ctx: DecorCtx, bend: THREE.Vector3): BurleDecor {
  const out = new GeometryBatch(); // dehors : enneigé
  const dry = new GeometryBatch(); // à l'abri, ou couleurs à garder
  const marks = new GeometryBatch();
  const socks: THREE.Vector3[] = [];
  addBanks(ctx, dry);
  addMarkers(ctx, marks, socks);
  const boards: [Board, THREE.Matrix4, number][] = [];
  boards.push(['etable', addBarn(ctx, out, dry), 9]);
  const { beacon, board } = addPlough(ctx, dry);
  boards.push(['chasse', board, 2.4]);
  addSnowman(ctx, dry);
  boards.push(['soupe', addSoup(ctx, out, dry), 3.6]);
  const icicles = addIcicles(ctx, out, dry);
  for (const q of BURLE_SPOTS.signs) {
    const f = spot(ctx, q.s, q.side, 2.9, 1, roadY(ctx, q.s, q.side * W));
    for (const x of [-2.6, 2.6]) put(out, f, PRIM.box, x, 1.2, -0.12, 0.22, 5.6, 0.22, WOOD_DARK);
    put(out, f, PRIM.box, 0, 3.3, -0.06, 6.9, 1.9, 0.1, WOOD);
    boards.push(['burle', f.clone().multiply(new THREE.Matrix4().makeTranslation(0, 3.3, 0.02)), 6.7]);
  }
  const snowy = out.build();
  snowOver(snowy);
  const g = mergeGeometries([snowy, dry.build()], false)!;
  const solid = ctx.track.materials.structure;
  const scenery = new THREE.Mesh(g, solid);
  scenery.name = 'monistrol:burle:decor';
  scenery.castShadow = true;
  scenery.receiveShadow = true;
  const markers = new THREE.Mesh(marks.build(), solid);
  markers.name = 'monistrol:burle:jalons';
  markers.castShadow = true;
  return { scenery, markers, people: addPeople(ctx, bend), boards: addBoards(boards), socks, beacon, icicles, count: PEOPLE.length };
}
