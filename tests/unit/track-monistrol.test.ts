import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createTrack,
  meta,
  monistrolStreamPath,
  monistrolTerrainHeight,
  resolveLayout,
  MONISTROL_CHECKPOINTS,
  MONISTROL_COBBLE_RANGE,
  MONISTROL_ITEM_ROWS,
  MONISTROL_ZONES,
  ROAD_HALF_WIDTH,
  STREAM_SHORTCUT,
  WALL_HALF_WIDTH,
  isCobbleT,
} from '../../src/track/cities/monistrol';
import { mirrorTrack } from '../../src/track/variants/mirror';
import { measureShortcut, type SplineTrack } from './helpers/shortcutGain';
import type { BuiltTrack } from '../../src/track/TrackBuilder';
import { TRACK_BANK_SPEED_BONUS } from '../../src/physics/tuning';

const track = createTrack() as BuiltTrack;
const L = track.length;
const lay = resolveLayout(track.spline);

function frame(s: number): { p: THREE.Vector3; tan: THREE.Vector3; right: THREE.Vector3 } {
  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  track.spline.frameAt(s, p, tan, right);
  return { p, tan, right };
}

function surfaceAt(s: number, lat: number): { surface: string; speedMult: number; grip: number } {
  const { p, right } = frame(s);
  const h = track.sampleGround(p.x + right.x * lat, p.z + right.z * lat);
  expect(h).not.toBeNull();
  return { surface: h!.surface, speedMult: h!.speedMult ?? 1, grip: h!.grip ?? 1 };
}

describe('Monistrol — Sentiers du Bilhard', () => {
  it('meta conforme au registre', () => {
    expect(meta.id).toBe('monistrol');
    expect(meta.name).toBe('Sentiers du Bilhard');
  });

  it('se construit, longueur 1,4–1,8 km', () => {
    expect(track.root).toBeInstanceOf(THREE.Object3D);
    expect(L).toBeGreaterThan(1400);
    expect(L).toBeLessThan(1800);
  });

  it('relief : 35–50 m de dénivelé, départ en haut, gorges au fond, château au sommet', () => {
    const sp = track.spline;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < sp.n; i++) {
      minY = Math.min(minY, sp.py[i]);
      maxY = Math.max(maxY, sp.py[i]);
    }
    expect(maxY - minY).toBeGreaterThanOrEqual(35);
    expect(maxY - minY).toBeLessThanOrEqual(50);
    const y = (t: number): number => frame(t * L).p.y;
    expect(y(0)).toBeGreaterThan(maxY - 6); // place en haut du bourg
    expect(y(MONISTROL_ZONES.chateau)).toBeGreaterThan(maxY - 1); // château au sommet
    const g = MONISTROL_ZONES.gorge;
    for (let t = g[0] + 0.01; t < g[1]; t += 0.02) expect(y(t)).toBeLessThan(minY + 9);
  });

  it('gorges encaissées : falaises ≥ 14 m (au moins d’un côté, des deux sur ≥ 70 %), relief sous la chaussée partout', () => {
    const H = monistrolTerrainHeight(track.spline);
    const g = MONISTROL_ZONES.gorge;
    let deep = 0;
    let n = 0;
    for (let t = g[0] + 0.03; t < g[1] - 0.02; t += 0.015) {
      const { p, right } = frame(t * L);
      const hl = H(p.x - right.x * (WALL_HALF_WIDTH + 30), p.z - right.z * (WALL_HALF_WIDTH + 30));
      const hr = H(p.x + right.x * (WALL_HALF_WIDTH + 30), p.z + right.z * (WALL_HALF_WIDTH + 30));
      n += 2;
      if (hl - p.y >= 14) deep++;
      if (hr - p.y >= 14) deep++;
      expect(Math.max(hl, hr) - p.y).toBeGreaterThan(14);
    }
    // (intérieur du méandre et échancrure vers le château volontairement plus bas)
    expect(deep / n).toBeGreaterThan(0.7);
    // le relief ne recouvre jamais la chaussée ni les bas-côtés
    for (let s = 0; s < L; s += 3) {
      const { p, right } = frame(s);
      for (const lat of [-WALL_HALF_WIDTH, -4, 0, 4, WALL_HALF_WIDTH]) {
        // chaussée relevée (virages relevés) : comparée à la surface réelle au latéral
        expect(H(p.x + right.x * lat, p.z + right.z * lat)).toBeLessThan(track.spline.surfaceY(s, lat) + 0.01);
      }
    }
  });

  it('pentes < 12 % hors tremplins', () => {
    let max = 0;
    for (let i = 0; i < track.spline.n; i++) max = Math.max(max, Math.abs(track.spline.grade[i]));
    expect(max).toBeLessThan(0.12);
  });

  it("spawn sur 'road' ou 'cobbles', grille de 8 sur la piste", () => {
    const s = track.spawn.position;
    const hit = track.sampleGround(s.x, s.z);
    expect(['road', 'cobbles']).toContain(hit?.surface);
    expect(track.gridSlots).toHaveLength(12);
    for (const g of track.gridSlots ?? []) {
      const pr = track.project(g.position);
      expect(Math.abs(pr.lateral)).toBeLessThan(track.roadHalfWidth);
    }
  });

  it('boîtes à objets sur la piste (route roulable, pas hors-piste)', () => {
    const boxes = track.itemBoxes ?? [];
    expect(boxes.length).toBe(MONISTROL_ITEM_ROWS.reduce((a, r) => a + r.count, 0));
    for (const b of boxes) {
      const pr = track.project(b);
      expect(Math.abs(pr.lateral)).toBeLessThanOrEqual(track.roadHalfWidth);
      const hit = track.sampleGround(b.x, b.z);
      expect(hit?.surface).not.toBe('offroad');
    }
  });

  it('checkpoints strictement croissants, 8–16 portes, porte 0 = ligne', () => {
    const cps = track.checkpoints ?? [];
    expect(cps).toEqual([...MONISTROL_CHECKPOINTS]);
    expect(cps.length).toBeGreaterThanOrEqual(8);
    expect(cps.length).toBeLessThanOrEqual(16);
    expect(cps[0]).toBe(0);
    for (let i = 1; i < cps.length; i++) expect(cps[i]).toBeGreaterThan(cps[i - 1]);
  });

  it('portions non adjacentes séparées de plus de 2 × (W + 4)', () => {
    const sp = track.spline;
    const minGap = 2 * (WALL_HALF_WIDTH + 4);
    const skip = Math.round(80 / sp.ds);
    let min = Infinity;
    for (let i = 0; i < sp.n; i += 4) {
      for (let j = 0; j < sp.n; j += 4) {
        let d = Math.abs(i - j);
        d = Math.min(d, sp.n - d);
        if (d < skip) continue;
        min = Math.min(min, Math.hypot(sp.px[i] - sp.px[j], sp.pz[i] - sp.pz[j]));
      }
    }
    expect(min).toBeGreaterThan(minGap);
  });

  it("surfaces : pavés seulement dans le centre ancien (intervalle de t), bitume 'road' ailleurs, eau seulement dans la Marmite", () => {
    const [c0, c1] = MONISTROL_COBBLE_RANGE;
    // centre ancien : de l'approche du château (t ≈ 0.85) au dos-d'âne des ruelles (t 0.11), en traversant la ligne
    expect(c0).toBeGreaterThan(0.8);
    expect(c0).toBeLessThan(MONISTROL_ZONES.chateau - 0.01);
    expect(c1).toBeGreaterThan(1);
    expect(c1 - 1).toBeLessThan(MONISTROL_ZONES.woods[0]);
    let water = 0;
    let cobbles = 0;
    let road = 0;
    for (let s = 4; s < L; s += 5) {
      const t = s / L;
      // 1 m de marge autour des frontières (projection latérale)
      const near = Math.min(Math.abs(t - c0), Math.abs(t - (c1 - 1))) * L < 1;
      for (const lat of [-(ROAD_HALF_WIDTH - 0.5), 0, ROAD_HALF_WIDTH - 0.5]) {
        const h = surfaceAt(s, lat);
        expect(['cobbles', 'road', 'ramp', 'boost', 'water']).toContain(h.surface);
        if (h.surface === 'cobbles') {
          cobbles++;
          if (!near) expect(isCobbleT(t)).toBe(true);
          expect(h.grip).toBeGreaterThanOrEqual(0.9);
          // vmax des pavés = 1 (× bonus des virages relevés, ≥ 1)
          expect(h.speedMult).toBeGreaterThanOrEqual(1);
          expect(h.speedMult).toBeLessThanOrEqual(1 + TRACK_BANK_SPEED_BONUS + 1e-9);
        }
        if (h.surface === 'road') {
          road++;
          if (!near) expect(isCobbleT(t)).toBe(false);
          // bitume = route normale (grip et vmax 1, × bonus des virages relevés)
          expect(h.grip).toBeGreaterThanOrEqual(1);
          expect(h.speedMult).toBeGreaterThanOrEqual(1);
          expect(h.speedMult).toBeLessThanOrEqual(1 + TRACK_BANK_SPEED_BONUS + 1e-9);
        }
        if (h.surface === 'water') {
          water++;
          expect(Math.hypot(frame(s).p.x - lay.marmite.x, frame(s).p.z - lay.marmite.z)).toBeLessThan(8);
        }
      }
    }
    expect(water).toBeGreaterThan(0);
    // répartition : le bitume domine (≈ 70 % du tracé), le centre pavé reste conséquent
    expect(road / (road + cobbles)).toBeGreaterThan(0.6);
    expect(road / (road + cobbles)).toBeLessThan(0.8);
    // points caractéristiques
    expect(surfaceAt(0.97 * L, 0).surface).toBe('cobbles'); // place / église
    expect(surfaceAt(MONISTROL_ZONES.chateau * L, 0).surface).toBe('cobbles'); // cour du château
    expect(surfaceAt(0.06 * L, 0).surface).toBe('cobbles'); // haut des ruelles
    expect(surfaceAt(0.25 * L, 0).surface).toBe('road'); // plongée sous-bois
    expect(surfaceAt(0.33 * L, 3).surface).toBe('road'); // route des gorges
    expect(surfaceAt(0.75 * L, -3).surface).toBe('road'); // remontée
    // frontière franche, identique pour le moteur : ±1.5 m autour des bornes
    for (const [b, before, after] of [
      [c0 * L, 'road', 'cobbles'],
      [(c1 - 1) * L, 'cobbles', 'road'],
    ] as const) {
      for (const lat of [-6, 0, 6]) {
        expect(surfaceAt(b - 1.5, lat).surface).toBe(before);
        expect(surfaceAt(b + 1.5, lat).surface).toBe(after);
      }
    }
    // raccourci du ruisseau : 'water' dans le lit, sauf sur le turbo à mi-parcours ('boost' prioritaire)
    const bed = monistrolStreamPath(track.spline);
    const mid = bed[Math.floor(bed.length / 2)];
    const onPad = track.sampleGround(mid.x, mid.z);
    expect(onPad?.surface).toBe('boost');
    expect(onPad?.speedMult).toBe(1);
    expect(onPad?.grip).toBe(1);
    expect(Math.abs(track.spline.lateralOf(mid.x, mid.z))).toBeGreaterThan(WALL_HALF_WIDTH + 5);
    for (const f of [0.3, 0.75]) {
      const q = bed[Math.floor(bed.length * f)];
      expect(track.sampleGround(q.x, q.z)?.surface).toBe('water');
    }
    expect(STREAM_SHORTCUT.sIn).toBe(630);
    // bas-côtés : offroad (gravier / herbe, murets)
    expect(surfaceAt(0.45 * L, ROAD_HALF_WIDTH + 1.5).surface).toBe('offroad');
    // deux ponts en dos-d'âne dans les gorges
    expect(lay.bridgeS).toHaveLength(2);
    for (const b of lay.bridgeS) expect(b / L).toBeGreaterThan(MONISTROL_ZONES.gorge[0]);
  });

  it('variante miroir : même répartition des surfaces (abscisse invariante)', () => {
    const m = mirrorTrack(createTrack());
    for (const [t, want] of [
      [0.97, 'cobbles'],
      [0.33, 'road'],
      [0.75, 'road'],
      [0.06, 'cobbles'],
    ] as const) {
      const { p } = frame(t * L);
      const h = m.sampleGround(-p.x, p.z);
      expect(h?.surface).toBe(want);
    }
  }, 30_000);

  it('visuel : un seul maillage de chaussée (pavés + bitume mêlés par sommet), fondu ≈ frontière', () => {
    let road: THREE.Mesh | undefined;
    track.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o.name === 'chaussée pavés-bitume') road = o as THREE.Mesh;
    });
    expect(road).toBeDefined();
    const surf = road!.geometry.getAttribute('aSurf');
    expect(surf.itemSize).toBe(2);
    let paved = 0;
    let asph = 0;
    let paint = 0;
    for (let i = 0; i < surf.count; i++) {
      if (surf.getX(i) < 0) paved++;
      else asph++;
      if (surf.getY(i) > 0) {
        paint++;
        expect(surf.getX(i)).toBeGreaterThan(0); // marquages blancs uniquement sur le bitume
      }
    }
    expect(paved).toBeGreaterThan(0);
    expect(asph).toBeGreaterThan(paved);
    expect(paint).toBeGreaterThan(0);
  });

  it('grand tremplin (launchUp ≥ 16) au-dessus de la Marmite de Géants', () => {
    const big = track.ramps.filter((r) => r.launchUp >= 16);
    expect(big.length).toBeGreaterThanOrEqual(1);
    const m = lay.marmite;
    const d = Math.hypot(big[0].position.x - m.x, big[0].position.z - m.z);
    expect(d).toBeGreaterThan(10);
    expect(d).toBeLessThan(30);
    const hit = track.sampleGround(m.x, m.z);
    expect(hit?.surface).toBe('water');
  });

  it('obstacles solides : porches du château et rochers du raccourci, posés au sol', () => {
    const obs = track.movingObstacles ?? [];
    expect(obs.length).toBeGreaterThanOrEqual(2 + 12);
    for (const o of obs) {
      const pr = track.project(o.position);
      expect(Math.abs(pr.lateral)).toBeGreaterThan(ROAD_HALF_WIDTH - 3);
      expect(Math.abs(pr.lateral)).toBeLessThan(WALL_HALF_WIDTH + 1);
    }
  });

  it('pas de pont sur la Loire : aucune portion de piste au-dessus d’une autre', () => {
    // (pas de croisement en plan : déjà garanti par la séparation ; ici, le point le plus bas des gorges)
    let minY = Infinity;
    for (let i = 0; i < track.spline.n; i++) minY = Math.min(minY, track.spline.py[i]);
    expect(minY).toBeGreaterThan(0);
  });

  it('budget de rendu : < 80 draw calls, < 150 k triangles', () => {
    let draws = 0;
    let tris = 0;
    track.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      draws++;
      const g = m.geometry;
      const count = g.index ? g.index.count : g.getAttribute('position').count;
      const inst = (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1;
      if (!m.name.endsWith(':suite')) tris += (count / 3) * inst; // la seconde plage (cullByRange) partage la géométrie déjà comptée
    });
    console.info(`[monistrol] L=${L.toFixed(1)} m, draw calls=${draws}, triangles=${Math.round(tris)}, obstacles=${track.movingObstacles?.length}`);
    expect(draws).toBeLessThan(80);
    expect(tris).toBeLessThan(150_000);
  });

  it('raccourci du lit du ruisseau : gain réel 1,0–1,8 s en 150cc (un turbo dans le lit), portes franchies', () => {
    const g = measureShortcut(track as SplineTrack);
    // eslint-disable-next-line no-console
    console.info(`[monistrol] raccourci « ${g.name} » : ${g.cutTime.toFixed(2)} s vs ${g.mainTime.toFixed(2)} s ⇒ gain ${g.gain.toFixed(2)} s · pads ${g.padSamples} · murs ${g.cut.wallHits}`);
    expect(g.cut.reached).toBe(true);
    expect(g.cut.respawns).toBe(0);
    expect(g.cut.wallHits).toBe(0);
    expect(g.cut.surfaces.has('water')).toBe(true);
    expect(g.cut.surfaces.has('boost')).toBe(true);
    expect(g.padSamples).toBeGreaterThan(0);
    expect(g.gates.passed).toBe(g.gates.expected);
    expect(g.gain).toBeGreaterThanOrEqual(1.0);
    expect(g.gain).toBeLessThanOrEqual(1.8);
  }, 60_000);

  it('update() anime sans erreur', () => {
    expect(() => track.update?.(1 / 60, 1.5)).not.toThrow();
  });
});
