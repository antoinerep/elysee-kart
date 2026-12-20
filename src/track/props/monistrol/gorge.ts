/**
 * Gorges du Bilhard : ruisseau (ruban d'eau qui change de rive à chaque gué), 3 gués,
 * chapelet de vasques en escalier de granit, petites cascades (plans inclinés animés),
 * Marmite de Géants (grande vasque sous le tremplin, cascade latérale), défilé de granit
 * (rochers instanciés), rochers solides du raccourci, écume animée.
 *
 * Draw calls : eau (1) + cascades (1) + écume (1, instancié) + rochers (1, instancié).
 */
import * as THREE from 'three';
import { createToonMaterial, GeometryBatch } from '../../TrackBuilder';
import { FORD_HALF_LENGTH, MARMITE_RADIUS, WALL_HALF_WIDTH } from './layout';
import { PAL, PRIM, UvBatch, isKeptOut, put, trackFrame, type DecorCtx } from './shared';

/** Latéral du ruisseau hors piste (m). */
const STREAM_OUT = WALL_HALF_WIDTH + 3.5;
/** Latéral du ruisseau dans le méandre (lit = raccourci, entre le sentier et le mur). */
const STREAM_IN = 9.4;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();

function smooth01(x: number): number {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
}

/** Texture de cascade (bandes blanches / bleu clair), défilée en v. */
function createFallTexture(): THREE.DataTexture {
  const w = 4;
  const h = 16;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const white = (y + (x % 2) * 3) % 8 < 3;
      data[o] = white ? 245 : 140;
      data[o + 1] = white ? 252 : 205;
      data[o + 2] = white ? 255 : 222;
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function addGorge(ctx: DecorCtx): void {
  const { spline, track, lay, props, rand } = ctx;
  const W = WALL_HALF_WIDTH;
  const water = new GeometryBatch();
  const falls = new UvBatch();
  const foamSpots: { x: number; y: number; z: number; r: number }[] = [];
  const rocks: { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; col: number }[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const cWater = new THREE.Color(PAL.water);
  const cDeep = new THREE.Color(PAL.waterDeep);
  const cFoam = new THREE.Color(PAL.foam);
  const cFall = new THREE.Color(0xffffff);
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const R = new THREE.Vector3();

  const side0 = lay.shortcutSide;
  const [f1, f2, f3] = lay.fordS;
  const CROSS = 5; // demi-longueur de la traversée d'un gué par le ruisseau

  /** Latéral du ruisseau à l'abscisse s. */
  const streamLat = (s: number): number => {
    // Rive : side0 → (gué 1) −side0 → (gué 2) side0 → (gué 3) −side0
    let sign = side0;
    for (const f of [f1, f2, f3]) {
      const k = smooth01((s - (f - CROSS)) / (2 * CROSS));
      sign = sign * (1 - 2 * k);
    }
    // Dans le méandre, le ruisseau entre dans la bande des murs (lit du raccourci)
    const kin =
      smooth01((s - (lay.shortcutS0 - 10)) / 10) * (1 - smooth01((s - lay.shortcutS1) / 10));
    const mag = STREAM_OUT + (STREAM_IN - STREAM_OUT) * kin;
    return sign * mag;
  };
  const streamHalf = (s: number): number => {
    const kin = smooth01((s - (lay.shortcutS0 - 10)) / 10) * (1 - smooth01((s - lay.shortcutS1) / 10));
    return 2.25 + 0.5 * kin;
  };

  // --- Ruisseau : polyligne de centres
  const centers: THREE.Vector3[] = [];
  const halfs: number[] = [];
  const s0 = lay.dirtS0 + 8;
  const s1 = lay.dirtS1 - 4;
  for (let s = s0; s <= s1; s += 2) {
    spline.frameAt(s, P, T, R);
    const c = streamLat(s);
    centers.push(new THREE.Vector3(P.x + R.x * c, P.y, P.z + R.z * c));
    halfs.push(streamHalf(s));
  }
  // Queue : le ruisseau s'éloigne de la piste (vers la Loire, hors champ)
  {
    spline.frameAt(s1, P, T, R);
    const c = streamLat(s1);
    const sg = Math.sign(c);
    for (let k = 1; k <= 8; k++) {
      const lat = c + sg * k * 5;
      centers.push(new THREE.Vector3(P.x + R.x * lat + T.x * k * 1.5, P.y, P.z + R.z * lat + T.z * k * 1.5));
      halfs.push(2.25 + k * 0.15);
    }
  }
  for (const c of centers) c.y = spline.terrainHeight(c.x, c.z);
  {
    const dir = new THREE.Vector3();
    const nrm = new THREE.Vector3();
    const edges: THREE.Vector3[][] = centers.map((c, i) => {
      const a = centers[Math.max(0, i - 1)];
      const b = centers[Math.min(centers.length - 1, i + 1)];
      dir.subVectors(b, a).setY(0).normalize();
      nrm.set(-dir.z, 0, dir.x);
      const h = halfs[i];
      const l = c.clone().addScaledVector(nrm, -h);
      const r = c.clone().addScaledVector(nrm, h);
      const y = Math.max(c.y, spline.terrainHeight(l.x, l.z), spline.terrainHeight(r.x, r.z)) + 0.1;
      l.y = y;
      r.y = y;
      return [l, r];
    });
    for (let i = 0; i + 1 < edges.length; i++) {
      water.quad(edges[i][0], edges[i + 1][0], edges[i + 1][1], edges[i][1], i % 6 < 3 ? cWater : cDeep, up);
    }
  }

  // --- Gués : nappe d'eau sur toute la largeur (±FORD_HALF_LENGTH)
  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const v3 = new THREE.Vector3();
  const corner = (s: number, lat: number, dy: number, out: THREE.Vector3): THREE.Vector3 => {
    spline.frameAt(s, P, T, R);
    return out.set(P.x + R.x * lat, P.y + dy, P.z + R.z * lat);
  };
  for (const f of lay.fordS) {
    const steps = 4;
    for (let k = 0; k < steps; k++) {
      const a = f - FORD_HALF_LENGTH + (2 * FORD_HALF_LENGTH * k) / steps;
      const b = f - FORD_HALF_LENGTH + (2 * FORD_HALF_LENGTH * (k + 1)) / steps;
      corner(a, -W, 0.1, v0);
      corner(b, -W, 0.1, v1);
      corner(b, W, 0.1, v2);
      corner(a, W, 0.1, v3);
      water.quad(v0, v1, v2, v3, k % 2 === 0 ? cWater : cDeep, up);
    }
    // Écume sur les bords amont/aval du gué
    for (const ds of [-FORD_HALF_LENGTH, FORD_HALF_LENGTH]) {
      for (const lat of [-8, -3, 2, 7]) {
        corner(f + ds, lat + (rand() - 0.5) * 2, 0.14, v0);
        foamSpots.push({ x: v0.x, y: v0.y, z: v0.z, r: 1.0 + rand() * 0.6 });
      }
    }
    // Pierres de gué plates de part et d'autre de la piste (hors bande roulable)
    for (const sd of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        corner(f - 2 + k * 2, sd * (W + 1.4 + k * 0.6), 0, v0);
        rocks.push({ x: v0.x, y: v0.y, z: v0.z, sx: 0.9, sy: 0.35, sz: 0.8, ry: rand() * 3, col: PAL.graniteLight });
      }
    }
  }

  // --- Petite cascade à côté de chaque gué : affluent qui tombe d'une barre de granit
  const fallQuad = (top: THREE.Vector3, bottom: THREE.Vector3, width: number): void => {
    const d = new THREE.Vector3().subVectors(bottom, top).setY(0);
    if (d.lengthSq() < 1e-6) d.set(1, 0, 0);
    d.normalize();
    const side = new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(width / 2);
    const len = top.distanceTo(bottom);
    // Matériau DoubleSide : l'orientation n'importe que pour l'éclairage (vers le haut/aval).
    const facing = d.clone().setY(1);
    falls.quad(
      top.clone().add(side),
      top.clone().sub(side),
      bottom.clone().sub(side),
      bottom.clone().add(side),
      [0, 0, 1, 0, 1, len / 3, 0, len / 3],
      facing,
      cFall,
    );
    foamSpots.push({ x: bottom.x, y: bottom.y + 0.06, z: bottom.z, r: Math.max(1, width * 0.8) });
  };

  const frame = new THREE.Matrix4();
  for (const f of lay.fordS) {
    const s = f + 9;
    const sg = Math.sign(streamLat(s)) || 1;
    trackFrame(ctx, s, frame);
    const yb = spline.terrainHeight(...xzAt(spline, s, sg * STREAM_OUT, P));
    const yTop = yb + 4.2;
    // Barre de granit (falaise basse) d'où tombe l'affluent
    const latC = sg * (STREAM_OUT + 5);
    put(props, frame, PRIM.box, latC, yb - P.y + 2, 0, 5, 4.6, 7, PAL.granite, 0.1 * sg);
    put(props, frame, PRIM.box, latC + sg * 1.5, yb - P.y + 4.8, 1, 3.5, 1.6, 5, PAL.graniteDark, -0.15);
    const top = new THREE.Vector3(sg * (STREAM_OUT + 2.6), yTop, 0).applyMatrix4(frame);
    const bot = new THREE.Vector3(sg * (STREAM_OUT + 0.6), yb + 0.12, 0).applyMatrix4(frame);
    top.y = yTop;
    bot.y = yb + 0.12;
    fallQuad(top, bot, 1.8);
    ctx.keepOut.push({ x: top.x, z: top.z, r: 7 });
  }

  // --- Chapelet de vasques (marmites en escalier) à l'entrée des gorges, côté side0
  {
    const s = lay.dirtS0 + 9;
    trackFrame(ctx, s, frame);
    const baseY = spline.terrainHeight(...xzAt(spline, s, side0 * STREAM_OUT, P)); // P = point central
    const step = 1.5;
    const pitch = 6.5;
    const local = (lat: number, wy: number): THREE.Vector3 => {
      const v = new THREE.Vector3(lat, 0, 0).applyMatrix4(frame);
      v.y = wy;
      return v;
    };
    let prevLat = 0;
    let prevTop = 0;
    for (let k = 0; k < 5; k++) {
      const lat = side0 * (STREAM_OUT + 1 + k * pitch);
      const top = baseY + k * step;
      if (k > 0) {
        // socle de granit (du sol jusque sous la vasque) + bourrelet de la vasque
        put(props, frame, PRIM.box, lat, (top - 0.8) / 2 - P.y, 0, pitch + 0.2, top + 0.4, 7.5, k % 2 ? PAL.granite : PAL.graniteLight);
        put(props, frame, PRIM.cyl12, lat, top + 0.05 - P.y, 0, 2.9, 0.3, 2.9, PAL.graniteDark);
        // chute de la vasque k vers la vasque k−1
        fallQuad(local(lat - side0 * 2.5, top + 0.21), local(prevLat + side0 * 1.6, prevTop + 0.22), 1.6);
      }
      const disc = new THREE.Matrix4().compose(local(lat, top + 0.22), _q.identity(), _s.set(2.5, 1, 2.5));
      water.add(PRIM.circle12, disc, k % 2 ? cDeep : cWater);
      prevLat = lat;
      prevTop = top;
    }
    // source : rocher sommital + cascade
    const latS = side0 * (STREAM_OUT + 1 + 5 * pitch);
    const topY = baseY + 5 * step + 3;
    put(props, frame, PRIM.box, latS + side0 * 2, (topY - 0.6) / 2 - P.y, 0, 6, topY + 0.6, 9, PAL.graniteDark);
    fallQuad(local(latS - side0 * 1.1, topY), local(prevLat + side0 * 1.6, prevTop + 0.22), 1.4);
    const cc = local(side0 * (STREAM_OUT + 14), 0);
    ctx.keepOut.push({ x: cc.x, z: cc.z, r: 24 });
  }

  // --- Marmite de Géants : grande vasque sous le tremplin + cascade latérale
  {
    const mm = lay.marmite;
    const y = mm.y;
    trackFrame(ctx, lay.marmiteS, frame);
    const disc = new THREE.Matrix4().compose(_p.set(mm.x, y + 0.1, mm.z), _q.identity(), _s.set(MARMITE_RADIUS, 1, MARMITE_RADIUS));
    water.add(PRIM.circle12, disc, cWater);
    disc.compose(_p.set(mm.x, y + 0.12, mm.z), _q.identity(), _s.set(MARMITE_RADIUS * 0.62, 1, MARMITE_RADIUS * 0.62));
    water.add(PRIM.circle12, disc, cDeep);
    disc.compose(_p.set(mm.x, y + 0.13, mm.z), _q.identity(), _s.set(MARMITE_RADIUS * 0.28, 1, MARMITE_RADIUS * 0.28));
    water.add(PRIM.circle12, disc, new THREE.Color(0x1f5f68));
    // bord de granit poli (anneau plat)
    const ring = new THREE.RingGeometry(MARMITE_RADIUS, MARMITE_RADIUS + 1.2, 16).rotateX(-Math.PI / 2);
    disc.compose(_p.set(mm.x, y + 0.08, mm.z), _q.identity(), _s.set(1, 1, 1));
    props.add(ring, disc, PAL.graniteLight);
    ring.dispose();
    // tourbillon d'écume
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      foamSpots.push({ x: mm.x + Math.cos(a) * 3, y: y + 0.16, z: mm.z + Math.sin(a) * 3, r: 1.3 });
    }
    // falaise + cascade côté ruisseau
    const sg = Math.sign(streamLat(lay.marmiteS)) || 1;
    const cliffLat = sg * (W + 6);
    put(props, frame, PRIM.box, cliffLat, 4, 0, 7, 9.5, 12, PAL.granite, 0.05);
    put(props, frame, PRIM.box, cliffLat + sg * 1.5, 9.4, -1, 5, 2, 8, PAL.graniteDark, -0.1);
    put(props, frame, PRIM.box, cliffLat - sg * 0.5, 2.5, 6.5, 5, 6, 5, PAL.graniteLight, 0.3);
    const top = new THREE.Vector3(sg * (W + 2.6), 8.6, 0).applyMatrix4(frame);
    const mid = new THREE.Vector3(sg * (W + 1.2), 0.3, 0).applyMatrix4(frame);
    fallQuad(top, mid, 2.6);
    // rigole plate (eau qui court) jusqu'à la vasque, au ras du sol
    const lip = new THREE.Vector3(sg * (MARMITE_RADIUS + 0.4), 0.14, 0).applyMatrix4(frame);
    fallQuad(mid.clone().setY(lip.y + 0.02), lip, 2.2);
    const cl = new THREE.Vector3(cliffLat, 0, 0).applyMatrix4(frame);
    ctx.keepOut.push({ x: cl.x, z: cl.z, r: 10 });
  }

  // --- Rochers solides du raccourci (slalom dans le lit du ruisseau)
  {
    const sm = (lay.shortcutS0 + lay.shortcutS1) / 2;
    const spots: Array<[number, number, number]> = [
      [sm - 10, 9.0, 0.9],
      [sm + 1, 10.7, 0.9],
      [sm + 11, 8.9, 0.85],
    ];
    for (const [s, lat, r] of spots) {
      corner(s, lay.shortcutSide * lat, 0, v0);
      ctx.obstacles.push({ position: v0.clone(), radius: r });
      rocks.push({ x: v0.x, y: v0.y + 0.1, z: v0.z, sx: r * 1.15, sy: 1.1, sz: r * 1.15, ry: rand() * 3, col: PAL.granite });
    }
  }

  // --- Défilé de granit : falaises et blocs le long du sentier
  {
    const cols = [PAL.granite, PAL.graniteLight, PAL.graniteDark, 0xa3928a];
    // Deux rangs : blocs du défilé (18–26 m) puis parois hautes (27–38 m)
    for (let s = lay.dirtS0 - 5; s <= lay.dirtS1 + 5; s += 4) {
      for (const sd of [-1, 1]) {
        for (let row = 0; row < 2; row++) {
          if (rand() < (row === 0 ? 0.25 : 0.15)) continue;
          const sx = row === 0 ? 2.5 + rand() * 3 : 4 + rand() * 4;
          const sy = row === 0 ? 2.5 + rand() * 5 : 7 + rand() * 9;
          const sz = row === 0 ? 2.5 + rand() * 3 : 4 + rand() * 4;
          const lat = sd * (row === 0 ? 18.5 + sx + rand() * 2 : 27 + sx + rand() * 4);
          spline.frameAt(s + rand() * 2, P, T, R);
          const x = P.x + R.x * lat;
          const z = P.z + R.z * lat;
          if (Math.abs(spline.lateralOf(x, z)) < W + 4 + sx) continue;
          if (isKeptOut(ctx, x, z, sx)) continue;
          const y = spline.terrainHeight(x, z);
          rocks.push({ x, y: y + sy * 0.25, z, sx, sy, sz, ry: rand() * Math.PI, col: cols[Math.floor(rand() * cols.length)] });
        }
      }
    }
    // Blocs isolés au bord du sentier (côté sans ruisseau) et dans le ruisseau
    for (let s = lay.dirtS0; s <= lay.dirtS1; s += 7) {
      const c = streamLat(s);
      const dry = -Math.sign(c) || 1;
      if (lay.fordS.some((f) => Math.abs(f - s) < 9)) continue;
      corner(s + rand() * 3, dry * (W + 1.6 + rand() * 1.5), 0, v0);
      const y = spline.terrainHeight(v0.x, v0.z);
      const k = 0.6 + rand() * 0.9;
      rocks.push({ x: v0.x, y: y + 0.2, z: v0.z, sx: k * 1.2, sy: k, sz: k, ry: rand() * 3, col: cols[Math.floor(rand() * 4)] });
      if (rand() < 0.5 && Math.abs(c) > W) {
        corner(s + 3, c + (rand() - 0.5) * 2, 0, v0);
        rocks.push({ x: v0.x, y: spline.terrainHeight(v0.x, v0.z) + 0.15, z: v0.z, sx: 0.8, sy: 0.5, sz: 0.7, ry: rand() * 3, col: PAL.graniteLight });
      }
    }
    // Le « menhir » du diable Bilhard : bloc dressé à l'entrée des gorges (côté opposé aux vasques)
    corner(lay.dirtS0 + 30, -side0 * (W + 7), 0, v0);
    rocks.push({ x: v0.x, y: spline.terrainHeight(v0.x, v0.z) + 2.6, z: v0.z, sx: 1.4, sy: 4.2, sz: 1.1, ry: 0.4, col: PAL.graniteDark });
  }

  // --- Meshes
  const waterMat = createToonMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    emissive: new THREE.Color(0x0e3a40),
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const waterMesh = new THREE.Mesh(water.build(), waterMat);
  waterMesh.name = 'water';
  waterMesh.receiveShadow = true;
  waterMesh.renderOrder = 1;
  track.decor.add(waterMesh);

  const fallTex = createFallTexture();
  const fallMat = createToonMaterial({
    map: fallTex,
    vertexColors: true,
    emissive: new THREE.Color(0x9fd8e6),
    emissiveMap: fallTex,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
  });
  const fallMesh = new THREE.Mesh(falls.build(), fallMat);
  fallMesh.name = 'cascades';
  fallMesh.renderOrder = 2;
  track.decor.add(fallMesh);

  const foamGeo = new THREE.RingGeometry(0.45, 1, 10).rotateX(-Math.PI / 2);
  const foamMat = createToonMaterial({ color: cFoam, transparent: true, opacity: 0.85, depthWrite: false });
  const foam = new THREE.InstancedMesh(foamGeo, foamMat, Math.max(1, foamSpots.length));
  foam.name = 'foam';
  foam.renderOrder = 3;
  foam.count = foamSpots.length;
  const phases = foamSpots.map(() => rand() * Math.PI * 2);
  const setFoam = (time: number): void => {
    for (let i = 0; i < foamSpots.length; i++) {
      const f = foamSpots[i];
      const k = f.r * (0.8 + 0.25 * Math.sin(time * 3.2 + phases[i]));
      _m.compose(_p.set(f.x, f.y, f.z), _q.setFromEuler(_e.set(0, time * 0.6 + phases[i], 0)), _s.set(k, 1, k));
      foam.setMatrixAt(i, _m);
    }
    foam.instanceMatrix.needsUpdate = true;
  };
  setFoam(0);
  foam.computeBoundingSphere();
  foam.frustumCulled = false;
  track.decor.add(foam);

  // Rochers instanciés (icosaèdre low-poly, couleur par instance)
  // vertex colors blanches (le matériau `structure` lit l'attribut color) × couleur d'instance
  const rockSrc = new THREE.IcosahedronGeometry(1, 0);
  const rockBatch = new GeometryBatch();
  rockBatch.add(rockSrc, new THREE.Matrix4(), 0xffffff);
  rockSrc.dispose();
  const rockGeo = rockBatch.build();
  const rockMesh = new THREE.InstancedMesh(rockGeo, track.materials.structure, Math.max(1, rocks.length));
  rockMesh.name = 'rocks';
  rockMesh.castShadow = true;
  rockMesh.receiveShadow = true;
  const col = new THREE.Color();
  rocks.forEach((r, i) => {
    _m.compose(_p.set(r.x, r.y, r.z), _q.setFromEuler(_e.set(0.15, r.ry, 0.1)), _s.set(r.sx, r.sy, r.sz));
    rockMesh.setMatrixAt(i, _m);
    rockMesh.setColorAt(i, col.setHex(r.col));
  });
  rockMesh.count = rocks.length;
  rockMesh.instanceMatrix.needsUpdate = true;
  if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
  rockMesh.computeBoundingSphere();
  track.decor.add(rockMesh);

  // Animations : défilement des cascades, miroitement de l'eau, écume qui pulse
  track.addUpdater((dt, time) => {
    fallTex.offset.y += dt * 1.8;
    if (fallTex.offset.y > 1000) fallTex.offset.y -= 1000;
    waterMat.emissiveIntensity = 0.8 + 0.35 * Math.sin(time * 1.3);
    setFoam(time);
  });

  // Le sentier reste dégagé : on note la marmite pour le semis d'arbres
  ctx.keepOut.push({ x: lay.marmite.x, z: lay.marmite.z, r: MARMITE_RADIUS + 3 });
}

/** (x, z) du point (s, lat) — helper pour terrainHeight(...). */
function xzAt(spline: DecorCtx['spline'], s: number, lat: number, tmp: THREE.Vector3): [number, number] {
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  spline.frameAt(s, tmp, t, r);
  return [tmp.x + r.x * lat, tmp.z + r.z * lat];
}
