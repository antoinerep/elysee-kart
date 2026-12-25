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

  it('aucune étape ne pèse lourd dans la construction', async () => {
    for (const e of cities) {
      if (WHOLE.includes(e.meta.id)) continue;
      await e.load();
      e.create!(); // code déjà compilé, textures partagées déjà peintes
      const longest = (): { part: number; count: number } => {
        const it = e.steps!();
        let [total, max, count] = [0, 0, 0];
        for (let done = false; !done; count++) {
          const t0 = performance.now();
          done = it.next().done === true;
          const ms = performance.now() - t0;
          total += ms;
          max = Math.max(max, ms);
        }
        return { part: max / total, count };
      };
      // la part du total ne dépend pas de la machine ; meilleur de quatre essais, pour un ramasse-miettes ou un voisin bruyant
      let best = 1;
      let count = 0;
      for (let k = 0; k < 4 && best > 0.2; k++) {
        const r = longest();
        best = Math.min(best, r.part);
        count = r.count;
      }
      expect(count, `${e.meta.id} : nombre d'étapes`).toBeGreaterThan(20);
      expect(best, `${e.meta.id} : part de la plus longue étape`).toBeLessThan(0.25);
    }
  }, 240_000);
});
