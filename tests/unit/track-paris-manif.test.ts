/**
 * Paris en grève — le cortège : passage libre garanti, haies qui s'ouvrent et se referment, déterminisme, miroir,
 * hauteur sur la chaussée, fumée hors de la route, champ `orchestra`.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createParisTrack } from '../../src/track/cities/paris';
import { mirrorTrack } from '../../src/track/variants/mirror';
import { smokeReach } from '../../src/track/props/paris/manif';
import { MANIF_LOD } from '../../src/track/props/paris/manifFigures';
import { headAt, MARCH, openWeight, slotLateral } from '../../src/track/props/paris/manifMarch';

const track = createParisTrack({ variant: 'strike' });
const { manif } = track.strike!;
const { march } = manif;
const sp = track.spline;
const L = track.length;

const kartAt = (s: number, lat: number): THREE.Vector3 => {
  const p = new THREE.Vector3();
  const r = new THREE.Vector3();
  sp.frameAt(s, p, new THREE.Vector3(), r);
  return p.addScaledVector(r, lat);
};
const matrices = (): Float32Array[] => [...march.groups.flatMap((g) => [g.figures.mesh, g.texts]), ...march.rows.map((r) => r.figures.mesh)].map((m) => (m.instanceMatrix.array as Float32Array).slice());

/** Plus petite distance (m, au sol) entre un kart et un figurant du cortège ou un CRS posté au bord. */
function nearest(kart: THREE.Vector3): number {
  let d = Infinity;
  for (const m of [...march.groups.map((g) => g.figures.mesh), ...march.rows.map((r) => r.figures.mesh)]) {
    const a = m.instanceMatrix.array;
    for (let i = 0; i < m.count; i++) d = Math.min(d, Math.hypot(a[i * 16 + 12] - kart.x, a[i * 16 + 14] - kart.z));
  }
  return d;
}

describe('Paris en grève — la manifestation', { timeout: 120_000 }, () => {
  it('cortèges, CRS, orchestre et pancartes présents', () => {
    expect(march.groups.length).toBeGreaterThanOrEqual(8);
    expect(manif.marchers).toBeGreaterThan(500);
    expect(manif.crs).toBeGreaterThanOrEqual(40);
    expect(manif.musicians).toBeGreaterThanOrEqual(20);
    expect(manif.musicians).toBeLessThanOrEqual(30);
    console.info(`[manif] ${march.groups.length} cortèges, ${manif.marchers} manifestants, ${manif.onlookers} aux trottoirs, ${manif.crs} CRS, ${manif.musicians} musiciens`);
  });

  it('passage libre : aucun figurant à moins de 2 m d’un kart, sur tout le tour et toute la largeur', () => {
    let min = Infinity;
    for (const time of [0, 45, 200])
      for (let s = 0; s < L; s += 3)
        for (const lat of [-13.5, -7, 0, 4.5, 13.5]) {
          const k = kartAt(s, lat);
          march.update(time, [k]);
          min = Math.min(min, nearest(k));
        }
    console.info(`[manif] plus proche figurant : ${min.toFixed(2)} m du centre du kart`);
    expect(min).toBeGreaterThan(2);
  });

  it('passage libre à 8 karts dispersés, y compris les moitiés de banderole', () => {
    const g = march.groups[0];
    const s = headAt(g, 0);
    const lats = [-6, -3, 0, 3, 6, 8, -8, 1];
    const karts = lats.map((l, i) => kartAt(s - 8 + i * 3, l));
    march.update(0, karts);
    // les moitiés de banderole sont rigides et commencent exactement au bord de la haie
    lats.forEach((lat, i) => {
      expect(nearest(karts[i])).toBeGreaterThan(2);
      const e = march.field.edges(s - 8 + i * 3, { left: 0, right: 0, open: 0 });
      expect(e.right - lat).toBeGreaterThan(MARCH.clear - 0.1);
      expect(lat + e.left).toBeGreaterThan(MARCH.clear - 0.1);
    });
  });

  it('la haie s’ouvre à l’approche puis se referme ; sans kart, la rue est pleine', () => {
    const g = march.groups[1];
    const s = headAt(g, 0);
    const gap = (ds: number | null): number => {
      march.field.update(track, ds === null ? [] : [kartAt(s - ds, 0)], ds === null ? 0 : 1);
      const e = march.field.edges(s, { left: 0, right: 0, open: 0 });
      return Math.min(...g.people.filter((p) => p.back === 0).map((p) => Math.abs(slotLateral(p, e))));
    };
    expect(gap(null)).toBeLessThan(1);
    expect(gap(90)).toBeLessThan(1);
    expect(gap(32)).toBeGreaterThan(gap(45));
    for (const ds of [15, 8, 0, -7]) expect(gap(ds)).toBeGreaterThanOrEqual(MARCH.minHalf);
    expect(gap(-20)).toBeLessThan(gap(-7));
    expect(gap(-40)).toBeLessThan(1);
    // continuité : pas de saut de plus de 0,5 m quand le kart avance de 1 m
    for (let ds = 60; ds > -35; ds--) expect(Math.abs(openWeight(ds) - openWeight(ds - 1)) * MARCH.minHalf).toBeLessThan(0.5);
  });

  it('déterministe : mêmes temps et karts ⇒ mêmes matrices, quel que soit l’historique', () => {
    const other = createParisTrack({ variant: 'strike' });
    const karts = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => kartAt(40 + i * 170, (i % 5) - 2));
    march.update(12, [kartAt(300, 6)]);
    track.updateCrowd!(63.5, karts, 8);
    const a = matrices();
    other.updateCrowd!(63.5, karts, 8);
    const om = other.strike!.manif.march;
    const b = [...om.groups.flatMap((g) => [g.figures.mesh, g.texts]), ...om.rows.map((r) => r.figures.mesh)].map((m) => m.instanceMatrix.array as Float32Array);
    expect(a.length).toBe(b.length);
    a.forEach((x, i) => expect(x.every((v, k) => v === b[i][k])).toBe(true));
  });

  it('miroir : la foule s’écarte du kart symétrique, l’orchestre est symétrisé', () => {
    const m = mirrorTrack(createParisTrack({ variant: 'strike' }));
    const k = kartAt(headAt(march.groups[0], 0), 3);
    m.updateCrowd!(0, [new THREE.Vector3(-k.x, k.y, k.z)], 1);
    track.updateCrowd!(0, [k], 1);
    const base = (m.mirrorOf as typeof track).strike!.manif.march.groups[0].figures.mesh.instanceMatrix.array;
    expect(Array.from(base.slice(0, 64))).toEqual(Array.from(march.groups[0].figures.mesh.instanceMatrix.array.slice(0, 64)));
    expect(m.orchestra!.position.x).toBeCloseTo(-track.orchestra!.position.x, 6);
  });

  it('rien au-dessus de 5 m sur la chaussée ; fumée hors de la route', () => {
    for (const g of march.groups) {
      const size = g.texts.geometry.getAttribute('iSize');
      expect(g.textAt.length).toBe(g.panels.length);
      for (const i of g.textAt) expect(size.getZ(i) + size.getY(i) / 2 + 0.2).toBeLessThan(5);
    }
    for (const s of manif.smoke) expect(Math.abs(s.lat) - smokeReach()).toBeGreaterThan(track.roadHalfWidth + 2);
  });

  it('niveau de détail : choisi pour chaque caméra, silhouette moyenne dans les ombres, sphère juste', () => {
    march.update(0, []);
    const mesh = march.groups[0].figures.mesh;
    const range = mesh.geometry.drawRange;
    const all = mesh.geometry.getAttribute('position').count;
    const renderer = { shadowMap: { enabled: true } } as unknown as THREE.WebGLRenderer;
    const cam = new THREE.PerspectiveCamera();
    const c = mesh.boundingSphere!.center;
    const draw = (d: number): number => {
      cam.position.set(c.x + d, c.y + 3, c.z);
      cam.updateMatrixWorld();
      mesh.onBeforeRender(renderer, new THREE.Scene(), cam, mesh.geometry, mesh.material as THREE.Material, null as unknown as THREE.Group);
      expect(range.start + range.count).toBeLessThanOrEqual(all);
      return range.count / 3;
    };
    const [near, mid, far] = [draw(5), draw(MANIF_LOD.high[0] + 20), draw(MANIF_LOD.high[1] + 20)];
    expect(near).toBeGreaterThan(150);
    expect(mid).toBeLessThan(70);
    expect(far).toBeLessThan(mid);
    // deux caméras dans la même image : chacune son niveau
    expect(draw(5)).toBe(near);
    (mesh.onBeforeShadow as unknown as () => void)();
    expect(range.count / 3).toBe(mid);
    // cortège serré ou ouvert : tout le monde tient dans la sphère qui sert à l'écarter du champ
    const g = march.groups[0];
    for (const karts of [[], [kartAt(headAt(g, 0) - 5, 13)], [kartAt(headAt(g, 0) + 8, -13)]]) {
      march.update(0, karts);
      const ball = mesh.boundingSphere!;
      const a = mesh.instanceMatrix.array;
      for (let i = 0; i < g.people.length; i++) expect(Math.hypot(a[i * 16 + 12] - ball.center.x, a[i * 16 + 14] - ball.center.z)).toBeLessThan(ball.radius - 0.5);
    }
  });

  it('champ orchestra : hors piste, près de la ligne, tourné vers les karts qui arrivent', () => {
    const o = track.orchestra!;
    expect(o.name).toBe('Orchestre du Nouveau Monde');
    const pr = track.project(o.position);
    expect(Math.abs(pr.lateral) - o.radius).toBeGreaterThan(track.wallHalfWidth - 1);
    expect(o.facing.length()).toBeCloseTo(1, 6);
    expect(o.facing.dot(kartAt(0, 0).sub(o.position).setY(0).normalize())).toBeGreaterThan(0.7);
    expect(createParisTrack().orchestra).toBeUndefined();
    expect(createParisTrack().updateCrowd).toBeUndefined();
  });
});
