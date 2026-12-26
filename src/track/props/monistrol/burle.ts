/**
 * Monistrol, « La burle » — le vent du nord du Velay, en fin d'après-midi d'hiver. Assemble le vent et le sol (`burleWind.ts`),
 * la neige posée sur le circuit (`burleSnow.ts`), les scènes du bord de route (`burleDecor.ts`) et la neige en mouvement
 * (`burleFx.ts`). Le tracé, les tremplins, les pads et les boîtes sont ceux du Monistrol normal.
 * Repères de conduite (jalons, manches à air, verglas, congères) hors du groupe `decor` : le mode Fluide ne les retire jamais.
 */
import * as THREE from 'three';
import type { TrackEnvironment } from '../../../core/types';
import type { Steps } from '../../../core/steps';
import * as T from '../../../physics/tuning';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import { GeometryBatch, mulberry32 } from '../../TrackBuilder';
import { RoadHeaps } from '../lille/braderieMoules';
import { installRoadHeaps } from '../lille/braderie';
import { buildBurleDecor, reserveBurle, type BurleDecor } from './burleDecor';
import { buildFlakes, buildPuffs, buildSmoke, buildStreaks, type FxState } from './burleFx';
import { litWindows, snowInstances, snowOver, snowRoad, streamIce } from './burleSnow';
import { BURLE_DRIFTS, BURLE_HEADING, BURLE_ICE, buildBurleWind, installBurleWind, type BurleWind } from './burleWind';
import { MONISTROL_ZONES, inRange } from './layout';
import { ROOFS } from './town';
import { PAL, PRIM, put, type DecorCtx } from './shared';

export const BURLE_ENVIRONMENT: TrackEnvironment = {
  skyColor: 0xa9bfdc, fogColor: 0xb7cae2, fogNear: 95, fogFar: 470,
  light: { sunColor: 0xffe3c8, sunIntensity: 1.9, hemiSky: 0xc6d6ee, hemiGround: 0x8d9fbd, hemiIntensity: 1.35 },
};

/** Teintes de construction : bas-côtés et dessus de murs enneigés, le reste comme d'habitude. */
export const BURLE_PALETTE = { offroad: 0xdfe9f4, grass: 0xe9f1f9, wallTop: 0xf3f8fd, wallColors: [0x7f7a82, 0x737079, 0x8b858b] as number[] };

export interface BurleInfo {
  wind: BurleWind;
  heaps: RoadHeaps;
  decor: BurleDecor;
  chimneys: number;
}

/** À appeler avant le relief : réserve les places et prévient la ville. */
export function prepareBurle(ctx: DecorCtx): void {
  ctx.hiver = { chimneys: [] };
  reserveBurle(ctx);
}

/** Verglas (bleu vif, liseré blanc) et ombre des congères, posés sur la chaussée. */
function groundMarks(ctx: DecorCtx): THREE.Mesh {
  const b = new GeometryBatch();
  const sp = ctx.spline;
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const C = (h: number): THREE.Color => new THREE.Color(h);
  const N = 28;
  const patch = (s: number, lat: number, A: number, B: number, rings: ReadonlyArray<readonly [number, number, number]>, wob: number): ((a: number, k: number, dy?: number) => THREE.Vector3) => {
    const at = (a: number, k: number, dy = 0): THREE.Vector3 => {
      const w = k * (1 + wob * Math.sin(a * 3 + s) + wob * 0.6 * Math.sin(a * 5 - s));
      const u = Math.cos(a) * A * w;
      const v = Math.sin(a) * B * w;
      sp.frameAt(s + u, p, t, r);
      return new THREE.Vector3(p.x + r.x * (lat + v), sp.surfaceY(s + u, lat + v) + 0.085 + dy, p.z + r.z * (lat + v));
    };
    for (const [k0, k1, c] of rings)
      for (let i = 0; i < N; i++) {
        const [a, e] = [(i * 2 * Math.PI) / N, ((i + 1) * 2 * Math.PI) / N];
        if (k0 > 0) b.quad(at(a, k0), at(e, k0), at(e, k1), at(a, k1), C(c), up);
        else b.tri(at(0, 0), at(a, k1), at(e, k1), C(c), up);
      }
    return at;
  };
  for (const { s, lat } of BURLE_ICE) {
    const at = patch(s, lat, T.BURLE_ICE_HALF_LENGTH, T.BURLE_ICE_HALF_WIDTH, [[0.9, 1, 0xffffff], [0.55, 0.9, 0x1f8fd6], [0, 0.55, 0x49b4ec]], 0.05);
    // éclats et fêlures
    for (const [a, k0, k1] of [[0.5, 0.1, 0.8], [2.4, 0.15, 0.75], [3.9, 0.1, 0.8], [5.4, 0.2, 0.7]])
      b.quad(at(a, k0, 0.01), at(a + 0.14, k0, 0.01), at(a + 0.05, k1, 0.01), at(a, k1, 0.01), C(0xe6f8ff), up);
  }
  for (const { s, lat } of BURLE_DRIFTS) patch(s, lat, T.BURLE_DRIFT_HALF_LENGTH * 1.12, T.BURLE_DRIFT_HALF_WIDTH * 1.18, [[0.8, 1, 0x4f6f96], [0, 0.8, 0xc9dbee]], 0.03);
  const mesh = new THREE.Mesh(b.build(), new THREE.MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  mesh.name = 'monistrol:burle:verglas';
  mesh.userData.bankAware = true;
  return mesh;
}

/** Manche à air pointée vers +z, rayée. */
function sockGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const o = new THREE.Matrix4();
  for (let i = 0; i < 5; i++) put(b, o, PRIM.cyl8, 0, 0, 0.35 + i * 0.66, 0.5 - i * 0.06, 0.67, 0.5 - i * 0.06, i % 2 ? 0xffffff : 0xe8542e, 0, Math.PI / 2);
  return b.build();
}

export function* addBurle(ctx: DecorCtx): Steps<BurleInfo> {
  const { track, spline, L } = ctx;
  const solid = track.materials.structure;
  const wind = buildBurleWind(spline);
  const mesh = (name: string): THREE.Mesh | undefined => track.root.getObjectByName(name) as THREE.Mesh | undefined;

  // ── Neige sur l'existant. Les couleurs qui guident le pilote (or, crème, bleu nuit du tremplin de vol) restent franches.
  const guides = [0xffc72e, 0xfff4d0, 0x1b2a4a, 0xe63946, 0xf8f8f8, 0x111111, 0xffffff];
  const water: ReadonlyArray<readonly [number, number]> = [[PAL.water, 0xc9e6f4]];
  const props = mesh('props')!;
  const windows = litWindows(props.geometry);
  snowOver(props.geometry, { keep: guides, swap: water, gables: ROOFS });
  yield;
  const relief = mesh('relief');
  if (relief) snowOver(relief.geometry, { top: 0.92, side: 0.3 });
  yield;
  for (const [name, rules] of [
    ['monistrol:details:props', {}],
    ['trottoirs-accotements', { top: 0.72, keep: guides }],
    ['pines', { top: 0.9, side: 0.28 }],
    ['broadleaf', { top: 0.92, side: 0.3, swap: [[0x4f8a3a, 0xb9cddd], [0x63a046, 0xd2e1ee]] as const }],
    ['shortcut:static', { top: 0.55, keep: guides }],
  ] as const) {
    const m = mesh(name);
    if (m) snowOver(m.geometry, rules);
  }
  for (const [name, k] of [['rocks', 0.42], ['sucs', 0.72]] as const) {
    const m = mesh(name) as THREE.InstancedMesh | undefined;
    if (m) snowInstances(m, k);
  }
  yield;
  const road = mesh('chaussée pavés-bitume');
  if (road)
    snowRoad(road, L, (t) => {
      const calm = inRange(t % 1, MONISTROL_ZONES.gorge) ? 0.1 : 0.34;
      return Math.max(calm, wind.snow(t));
    });
  const ice = streamIce(track);
  yield;

  // ── Scènes et repères
  const bend = new THREE.Vector3();
  const decor = buildBurleDecor(ctx, bend);
  yield;
  track.decor.add(windows, decor.scenery, decor.people, decor.boards);
  if (ice) track.decor.add(ice);
  const cloth = new THREE.InstancedMesh(sockGeometry(), solid, decor.socks.length);
  cloth.name = 'monistrol:burle:manches';
  cloth.frustumCulled = false;
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.5, 8), new THREE.MeshBasicMaterial({ color: 0xffa21f }));
  beacon.name = 'monistrol:burle:gyrophare';
  beacon.position.copy(decor.beacon);
  track.decor.add(beacon);
  const heaps = new RoadHeaps(spline, BURLE_DRIFTS, mulberry32(431), {
    name: 'monistrol:burle:tas',
    pieces: 44,
    geometry: snowball,
    colors: [0xffffff, 0xf0f6fd, 0xdce9f6, 0xc8dbee],
    size: 0.86,
    halfLength: T.BURLE_DRIFT_HALF_LENGTH,
    halfWidth: T.BURLE_DRIFT_HALF_WIDTH,
    reformDelay: T.BURLE_DRIFT_REFORM_DELAY,
  });
  track.root.add(groundMarks(ctx), decor.markers, cloth, heaps.mesh);
  yield;

  // ── Neige en mouvement
  const calm = reducedMotionActive();
  const fx: FxState = { drift: new THREE.Vector3(), blow: { value: 0 }, time: { value: 0 } };
  const chimneys = ctx.hiver?.chimneys ?? [];
  const puffs = buildPuffs(heaps);
  track.decor.add(buildFlakes(fx, calm), buildStreaks(track, ctx.height, fx), buildSmoke(chimneys, fx), puffs.mesh);

  // ── Jeu : vent, sol, congères
  track.variant = 'burle';
  installBurleWind(track, wind);
  installRoadHeaps(track, heaps, T.BURLE_DRIFT_GRIP);

  track.updateCrowd = (time, karts, n) => {
    heaps.update(time, karts, n, calm ? 0.5 : 1);
    puffs.update(time);
  };

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  const [hx, hz] = [Math.sin(BURLE_HEADING), Math.cos(BURLE_HEADING)];
  let blow = 0;
  track.addUpdater((dt, time) => {
    // Tout se lève dès l'annonce, puis forcit avec la rafale.
    const want = wind.warn > 0 ? 0.35 + 0.65 * Math.max(0.6 * wind.warn, wind.force) : 0;
    blow += (want - blow) * Math.min(1, dt * 4);
    fx.blow.value = calm ? blow * 0.5 : blow;
    fx.time.value = time % 1000;
    const speed = (2.5 + 15 * blow) * (calm ? 0.4 : 1) * dt;
    fx.drift.x = (fx.drift.x + hx * speed) % 4400;
    fx.drift.z = (fx.drift.z + hz * speed) % 4400;
    fx.drift.y = (time * 0.9) % 900;
    const sway = calm ? 0 : 0.35 + 1.25 * blow;
    bend.set(hx * sway, hz * sway, calm ? 0 : time % 628.3);
    const yaw = Math.atan2(wind.dirX, wind.dirZ);
    for (let i = 0; i < decor.socks.length; i++) {
      e.set(1.2 * (1 - blow) + 0.08 * blow * Math.sin(time * 9 + i), yaw + 0.12 * blow * Math.sin(time * 6 + i * 2), 0, 'YXZ');
      cloth.setMatrixAt(i, m.compose(decor.socks[i], q.setFromEuler(e), one));
    }
    cloth.instanceMatrix.needsUpdate = true;
    // Gyrophare : pulsation lente et douce, sans clignotement.
    const glow = calm ? 1 : 1 + 0.16 * Math.sin(time * 3);
    beacon.scale.set(glow, 1, glow);
  });
  return { wind, heaps, decor, chimneys: chimneys.length };
}

/** Boule de neige irrégulière (longueur 1), blanche : la teinte vient de l'instance. */
function snowball(): THREE.BufferGeometry {
  const src = new THREE.IcosahedronGeometry(0.5, 0);
  const b = new GeometryBatch();
  b.add(src, new THREE.Matrix4().makeScale(1.05, 0.8, 1), 0xffffff);
  src.dispose();
  return b.build();
}
