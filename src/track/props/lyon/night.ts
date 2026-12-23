/**
 * Lyon de nuit — Fête des Lumières (variante `'night'`).
 *
 * - Ciel nuit, brouillard bleu nuit, lune faible (Game via `environment.light`), phares des karts (`headlights.ts`).
 * - Lumignons rouges, bleus, verts, jaunes et violets sur les murets et les rebords de fenêtre, lampions et ballons des
 *   passants, ampoules de la grande roue : un seul nuage de points (lumignons.ts).
 * - Façades et monuments animés, reflets sur les fleuves : programmes des matériaux existants (fete.ts), 0 draw call.
 * - Projecteurs qui balaient le ciel depuis Fourvière et Bellecour : 1 maillage additif.
 * - Halos des réverbères au sol : 1 InstancedMesh additif.
 * Pas de post-traitement. Draw calls ajoutés : 3, moins 1 (bougies de jour retirées), plus 1 par kart pour les phares.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { placeY } from '../hambourg/kit';
import { ROUE, lightUp, lightWater, tagMonuments, tagTown } from './fete';
import { BASILICA_POS, STATUE_POS, TUNNEL } from './layout';
import { LIGHT, LightField, skyBeams, type Beam } from './lumignons';
import { CELL_NAMES, LUMIGNONS, facadeSills, lyonNightTexture } from './town';
import type { HeightField } from './terrain';
import type { Traboule } from './surfaces';
import type { LyonVille } from './ville';

export interface LyonNightInfo {
  /** Lumignons en volume : murets et rebords de fenêtre. */
  lumignons: number;
  windowLumignons: number;
  /** Lampions et ballons portés par les passants. */
  carried: number;
  lampPools: number;
  beams: number;
  animatedFacades: number;
  /** Triangles éclairés par motif de monument (`MOTIF`). */
  stages: ReadonlyMap<number, number>;
  /** Façades dont la carte émissive porte lumignons, fenêtres et vitrines. */
  litWindows: number;
}

type City = { lampSpots: readonly THREE.Vector3[]; facadeMaterial: THREE.MeshToonMaterial; ville: LyonVille };

/** Écart (m) entre deux lumignons sur le muret, taille (m) du halo au bord de la piste et aux fenêtres. */
const WALL_STEP = 1.5;
const WALL_SIZE = 1.4;
const SILL_SIZE = 1.1;
/** Au-delà de cette distance de la piste (m), les lumignons peints dans la carte émissive suffisent. */
const SILL_REACH = 46;

/** Lumignons en volume sur les rebords de fenêtre des façades proches de la piste. */
function windowLights(field: LightField, ville: LyonVille): number {
  const cache = new Map<string, ReturnType<typeof facadeSills>>();
  let n = 0;
  for (const h of ville.maisons) {
    const [sx, cx] = [Math.sin(h.yaw), Math.cos(h.yaw)];
    const [fx, fz] = [h.x + sx * (h.d / 2 + 0.14), h.z + cx * (h.d / 2 + 0.14)];
    if (ville.dist(fx, fz) > SILL_REACH || ville.dist(fx, fz) > ville.dist(h.x, h.z)) continue; // façade tournée vers la piste
    let c = cache.get(h.cell);
    if (!c) cache.set(h.cell, (c = facadeSills(h.cell)));
    for (const [k, s] of c.sills.entries()) {
      const m = Math.max(2, Math.round((s.x1 - s.x0) / 0.62));
      for (let i = 0; i < m; i++) {
        const u = ((s.x0 + ((s.x1 - s.x0) * (i + 0.5)) / m) / c.mw - 0.5) * h.w;
        field.add(LIGHT.verre, fx + cx * u, h.y + ((s.y + 0.2) / c.mh) * h.h, fz - sx * u, SILL_SIZE, LUMIGNONS[(i + k * 2 + n) % 5], (n * 0.618) % 1, i % 2 === 1);
        n++;
      }
    }
  }
  return n;
}

/** Lampions et ballons tenus par les passants : ils suivent leur marche. */
function carriedLights(field: LightField, root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isInstancedMesh || !mesh.name.startsWith('passants:')) return;
    const anim = mesh.geometry.getAttribute('iAnim');
    const e = mesh.instanceMatrix.array;
    const few = mesh.count * 0.4; // foule gardée en qualité basse (common/crowd.ts)
    for (let i = 0; i < mesh.count; i++) {
      if (i % 5 > 1) continue;
      const mode = anim.getX(i);
      const [dx, dz] = [e[i * 16 + 8], e[i * 16 + 10]]; // +z local, à l'échelle
      const range = anim.getZ(i);
      const walk = mode > 1.5 ? { dx: dx * range, dz: dz * range, w: anim.getW(i) / Math.max(range, 0.1), phase: anim.getY(i) } : undefined;
      const balloon = i % 15 === 0;
      const [x, y, z] = [e[i * 16 + 12] - dz * 0.4, e[i * 16 + 13], e[i * 16 + 14] + dx * 0.4];
      const color = LUMIGNONS[(i / 5 + (i % 5) * 2 + 0.01) % 5 | 0];
      if (balloon) field.add(LIGHT.ballon, x, y + 2.2, z, 1.9, color, (i * 0.37) % 1, i >= few, walk);
      else field.add(LIGHT.lampion, x, y + 1.35, z, 0.95, color, (i * 0.37) % 1, i >= few, walk);
    }
  });
}

/** Ampoules de la grande roue : jante et rayons, couleurs qui tournent. */
function wheelLights(field: LightField): void {
  const m = placeY(ROUE.x, 0, ROUE.z, ROUE.yaw);
  const p = new THREE.Vector3();
  const put = (a: number, r: number): void => {
    p.set(Math.cos(a) * r, ROUE.cy + Math.sin(a) * r, 0).applyMatrix4(m);
    field.add(LIGHT.ampoule, p.x, p.y, p.z, 0.95, 0xffffff, (a / (Math.PI * 2)) * 2 + r * 0.045, false);
  };
  for (let i = 0; i < 42; i++) put((i / 42) * Math.PI * 2, ROUE.r + 0.35);
  for (let i = 0; i < 14; i++) for (const r of [2.6, 4.6, 6.6, 8.6]) put((i / 14) * Math.PI * 2, r);
}

export function applyLyonNight(
  track: BuiltTrack,
  hf: HeightField,
  trab: Traboule,
  city: City,
): LyonNightInfo {
  const spline = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;
  track.variant = 'night';
  track.name = `${track.name} (Fête des Lumières)`;
  track.environment = {
    skyColor: 0x0b1030,
    fogColor: 0x161c3c,
    fogNear: 90,
    fogFar: 520,
    light: { sunColor: 0x8ea2ff, sunIntensity: 0.55, hemiSky: 0x3c4a8e, hemiGround: 0x1d1626, hemiIntensity: 0.8 },
    headlights: true,
  };

  // --- Éclairage de façade : structures un peu émissives (chaud), sol un peu bleuté
  track.materials.structure.emissive = new THREE.Color(0x24170a);
  const terrain = track.root.getObjectByName('terrain') as THREE.Mesh | undefined;
  if (terrain) (terrain.material as THREE.MeshToonMaterial).emissive = new THREE.Color(0x070a16);

  // --- Fenêtres, vitrines et enseignes allumées : carte émissive, même maillage et même draw call
  const lit = lyonNightTexture();
  city.facadeMaterial.emissive = new THREE.Color(lit ? 0xffffff : 0x24170a);
  city.facadeMaterial.emissiveIntensity = lit ? 0.95 : 1;
  city.facadeMaterial.emissiveMap = lit;
  city.facadeMaterial.needsUpdate = true;

  // --- Façades et monuments : motifs animés, projetés sur les volumes par les matériaux existants
  const time = { value: 0 };
  const towns: THREE.Mesh[] = [];
  const shared: THREE.Mesh[] = [];
  track.root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.name === 'lyon:town') towns.push(mesh);
    else if (mesh.material === track.materials.structure) shared.push(mesh);
  });
  let shows = 0;
  for (const mesh of towns) shows += tagTown(mesh, city.ville.atlas, CELL_NAMES);
  const stages = tagMonuments(shared, hf);
  lightUp(city.facadeMaterial, time, false);
  lightUp(track.materials.structure, time, true);
  const water = track.root.getObjectByName('lyon:water') as THREE.Mesh;
  water.renderOrder = 4; // après la ville : l'eau cachée par les immeubles n'est pas calculée
  lightWater(water.material as THREE.MeshToonMaterial, time);

  // --- Lumignons sur les deux murets (hors tunnel et brèche de la traboule), aux fenêtres, dans les mains
  track.root.getObjectByName('lyon:details:flames')?.removeFromParent(); // bougies du jour : remplacées
  const field = new LightField();
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const m = new THREE.Matrix4();
  let along = 0;
  for (let s = 1; s < L; s += WALL_STEP) {
    if (s > TUNNEL.s0 - 4 && s < TUNNEL.s1 + 4) continue;
    spline.frameAt(s, p, t, r);
    for (const side of [-1, 1]) {
      const x = p.x + r.x * side * (W + 0.25);
      const z = p.z + r.z * side * (W + 0.25);
      trab.locate(x, z);
      if (trab.u > -3 && trab.u < trab.len + 3 && Math.abs(trab.v) <= trab.halfWidth + 1) continue;
      field.add(LIGHT.verre, x, spline.surfaceY(s, side * W) + 1.17, z, WALL_SIZE, LUMIGNONS[along % 5], (along * 0.618) % 1, along % 4 > 1);
      along++;
    }
  }
  const sills = windowLights(field, city.ville);
  carriedLights(field, track.root);
  wheelLights(field);

  // --- Halos des réverbères au sol (positions reprises des lanternes)
  const poolSeg = 12;
  const poolPos: number[] = [];
  const poolCol: number[] = [];
  const warm = new THREE.Color(0xffb35a).multiplyScalar(0.5);
  for (let k = 0; k < poolSeg; k++) {
    const a0 = (k / poolSeg) * Math.PI * 2;
    const a1 = ((k + 1) / poolSeg) * Math.PI * 2;
    poolPos.push(0, 0, 0, Math.cos(a1) * 4.5, 0, Math.sin(a1) * 4.5, Math.cos(a0) * 4.5, 0, Math.sin(a0) * 4.5);
    poolCol.push(warm.r, warm.g, warm.b, 0, 0, 0, 0, 0, 0);
  }
  const poolGeo = new THREE.BufferGeometry();
  poolGeo.setAttribute('position', new THREE.Float32BufferAttribute(poolPos, 3));
  poolGeo.setAttribute('color', new THREE.Float32BufferAttribute(poolCol, 3));
  const poolMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const nHeads = city.lampSpots.length;
  const pools = new THREE.InstancedMesh(poolGeo, poolMat, Math.max(1, nHeads));
  pools.name = 'lyon:night:lampPools';
  const hp = new THREE.Vector3();
  for (let i = 0; i < nHeads; i++) {
    hp.copy(city.lampSpots[i]);
    const g = track.sampleGround(hp.x, hp.z);
    const y = (g ? g.height : hp.y - 3.9) + 0.06; // hors piste : pied du réverbère
    m.makeTranslation(hp.x, y, hp.z);
    pools.setMatrixAt(i, m);
  }
  pools.count = nHeads;
  pools.instanceMatrix.needsUpdate = true;
  pools.computeBoundingSphere();
  pools.renderOrder = 4;

  // --- Projecteurs : quatre à Bellecour autour de la statue, cinq à Fourvière derrière la basilique
  const beams: Beam[] = [];
  const hill = hf.heightAt(BASILICA_POS.x, BASILICA_POS.z);
  const tones = [0x66a8ff, 0xff5fb0, 0xffd070, 0x9a6bff, 0x59f0c0];
  for (const [i, [dx, dz]] of ([[-9, -9], [9, -9], [9, 9], [-9, 9]] as const).entries())
    beams.push({ x: STATUE_POS.x + dx, y: 0.6, z: STATUE_POS.z + dz, az: Math.atan2(dx, dz), swing: 0.7, el: 1.12, len: 210, color: tones[i], phase: i * 0.25 });
  for (let i = 0; i < 5; i++)
    beams.push({ x: BASILICA_POS.x - 34, y: hill + 3, z: BASILICA_POS.z - 24 + i * 12, az: Math.PI / 2 + (2 - i) * 0.42, swing: 0.4, el: 0.95 + (i % 2) * 0.2, len: 260, color: tones[(i + 1) % 5], phase: i * 0.21 });
  for (const b of beams) field.add(LIGHT.ampoule, b.x, b.y, b.z, 1.6, b.color, b.phase);
  // un sur deux d'abord : la qualité basse n'en garde que la première moitié
  const sky = skyBeams([...beams.filter((_, i) => i % 2 === 0), ...beams.filter((_, i) => i % 2 === 1)], time);

  track.decor.add(field.build(time), pools, sky);
  track.addUpdater((_dt, now) => {
    time.value = now;
  });
  return {
    lumignons: field.counts[LIGHT.verre], windowLumignons: sills, carried: field.counts[LIGHT.lampion] + field.counts[LIGHT.ballon],
    lampPools: nHeads, beams: beams.length, animatedFacades: shows, stages, litWindows: city.ville.maisons.length,
  };
}
