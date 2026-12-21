/**
 * Paris — raccourci « Galerie de la Madeleine » : passage couvert du VIIIe arrondissement qui coupe l'angle
 * intérieur de la rue Royale (fin de la rue de l'Élysée → Concorde). Tracé (courbe de Bézier) et décor :
 * dallage en damier, devantures de boutiques sous arcades, verrière à fermes de fonte, lanternes, colonnes de
 * fonte à la corde (intérieur de la courbe), portails d'entrée avec enseigne « GALERIE DE LA MADELEINE ».
 *
 * Repère de segment DIRECT (x = gauche du pilote, y = haut, z = sens de la course) : la base (droite, haut,
 * tangente) de `frameAt`/`trackFrame` est indirecte et retournerait les faces des boîtes.
 *
 * Budget : décor fusionné dans les lots communs de `decor.ts` (props / sol / décalques), + 1 draw call
 * pour l'enseigne texte (navigateur uniquement).
 */
import * as THREE from 'three';
import type { GeometryBatch } from '../../TrackBuilder';
import type { LayoutResult } from './layout';
import { PARIS, type ParisKit, UP } from './kit';

/**
 * Raccourci « Galerie de la Madeleine » (retour PO : « le passage secret à Paris est nul »). Gain mesuré en
 * 150cc (pilote d'essai, tests/unit/track-paris.test.ts) : ≈ 1,5 s (cible 1,0–1,8 s) ; 55 m au lieu de 79 m
 * de route, deux pads de boost (≈ 0,7 s à eux deux), mais deux coudes serrés aux embouchures (R ≈ 12 m), un
 * couloir de 9 m entre devantures et deux colonnes de fonte à la corde : qui coupe trop les percute.
 * Repères relatifs au virage de la rue Royale (`layout.markers.royale`, `layout.markers.concordeIn`).
 */
export const PARIS_PASSAGE = {
  name: 'Galerie de la Madeleine',
  /** Entrée : distance (m) avant le début du virage, sur la rue de l'Élysée. */
  entryBefore: 22,
  /** Sortie : distance (m) après la fin du virage, vers la Concorde. */
  exitAfter: 10,
  /** |latéral| des embouchures (m, bord gauche de la chaussée). */
  mouthLat: 9,
  /** Poignées des tangentes de la courbe de Bézier (m) : plus courtes ⇒ coudes d'embouchure plus serrés. */
  handle: 11,
  /** Demi-largeur physique du passage (m). */
  halfWidth: 4.6,
  /** Pads de boost : début (m, abscisse le long du passage), longueur, demi-largeur. */
  pads: [13, 34] as readonly number[],
  padLength: 6,
  padHalfWidth: 2.4,
  /** Colonnes de fonte à la corde (intérieur de la courbe) : abscisse (m), décalage vers l'intérieur (m). */
  pillars: [
    [24, 3.3],
    [30, 3.3],
  ] as ReadonlyArray<readonly [number, number]>,
  /** Rayon physique d'une colonne (m). */
  pillarRadius: 0.5,
} as const;

/** Hauteur des devantures (naissance de la verrière) et du faîtage, au-dessus du dallage (m). */
const WALL_H = 7;
const RIDGE_H = 9.2;

/** Base horizontale (cap en degrés du tracé tortue) : tangente et gauche du pilote. */
function headingFrame(deg: number): { t: THREE.Vector3; left: THREE.Vector3 } {
  const r = (deg * Math.PI) / 180;
  const t = new THREE.Vector3(Math.cos(r), 0, Math.sin(r));
  // droite = (−tz, tx) (TrackBuilder) ⇒ gauche = (tz, −tx)
  return { t, left: new THREE.Vector3(t.z, 0, -t.x) };
}

/**
 * Axe de la galerie (monde, entrée → sortie) : courbe de Bézier cubique tangente à la rue de l'Élysée à
 * l'entrée et à la rue Royale/Concorde à la sortie, échantillonnée tous les ≈ 2,5 m. `heightAt` (optionnel)
 * donne la hauteur du sol aux deux embouchures ; l'intérieur est interpolé linéairement.
 */
export function parisPassagePath(layout: LayoutResult, heightAt?: (x: number, z: number) => number | null): THREE.Vector3[] {
  const S = PARIS_PASSAGE;
  const a = layout.markers.royale;
  const b = layout.markers.concordeIn;
  const fa = headingFrame(a.heading);
  const fb = headingFrame(b.heading);
  const p0 = new THREE.Vector3(a.x, a.y, a.z).addScaledVector(fa.t, -S.entryBefore).addScaledVector(fa.left, S.mouthLat);
  const p3 = new THREE.Vector3(b.x, b.y, b.z).addScaledVector(fb.t, S.exitAfter).addScaledVector(fb.left, S.mouthLat);
  const p1 = p0.clone().addScaledVector(fa.t, S.handle);
  const p2 = p3.clone().addScaledVector(fb.t, -S.handle);
  const curve = new THREE.CubicBezierCurve3(p0, p1, p2, p3);
  const n = Math.max(8, Math.round(curve.getLength() / 2.5));
  const pts = curve.getSpacedPoints(n);
  const y0 = heightAt?.(p0.x, p0.z) ?? a.y;
  const y1 = heightAt?.(p3.x, p3.z) ?? b.y;
  for (let i = 0; i <= n; i++) pts[i].y = y0 + ((y1 - y0) * i) / n;
  return pts;
}

/** Abscisse curviligne `u` → point et direction horizontale (unitaire) le long d'une polyligne. */
export function passageAlong(path: THREE.Vector3[], u: number, outP: THREE.Vector3, outD: THREE.Vector3): void {
  let acc = 0;
  for (let i = 1; i < path.length; i++) {
    const l = path[i].distanceTo(path[i - 1]);
    if (acc + l >= u || i === path.length - 1) {
      const f = Math.min(1, Math.max(0, (u - acc) / (l || 1)));
      outP.lerpVectors(path[i - 1], path[i], f);
      outD.subVectors(path[i], path[i - 1]).setY(0).normalize();
      return;
    }
    acc += l;
  }
}

/**
 * Colonnes de fonte : à l'intérieur du virage central (côté du centre de courbure), décalées de l'axe ;
 * hauteur = sol du passage.
 */
export function passagePillars(path: THREE.Vector3[]): THREE.Vector3[] {
  const p = new THREE.Vector3();
  const d = new THREE.Vector3();
  const q = new THREE.Vector3();
  const d2 = new THREE.Vector3();
  return PARIS_PASSAGE.pillars.map(([u, off]) => {
    passageAlong(path, u - 2, q, d);
    passageAlong(path, u + 2, q, d2);
    passageAlong(path, u, p, q);
    // (d × d2).y > 0 ⇔ virage à gauche ; droite du pilote = (−dz, dx) ⇒ intérieur = −droite à gauche
    const turn = d.z * d2.x - d.x * d2.z;
    const nx = -q.z;
    const nz = q.x;
    const sgn = turn >= 0 ? -1 : 1;
    return new THREE.Vector3(p.x + nx * off * sgn, p.y, p.z + nz * off * sgn);
  });
}

/** Pads de boost du passage : centre, direction, demi-longueur, demi-largeur. */
export function passagePads(path: THREE.Vector3[]): Array<{ center: THREE.Vector3; dir: THREE.Vector3; halfLength: number; halfWidth: number }> {
  const S = PARIS_PASSAGE;
  return S.pads.map((u0) => {
    const c = new THREE.Vector3();
    const d = new THREE.Vector3();
    passageAlong(path, u0 + S.padLength / 2, c, d);
    return { center: c, dir: d, halfLength: S.padLength / 2, halfWidth: S.padHalfWidth };
  });
}

/** Repère direct au point `p`, direction `d` : x = gauche, y = haut, z = d. */
function directFrame(p: THREE.Vector3, d: THREE.Vector3): THREE.Matrix4 {
  const left = new THREE.Vector3(d.z, 0, -d.x);
  return new THREE.Matrix4().makeBasis(left, UP, d).setPosition(p);
}

export interface PassageDecorInput {
  kit: ParisKit;
  path: THREE.Vector3[];
  /** Lot des structures (ombres portées). */
  props: GeometryBatch;
  /** Lot du sol (sans ombre portée) : dalle, verrière. */
  ground: GeometryBatch;
  /** Décalques (polygonOffset) : damier du dallage. */
  decal: GeometryBatch;
  /** Hauteur du sol d'origine (talus) sous (x, z), pour la jupe de la dalle. */
  groundY: number;
  /** Le point (x, z) est-il sur la chaussée principale (|latéral| ≤ marge) ? Les murs n'y sont pas posés. */
  onRoad(x: number, z: number, margin: number): boolean;
}

/** Résultat : positions des colonnes (visuel) et repères des deux portails (enseigne). */
export interface PassageDecor {
  portals: THREE.Matrix4[];
}

/**
 * Décor de la galerie. Les murs (devantures) suivent les bordures physiques du couloir (± demi-largeur) et
 * s'arrêtent là où ils mordraient sur la chaussée (embouchures).
 */
export function buildPassageDecor(inp: PassageDecorInput, pillars: ReadonlyArray<THREE.Vector3>): PassageDecor {
  const { kit, path, props, ground, decal } = inp;
  const S = PARIS_PASSAGE;
  const hw = S.halfWidth;
  const wallX = hw + 0.35;
  const n = path.length - 1;
  const d = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const cream = new THREE.Color(0xefe6d2);
  const dark = new THREE.Color(0x5b4a3c);
  const terra = new THREE.Color(0xb5673f);
  const glass = new THREE.Color(0xcfe6ee);
  const glassDeep = new THREE.Color(0xa9cbd8);
  const shopColors = [0x7a1f2b, 0x2f5d3a, 0x1f3f8f, 0x5a2a5e, 0x8a5a2b, 0x2b4f5a];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const e = new THREE.Vector3();
  const P = (m: THREE.Matrix4, x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 => out.set(x, y, z).applyMatrix4(m);
  /** Côté du mur (gauche +1 / droite −1) posé hors chaussée sur ce segment ? */
  const wallOk = (m: THREE.Matrix4, side: number, len: number): boolean => {
    for (const z of [-len / 2, 0, len / 2]) {
      P(m, side * (wallX + 0.4), 0, z, a);
      if (inp.onRoad(a.x, a.z, 0.6)) return false;
    }
    return true;
  };
  const firstFull: number[] = [];

  for (let i = 0; i < n; i++) {
    const p0 = path[i];
    const p1 = path[i + 1];
    const len = p0.distanceTo(p1);
    d.subVectors(p1, p0).setY(0).normalize();
    mid.addVectors(p0, p1).multiplyScalar(0.5);
    const m = directFrame(mid, d);
    // Dalle porteuse (cache le talus) + damier crème / brun / terre cuite (4 colonnes × 2 rangs)
    const slabH = mid.y - (inp.groundY - 1);
    kit.put(ground, m, kit.box, 0, -slabH / 2 - 0.02, 0, 2 * wallX + 0.8, slabH, len + 0.6, PARIS.stoneShade);
    const cols = 4;
    for (let r = 0; r < 2; r++) {
      for (let k = 0; k < cols; k++) {
        const x0 = -hw + (2 * hw * k) / cols;
        const x1 = x0 + (2 * hw) / cols;
        const z0 = -len / 2 + (len * r) / 2;
        const z1 = z0 + len / 2;
        const col = (i * 2 + r + k) % 2 === 0 ? cream : k === 0 || k === cols - 1 ? terra : dark;
        decal.quad(P(m, x0, 0.04, z0, a), P(m, x1, 0.04, z0, b), P(m, x1, 0.04, z1, c), P(m, x0, 0.04, z1, e), col, UP);
      }
    }
    const okL = wallOk(m, 1, len);
    const okR = wallOk(m, -1, len);
    if (okL && okR) firstFull.push(i);
    for (const side of [1, -1]) {
      if (side === 1 ? !okL : !okR) continue;
      const sx = side * wallX;
      const out = side; // la face intérieure regarde −side
      // Mur porteur + bâtiment derrière (4 m), toit zinc
      kit.put(props, m, kit.box, sx + out * 2.2, WALL_H / 2 + 1, 0, 4.4, WALL_H + 2, len + 0.5, PARIS.stone);
      kit.put(props, m, kit.box, sx + out * 2.2, WALL_H + 2.6, 0, 4.0, 1.2, len + 0.5, PARIS.zinc);
      // Devanture (une sur deux segments) ou pilastre
      const shop = shopColors[(i * 3 + (side > 0 ? 1 : 4)) % shopColors.length];
      if (i % 2 === 0) {
        kit.put(props, m, kit.box, sx - out * 0.05, 1.7, 0, 0.12, 2.9, len - 0.7, 0xbfe3ef); // vitrine
        kit.put(props, m, kit.box, sx - out * 0.08, 0.3, 0, 0.18, 0.6, len - 0.6, shop); // soubassement
        kit.put(props, m, kit.box, sx - out * 0.1, 3.45, 0, 0.22, 0.55, len - 0.4, shop); // bandeau d'enseigne
        kit.put(props, m, kit.box, sx - out * 0.14, 3.45, 0, 0.05, 0.18, len - 1.2, PARIS.gold); // lettrage
      } else {
        kit.put(props, m, kit.box, sx - out * 0.12, 2.2, 0, 0.3, 4.4, len - 0.2, shop); // boiserie
        kit.put(props, m, kit.box, sx - out * 0.18, 2.0, 0, 0.12, 2.4, len - 1.2, 0xffe2a0); // vitrine éclairée
      }
      // Étage : fenêtres cintrées, corniche
      kit.put(props, m, kit.box, sx - out * 0.05, 5.5, 0, 0.1, 2.0, Math.max(0.6, len - 1.4), PARIS.window);
      kit.put(props, m, kit.box, sx - out * 0.25, 4.1, 0, 0.5, 0.25, len + 0.5, PARIS.stoneShade);
      kit.put(props, m, kit.box, sx - out * 0.3, WALL_H - 0.1, 0, 0.6, 0.3, len + 0.5, PARIS.stoneShade);
      // Pilastre de fonte entre deux travées
      if (i % 2 === 1) kit.put(props, m, kit.box, sx - out * 0.35, WALL_H / 2, len / 2, 0.35, WALL_H, 0.35, PARIS.iron);
    }
    // Verrière (deux pans, faces dessus ET dessous : vue depuis la caméra sous la verrière)
    if (okL || okR) {
      for (const side of [1, -1]) {
        const sx = side * (wallX + 0.4);
        P(m, sx, WALL_H, -len / 2 - 0.05, a);
        P(m, sx, WALL_H, len / 2 + 0.05, b);
        P(m, 0, RIDGE_H, len / 2 + 0.05, c);
        P(m, 0, RIDGE_H, -len / 2 - 0.05, e);
        const nUp = new THREE.Vector3(side * (RIDGE_H - WALL_H), wallX + 0.4, 0).transformDirection(m);
        ground.quad(a, b, c, e, i % 2 ? glass : glassDeep, nUp);
        ground.quad(a, b, c, e, glass, nUp.clone().negate());
      }
      // Ferme de fonte (arc en 3 barres) tous les deux segments, lanterne au centre
      if (i % 2 === 0) {
        const z = -len / 2;
        kit.beam(props, m, new THREE.Vector3(wallX, WALL_H, z), new THREE.Vector3(0, RIDGE_H - 0.15, z), 0.16, PARIS.iron);
        kit.beam(props, m, new THREE.Vector3(-wallX, WALL_H, z), new THREE.Vector3(0, RIDGE_H - 0.15, z), 0.16, PARIS.iron);
        kit.beam(props, m, new THREE.Vector3(-wallX, WALL_H - 0.2, z), new THREE.Vector3(wallX, WALL_H - 0.2, z), 0.12, PARIS.iron);
        kit.put(props, m, kit.box, 0, RIDGE_H - 1.3, z, 0.05, 1.6, 0.05, PARIS.iron);
        kit.put(props, m, kit.cone4, 0, RIDGE_H - 2.35, z, 0.38, 0.6, 0.38, 0xffe9a8, Math.PI / 4);
        kit.put(props, m, kit.box, 0, RIDGE_H - 1.95, z, 0.5, 0.12, 0.5, PARIS.gold);
      }
    }
  }

  // Colonnes de fonte (vert sombre, chapiteau doré) : du dallage à la verrière
  for (const pl of pillars) {
    const m = new THREE.Matrix4().makeTranslation(pl.x, pl.y, pl.z);
    kit.put(props, m, kit.cyl, 0, 0.3, 0, 0.62, 0.6, 0.62, PARIS.stoneShade);
    kit.put(props, m, kit.cyl, 0, WALL_H / 2 + 0.3, 0, 0.36, WALL_H - 0.6, 0.36, 0x2f4a3a);
    kit.put(props, m, kit.cyl, 0, 1.2, 0, 0.45, 0.3, 0.45, PARIS.gold);
    kit.put(props, m, kit.cone8, 0, WALL_H - 0.2, 0, 0.75, 0.8, 0.75, PARIS.gold, 0, Math.PI);
    // anneau rouge et blanc de mise en garde (lisible à la vitesse)
    kit.put(props, m, kit.cyl, 0, 2.0, 0, 0.4, 0.5, 0.4, 0xc8323c);
    kit.put(props, m, kit.cyl, 0, 2.5, 0, 0.4, 0.5, 0.4, 0xf8f8f8);
  }

  // Portails (aux deux premières/dernières travées complètes) : piles, entablement, fronton, enseigne
  const portals: THREE.Matrix4[] = [];
  if (firstFull.length > 0) {
    for (const [i, flip] of [
      [firstFull[0], false],
      [firstFull[firstFull.length - 1], true],
    ] as const) {
      const p0 = path[flip ? i + 1 : i];
      const p1 = path[flip ? i : i + 1];
      d.subVectors(p1, p0).setY(0).normalize();
      // repère tourné vers l'extérieur (z = vers le dehors du passage)
      const m = directFrame(p0, d.clone().negate());
      for (const sx of [-1, 1]) {
        kit.put(props, m, kit.box, sx * (wallX + 0.5), (WALL_H + 2) / 2, 0.3, 1.4, WALL_H + 2, 1.4, PARIS.stoneLight);
        kit.put(props, m, kit.box, sx * (wallX + 0.5), WALL_H + 2.3, 0.3, 1.7, 0.6, 1.7, PARIS.stoneShade);
        // globes de lumière
        kit.put(props, m, kit.cyl, sx * (wallX - 0.2), 3.2, 1.2, 0.06, 1.2, 0.06, PARIS.iron);
        kit.put(props, m, kit.dome, sx * (wallX - 0.2), 3.8, 1.2, 0.35, 0.5, 0.35, 0xfff3c4);
      }
      kit.put(props, m, kit.box, 0, WALL_H + 0.6, 0.3, 2 * wallX + 2.6, 1.6, 1.5, PARIS.stoneLight);
      kit.put(props, m, kit.box, 0, WALL_H + 1.55, 0.3, 2 * wallX + 3, 0.3, 1.8, PARIS.stoneShade);
      const ped = new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, WALL_H + 1.7, 0.3));
      kit.gable(props, ped, 2 * wallX + 2.6, 2.2, 1.4, PARIS.stoneLight);
      // arc en plein cintre sous l'entablement (intrados sombre)
      kit.put(props, m, kit.vault, 0, WALL_H - 2.2, 1.0, wallX - 0.2, 2.1, 0.2, PARIS.stoneShade);
      // marquise de verre au-dessus de l'entrée
      kit.put(props, m, kit.box, 0, 4.6, 1.7, 2 * wallX - 1, 0.12, 2.2, 0xcfe6ee);
      for (const sx of [-1, 1]) kit.beam(props, m, new THREE.Vector3(sx * (wallX - 0.8), 5.6, 0.9), new THREE.Vector3(sx * (wallX - 0.8), 4.65, 2.7), 0.08, PARIS.iron);
      portals.push(m);
    }
  }
  return { portals };
}

/**
 * Enseignes « GALERIE DE LA MADELEINE » des deux portails (1 draw call, CanvasTexture). Sous Node (tests),
 * renvoie null : le décor reste lisible par les couleurs.
 */
export function createPassageSigns(portals: THREE.Matrix4[]): THREE.Mesh | null {
  if (typeof document === 'undefined' || portals.length === 0) return null;
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 160;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#1f3a2c';
  g.fillRect(0, 0, 1024, 160);
  g.strokeStyle = '#d4af37';
  g.lineWidth = 10;
  g.strokeRect(10, 10, 1004, 140);
  g.fillStyle = '#f3d27a';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let fs = 92;
  g.font = `bold ${fs}px serif`;
  while (fs > 30 && g.measureText('GALERIE DE LA MADELEINE').width > 940) {
    fs -= 2;
    g.font = `bold ${fs}px serif`;
  }
  g.fillText('GALERIE DE LA MADELEINE', 512, 84);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const geos: THREE.BufferGeometry[] = [];
  const wallX = PARIS_PASSAGE.halfWidth + 0.35;
  for (const m of portals) {
    const w = 2 * wallX + 1.8;
    const pg = new THREE.PlaneGeometry(w, w * (160 / 1024));
    pg.applyMatrix4(new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, WALL_H + 0.6, 1.08)));
    geos.push(pg);
  }
  const merged = new THREE.BufferGeometry();
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let base = 0;
  for (const pg of geos) {
    const p = pg.getAttribute('position');
    const u = pg.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      uv.push(u.getX(i), u.getY(i));
    }
    const ix = pg.getIndex();
    if (ix) for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + base);
    base += p.count;
    pg.dispose();
  }
  merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  merged.setIndex(idx);
  const mesh = new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ map: tex }));
  mesh.name = 'passageSigns';
  return mesh;
}
