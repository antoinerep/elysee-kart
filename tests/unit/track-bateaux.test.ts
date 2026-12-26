/**
 * Bateaux mobiles : sur toute leur route, la coque reste à l'écart de la chaussée et des raccourcis, sauf si elle passe
 * sous un pont assez haut. Tout maillage qui se déplace au ras de l'eau est contrôlé d'office, dans chaque ville.
 * Sa navigation est continue (ni saut de position ni saut de cap) et sa coque ne traverse rien : quai, pile de pont, bouée,
 * barque amarrée, autre bateau mobile.
 */
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { TrackData } from '../../src/core/types';
import { TRACK_REGISTRY, trackVariants } from '../../src/track/registry';
import { WATER_Y as HAMBOURG_Y } from '../../src/track/cities/hambourg';
import { LONDON_WATER_Y } from '../../src/track/cities/londres';
import { WATER_Y as LILLE_Y } from '../../src/track/props/lille/citadelle';
import { SEA_Y } from '../../src/track/props/marseille/layout';
import { SEINE_Y } from '../../src/track/props/paris/decor';
import { WATER_Y as VENISE_Y } from '../../src/track/props/venise/decor';
import { fakeDocument } from './helpers/fakeDocument';
import { blocked, corners, floatingObjects, hit, overlap, worldTriangles, type Hull } from './helpers/floating';

/** Écart minimal (m) entre la coque et le bord de la chaussée ou d'un raccourci. */
const MARGIN = 1;
/** Épaisseur de tablier (m) sous la chaussée d'un pont. */
const DECK = 1.2;
/** Demi-largeur retenue pour un raccourci (m). */
const SHORTCUT_HALF = 4;
/** Durée suivie (s) : plus que le plus long cycle (péniche de Lille, ≈ 385 s). */
const DURATION = 400;
/** Pas (s) du contrôle de continuité et du contrôle des coques. */
const STEP = 0.1;
const HULL_EVERY = 5;
/** Vitesse (m/s), vitesse de virage (rad/s) et dérive en travers (m/s) maximales d'un bateau. */
const MAX_SPEED = 8.5;
const MAX_TURN = 0.7;
const MAX_DRIFT = 1.2;
/** Eau libre (m) exigée autour d'une coque. */
const CLEARANCE = 0.3;
/** Points de vue d'où un bateau doit être caché pour changer de place : tous les 12 m de piste, caméra basse et saut. */
const EYE_EVERY = 12;
const EYES = [3.5, 9] as const;
/** Un bateau a son origine sous ce niveau (m) ; trams, voitures et passants sont au-dessus. */
const AFLOAT = -0.25;

/** Bateaux attendus (nombre), par ville ou par `ville:variante` ; les villes absentes n'en ont pas. */
const EXPECTED: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  paris: { bateauMouche: 1 },
  hambourg: { barkassen: 4 },
  londres: { londonBoat: 1 },
  venise: { veniseGondolas: 3, veniseVaporetti: 2 },
  'venise:carnaval': { veniseGondolas: 7, 'veniseGondolas:parade': 3, veniseVaporetti: 2 },
  // pigeons sur bouées canard qui flottent sur le canal
  'venise:acqua': { veniseGondolas: 3, veniseVaporetti: 2, 'venise:acqua:pigeons': 2 },
  marseille: { 'marseille:ferry': 1 },
  lille: { peniche: 1 },
};

/** Niveau de l'eau (m) là où naviguent les bateaux. */
const WATER_Y: Readonly<Record<string, number>> = { paris: SEINE_Y, hambourg: HAMBOURG_Y, londres: LONDON_WATER_Y, venise: VENISE_Y, marseille: SEA_Y, lille: LILLE_Y };

interface Boat {
  name: string;
  mesh: THREE.Mesh;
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
      all.push({ name: mesh.name, mesh, box: mesh.geometry.boundingBox as THREE.Box3, matrix, from });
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
      expect(count).toEqual(EXPECTED[`${id}:${variant}`] ?? EXPECTED[id] ?? {});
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

  it.each(MAPS.filter((m) => EXPECTED[m.id]))('$id ($variant) : navigation continue, aucune coque traversée', ({ id, variant, create }) => {
    vi.stubGlobal('document', fakeDocument());
    try {
      const track = create({ variant });
      const boats = movingBoats(track);
      const moving = new Set<THREE.Object3D>(boats.map((b) => b.mesh));
      const hulls: Hull[] = boats.map((b) => ({ x0: b.box.min.x, x1: b.box.max.x, z0: b.box.min.z, z1: b.box.max.z }));
      // axe de la coque : sa plus grande dimension
      const alongX = boats.map((b) => b.box.max.x - b.box.min.x > b.box.max.z - b.box.min.z);

      // 1. route de chaque bateau : positions et caps, image par image
      const n = Math.round(DURATION / STEP);
      const poses = boats.map(() => [] as THREE.Matrix4[]);
      const area = new THREE.Box2();
      const faults = new Map<string, string>();
      const fault = (kind: string, text: string): void => void (faults.has(kind) || faults.set(kind, `${kind} : ${text}`));
      let tris: Float32Array | undefined;
      const eyes = track.centerline.getSpacedPoints(Math.round(track.length / EYE_EVERY)).flatMap((p) => EYES.map((h) => p.clone().setY(p.y + h)));
      const unseen = (b: Boat, m: THREE.Matrix4): boolean => {
        tris ??= worldTriangles(track.root, (mesh) => moving.has(mesh));
        const { min, max } = b.box;
        const spots = [min.x, 0, max.x].flatMap((x) => [min.z, 0, max.z].map((z) => new THREE.Vector3(x, max.y, z).applyMatrix4(m)));
        return eyes.every((eye) => spots.every((s) => blocked(tris!, eye, s)));
      };
      for (let k = 0; k <= n; k++) {
        track.update?.(STEP, k * STEP);
        boats.forEach((b, i) => {
          b.mesh.updateWorldMatrix(true, false);
          const m = b.matrix(new THREE.Matrix4());
          area.expandByPoint(new THREE.Vector2(m.elements[12], m.elements[14]));
          const before = poses[i][k - 1]?.elements;
          poses[i].push(m);
          if (!before) return;
          const e = m.elements;
          // seul saut permis : d'un endroit caché de toute la piste à un autre
          if (Math.hypot(e[12] - before[12], e[14] - before[14]) > 20 && unseen(b, poses[i][k - 1]) && unseen(b, m)) return;
          const at = `${b.name} ${i} en (${e[12].toFixed(0)}, ${e[14].toFixed(0)}) à ${(k * STEP).toFixed(1)} s`;
          const dx = (e[12] - before[12]) / STEP;
          const dz = (e[14] - before[14]) / STEP;
          if (Math.hypot(dx, dz) > MAX_SPEED) fault(`saut de position ${i}`, `${at}, ${Math.hypot(dx, dz).toFixed(1)} m/s`);
          const c = alongX[i] ? 0 : 8;
          const [ux, uz, wx, wz] = [e[c], e[c + 2], before[c], before[c + 2]];
          const turn = Math.abs(Math.atan2(ux * wz - uz * wx, ux * wx + uz * wz)) / STEP;
          if (turn > MAX_TURN) fault(`saut de cap ${i}`, `${at}, ${turn.toFixed(2)} rad/s`);
          const drift = Math.abs(dx * uz - dz * ux) / Math.hypot(ux, uz);
          if (drift > MAX_DRIFT) fault(`dérive ${i}`, `${at}, ${drift.toFixed(1)} m/s en travers`);
        });
      }

      // 2. coques contre le décor, puis entre elles
      place(track, 0);
      area.expandByScalar(40);
      const decor = boats.map((b, i) => {
        const y = poses[i][0].elements[13];
        const same = boats.findIndex((o) => o.mesh === b.mesh);
        return same < i ? null : floatingObjects(track.root, WATER_Y[id], y + b.box.max.y, area, (mesh) => moving.has(mesh) || mesh.name === 'skyline'); // toile de fond peinte, au bout du canal de Lille
      });
      for (let k = 0; k <= n; k += HULL_EVERY) {
        const quads = boats.map((_, i) => corners(hulls[i], poses[i][k], CLEARANCE));
        quads.forEach((q, i) => {
          const e = poses[i][k].elements;
          const at = `${boats[i].name} ${i} en (${e[12].toFixed(0)}, ${e[14].toFixed(0)}) à ${(k * STEP).toFixed(1)} s`;
          const f = decor[boats.findIndex((o) => o.mesh === boats[i].mesh)]!;
          const id0 = hit(f, q);
          if (id0 >= 0) fault(`coque ${i} dans ${f.names[id0]} vers (${6 * Math.round(f.polys[id0][0] / 6)}, ${6 * Math.round(f.polys[id0][1] / 6)})`, at);
          for (let j = 0; j < i; j++) if (overlap(q, quads[j])) fault(`coques ${j} et ${i}`, at);
        });
      }
      expect([...faults.values()]).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  }, 120_000);
});
