/**
 * Pads de boost dans les raccourcis signalés (retour PO : « des turbos dans les passages secrets qui ne
 * raccourcissent pas beaucoup », cf. docs/SHORTCUTS.md).
 *
 * Un pad de raccourci est un rectangle du repère local du passage (u le long de l'axe, v latéral + à
 * droite). La surface 'boost' est renvoyée par la requête de sol du passage (couloir commun
 * `installShortcutCorridor`, traboule de Lyon, Forum de Rome) via `inShortcutPad` ; le rendu est ajouté
 * à la géométrie du maillage `boostPads` du TrackBuilder (même matériau à chevrons) : 0 draw call de plus.
 */
import * as THREE from 'three';
import type { TrackData } from '../core/types';

/** Pad dans le repère local d'un passage : [u0, u0 + length] × [v − halfWidth, v + halfWidth]. */
export interface ShortcutPadSpec {
  /** Abscisse (m, le long de l'axe du passage) du début du pad. */
  u0: number;
  /** Longueur (m). Défaut 8 (comme les pads de la piste). */
  length?: number;
  /** Décalage latéral du centre (m, + à droite). Défaut 0. */
  v?: number;
  /** Demi-largeur (m). Défaut 2 (comme les pads de la piste). */
  halfWidth?: number;
}

export interface ResolvedShortcutPad {
  u0: number;
  u1: number;
  v: number;
  halfWidth: number;
}

export const SHORTCUT_PAD_LENGTH = 8;
export const SHORTCUT_PAD_HALF_WIDTH = 2;

export function resolveShortcutPads(specs: ReadonlyArray<ShortcutPadSpec> | undefined): ResolvedShortcutPad[] {
  return (specs ?? []).map((p) => ({
    u0: p.u0,
    u1: p.u0 + (p.length ?? SHORTCUT_PAD_LENGTH),
    v: p.v ?? 0,
    halfWidth: p.halfWidth ?? SHORTCUT_PAD_HALF_WIDTH,
  }));
}

/** Le point local (u, v) est-il sur un pad ? (sans allocation) */
export function inShortcutPad(pads: ReadonlyArray<ResolvedShortcutPad>, u: number, v: number): boolean {
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i];
    if (u >= p.u0 && u <= p.u1 && Math.abs(v - p.v) <= p.halfWidth) return true;
  }
  return false;
}

/**
 * Ajoute les quads des pads (8 tranches le long, UV identiques aux pads du TrackBuilder : u en travers,
 * v le long, 1 chevron / 2 m) à la géométrie du maillage `boostPads` du circuit. Hauteur = sol du circuit
 * (requête `sampleGround` déjà enveloppée par le passage) + 4 cm. Renvoie le nombre de pads ajoutés.
 */
export function appendShortcutPadMeshes(
  track: TrackData,
  pads: ReadonlyArray<ResolvedShortcutPad>,
  pointAt: (u: number, v: number, out: THREE.Vector3) => THREE.Vector3,
): number {
  if (pads.length === 0) return 0;
  const mesh = track.root.getObjectByName('boostPads') as THREE.Mesh | undefined;
  if (!mesh || !mesh.isMesh) return 0;
  const old = mesh.geometry;
  const oldPos = old.getAttribute('position') as THREE.BufferAttribute;
  const oldNor = old.getAttribute('normal') as THREE.BufferAttribute;
  const oldUv = old.getAttribute('uv') as THREE.BufferAttribute;
  const pos: number[] = Array.from(oldPos.array as Float32Array);
  const nor: number[] = Array.from(oldNor.array as Float32Array);
  const uv: number[] = Array.from(oldUv.array as Float32Array);
  const steps = 8;
  const q = new THREE.Vector3();
  for (const pad of pads) {
    const len = pad.u1 - pad.u0;
    for (let k = 0; k < steps; k++) {
      const quad: number[][] = [];
      for (const [kk, side] of [
        [k, -1],
        [k + 1, -1],
        [k + 1, 1],
        [k, 1],
      ] as const) {
        const along = (len * kk) / steps;
        pointAt(pad.u0 + along, pad.v + side * pad.halfWidth, q);
        const y = (track.sampleGround(q.x, q.z)?.height ?? q.y) + 0.04;
        quad.push([q.x, y, q.z, side < 0 ? 0 : 1, along / 2]);
      }
      const [q0, q1, q2, q3] = quad;
      const ny = (q1[2] - q0[2]) * (q2[0] - q0[0]) - (q1[0] - q0[0]) * (q2[2] - q0[2]);
      const order = ny >= 0 ? [q0, q1, q2, q0, q2, q3] : [q0, q2, q1, q0, q3, q2];
      for (const c of order) {
        pos.push(c[0], c[1], c[2]);
        uv.push(c[3], c[4]);
        nor.push(0, 1, 0);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  mesh.geometry = g;
  old.dispose();
  return pads.length;
}
