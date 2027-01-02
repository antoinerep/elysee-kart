/**
 * Indices de raccourci — vocabulaire visuel commun aux 7 circuits (retour PO : « il faut des
 * raccourcis avec des indices pour les trouver »).
 *
 *  1. Fil d'Ariane : 5–7 « tracts dorés » flottants qui tournent et scintillent, de la piste vers
 *     l'entrée puis le long du raccourci. Ramassables à titre cosmétique (`touch`) : ils
 *     disparaissent puis réapparaissent, sans aucun effet de jeu.
 *  2. Brèche signalée : le mur bas s'ouvre à l'entrée (`carveWalls`, visuel seulement), deux
 *     poteaux, panneau chevron « ? », cônes et rubalise tricolore ; chemin de terre visible quand
 *     le tracé quitte la chaussée.
 *  3. Indice thématique local (`theme`) : pancarte électorale (essai), panneau de randonnée (Lille),
 *     plaque de rue (Paris), cairn + balise jaune (Monistrol), enseignes pour Lyon/Hambourg/Rome.
 *  4. Scintillement d'entrée : sprite additif pulsant (sans brouillard), lisible à 60 m.
 *
 * Budget : 3 draw calls par raccourci (décor fusionné + tracts instanciés + sprite).
 * Le texte des panneaux vient d'un atlas canvas (navigateur) ; sous Node (tests) le décor reste
 * en couleurs de sommets. Aucune allocation dans `update` / `touch`.
 *
 * Usage (dans `cities/<id>.ts`, après la construction du décor) :
 *   const hints = buildShortcutHints(track, { entryT, side: 'right', entryLateral: 11, pathPoints, theme: 'lille' });
 *   installShortcutHints(track, [hints]);   // ajoute à root, branche update, remplit shortcuts / touchShortcuts
 */
import * as THREE from 'three';
import { runSteps, type Steps } from '../core/steps';
import type { GroundHit, ShortcutInfo, TrackData, TrackProjection } from '../core/types';
import { KART_RADIUS } from '../physics/tuning';
import { appendShortcutPadMeshes, inShortcutPad, resolveShortcutPads, type ResolvedShortcutPad, type ShortcutPadSpec } from './shortcutPads';

export type { ShortcutInfo } from '../core/types';

export interface ShortcutHintSpec {
  /** t (0..1) de la ligne centrale au niveau de l'entrée. */
  entryT: number;
  /** Côté de la piste où se trouve l'entrée (sens de la course). */
  side: 'left' | 'right';
  /** |latéral| (m) du point d'entrée (bord de route, bas-côté ou mur). */
  entryLateral: number;
  /** Polyligne du raccourci, de l'entrée (index 0) à la sortie (dernier), en coordonnées monde. */
  pathPoints: THREE.Vector3[];
  /** 'test' | 'lille' | 'paris' | 'monistrol' | 'lyon' | 'hambourg' | 'rome' (autre → panneau générique). */
  theme?: string;
  /** Nom affiché (défaut : selon le thème). */
  name?: string;
  /** t de sortie (défaut : projection du dernier point). */
  exitT?: number;
  /** Texte de l'indice thématique (défaut : selon le thème). */
  hintText?: string;
  /** Nombre de tracts dorés (5–7, défaut 6). */
  tractCount?: number;
  /** Ouvre visuellement les murs bas le long du tracé (défaut true). */
  carveWalls?: boolean;
  /** Ruban de terre sous le tracé hors chaussée (défaut true). */
  dirtPath?: boolean;
  /** Largeur du ruban de terre (m, défaut 3.2). */
  dirtWidth?: number;
  /** Deux couleurs alternées du ruban (défaut : terre). Ex. pierre (escaliers), eau (lit de ruisseau). */
  pathColors?: [number, number];
  /**
   * Couloir physique installé par `installShortcutCorridor` (optionnel) : l'ouverture des murs utilise
   * alors la projection d'origine du circuit (celle du couloir fausserait le latéral).
   */
  corridor?: ShortcutCorridor;
}

export interface ShortcutHints {
  /** Racine des 3 maillages (à ajouter sous `track.root`). */
  root: THREE.Group;
  /** Animation (rotation/scintillement des tracts, pulsation du sprite, réapparition). */
  update(dt: number, time: number): void;
  info: ShortcutInfo;
  /** Ramasse les tracts proches de `p` (cosmétique) ; vrai si `p` suit le tracé du raccourci. */
  touch(p: THREE.Vector3): boolean;
}

/** Thèmes connus : nom par défaut et texte de l'indice. */
const THEMES: Record<string, { name: string; text: string; sub: string }> = {
  test: { name: "Chemin de l'épingle", text: 'Raccourci ?', sub: 'VOTEZ  TERRE' },
  lille: { name: 'Douves de la Citadelle', text: 'Par les douves', sub: 'GR Citadelle' },
  paris: { name: 'Galerie de la Madeleine', text: 'Galerie de la Madeleine', sub: '8e Arrt' },
  monistrol: { name: 'Lit du ruisseau', text: 'Par le ruisseau', sub: 'Sentier balisé' },
  lyon: { name: 'Traboule', text: 'Traboule', sub: 'Passage' },
  hambourg: { name: 'Abkürzung', text: 'Abkürzung', sub: 'Speicherstadt' },
  rome: { name: 'Scorciatoia', text: 'Scorciatoia', sub: 'Vicolo' },
  venise: { name: 'Calle stretta', text: 'Calle stretta', sub: 'Sottoportego' },
  marseille: { name: 'Escaliers du Panier', text: 'Par les escaliers', sub: 'Le Panier' },
  bruxelles: { name: 'Galeries royales Saint-Hubert', text: 'Par les Galeries', sub: 'Passage couvert' },
  repas: { name: 'Sous la baguette', text: 'Par la baguette', sub: 'Miettes de l\u2019État' },
  chambre: { name: 'Sous le lit', text: 'Sous le lit', sub: 'Chut !' },
  caventou: { name: 'Allée de la résidence', text: 'Par l’allée', sub: 'Vers le parking' },
  saintquentin: { name: 'Allée du parking', text: 'Par le parking', sub: 'Vers la place' },
  saintefoy: { name: 'Passage du chantier', text: 'Par le chantier', sub: 'Vers le parking' },
  musee: { name: 'Derrière le tableau', text: 'Derrière le tableau', sub: 'Porte dérobée' },
  stade: { name: 'Par la friterie', text: 'Par la friterie', sub: 'Sans sauce' },
  stadtpark: { name: 'Waldweg', text: 'Waldweg', sub: 'Stadtpark' },
};

/** Constantes visuelles (pas de gameplay). */
const TRACT_PICK_RADIUS = 2.6;
const TRACT_RESPAWN = 7;
const TRACT_HOVER = 1.4;
const SPARKLE_SIZE = 4.2;
const PATH_TOUCH_RADIUS = 4;

// ---------------------------------------------------------------------------
// Batch local (position / normale / couleur / uv) : l'atlas de texte partage le draw call du décor
// ---------------------------------------------------------------------------

/** UV du texel blanc de l'atlas (décor non texturé). */
const UV_WHITE: readonly [number, number] = [8 / 512, 8 / 256]; // texel blanc en bas à gauche du canvas (flipY)

class HintBatch {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly col: number[] = [];
  readonly uv: number[] = [];

  /** Géométrie Three transformée, couleur uniforme, UV du texel blanc. */
  add(geo: THREE.BufferGeometry, m: THREE.Matrix4, color: number): void {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(m);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const c = new THREE.Color(color);
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.col.push(c.r, c.g, c.b);
      this.uv.push(UV_WHITE[0], UV_WHITE[1]);
    }
    g.dispose();
  }

  /** Quad a-b-c-d (sens trigo vu depuis `normal`) avec UV explicites [u0,v0,u1,v1] (a=(u0,v0), c=(u1,v1)). */
  quad(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    normal: THREE.Vector3,
    color: number,
    uvr: readonly [number, number, number, number] = [UV_WHITE[0], UV_WHITE[1], UV_WHITE[0], UV_WHITE[1]],
  ): void {
    const col = new THREE.Color(color);
    const [u0, v0, u1, v1] = uvr;
    const verts: Array<[THREE.Vector3, number, number]> = [
      [a, u0, v0],
      [b, u1, v0],
      [c, u1, v1],
      [a, u0, v0],
      [c, u1, v1],
      [d, u0, v1],
    ];
    // Corrige l'ordre si la face ne regarde pas `normal`.
    const e1 = new THREE.Vector3().subVectors(b, a);
    const e2 = new THREE.Vector3().subVectors(c, a);
    const flip = e1.cross(e2).dot(normal) < 0;
    const order = flip ? [0, 2, 1, 3, 5, 4] : [0, 1, 2, 3, 4, 5];
    for (const k of order) {
      const [p, u, v] = verts[k];
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(normal.x, normal.y, normal.z);
      this.col.push(col.r, col.g, col.b);
      this.uv.push(u, v);
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  }
}

// ---------------------------------------------------------------------------
// Textures
// ---------------------------------------------------------------------------

let toonGradient: THREE.DataTexture | null = null;
function gradient(): THREE.DataTexture {
  if (!toonGradient) {
    const tex = new THREE.DataTexture(new Uint8Array([95, 95, 95, 255, 180, 180, 180, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    toonGradient = tex;
  }
  return toonGradient;
}

let sparkleTex: THREE.DataTexture | null = null;
/** Étoile à 4 branches + halo (DataTexture : fonctionne aussi sous Node). */
function sparkleTexture(): THREE.DataTexture {
  if (sparkleTex) return sparkleTex;
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = (x + 0.5) / n - 0.5;
      const v = (y + 0.5) / n - 0.5;
      const r = Math.hypot(u, v) * 2;
      const halo = Math.max(0, 1 - r) ** 2.2;
      const ray = Math.max(0, 1 - r) * (Math.exp(-Math.abs(u) * 40) + Math.exp(-Math.abs(v) * 40));
      const a = Math.min(1, halo * 0.9 + ray * 0.9);
      const o = (y * n + x) * 4;
      data[o] = 255;
      data[o + 1] = Math.round(220 + 35 * a);
      data[o + 2] = Math.round(120 + 135 * a * a);
      data[o + 3] = Math.round(255 * a);
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sparkleTex = tex;
  return tex;
}

/** Régions de l'atlas (pixels du canvas 512×256). */
const ATLAS = {
  chevron: [0, 0, 128, 128] as const,
  text: [128, 0, 512, 128] as const,
  sub: [64, 160, 512, 224] as const,
};
function atlasUv(r: readonly [number, number, number, number]): [number, number, number, number] {
  // CanvasTexture : flipY ⇒ haut du canvas = v 1. Retour [u0, v0 (bas), u1, v1 (haut)].
  return [r[0] / 512, 1 - r[3] / 256, r[2] / 512, 1 - r[1] / 256];
}

/** Atlas texte (navigateur uniquement) : panneau « ? » à chevrons, texte de l'indice, sous-titre. */
function createAtlas(theme: string, text: string, sub: string): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 256;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 512, 256);
  // Panneau chevron « ? » : fond jaune, chevrons noirs, point d'interrogation
  g.fillStyle = '#ffd21f';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#1b1b1b';
  for (const x0 of [14, 44]) {
    g.beginPath();
    g.moveTo(x0, 22);
    g.lineTo(x0 + 22, 64);
    g.lineTo(x0, 106);
    g.lineTo(x0 + 14, 106);
    g.lineTo(x0 + 36, 64);
    g.lineTo(x0 + 14, 22);
    g.closePath();
    g.fill();
  }
  g.font = 'bold 84px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#c8102e';
  g.fillText('?', 100, 68);
  // Texte de l'indice (style selon le thème)
  const styles: Record<string, { bg: string; fg: string; border: string; font: string }> = {
    test: { bg: '#fbf8f0', fg: '#1d4fbf', border: '#e63946', font: 'bold 54px sans-serif' },
    lille: { bg: '#8a5a36', fg: '#fff6e0', border: '#5e3b22', font: 'bold 50px serif' },
    paris: { bg: '#1f3f8f', fg: '#ffffff', border: '#2f7d4f', font: 'bold 40px sans-serif' },
    monistrol: { bg: '#7a5a3a', fg: '#ffe14d', border: '#4e3923', font: 'bold 50px sans-serif' },
    venise: { bg: '#f6f1e4', fg: '#1b1b1b', border: '#8c2f22', font: 'bold 46px serif' }, // nizioleto peint
    marseille: { bg: '#f7f4ec', fg: '#1d4f7c', border: '#2f9ad8', font: 'bold 46px sans-serif' },
    repas: { bg: '#fdfcf8', fg: '#7a1424', border: '#d9b45a', font: 'bold 48px serif' }, // carton de menu
    chambre: { bg: '#ffffff', fg: '#23408e', border: '#d8323c', font: 'bold 56px cursive' }, // étiquette d'écolier
    saintquentin: { bg: '#24476b', fg: '#ffffff', border: '#e9e2cf', font: 'bold 44px sans-serif' },
    saintefoy: { bg: '#f2b52b', fg: '#22252a', border: '#22252a', font: 'bold 46px sans-serif' }, // panneau de chantier
    caventou: { bg: '#223a78', fg: '#ffffff', border: '#e8e8e4', font: 'bold 44px sans-serif' },
    musee: { bg: '#7c1824', fg: '#ffe08a', border: '#f0b93a', font: 'bold 36px Georgia, serif' }, // cartel doré
    stade: { bg: '#ffc93f', fg: '#c3202e', border: '#c3202e', font: 'bold 46px sans-serif' }, // enseigne de la friterie
    stadtpark: { bg: '#2f5d3a', fg: '#ffffff', border: '#f1efe6', font: 'bold 54px sans-serif' }, // panneau de parc
    antique: { bg: '#fbf0d6', fg: '#b2321f', border: '#b2321f', font: 'bold 40px serif' }, // enseigne peinte
  };
  const st = styles[theme] ?? { bg: '#2a2f3a', fg: '#ffd21f', border: '#ffd21f', font: 'bold 50px sans-serif' };
  g.fillStyle = st.border;
  g.fillRect(128, 0, 384, 128);
  g.fillStyle = st.bg;
  g.fillRect(136, 8, 368, 112);
  g.fillStyle = st.fg;
  g.font = st.font;
  let fs = parseInt(st.font.replace(/\D+/g, ' ').trim(), 10) || 50;
  const label = theme === 'paris' ? text : `${text} \u2192`;
  while (fs > 18) {
    g.font = st.font.replace(/\d+px/, `${fs}px`);
    if (g.measureText(label).width <= 350) break;
    fs -= 2;
  }
  g.fillText(label, 320, 66);
  // Sous-titre (bandeau)
  g.fillStyle = theme === 'test' ? '#e63946' : '#ffd21f';
  g.fillRect(64, 160, 448, 64);
  g.fillStyle = theme === 'test' ? '#ffffff' : '#1b1b1b';
  g.font = 'bold 40px sans-serif';
  g.fillText(sub, 288, 194);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---------------------------------------------------------------------------
// Murs : ouverture visuelle
// ---------------------------------------------------------------------------

/**
 * Ouvre visuellement les murs bas (maillage `structures` de TrackBuilder) à moins de `radius` m
 * des `points` : triangles de la bande des murs (|lat| ∈ [W − 0.3, W + 0.8]) rendus dégénérés.
 * N'affecte pas la physique (la butée du Kart dépend de `project`). Renvoie le nombre de triangles retirés.
 */
export function carveWalls(
  track: TrackData,
  points: THREE.Vector3[],
  radius = 4,
  project: (p: THREE.Vector3) => TrackProjection = (p) => track.project(p),
): number {
  const mesh = track.root.getObjectByName('structures') as THREE.Mesh | undefined;
  if (!mesh || !mesh.isMesh || points.length === 0) return 0;
  const geo = mesh.geometry;
  if (geo.index) return 0;
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const W = track.wallHalfWidth;
  const r2 = radius * radius;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  const c = new THREE.Vector3();
  let removed = 0;
  for (let i = 0; i + 2 < pos.count; i += 3) {
    c.set(
      (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3,
      (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3,
      (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3,
    );
    if (c.x < minX - radius || c.x > maxX + radius || c.z < minZ - radius || c.z > maxZ + radius) continue;
    let near = false;
    for (const p of points) {
      if ((p.x - c.x) ** 2 + (p.z - c.z) ** 2 < r2) {
        near = true;
        break;
      }
    }
    if (!near) continue;
    const lat = Math.abs(project(c).lateral);
    if (lat < W - 0.3 || lat > W + 0.8) continue;
    for (let k = 1; k < 3; k++) pos.setXYZ(i + k, pos.getX(i), pos.getY(i), pos.getZ(i));
    removed++;
  }
  if (removed > 0) pos.needsUpdate = true;
  return removed;
}

// ---------------------------------------------------------------------------
// Construction
// ---------------------------------------------------------------------------

const _up = new THREE.Vector3(0, 1, 0);

/** Échantillonne une polyligne à intervalles d'abscisse réguliers. */
function resample(pts: THREE.Vector3[], count: number, from = 0, to = 1): THREE.Vector3[] {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  const total = cum[cum.length - 1];
  const out: THREE.Vector3[] = [];
  for (let k = 0; k < count; k++) {
    const d = total * (from + ((to - from) * (count === 1 ? 0.5 : k)) / Math.max(1, count - 1));
    let i = 1;
    while (i < cum.length - 1 && cum[i] < d) i++;
    const f = (d - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
    out.push(pts[i - 1].clone().lerp(pts[i], Math.min(1, Math.max(0, f))));
  }
  return out;
}

/** Construit les indices visuels d'un raccourci (3 draw calls). */
export function buildShortcutHints(track: TrackData, spec: ShortcutHintSpec): ShortcutHints {
  return runSteps(hintSteps(track, spec));
}

/** `buildShortcutHints`, par étapes. */
export function* hintSteps(track: TrackData, spec: ShortcutHintSpec): Steps<ShortcutHints> {
  // propres à cette construction : une autre peut avancer entre deux étapes (core/steps.ts)
  const _m = new THREE.Matrix4();
  const _s = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _p = new THREE.Vector3();
  if (spec.pathPoints.length < 2) throw new Error('buildShortcutHints : pathPoints doit contenir au moins 2 points');
  const themeId = spec.theme ?? 'generic';
  const theme = THEMES[themeId] ?? { name: 'Raccourci', text: spec.hintText ?? 'Raccourci', sub: '?' };
  const text = spec.hintText ?? theme.text;
  const sideSign = spec.side === 'right' ? 1 : -1;
  const R = track.roadHalfWidth;
  const W = track.wallHalfWidth;

  const groundY = (x: number, z: number, fallback: number): number => {
    const g = track.sampleGround(x, z);
    return g ? g.height : fallback;
  };
  const path = spec.pathPoints.map((p) => new THREE.Vector3(p.x, groundY(p.x, p.z, p.y), p.z));
  const entry = path[0].clone();
  const exit = path[path.length - 1].clone();
  const exitT = spec.exitT ?? track.project(exit).t;

  // Repère de piste à l'entrée (centre, tangente, droite).
  const curve = track.centerline;
  const center = curve.getPointAt(((spec.entryT % 1) + 1) % 1);
  const tan = curve.getTangentAt(((spec.entryT % 1) + 1) % 1).setY(0).normalize();
  const right = new THREE.Vector3(-tan.z, 0, tan.x);
  const out = right.clone().multiplyScalar(sideSign);
  const back = tan.clone().negate();

  const info: ShortcutInfo = { name: spec.name ?? theme.name, entryT: spec.entryT, exitT, entry, exit, path };

  // --- Ouverture des murs le long du tracé (là où il franchit la bande des murs)
  if (spec.carveWalls !== false) {
    const dense: THREE.Vector3[] = [];
    for (let i = 0; i < path.length - 1; i++) {
      const n = Math.max(1, Math.ceil(path[i].distanceTo(path[i + 1]) / 1.5));
      for (let k = 0; k < n; k++) dense.push(path[i].clone().lerp(path[i + 1], k / n));
    }
    dense.push(exit.clone());
    const proj = spec.corridor ? spec.corridor.baseProject : (p: THREE.Vector3): TrackProjection => track.project(p);
    const crossing = dense.filter((p) => Math.abs(proj(p).lateral) > W - 2.5);
    carveWalls(track, crossing, 3.6, proj);
  }

  const batch = new HintBatch();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const cone = new THREE.ConeGeometry(1, 1, 8);
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 8);
  const ico = new THREE.IcosahedronGeometry(1, 0);
  /** Place une primitive : position monde, base (x = `xAxis` horizontal), échelle. */
  const put = (geo: THREE.BufferGeometry, pos: THREE.Vector3, xAxis: THREE.Vector3, sx: number, sy: number, sz: number, color: number, tilt = 0): void => {
    const z = new THREE.Vector3().crossVectors(xAxis, _up).normalize();
    _m.makeBasis(xAxis.clone().normalize(), _up, z);
    if (tilt !== 0) _m.multiply(new THREE.Matrix4().makeRotationZ(tilt));
    _m.scale(_s.set(sx, sy, sz));
    _m.setPosition(pos);
    batch.add(geo, _m, color);
  };
  /** Panneau plat texturé (face = `normal` horizontal), centre `c`, largeur w, hauteur h. */
  const panel = (c: THREE.Vector3, normal: THREE.Vector3, w: number, h: number, uvr: [number, number, number, number], color = 0xffffff): void => {
    const xr = new THREE.Vector3().crossVectors(_up, normal).normalize(); // droite vue de face
    const hw = w / 2;
    const hh = h / 2;
    const a = c.clone().addScaledVector(xr, -hw).addScaledVector(_up, -hh);
    const b = c.clone().addScaledVector(xr, hw).addScaledVector(_up, -hh);
    const cc = c.clone().addScaledVector(xr, hw).addScaledVector(_up, hh);
    const d = c.clone().addScaledVector(xr, -hw).addScaledVector(_up, hh);
    batch.quad(a, b, cc, d, normal, color, uvr);
    // dos neutre
    const nb = normal.clone().negate();
    const off = normal.clone().multiplyScalar(-0.06);
    batch.quad(a.clone().add(off), b.clone().add(off), cc.clone().add(off), d.clone().add(off), nb, 0x8d949b);
  };
  const at = (p: THREE.Vector3, dy = 0): THREE.Vector3 => new THREE.Vector3(p.x, groundY(p.x, p.z, p.y) + dy, p.z);

  // --- 2. Brèche : poteaux de part et d'autre de l'entrée, perpendiculaires au tracé
  const dir0 = new THREE.Vector3().subVectors(path[Math.min(path.length - 1, 1)], path[0]).setY(0).normalize();
  const perp = new THREE.Vector3(-dir0.z, 0, dir0.x);
  const gapHalf = 2.8;
  const postA = entry.clone().addScaledVector(perp, gapHalf);
  const postB = entry.clone().addScaledVector(perp, -gapHalf);
  // aval = poteau le plus loin dans le sens de la course
  const down = postA.clone().sub(entry).dot(tan) >= 0 ? postA : postB;
  const upst = down === postA ? postB : postA;
  for (const p of [postA, postB]) {
    put(cyl, at(p, 0.9), tan, 0.16, 1.8, 0.16, 0xf4f1e8);
    put(box, at(p, 1.85), tan, 0.45, 0.18, 0.45, 0xe63946);
  }
  // Rubalise tricolore : de chaque poteau vers l'extérieur de la brèche, le long du bord
  const tape = (from: THREE.Vector3, dirv: THREE.Vector3, len: number): void => {
    const seg = 0.9;
    const n = Math.max(1, Math.round(len / seg));
    const cols = themeId === 'antique' ? [0xc43c2c, 0xfbf0d6, 0xf0b62e] : [0x1d4fbf, 0xf8f8f8, 0xe63946];
    for (let k = 0; k < n; k++) {
      const a = from.clone().addScaledVector(dirv, k * seg + seg / 2);
      const y = groundY(a.x, a.z, from.y) + 0.85 - 0.12 * Math.sin((Math.PI * (k + 0.5)) / n);
      put(box, new THREE.Vector3(a.x, y, a.z), dirv, seg, 0.12, 0.03, cols[k % 3]);
    }
    const end = from.clone().addScaledVector(dirv, n * seg);
    put(cyl, at(end, 0.5), tan, 0.08, 1.0, 0.08, 0xf4f1e8);
  };
  tape(down, tan, 5.4);
  tape(upst, back, 5.4);
  // Cônes de chantier (orange, bande blanche) en entonnoir vers la brèche, côté piste
  for (const [base, dirv] of [
    [upst, back],
    [down, tan],
  ] as const) {
    for (let k = 0; k < 3; k++) {
      const p = base.clone().addScaledVector(dirv, 1.6 + k * 2.2).addScaledVector(out, -0.6 - k * 0.5);
      const g = at(p);
      if (themeId === 'antique') {
        // Rome antique : petites torches au lieu des cônes
        put(box, g.clone().setY(g.y + 0.35), tan, 0.1, 0.7, 0.1, 0x8a5a34);
        put(cone, g.clone().setY(g.y + 0.9), tan, 0.2, 0.5, 0.2, 0xff8a1a);
        continue;
      }
      put(box, g.clone().setY(g.y + 0.03), tan, 0.55, 0.06, 0.55, 0x1b1b1b);
      put(cone, g.clone().setY(g.y + 0.42), tan, 0.24, 0.8, 0.24, 0xff7a1a);
      put(cyl, g.clone().setY(g.y + 0.47), tan, 0.15, 0.12, 0.15, 0xffffff);
    }
  }
  // Panneau chevron « ? » au poteau aval, face aux karts qui arrivent (légèrement tourné vers la route)
  {
    const face = back.clone().addScaledVector(out, -0.35).normalize();
    const base = down.clone().addScaledVector(out, 0.9).addScaledVector(tan, 0.6);
    put(cyl, at(base, 1.4), tan, 0.08, 2.8, 0.08, 0x8d949b);
    panel(at(base, 2.75).addScaledVector(face, 0.1), face, 1.6, 1.6, atlasUv(ATLAS.chevron), 0xffffff);
  }

  // --- Ruban de terre sous le tracé (hors chaussée)
  if (spec.dirtPath !== false) {
    const hw = (spec.dirtWidth ?? 3.2) / 2;
    const dirt = spec.pathColors ?? [0x8a6a45, 0x7c5e3c];
    const dense: THREE.Vector3[] = [];
    for (let i = 0; i < path.length - 1; i++) {
      const n = Math.max(1, Math.ceil(path[i].distanceTo(path[i + 1]) / 2));
      for (let k = 0; k < n; k++) dense.push(path[i].clone().lerp(path[i + 1], k / n));
    }
    dense.push(exit.clone());
    const baseProj = spec.corridor ? spec.corridor.baseProject : (p: THREE.Vector3): TrackProjection => track.project(p);
    const onRoad = dense.map((p) => Math.abs(baseProj(p).lateral) <= R - 0.3);
    for (let i = 0; i < dense.length - 1; i++) {
      if (onRoad[i] && onRoad[i + 1]) continue;
      const a = dense[i];
      const b = dense[i + 1];
      const d = new THREE.Vector3().subVectors(b, a).setY(0).normalize();
      const n = new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(hw);
      const ya = groundY(a.x, a.z, a.y) + 0.05;
      const yb = groundY(b.x, b.z, b.y) + 0.05;
      batch.quad(
        new THREE.Vector3(a.x - n.x, ya, a.z - n.z),
        new THREE.Vector3(b.x - n.x, yb, b.z - n.z),
        new THREE.Vector3(b.x + n.x, yb, b.z + n.z),
        new THREE.Vector3(a.x + n.x, ya, a.z + n.z),
        _up,
        dirt[i % 2],
      );
    }
  }

  // --- 3. Indice thématique local, en amont de l'entrée, au bord extérieur
  {
    const base = entry.clone().addScaledVector(back, 7).addScaledVector(out, 1.2);
    // ne pas le planter dans la route : au moins au bord du bas-côté
    const lat = track.project(base).lateral * sideSign;
    if (lat < R + 1) base.addScaledVector(out, R + 1 - lat);
    const face = back.clone().addScaledVector(out, -0.5).normalize();
    const g = at(base);
    if (themeId === 'test') {
      // Pancarte électorale : deux montants, grand panneau, bandeau tricolore
      const x = new THREE.Vector3().crossVectors(_up, face).normalize();
      for (const sx of [-1.2, 1.2]) put(box, g.clone().addScaledVector(x, sx).setY(g.y + 1.4), face, 0.14, 2.8, 0.14, 0x8d949b);
      panel(g.clone().setY(g.y + 2.3).addScaledVector(face, 0.1), face, 3.0, 1.0, atlasUv(ATLAS.text));
      panel(g.clone().setY(g.y + 1.55).addScaledVector(face, 0.1), face, 3.0, 0.42, atlasUv(ATLAS.sub));
      const stripes = [0x1d4fbf, 0xf8f8f8, 0xe63946];
      for (let k = 0; k < 3; k++) put(box, g.clone().addScaledVector(x, (k - 1) * 1.0).setY(g.y + 2.95), x, 1.0, 0.18, 0.08, stripes[k]);
    } else if (themeId === 'lille' || themeId === 'stadtpark') {
      // Panneau de randonnée : poteau bois, planche en flèche, balise
      put(box, g.clone().setY(g.y + 1.3), face, 0.18, 2.6, 0.18, 0x5e3b22);
      panel(g.clone().setY(g.y + 2.2).addScaledVector(face, 0.12), face, 2.4, 0.8, atlasUv(ATLAS.text));
      const x = new THREE.Vector3().crossVectors(_up, face).normalize();
      put(cone, g.clone().addScaledVector(x, 1.45).setY(g.y + 2.2), x, 0.4, 0.5, 0.08, 0x8a5a36, -Math.PI / 2);
      panel(g.clone().setY(g.y + 1.55).addScaledVector(face, 0.12), face, 1.6, 0.25, atlasUv(ATLAS.sub));
    } else if (themeId === 'paris' || themeId === 'caventou' || themeId === 'saintquentin' || themeId === 'saintefoy') {
      // Plaque de rue émaillée (bleu, liseré vert) sur un mât, + lampadaire stylisé
      put(cyl, g.clone().setY(g.y + 1.5), face, 0.07, 3.0, 0.07, 0x2b3a2f);
      panel(g.clone().setY(g.y + 2.55).addScaledVector(face, 0.1), face, 2.6, 0.86, atlasUv(ATLAS.text));
      panel(g.clone().setY(g.y + 1.95).addScaledVector(face, 0.1), face, 1.4, 0.22, atlasUv(ATLAS.sub));
      put(ico, g.clone().setY(g.y + 3.2), face, 0.18, 0.18, 0.18, 0xffe9a8);
    } else if (themeId === 'monistrol') {
      // Cairn de granit + piquet à balise jaune (+ petit panneau bois)
      const x = new THREE.Vector3().crossVectors(_up, face).normalize();
      const c0 = g.clone().addScaledVector(x, -1.3);
      let y = c0.y;
      const sizes = [0.75, 0.6, 0.48, 0.36, 0.26];
      const cols = [0x9a8c88, 0xb9a7a0, 0x6e625f, 0xa3928a, 0x9a8c88];
      for (let k = 0; k < sizes.length; k++) {
        const r = sizes[k];
        put(ico, c0.clone().setY(y + r * 0.6), x, r, r * 0.65, r, cols[k]);
        y += r * 1.1;
      }
      put(box, g.clone().setY(g.y + 1.1), face, 0.14, 2.2, 0.14, 0x6b4a2e);
      for (const yy of [1.6, 1.95]) put(box, g.clone().setY(g.y + yy).addScaledVector(face, 0.08), face, 0.16, 0.22, 0.02, 0xffd21f);
      panel(g.clone().setY(g.y + 2.45).addScaledVector(face, 0.1), face, 1.9, 0.62, atlasUv(ATLAS.text));
    } else {
      put(box, g.clone().setY(g.y + 1.3), face, 0.16, 2.6, 0.16, themeId === 'antique' ? 0x8a5a34 : 0x3a3e45);
      panel(g.clone().setY(g.y + 2.3).addScaledVector(face, 0.1), face, 2.6, 0.86, atlasUv(ATLAS.text));
    }
  }

  // Balises jaunes le long du tracé (piquets courts), une tous les ~12 m
  {
    const marks = resample(path, Math.max(2, Math.round(pathLength(path) / 12)), 0.12, 0.88);
    for (let i = 0; i < marks.length; i++) {
      const a = path[Math.min(path.length - 1, 1)];
      const d = (i === 0 ? a.clone().sub(entry) : marks[i].clone().sub(marks[i - 1])).setY(0).normalize();
      const n = new THREE.Vector3(-d.z, 0, d.x);
      const p = marks[i].clone().addScaledVector(n, (i % 2 === 0 ? 1 : -1) * 2.3);
      put(box, at(p, 0.45), d, 0.12, 0.9, 0.12, 0x6b4a2e);
      put(box, at(p, 0.8), d, 0.14, 0.16, 0.14, 0xffd21f);
    }
  }

  yield;
  const atlas = createAtlas(themeId, text, theme.sub);
  const staticMat = new THREE.MeshToonMaterial({ gradientMap: gradient(), vertexColors: true, map: atlas ?? null });
  yield;
  const staticMesh = new THREE.Mesh(batch.build(), staticMat);
  staticMesh.name = 'shortcut:static';
  staticMesh.castShadow = false;
  staticMesh.receiveShadow = true;
  for (const g of [box, cone, cyl, ico]) g.dispose();

  // --- 1. Fil d'Ariane : tracts dorés (InstancedMesh)
  const count = Math.max(5, Math.min(7, spec.tractCount ?? 6));
  const approachStart = center
    .clone()
    .addScaledVector(tan, -14)
    .addScaledVector(out, Math.min(spec.entryLateral, R) * 0.45);
  // 2 tracts sur l'approche (piste → entrée), le reste le long du raccourci
  const nApproach = 2;
  const tractBase = [
    ...resample([approachStart, entry], nApproach + 1, 0.35, 1).slice(0, nApproach),
    ...resample(path, count - nApproach, 0.05, 0.85),
  ];
  for (const p of tractBase) p.y = groundY(p.x, p.z, p.y) + TRACT_HOVER;
  const tractGeo = new THREE.BoxGeometry(0.85, 1.15, 0.05);
  // Attribut couleur (blanc) : convention des InstancedMesh du projet (cf. tests de rendu).
  tractGeo.setAttribute('color', new THREE.Float32BufferAttribute(new Array(tractGeo.getAttribute('position').count * 3).fill(1), 3));
  const tractMat = new THREE.MeshToonMaterial({
    gradientMap: gradient(),
    color: 0xffcf3a,
    emissive: new THREE.Color(0xffb000),
    emissiveIntensity: 0.7,
  });
  const tracts = new THREE.InstancedMesh(tractGeo, tractMat, count);
  tracts.name = 'shortcut:tracts';
  tracts.castShadow = false;
  const hiddenUntil = new Float64Array(count);
  const phase = tractBase.map((_, i) => i * 1.37);
  let clock = 0;
  const writeTracts = (time: number): void => {
    for (let i = 0; i < count; i++) {
      const b = tractBase[i];
      let sc = 1;
      if (clock < hiddenUntil[i]) sc = 0.0001;
      else if (hiddenUntil[i] > 0 && clock < hiddenUntil[i] + 0.4) sc = (clock - hiddenUntil[i]) / 0.4;
      const pulse = 1 + 0.08 * Math.sin(time * 5 + phase[i]);
      _q.setFromAxisAngle(_up, time * 2.2 + phase[i]);
      _p.set(b.x, b.y + 0.25 * Math.sin(time * 2 + phase[i]), b.z);
      _m.compose(_p, _q, _s.set(sc * pulse, sc * pulse, sc * pulse));
      tracts.setMatrixAt(i, _m);
    }
    tracts.instanceMatrix.needsUpdate = true;
  };
  writeTracts(0);
  tracts.computeBoundingSphere();
  if (tracts.boundingSphere) tracts.boundingSphere.radius += 2;

  // --- 4. Scintillement d'entrée (sprite additif, ignore le brouillard)
  const sparkleMat = new THREE.SpriteMaterial({
    map: sparkleTexture(),
    color: 0xfff2b0,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  const sparkle = new THREE.Sprite(sparkleMat);
  sparkle.name = 'shortcut:sparkle';
  sparkle.position.copy(entry).setY(entry.y + 2.2);
  sparkle.scale.setScalar(SPARKLE_SIZE);
  sparkle.renderOrder = 5;

  const root = new THREE.Group();
  root.name = `shortcut:${info.name}`;
  root.add(staticMesh, tracts, sparkle);

  // Boîte englobante du tracé (test rapide de `touch`)
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of [...path, ...tractBase]) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  const pad = Math.max(PATH_TOUCH_RADIUS, TRACT_PICK_RADIUS) + 1;
  const pathLen = pathLength(path);

  const update = (dt: number, time: number): void => {
    clock += dt;
    tractMat.emissiveIntensity = 0.55 + 0.45 * Math.max(0, Math.sin(time * 6.5));
    const k = 0.5 + 0.5 * Math.sin(time * 4.2);
    sparkle.scale.setScalar(SPARKLE_SIZE * (0.7 + 0.45 * k));
    sparkleMat.rotation = time * 0.9;
    sparkleMat.opacity = 0.65 + 0.35 * k;
    writeTracts(time);
  };

  const touch = (p: THREE.Vector3): boolean => {
    if (p.x < minX - pad || p.x > maxX + pad || p.z < minZ - pad || p.z > maxZ + pad) return false;
    const r2 = TRACT_PICK_RADIUS * TRACT_PICK_RADIUS;
    for (let i = 0; i < count; i++) {
      if (clock < hiddenUntil[i]) continue;
      const b = tractBase[i];
      if ((b.x - p.x) ** 2 + (b.z - p.z) ** 2 < r2 && Math.abs(b.y - TRACT_HOVER - p.y) < 3) hiddenUntil[i] = clock + TRACT_RESPAWN;
    }
    // Sur le tracé (hors 15 % aux extrémités) ?
    let along = 0;
    const pr2 = PATH_TOUCH_RADIUS * PATH_TOUCH_RADIUS;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i];
      const b = path[i + 1];
      const ex = b.x - a.x;
      const ez = b.z - a.z;
      const l2 = ex * ex + ez * ez || 1e-9;
      let f = ((p.x - a.x) * ex + (p.z - a.z) * ez) / l2;
      f = f < 0 ? 0 : f > 1 ? 1 : f;
      const dx = a.x + ex * f - p.x;
      const dz = a.z + ez * f - p.z;
      const segLen = Math.sqrt(l2);
      if (dx * dx + dz * dz < pr2) {
        const u = (along + f * segLen) / pathLen;
        if (u > 0.15 && u < 0.85) return true;
      }
      along += segLen;
    }
    return false;
  };

  return { root, update, info, touch };
}

function pathLength(path: THREE.Vector3[]): number {
  let d = 0;
  for (let i = 1; i < path.length; i++) d += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
  return d;
}

/**
 * Installe des indices sur un circuit : ajoute les racines à `track.root`, enchaîne `update`
 * (via `addUpdater` si disponible), remplit `track.shortcuts` et `track.touchShortcuts`.
 */
export function installShortcutHints(
  track: TrackData & { addUpdater?(fn: (dt: number, time: number) => void): void },
  hints: ShortcutHints[],
): void {
  for (const h of hints) track.root.add(h.root);
  if (track.addUpdater) {
    for (const h of hints) track.addUpdater(h.update);
  } else {
    const prev = track.update?.bind(track);
    track.update = (dt: number, time: number): void => {
      prev?.(dt, time);
      for (let i = 0; i < hints.length; i++) hints[i].update(dt, time);
    };
  }
  track.shortcuts = [...(track.shortcuts ?? []), ...hints.map((h) => h.info)];
  const prevTouch = track.touchShortcuts?.bind(track);
  const offset = track.shortcuts.length - hints.length;
  track.touchShortcuts = (p: THREE.Vector3): number => {
    let found = prevTouch ? prevTouch(p) : -1;
    for (let i = 0; i < hints.length; i++) if (hints[i].touch(p) && found < 0) found = offset + i;
    return found;
  };
}

/** Les bots prennent cinq fois moins souvent un raccourci discret. */
const DISCREET_BOT_CHANCE = 0.2;

/**
 * Raccourci discret : ni panneau, ni tracts, ni scintillement (le circuit pose lui-même ses indices). Il compte comme les
 * autres pour la mini-carte (affiché une fois découvert), les bots et les pièces.
 */
export function discreetShortcut(name: string, entryT: number, exitT: number, path: THREE.Vector3[]): ShortcutHints {
  const info: ShortcutInfo = { name, entryT, exitT, entry: path[0].clone(), exit: path[path.length - 1].clone(), path, botChance: DISCREET_BOT_CHANCE };
  const total = pathLength(path);
  const r2 = PATH_TOUCH_RADIUS * PATH_TOUCH_RADIUS;
  return {
    root: new THREE.Group(),
    update: () => {},
    info,
    touch: (p) => {
      let along = 0;
      for (let i = 0; i + 1 < path.length; i++) {
        const a = path[i];
        const ex = path[i + 1].x - a.x;
        const ez = path[i + 1].z - a.z;
        const l = Math.hypot(ex, ez) || 1e-6;
        const f = Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.z - a.z) * ez) / (l * l)));
        const u = (along + f * l) / total;
        if (u > 0.15 && u < 0.85 && (a.x + ex * f - p.x) ** 2 + (a.z + ez * f - p.z) ** 2 < r2) return true;
        along += l;
      }
      return false;
    },
  };
}

// ---------------------------------------------------------------------------
// Couloir physique (raccourci hors de la bande des murs)
// ---------------------------------------------------------------------------

export interface ShortcutCorridorSpec {
  /** Axe du couloir (monde), de l'entrée à la sortie ; extrémités au bord de la route. */
  path: THREE.Vector3[];
  /** Demi-largeur physique (m) entre les bordures du couloir. */
  halfWidth: number;
  entryT: number;
  exitT: number;
  surface?: GroundHit['surface'];
  grip?: number;
  speedMult?: number;
  /**
   * Pads de boost dans le couloir (repère local : u depuis l'entrée du tracé, v latéral + à droite) :
   * surface 'boost' (grip 1, vmax ×1) et rendu fusionné au maillage `boostPads` (0 draw call de plus).
   */
  pads?: ShortcutPadSpec[];
  /** Raccourci fou : couloir en service ? Faux = circuit d'origine. Absent = toujours. */
  enabled?: () => boolean;
  /** Raccourci fou : retouche du sol en (u, v), hauteur de l'axe déjà posée (tremplin, vide). */
  floor?: (u: number, v: number, hit: GroundHit) => void;
  /** Un kart replacé revient sur l'axe du couloir (couloir étroit) ; absent : au point projeté, décalé. */
  homeOnAxis?: boolean;
}

/** Couloir résolu (exposé pour les tests). */
export interface ShortcutCorridor {
  readonly path: THREE.Vector3[];
  readonly halfWidth: number;
  readonly length: number;
  /** Projection / requête de sol du circuit avant installation du couloir. */
  readonly baseProject: (p: THREE.Vector3) => TrackProjection;
  readonly baseSample: (x: number, z: number) => GroundHit | null;
  /** Le point (x, z) est-il pris en charge par le couloir ? (remplit u, v) */
  captures(x: number, z: number, mainLat: number): boolean;
  /** Pads de boost résolus (repère local du couloir). */
  readonly pads: ReadonlyArray<ResolvedShortcutPad>;
  /** Point de l'axe à l'abscisse u, décalé de v (+ à droite) ; y = hauteur de l'axe. */
  pointAt(u: number, v: number, out: THREE.Vector3): THREE.Vector3;
  u: number;
  v: number;
}

/**
 * Raccourci hors de la bande des murs : enveloppe `sampleGround` et `project` du circuit (même
 * principe que la traboule de Lyon). Dans le couloir (|v| ≤ demi-largeur, hors chaussée),
 * `project` renvoie un repère local : t interpolé entre `entryT` et `exitT` (les portes de
 * checkpoint intermédiaires restent franchies, sans saut de t), tangente = axe du couloir,
 * latéral décalé pour que la butée de mur du Kart tombe sur les bordures du couloir.
 * `sampleGround` y renvoie la surface du couloir (défaut 'dirt', grip 0.8, vmax ×0.85) à la
 * hauteur interpolée de l'axe. Zéro allocation dans les requêtes.
 */
export function installShortcutCorridor(track: TrackData, spec: ShortcutCorridorSpec): ShortcutCorridor {
  const pts = spec.path.map((p) => p.clone());
  const n = pts.length;
  const cum = new Float64Array(n);
  const dx = new Float64Array(n);
  const dz = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    const ex = pts[i].x - pts[i - 1].x;
    const ez = pts[i].z - pts[i - 1].z;
    const l = Math.hypot(ex, ez) || 1e-6;
    cum[i] = cum[i - 1] + l;
    dx[i - 1] = ex / l;
    dz[i - 1] = ez / l;
  }
  const len = cum[n - 1];
  const hw = spec.halfWidth;
  const baseSample = track.sampleGround.bind(track);
  const baseProject = track.project.bind(track);
  const R = track.roadHalfWidth;
  const wallLimit = track.wallHalfWidth - KART_RADIUS;
  const latOffset = wallLimit - (hw - KART_RADIUS);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  const m = hw + 4;
  let seg = 0;
  let segF = 0;
  const pads = resolveShortcutPads(spec.pads);
  const corridor: ShortcutCorridor = {
    path: pts,
    halfWidth: hw,
    length: len,
    baseProject,
    baseSample,
    pads,
    u: 0,
    v: 0,
    pointAt(u: number, v: number, out: THREE.Vector3): THREE.Vector3 {
      const uu = Math.max(0, Math.min(len, u));
      let i = 0;
      while (i < n - 2 && cum[i + 1] < uu) i++;
      const l = cum[i + 1] - cum[i] || 1;
      const f = (uu - cum[i]) / l;
      const a = pts[i];
      const b = pts[i + 1];
      // droite = (−dz, dx)
      return out.set(a.x + (b.x - a.x) * f - dz[i] * v, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f + dx[i] * v);
    },
    captures(x: number, z: number, mainLat: number): boolean {
      if (spec.enabled && !spec.enabled()) return false;
      if (x < minX - m || x > maxX + m || z < minZ - m || z > maxZ + m) return false;
      let bestD = Infinity;
      for (let i = 0; i < n - 1; i++) {
        const ax = pts[i].x;
        const az = pts[i].z;
        const l = cum[i + 1] - cum[i];
        let f = (x - ax) * dx[i] + (z - az) * dz[i];
        const raw = f;
        f = f < 0 ? 0 : f > l ? l : f;
        const qx = ax + dx[i] * f - x;
        const qz = az + dz[i] * f - z;
        const d = qx * qx + qz * qz;
        if (d < bestD) {
          bestD = d;
          seg = i;
          segF = f;
          corridor.u = cum[i] + (i === 0 && raw < 0 ? raw : i === n - 2 && raw > l ? raw : f);
          corridor.v = (x - ax) * -dz[i] + (z - az) * dx[i];
        }
      }
      const u = corridor.u;
      if (u < 0 || u > len) return false;
      const av = Math.abs(corridor.v);
      const inner = hw - 0.5;
      const absMain = Math.abs(mainLat);
      if (av <= inner) return absMain > R;
      if (av <= hw + 3) return absMain > wallLimit + (av - inner);
      return false;
    },
  };
  const surface = spec.surface ?? 'dirt';
  const grip = spec.grip ?? 0.8;
  const speedMult = spec.speedMult ?? 0.85;
  const hit: GroundHit = { height: 0, normal: new THREE.Vector3(0, 1, 0), surface, grip, speedMult };
  const proj: TrackProjection = { t: 0, point: new THREE.Vector3(), tangent: new THREE.Vector3(0, 0, 1), lateral: 0 };
  if (spec.homeOnAxis) proj.home = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  let dT = spec.exitT - spec.entryT;
  if (dT < 0) dT += 1;
  const floorY = (): number => {
    const a = pts[seg];
    const b = pts[Math.min(n - 1, seg + 1)];
    const l = cum[seg + 1] - cum[seg] || 1;
    return a.y + (b.y - a.y) * (segF / l);
  };

  track.sampleGround = (x: number, z: number): GroundHit | null => {
    const pr = baseProject(tmp.set(x, 0, z));
    if (corridor.captures(x, z, pr.lateral)) {
      hit.height = floorY();
      hit.normal.set(0, 1, 0);
      if (pads.length > 0 && inShortcutPad(pads, corridor.u, corridor.v)) {
        hit.surface = 'boost';
        hit.grip = 1;
        hit.speedMult = 1;
        return hit;
      }
      hit.surface = surface;
      hit.grip = grip;
      hit.speedMult = speedMult;
      spec.floor?.(corridor.u, corridor.v, hit);
      return hit;
    }
    return baseSample(x, z);
  };
  track.project = (p: THREE.Vector3): TrackProjection => {
    const pr = baseProject(p);
    if (!corridor.captures(p.x, p.z, pr.lateral)) return pr;
    const v = corridor.v;
    const latRep = v + (v >= 0 ? latOffset : -latOffset);
    const tx = dx[seg];
    const tz = dz[seg];
    let t = spec.entryT + dT * (Math.min(len, Math.max(0, corridor.u)) / len);
    if (t >= 1) t -= 1;
    proj.t = t;
    proj.tangent.set(tx, 0, tz);
    // right = (−tz, 0, tx)
    proj.point.set(p.x + tz * latRep, floorY(), p.z - tx * latRep);
    proj.lateral = latRep;
    proj.home?.set(p.x + tz * v, proj.point.y, p.z - tx * v);
    return proj;
  };
  appendShortcutPadMeshes(track, pads, (u, v, out) => corridor.pointAt(u, v, out));
  return corridor;
}

