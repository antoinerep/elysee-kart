/**
 * Paris en grève — la manifestation : cortèges sur la chaussée (`manifMarch`), foule des trottoirs, CRS bon enfant,
 * camions sono, ballons géants, fumigènes (`manifFx`) et Orchestre du Nouveau Monde (`orchestre`).
 *
 * Règles : rien au-dessus de 5 m sur la chaussée ; aucun nom de personne, de parti ni de syndicat ; aucune violence.
 * Draw calls : 1 par cortège visible, 1 par rangée de CRS, 1 par tronçon de trottoir, 1 pour toutes les pancartes,
 * 4 au total pour le reste. Silhouettes simplifiées à distance (cf. manifFigures). La qualité basse dessine environ la moitié de la foule et des volutes.
 */
import * as THREE from 'three';
import { GeometryBatch, mulberry32, type BuiltTrack } from '../../TrackBuilder';
import type { TrackOrchestra } from '../../../core/types';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import { frameAt, PARIS, type ParisKit } from './kit';
import { createClock, FigureKit, randomLook, STILL_VIEW, type FigureLook, type FigureSpec, type Pose } from './manifFigures';
import { bannerRect, BANNERS, flagRect, PanelKit, placardRect, type PanelSpec } from './manifTexts';
import { March, MARCH, type EdgePost, type MarchSlot } from './manifMarch';
import { buildBalloons, buildSmoke, SMOKE, type BalloonSpec, type SmokeSource } from './manifFx';
import { buildOrchestra } from './orchestre';

/** Abscisse (m) d'un repère du tracé, plus un décalage. */
export type SOf = (name: string, offset?: number) => number;

export interface ManifInfo {
  march: March;
  orchestra: TrackOrchestra;
  /** Figurants : cortèges, trottoirs, CRS, musiciens. */
  marchers: number;
  onlookers: number;
  crs: number;
  musicians: number;
  /** Foyers de fumée (monde) et latéral signé, pour les tests. */
  smoke: Array<SmokeSource & { lat: number }>;
}

/** Cortèges : repère et décalage de la tête au départ, trajet (m). Hors tremplins, boîtes, rond-point et tunnel. */
const GROUPS: ReadonlyArray<readonly [string, number, number]> = [
  ['champs', -3, 30],
  ['champs', 98, 10],
  ['champs', 212, 50],
  ['iena', 22, 18],
  ['pontIena', 88, 60],
  ['eiffel', 112, 42],
  ['slalom2', 14, 30],
  ['montmartre', 30, 40],
  ['mm4', 22, 14],
  ['greve', 26, 24],
  ['elysee', 30, 22],
];
/** L'orchestre est la vedette : un peu plus grand que nature. */
const ORCHESTRA_SCALE = 1.3;
const ROWS = 11;
const PITCH = 2;
const GROUP_LEN = ROWS * PITCH;
const DEPTHS = [0.75, 2.1, 3.5, 4.95, 6.4];
const BANNER_HALF = 4.4;
/** Longueur visée (m) d'un tronçon de trottoir. */
const STILL_LEN = 45;

const SMOKE_COLORS = [0xe8413a, 0xf58a1f, 0x3fae5a];
const BRIGHT = [0xd7263d, 0xffd21f, 0x2f9e58, 0xf28c1e, 0x2f6db3, 0xe85d8a, 0xf7f2e4, 0x8a4fb0];

const CRS_LOOK: FigureLook = { cloth: 0x26314f, pants: 0x1d2640, hair: 0x26314f, skin: 0xf0c8a4, scale: 1.06 };

export function buildManif(track: BuiltTrack, kit: ParisKit, batch: GeometryBatch, S: SOf, barred: { x: number; z: number; y: number }): ManifInfo {
  const spline = track.spline;
  const W = track.wallHalfWidth;
  const rand = mulberry32(1936);
  const clock = createClock();
  const figures = new FigureKit(clock, true);
  const panels = new PanelKit(clock);
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const march = new March(track, spline);
  const nowhere = { x: 0, y: 0, z: 0, yaw: 0 };

  /** Pancartes de la rue : d'abord celles que la qualité basse garde, puis les autres. */
  const moving: Array<{ group: number; k: number; spec: PanelSpec; low: boolean }> = [];

  // --- Cortèges
  let marchers = 0;
  GROUPS.forEach(([name, off, travel], gi) => {
    type Man = { slot: MarchSlot; spec: FigureSpec; panel?: { slot: MarchSlot; spec: PanelSpec } };
    const front: Man[] = [];
    const signs: Man[] = [];
    const others: Man[] = [];
    const halves: Array<{ slot: MarchSlot; spec: PanelSpec }> = [];
    const b = gi % BANNERS.length;
    for (const side of [-1, 1] as const) {
      const half = side < 0 ? 0 : 1;
      halves.push({
        slot: { back: 0, side, depth: BANNER_HALF / 2, rigid: true, turn: 0, face: 0.12, scale: 1, lead: 0.7 },
        spec: { ...nowhere, w: BANNER_HALF, h: 1.1, cy: 0.92, front: bannerRect(b, half), back: bannerRect(b, half ? 0 : 1), phase: 0, sway: 0 },
      });
      for (const depth of [0.45, 1.6, 2.8, 3.95])
        front.push({
          slot: { back: 0, side, depth, rigid: true, turn: 0, face: 0.12, scale: 1.03, lead: 0 },
          spec: { ...nowhere, pose: 'banner', look: { ...randomLook(rand), scale: 1.03 }, walk: 1, phase: rand() },
        });
      for (let row = 1; row < ROWS; row++)
        for (const d of DEPTHS) {
          if (rand() < (d > 6 ? 0.5 : 0.1)) continue;
          const look = randomLook(rand);
          const phase = rand();
          const holds = rand() < 0.42;
          const slot: MarchSlot = {
            back: row * PITCH + (rand() - 0.5) * 0.9,
            side,
            depth: d + (rand() - 0.5) * 0.7,
            turn: (rand() - 0.5) * 0.4,
            face: holds ? 0.45 : 0.95,
            scale: look.scale,
            lead: 0,
          };
          const k = rand();
          const pose: Pose = holds ? 'sign' : k < 0.45 ? 'fist' : k < 0.65 ? 'cheer' : 'idle';
          const man: Man = { slot, spec: { ...nowhere, pose, look, walk: 1, phase } };
          if (holds) {
            const flag = rand() < 0.22;
            const i = Math.floor(rand() * 20);
            man.panel = {
              slot: { ...slot, lead: 0.52 },
              spec: {
                ...nowhere,
                w: flag ? 1.7 : 1.55,
                h: flag ? 1.05 : 0.78,
                cy: flag ? 3.15 : 2.4 + rand() * 0.5,
                stick: 1.25,
                front: flag ? flagRect(i) : placardRect(i),
                phase,
                sway: 0.06,
                shift: flag ? 0.85 : 0,
              },
            };
            signs.push(man);
          } else others.push(man);
        }
    }
    // qualité basse : la tête du cortège et la moitié des rangs (mêmes personnes et mêmes pancartes)
    const mix = (a: Man[]): Man[] => a.map((m, i) => ({ m, k: (i * 0.618034) % 1 })).sort((x, y) => x.k - y.k).map((x) => x.m);
    const sg = mix(signs);
    const ot = mix(others);
    const sHalf = Math.ceil(sg.length / 2);
    const oHalf = Math.ceil(ot.length / 2);
    const all = [...front, ...sg.slice(0, sHalf), ...ot.slice(0, oHalf), ...sg.slice(sHalf), ...ot.slice(oHalf)];
    const pan = [...halves, ...sg.map((m) => m.panel!)];
    const fig = figures.build('paris:cortege', all.map((m) => m.spec), 'none', front.length + sHalf + oHalf, true, GROUP_LEN / 2);
    pan.forEach((q, k) => moving.push({ group: gi, k, spec: q.spec, low: k < halves.length + sHalf }));
    march.groups.push({ s0: S(name, off), travel, people: all.map((m) => m.slot), panels: pan.map((q) => q.slot), figures: fig, texts: fig.mesh, textAt: new Uint16Array(pan.length), length: GROUP_LEN });
    track.decor.add(fig.mesh);
    marchers += all.length;
  });

  // --- Trottoirs : foule, pancartes, drapeaux derrière les murets
  const fixed: PanelSpec[] = [];
  /** Figurants immobiles, par tronçon de 30 m au plus : un lot chacun, écarté dès qu'il sort du champ. */
  const still: FigureSpec[][] = [];
  let onlookers = 0;
  const free = (x: number, z: number): boolean => Math.abs(spline.lateralOf(x, z)) > W + 0.7;
  const side = (s0: number, s1: number, sides: readonly number[], gap: number): void => {
    const parts = Math.max(1, Math.round((s1 - s0) / STILL_LEN));
    const lists: FigureSpec[][] = Array.from({ length: parts }, () => []);
    const cards: PanelSpec[] = [];
    for (const sd of sides)
      for (let s = s0, i = 0; s < s1; s += gap * (0.7 + rand() * 0.6), i++) {
        const lat = sd * (W + 1.15 + (i % 2) * 0.95 + rand() * 0.25);
        spline.frameAt(s, p, t, r);
        const x = p.x + r.x * lat;
        const z = p.z + r.z * lat;
        if (!free(x, z)) continue;
        const holds = rand() < 0.4;
        // tournés vers la chaussée et un peu vers les karts qui arrivent
        const yaw = Math.atan2(-r.x * sd - t.x * 0.7, -r.z * sd - t.z * 0.7) + (rand() - 0.5) * 0.4;
        const look = randomLook(rand);
        const phase = rand();
        const k = rand();
        lists[Math.min(parts - 1, Math.floor(((s - s0) / (s1 - s0)) * parts))].push({ pose: holds ? 'sign' : k < 0.5 ? 'cheer' : k < 0.8 ? 'fist' : 'idle', look, x, y: p.y - 0.03, z, yaw, phase });
        if (holds) {
          const flag = rand() < 0.3;
          const q = Math.floor(rand() * 20);
          cards.push({
            x: x + Math.sin(yaw) * 0.52, y: p.y, z: z + Math.cos(yaw) * 0.52, yaw,
            w: flag ? 1.7 : 1.55, h: flag ? 1.05 : 0.78, cy: flag ? 3.2 : 2.45 + rand() * 0.5, stick: 1.25,
            front: flag ? flagRect(q) : placardRect(q), phase, sway: 0.06, shift: flag ? 0.85 : 0,
          });
        }
      }
    for (const list of lists) {
      if (!list.length) continue;
      onlookers += list.length;
      still.push(list);
    }
    fixed.push(...cards);
  };
  const L = track.length;
  side(S('concordeIn', 22), L + 14, [-1, 1], 1.5);
  side(L + 14, S('champs', -14) + (S('champs', -14) < L ? L : 0), [-1], 1.6);
  side(S('champs', -4), S('champs', 62), [-1, 1], 1.6);
  side(S('champs', 170), S('champs', 250), [-1, 1], 2);
  side(S('eiffel', 72), S('eiffel', 126), [-1, 1], 2);
  side(S('guichets', 34), S('montmartre', 52), [-1, 1], 1.8);
  side(S('greveJogA', 4), S('greveTurnB', 0), [-1, 1], 2);
  side(S('elysee', 6), S('elysee', 44), [-1, 1], 1.8);

  // --- CRS : au bord de la route (ils reculent devant un kart) et devant la rue barrée
  let crs = 0;
  const crsPose = (i: number, n: number): Pose => (i === 2 ? 'snack' : i === n - 3 ? 'beat' : 'shield');
  const skins = [0xf0c8a4, 0xa86f4a, 0xd9a37a, 0x7a4b32];
  const row = (s0: number, lat: number, n: number): void => {
    const posts: EdgePost[] = [];
    const specs: FigureSpec[] = [];
    for (let i = 0; i < n; i++) {
      posts.push({ s: s0 + i * 1.15, lat, scale: CRS_LOOK.scale });
      specs.push({ ...nowhere, pose: crsPose(i, n), look: { ...CRS_LOOK, skin: skins[i % 4] }, phase: i * 0.21 });
    }
    const fig = figures.build('paris:crs', specs, 'crs', Infinity, true, n * 0.6, STILL_VIEW);
    spline.frameAt(s0 + (n * 1.15) / 2, p, t, r);
    (fig.mesh.boundingSphere ??= new THREE.Sphere()).set(p.clone(), n * 0.6 + 20);
    march.rows.push({ posts, figures: fig });
    track.decor.add(fig.mesh);
    crs += n;
  };
  row(S('concorde', 30), -10.8, 10);
  row(S('champs', 100), 10.8, 9);
  row(S('trocaderoOut', 14), 10.8, 9);
  row(S('greveJogA', -6), 11, 8);
  row(S('elysee', 48), 10.8, 9);
  {
    const list: FigureSpec[] = [];
    for (let i = 0; i < 9; i++) list.push({ pose: crsPose(i, 9), look: { ...CRS_LOOK, skin: skins[(i + 1) % 4] }, x: barred.x - 1.8, y: barred.y, z: barred.z - 4.8 + i * 1.2, yaw: -Math.PI / 2, phase: i * 0.17 });
    track.decor.add(figures.build('paris:crs', list, 'crs').mesh);
    crs += list.length;
    // deux fourgons sans inscription, en travers derrière les barrières
    for (const dz of [-3.6, 3.6]) van(kit, batch, frameAt(barred.x + 7, barred.y, barred.z + dz, 0.12 * Math.sign(dz)));
  }

  // --- Camions sono, ballons géants, fumigènes
  const balloons: BalloonSpec[] = [];
  const balloon = (s: number, lat: number, rad: number, h: number): void => {
    spline.frameAt(s, p, t, r);
    const i = balloons.length;
    const x = p.x + r.x * lat;
    const z = p.z + r.z * lat;
    if (Math.abs(spline.lateralOf(x, z)) < W + rad * 0.5) return;
    balloons.push({ x, y: p.y, z, r: rad, h, a: BRIGHT[i % BRIGHT.length], b: BRIGHT[(i * 3 + 1) % BRIGHT.length] });
  };
  const djs: FigureSpec[] = [];
  const truck = (s: number, lat: number, tone: number, trim: number): void => {
    spline.frameAt(s, p, t, r);
    const x = p.x + r.x * lat;
    const z = p.z + r.z * lat;
    const m = frameAt(x, p.y - 0.03, z, Math.atan2(-t.x, -t.z)); // l'avant regarde les karts
    soundTruck(kit, batch, m, tone, trim);
    const v = new THREE.Vector3();
    [[-0.7, -1.2, 'cheer'], [0.75, -0.6, 'fist'], [0.1, -2.1, 'cheer']].forEach(([lx, lz, pose], i) => {
      v.set(lx as number, 1.2, lz as number).applyMatrix4(m);
      djs.push({ pose: pose as Pose, look: randomLook(rand), x: v.x, y: v.y, z: v.z, yaw: Math.atan2(-t.x, -t.z) - Math.sign(lat) * 0.5, phase: i * 0.31 });
    });
  };
  truck(S('champs', 28), -19.4, 0xf28c1e, 0xffd21f);
  truck(S('champs', 206), 19.4, 0x2f9e58, 0xf7f2e4);
  truck(S('eiffel', 98), -19.4, 0xd7263d, 0xffd21f);
  truck(S('elysee', 20), -19.2, 0x8a4fb0, 0xf28c1e);
  // chaque DJ rejoint le tronçon de trottoir le plus proche
  for (const d of djs) {
    const far = (l: readonly FigureSpec[]): number => Math.min(...l.map((q) => (q.x - d.x) ** 2 + (q.z - d.z) ** 2));
    still.reduce((a, l) => (far(l) < far(a) ? l : a)).push(d);
  }
  for (const list of still) track.decor.add(figures.build('paris:trottoirs', list, 'none', Infinity, false, undefined, STILL_VIEW).mesh);

  for (const [name, off, lat, rad, h] of [
    ['concorde', 12, -19, 1.7, 7], ['concorde', 58, 20.5, 2, 8.5], ['champs', 14, -22, 1.8, 8], ['champs', 44, 21, 1.6, 7], ['champs', 200, -21, 2, 9],
    ['champs', 222, 22, 1.7, 7.5], ['eiffel', 80, 20, 1.8, 7.5], ['eiffel', 112, -20.5, 2, 8.5], ['slalom2', -4, 21, 1.6, 7], ['montmartre', 8, -19.5, 1.7, 7.5],
    ['montmartre', 26, 19.5, 1.6, 7], ['greve', 8, 19.5, 1.8, 7.5], ['greve', 34, -19.5, 1.7, 7], ['elysee', 10, 20, 1.8, 7.5], ['elysee', 36, -20, 1.6, 7],
  ] as const) balloon(S(name, off), lat, rad, h);

  const smoke: ManifInfo['smoke'] = [];
  const flare = (s: number, sd: 1 | -1): void => {
    const lat = sd * (W + 1.9);
    spline.frameAt(s, p, t, r);
    const x = p.x + r.x * lat;
    const z = p.z + r.z * lat;
    if (!free(x, z)) return;
    smoke.push({ x, y: p.y + 0.4, z, ox: r.x * sd, oz: r.z * sd, color: SMOKE_COLORS[smoke.length % 3], lat });
  };
  for (const [name, off, sd] of [
    ['concorde', 4, -1], ['concorde', 22, 1], ['champs', 6, -1], ['champs', 34, 1], ['champs', 214, -1], ['champs', 196, 1], ['iena', 12, 1], ['eiffel', 90, 1], ['eiffel', 106, -1],
    ['slalom2', 6, 1], ['montmartre', 14, 1], ['montmartre', 34, -1], ['greveJogA', -8, 1], ['greve', 16, -1], ['greve', 30, 1], ['elysee', 14, 1], ['elysee', 34, -1],
  ] as const) flare(S(name, off), sd);

  // --- L'orchestre, place de la Concorde, tourné vers la ligne de départ
  const so = S('concorde', 44);
  spline.frameAt(so, p, t, r);
  const latO = W + 13.6;
  const mO = frameAt(p.x + r.x * latO, p.y - 0.04, p.z + r.z * latO, Math.atan2(-r.x - t.x * 0.95, -r.z - t.z * 0.95));
  mO.scale(new THREE.Vector3(ORCHESTRA_SCALE, ORCHESTRA_SCALE, ORCHESTRA_SCALE));
  const orch = buildOrchestra(kit, batch, mO, ORCHESTRA_SCALE, rand);
  fixed.push(orch.banner);
  track.decor.add(figures.build('paris:orchestre', orch.musicians, 'stick').mesh);

  // Toutes les pancartes en un seul lot (8 triangles chacune) : fixes, puis celles du cortège
  moving.sort((a, b) => Number(b.low) - Number(a.low));
  const cards = panels.build('paris:pancartes', [...fixed, ...moving.map((q) => q.spec)], fixed.length + moving.filter((q) => q.low).length);
  for (const g of march.groups) g.texts = cards;
  moving.forEach((q, i) => void (march.groups[q.group].textAt[q.k] = fixed.length + i));
  track.decor.add(cards, buildBalloons(balloons, clock), buildSmoke(smoke, clock));

  // --- Animation. Les positions ne dépendent que du temps de course et des karts (updateCrowd).
  let nextPref = 0;
  track.addUpdater((_dt, time) => {
    clock.uT.value = time;
    if (time >= nextPref || time < nextPref - 2) {
      clock.uCalm.value = reducedMotionActive() ? 0.25 : 1;
      nextPref = time + 1;
    }
  });
  track.updateCrowd = (raceTime, karts, count) => march.update(raceTime, karts, count);
  march.update(0, []);
  track.orchestra = orch.info;
  return { march, orchestra: orch.info, marchers, onlookers, crs, musicians: orch.musicians.length, smoke };
}

/** Plus grande avancée (m) d'une volute vers la chaussée depuis son foyer (rayon moins dérive, sur toute sa vie). */
export function smokeReach(): number {
  let max = 0;
  for (let a = 0; a <= 1.001; a += 0.02) max = Math.max(max, SMOKE.r0 + (SMOKE.r1 - SMOKE.r0) * Math.sqrt(a) - SMOKE.drift * a);
  return max;
}

/** Camion sono : cabine, plateau, mur d'enceintes, guirlande de fanions. Aucun sigle. */
function soundTruck(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4, tone: number, trim: number): void {
  kit.put(b, m, kit.box, 0, 1.35, 2.7, 2.3, 1.9, 1.7, tone);
  kit.put(b, m, kit.box, 0, 1.75, 3.5, 2, 0.8, 0.2, 0xbfe0ee);
  kit.put(b, m, kit.box, 0, 0.75, 3.58, 2, 0.3, 0.1, trim);
  for (const s of [-1, 1]) kit.put(b, m, kit.dome, s * 0.8, 0.95, 3.52, 0.17, 0.12, 0.17, 0xfff7d0, 0, Math.PI / 2);
  kit.put(b, m, kit.box, 0, 0.95, -0.9, 2.4, 0.3, 5.4, tone);
  kit.put(b, m, kit.box, 0, 1.13, -0.9, 2.44, 0.08, 5.44, trim);
  for (const s of [-1, 1]) for (const z of [2.6, -1.4, -2.6]) kit.put(b, m, kit.cyl, s * 1.08, 0.48, z, 0.48, 0.3, 0.48, 0x1c1c20, 0, 0, Math.PI / 2);
  // mur d'enceintes à l'avant du plateau, et deux colonnes à l'arrière
  const stack = (x: number, z: number, n: number): void => {
    for (let i = 0; i < n; i++) {
      const y = 1.17 + 0.42 + i * 0.86;
      kit.put(b, m, kit.box, x, y, z, 0.95, 0.82, 0.8, 0x24242b);
      for (const f of [-1, 1]) {
        kit.put(b, m, kit.cyl, x, y - 0.08, z + f * 0.41, 0.3, 0.05, 0.3, trim, 0, Math.PI / 2);
        kit.put(b, m, kit.cyl, x, y - 0.08, z + f * 0.43, 0.2, 0.05, 0.2, 0x111114, 0, Math.PI / 2);
      }
    }
  };
  for (const s of [-1, 1]) {
    stack(s * 0.65, 1.2, 3);
    stack(s * 0.65, -3.1, 2);
  }
  for (let k = 0; k < 9; k++) for (const s of [-1, 1]) kit.put(b, m, kit.cone4, s * 1.24, 0.72, 1.6 - k * 0.6, 0.24, 0.34, 0.03, BRIGHT[(k + (s > 0 ? 3 : 0)) % BRIGHT.length], 0, Math.PI, 0);
}

/** Fourgon bleu nuit et blanc, sans inscription. */
function van(kit: ParisKit, b: GeometryBatch, m: THREE.Matrix4): void {
  kit.put(b, m, kit.box, 0, 1.25, 0, 2.1, 1.9, 5, 0xf1f1ec);
  kit.put(b, m, kit.box, 0, 0.75, 0, 2.14, 0.5, 5.04, 0x26314f);
  kit.put(b, m, kit.box, 0, 1.75, 0, 2.14, 0.55, 4.2, PARIS.window);
  kit.put(b, m, kit.box, 0, 2.27, 1.2, 1.2, 0.14, 0.3, 0x2f6db3);
  for (const s of [-1, 1]) for (const z of [-1.6, 1.6]) kit.put(b, m, kit.cyl, s * 0.98, 0.42, z, 0.42, 0.26, 0.42, 0x1c1c20, 0, 0, Math.PI / 2);
}

export { MARCH };
