/**
 * Gorges du Bilhard (v2) : la route pavée est encaissée entre des falaises de granit (relief de
 * terrain.ts + dalles rocheuses instanciées), le ruisseau court sur le replat au pied des falaises et
 * passe sous deux ponts de pierre en dos-d'âne, cascades qui tombent du rebord des falaises (UV
 * défilants), chapelet de vasques en escalier, Marmite de Géants sous le vol plané, passerelles de
 * pierre sur le ruisseau, brume légère au fond des gorges.
 *
 * Draw calls : eau (1) + cascades (1) + écume (1, instancié) + rochers (1, instancié) + brume (1).
 */
import * as THREE from 'three';
import { createToonMaterial, GeometryBatch } from '../../TrackBuilder';
import { CHATEAU_NOTCH, GREAT_FALL_OFFSET, MARMITE_RADIUS, ROAD_HALF_WIDTH, TERRAIN_PROFILE, WALL_HALF_WIDTH } from './layout';
import { STREAM_DEPTH, STREAM_HALF, STREAM_OUT } from './stream';
import { PAL, PRIM, UvBatch, isKeptOut, put, trackFrame, type DecorCtx } from './shared';

const MIRROR_Z = new THREE.Matrix4().makeScale(1, 1, -1);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();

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

/** Tache de brume : disque à bord doux (alpha radial). */
function createMistTexture(): THREE.DataTexture {
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size - 0.5;
      const dy = (y + 0.5) / size - 0.5;
      const d = Math.min(1, Math.hypot(dx * 1.0, dy * 2.2) * 2);
      const a = Math.pow(1 - d, 1.6);
      const o = (y * size + x) * 4;
      // alphaMap lit le canal vert
      data[o] = data[o + 1] = data[o + 2] = Math.round(a * 255);
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

interface Rock {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  ry: number;
  rx: number;
  col: number;
}

export function addGorge(ctx: DecorCtx): void {
  const { spline, track, lay, props, rand } = ctx;
  const W = WALL_HALF_WIDTH;
  const G = TERRAIN_PROFILE.gorge;
  const water = new GeometryBatch();
  const falls = new UvBatch();
  const foamSpots: { x: number; y: number; z: number; r: number }[] = [];
  const rocks: Rock[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const cWater = new THREE.Color(PAL.water);
  const cDeep = new THREE.Color(PAL.waterDeep);
  const cFall = new THREE.Color(0xffffff);
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const R = new THREE.Vector3();
  const frame = new THREE.Matrix4();
  const H = ctx.height;
  const at = (s: number, lat: number, out = new THREE.Vector3()): THREE.Vector3 => {
    spline.frameAt(s, P, T, R);
    return out.set(P.x + R.x * lat, P.y, P.z + R.z * lat);
  };
  const ground = (s: number, lat: number): THREE.Vector3 => {
    const v = at(s, lat);
    v.y = H(v.x, v.z);
    return v;
  };
  // Échancrure vers le château : pas de dalles ni d'éboulis qui masqueraient la vue.
  ctx.keepOut.push({ x: CHATEAU_NOTCH.x, z: CHATEAU_NOTCH.z, r: CHATEAU_NOTCH.radius * 0.85 });
  const rockCols = [0x8e8a8c, 0xa7a09a, 0x6c6a72, 0x7d8089, PAL.granite];

  // --- Ruisseau : rubans d'eau (cote fixe sous la chaussée)
  for (const part of ctx.stream.parts) {
    const c = part.pts;
    const dir = new THREE.Vector3();
    const nrm = new THREE.Vector3();
    const edges = c.map((p, i) => {
      const a = c[Math.max(0, i - 1)];
      const b = c[Math.min(c.length - 1, i + 1)];
      dir.subVectors(b, a).setY(0).normalize();
      nrm.set(-dir.z, 0, dir.x);
      const h = part.half[i];
      return [p.clone().addScaledVector(nrm, -h), p.clone().addScaledVector(nrm, h)];
    });
    for (let i = 0; i + 1 < edges.length; i++) {
      water.quad(edges[i][0], edges[i + 1][0], edges[i + 1][1], edges[i][1], i % 6 < 3 ? cWater : cDeep, up);
    }
    // galets et remous dans le courant
    for (let i = 2; i < c.length - 2; i += 3) {
      if (rand() < 0.55) {
        const p = c[i];
        const off = (rand() - 0.5) * 2 * part.half[i] * 0.8;
        dir.subVectors(c[i + 1], c[i - 1]).setY(0).normalize();
        rocks.push({
          x: p.x - dir.z * off,
          y: p.y + 0.05,
          z: p.z + dir.x * off,
          sx: 0.5 + rand() * 0.5,
          sy: 0.35,
          sz: 0.45 + rand() * 0.4,
          ry: rand() * 3,
          rx: 0.1,
          col: PAL.graniteLight,
        });
        if (rand() < 0.5) foamSpots.push({ x: p.x - dir.z * off, y: p.y + 0.06, z: p.z + dir.x * off, r: 0.6 });
      }
    }
  }

  /** Cascade sur la paroi : ruban qui suit le relief de `top` (rebord) à `bottom` (pied). */
  const cascade = (s: number, side: number, latTop: number, latBot: number, width: number, poolY?: number): void => {
    const nSeg = 6;
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= nSeg; k++) {
      const u = k / nSeg;
      const lat = side * (latTop + (latBot - latTop) * u);
      const v = ground(s, lat);
      // décollée de la paroi (vers la route) pour ne pas se noyer dans les facettes
      v.y += k === nSeg ? 0.12 : 0.7;
      pts.push(v);
    }
    if (poolY !== undefined) pts[nSeg].y = poolY + 0.1;
    spline.frameAt(s, P, T, R);
    const half = T.clone().multiplyScalar(width / 2);
    let v0 = 0;
    for (let k = 0; k < nSeg; k++) {
      const a = pts[k];
      const b = pts[k + 1];
      const len = a.distanceTo(b);
      const facing = new THREE.Vector3(-R.x * side, 0.6, -R.z * side);
      falls.quad(a.clone().add(half), a.clone().sub(half), b.clone().sub(half), b.clone().add(half), [0, v0, 1, v0, 1, v0 + len / 3, 0, v0 + len / 3], facing, cFall);
      v0 += len / 3;
    }
    const top = pts[0];
    const bot = pts[nSeg];
    // lèvre de granit au rebord + bloc de pied
    rocks.push({ x: top.x, y: top.y - 0.4, z: top.z, sx: width * 0.9, sy: 1.6, sz: width * 0.8, ry: rand() * 3, rx: 0, col: PAL.graniteDark });
    for (let k = 0; k < 3; k++) foamSpots.push({ x: bot.x + (rand() - 0.5) * width, y: bot.y + 0.05, z: bot.z + (rand() - 0.5) * width, r: 0.9 + rand() * 0.6 });
    // vasque de réception
    const disc = new THREE.Matrix4().compose(_p.set(bot.x, bot.y + 0.02, bot.z), _q.identity(), _s.set(width * 1.1, 1, width * 1.1));
    water.add(PRIM.circle12, disc, cDeep);
    ctx.keepOut.push({ x: (top.x + bot.x) / 2, z: (top.z + bot.z) / 2, r: 8 });
  };

  const rim = W + G.terrace + G.slope + 1.5;

  // --- Grandes cascades tombant du rebord des falaises (côté du ruisseau)
  {
    const spots = [lay.gorgeS0 + 45, lay.bridgeS[0] + 30, 700, lay.bridgeS[1] - 25];
    for (const s of spots) {
      const sl = ctx.stream.lateralAt(s);
      const side = Math.sign(sl) || 1;
      // Dans le méandre (lit du raccourci côté intérieur) : cascade côté extérieur.
      const inMeander = s > lay.shortcutS0 + 10 && s < lay.shortcutS1 - 10;
      const sd = inMeander ? -lay.shortcutSide : side;
      const bottomLat = inMeander ? W + 5 : STREAM_OUT + 0.5;
      cascade(s, sd, rim, bottomLat, 2.6);
    }
  }

  // --- Ponts de pierre en dos-d'âne : le ruisseau passe dessous (têtes d'arche des deux côtés,
  //     parapets, descente du dos-d'âne).
  for (const bS of lay.bridgeS) {
    // (right, up, tangente) est indirect : on inverse z (repère direct) et on nie zc en conséquence.
    trackFrame(ctx, bS, frame).multiply(MIRROR_Z);
    const ramp = track.resolvedRamps.find((r) => Math.abs(r.s0 + r.length / 2 - bS) < 1);
    const hump = ramp ? ramp.height : 0.5;
    for (const sd of [-1, 1]) {
      const x = sd * (W + 0.55);
      // abscisse (relative) où le ruisseau traverse ce mur
      let zc = 0;
      let best = Infinity;
      for (let ds = -6; ds <= 6; ds += 0.25) {
        const e = Math.abs(ctx.stream.lateralAt(bS + ds) * sd - (W + 0.5));
        if (e < best) {
          best = e;
          zc = ds;
        }
      }
      zc = -zc;
      // tête de pont : mur plein de -2.2 à +1.4, ouverture d'arche sombre au-dessus de l'eau
      put(props, frame, PRIM.box, x, -0.4, 0, 0.9, 3.6, 12, PAL.stone);
      put(props, frame, PRIM.halfCyl, x + sd * 0.46, -1.0, zc, 2.0, 0.07, 2.4, PAL.stoneDark, 0, 0, Math.PI / 2);
      put(props, frame, PRIM.halfCyl, x + sd * 0.47, -1.0, zc, 1.55, 0.08, 1.9, PAL.window, 0, 0, Math.PI / 2);
      put(props, frame, PRIM.box, x + sd * 0.47, -1.6, zc, 0.08, 1.2, 3.8, PAL.window);
      // parapet de pierre (couvertine) + bornes d'extrémité
      put(props, frame, PRIM.box, x - sd * 0.1, 1.45 + hump * 0.5, 0, 1.1, 0.35, 12.4, PAL.graniteLight);
      for (const dz of [-6.2, 6.2]) put(props, frame, PRIM.box, x - sd * 0.1, 1.2, dz, 1.3, 2.4, 1.1, PAL.stoneDark);
    }
    // Descente du dos-d'âne (visuel ; le tremplin générique donne la montée et l'envol)
    if (ramp) {
      const steps = 4;
      const down = 3;
      const a0 = new THREE.Vector3();
      const a1 = new THREE.Vector3();
      const b0 = new THREE.Vector3();
      const b1 = new THREE.Vector3();
      const cTop = new THREE.Color(0xa49a8b);
      const half = ramp.halfWidth;
      for (let k = 0; k < steps; k++) {
        const sA = ramp.s0 + ramp.length + (down * k) / steps;
        const sB = ramp.s0 + ramp.length + (down * (k + 1)) / steps;
        const hA = ramp.height * (1 - k / steps) + 0.03;
        const hB = ramp.height * (1 - (k + 1) / steps) + 0.03;
        at(sA, -half, a0).y += hA;
        at(sB, -half, a1).y += hB;
        at(sB, half, b1).y += hB;
        at(sA, half, b0).y += hA;
        props.quad(a0, a1, b1, b0, cTop, up);
      }
    }
    const c = at(bS, 0);
    ctx.keepOut.push({ x: c.x, z: c.z, r: 14 });
  }

  // --- Passerelles de pierre sur le ruisseau (petites arches sur le replat)
  for (const s of [lay.gorgeS0 + 25, lay.bridgeS[0] + 45, 860]) {
    const lat = ctx.stream.lateralAt(s);
    const p = at(s, lat);
    const y = p.y - STREAM_DEPTH; // cote de l'eau sous la chaussée
    spline.frameAt(s, P, T, R);
    // l'arche enjambe le ruisseau dans le sens latéral (perpendiculaire au courant)
    const f = new THREE.Matrix4().makeBasis(T, up, R).setPosition(p.x, y, p.z);
    put(props, f, PRIM.box, 0, 1.55, 0, 1.6, 0.35, STREAM_HALF * 2 + 3, PAL.stone);
    for (const dz of [-1, 1]) {
      put(props, f, PRIM.box, 0, 0.6, dz * (STREAM_HALF + 1), 1.6, 1.6, 1.2, PAL.stoneDark);
      put(props, f, PRIM.box, 0.72, 2.05, dz * 0.2, 0.15, 0.7, STREAM_HALF * 2 + 2.6, PAL.graniteLight);
      put(props, f, PRIM.box, -0.72, 2.05, dz * 0.2, 0.15, 0.7, STREAM_HALF * 2 + 2.6, PAL.graniteLight);
    }
    put(props, f, PRIM.box, 0, 1.25, 0, 1.6, 0.3, STREAM_HALF * 2 + 1, PAL.stoneDark);
    ctx.keepOut.push({ x: p.x, z: p.z, r: 5 });
  }

  // --- Chapelet de vasques en escalier qui grimpe la paroi, à l'entrée des gorges (côté ruisseau)
  {
    const s = lay.gorgeS0 + 12;
    const side = Math.sign(ctx.stream.lateralAt(s)) || 1;
    let prev: THREE.Vector3 | null = null;
    for (let k = 0; k < 5; k++) {
      const lat = side * (STREAM_OUT + 1.5 + k * 5.5);
      const g = ground(s, lat);
      const top = Math.max(g.y + 0.35, prev ? prev.y + 0.9 : g.y + 0.35);
      const c = at(s, lat);
      c.y = top;
      trackFrame(ctx, s, frame);
      const f = new THREE.Matrix4().makeTranslation(c.x, 0, c.z);
      // socle de granit sous la vasque (s'enfonce dans la paroi)
      put(props, f, PRIM.cyl8, 0, top - 7, 0, 3.1, 14, 3.1, k % 2 ? PAL.granite : PAL.graniteLight, k);
      put(props, f, PRIM.cyl12, 0, top + 0.08, 0, 2.7, 0.3, 2.7, PAL.graniteDark);
      const disc = new THREE.Matrix4().compose(_p.set(c.x, top + 0.25, c.z), _q.identity(), _s.set(2.3, 1, 2.3));
      water.add(PRIM.circle12, disc, k % 2 ? cDeep : cWater);
      if (prev) {
        // chute de la vasque k vers la vasque k−1
        const a = c.clone().setY(top + 0.25);
        const b = prev.clone().setY(prev.y + 0.27);
        const dir = b.clone().sub(a).setY(0).normalize();
        a.addScaledVector(dir, 2.1);
        b.addScaledVector(dir, -2.1);
        const sideV = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(0.8);
        const len = a.distanceTo(b);
        falls.quad(a.clone().add(sideV), a.clone().sub(sideV), b.clone().sub(sideV), b.clone().add(sideV), [0, 0, 1, 0, 1, len / 3, 0, len / 3], dir.clone().setY(1), cFall);
        foamSpots.push({ x: b.x, y: b.y + 0.02, z: b.z, r: 1.1 });
      }
      prev = c;
    }
    const cc = at(s, side * (STREAM_OUT + 12));
    ctx.keepOut.push({ x: cc.x, z: cc.z, r: 16 });
  }

  // --- Marmite de Géants : grande vasque sur la route (on la survole) + cascade de la falaise
  {
    const mm = lay.marmite;
    const y = mm.y;
    // fond sombre de la vasque (cache les pavés sous l'eau)
    const disc = new THREE.Matrix4().compose(_p.set(mm.x, y + 0.09, mm.z), _q.identity(), _s.set(MARMITE_RADIUS, 1, MARMITE_RADIUS));
    props.add(PRIM.circle12, disc, 0x2a4448);
    disc.compose(_p.set(mm.x, y + 0.13, mm.z), _q.identity(), _s.set(MARMITE_RADIUS, 1, MARMITE_RADIUS));
    water.add(PRIM.circle12, disc, cWater);
    disc.compose(_p.set(mm.x, y + 0.15, mm.z), _q.identity(), _s.set(MARMITE_RADIUS * 0.62, 1, MARMITE_RADIUS * 0.62));
    water.add(PRIM.circle12, disc, cDeep);
    disc.compose(_p.set(mm.x, y + 0.16, mm.z), _q.identity(), _s.set(MARMITE_RADIUS * 0.28, 1, MARMITE_RADIUS * 0.28));
    water.add(PRIM.circle12, disc, new THREE.Color(0x1f5f68));
    const ring = new THREE.RingGeometry(MARMITE_RADIUS, MARMITE_RADIUS + 1.0, 16).rotateX(-Math.PI / 2);
    disc.compose(_p.set(mm.x, y + 0.1, mm.z), _q.identity(), _s.set(1, 1, 1));
    props.add(ring, disc, PAL.graniteLight);
    ring.dispose();
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      foamSpots.push({ x: mm.x + Math.cos(a) * 3, y: y + 0.19, z: mm.z + Math.sin(a) * 3, r: 1.3 });
    }
    // grande cascade du rebord jusqu'au ruisseau (côté ruisseau), visible pendant le saut
    const sd = Math.sign(ctx.stream.lateralAt(lay.marmiteS)) || 1;
    cascade(lay.marmiteS - 4, sd, rim, STREAM_OUT, 3.6);
    // cascade du rebord de la haute falaise (≈ 20 m), frôlée par la ligne risquée du vol plané
    cascade(lay.marmiteS + GREAT_FALL_OFFSET, -sd, rim - 1, W + 7, 5.5);
  }

  // --- Falaises : dalles de granit plaquées sur les parois, blocs au pied, éboulis sur le replat
  {
    const s0 = lay.gorgeS0 - 30;
    const s1 = lay.gorgeS1 + 10;
    for (let s = s0; s <= s1; s += 6) {
      for (const sd of [-1, 1]) {
        // 2 rangs de dalles sur la paroi (bas : pied de falaise ; haut : vers le rebord)
        for (let row = 0; row < 2; row++) {
          if (rand() < 0.22) continue;
          const lat = sd * (W + G.terrace + (row === 0 ? 1.5 + rand() * 3 : 6 + rand() * 4));
          const v = at(s + rand() * 4, lat);
          if (Math.abs(spline.lateralOf(v.x, v.z)) < W + G.terrace - 0.5) continue;
          if (isKeptOut(ctx, v.x, v.z, 3)) continue;
          const y = H(v.x, v.z);
          // demi-tailles : latéral (sx), hauteur (sy), le long de la paroi (sz)
          const sx = 1.2 + rand() * 1.0;
          const sy = row === 0 ? 2.5 + rand() * 2.5 : 2 + rand() * 2.5;
          const sz = 2 + rand() * 1.6;
          spline.frameAt(s, P, T, R);
          rocks.push({
            x: v.x,
            y: y + sy * 0.15,
            z: v.z,
            sx,
            sy,
            sz,
            ry: Math.atan2(T.x, T.z) + (rand() - 0.5) * 0.6,
            rx: (rand() - 0.5) * 0.3,
            col: rockCols[Math.floor(rand() * rockCols.length)],
          });
        }
      }
    }
    // Éboulis sur le replat (côté sans ruisseau)
    for (let s = lay.gorgeS0; s <= lay.gorgeS1; s += 8) {
      const sl = ctx.stream.lateralAt(s);
      const dry = -Math.sign(sl) || 1;
      if (lay.bridgeS.some((b) => Math.abs(b - s) < 12)) continue;
      if (s > lay.shortcutS0 - 5 && s < lay.shortcutS1 + 5 && dry === lay.shortcutSide) continue;
      const v = at(s + rand() * 4, dry * (W + 1.8 + rand() * 3));
      if (isKeptOut(ctx, v.x, v.z, 1)) continue;
      const k = 0.6 + rand() * 0.9;
      rocks.push({ x: v.x, y: H(v.x, v.z) + 0.2, z: v.z, sx: k * 1.3, sy: k, sz: k, ry: rand() * 3, rx: 0, col: rockCols[Math.floor(rand() * 4)] });
    }
    // Le « menhir » du diable Bilhard : bloc dressé sur le replat, à l'entrée des gorges
    const side0 = Math.sign(ctx.stream.lateralAt(lay.gorgeS0 + 30)) || 1;
    const m = ground(lay.gorgeS0 + 30, -side0 * (W + 4.5));
    rocks.push({ x: m.x, y: m.y + 2.6, z: m.z, sx: 1.4, sy: 4.2, sz: 1.1, ry: 0.4, rx: 0.05, col: PAL.graniteDark });
    ctx.keepOut.push({ x: m.x, z: m.z, r: 3 });
  }

  // --- Brume légère au fond des gorges : voiles verticaux le long des parois + nappes sur l'eau
  const mist: { x: number; y: number; z: number; yaw: number; w: number; h: number; flat: boolean; ph: number }[] = [];
  for (let s = lay.gorgeS0 + 10; s < lay.gorgeS1 - 5; s += 22) {
    for (const sd of [-1, 1]) {
      if (rand() < 0.3) continue;
      const v = at(s + rand() * 10, sd * (W + 5 + rand() * 6));
      spline.frameAt(s, P, T, R);
      mist.push({ x: v.x, y: v.y + 1.5 + rand() * 2.5, z: v.z, yaw: Math.atan2(R.x, R.z), w: 16 + rand() * 10, h: 4 + rand() * 2, flat: false, ph: rand() * 6.28 });
    }
    const sl = ctx.stream.lateralAt(s);
    const v = at(s, sl);
    mist.push({ x: v.x, y: v.y + 0.9, z: v.z, yaw: rand() * 3, w: 12, h: 7, flat: true, ph: rand() * 6.28 });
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
  const foamMat = createToonMaterial({ color: new THREE.Color(PAL.foam), transparent: true, opacity: 0.85, depthWrite: false });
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
  foam.frustumCulled = false;
  track.decor.add(foam);

  // Rochers instanciés (icosaèdre low-poly ; vertex colors blanches × couleur d'instance)
  const rockSrc = new THREE.IcosahedronGeometry(1, 0);
  const rockBatch = new GeometryBatch();
  rockBatch.add(rockSrc, new THREE.Matrix4(), 0xffffff);
  rockSrc.dispose();
  const rockMesh = new THREE.InstancedMesh(rockBatch.build(), track.materials.structure, Math.max(1, rocks.length));
  rockMesh.name = 'rocks';
  rockMesh.castShadow = true;
  rockMesh.receiveShadow = true;
  const col = new THREE.Color();
  rocks.forEach((r, i) => {
    _m.compose(_p.set(r.x, r.y, r.z), _q.setFromEuler(_e.set(r.rx, r.ry, 0.1)), _s.set(r.sx, r.sy, r.sz));
    rockMesh.setMatrixAt(i, _m);
    rockMesh.setColorAt(i, col.setHex(r.col));
  });
  rockMesh.count = rocks.length;
  rockMesh.instanceMatrix.needsUpdate = true;
  if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
  rockMesh.computeBoundingSphere();
  track.decor.add(rockMesh);

  // Brume (plans instanciés, alpha radial, sans écriture de profondeur)
  const mistTex = createMistTexture();
  const mistMat = createToonMaterial({
    color: new THREE.Color(PAL.mist),
    emissive: new THREE.Color(0x9aa8ac),
    alphaMap: mistTex,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mistMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mistMat, Math.max(1, mist.length));
  mistMesh.name = 'brume';
  mistMesh.renderOrder = 4;
  mistMesh.count = mist.length;
  const setMist = (time: number): void => {
    for (let i = 0; i < mist.length; i++) {
      const m = mist[i];
      const drift = Math.sin(time * 0.25 + m.ph) * 1.5;
      if (m.flat) _q.setFromEuler(_e.set(-Math.PI / 2, 0, m.yaw + time * 0.03));
      else _q.setFromEuler(_e.set(0, m.yaw, 0));
      _m.compose(_p.set(m.x + Math.cos(m.yaw) * drift, m.y + Math.sin(time * 0.4 + m.ph) * 0.3, m.z - Math.sin(m.yaw) * drift), _q, _s.set(m.w, m.h, 1));
      mistMesh.setMatrixAt(i, _m);
    }
    mistMesh.instanceMatrix.needsUpdate = true;
  };
  setMist(0);
  mistMesh.frustumCulled = false;
  track.decor.add(mistMesh);

  // Animations : défilement des cascades, miroitement de l'eau, écume qui pulse, brume qui dérive
  track.addUpdater((dt, time) => {
    fallTex.offset.y += dt * 1.8;
    if (fallTex.offset.y > 1000) fallTex.offset.y -= 1000;
    waterMat.emissiveIntensity = 0.8 + 0.35 * Math.sin(time * 1.3);
    setFoam(time);
    setMist(time);
  });

  // La Marmite reste dégagée pour le semis d'arbres
  ctx.keepOut.push({ x: lay.marmite.x, z: lay.marmite.z, r: MARMITE_RADIUS + 3 });
  void ROAD_HALF_WIDTH;
}
