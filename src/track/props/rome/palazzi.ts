/**
 * Rome v2 — « palazzi » du centre historique (retour PO : identité du bâti, différenciation de Venise).
 *
 * Chaque immeuble est généré à sa vraie taille (fenêtres en nombre adapté à la largeur et à la hauteur,
 * pas d'étirement d'une géométrie unitaire) et fusionné dans UNE GeometryBatch (1 draw call pour toute
 * la ville) :
 *  - enduits ocre / terre de Sienne / rose antique / rouge pompéien / jaune, socle (zoccolo) plus sombre ;
 *  - fenêtres à persiennes VERTES ouvertes (ou fermées), encadrements de travertin à l'étage noble ;
 *  - rez-de-chaussée : portone cintré en bois, boutiques et fenêtres basses sous arcs ;
 *  - bandeau (marcapiano) + corniche saillante (cornicione) à ombre portée sombre ;
 *  - toit de tuiles à quatre pans peu pentu, cheminées ; ou terrasse (altana) avec pergola végétale ;
 *  - balcons à garde-corps de fer et géraniums, lierre (edera) sur certains rez-de-chaussée.
 * Repère local (direct) : x le long de la rue (largeur w), y vers le haut, z en profondeur (d) ;
 * la façade sur rue est en z = street · d/2.
 */
import * as THREE from 'three';
import { GEO, Kit } from './kit';

/** Enduits romains (ocre jaune, terre de Sienne, rose antique, rouge pompéien, crème…). */
export const PALAZZO_FACADES = [
  0xd9a24e, // ocre jaune
  0xc8743e, // terre de Sienne brûlée
  0xe0a98f, // rose antique
  0xa9472f, // rouge pompéien
  0xe6bf6a, // giallo romano
  0xd98b55, // arancio
  0xecd7ae, // crème
  0xc9614a, // terracotta
  0xdcae7c, // Sienne naturelle
  0xd58f82, // rose saumon
] as const;
export const PALAZZO_ROOFS = [0xb5562f, 0xa64a2a, 0xc2643a, 0x9c4a2e] as const;

const SHUTTERS = [0x3f6b45, 0x4a7a4f, 0x37603f, 0x55734a, 0x3f6b45, 0x6b4a32] as const;
const TRAV = 0xefe2c4;
const TRAV_DARK = 0xcdbb94;
const OPENING = 0x2e2620;
const WOOD = 0x5a3a24;
const IRON = 0x2f3430;
const IVY = 0x3f6a2e;
const GERANIUM = [0xd8343a, 0xe05a8a, 0xd8343a, 0xf08a3a] as const;
const LEAF = 0x55833f;

export interface PalazzoSpec {
  x: number;
  y: number;
  z: number;
  rotY: number;
  w: number;
  h: number;
  d: number;
  facade: number;
  roof: number;
  /** Côté de la façade sur rue (+1 : z local positif). */
  street: 1 | -1;
  /** 'full' : immeuble de rue détaillé ; 'simple' : arrière-plan (fenêtres sombres, toit). */
  detail: 'full' | 'simple';
}

const _c = new THREE.Color();

/** Ajoute un immeuble romain au kit (batch fusionné). Renvoie le nombre de triangles approximatif ajouté. */
export function addPalazzo(kit: Kit, p: PalazzoSpec, rand: () => number): void {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(p.x, p.y, p.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rotY),
    new THREE.Vector3(1, 1, 1),
  );
  const { w, h, d } = p;
  const s = p.street;
  const batch = kit.batch;
  const P = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
  const front = new THREE.Vector3(0, 0, s).transformDirection(m);
  const back = front.clone().multiplyScalar(-1);
  /** Quad sur la façade de rue (u le long de x, décalé de `off` devant le mur). */
  const fq = (u0: number, u1: number, y0: number, y1: number, off: number, color: number | THREE.Color, face = 1): void => {
    const z = face * s * (d / 2 + off);
    const c = typeof color === 'number' ? _c.setHex(color) : color;
    batch.quad(P(u0, y0, z), P(u1, y0, z), P(u1, y1, z), P(u0, y1, z), c.clone(), face > 0 ? front : back);
  };
  /** Arc plein cintre sur la façade de rue : rectangle + demi-disque (segs). */
  const arch = (cx: number, y0: number, aw: number, hRect: number, off: number, color: number, segs = 3): void => {
    fq(cx - aw / 2, cx + aw / 2, y0, y0 + hRect, off, color);
    const z = s * (d / 2 + off);
    const yc = y0 + hRect;
    const col = new THREE.Color(color);
    for (let k = 0; k < segs; k++) {
      const a0 = (Math.PI * k) / segs;
      const a1 = (Math.PI * (k + 1)) / segs;
      batch.tri(P(cx, yc, z), P(cx + (Math.cos(a0) * aw) / 2, yc + (Math.sin(a0) * aw) / 2, z), P(cx + (Math.cos(a1) * aw) / 2, yc + (Math.sin(a1) * aw) / 2, z), col, front);
    }
  };

  // ---------------------------------------------------------------- Corps + corniche
  kit.put(m, GEO.box, 0, h / 2, 0, w, h, d, p.facade);
  const corniceY = h - 0.3;
  kit.put(m, GEO.box, 0, corniceY, 0, w + 0.5, 0.6, d + 0.5, TRAV);

  const simple = p.detail === 'simple';
  const gf = simple ? 3.6 : Math.min(4.4, Math.max(3.6, h * 0.28));
  const nF = Math.max(1, Math.floor((h - gf - 1.3) / 3.2));
  const fh = (h - gf - 1.3) / nF;
  const nB = Math.max(2, Math.round(w / 3.6));
  const bw = w / nB;
  const ww = Math.min(1.15, bw * 0.36);
  const wh = Math.min(1.9, fh * 0.56);

  if (simple) {
    for (let f = 0; f < nF; f++) {
      const y = gf + f * fh + fh * 0.22;
      for (let b = 0; b < nB; b++) {
        const cx = -w / 2 + bw * (b + 0.5);
        fq(cx - ww, cx + ww, y, y + wh, 0.03, SHUTTERS[(b + f) % 2]);
        fq(cx - ww / 2, cx + ww / 2, y + 0.05, y + wh - 0.05, 0.05, OPENING);
      }
    }
    for (let b = 0; b < nB; b++) {
      const cx = -w / 2 + bw * (b + 0.5);
      arch(cx, 0.3, ww * 1.6, gf * 0.45, 0.03, OPENING, 2);
    }
    hipRoof(kit, m, h, w + 0.5, d + 0.5, 1.6 + rand() * 0.8, p.roof);
    return;
  }

  // ---------------------------------------------------------------- Rez-de-chaussée
  const base = new THREE.Color(p.facade).multiplyScalar(0.78);
  fq(-w / 2, w / 2, 0, 0.9, 0.015, base);
  const door = Math.min(nB - 1, Math.floor(nB / 2));
  for (let b = 0; b < nB; b++) {
    const cx = -w / 2 + bw * (b + 0.5);
    if (b === door) {
      // portone : encadrement de travertin + vantaux de bois
      arch(cx, 0, Math.min(2.6, bw * 0.75), gf * 0.5, 0.025, TRAV, 3);
      arch(cx, 0, Math.min(2.6, bw * 0.75) - 0.5, gf * 0.5 - 0.1, 0.045, WOOD, 3);
    } else if (rand() < 0.55) {
      // boutique / atelier sous arc
      arch(cx, 0, Math.min(2.4, bw * 0.7), gf * 0.42, 0.03, OPENING, 3);
    } else {
      // fenêtre basse à grille
      fq(cx - ww * 0.5, cx + ww * 0.5, gf * 0.35, gf * 0.35 + wh * 0.75, 0.03, OPENING);
      fq(cx - ww * 0.5, cx + ww * 0.5, gf * 0.35 + wh * 0.36, gf * 0.35 + wh * 0.39, 0.04, IRON);
    }
  }
  // bandeau (marcapiano) + ombre de corniche (mensole)
  kit.put(m, GEO.box, 0, gf, s * (d / 2 + 0.06), w + 0.1, 0.22, 0.16, TRAV);
  fq(-w / 2, w / 2, h - 0.95, h - 0.6, 0.02, new THREE.Color(p.facade).multiplyScalar(0.55));

  // ---------------------------------------------------------------- Étages : fenêtres à persiennes vertes
  const shutter = SHUTTERS[Math.floor(rand() * SHUTTERS.length)];
  const closedRate = rand() * 0.45;
  const balcony = nB >= 3 && rand() < 0.4;
  for (let f = 0; f < nF; f++) {
    const y = gf + f * fh + fh * 0.24;
    const nobile = f === 0;
    for (let b = 0; b < nB; b++) {
      const cx = -w / 2 + bw * (b + 0.5);
      const closed = rand() < closedRate;
      if (closed) {
        fq(cx - ww / 2, cx + ww / 2, y, y + wh, 0.04, shutter);
      } else {
        fq(cx - ww, cx + ww, y, y + wh, 0.03, shutter);
        fq(cx - ww / 2, cx + ww / 2, y, y + wh, 0.05, OPENING);
      }
      if (nobile) {
        // encadrement + linteau de travertin à l'étage noble
        fq(cx - ww / 2 - 0.18, cx + ww / 2 + 0.18, y + wh, y + wh + 0.35, 0.06, TRAV);
        fq(cx - ww / 2 - 0.18, cx + ww / 2 + 0.18, y - 0.22, y, 0.06, TRAV);
      }
      if (!closed && !(balcony && nobile && b === door) && rand() < 0.22) {
        // jardinière de géraniums
        fq(cx - ww / 2, cx + ww / 2, y - 0.05, y + 0.28, 0.16, GERANIUM[(b + f) % GERANIUM.length]);
      }
    }
  }
  if (balcony) {
    const cx = -w / 2 + bw * (door + 0.5);
    const y = gf + fh * 0.24 - 0.2;
    const bwid = Math.min(bw * 0.95, 3.2);
    kit.put(m, GEO.box, cx, y, s * (d / 2 + 0.45), bwid, 0.16, 0.9, TRAV_DARK);
    fq(cx - bwid / 2, cx + bwid / 2, y + 0.08, y + 1.0, 0.88, IRON);
    fq(cx - bwid / 2 + 0.2, cx - bwid / 2 + 0.9, y + 0.08, y + 0.6, 0.9, GERANIUM[0]);
  }
  if (rand() < 0.2) {
    // lierre grimpant sur un angle (deux masses irrégulières, vert sombre)
    const side = rand() < 0.5 ? -1 : 1;
    const iw = 1.2 + rand() * 1.0;
    const ih = gf + rand() * fh * 1.6;
    const x0 = side * (w / 2 - iw / 2 - 0.1);
    kit.put(m, GEO.box, x0, ih / 2, s * (d / 2 + 0.12), iw, ih, 0.3, IVY);
    kit.put(m, GEO.box, x0 - side * (iw * 0.6), (ih * 0.6) / 2, s * (d / 2 + 0.1), iw * 0.7, ih * 0.6, 0.26, 0x5a8a3e);
  }

  // ---------------------------------------------------------------- Toit : tuiles ou terrasse (altana)
  if (h > 13 && rand() < 0.28) {
    const tx = (rand() - 0.5) * (w * 0.3);
    // édicule d'escalier + petit toit de tuiles
    kit.put(m, GEO.box, tx - w * 0.18, h + 1.1, -s * d * 0.15, 3, 2.2, 3, p.facade);
    hipRoofAt(kit, m, tx - w * 0.18, h + 2.2, -s * d * 0.15, 3.4, 3.4, 0.8, p.roof);
    // pergola végétale + bacs
    kit.put(m, GEO.box, tx + w * 0.15, h + 2.3, s * d * 0.1, Math.min(5, w * 0.4), 0.35, 3.2, LEAF);
    kit.put(m, GEO.box, tx + w * 0.15 - Math.min(2.3, w * 0.18), h + 1.1, s * d * 0.1, 0.15, 2.2, 0.15, IRON);
    kit.put(m, GEO.box, tx + w * 0.15 + Math.min(2.3, w * 0.18), h + 1.1, s * d * 0.1, 0.15, 2.2, 0.15, IRON);
    kit.put(m, GEO.box, 0, h + 0.35, s * (d / 2 - 0.4), w * 0.7, 0.7, 0.6, GERANIUM[1]);
  } else {
    hipRoof(kit, m, h, w + 0.5, d + 0.5, 1.5 + rand() * 0.9, p.roof);
    if (rand() < 0.5) {
      const cx = (rand() - 0.5) * w * 0.5;
      kit.put(m, GEO.box, cx, h + 1.5, -s * d * 0.2, 0.7, 2.2, 0.7, p.facade);
      kit.put(m, GEO.box, cx, h + 2.65, -s * d * 0.2, 0.95, 0.15, 0.95, p.roof);
    }
  }
}

/** Toit en croupe peu pentu (tuiles) posé sur la corniche (y0), centré sur le corps. */
function hipRoof(kit: Kit, m: THREE.Matrix4, y0: number, w: number, d: number, rh: number, color: number): void {
  hipRoofAt(kit, m, 0, y0, 0, w, d, rh, color);
}

export function hipRoofAt(kit: Kit, m: THREE.Matrix4, cx: number, y0: number, cz: number, w: number, d: number, rh: number, color: number): void {
  const P = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(cx + x, y0 + y, cz + z).applyMatrix4(m);
  const D = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).transformDirection(m);
  const hw = w / 2;
  const hd = d / 2;
  // faîtage le long du plus grand côté
  const along = w >= d;
  const rx = along ? Math.max(0.1, hw - hd * 0.9) : 0;
  const rz = along ? 0 : Math.max(0.1, hd - hw * 0.9);
  const c = new THREE.Color(color);
  const c2 = c.clone().multiplyScalar(0.88);
  const b = kit.batch;
  b.quad(P(-hw, 0, hd), P(hw, 0, hd), P(rx, rh, rz), P(-rx, rh, rz), c, D(0, 1, 1));
  b.quad(P(hw, 0, -hd), P(-hw, 0, -hd), P(-rx, rh, -rz), P(rx, rh, -rz), c2, D(0, 1, -1));
  b.quad(P(hw, 0, hd), P(hw, 0, -hd), P(rx, rh, -rz), P(rx, rh, rz), c2, D(1, 1, 0));
  b.quad(P(-hw, 0, -hd), P(-hw, 0, hd), P(-rx, rh, rz), P(-rx, rh, -rz), c, D(-1, 1, 0));
}
