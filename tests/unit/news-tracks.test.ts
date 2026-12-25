/**
 * Bandeau ÉLYSÉE INFO — lieux : chaque circuit du registre a sa ville et ses zones, placées sur le tracé réel.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { NEWS_TRACKS, newsTrackKey, zoneAt } from '../../src/data/newsLines';
import { TRACK_REGISTRY } from '../../src/track/registry';
import { mirrorTrack } from '../../src/track/variants/mirror';

/** Points de la piste (monde x, z) à hauteur d'un repère du décor, et zone attendue. */
const LANDMARKS: Record<string, [number, number, string][]> = {
  berlin: [
    [-16, 0, 'Brandebourg'], [-135, -82, 'Reichstag'], [-255, -170, 'Tiergarten'], [-375, -125, 'Victoire'], [-318, 52, 'Potsdamer'],
    [-107, 262, 'Checkpoint'], [130, 200, 'East Side'], [290, 100, 'Oberbaum'], [279, 11, 'télévision'], [150, 0, 'Musées'], [50, 0, 'Linden'],
  ],
  marseille: [
    [0, -62, 'Belges'], [-108, 38, 'Vieux-Port'], [-130, 196, 'Bonne Mère'], [-358, 210, 'Corniche'], [-360, 100, 'Auffes'],
    [-360, 22, 'Corniche'], [-360, -92, 'Mucem'], [-180, -196, 'Panier'],
  ],
  bruxelles: [
    [0, -40, 'Grand-Place'], [70, -168, 'Galeries'], [152, -315, 'Arts'], [420, -275, 'Schuman'], [270, -40, 'Cinquantenaire'],
    [270, 90, 'Atomium'], [96, 149, 'Manneken'], [0, 40, 'Grand-Place'],
  ],
  londres: [
    [-130, -70, 'Big Ben'], [-40, 0, 'Westminster'], [214, -150, 'South Bank'], [440, -230, 'Tower Bridge'], [338, -340, 'City'],
    [-120, -330, 'Piccadilly'],
  ],
  venise: [
    [28, 0, 'Saint-Marc'], [275, 102, 'Riva'], [450, 8, 'ruelles'], [-60, -195, 'Rialto'], [-113, -90, 'Grand Canal'], [-27, 0, 'Saint-Marc'],
  ],
  repas: [
    [62, -30, 'fromages'], [95, 100, 'assiettes'], [2, 27, 'lustres'], [-50, 150, 'verres'], [-95, 120, 'serviette'], [-95, -110, 'assiettes'],
  ],
  caventou: [
    [-21.6, 55, 'Caventou'], [-43, 132, 'arche'], [3, 123, 'Le Fort'], [58, 14, 'Abélard'], [90, 100, 'Michel-Ange'], [132, 194, 'Berthelot'], [115, 351, 'sous la grande barre'],
    [184, 368, 'cour de l’école'], [195, 298, 'Arsonval'], [250, 193, 'Spriet'], [153, -40, 'voie ferrée'], [-10, -2, 'Abélard'], [-8, 20, 'Caventou'],
  ],
  stadtpark: [
    [-70, 81, 'Ohlsdorfer'], [-129, 114, 'marché'], [-194, 65, 'Alsterdorfer'], [-47, -45, 'Himmel'], [88, -115, 'au bord du parc'], [294, -219, 'Jahnring'], [439, -126, 'forêt'],
    [226, -111, 'planétarium'], [372, -1, 'grand axe'], [407, 132, 'chênes'], [391, 302, 'Südring'], [226, 250, 'Grasweg'], [34, 154, 'Ulmen'], [-27, 42, 'Ohlsdorfer'],
  ],
  chambre: [
    [-125, 125, 'tapis'], [-150, -15, 'règle'], [-78, -120, 'bureau'], [18, -120, 'entre le bureau'], [151, -111, 'oreiller'],
    [160, -10, 'couette'], [80, 101, 'pied du lit'], [-55, -60, 'étagère'], [-100, -30, 'tapis'],
  ],
};

describe('Bandeau ÉLYSÉE INFO — lieux des circuits', { timeout: 90_000 }, () => {
  for (const e of TRACK_REGISTRY.filter((x) => x.create)) {
    const { id } = e.meta;
    it(`${id} : bon lieu, variantes comprises`, () => {
      const track = e.create!();
      const names = [track.name, mirrorTrack(track).name, ...(e.meta.variants ?? []).map((variant) => e.create!({ variant }).name)];
      for (const n of names) expect(newsTrackKey(n), n).toBe(id);
      for (const [x, z, word] of LANDMARKS[id] ?? []) {
        const { t } = track.project(new THREE.Vector3(x, 0, z));
        expect(zoneAt(id, t), `(${x}, ${z}) t = ${t.toFixed(3)}`).toContain(word);
      }
    });
  }

  it('zones : t croissants, de 0 à moins de 1', () => {
    for (const [id, { zones }] of Object.entries(NEWS_TRACKS)) {
      expect(zones[0][0], id).toBe(0);
      for (let i = 1; i < zones.length; i++) expect(zones[i][0], `${id} : ${zones[i][1]}`).toBeGreaterThan(zones[i - 1][0]);
      expect(zones[zones.length - 1][0], id).toBeLessThan(1);
    }
  });
});
