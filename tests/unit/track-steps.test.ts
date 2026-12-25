/**
 * Circuits construits par étapes (`TrackEntry.steps`) : le même circuit que d'une traite, même quand une autre
 * construction avance entre deux étapes et que la démo du menu roule sur un circuit fini ; et aucune étape trop longue.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TRACK_REGISTRY } from '../../src/track/registry';
import type { TrackData } from '../../src/core/types';
import { diff, trackPrint } from './helpers/trackPrint';

/** Villes pas encore découpées : jamais préparées d'avance. */
const WHOLE = ['marches'];
const cities = TRACK_REGISTRY.filter((e) => e.meta.id !== 'test' && e.create !== null);

/** Ce que la démo du menu fait d'un circuit entre deux étapes. */
function play(t: TrackData, n: number): void {
  const p = new THREE.Vector3();
  t.centerline.getPoint((n % 97) / 97, p);
  t.sampleGround(p.x + 3, p.z - 2);
  t.project(p);
  t.update?.(1 / 60, n / 60);
  t.stepObstacles?.(n / 60);
}

describe('circuits construits par étapes', () => {
  for (const e of cities)
    it(`${e.meta.id} : même circuit que d'une traite`, async () => {
      await e.load();
      if (WHOLE.includes(e.meta.id)) {
        expect(e.steps).toBeNull();
        return;
      }
      const special = e.meta.variants?.[0] ?? 'mirror';
      const demo = e.create!(); // d'abord : la toute première image d'un circuit fixe des réglages partagés (Hambourg)
      const want = { normal: trackPrint(e.create!()), special: trackPrint(e.create!({ variant: special })) };
      // les deux constructions se croisent, étape par étape, pendant que la démo roule
      const [a, b] = [e.steps!(), e.steps!({ variant: special })];
      let [ra, rb] = [a.next(), b.next()];
      let count = 1;
      for (; !ra.done || !rb.done; count++) {
        if (!ra.done) ra = a.next();
        play(demo, count);
        if (!rb.done) rb = b.next();
      }
      expect(diff(want.normal, trackPrint(ra.value as TrackData))).toEqual([]);
      expect(diff(want.special, trackPrint(rb.value as TrackData))).toEqual([]);
    }, 240_000);

  it('aucune étape ne bloque longtemps', async () => {
    const seen: { e: (typeof cities)[number]; times: number[] }[] = [];
    /** Une construction de plus : garde le meilleur temps de chaque étape (ramasse-miettes, voisin bruyant). */
    const measure = ({ e, times }: (typeof seen)[number]): void => {
      const it = e.steps!();
      for (let n = 0, done = false; !done; n++) {
        const t0 = performance.now();
        done = it.next().done === true;
        times[n] = Math.min(times[n] ?? Infinity, performance.now() - t0);
      }
    };
    for (const e of cities) {
      if (WHOLE.includes(e.meta.id)) continue;
      await e.load();
      e.create!(); // code déjà compilé, textures partagées déjà peintes
      const c = { e, times: [] };
      for (let k = 0; k < 3; k++) measure(c);
      expect(c.times, `${e.meta.id} : étapes`).toSatisfy((t: number[]) => t.length > 20);
      seen.push(c);
    }
    // Rapporté à une ville typique, pour ne pas dépendre de la machine. Pas au circuit lui-même : La Chambre et Le Repas se
    // construisent quatre fois plus vite, leurs étapes sont courtes mais y pèsent un quart.
    const totals = seen.map((c) => c.times.reduce((a, b) => a + b, 0)).sort((a, b) => a - b);
    const typical = totals[totals.length >> 1];
    for (const c of seen) {
      const share = (): number => Math.max(...c.times) / typical;
      for (let k = 0; k < 12 && share() >= 0.2; k++) measure(c); // machine chargée : une étape vraiment longue le reste
      expect(share(), `${c.e.meta.id} : plus longue étape, en part d'une ville typique`).toBeLessThan(0.2);
    }
  }, 240_000);
});
