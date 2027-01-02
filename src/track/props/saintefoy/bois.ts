/**
 * Sainte-Foy-lès-Lyon : le chemin du bois, raccourci discret. Une trouée dans la palissade de rondins, deux ornières et une
 * lanterne pour tout indice ; lacets de terre entre les talus, mur de soutènement au fond, puis la vieille rue qui remonte
 * entre ses murs de galets et de lierre et ressort à l'étoile de la grande rue, entre deux files de séparateurs.
 */
import * as THREE from 'three';
import type { Steps } from '../../../core/steps';
import { UP, type Mass } from '../caventou/kit';
import type { Bourg } from './bourg';
import { ROUTE, separateurs } from './carrefours';
import { BOIS, BOIS_AXE, BOIS_LONG, BOIS_TERRE, type P2 } from './layout';
import { pan, type Style } from './rues';

/** Écart à l'axe de la piste où commence la terre, et où la chaussée du carrefour prend le relais (m). */
const BORD = 5.5;
const RELAIS = 17;
/** Ligne des clôtures, à droite et à gauche de l'axe (m). */
const LIGNE = BOIS.half + 0.55;
/** Début du mur de soutènement, et du mur de galets de gauche (m). */
const SOUTIEN = BOIS_TERRE - 42;
const GALETS = BOIS_TERRE + 14;

/** Le long des derniers mètres, la rue et ses trottoirs reprennent toute leur largeur. */
export const RETOUR = BOIS_LONG - 48;

const TERRE = [0x86664a, 0x7f6044];
const RUE = [0x7c7a74, 0x777570];
const TALUS = 0x6d7440;
const FEUILLES = [0xb5632a, 0xc98a34, 0x9a4a2a];

const cum: number[] = [0];
for (let i = 1; i < BOIS_AXE.length; i++) cum.push(cum[i - 1] + Math.hypot(BOIS_AXE[i][0] - BOIS_AXE[i - 1][0], BOIS_AXE[i][2] - BOIS_AXE[i - 1][2]));

/** Point du chemin à l'abscisse `u`, à `v` m à droite de l'axe (normale adoucie aux sommets). */
export function surChemin(u: number, v: number, dy = 0): THREE.Vector3 {
  const n = BOIS_AXE.length;
  let i = 0;
  while (i < n - 2 && cum[i + 1] < u) i++;
  const dir = (k: number): P2 => {
    const [a, b] = [BOIS_AXE[Math.max(0, k - 1)], BOIS_AXE[Math.min(n - 1, k + 1)]];
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
    return [(b[0] - a[0]) / l, (b[2] - a[2]) / l];
  };
  const f = (u - cum[i]) / (cum[i + 1] - cum[i]);
  const [a, b, p, q] = [BOIS_AXE[i], BOIS_AXE[i + 1], dir(i), dir(i + 1)];
  return new THREE.Vector3(a[0] + (b[0] - a[0]) * f - (p[1] + (q[1] - p[1]) * f) * v, a[1] + (b[1] - a[1]) * f + dy, a[2] + (b[2] - a[2]) * f + (p[0] + (q[0] - p[0]) * f) * v);
}

/** Éboulis solides, en quinconce : abscisse sur le chemin (m), côté (1 = droite). Tout droit, on les percute. */
export const EBOULIS: readonly (readonly [number, 1 | -1])[] = [[46, 1], [124, -1], [214, 1], [236, -1], [262, 1], [284, -1], [318, 1], [340, -1], [366, 1]];
/** Écart du centre de l'éboulis à l'axe, rayon solide, et écart de la bonne ligne, de l'autre côté (m). */
export const TAS = { v: 2, r: 1.7, ligne: 1.6 } as const;

/** La bonne ligne : elle serpente entre les éboulis. C'est celle que suivent les bots. */
export function ligneBois(): THREE.Vector3[] {
  const noeuds = [[0, 0], [26, 0], ...EBOULIS.map(([u, s]) => [u, -s * TAS.ligne]), [RETOUR - 12, 0], [BOIS_LONG, 0]];
  const ecart = (u: number): number => {
    let i = 0;
    while (i < noeuds.length - 2 && noeuds[i + 1][0] < u) i++;
    const [[a, v], [b, w]] = [noeuds[i], noeuds[i + 1]];
    return v + ((w - v) * (1 - Math.cos(Math.PI * Math.min(1, (u - a) / (b - a))))) / 2;
  };
  return BOIS_AXE.map((_, i) => surChemin(cum[i], ecart(cum[i])));
}

/** Dessine les éboulis (pierres claires, piquet orange côté passage) et rend leurs cylindres solides. */
export function eboulis(m: Mass): { position: THREE.Vector3; radius: number }[] {
  return EBOULIS.map(([u, s]) => {
    for (const [du, v, r, h] of [[-0.5, 1.4, 1.15, 0.9], [0.7, 2.3, 1.25, 1.2], [-0.4, 3.1, 1, 1.4]] as const) {
      const p = surChemin(u + du, s * v, 0.1);
      m.add(new THREE.IcosahedronGeometry(1, 0), new THREE.Matrix4().makeRotationY(u + v).scale(new THREE.Vector3(r, h, r)).setPosition(p), [0xd9ccb0, 0xc4b596, 0xe6dcc4][Math.round(v) % 3]);
    }
    m.tube(surChemin(u - 1.1, s * 0.6, 0), surChemin(u - 1.1, s * 0.6, 1.5), 0.1, 0xf07a22, 4);
    return { position: surChemin(u, s * TAS.v), radius: TAS.r };
  });
}

export function* buildBois(t: Bourg): Steps<void> {
  const lat = (p: THREE.Vector3): number => Math.abs(t.spline.lateralOf(p.x, p.z));
  /** Abscisses où la colonne `v` quitte la piste, puis rejoint le carrefour. */
  const bouts = (v: number, d0: number, d1: number): [number, number] => {
    let [a, b] = [0, BOIS_LONG];
    while (a < 30 && lat(surChemin(a, v)) < d0) a += 0.25;
    while (b > BOIS_LONG - 60 && lat(surChemin(b, v)) < d1) b -= 0.25;
    return [a, b];
  };
  const rows = Math.round(BOIS_LONG / 3.5);
  /** Bande entre deux écarts à l'axe, `dy` au-dessus du chemin. */
  const bande = (m: Mass, v0: number, v1: number, dy: number, color: (u: number, k: number) => number, d0 = BORD, d1 = RELAIS, from = 0, to = BOIS_LONG): void => {
    const [[a0, b0], [a1, b1]] = [bouts(v0, d0, d1), bouts(v1, d0, d1)];
    for (let k = 0; k < rows; k++) {
      const [u, w] = [(BOIS_LONG * k) / rows, (BOIS_LONG * (k + 1)) / rows];
      if (w < from || u > to) continue;
      const c = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));
      const q = [surChemin(c(u, a0, b0), v0, dy), surChemin(c(w, a0, b0), v0, dy), surChemin(c(w, a1, b1), v1, dy), surChemin(c(u, a1, b1), v1, dy)];
      for (const tri of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]])
        if (tri[0].distanceTo(tri[1]) > 0.02 && tri[1].distanceTo(tri[2]) > 0.02 && tri[0].distanceTo(tri[2]) > 0.02) m.poly(tri, color(u, k), UP, 'rough');
    }
  };
  // ---- sol : trace roulée, bords de sous-bois, talus jusqu'au relief
  bande(t.soil, -BOIS.trace, BOIS.trace, 0.03, (u, k) => (u < BOIS_TERRE ? TERRE : RUE)[k % 2]);
  yield;
  for (const s of [-1, 1]) {
    bande(t.soil, s * BOIS.trace, s * 4.1, 0.03, (u, k) => (u < BOIS_TERRE ? [0x6c6b3c, 0x75683f][k % 2] : u > RETOUR ? RUE[k % 2] : [0x7d8350, 0x86845c][k % 2]));
    for (let k = 0; k < rows && (BOIS_LONG * (k + 1)) / rows < RETOUR; k++) {
      const q = [k, k + 1].map((i) => {
        const u = (BOIS_LONG * i) / rows;
        const [a, b] = [surChemin(u, s * 4.1, 0.03), surChemin(u, s * 6.2)];
        b.y = t.ground(b.x, b.z) + 0.02;
        return [a, b];
      });
      if (q.flat().some((p) => t.toTrack(p.x, p.z) < 8)) continue;
      t.soil.poly([q[0][0], q[1][0], q[1][1]], TALUS, UP, 'rough');
      t.soil.poly([q[0][0], q[1][1], q[0][1]], TALUS, UP, 'rough');
    }
    // ornières : elles mordent à peine sur la chaussée
    bande(t.paint, s * 0.55, s * 1.05, 0.09, () => 0x644a33, 4.5, RELAIS, 0, BOIS_TERRE + 10);
    yield;
  }

  // la chaussée du carrefour passe sur les vieux trottoirs, jusqu'à la piste
  for (const s of [-1, 1]) bande(t.paint, 0, s * (BOIS.half - 0.1), 0.08, () => ROUTE, 999, BORD, BOIS_LONG - 30);

  yield;

  // ---- bords
  const cloture = (u: number, w: number, s: number, style: Style, k: number): void => {
    const [a, b, o] = [surChemin(u, s * LIGNE), surChemin(w, s * LIGNE), surChemin((u + w) / 2, 0)];
    pan(t.face([a.x, a.z], [b.x, b.z], [o.x, o.z], Math.min(a.y, b.y) - 0.12), Math.hypot(a.x - b.x, a.z - b.z), style, k, 4);
  };
  for (const s of [-1, 1]) {
    for (let k = 0; k < rows; k++) {
      const [u, w] = [(BOIS_LONG * k) / rows, (BOIS_LONG * (k + 1)) / rows];
      const ends = [surChemin(u, s * LIGNE), surChemin(w, s * LIGNE)];
      const d = Math.min(...ends.map(lat), ...ends.map((p) => t.toTrack(p.x, p.z)));
      if (u < BOIS_LONG / 2 && d < 9) continue;
      if (u > BOIS_LONG / 2 && d < 24) {
        // le carrefour : séparateurs jusqu'au bord de la piste
        if (d < 7.05) continue;
        const o = surChemin((u + w) / 2, 0);
        separateurs(t, [ends[0].x, ends[0].z], [ends[1].x, ends[1].z], [o.x, o.z], Math.min(ends[0].y, ends[1].y), k);
      } else if (u > (s < 0 ? GALETS : BOIS_TERRE + 52)) cloture(u, w, s, 'galets', k);
      else if (u > SOUTIEN + (s > 0 ? 18 : 0)) cloture(u, w, s, s > 0 && u > BOIS_TERRE ? 'lierre' : 'soutien', k);
      else {
        const p = surChemin((u + w) / 2, s * (LIGNE + 0.8));
        const r = (Math.sin(k * 12.9 + s * 4.1) + 1) / 2;
        if (k % 4 === (s > 0 ? 0 : 2)) {
          const [a, b] = [surChemin(u - 1, s * (LIGNE + 0.55), 0.25), surChemin(w + 1, s * (LIGNE + 0.7), 0.25)];
          t.mass.tube(a, b, 0.3, r > 0.5 ? 0x6f5740 : 0x7d6348, 5);
        } else if (k % 5 === 1) t.bush(p.x, p.y + 0.25, p.z, 0.9, 0.75, 0.8, 0x8f8a80);
        else t.bush(p.x, p.y + 0.3, p.z, 1.4, 0.75 + r * 0.5, 1, [0x3f6b35, 0x547d3c, 0x6c7a3a][k % 3]);
      }
    }
  }

  yield;

  // ---- l'entrée : vantail de rondins entrouvert, lanterne au poteau, feuilles mortes
  const [ud, ug] = [bouts(LIGNE, 7.5, RELAIS)[0], bouts(-LIGNE, 7.5, RELAIS)[0]];
  const [gond, bout] = [surChemin(ud, LIGNE), surChemin(ud + 2.8, BOIS.half + 0.2)];
  const face = surChemin(ud - 3, 0);
  t.mass.keep(() => {
    pan(t.face([gond.x, gond.z], [bout.x, bout.z], [face.x, face.z], gond.y), gond.distanceTo(bout), 'rondins', 0, 1);
    for (const [u, v] of [[ud, LIGNE], [ug, -LIGNE]] as const) t.mass.tube(surChemin(u, v, -0.3), surChemin(u, v, 1.35), 0.14, 0x76583b, 5);
    const l = surChemin(ug, -LIGNE, 1.5);
    t.box(l.x, l.y, l.z, 0.24, 0.32, 0.24, 0.4, 0xffd98a);
    t.box(l.x, l.y + 0.2, l.z, 0.32, 0.07, 0.32, 0.4, 0x3a3e45);
  });
  for (let i = 0; i < 46; i++) {
    const [a, b] = [Math.abs(Math.sin(i * 12.9898) * 43758.5) % 1, Math.abs(Math.sin(i * 78.233) * 12543.1) % 1];
    const u = 4.5 + a * a * 60;
    const p = surChemin(u, (b - 0.5) * 6.4, 0.11);
    if (lat(p) < BORD) continue;
    const q = (k: number): THREE.Vector3 => new THREE.Vector3(p.x + 0.24 * Math.cos(i + k), p.y, p.z + 0.24 * Math.sin(i + k));
    t.paint.poly([q(0), q(1.7), q(3.6)], FEUILLES[i % 3], UP);
  }
  // deux arbres encadrent la trouée, d'autres serrent les lacets
  for (const [u, v, s] of [[13, 6, 1.2], [12, -6.3, 1.1], [24, 6.4, 1], [30, -6.2, 1.15], [52, 6.4, 1.1], [64, -6.4, 1], [88, 7, 1.2], [118, -6.8, 1.05], [133, 6.6, 1.1]] as const) {
    const p = surChemin(u, v);
    if (t.toTrack(p.x, p.z) > 9) t.bare.push({ x: p.x, z: p.z, yaw: u, s, sy: s * 1.15, y: t.ground(p.x, p.z) - 0.2 });
  }
}

/** Aucune couronne au-dessus du chemin. Après coup, pour ne pas changer le tirage des autres arbres. */
export function degageBois(t: Bourg): void {
  for (const l of [t.trees, t.bare, t.cypress, t.cedars])
    for (let i = l.length - 1; i >= 0; i--) if (t.horsBois(l[i].x, l[i].z) < (l === t.bare ? 1.2 : 3.8 * (l[i].s ?? 1))) l.splice(i, 1);
}
