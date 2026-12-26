import { describe, expect, it } from 'vitest';
import { TagDeclutter } from '../../src/render/tagDeclutter';
import * as T from '../../src/physics/tuning';

const DT = 1 / 60;

function put(d: TagDeclutter, i: number, x: number, depth: number, human = false): void {
  d.present[i] = 1;
  d.box.set([x, 0, 0.1, 0.03], i * 4);
  d.depth[i] = depth;
  d.human[i] = human ? 1 : 0;
}
function run(d: TagDeclutter, seconds: number): void {
  for (let t = 0; t < seconds; t += DT) d.step(DT);
}

describe('étiquettes qui se recouvrent', () => {
  it('la plus proche gagne ; celles qui ne la touchent pas restent', () => {
    const d = new TagDeclutter(3);
    put(d, 0, 0.05, 20);
    put(d, 1, 0, 8);
    put(d, 2, 0.6, 30);
    d.step(DT);
    expect(Array.from(d.alpha)).toEqual([0, 1, 1]);
  });

  it('un vrai joueur passe avant un bot plus proche', () => {
    const d = new TagDeclutter(2);
    put(d, 0, 0, 5);
    put(d, 1, 0.02, 40, true);
    d.step(DT);
    expect(Array.from(d.alpha)).toEqual([0, 1]);
  });

  it('efface et ramène en fondu, avec un retard', () => {
    const d = new TagDeclutter(2);
    put(d, 0, 0, 8);
    put(d, 1, 0.5, 20);
    d.step(DT);
    put(d, 1, 0, 20);
    d.step(DT);
    expect(d.alpha[1]).toBe(1); // pas encore
    run(d, T.NAME_TAG_HIDE_DELAY + T.NAME_TAG_FADE_OUT_TIME / 2);
    expect(d.alpha[1]).toBeGreaterThan(0);
    expect(d.alpha[1]).toBeLessThan(1);
    run(d, 0.5);
    expect(d.alpha[1]).toBe(0);
    put(d, 1, 0.5, 20);
    run(d, T.NAME_TAG_SHOW_DELAY / 2);
    expect(d.alpha[1]).toBe(0);
    run(d, 0.8);
    expect(d.alpha[1]).toBe(1);
  });

  it('ne clignote pas quand deux karts hésitent au bord ou à la même distance', () => {
    const d = new TagDeclutter(2);
    put(d, 0, 0, 10);
    put(d, 1, 0.5, 10.2);
    d.step(DT);
    // Recouvrement une image sur deux : l'étiquette reste affichée.
    for (let f = 0; f < 120; f++) {
      put(d, 1, f % 2 ? 0.19 : 0.21, 10.2);
      d.step(DT);
      expect(d.alpha[1]).toBe(1);
    }
    // Superposées, la plus proche change à chaque image : la gagnante ne change pas.
    for (let f = 0; f < 120; f++) {
      put(d, 0, 0, f % 2 ? 10 : 10.4);
      put(d, 1, 0, 10.2);
      d.step(DT);
    }
    expect(Array.from(d.alpha)).toEqual([1, 0]);
    // Effacée, elle exige un peu d'air pour revenir : un frôlement ne la rallume pas.
    put(d, 1, 0.2, 10.2);
    run(d, 1);
    expect(d.alpha[1]).toBe(0);
  });

  it('une étiquette qui disparaît libère la place, sans état résiduel à son retour', () => {
    const d = new TagDeclutter(2);
    put(d, 0, 0, 8);
    put(d, 1, 0, 20);
    d.step(DT);
    d.present[0] = 0;
    run(d, 1);
    expect(Array.from(d.alpha)).toEqual([0, 1]);
    put(d, 0, 0, 8);
    d.step(DT);
    expect(d.alpha[0]).toBe(1);
  });
});
