/**
 * Londres — monuments en primitives composées, lisibles de loin par leur silhouette
 * (docs/research-cities-3.md §B3). Tout est ajouté à un `PropKit` (décor statique fusionné).
 *
 * Repère local de chaque fonction : base à y = 0 du repère `m` (placeY), +z = façade (sauf mention).
 * Échelle : monuments compressés (≈ ×0,6–0,7) mais plus hauts que le bâti ordinaire (12–20 m).
 */
import * as THREE from 'three';
import { LON, PropKit } from './kit';

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const P = (m: THREE.Matrix4, x: number, y: number, z: number, out = new THREE.Vector3()): THREE.Vector3 => out.set(x, y, z).applyMatrix4(m);

/**
 * Surface de révolution (axe y du repère `m`) : profil [rayon, y] de bas en haut, `sides` pans.
 * `color(i, j)` : couleur du pan i (autour) de l'anneau j (bas → haut).
 */
export function lathe(k: PropKit, m: THREE.Matrix4, profile: ReadonlyArray<readonly [number, number]>, sides: number, color: (i: number, j: number) => number, twist = 0): void {
  const pt = (r: number, y: number, a: number): THREE.Vector3 => P(m, Math.cos(a) * r, y, Math.sin(a) * r);
  for (let j = 0; j < profile.length - 1; j++) {
    const [r0, y0] = profile[j];
    const [r1, y1] = profile[j + 1];
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2 + j * twist;
      const a1 = ((i + 1) / sides) * Math.PI * 2 + j * twist;
      const b0 = a0 + twist;
      const b1 = a1 + twist;
      const am = (a0 + a1) / 2;
      const facing = new THREE.Vector3(Math.cos(am) * (y1 - y0), r0 - r1, Math.sin(am) * (y1 - y0)).transformDirection(m);
      const c = new THREE.Color(color(i, j));
      if (r1 < 1e-3) {
        k.batch.tri(pt(r0, y0, a0), pt(r0, y0, a1), pt(0, y1, 0), c, facing);
        continue;
      }
      k.quad(pt(r0, y0, a0), pt(r0, y0, a1), pt(r1, y1, b1), pt(r1, y1, b0), c, facing);
    }
  }
}

/** Cadran d'horloge (disque blanc, cerclage doré, aiguilles), tourné vers +z local de `m` au point (x, y, z). */
function clockFace(k: PropKit, m: THREE.Matrix4, x: number, y: number, z: number, r: number, ry: number): void {
  const f = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z).premultiply(m);
  k.prim('cyl8', 0, 0, 0.15, r, 0.3, r, 0xf7f1dc, 0, f, Math.PI / 2);
  k.prim('torus', 0, 0, 0.32, r, r, r * 1.6, LON.gold, 0, f);
  k.prim('box', 0, r * 0.32, 0.36, 0.22, r * 0.66, 0.06, LON.black, 0, f); // aiguille des minutes (≈ midi)
  k.prim('box', r * 0.2, -r * 0.08, 0.38, 0.26, r * 0.48, 0.06, LON.black, 0, f, 0, -2.1); // heures (≈ 4 h)
  k.prim('box', 0, 0, 0.4, 0.5, 0.5, 0.08, LON.gold, 0, f);
}

/**
 * Elizabeth Tower (« Big Ben ») : fût carré en pierre dorée à contreforts, étage des 4 cadrans,
 * beffroi ajouré, flèche pyramidale vert-de-gris à clochetons, croix dorée. Hauteur ≈ 76 m.
 */
export function elizabethTower(k: PropKit, m: THREE.Matrix4): void {
  const S = LON.goldStone;
  const SS = LON.goldStoneShade;
  const w = 9;
  k.box(0, 0, 0, w + 1.6, 2, w + 1.6, SS, 0, m);
  k.box(0, 0, 0, w, 40, w, S, 0, m);
  // contreforts d'angle et nervures verticales (néogothique)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) k.box((sx * w) / 2, 0, (sz * w) / 2, 1.3, 41, 1.3, SS, 0, m);
  }
  for (let i = 0; i < 4; i++) {
    const ry = (i * Math.PI) / 2;
    const f = new THREE.Matrix4().makeRotationY(ry).premultiply(m);
    for (const x of [-2.2, 0, 2.2]) k.box(x, 3, w / 2 + 0.05, 0.9, 35, 0.2, i % 2 === 0 ? SS : 0xc6a96f, 0, f);
    for (let y = 6; y < 38; y += 4.2) k.box(0, y, w / 2 + 0.16, 6.2, 0.35, 0.12, SS, 0, f); // bandeaux
    for (const x of [-1.1, 1.1]) for (let y = 7; y < 37; y += 4.2) k.box(x, y, w / 2 + 0.17, 0.8, 2.4, 0.1, LON.window, 0, f);
  }
  // étage des cadrans (plus large) + cadrans sur les 4 faces
  const cw = 11.4;
  k.box(0, 40, 0, cw, 11, cw, S, 0, m);
  k.box(0, 40, 0, cw + 0.6, 0.8, cw + 0.6, SS, 0, m);
  k.box(0, 50.2, 0, cw + 0.8, 0.8, cw + 0.8, SS, 0, m);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box((sx * cw) / 2, 40, (sz * cw) / 2, 1.2, 12.5, 1.2, SS, 0, m);
  for (let i = 0; i < 4; i++) {
    const ry = (i * Math.PI) / 2;
    const dir = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
    clockFace(k, m, dir.x * (cw / 2), 45.6, dir.z * (cw / 2), 4.1, ry);
  }
  // beffroi ajouré (baies sombres) + galerie
  k.box(0, 51, 0, 9.6, 6, 9.6, S, 0, m);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Matrix4().makeRotationY((i * Math.PI) / 2).premultiply(m);
    for (const x of [-2.6, 0, 2.6]) {
      k.box(x, 52, 4.82, 1.7, 3.6, 0.1, LON.window, 0, f);
      k.prim('cone4', x, 56.1, 4.85, 1.2, 1.0, 0.15, LON.window, Math.PI / 4, f);
    }
  }
  k.box(0, 57, 0, 10.6, 0.7, 10.6, SS, 0, m);
  // flèche pyramidale (ardoise vert-de-gris), lucarnes, clochetons d'angle
  k.prim('cone4', 0, 57.7 + 8, 0, 7.4, 16, 7.4, LON.spire, Math.PI / 4, m);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Matrix4().makeRotationY((i * Math.PI) / 2).premultiply(m);
    k.box(0, 59, 3.4, 1.6, 2.2, 1.4, SS, 0, f);
    k.gable(f, 0, 61.2, 3.4, 1.8, 1.4, 1.6, LON.spire);
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      k.cyl(sx * 4.9, 57.7, sz * 4.9, 0.55, 2.4, S, m, 6);
      k.cone(sx * 4.9, 60.1, sz * 4.9, 0.6, 3.4, LON.gold, m);
    }
  }
  k.box(0, 73.4, 0, 1.6, 1.8, 1.6, LON.gold, 0, m); // lanterne
  k.cone(0, 75.2, 0, 0.6, 2.6, LON.gold, m);
  k.box(0, 77.4, 0, 0.18, 1.6, 0.18, LON.gold, 0, m);
  k.box(0, 78.3, 0, 0.9, 0.16, 0.16, LON.gold, 0, m);
}

/**
 * Palais de Westminster : long corps néogothique couleur sable (x ∈ [−w/2, w/2], z ∈ [−d/2, d/2]),
 * rangées de baies verticales, toit d'ardoise, forêt de pinacles, tour centrale à flèche et
 * Victoria Tower (tour carrée massive) au sud (+z local).
 */
export function parliament(k: PropKit, m: THREE.Matrix4, w: number, d: number): void {
  const S = LON.goldStone;
  const SS = LON.goldStoneShade;
  const h = 17;
  k.box(0, 0, 0, w, h, d, S, 0, m);
  k.box(0, h, 0, w + 0.6, 0.8, d + 0.6, SS, 0, m);
  k.gable(m, 0, h + 0.8, 0, w - 6, 7, d - 4, LON.slate);
  // baies verticales et contreforts sur les deux longues façades (±x) et les pignons
  for (const sx of [-1, 1]) {
    for (let z = -d / 2 + 3; z <= d / 2 - 3; z += 4) {
      k.box(sx * (w / 2 + 0.05), 2, z, 0.12, h - 4, 1.6, LON.window, 0, m);
      k.box(sx * (w / 2 + 0.3), 0, z + 2, 0.7, h + 1.6, 0.8, SS, 0, m);
      k.cone(sx * (w / 2 + 0.3), h + 1.6, z + 2, 0.45, 2.6, SS, m, true);
    }
    for (const y of [5.5, 11]) k.box(sx * (w / 2 + 0.12), y, 0, 0.12, 0.5, d - 2, SS, 0, m);
  }
  for (const sz of [-1, 1]) {
    for (let x = -w / 2 + 3; x <= w / 2 - 3; x += 4) k.box(x, 2, sz * (d / 2 + 0.05), 1.6, h - 4, 0.12, LON.window, 0, m);
  }
  // pavillons d'angle à tourelles
  for (const sx of [-1, 1]) {
    for (const z of [-d / 2 + 4, -d / 6, d / 6]) {
      k.box(sx * (w / 2 - 3), 0, z, 7, h + 6, 7, S, 0, m);
      k.prim('cone4', sx * (w / 2 - 3), h + 6 + 3, z, 4.6, 6, 4.6, LON.slate, Math.PI / 4, m);
      for (const dz of [-3.2, 3.2]) {
        k.cyl(sx * (w / 2 + 0.2), h, z + dz, 0.6, 8, S, m, 6);
        k.cone(sx * (w / 2 + 0.2), h + 8, z + dz, 0.65, 3, LON.gold, m);
      }
    }
  }
  // tour centrale (octogonale, flèche)
  k.cyl(0, h, -d / 10, 5.5, 15, S, m, 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    k.cone(Math.cos(a) * 5.6, h + 15, -d / 10 + Math.sin(a) * 5.6, 0.5, 4, SS, m);
  }
  k.cone(0, h + 15, -d / 10, 5.2, 20, LON.spire, m);
  k.cone(0, h + 35, -d / 10, 0.3, 2, LON.gold, m);
  // Victoria Tower (extrémité sud, +z) : carrée, très haute, tourelles d'angle et mât
  const vz = d / 2 - 9;
  k.box(0, 0, vz, 18, 52, 18, S, 0, m);
  for (let y = 8; y < 50; y += 7) {
    for (const sx of [-1, 1]) k.box(sx * 9.06, y, vz, 0.12, 4, 8, LON.window, 0, m);
    k.box(0, y, vz + 9.06, 8, 4, 0.12, LON.window, 0, m);
    k.box(0, y, vz - 9.06, 8, 4, 0.12, LON.window, 0, m);
  }
  k.box(0, 52, vz, 19, 1, 19, SS, 0, m);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      k.cyl(sx * 8.6, 0, vz + sz * 8.6, 1.4, 57, S, m, 8);
      k.cone(sx * 8.6, 57, vz + sz * 8.6, 1.5, 4.5, LON.slate, m);
      k.cone(sx * 8.6, 61.5, vz + sz * 8.6, 0.25, 1.4, LON.gold, m);
    }
  }
  k.prim('cone4', 0, 53 + 2, vz, 10, 4, 10, LON.slate, Math.PI / 4, m);
  k.cyl(0, 57, vz, 0.18, 9, 0xdddddd, m, 6); // mât (sans drapeau)
}

/**
 * London Eye — roue (maillage séparé, animé) : plan XY local, moyeu à l'origine. Double jante blanche,
 * rayons-câbles, 32 capsules ovales vitrées.
 */
export function londonEyeWheel(k: PropKit, radius: number): void {
  const N = 32;
  const rimZ = 1.3;
  const W = 0xf4f5f2;
  for (const z of [-rimZ, rimZ]) {
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2;
      const a1 = ((i + 1) / N) * Math.PI * 2;
      _a.set(Math.cos(a0) * radius, Math.sin(a0) * radius, z);
      _b.set(Math.cos(a1) * radius, Math.sin(a1) * radius, z);
      k.beam(_a.clone(), _b.clone(), 0.55, W);
      // rayons (câbles fins), alternés d'une jante à l'autre
      if (i % 2 === (z > 0 ? 0 : 1)) k.beam(new THREE.Vector3(0, 0, z * 0.6), _a.clone(), 0.12, 0xd7dbe0);
    }
  }
  // treillis entre les deux jantes (un sur deux)
  for (let i = 0; i < N; i += 2) {
    const a = (i / N) * Math.PI * 2;
    k.beam(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, -rimZ), new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, rimZ), 0.3, W);
  }
  // moyeu
  k.prim('cyl8', 0, 0, 0, 1.6, 3.4, 1.6, 0xc9ced3, 0, undefined, Math.PI / 2);
  // capsules (ovoïdes allongés selon l'axe, à l'extérieur de la jante)
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + Math.PI / N;
    const r = radius + 1.5;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    k.prim('cyl8', x, y, 0, 1.15, 3.6, 1.15, 0xdfe9ef, 0, undefined, Math.PI / 2);
    k.prim('box', x, y, 0, 0.5, 3.8, 0.5, 0xcfdde6, 0, undefined, Math.PI / 2);
  }
}

/** London Eye — support fixe (dans le décor statique) : chevalet en A incliné côté terre (+x local), haubans. */
export function londonEyeSupport(k: PropKit, m: THREE.Matrix4, hubY: number): void {
  const W = 0xeef0ec;
  const hub = P(m, 1.5, hubY, 0);
  for (const z of [-11, 11]) k.beam(P(m, 20, 0, z), hub, 1.3, W, true);
  k.beam(P(m, 20, 0, -11), P(m, 20, 0, 11), 0.8, W);
  for (const z of [-4, 4]) k.beam(P(m, 34, 0, z), P(m, 2.5, hubY + 0.5, z * 0.2), 0.25, 0xcfd3d6); // haubans
  for (const z of [-11, 11, -4, 4]) k.box(z === -4 || z === 4 ? 34 : 20, -0.3, z, 3, 0.8, 3, 0x9a9690, 0, m);
  // embarcadère (quai) sous la roue
  k.box(-2, -0.2, 0, 8, 0.6, 26, 0xb5b1a8, 0, m);
}

/**
 * Tour de Tower Bridge (repère : x = travers de la route, z = le long ; base y = 0 au pied de la pile).
 * Deux jambes de part et d'autre de la chaussée (demi-largeur `gap`), arche gothique, corps à fenêtres,
 * 4 tourelles d'angle à flèches, toit pyramidal, mâts dorés. `deckY` = niveau de la chaussée.
 */
export function towerBridgeTower(k: PropKit, m: THREE.Matrix4, gap: number, depth: number, deckY: number, base: number): void {
  const S = LON.bridgeStone;
  const SS = LON.bridgeStoneShade;
  const legW = 6;
  const outer = gap + legW;
  const archY = deckY + 17;
  // pile en granit dans l'eau
  k.box(0, base, 0, 2 * outer + 4, deckY - base, depth + 6, LON.granite, 0, m);
  k.prim('cone4', 0, deckY - 1.5, depth / 2 + 3, outer + 2, 3, 3, LON.granite, Math.PI / 4, m); // avant-bec
  // jambes
  for (const sx of [-1, 1]) {
    const x = sx * (gap + legW / 2);
    k.box(x, deckY, 0, legW, archY - deckY + 2, depth, S, 0, m);
    for (const y of [deckY + 4, deckY + 9]) {
      k.box(x, y, depth / 2 + 0.05, 2, 3, 0.1, LON.window, 0, m);
      k.box(x, y, -depth / 2 - 0.05, 2, 3, 0.1, LON.window, 0, m);
    }
  }
  // arche (tympans en ogive) et corps
  const c = new THREE.Color(SS);
  for (const z of [-depth / 2 - 0.02, depth / 2 + 0.02]) {
    const n = new THREE.Vector3(0, 0, Math.sign(z)).transformDirection(m);
    for (const sx of [-1, 1]) {
      k.batch.tri(P(m, sx * gap, archY - 4, z), P(m, sx * gap, archY + 2, z), P(m, 0, archY + 2, z), c, n);
    }
  }
  const bodyTop = archY + 27;
  k.box(0, archY + 2, 0, 2 * outer, bodyTop - archY - 2, depth, S, 0, m);
  for (let y = archY + 5; y < bodyTop - 2; y += 5) {
    for (const x of [-8, -3, 3, 8]) {
      k.box(x, y, depth / 2 + 0.05, 1.8, 3, 0.1, LON.window, 0, m);
      k.box(x, y, -depth / 2 - 0.05, 1.8, 3, 0.1, LON.window, 0, m);
      k.cone(x, y + 3, depth / 2 + 0.1, 0.9, 0.9, SS, m, true, Math.PI / 4);
    }
  }
  k.box(0, bodyTop, 0, 2 * outer + 0.8, 1, depth + 0.8, SS, 0, m);
  k.box(0, bodyTop + 1, 0, 2 * outer - 6, 5, depth - 1, S, 0, m);
  k.prim('cone4', 0, bodyTop + 6 + 6, 0, (outer - 3) * 1.2, 12, (depth / 2) * 1.35, LON.slate, Math.PI / 4, m);
  k.cyl(0, bodyTop + 18, 0, 0.2, 4, LON.gold, m, 6);
  // tourelles d'angle (octogonales) à flèches
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * (outer - 1.2);
      const z = sz * (depth / 2 - 0.8);
      k.cyl(x, deckY, z, 2.1, bodyTop + 4 - deckY, S, m, 8);
      k.cyl(x, bodyTop + 4, z, 2.3, 0.6, SS, m, 8);
      k.cone(x, bodyTop + 4.6, z, 2.3, 8, LON.slate, m);
      k.cyl(x, bodyTop + 12.6, z, 0.15, 2.4, LON.gold, m, 6);
    }
  }
}

/**
 * Passerelles hautes de Tower Bridge entre les deux tours (repère du pont : x = travers, z = le long,
 * centrées en z = 0, longueur `len`), poutres-treillis bleues et blanches.
 */
export function towerBridgeWalkways(k: PropKit, m: THREE.Matrix4, len: number, y: number): void {
  for (const sx of [-1, 1]) {
    const x = sx * 6;
    k.box(x, y, 0, 3.4, 0.6, len, LON.bridgeBlueDark, 0, m);
    k.box(x, y + 4.4, 0, 3.4, 0.6, len, LON.bridgeBlueDark, 0, m);
    k.box(x, y + 0.6, 0, 3, 3.8, len, 0xe9eef2, 0, m);
    for (const fx of [-1.75, 1.75]) {
      for (let i = 0; i < 8; i++) {
        const z0 = -len / 2 + (i * len) / 8;
        const z1 = z0 + len / 8;
        k.beam(P(m, x + fx, y + 0.6, z0), P(m, x + fx, y + 4.4, z1), 0.35, LON.bridgeBlue);
        k.beam(P(m, x + fx, y + 4.4, z0), P(m, x + fx, y + 0.6, z1), 0.35, LON.bridgeBlue);
      }
    }
  }
}

/**
 * Chaînes de suspension de Tower Bridge (travées latérales) : de la tour (z = 0, hauteur yTop) vers la
 * culée (z = len, hauteur yLow), courbe en chaînette + suspentes jusqu'au tablier (deckY). Bleu clair.
 */
export function suspensionChain(k: PropKit, m: THREE.Matrix4, x: number, len: number, yTop: number, yLow: number, deckY: number): void {
  const n = 10;
  let prev = P(m, x, yTop, 0);
  for (let i = 1; i <= n; i++) {
    const f = i / n;
    // chaînette : descente rapide puis remontée douce vers la culée
    const y = yTop + (yLow - yTop) * f - Math.sin(f * Math.PI) * 6;
    const cur = P(m, x, y, f * len);
    k.beam(prev, cur, 1.1, LON.bridgeBlue);
    if (i < n) k.beam(cur.clone(), P(m, x, deckY + 1, f * len), 0.25, LON.bridgeBlueDark);
    prev = cur;
  }
}

/** St Paul : nef en croix, façade à 2 niveaux de colonnes + fronton, 2 clochers baroques, tambour à
 * péristyle, grand dôme gris-vert, lanterne et boule dorée. Façade +z local. */
export function stPaul(k: PropKit, m: THREE.Matrix4): void {
  const S = LON.portland;
  const SS = LON.portlandShade;
  // nef (le long de z) et transept (le long de x)
  k.box(0, 0, -6, 24, 22, 76, S, 0, m);
  k.box(0, 0, -14, 62, 22, 24, S, 0, m);
  k.box(0, 22, -6, 24.6, 1, 76.6, SS, 0, m);
  k.box(0, 22, -14, 62.6, 1, 24.6, SS, 0, m);
  for (const sx of [-1, 1]) {
    for (let z = -40; z < 30; z += 6) if (Math.abs(z + 14) > 13) k.box(sx * 12.05, 5, z, 0.12, 5, 2.4, LON.window, 0, m);
    for (let z = -40; z < 30; z += 6) if (Math.abs(z + 14) > 13) k.box(sx * 12.05, 13, z, 0.12, 4, 2, LON.window, 0, m);
  }
  for (const sx of [-1, 1]) k.cyl(sx * 31, 0, -14, 10, 20, S, m, 8); // absides du transept
  // façade : perron, colonnade basse (12) et haute (8), frontons
  const fz = 32;
  k.box(0, 0, fz + 3, 34, 1.5, 6, SS, 0, m);
  for (let i = 0; i < 12; i++) k.cyl(-11 + i * 2, 1.5, fz + 4.4, 0.6, 9, S, m, 8);
  k.box(0, 10.5, fz + 3, 26, 1.6, 4, SS, 0, m);
  for (let i = 0; i < 8; i++) k.cyl(-7 + i * 2, 12.1, fz + 4, 0.5, 7.5, S, m, 8);
  k.box(0, 19.6, fz + 2.6, 18, 1.4, 3.6, SS, 0, m);
  k.gable(m, 0, 21, fz + 2.6, 18, 4.5, 3.6, S);
  // 2 clochers baroques
  for (const sx of [-1, 1]) {
    const x = sx * 13.5;
    k.box(x, 0, fz - 1, 9, 26, 9, S, 0, m);
    k.cyl(x, 26, fz - 1, 3.6, 7, S, m, 8);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      k.cyl(x + Math.cos(a) * 4, 26, fz - 1 + Math.sin(a) * 4, 0.35, 7, SS, m, 6);
    }
    k.cyl(x, 33, fz - 1, 4.3, 0.8, SS, m, 8);
    k.dome(x, 33.8, fz - 1, 2.8, 3.6, LON.lead, m);
    k.cyl(x, 37.4, fz - 1, 0.9, 2.2, S, m, 6);
    k.cone(x, 39.6, fz - 1, 0.9, 3.2, LON.gold, m);
    k.prim('cyl8', x, 18, fz + 3.6, 1.6, 0.2, 1.6, 0xf4efdc, 0, m, Math.PI / 2); // horloge du clocher
  }
  // dôme : tambour à péristyle, attique, dôme, lanterne, boule et croix dorées
  const dz = -14;
  k.cyl(0, 23, dz, 15, 2, SS, m, 8);
  k.cyl(0, 25, dz, 12.6, 9, S, m, 8);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    k.cyl(Math.cos(a) * 14.2, 25, dz + Math.sin(a) * 14.2, 0.45, 8.4, S, m, 6);
  }
  k.cyl(0, 33.4, dz, 14.8, 1.4, SS, m, 8);
  k.cyl(0, 34.8, dz, 12, 5, S, m, 8);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    k.box(Math.cos(a) * 12.05, 35.8, dz + Math.sin(a) * 12.05, 1.2, 2.4, 1.2, LON.window, -a, m);
  }
  k.dome(0, 39.8, dz, 13, 15, LON.lead, m);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    // nervures du dôme
    for (let j = 0; j < 3; j++) {
      const t0 = (j / 3) * (Math.PI / 2) * 0.92;
      const t1 = ((j + 1) / 3) * (Math.PI / 2) * 0.92;
      k.beam(P(m, Math.cos(a) * 13.1 * Math.cos(t0), 39.8 + 15.1 * Math.sin(t0), dz + Math.sin(a) * 13.1 * Math.cos(t0), _a), P(m, Math.cos(a) * 13.1 * Math.cos(t1), 39.8 + 15.1 * Math.sin(t1), dz + Math.sin(a) * 13.1 * Math.cos(t1), _b), 0.35, LON.leadDark);
    }
  }
  k.cyl(0, 54.4, dz, 2.4, 5.5, S, m, 8);
  k.cone(0, 59.9, dz, 2.4, 3.4, LON.lead, m);
  k.prim('dome', 0, 63.9, dz, 0.9, 0.9, 0.9, LON.gold, 0, m);
  k.prim('dome', 0, 63.9, dz, 0.9, 0.9, 0.9, LON.gold, 0, m, Math.PI);
  k.box(0, 64.6, dz, 0.25, 2.6, 0.25, LON.gold, 0, m);
  k.box(0, 66.2, dz, 1.3, 0.25, 0.25, LON.gold, 0, m);
}

/** The Shard : pyramide de verre élancée à facettes décalées et sommet « fendu ». Hauteur ≈ 112 m. */
export function shard(k: PropKit, m: THREE.Matrix4): void {
  const H = 100;
  k.box(0, 0, 0, 30, 4, 30, LON.concrete, 0, m);
  k.prim('cone4', 0, H / 2, 0, 22, H, 22, LON.glass, Math.PI / 4, m);
  // voiles décalées (facettes plus sombres/claires qui dépassent les unes des autres)
  const sails: Array<[number, number, number, number]> = [
    [1.4, 1.4, 0.07, LON.glassDark],
    [-1.6, 0.8, -0.09, 0xb7cfdb],
    [0.6, -1.8, 0.12, 0x86a7b9],
  ];
  for (const [ox, oz, rot, col] of sails) k.prim('cone4', ox, (H + 8) / 2, oz, 19, H + 8, 19, col, Math.PI / 4 + rot, m);
  // sommet fendu : éclats de verre qui dépassent
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const x = Math.cos(a) * 1.6;
    const z = Math.sin(a) * 1.6;
    k.prim('box', x, H + 4 + (i % 2) * 2, z, 2.6, 12 + (i % 2) * 4, 0.3, i % 2 ? 0xc8dde8 : LON.glass, -a + Math.PI / 2, m, 0.12 * Math.cos(a), -0.12 * Math.sin(a));
  }
}

/** The Gherkin (30 St Mary Axe) : ovoïde vitré à losanges en spirale, dôme sombre. Hauteur ≈ 62 m. */
export function gherkin(k: PropKit, m: THREE.Matrix4): void {
  const H = 62;
  const R = 13.5;
  const prof: Array<[number, number]> = [];
  const N = 16;
  for (let j = 0; j <= N; j++) {
    const y = (j / N) * H;
    const u = y / H;
    // profil en obus : base 0,72 R, ventre à 40 %, pointe arrondie
    const f = u < 0.42 ? 0.72 + 0.28 * Math.sin((u / 0.42) * (Math.PI / 2)) : Math.sqrt(Math.max(0, 1 - ((u - 0.42) / 0.58) ** 2));
    const r = j === N ? 0 : R * Math.max(0.12, f);
    prof.push([r, y]);
  }
  const sides = 18;
  lathe(k, m, prof, sides, (i, j) => {
    const spiral = (i + j) % 6 === 0;
    const top = j >= N - 2;
    if (top) return 0x2f3f46;
    if (spiral) return 0x2e4f4f;
    return (i + 2 * j) % 3 === 0 ? 0x7f9fa8 : 0x9cb8bf;
  }, Math.PI / sides);
  k.cyl(0, 0, 0, R * 0.78, 3.5, 0x3c464c, m, 8);
}

/** Tour de Londres (White Tower) : donjon carré blanc, créneaux, 4 tourelles à bulbes de plomb. */
export function whiteTower(k: PropKit, m: THREE.Matrix4): void {
  const S = 0xdcd6c6;
  const SS = 0xbdb5a2;
  k.box(0, 0, 0, 26, 22, 22, S, 0, m);
  for (let x = -12; x <= 12; x += 2) for (const z of [-11, 11]) k.box(x, 22, z, 1, 1.2, 0.8, SS, 0, m);
  for (let z = -10; z <= 10; z += 2) for (const x of [-13, 13]) k.box(x, 22, z, 0.8, 1.2, 1, SS, 0, m);
  for (let i = 0; i < 3; i++) {
    for (const x of [-8, -3, 3, 8]) {
      k.box(x, 5 + i * 5.5, 11.05, 1.2, 2.2, 0.1, LON.window, 0, m);
      k.box(x, 5 + i * 5.5, -11.05, 1.2, 2.2, 0.1, LON.window, 0, m);
    }
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * 12.2;
      const z = sz * 10.2;
      if (sx < 0 && sz < 0) k.cyl(x, 0, z, 3.4, 27, S, m, 8);
      else k.box(x, 0, z, 5, 27, 5, S, 0, m);
      k.dome(x, 27, z, 2.8, 3.2, LON.lead, m);
      k.cone(x, 30, z, 0.8, 2.2, LON.lead, m);
      k.cyl(x, 32, z, 0.1, 1.8, LON.gold, m, 6);
      k.box(x + 0.4, 33.2, z, 0.8, 0.4, 0.05, LON.gold, 0, m);
    }
  }
  // enceinte basse
  k.box(0, 0, 19, 46, 5, 2.4, SS, 0, m);
  k.box(-22, 0, 4, 2.4, 5, 32, SS, 0, m);
}

/** Statue d'Éros (Piccadilly) : fontaine octogonale à gradins, fût, archer ailé en aluminium. */
export function erosFountain(k: PropKit, m: THREE.Matrix4): void {
  const BR = 0x8a6a3e;
  const AL = 0xa9b9c2;
  k.cyl(0, 0, 0, 5.2, 0.5, 0x9a958c, m, 8);
  k.cyl(0, 0.5, 0, 4.2, 0.5, 0xa8a398, m, 8);
  k.cyl(0, 1, 0, 3.2, 1.2, BR, m, 8);
  k.cyl(0, 2.2, 0, 3.6, 0.3, 0x7a5a32, m, 8);
  k.cyl(0, 2.5, 0, 1.1, 3.2, BR, m, 8);
  k.cyl(0, 5.7, 0, 1.6, 0.5, BR, m, 8);
  k.cyl(0, 6.2, 0, 0.6, 1.4, BR, m, 6);
  // archer en équilibre sur un pied, arc tendu
  k.prim('cyl6', 0.1, 8.2, 0, 0.14, 1.4, 0.14, AL, 0, m, 0, 0.15);
  k.box(0, 8.8, 0, 0.6, 1.3, 0.4, AL, 0, m);
  k.dome(0, 10.1, 0, 0.3, 0.38, AL, m);
  k.prim('dome', 0, 10.1, 0, 0.3, 0.3, 0.3, AL, 0, m, Math.PI);
  k.prim('cyl6', -0.35, 8.4, 0.2, 0.1, 1.4, 0.1, AL, 0, m, 0.9, 0.6); // jambe levée
  for (const sx of [-1, 1]) k.prim('box', sx * 0.7, 9.6, -0.25, 1.4, 0.7, 0.08, AL, sx * 0.3, m, 0, sx * 0.5); // ailes
  k.prim('box', 0.9, 9.3, 0.35, 0.1, 1.6, 0.1, AL, 0, m, 0, 0.3); // arc
  k.prim('box', 0.4, 9.35, 0.35, 1.1, 0.06, 0.06, AL, 0, m); // flèche
}

/** Abbaye : deux tours carrées à pinacles, pignon à rosace, nef à arcs-boutants. Façade +z, ≈ 36 m. */
export function abbey(k: PropKit, m: THREE.Matrix4): void {
  const S = 0xe3dccb;
  const SS = 0xc3baa5;
  for (const sx of [-1, 1]) {
    const x = sx * 8;
    k.box(x, 0, 0, 7.4, 34, 7.4, S, 0, m);
    for (const y of [10, 19, 28]) k.box(x, y, 0, 7.9, 0.5, 7.9, SS, 0, m);
    for (const y of [3, 12, 21]) {
      k.box(x, y, 3.72, 1.7, 5.6, 0.08, LON.window, 0, m);
      k.box(x + sx * 3.72, y, 0, 0.08, 5.6, 1.7, LON.window, 0, m);
    }
    for (const px of [-1, 1]) for (const pz of [-1, 1]) k.cone(x + px * 3.2, 34, pz * 3.2, 0.7, 4.4, SS, m, true, Math.PI / 4);
  }
  k.box(0, 0, 0.4, 8.6, 21, 6, S, 0, m);
  k.gable(m, 0, 21, 0.4, 8.6, 4.5, 6, SS);
  k.box(0, 0, 3.5, 2.6, 5, 0.1, 0x5a3a26, 0, m);
  k.box(0, 7.5, 3.45, 5, 9, 0.1, LON.window, 0, m);
  for (const x of [-1.25, 0, 1.25]) k.box(x, 7.5, 3.52, 0.22, 9, 0.1, S, 0, m);
  k.box(0, 0, -23, 13, 19, 40, S, 0, m);
  k.gable(m, 0, 19, -23, 13.4, 6, 40, LON.leadDark);
  for (const sx of [-1, 1])
    for (let z = -40; z < -5; z += 6.5) {
      k.box(sx * 6.55, 4, z, 0.1, 11, 2, LON.window, 0, m);
      k.box(sx * 7.4, 0, z + 3.2, 1.9, 15, 1, SS, 0, m);
      k.cone(sx * 7.9, 15, z + 3.2, 0.6, 3, SS, m, true, Math.PI / 4);
    }
}

/** Église de quartier : nef de pierre, clocher à étages et flèche blanche. Façade +z, hauteur `H`. */
export function parish(k: PropKit, m: THREE.Matrix4, H: number): void {
  const S = LON.portland;
  k.box(0, 0, -12, 13, 11, 20, 0xb98a5e, 0, m);
  k.gable(m, 0, 11, -12, 13.6, 4.4, 20.4, LON.slate);
  for (const sx of [-1, 1]) for (let z = -19; z < -4; z += 4.6) k.box(sx * 6.55, 3, z, 0.1, 5, 1.7, LON.window, 0, m);
  k.box(0, 0, 0, 6.6, H * 0.45, 6.6, S, 0, m);
  k.box(0, H * 0.45, 0, 7.4, 0.6, 7.4, LON.portlandShade, 0, m);
  k.prim('cyl8', 0, H * 0.36, 3.35, 1.3, 0.12, 1.3, 0xfaf6e6, 0, m, Math.PI / 2);
  k.box(0, 0, 3.35, 2, 4, 0.1, 0x5a3a26, 0, m);
  k.cyl(0, H * 0.45, 0, 2.6, H * 0.17, S, m);
  k.cyl(0, H * 0.62, 0, 2.9, 0.5, LON.portlandShade, m);
  k.cyl(0, H * 0.62, 0, 1.7, H * 0.12, S, m);
  k.cone(0, H * 0.74, 0, 1.7, H * 0.26, 0xf2efe6, m);
  k.dome(0, H * 0.99, 0, 0.4, 0.6, LON.gold, m);
}

/** Pont lointain en travers de la Tamise (axe x, longueur `len`) : arches rouges, piles, garde-corps. */
export function farBridge(k: PropKit, m: THREE.Matrix4, len: number, color: number): void {
  const n = 5;
  const span = len / n;
  k.box(0, 6.2, 0, len + 30, 1.4, 9, 0xe9e2d0, 0, m);
  k.box(0, 7.6, 0, len + 30, 0.9, 9.2, color, 0, m);
  for (let i = 0; i <= n; i++) {
    const x = -len / 2 + i * span;
    k.box(x, -2, 0, 3, 9, 11, 0xb9b2a2, 0, m);
    k.box(x, 7, 0, 2.2, 5, 10.4, 0xd8cfba, 0, m);
    if (i === n) break;
    for (let j = 0; j < 6; j++) {
      const a = (j / 6) * Math.PI;
      const b = ((j + 1) / 6) * Math.PI;
      for (const z of [-4.4, 4.4]) k.beam(P(m, x + span / 2 - Math.cos(a) * span * 0.47, 1 + Math.sin(a) * 4.8, z), P(m, x + span / 2 - Math.cos(b) * span * 0.47, 1 + Math.sin(b) * 4.8, z), 0.9, color);
    }
  }
}
