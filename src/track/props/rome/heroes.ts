/**
 * Rome — monuments héros (DESIGN.md §7.7, §8) : Colisée et Vittoriano.
 * Chacun : géométrie détaillée (≤ 10 k triangles) + LOD bas (quelques centaines de triangles)
 * + coque d'outline (inverted hull) sur le niveau détaillé. Coordonnées locales, sol à y = 0.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeometryBatch } from '../../TrackBuilder';
import { GEO, Kit, ROME, placeY } from './kit';

export interface HeroGeometry {
  hi: THREE.BufferGeometry;
  lo: THREE.BufferGeometry;
}

// ---------------------------------------------------------------------------
// Colisée — ellipse à 3 rangs d'arcades (demi-colonnes engagées) + attique plein à pilastres ;
// côté sud effondré : l'anneau extérieur descend en RAMPE de brique (contreforts de Stern et de
// Valadier) jusqu'au seul rez-de-chaussée, laissant voir l'anneau intérieur ; gravats au pied.
// ---------------------------------------------------------------------------

/** Demi-axes (m) : grand axe selon x local. */
export const COLOSSEUM_A = 38;
export const COLOSSEUM_B = 30;
const LEVELS = [0, 7, 13, 19, 24];
/** Secteur effondré (angle φ, rad) : face +z locale (sud). */
const COLLAPSE_FROM = (55 * Math.PI) / 180;
const COLLAPSE_TO = (135 * Math.PI) / 180;
/** Largeur angulaire des contreforts en rampe de part et d'autre de la brèche. */
const BUTTRESS = (26 * Math.PI) / 180;

function wrapAngle(a: number): number {
  let x = a % (Math.PI * 2);
  if (x < 0) x += Math.PI * 2;
  return x;
}

/** Hauteur du sommet de l'anneau extérieur en φ (continue : plein → rampe → rez-de-chaussée). */
export function colosseumWallTop(phi: number): number {
  const a = wrapAngle(phi);
  const full = LEVELS[4];
  const low = LEVELS[1];
  if (a >= COLLAPSE_FROM && a <= COLLAPSE_TO) return low;
  if (a > COLLAPSE_FROM - BUTTRESS && a < COLLAPSE_FROM) return low + ((COLLAPSE_FROM - a) / BUTTRESS) * (full - low);
  if (a > COLLAPSE_TO && a < COLLAPSE_TO + BUTTRESS) return low + ((a - COLLAPSE_TO) / BUTTRESS) * (full - low);
  return full;
}

function inButtress(phi: number): boolean {
  const a = wrapAngle(phi);
  return (a > COLLAPSE_FROM - BUTTRESS && a < COLLAPSE_FROM) || (a > COLLAPSE_TO && a < COLLAPSE_TO + BUTTRESS);
}

function ellipsePoint(phi: number, k: number, y: number, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(COLOSSEUM_A * k * Math.cos(phi), y, COLOSSEUM_B * k * Math.sin(phi));
}

function ellipseNormal(phi: number): THREE.Vector3 {
  return new THREE.Vector3(Math.cos(phi) / COLOSSEUM_A, 0, Math.sin(phi) / COLOSSEUM_B).normalize();
}

export interface ColosseumGeometry extends HeroGeometry {
  /** Enveloppe extérieure seule (fermée vue de dehors) : support de l'outline sans artefacts. */
  shell: THREE.BufferGeometry;
}

/** `intact` : Colisée neuf (Rome antique), sans brèche, contreforts, gravats ni galeries à nu ; `dress` y ajoute voiles et balcons. */
export function buildColosseum(intact = false, dress?: (rich: boolean) => THREE.BufferGeometry): ColosseumGeometry {
  const wallTop = intact ? (): number => LEVELS[4] : colosseumWallTop;
  const buttressAt = intact ? (): boolean => false : inButtress;
  // shell : faces extérieures (outline) ; inner : parements intérieurs, cavea, arène
  const shell = new GeometryBatch();
  const inner = new GeometryBatch();
  const kit = new Kit(shell);
  const ikit = new Kit(inner);
  const N = 48;
  const bay = (Math.PI * 2) / N;
  const cTrav = new THREE.Color(intact ? 0xf0dcae : ROME.travertine);
  const cTravDark = new THREE.Color(ROME.travertineDark);
  const cShade = new THREE.Color(ROME.travertineShade);
  const cArch = new THREE.Color(intact ? 0x7a452e : ROME.arch);
  const cCornice = new THREE.Color(intact ? 0xd9573c : 0xf0e6cf);
  const cBrick = new THREE.Color(ROME.brick);
  const cButtress = new THREE.Color(0xb0674a);
  const cInfill = new THREE.Color(0x8a4630);
  const cPilaster = new THREE.Color(intact ? 0xfbf0d6 : 0xeee3c8);
  const cSand = new THREE.Color(0xd8b77a);
  const up = new THREE.Vector3(0, 1, 0);
  const a0 = new THREE.Vector3();
  const a1 = new THREE.Vector3();
  const b0 = new THREE.Vector3();
  const b1 = new THREE.Vector3();

  const wallStrip = (b: GeometryBatch, p0: number, p1: number, k: number, y0: number, y1a: number, y1b: number, col: THREE.Color, facing: THREE.Vector3): void => {
    b.quad(ellipsePoint(p0, k, y0, a0), ellipsePoint(p1, k, y0, a1), ellipsePoint(p1, k, y1b, b1), ellipsePoint(p0, k, y1a, b0), col, facing);
  };
  const ring = (b: GeometryBatch, p0: number, p1: number, kA: number, yA0: number, yA1: number, kB: number, yB0: number, yB1: number, col: THREE.Color, facing: THREE.Vector3): void => {
    b.quad(ellipsePoint(p0, kA, yA0, a0), ellipsePoint(p1, kA, yA1, a1), ellipsePoint(p1, kB, yB1, b1), ellipsePoint(p0, kB, yB0, b0), col, facing);
  };
  /** Repère local direct d'une travée (x le long, y haut, z = normale sortante), mur k. */
  const bayFrame = (p0: number, p1: number, k: number, off: number): { m: THREE.Matrix4; len: number } => {
    const pm = (p0 + p1) / 2;
    const n = ellipseNormal(pm);
    const q0 = ellipsePoint(p0, k, 0);
    const q1 = ellipsePoint(p1, k, 0);
    const len = q0.distanceTo(q1);
    const xAxis = new THREE.Vector3().subVectors(q1, q0).normalize();
    const zAxis = new THREE.Vector3().crossVectors(xAxis, up);
    if (zAxis.dot(n) < 0) {
      xAxis.multiplyScalar(-1);
      zAxis.multiplyScalar(-1);
    }
    const mid = new THREE.Vector3().addVectors(q0, q1).multiplyScalar(0.5).addScaledVector(zAxis, off);
    return { m: new THREE.Matrix4().makeBasis(xAxis, up, zAxis).setPosition(mid), len };
  };

  /** Arcades d'une travée (niveaux entièrement sous H) + fenêtres carrées de l'attique. */
  const arcades = (target: Kit, p0: number, p1: number, k: number, H: number, idx: number): void => {
    const { m, len } = bayFrame(p0, p1, k, 0.06);
    for (let l = 0; l < 3; l++) {
      const yl = LEVELS[l];
      const lh = LEVELS[l + 1] - yl;
      if (LEVELS[l + 1] > H + 0.01) break;
      target.archDecal(m, 0, yl + 0.9, len * 0.56, lh * 0.42, cArch, 3);
    }
    if (H >= LEVELS[4] - 0.01 && idx % 2 === 0) target.archDecal(m, 0, LEVELS[3] + 1.6, len * 0.3, 1.4, cArch, 1);
  };

  /** Demi-colonne engagée / pilastre (prisme à 3 faces) au droit de l'angle φ, de y0 à y1. */
  const pilaster = (phi: number, y0: number, y1: number, width: number, depth: number): void => {
    const n = ellipseNormal(phi);
    const t = new THREE.Vector3(-n.z, 0, n.x);
    const base = ellipsePoint(phi, 1, 0);
    const P = (u: number, v: number, y: number): THREE.Vector3 => new THREE.Vector3(base.x + t.x * u + n.x * v, y, base.z + t.z * u + n.z * v);
    const hw = width / 2;
    shell.quad(P(-hw, depth, y0), P(hw, depth, y0), P(hw, depth, y1), P(-hw, depth, y1), cPilaster, n);
    if (depth < 0.25) return; // pilastre plat de l'attique : face seule
    shell.quad(P(hw, 0, y0), P(hw, depth, y0), P(hw, depth, y1), P(hw, 0, y1), cPilaster, t);
    shell.quad(P(-hw, 0, y0), P(-hw, depth, y0), P(-hw, depth, y1), P(-hw, 0, y1), cPilaster, t.clone().multiplyScalar(-1));
  };

  for (let i = 0; i < N; i++) {
    const p0 = i * bay;
    const p1 = (i + 1) * bay;
    const pm = (p0 + p1) / 2;
    const n = ellipseNormal(pm);
    const nIn = n.clone().multiplyScalar(-1);
    const H0 = wallTop(p0);
    const H1 = wallTop(p1);
    const H = Math.min(H0, H1);
    const buttress = buttressAt(pm);
    // Mur extérieur (rampe de brique dans les contreforts)
    wallStrip(shell, p0, p1, 1, 0, H0, H1, buttress ? cButtress : cTrav, n);
    if (buttress) {
      // arcades murées de brique (archi tamponati) sous la rampe
      const { m: bm, len } = bayFrame(p0, p1, 1, 0.06);
      for (let l = 0; l < 3; l++) {
        if (LEVELS[l + 1] > H + 0.01) break;
        kit.archDecal(bm, 0, LEVELS[l] + 0.9, len * 0.56, (LEVELS[l + 1] - LEVELS[l]) * 0.42, cInfill, 3);
      }
    } else {
      arcades(kit, p0, p1, 1, H, i);
      // Corniches (bandeaux saillants)
      for (let l = 1; l < LEVELS.length; l++) {
        const y = LEVELS[l];
        if (y > H + 0.01) break;
        wallStrip(shell, p0, p1, 1.012, y - 0.45, Math.min(y + 0.25, H), Math.min(y + 0.25, H), cCornice, n);
        if (y < H - 0.1) ring(shell, p0, p1, 1.0, y + 0.25, y + 0.25, 1.012, y + 0.25, y + 0.25, cCornice, up);
      }
      // Demi-colonnes engagées (3 ordres) + pilastres de l'attique, au départ de la travée
      if (wallTop(p0) >= H - 0.01 && !buttressAt(p0 - bay / 2)) {
        for (let l = 0; l < 4; l++) {
          if (LEVELS[l + 1] > H + 0.01) break;
          pilaster(p0, LEVELS[l] + 0.15, LEVELS[l + 1] - 0.45, l === 3 ? 0.6 : 0.95, l === 3 ? 0.18 : 0.42);
        }
      }
    }
    // Arase + parement intérieur du mur extérieur
    ring(shell, p0, p1, 1.012, H0, H1, 0.93, H0, H1, cTravDark, up);
    wallStrip(inner, p0, p1, 0.93, 0, H0, H1, cShade, nIn);
    // Anneau intérieur (visible là où l'extérieur s'est effondré)
    if (H < LEVELS[4]) {
      const Hi = LEVELS[3];
      wallStrip(shell, p0, p1, 0.86, 0, Hi, Hi, cTravDark, n);
      arcades(kit, p0, p1, 0.86, Hi, i);
      ring(shell, p0, p1, 0.86, Hi, Hi, 0.82, Hi, Hi, cTravDark, up);
    }
    // Cavea en gradins (3 bandeaux brique / travertin)
    const faceCavea = new THREE.Vector3(-n.x, 1.2, -n.z).normalize();
    ring(inner, p0, p1, 0.93, 18.5, 18.5, 0.82, 16, 16, cTravDark, faceCavea);
    ring(inner, p0, p1, 0.82, 16, 16, 0.72, 11, 11, i % 2 === 0 ? cBrick : cTravDark, faceCavea);
    ring(inner, p0, p1, 0.72, 11, 11, 0.6, 5, 5, i % 2 === 0 ? cTravDark : cBrick, faceCavea);
    // Podium + arène
    wallStrip(inner, p0, p1, 0.6, 1, 5, 5, cShade, nIn);
    inner.tri(new THREE.Vector3(0, 1, 0), ellipsePoint(p0, 0.6, 1, a0), ellipsePoint(p1, 0.6, 1, a1), cSand, up);
  }
  if (!intact) {
    // Hypogée : galeries sombres découvertes dans l'arène
    const id = new THREE.Matrix4();
    for (let k = -2; k <= 2; k++) ikit.put(id, GEO.box, 0, 1.05, k * 3.2, 30, 0.1, 1.2, ROME.arch);
    ikit.put(id, GEO.box, 0, 1.06, 0, 1.2, 0.1, 15, ROME.arch);
    // Gravats au pied de la brèche (blocs de travertin)
    for (let k = 0; k < 9; k++) {
      const phi = COLLAPSE_FROM + ((k + 0.5) / 9) * (COLLAPSE_TO - COLLAPSE_FROM);
      const r = 1.04 + (k % 3) * 0.035;
      const p = ellipsePoint(phi, r, 0);
      const s = 1.1 + ((k * 7) % 5) * 0.25;
      ikit.put(id, GEO.dodeca, p.x, s * 0.35, p.z, s, s * 0.6, s * 1.2, k % 2 === 0 ? ROME.travertineDark : ROME.travertine, phi * 3);
    }
  }

  const shellGeo = shell.build();
  const innerGeo = inner.build();
  const merged = mergeGeometries([shellGeo, innerGeo, ...(dress ? [dress(true)] : [])], false);
  if (!merged) throw new Error('colosseo : fusion impossible');

  // --- LOD bas : 24 travées, bandes sombres simulant les arcades
  const lo = new GeometryBatch();
  const NL = 24;
  const bayL = (Math.PI * 2) / NL;
  for (let i = 0; i < NL; i++) {
    const p0 = i * bayL;
    const p1 = (i + 1) * bayL;
    const pm = (p0 + p1) / 2;
    const n = ellipseNormal(pm);
    const H0 = wallTop(p0);
    const H1 = wallTop(p1);
    const H = Math.min(H0, H1);
    const buttress = buttressAt(pm);
    lo.quad(ellipsePoint(p0, 1, 0, a0), ellipsePoint(p1, 1, 0, a1), ellipsePoint(p1, 1, H1, b1), ellipsePoint(p0, 1, H0, b0), buttress ? cButtress : cTrav, n);
    if (!buttress) {
      for (let l = 0; l < 3; l++) {
        if (LEVELS[l + 1] > H + 0.01) break;
        const y0 = LEVELS[l] + 1;
        const y1 = LEVELS[l + 1] - 1.6;
        lo.quad(ellipsePoint(p0, 1.01, y0, a0), ellipsePoint(p1, 1.01, y0, a1), ellipsePoint(p1, 1.01, y1, b1), ellipsePoint(p0, 1.01, y1, b0), cArch, n);
      }
    }
    if (H < LEVELS[4]) lo.quad(ellipsePoint(p0, 0.86, 0, a0), ellipsePoint(p1, 0.86, 0, a1), ellipsePoint(p1, 0.86, LEVELS[3], b1), ellipsePoint(p0, 0.86, LEVELS[3], b0), cTravDark, n);
    lo.quad(ellipsePoint(p0, 1, H0, a0), ellipsePoint(p1, 1, H1, a1), ellipsePoint(p1, 0.6, 6, b1), ellipsePoint(p0, 0.6, 6, b0), cTravDark, up);
    lo.tri(new THREE.Vector3(0, 6, 0), ellipsePoint(p0, 0.6, 6, a0), ellipsePoint(p1, 0.6, 6, a1), cSand, up);
  }
  const far = dress ? mergeGeometries([lo.build(), dress(false)], false) : lo.build();
  if (!far) throw new Error('colosseo : fusion impossible');
  return { hi: merged, lo: far, shell: shellGeo };
}

// ---------------------------------------------------------------------------
// Vittoriano — « machine à écrire » : gros bloc blanc, portique courbe, quadriges
// ---------------------------------------------------------------------------

/** Emprise locale : x ∈ [-52, 52], z ∈ [-30, 10] (façade vers +z). */
export const VITTORIANO_FRONT = 10;
export const VITTORIANO_BACK = -30;
export const VITTORIANO_HALF_WIDTH = 52;

export function buildVittoriano(): HeroGeometry {
  const hi = new GeometryBatch();
  const kit = new Kit(hi);
  const id = new THREE.Matrix4();
  const W = ROME.marble;
  const S = ROME.marbleShade;
  const B = ROME.bronze;
  const cDark = new THREE.Color(0x8d897e);

  // Soubassement + grand escalier en gradins
  kit.block(id, 0, 0, -15, 100, 5, 30, S);
  for (let k = 0; k < 5; k++) {
    const depth = 2 * (k + 1);
    kit.block(id, 0, 0, depth / 2, 46 - k * 1.5, 5 - k, depth, k % 2 === 0 ? W : S);
  }
  // Rampes latérales
  kit.block(id, -36, 0, 3, 22, 2.2, 6, S);
  kit.block(id, 36, 0, 3, 22, 2.2, 6, S);
  // Corps principal
  kit.block(id, 0, 5, -15, 104, 13, 22, W);
  // Niches sombres de la façade (z = -4)
  {
    const face = new THREE.Matrix4().makeTranslation(0, 0, -3.94);
    for (let k = -5; k <= 5; k++) {
      if (Math.abs(k) <= 1) continue;
      kit.archDecal(face, k * 9, 8, 3, 4, cDark, 3);
    }
  }
  // Autel de la Patrie + Dea Roma
  kit.block(id, 0, 5, -1.5, 28, 8, 5, W);
  kit.block(id, 0, 13, -2, 30, 1, 6, S);
  {
    const face = new THREE.Matrix4().makeTranslation(0, 0, 1.06);
    kit.archDecal(face, 0, 6.5, 5, 3.5, cDark, 4);
  }
  kit.statue(id, 0, 6.6, 0.4, 5, W);
  // Statue équestre (bronze) sur piédestal
  kit.block(id, 0, 14, -7, 9, 6, 11, W);
  kit.horse(id, 0, 20, -7, 2.4, B, 0, 0.15);
  kit.statue(id, 0, 23.6, -7.4, 3.4, B);
  // Terrasse haute
  kit.block(id, 0, 18, -18, 100, 1.5, 16, S);
  // Portique courbe (concave vers l'avant) : 16 colonnes + entablement + mur de fond
  const R = 80;
  const zc = 60;
  const arcZ = (x: number): number => zc - Math.sqrt(R * R - x * x);
  const colY = 19.5;
  const colH = 12;
  for (let i = 0; i < 16; i++) {
    const x = -36 + i * 4.8;
    kit.column(id, x, colY, arcZ(x) + 1, 0.8, colH, W);
  }
  for (let i = 0; i < 15; i++) {
    const xa = -36 + i * 4.8;
    const xb = xa + 4.8;
    const xm = (xa + xb) / 2;
    const ang = Math.atan2(arcZ(xb) - arcZ(xa), xb - xa);
    const len = Math.hypot(xb - xa, arcZ(xb) - arcZ(xa)) + 0.3;
    kit.put(id, GEO.box, xm, colY + colH + 1.1, arcZ(xm) + 1, len, 2.2, 3, W, -ang);
    kit.put(id, GEO.box, xm, colY + colH + 2.9, arcZ(xm) + 0.5, len, 1.4, 2.2, S, -ang);
    kit.put(id, GEO.box, xm, colY + colH / 2, arcZ(xm) - 2.6, len, colH, 1.2, 0xcfcabd, -ang);
  }
  // Propylées + quadriges en bronze
  for (const side of [-1, 1]) {
    const px = side * 44;
    kit.block(id, px, 19.5, -15, 14, 16, 14, W);
    for (let c = 0; c < 4; c++) kit.column(id, px - 5.1 + c * 3.4, 19.5, -6.8, 0.7, 13, W);
    kit.block(id, px, 32.5, -7.5, 14.6, 3, 3, W);
    kit.block(id, px, 35.5, -14, 12, 2.6, 12, S);
    // quadrige : char + 4 chevaux cabrés + Victoire ailée
    const q = new THREE.Matrix4().multiplyMatrices(id, placeY(px, 38.1, -12));
    for (let h = 0; h < 4; h++) kit.horse(q, -3 + h * 2, 0, 1.5, 1.5, B, 0, 0.35);
    kit.block(q, 0, 0, -1.6, 4.6, 2, 2.4, B);
    kit.statue(q, 0, 1.6, -1.8, 4.2, B, true);
  }
  // Statues de la terrasse
  for (const sx of [-26, -14, 14, 26]) kit.statue(id, sx, 19.5, -9.6, 3.2, W);

  // --- LOD bas
  const lo = new GeometryBatch();
  const lk = new Kit(lo);
  lk.block(id, 0, 0, -15, 100, 5, 30, S);
  lk.block(id, 0, 0, 3, 46, 3, 8, W);
  lk.block(id, 0, 5, -15, 104, 13, 22, W);
  lk.block(id, 0, 18, -18, 100, 14, 12, 0xd9d6cc);
  lk.block(id, 0, 31.5, -17, 78, 2.5, 8, W);
  for (const side of [-1, 1]) {
    lk.block(id, side * 44, 18, -15, 14, 20, 14, W);
    lk.block(id, side * 44, 38, -12, 8, 4, 4, B);
  }
  return { hi: hi.build(), lo: lo.build() };
}

/** Coque d'outline : copie décalée selon les normales (rendue en BackSide noir). */
export function makeOutlineGeometry(src: THREE.BufferGeometry, thickness: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const pos = src.getAttribute('position');
  const nor = src.getAttribute('normal');
  const arr = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    arr[i * 3] = pos.getX(i) + nor.getX(i) * thickness;
    arr[i * 3 + 1] = pos.getY(i) + nor.getY(i) * thickness;
    arr[i * 3 + 2] = pos.getZ(i) + nor.getZ(i) * thickness;
  }
  g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  return g;
}
