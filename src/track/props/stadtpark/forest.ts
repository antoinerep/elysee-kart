/**
 * Stadtpark : l'Otto-Wels-Straße sous les arbres. Au nord, terre-plein couvert de feuilles puis rue simple bordée de voitures ;
 * au sud, virage en S sous les chênes, clous au milieu, chemin rougeâtre, barrières vertes basses, passage piéton à portique.
 */
import { box, cars, crossingSign, hedgeRow, lampsAlong, sign, tubeRail, zebra } from './frontage';
import { thicket } from './horizon';
import { ALLEY, AXIS_END, park } from './layout';
import { V, type Site } from './site';

const RUST = [0xb5722f, 0xc07a36, 0xa86a2e, 0xb98242] as const;
const OAKS = [0x6f8a3c, 0x7f8f3c, 0xa8963a, 0x5f7d35, 0xc09a38] as const;

export function buildForest(t: Site): void {
  north(t);
  south(t);
}

/** Tapis de feuilles contre la bordure, en plaques qui se chevauchent. */
function litter(t: Site, s0: number, s1: number, side: 1 | -1, lat = 9.2): void {
  t.strip(s0, s1, side * 7.9, side * (lat + 3.4), 0.07, 0x9a7440, 'rough', t.mass, 6);
  for (let s = s0; s < s1; s += 2.2) {
    const p = t.on(s, side * (lat + t.rand() * 1.8));
    if (t.free(p.x, p.z, 8.7, 5.6)) t.disc(p.x, p.z, 1 + t.rand(), 0.7 + t.rand() * 0.7, 0.085 + (Math.round(s) % 5) * 0.004, t.pick(RUST), 'rough', 6);
  }
}

/** Grands chênes au ras de la rue. */
function oaks(t: Site, s0: number, s1: number, lat: number, step: number): void {
  for (let s = s0; s < s1; s += step) {
    const p = t.on(s + t.rand() * 3, lat + (t.rand() - 0.5));
    if (t.free(p.x, p.z, 10.4, 7)) t.trees.push({ x: p.x, z: p.z, s: 1.15 + t.rand() * 0.2, sy: 1.25 + t.rand() * 0.15, yaw: s, color: t.pick(OAKS) });
  }
}

function north(t: Site): void {
  const a = t.sAt([415, -214]);
  const b = t.sAt([446, -40]);
  const split = a + 72; // fin du terre-plein
  // gauche : terre-plein de feuilles, seconde chaussée, pelouse et conifères ; puis tapis roux et voitures grises
  t.strip(a, split, -7.9, -11.6, 0.14, 0xa9743a, 'rough', t.mass, 6);
  t.strip(a, split + 6, -11.6, -18, 0.03, 0x676a6e, 'rough', t.mass, 6);
  t.strip(a, split, -18, -25, 0.05, 0x7f8f48, 'rough', t.mass, 6);
  for (let s = a; s < split; s += 8) t.strip(s, s + 3.6, -14.9, -14.7, 0.05, 0xe8e6de, 'none', t.paint, 4);
  for (let s = a + 5; s < split; s += 14) {
    const p = t.on(s, -9.9);
    t.trees.push({ x: p.x, z: p.z, s: 0.95, sy: 1.05, yaw: s, color: t.pick(OAKS) });
  }
  litter(t, split, b - 26, -1);
  oaks(t, split + 6, b - 24, -12.2, 15);
  cars(t, split + 8, split + 66, -9.3, { step: 6, skip: (k) => k === 4 });
  // droite : talus roux et arbustes vert-jaune, camping-car blanc
  litter(t, a, b - 26, 1);
  thicket(t, a + 4, a + 66, 1, 12.4);
  for (let s = a + 4; s < a + 66; s += 2.6) {
    const p = t.on(s, 11 + t.rand());
    if (t.free(p.x, p.z, 9.9, 7)) t.bush(p.x, 0.8, p.z, 1.2, 1 + t.rand() * 0.5, 1.2, t.pick([0xa8b83a, 0x9aa83a, 0xb8b848]), 0);
  }
  oaks(t, a + 70, b - 24, 12.3, 14);
  box(t, split + 14, 9.7, 0xf1f1ee, { l: 7, h: 2.6, w: 2.2 });
  cars(t, split + 58, b - 40, 9.3, { step: 6.2, skip: (k) => k % 4 === 3 });
  // passage piéton et panneaux bleus
  zebra(t, split + 38);
  for (const l of [-9, 9]) crossingSign(t, split + 36.5, l);
  lampsAlong(t, a + 12, b - 30, -8.9, 40);
  // coin de l'allée : fourré roussi, barrière basse, borne rouge
  const [x, z] = park(AXIS_END - 6, ALLEY + 10.4);
  if (t.free(x, z, 8.6)) t.box(x, 0.6, z, 0.6, 1.1, 0.5, 0.5, 0xb8322c);
}

function south(t: Site): void {
  const m = t.mass;
  const a = t.sAt([404.4, 60]);
  const end = t.sAt([460, 265]);
  // clous et tirets au milieu : la ligne peinte s'arrête ici
  for (let s = a; s < end - 28; s += 2.1) t.strip(s, s + 1.2, -0.13, 0.13, 0.045, 0xcfcac0, 'none', t.paint, 2);
  // gauche : feuilles, barrière verte, herbe, chemin rougeâtre, conifères sombres
  t.strip(a, end, -7.9, -10, 0.07, 0x9a7440, 'rough', m, 6);
  t.strip(a, end, -10, -12.6, 0.06, 0x7f9a48, 'rough', m, 6);
  t.strip(a, end, -12.6, -15.4, 0.075, 0x9a6f5e, 'rough', m, 6);
  tubeRail(t, a, end - 46, -10.2, [0.42], 0x4a6a48, 3.2);
  for (let s = a + 6; s < a + 110; s += 7) {
    const p = t.on(s, -18.5 - t.rand() * 2.5);
    if (t.toTrack(p.x, p.z) < 16) continue;
    // conifère : trois jupes sombres
    for (const [y, r, h] of [[1.2, 3, 4.6], [4.2, 2.3, 4.2], [7.2, 1.5, 4]] as const) m.tube(V(p.x, y, p.z), V(p.x, y + h, p.z), r, y > 4 ? 0x2f4630 : 0x283c2a, 6, 0.05);
  }
  oaks(t, a + 5, end, -11.4, 17);
  cars(t, a + 8, end - 40, -9.2, { step: 6.4, skip: (k) => k % 4 === 1 });
  // droite : feuilles, voitures, fourré ; barrière et haie près du passage
  litter(t, a, end - 40, 1);
  thicket(t, a, end - 70, 1, 13);
  oaks(t, a + 10, end, 12.2, 16);
  cars(t, a + 4, end - 74, 9.3, { step: 6.4, skip: (k) => k % 5 === 3 });
  const z = end - 26;
  zebra(t, z, 4);
  crossingSign(t, z - 1.4, -9);
  crossingSign(t, z - 1.4, 9, 2.4);
  tubeRail(t, z + 6, end + 16, 8.8, [0.42], 0x4a6a48, 3);
  tubeRail(t, z - 30, z - 4, 8.8, [0.42], 0x4a6a48, 3);
  hedgeRow(t, z + 4, end + 12, 14.5, 1.3);
  // portique courbe au-dessus de la chaussée
  const yaw = t.yawAt(z);
  const q = (l: number, y: number): ReturnType<typeof V> => t.on(z - 1.4, l).setY(y);
  const arc: readonly (readonly [number, number])[] = [[8.9, 0], [8.9, 5.2], [8.2, 6.6], [6.4, 7.3], [1.2, 7.4]];
  for (let i = 0; i + 1 < arc.length; i++) m.tube(q(...arc[i]), q(...arc[i + 1]), 0.11, 0x59695a, 5);
  const c = q(0.6, 6.8);
  sign(t, c.x, c.y, c.z, yaw);
  // poubelle sombre à couvercle bleu
  const bin = t.on(z + 4.5, 10.6);
  t.box(bin.x, 0.6, bin.z, 1, 1.15, 0.8, yaw + 0.3, 0x3a3d3f);
  t.box(bin.x, 1.24, bin.z, 1.1, 0.14, 0.9, yaw + 0.3, 0x2f63b8);
}
