/**
 * Marques de camp d'un kart (mode Coalitions, DESIGN §17.2) : panneau arrière et plaques de flanc à chevron, liseré au sol.
 * Le liseré a une pointe du côté du camp : la silhouette suffit, sans la couleur. Couleurs non éclairées, donc les mêmes
 * de jour et de nuit. Toutes les marques d'une course partent en UN draw call par vue (`KartBatch`), sans ombre.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TeamId } from '../core/types';
import { TEAM_COLORS } from '../physics/tuning';

const PI = Math.PI;
/** Panneau arrière et plaque de flanc (m) : largeur, hauteur, hauteur du centre. */
const PANEL = { w: 0.7, h: 0.45, y: 0.72 };
const FLANK = { w: 0.56, h: 0.36, y: 0.56 };
const BORDER = 0.045;
/** Écart avec la carrosserie (m), et entre les couches d'une plaque. */
const GAP = 0.03;
const LAYER = 0.008;
/** Liseré : demi-largeur, avant, arrière, pointe, épaisseurs (couleur, bord blanc), hauteur au-dessus du sol (m). */
const RING = { hw: 1.16, front: 1.72, back: -1.62, tip: 0.5, color: 0.17, white: 0.06, y: 0.05 };

const _c = new THREE.Color();

/** Position + couleur seulement : tout ce dont un matériau sans éclairage a besoin. */
function tint(g: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const o = g.index ? g.toNonIndexed() : g;
  for (const n of Object.keys(o.attributes)) if (n !== 'position') o.deleteAttribute(n);
  o.clearGroups();
  const n = o.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  _c.set(color);
  for (let i = 0; i < n; i++) _c.toArray(col, i * 3);
  o.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return o;
}

/** Plaque face à +Z, +X à droite du lecteur : bord blanc, couleur du camp, chevron blanc pointé vers son côté. */
function plate(team: TeamId, w: number, h: number): THREE.BufferGeometry {
  const s = team === 'gauche' ? -1 : 1;
  const a = h * 0.29; // demi-hauteur du chevron
  const t = h * 0.21; // épaisseur du trait
  const chev = new THREE.Shape(
    [
      [-a * 0.5 - t, a],
      [-a * 0.5 + t * 0.6, a],
      [a * 0.5 + t, 0],
      [-a * 0.5 + t * 0.6, -a],
      [-a * 0.5 - t, -a],
      [a * 0.5 - t * 0.6, 0],
    ].map(([x, y]) => new THREE.Vector2(x * s, y)),
  );
  return mergeGeometries([
    tint(new THREE.PlaneGeometry(w, h), '#ffffff'),
    tint(new THREE.PlaneGeometry(w - 2 * BORDER, h - 2 * BORDER).translate(0, 0, LAYER), TEAM_COLORS[team]),
    tint(new THREE.ShapeGeometry(chev).translate(0, 0, 2 * LAYER), '#ffffff'),
  ]);
}

/** Contour du liseré agrandi de `d`, vu de dessus : x vers la droite du pilote, y vers l'avant. */
function outline(team: TeamId, d: number): THREE.Vector2[] {
  const s = team === 'gauche' ? -1 : 1;
  const w = RING.hw + d;
  const mid = (RING.front + RING.back) / 2;
  return [
    [-w, RING.back - d],
    [w, RING.back - d],
    [w, mid - 0.62],
    [w + RING.tip, mid],
    [w, mid + 0.62],
    [w, RING.front + d],
    [-w, RING.front + d],
  ].map(([x, y]) => new THREE.Vector2(x * s, y));
}

function band(team: TeamId, inner: number, outer: number, color: string): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline(team, outer));
  shape.holes.push(new THREE.Path(outline(team, inner)));
  // Plan (x, y) → sol : la droite du pilote est −X, l'avant +Z, face vers le haut.
  return tint(new THREE.ShapeGeometry(shape).rotateX(-PI / 2).rotateY(PI).translate(0, RING.y, 0), color);
}

const rings = new Map<TeamId, THREE.BufferGeometry>();
function ringOf(team: TeamId): THREE.BufferGeometry {
  let g = rings.get(team);
  if (!g) {
    const c = RING.color;
    const w = RING.white;
    rings.set(team, (g = mergeGeometries([band(team, -w, 0, '#ffffff'), band(team, 0, c, TEAM_COLORS[team]), band(team, c, c + w, '#ffffff')])));
  }
  return g;
}

/** Distance (m) de la carrosserie dans la direction `axis × sign`, parmi les triangles qui croisent la fenêtre (u, v). */
function reach(pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, axis: 'x' | 'z', sign: number, u: readonly [number, number], v: readonly [number, number]): number {
  let best = -Infinity;
  const U = axis === 'z' ? 'getX' : 'getZ';
  const A = axis === 'z' ? 'getZ' : 'getX';
  for (let i = 0; i + 2 < pos.count; i += 3) {
    const us = [pos[U](i), pos[U](i + 1), pos[U](i + 2)];
    const vs = [pos.getY(i), pos.getY(i + 1), pos.getY(i + 2)];
    if (Math.min(...us) > u[1] || Math.max(...us) < u[0] || Math.min(...vs) > v[1] || Math.max(...vs) < v[0]) continue;
    for (let k = 0; k < 3; k++) best = Math.max(best, sign * pos[A](i + k));
  }
  return best;
}

const plates = new WeakMap<THREE.BufferGeometry, Partial<Record<TeamId, THREE.BufferGeometry>>>();
/** Panneau et plaques posés contre la carrosserie `body`, quelle que soit sa forme. */
function platesOf(body: THREE.BufferGeometry, team: TeamId): THREE.BufferGeometry {
  let c = plates.get(body);
  if (!c) plates.set(body, (c = {}));
  let g = c[team];
  if (!g) {
    const src = body.index ? body.toNonIndexed() : body;
    const pos = src.getAttribute('position');
    const back = Math.max(0.9, reach(pos, 'z', -1, [-PANEL.w / 2, PANEL.w / 2], [PANEL.y - PANEL.h / 2, PANEL.y + PANEL.h / 2]));
    const side = (s: number): number => Math.max(0.5, reach(pos, 'x', s, [-FLANK.w / 2, FLANK.w / 2], [FLANK.y - FLANK.h / 2, FLANK.y + FLANK.h / 2]));
    g = c[team] = mergeGeometries([
      plate(team, PANEL.w, PANEL.h).rotateY(PI).translate(0, PANEL.y, -back - GAP),
      plate(team, FLANK.w, FLANK.h).rotateY(PI / 2).translate(side(1) + GAP, FLANK.y, 0),
      plate(team, FLANK.w, FLANK.h).rotateY(-PI / 2).translate(-side(-1) - GAP, FLANK.y, 0),
    ]);
  }
  return g;
}

/** Hauteur (m) autour de laquelle les plaques se retournent. */
export const PLATE_AXIS_Y = (PANEL.y + FLANK.y) / 2;

let material: THREE.MeshBasicMaterial | null = null;
export function teamMarkMaterial(): THREE.MeshBasicMaterial {
  material ??= new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return material;
}

export interface TeamMarks {
  plates: THREE.Mesh;
  ring: THREE.Mesh;
  /** Géométries des deux camps, prêtes dès le chargement (Veste Retournée) : plaques, puis liseré. */
  shapes: Readonly<Record<TeamId, readonly [THREE.BufferGeometry, THREE.BufferGeometry]>>;
}

/** Plaques (à poser avec la carrosserie `body`) et liseré (à la racine du kart). Dessinés par le lot, jamais eux-mêmes. */
export function buildTeamMarks(body: THREE.BufferGeometry, team: TeamId): TeamMarks {
  const make = (g: THREE.BufferGeometry, name: string): THREE.Mesh => {
    const m = new THREE.Mesh(g, teamMarkMaterial());
    m.name = name;
    m.layers.mask = 0;
    return m;
  };
  const shapes = { gauche: [platesOf(body, 'gauche'), ringOf('gauche')], droite: [platesOf(body, 'droite'), ringOf('droite')] } as const;
  return { plates: make(shapes[team][0], 'team-plates'), ring: make(shapes[team][1], 'team-ring'), shapes };
}
