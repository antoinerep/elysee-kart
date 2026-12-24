/**
 * Bateaux mobiles : sur toute leur route, la coque reste à l'écart de la chaussée et des raccourcis, sauf si elle passe
 * sous un pont assez haut. Tout maillage qui se déplace au ras de l'eau est contrôlé d'office, dans chaque ville.
 */
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { TrackData } from '../../src/core/types';
import { TRACK_REGISTRY, trackVariants } from '../../src/track/registry';
import { fakeDocument } from './helpers/fakeDocument';

/** Écart minimal (m) entre la coque et le bord de la chaussée ou d'un raccourci. */
const MARGIN = 1;
/** Épaisseur de tablier (m) sous la chaussée d'un pont. */
const DECK = 1.2;
/** Demi-largeur retenue pour un raccourci (m). */
const SHORTCUT_HALF = 4;
/** Durée suivie (s) : plus que le plus long aller-retour (Londres, 155 s). */
const DURATION = 240;
/** Un bateau a son origine sous ce niveau (m) ; trams, voitures et passants sont au-dessus. */
const AFLOAT = -0.25;

/** Bateaux attendus (nombre) ; les villes absentes n'en ont pas. */
const EXPECTED: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  paris: { bateauMouche: 1 },
  hambourg: { barkassen: 4 },
  londres: { londonBoat: 1 },
  venise: { veniseGondolas: 3, veniseVaporetti: 2 },
  marseille: { 'marseille:ferry': 1 },
  lille: { peniche: 1 },
};

interface Boat {
  name: string;
  box: THREE.Box3;
  matrix: (out: THREE.Matrix4) => THREE.Matrix4;
}

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();

function place(track: TrackData, time: number): void {
  track.update?.(1 / 60, time);
  track.root.updateMatrixWorld(true);
}

function movingBoats(track: TrackData): Boat[] {
  const all: Array<Boat & { from: THREE.Vector3 }> = [];
  place(track, 0);
  track.root.traverse((o) => {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isMesh) return;
    for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
      const matrix = (out: THREE.Matrix4): THREE.Matrix4 => {
        if (!mesh.isInstancedMesh) return out.copy(mesh.matrixWorld);
        mesh.getMatrixAt(i, out);
        return out.premultiply(mesh.matrixWorld);
      };
      const from = new THREE.Vector3().setFromMatrixPosition(matrix(_m));
      if (from.y > AFLOAT) continue;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      all.push({ name: mesh.name, box: mesh.geometry.boundingBox as THREE.Box3, matrix, from });
    }
  });
  place(track, 9);
  return all.filter((b) => _p.setFromMatrixPosition(b.matrix(_m)).distanceTo(b.from) > 1);
}

/** Lignes à éviter : axe de la piste et raccourcis, un point par mètre, avec leur demi-largeur. */
function lanes(track: TrackData): Array<{ p: THREE.Vector3; half: number; name: string }> {
  const out: Array<{ p: THREE.Vector3; half: number; name: string }> = [];
  for (const p of track.centerline.getSpacedPoints(Math.ceil(track.length))) out.push({ p, half: track.roadHalfWidth, name: 'chaussée' });
  for (const s of track.shortcuts ?? []) {
    for (let i = 1; i < s.path.length; i++) {
      const n = Math.max(1, Math.ceil(s.path[i].distanceTo(s.path[i - 1])));
      for (let k = 0; k <= n; k++) out.push({ p: s.path[i - 1].clone().lerp(s.path[i], k / n), half: SHORTCUT_HALF, name: 'raccourci' });
    }
  }
  return out;
}

const MAPS = TRACK_REGISTRY.flatMap((e) =>
  trackVariants(e.meta)
    .filter((v) => v !== 'mirror' && e.create)
    .map((variant) => ({ id: e.meta.id, variant, create: e.create! })),
);

describe('bateaux mobiles', () => {
  it.each(MAPS)('$id ($variant) : aucun bateau sur la route', ({ id, variant, create }) => {
    vi.stubGlobal('document', fakeDocument());
    try {
      const track = create({ variant });
      const boats = movingBoats(track);
      const count: Record<string, number> = {};
      for (const b of boats) count[b.name] = (count[b.name] ?? 0) + 1;
      expect(count).toEqual(EXPECTED[id] ?? {});
      if (!boats.length) return;

      const near = lanes(track);
      const worst = new Map<Boat, { gap: number; text: string }>();
      for (let time = 0; time <= DURATION; time++) {
        place(track, time);
        for (const b of boats) {
          b.matrix(_m);
          const x = _m.elements[12];
          const y = _m.elements[13];
          const z = _m.elements[14];
          const top = b.box.max.y + y;
          const reach = Math.max(-b.box.min.x, b.box.max.x) + Math.max(-b.box.min.z, b.box.max.z);
          _m.invert();
          for (const l of near) {
            if (Math.hypot(l.p.x - x, l.p.z - z) > reach + l.half + 30 || l.p.y - DECK > top) continue;
            // distance horizontale du point de l'axe au rectangle de la coque, moins la demi-largeur de la voie
            _p.set(l.p.x, y, l.p.z).applyMatrix4(_m);
            const gap = Math.hypot(Math.max(b.box.min.x - _p.x, 0, _p.x - b.box.max.x), Math.max(b.box.min.z - _p.z, 0, _p.z - b.box.max.z)) - l.half;
            if (gap < (worst.get(b)?.gap ?? Infinity)) {
              worst.set(b, { gap, text: `${b.name} à ${gap.toFixed(1)} m de : ${l.name}, en (${x.toFixed(0)}, ${z.toFixed(0)}) à ${time} s` });
            }
          }
        }
      }
      expect([...worst.values()].filter((w) => w.gap < MARGIN).map((w) => w.text)).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  }, 60_000);
});
