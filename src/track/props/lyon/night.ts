/**
 * Lyon de nuit — Fête des Lumières (variante `'night'`).
 *
 * - Ciel nuit, brouillard bleu nuit, soleil faible bleuté (lune) + hémisphérique sombre (Game via `environment.light`).
 * - Phares des karts (`environment.headlights` → `variants/headlights.ts`, 1 draw call / kart).
 * - Façades illuminées : fenêtres des immeubles émissives (attribut `glow` + shader), structures légèrement
 *   émissives (éclairage de façade chaud).
 * - Lumignons (bougies en verre) sur le haut des murs : 1 InstancedMesh.
 * - Halos des réverbères au sol : 1 InstancedMesh additif.
 * - Projections colorées animées sur la basilique de Fourvière et l'Opéra : 1 maillage additif, texture à UV défilants.
 * Pas de bloom (coût d'un post-traitement plein écran) : couleurs émissives / additives uniquement.
 * Draw calls ajoutés : 3 (+ 1 par kart pour les phares).
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { mulberry32 } from '../../TrackBuilder';
import { PAL, placeMatrix } from './kit';
import { BASILICA_POS, OPERA_POS, CITY_Y, TUNNEL } from './layout';
import type { HeightField } from './terrain';
import type { Traboule } from './surfaces';

export interface LyonNightInfo {
  lumignons: number;
  lampPools: number;
  projectionQuads: number;
  litWindowsVerts: number;
}

/** Texture des projections : bandes diagonales multicolores + pois (64×64, répétée). */
function projectionTexture(): THREE.DataTexture {
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  const hues = [0xff3fa4, 0x34d6ff, 0xffd23f, 0x8a5bff, 0x3dffa0, 0xff7a2f];
  const c = new THREE.Color();
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const band = Math.floor(((x + y) / n) * 3) % hues.length;
      c.setHex(hues[(band + Math.floor(y / 16)) % hues.length]);
      const dx = (x % 16) - 8;
      const dy = (y % 16) - 8;
      const dot = dx * dx + dy * dy < 12;
      const stripe = ((x + y) % 16) < 9;
      const k = dot ? 1 : stripe ? 0.75 : 0.18;
      const o = (y * n + x) * 4;
      data[o] = Math.round(c.r * 255 * k);
      data[o + 1] = Math.round(c.g * 255 * k);
      data[o + 2] = Math.round(c.b * 255 * k);
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Plans de projection (repère local du monument, face vers +z local sauf `nx`). */
interface ProjPlane {
  m: THREE.Matrix4;
  /** Centre local, normale locale, largeur (x local ou z local), hauteur. */
  c: [number, number, number];
  n: [number, number, number];
  w: number;
  h: number;
}

function addPlane(pos: number[], uv: number[], pl: ProjPlane): void {
  const c = new THREE.Vector3(...pl.c).applyMatrix4(pl.m);
  const n = new THREE.Vector3(...pl.n).transformDirection(pl.m);
  const up = new THREE.Vector3(0, 1, 0);
  const r = new THREE.Vector3().crossVectors(n.clone().negate(), up).normalize();
  const hw = pl.w / 2;
  const hh = pl.h / 2;
  const P = (sx: number, sy: number): THREE.Vector3 => c.clone().addScaledVector(r, sx * hw).addScaledVector(up, sy * hh);
  const q = [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)];
  const t = [
    [0, 0],
    [pl.w / 8, 0],
    [pl.w / 8, pl.h / 8],
    [0, pl.h / 8],
  ];
  const e1 = q[1].clone().sub(q[0]);
  const e2 = q[2].clone().sub(q[0]);
  const order = e1.cross(e2).dot(n) > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
  for (const k of order) {
    pos.push(q[k].x, q[k].y, q[k].z);
    uv.push(t[k][0], t[k][1]);
  }
}

export function applyLyonNight(track: BuiltTrack, hf: HeightField, trab: Traboule): LyonNightInfo {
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
  track.materials.terrain.emissive = new THREE.Color(0x070a16);

  // --- Fenêtres allumées : attribut `glow` sur la géométrie des immeubles + émissif dans le shader
  let litWindowsVerts = 0;
  const buildings = track.root.getObjectByName('lyon:buildings') as THREE.InstancedMesh | undefined;
  if (buildings) {
    const geo = buildings.geometry.clone();
    const col = geo.getAttribute('color') as THREE.BufferAttribute;
    const win = new THREE.Color(PAL.window);
    const glow = new Float32Array(col.count);
    for (let i = 0; i < col.count; i++) {
      if (Math.abs(col.getX(i) - win.r) < 1e-3 && Math.abs(col.getY(i) - win.g) < 1e-3 && Math.abs(col.getZ(i) - win.b) < 1e-3) {
        glow[i] = 1;
        litWindowsVerts++;
      }
    }
    geo.setAttribute('glow', new THREE.BufferAttribute(glow, 1));
    buildings.geometry = geo;
    const mat = (buildings.material as THREE.MeshToonMaterial).clone();
    mat.emissive = new THREE.Color(0x24170a);
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float glow;\nvarying float vGlow;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vGlow;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.66, 0.26) * vGlow * 1.1;');
    };
    mat.customProgramCacheKey = () => 'lyon-night-windows-v1';
    buildings.material = mat;
  }

  // --- Lumignons sur le haut des murs (hors tunnel et brèche de la traboule)
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const spots: THREE.Vector3[] = [];
  for (let s = 2; s < L; s += 4) {
    if (s > TUNNEL.s0 - 4 && s < TUNNEL.s1 + 4) continue;
    spline.frameAt(s, p, t, r);
    for (const side of [-1, 1]) {
      const x = p.x + r.x * side * (W + 0.25);
      const z = p.z + r.z * side * (W + 0.25);
      trab.locate(x, z);
      if (trab.u > -3 && trab.u < trab.len + 3 && Math.abs(trab.v) <= trab.halfWidth + 1) continue;
      spots.push(new THREE.Vector3(x, p.y + 0.9, z));
    }
  }
  const candleGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.22, 6).translate(0, 0.11, 0);
  const candleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const candles = new THREE.InstancedMesh(candleGeo, candleMat, Math.max(1, spots.length));
  candles.name = 'lyon:night:lumignons';
  const rnd = mulberry32(812);
  const m = new THREE.Matrix4();
  const cc = new THREE.Color();
  spots.forEach((v, i) => {
    m.makeTranslation(v.x, v.y, v.z);
    candles.setMatrixAt(i, m);
    cc.setHSL(0.08 + rnd() * 0.05, 1, 0.55 + rnd() * 0.15);
    candles.setColorAt(i, cc);
  });
  candles.count = spots.length;
  candles.instanceMatrix.needsUpdate = true;
  if (candles.instanceColor) candles.instanceColor.needsUpdate = true;
  candles.computeBoundingSphere();

  // --- Halos des réverbères au sol (positions reprises des lanternes)
  const heads = track.root.getObjectByName('lyon:lampHeads') as THREE.InstancedMesh | undefined;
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
  const nHeads = heads ? heads.count : 0;
  const pools = new THREE.InstancedMesh(poolGeo, poolMat, Math.max(1, nHeads));
  pools.name = 'lyon:night:lampPools';
  const hp = new THREE.Vector3();
  for (let i = 0; i < nHeads && heads; i++) {
    heads.getMatrixAt(i, m);
    hp.setFromMatrixPosition(m);
    const g = track.sampleGround(hp.x, hp.z);
    const y = (g ? g.height : hp.y) + 0.06;
    m.makeTranslation(hp.x, y, hp.z);
    pools.setMatrixAt(i, m);
  }
  pools.count = nHeads;
  pools.instanceMatrix.needsUpdate = true;
  pools.computeBoundingSphere();
  pools.renderOrder = 4;

  // --- Projections (Fête des Lumières) : basilique (façade + flancs de la nef) et Opéra (façade)
  const projPos: number[] = [];
  const projUv: number[] = [];
  const by = hf.heightAt(BASILICA_POS.x, BASILICA_POS.z) - 0.5;
  const mb = placeMatrix(BASILICA_POS.x, by, BASILICA_POS.z, Math.PI / 2);
  const mo = placeMatrix(OPERA_POS.x, CITY_Y, OPERA_POS.z, -Math.PI / 2);
  const planes: ProjPlane[] = [
    { m: mb, c: [0, 12, 23.65], n: [0, 0, 1], w: 21.6, h: 19.6 },
    { m: mb, c: [10.15, 9.6, 0], n: [1, 0, 0], w: 36, h: 14.8 },
    { m: mb, c: [-10.15, 9.6, 0], n: [-1, 0, 0], w: 36, h: 14.8 },
    { m: mo, c: [0, 7.2, 12.75], n: [0, 0, 1], w: 34, h: 13.6 },
  ];
  for (const pl of planes) addPlane(projPos, projUv, pl);
  const projGeo = new THREE.BufferGeometry();
  projGeo.setAttribute('position', new THREE.Float32BufferAttribute(projPos, 3));
  projGeo.setAttribute('uv', new THREE.Float32BufferAttribute(projUv, 2));
  projGeo.computeVertexNormals();
  const projTex = projectionTexture();
  const projMat = new THREE.MeshBasicMaterial({
    map: projTex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const proj = new THREE.Mesh(projGeo, projMat);
  proj.name = 'lyon:night:projections';
  proj.renderOrder = 3;

  track.decor.add(candles, pools, proj);
  track.addUpdater((dt, time) => {
    projTex.offset.x = (projTex.offset.x + dt * 0.11) % 1;
    projTex.offset.y = (projTex.offset.y + dt * 0.045) % 1;
    projMat.color.setHSL((time * 0.05) % 1, 0.55, 0.62 + 0.12 * Math.sin(time * 1.7));
    candleMat.color.setScalar(0.88 + 0.12 * Math.sin(time * 9.3) * Math.sin(time * 5.1));
  });
  return { lumignons: spots.length, lampPools: nHeads, projectionQuads: planes.length, litWindowsVerts };
}
