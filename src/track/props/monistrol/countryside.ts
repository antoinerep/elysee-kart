/**
 * Campagne vellave : murets de pierre sèche le long des prés, champs et balles de foin,
 * pins sylvestres et feuillus (hêtres/chênes) en InstancedMesh, sucs volcaniques du Velay
 * à l'horizon (cônes instanciés). Instancie aussi les arbres posés par les autres modules.
 */
import * as THREE from 'three';
import { GeometryBatch } from '../../TrackBuilder';
import { MONISTROL_ZONES, WALL_HALF_WIDTH, inRange } from './layout';
import { PAL, PRIM, isKeptOut, put, type DecorCtx, type TreeSpot } from './shared';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export function addCountryside(ctx: DecorCtx): void {
  const { props, spline, track, rand, L, lay } = ctx;
  const W = WALL_HALF_WIDTH;
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const R = new THREE.Vector3();
  const id = new THREE.Matrix4();

  // --- Murets de pierre sèche (tronçons de 3 m qui suivent la courbe, avec barrières)
  for (const range of MONISTROL_ZONES.countryside) {
    const sA = range[0] * L + 6;
    const sB = range[1] * L - 6;
    for (const sd of [-1, 1]) {
      for (let s = sA; s < sB; s += 3) {
        if (Math.floor(s / 37) % 4 === 3 && (s % 37) < 6) continue; // passage de barrière
        spline.frameAt(s + 1.5, P, T, R);
        const lat = sd * (W + 2.6);
        const x = P.x + R.x * lat;
        const z = P.z + R.z * lat;
        if (Math.abs(spline.lateralOf(x, z)) < W + 1.5) continue;
        const y = spline.terrainHeight(x, z);
        const yaw = Math.atan2(T.x, T.z);
        _m.compose(_p.set(x, y + 0.35, z), _q.setFromEuler(_e.set(0, yaw, 0)), _s.set(0.8, 1.0, 3.1));
        props.add(PRIM.box, _m, (Math.floor(s / 3) + sd) % 3 === 0 ? PAL.graniteLight : PAL.granite);
      }
    }
  }

  // --- Champs (patchs plats loin de la piste) et balles de foin
  {
    let placed = 0;
    for (let attempt = 0; attempt < 400 && placed < 14; attempt++) {
      const x = -260 + rand() * 640;
      const z = -460 + rand() * 520;
      const lat = Math.abs(spline.lateralOf(x, z));
      if (lat < W + 60) continue;
      if (isKeptOut(ctx, x, z, 30)) continue;
      const w = 30 + rand() * 40;
      const d = 25 + rand() * 30;
      const hay = rand() < 0.4;
      const yaw = rand() * Math.PI;
      const frame = new THREE.Matrix4().compose(_p.set(x, spline.groundY + 0.04, z), _q.setFromEuler(_e.set(0, yaw, 0)), _s.set(1, 1, 1));
      put(props, frame, PRIM.box, 0, 0, 0, w, 0.05, d, hay ? PAL.hay : rand() < 0.5 ? PAL.meadowDark : 0x86b85a);
      if (hay) {
        for (let k = 0; k < 5; k++) {
          put(props, frame, PRIM.cyl8, (rand() - 0.5) * w * 0.7, 0.75, (rand() - 0.5) * d * 0.7, 0.75, 1.3, 0.75, 0xc9a24a, 0, Math.PI / 2);
        }
      }
      ctx.keepOut.push({ x, z, r: Math.max(w, d) / 2 });
      placed++;
    }
  }

  // --- Semis d'arbres selon la zone
  const trees: TreeSpot[] = ctx.trees;
  {
    const tmp = new THREE.Vector3();
    for (let attempt = 0; attempt < 9000 && trees.length < 380; attempt++) {
      const x = -330 + rand() * 780;
      const z = -560 + rand() * 700;
      const pr = track.project(tmp.set(x, 0, z));
      const lat = Math.abs(pr.lateral);
      if (lat < W + 4) continue;
      if (isKeptOut(ctx, x, z, 2)) continue;
      const t = pr.t;
      const s = t * L;
      const inGorge = s > lay.dirtS0 - 20 && s < lay.dirtS1 + 20;
      const inTown = inRange(t, MONISTROL_ZONES.place) || MONISTROL_ZONES.cobbles.some((r) => inRange(t, r));
      let p: number;
      let kind: TreeSpot['kind'];
      if (inGorge) {
        if (lat < 18) continue; // ruisseau + rochers du bord
        p = lat < 60 ? 0.85 : 0.35;
        kind = lat > 32 && rand() < 0.5 ? 'pine' : 'broadleaf';
      } else if (inTown) {
        if (lat < W + 22) continue; // maisons
        p = 0.12;
        kind = 'broadleaf';
      } else {
        // prés : bosquets de pins (densité modulée par une « nappe » pseudo-aléatoire)
        const clump = Math.sin(x * 0.045) * Math.cos(z * 0.038) > 0.25;
        p = clump ? 0.7 : lat < 40 ? 0.04 : 0.1;
        kind = rand() < 0.7 ? 'pine' : 'broadleaf';
      }
      if (lat > 140) p *= 0.4;
      if (rand() > p) continue;
      trees.push({ x, y: spline.terrainHeight(x, z), z, scale: 0.85 + rand() * 0.7, kind });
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
    const trunk = new THREE.CylinderGeometry(0.22, 0.32, 3.4, 5);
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
    const trunk = new THREE.CylinderGeometry(0.28, 0.4, 2.6, 5);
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
      _m.compose(_p.set(cx + Math.cos(a) * r, spline.groundY + h / 2 - 2, cz + Math.sin(a) * r), _q.identity(), _s.set(rad, h, rad));
      mesh.setMatrixAt(i, _m);
      mesh.setColorAt(i, col.setHex(tints[i % tints.length]));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    track.decor.add(mesh);
  }
}
