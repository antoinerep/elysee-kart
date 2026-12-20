/**
 * Virages relevés — « drapage » du décor au ras de la chaussée.
 *
 * Les villes posent leurs calques de route (pavés, flaques, marquages, texture de chaussée…) à la hauteur
 * de la ligne centrale d'origine (`frameAt` / `py`). Sur un virage relevé, la chaussée monte (jusqu'à
 * 2·R·tan|b| côté extérieur) et recouvrirait ces calques. Cette passe, appliquée une fois après la
 * construction complète du circuit, relève les sommets « au ras du sol d'origine » situés entre les murs
 * de la quantité de dévers locale. Restrictions (sûreté) :
 *  - maillages statiques uniquement (matrice monde = identité : lots fusionnés du décor), hors maillages
 *    marqués `userData.bankAware` (route du builder, reliefs déjà calés sur la chaussée relevée) ;
 *  - sommets à |latéral| ≤ W, entre DRAPE_BAND m sous le niveau d'origine et la chaussée relevée (un
 *    calque déjà posé via `sampleGround` est au-dessus : pas relevé deux fois). Les objets hauts (bornes,
 *    piliers) ne sont pas déformés.
 * Au-delà des murs, rien ne change (cf. `TrackSpline.bankOffset`).
 */
import * as THREE from 'three';
import type { TrackSpline } from './TrackBuilder';

/** Demi-épaisseur (m) de la tranche « au ras du sol d'origine » relevée. */
const DRAPE_BAND = 0.6;
/** En dessous de cette surélévation (m), tout sommet au ras du sol d'origine est relevé. */
const DRAPE_MIN = 0.1;
/** Taille (m) des cellules de la grille d'accélération. */
const CELL = 8;

/** Index spatial des échantillons de la spline proches d'un virage relevé. */
class BankGrid {
  private readonly cells = new Map<number, number[]>();
  constructor(sp: TrackSpline) {
    const reach = sp.wallHalfWidth + CELL;
    const r = Math.ceil(reach / CELL);
    for (let i = 0; i < sp.n; i++) {
      // Seuls les échantillons relevés sont indexés : ailleurs, rien à draper.
      if (sp.bank[i] === 0) continue;
      const cx = Math.floor(sp.px[i] / CELL);
      const cz = Math.floor(sp.pz[i] / CELL);
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          const k = this.key(cx + dx, cz + dz);
          let list = this.cells.get(k);
          if (!list) this.cells.set(k, (list = []));
          if (list[list.length - 1] !== i) list.push(i);
        }
      }
    }
  }
  key(cx: number, cz: number): number {
    return (cx + 4096) * 8192 + (cz + 4096);
  }
  /** Échantillons candidats autour de (x, z) (ou undefined : aucun virage relevé proche). */
  near(x: number, z: number): number[] | undefined {
    return this.cells.get(this.key(Math.floor(x / CELL), Math.floor(z / CELL)));
  }
}

/**
 * Relève les calques de chaussée du décor sur les virages relevés. Renvoie le nombre de sommets déplacés.
 * Sans effet si le circuit n'a pas de dévers.
 */
export function drapeDecorOnBank(root: THREE.Object3D, sp: TrackSpline): number {
  if (!sp.banked) return 0;
  const grid = new BankGrid(sp);
  const W = sp.wallHalfWidth;
  const n = sp.n;
  root.updateMatrixWorld(true);
  const ident = new THREE.Matrix4();
  const users = new Map<THREE.BufferGeometry, number>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry) users.set(m.geometry, (users.get(m.geometry) ?? 0) + 1);
  });
  let moved = 0;
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (o as THREE.InstancedMesh).isInstancedMesh || (o as THREE.SkinnedMesh).isSkinnedMesh) return;
    if (o.userData.bankAware) return;
    // Seuls les lots statiques posés en coordonnées monde.
    if (!m.matrixWorld.equals(ident)) return;
    meshes.push(m);
  });
  for (const m of meshes) {
    let geo = m.geometry;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!pos) continue;
    let arr: THREE.BufferAttribute = pos;
    let changed = false;
    for (let v = 0; v < arr.count; v++) {
      const x = arr.getX(v);
      const z = arr.getZ(v);
      const cand = grid.near(x, z);
      if (!cand) continue;
      // Échantillon le plus proche parmi les candidats, puis projection sur ses segments voisins.
      let best = -1;
      let bd = Infinity;
      for (let c = 0; c < cand.length; c++) {
        const i = cand[c];
        const d = (sp.px[i] - x) ** 2 + (sp.pz[i] - z) ** 2;
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      if (best < 0 || bd > (W + 2) * (W + 2)) continue;
      let sBest = best * sp.ds;
      let lat = 0;
      let segD = Infinity;
      for (let pass = 0; pass < 2; pass++) {
        const a = pass === 0 ? (best - 1 + n) % n : best;
        const b = (a + 1) % n;
        const ex = sp.px[b] - sp.px[a];
        const ez = sp.pz[b] - sp.pz[a];
        const len2 = ex * ex + ez * ez || 1e-9;
        let f = ((x - sp.px[a]) * ex + (z - sp.pz[a]) * ez) / len2;
        f = f < 0 ? 0 : f > 1 ? 1 : f;
        const qx = sp.px[a] + ex * f;
        const qz = sp.pz[a] + ez * f;
        const d = (qx - x) ** 2 + (qz - z) ** 2;
        if (d < segD) {
          segD = d;
          sBest = (a + f) * sp.ds;
          const tx = sp.tx[a] + (sp.tx[b] - sp.tx[a]) * f;
          const tz = sp.tz[a] + (sp.tz[b] - sp.tz[a]) * f;
          const tl = Math.hypot(tx, tz) || 1;
          lat = ((x - qx) * -tz + (z - qz) * tx) / tl;
        }
      }
      if (Math.abs(lat) > W) continue;
      const off = sp.bankOffset(sp.bankTanAt(sBest), lat);
      if (off <= 1e-4) continue;
      const y = arr.getY(v);
      const above0 = y - sp.baseY(sBest);
      // Sous la chaussée relevée ⇒ calque posé au niveau d'origine : on le relève. Au-dessus ⇒ déjà posé
      // via sampleGround (ou objet haut) : inchangé. Sous 0.1 m de dévers, l'écart est négligeable.
      if (above0 < -DRAPE_BAND || above0 >= Math.max(off, DRAPE_MIN)) continue;
      if (!changed) {
        changed = true;
        if ((users.get(geo) ?? 1) > 1) {
          geo = geo.clone();
          m.geometry = geo;
          arr = geo.getAttribute('position') as THREE.BufferAttribute;
        }
      }
      arr.setY(v, y + off);
      moved++;
    }
    if (changed) {
      arr.needsUpdate = true;
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
    }
  }
  return moved;
}
