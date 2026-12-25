/**
 * Campagne vellave et forêts : murets de pierre sèche le long des prés et du sous-bois (inclinés
 * selon la pente), forêt de pins sylvestres et de feuillus (hêtres/chênes) sur les pentes des gorges
 * (pas sur les falaises), bosquets sur le plateau, sucs volcaniques du Velay à l'horizon (cônes
 * instanciés). Les champs sont peints dans le relief (terrain.ts). Instancie aussi les arbres posés
 * par les autres modules.
 */
import * as THREE from 'three';
import { GeometryBatch } from '../../TrackBuilder';
import { CHATEAU_NOTCH, MONISTROL_ZONES, TERRAIN_PROFILE, WALL_HALF_WIDTH, inRange } from './layout';
import { PAL, PRIM, isKeptOut, type DecorCtx, type TreeSpot } from './shared';
import type { Steps } from '../../../core/steps';


export function* addCountryside(ctx: DecorCtx): Steps<void> {
  // propres à cette construction : une autre peut avancer entre deux étapes (core/steps.ts)
  const _m = new THREE.Matrix4();
  const _p = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _s = new THREE.Vector3();
  const { props, spline, track, rand, L } = ctx;
  const W = WALL_HALF_WIDTH;
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const R = new THREE.Vector3();
  const id = new THREE.Matrix4();
  yield;
  const H = ctx.height;

  // --- Murets de pierre sèche des prés et du sous-bois (tronçons de 3 m qui suivent la pente)
  for (const range of [MONISTROL_ZONES.woods, MONISTROL_ZONES.climb]) {
    const sA = range[0] * L + 6;
    const sB = range[1] * L - 6;
    for (const sd of [-1, 1]) {
      for (let s = sA; s < sB; s += 3) {
        if (Math.floor(s / 37) % 4 === 3 && s % 37 < 6) continue; // passage de barrière
        spline.frameAt(s + 1.5, P, T, R);
        const lat = sd * (W + 2.6);
        const x = P.x + R.x * lat;
        const z = P.z + R.z * lat;
        if (Math.abs(spline.lateralOf(x, z)) < W + 1.5) continue;
        if (isKeptOut(ctx, x, z, 0.5)) continue;
        const y = H(x, z);
        const yaw = Math.atan2(T.x, T.z);
        const pitch = -Math.atan(spline.grade[Math.floor((((s + 1.5) % L) + L) % L / spline.ds) % spline.n]);
        _m.compose(_p.set(x, y + 0.35, z), _q.setFromEuler(_e.set(pitch, yaw, 0, 'YXZ')), _s.set(0.8, 1.0, 3.1));
        props.add(PRIM.box, _m, (Math.floor(s / 3) + sd) % 3 === 0 ? PAL.graniteLight : PAL.granite);
      }
    }
  }

  // --- Semis d'arbres selon la zone (forêt de pins et feuillus sur les pentes, bosquets sur le plateau)
  const trees: TreeSpot[] = ctx.trees;
  {
    const tmp = new THREE.Vector3();
    yield;
    const G = TERRAIN_PROFILE.gorge;
    for (let attempt = 0; attempt < 12000 && trees.length < 420; attempt++) {
      if (attempt % 1024 === 1023) yield;
      const x = -360 + rand() * 820;
      const z = -580 + rand() * 740;
      const pr = track.project(tmp.set(x, 0, z));
      const lat = Math.abs(pr.lateral);
      if (lat < W + 3) continue;
      if (isKeptOut(ctx, x, z, 2)) continue;
      // falaise trop raide : pas d'arbre
      const y = H(x, z);
      const gx = (H(x + 2, z) - H(x - 2, z)) / 4;
      const gz = (H(x, z + 2) - H(x, z - 2)) / 4;
      const steep = Math.hypot(gx, gz);
      if (steep > 1.1) continue;
      // fenêtre sur le château depuis les gorges : échancrure dégagée
      if (Math.hypot(x - CHATEAU_NOTCH.x, z - CHATEAU_NOTCH.z) < CHATEAU_NOTCH.radius * 0.75) continue;
      const t = pr.t;
      const inGorge = inRange(t, MONISTROL_ZONES.gorge);
      const inWoods = inRange(t, MONISTROL_ZONES.woods);
      const inTown = inRange(t, MONISTROL_ZONES.place) || MONISTROL_ZONES.town.some((r) => inRange(t, r));
      let p: number;
      let kind: TreeSpot['kind'];
      if (inGorge && lat < 60) {
        // replat : quelques feuillus côté sec ; pentes et rebord : forêt dense
        if (lat < W + G.terrace) {
          const sl = ctx.stream.lateralAt(t * L);
          if (Math.sign(sl) === Math.sign(pr.lateral)) continue;
          p = 0.35;
        } else p = 0.9;
        kind = lat > W + G.terrace + G.slope && rand() < 0.55 ? 'pine' : 'broadleaf';
      } else if (inWoods && lat < 60) {
        p = 0.85;
        kind = rand() < 0.5 ? 'pine' : 'broadleaf';
      } else if (inTown && lat < 60) {
        if (lat < W + 22) continue; // maisons
        p = 0.12;
        kind = 'broadleaf';
      } else {
        // prés et plateau : bosquets de pins (densité modulée par une « nappe » pseudo-aléatoire)
        const clump = Math.sin(x * 0.045) * Math.cos(z * 0.038) > 0.25;
        p = clump ? 0.6 : lat < 40 ? 0.04 : 0.08;
        kind = rand() < 0.7 ? 'pine' : 'broadleaf';
      }
      if (lat > 140) p *= 0.4;
      if (rand() > p) continue;
      trees.push({ x, y: y - 0.2, z, scale: 0.85 + rand() * 0.7, kind });
    }
  }

  const pines = trees.filter((t) => t.kind === 'pine');
  const leafy = trees.filter((t) => t.kind === 'broadleaf');
  const instTrees = (geo: THREE.BufferGeometry, list: TreeSpot[], name: string): void => {
    const mesh = new THREE.InstancedMesh(geo, track.materials.structure, Math.max(1, list.length));
    mesh.name = name;
    mesh.castShadow = true;
    list.forEach((t, i) => {
      _m.compose(_p.set(t.x, t.y, t.z), _q.setFromEuler(_e.set(0, rand() * Math.PI * 2, 0)), _s.set(t.scale, t.scale * (0.9 + rand() * 0.35), t.scale));
      mesh.setMatrixAt(i, _m);
    });
    mesh.count = list.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    track.decor.add(mesh);
  };
  {
    // Pin sylvestre : tronc roux + houppier conique sombre
    const b = new GeometryBatch();
    const trunk = new THREE.CylinderGeometry(0.22, 0.32, 3.4, 4, 1, true);
    const c1 = new THREE.ConeGeometry(1.9, 3.4, 6);
    const c2 = new THREE.ConeGeometry(1.3, 2.6, 6);
    b.add(trunk, id.makeTranslation(0, 1.7, 0), 0x8a5a36);
    b.add(c1, id.makeTranslation(0, 4.4, 0), PAL.forest);
    b.add(c2, id.makeTranslation(0, 6.0, 0), PAL.forestLight);
    trunk.dispose();
    c1.dispose();
    c2.dispose();
    instTrees(b.build(), pines, 'pines');
  }
  {
    // Feuillu (hêtre/chêne) : tronc + deux masses de feuillage
    const b = new GeometryBatch();
    const trunk = new THREE.CylinderGeometry(0.28, 0.4, 2.6, 4, 1, true);
    const f1 = new THREE.IcosahedronGeometry(2.2, 0);
    const f2 = new THREE.IcosahedronGeometry(1.5, 0);
    b.add(trunk, id.makeTranslation(0, 1.3, 0), PAL.trunk);
    b.add(f1, id.makeTranslation(0, 3.8, 0), 0x4f8a3a);
    b.add(f2, id.makeTranslation(0.9, 5.0, 0.4), 0x63a046);
    trunk.dispose();
    f1.dispose();
    f2.dispose();
    instTrees(b.build(), leafy, 'broadleaf');
  }

  // --- Sucs volcaniques du Velay à l'horizon
  {
    const n = 28;
    const coneSrc = new THREE.ConeGeometry(1, 1, 7);
    const cb = new GeometryBatch();
    cb.add(coneSrc, new THREE.Matrix4(), 0xffffff);
    coneSrc.dispose();
    const geo = cb.build();
    const mesh = new THREE.InstancedMesh(geo, track.materials.structure, n);
    mesh.name = 'sucs';
    const col = new THREE.Color();
    const tints = [0x5f8f58, 0x6b9a63, 0x7aa38a, 0x8aa9a0];
    let cx = 0;
    let cz = 0;
    for (let i = 0; i < spline.n; i++) {
      cx += spline.px[i];
      cz += spline.pz[i];
    }
    cx /= spline.n;
    cz /= spline.n;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand() * 0.15;
      const r = 520 + rand() * 200;
      const rad = 70 + rand() * 90;
      const h = 40 + rand() * 70;
      const px = cx + Math.cos(a) * r;
      const pz = cz + Math.sin(a) * r;
      _m.compose(_p.set(px, H(px, pz) + h / 2 - 4, pz), _q.identity(), _s.set(rad, h, rad));
      mesh.setMatrixAt(i, _m);
      mesh.setColorAt(i, col.setHex(tints[i % tints.length]));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    track.decor.add(mesh);
  }
}
