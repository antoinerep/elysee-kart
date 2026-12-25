import { describe, expect, it } from 'vitest';
import { Box3, Mesh, Object3D, Raycaster, Vector3 } from 'three';
import { CHARACTERS } from '../../src/data/characters';
import { ACCESSORY_BUILDERS, buildCharacterKart, KART_ACCESSORY_BUILDERS, buildRosterLineup, DRIVER_SPECS, FACE_SPECS } from '../../src/render/characters';
import { CAMERA_DISTANCE, CAMERA_HEIGHT } from '../../src/physics/tuning';
import { KART_BUILDERS } from '../../src/render/characters/karts';

const IDS = [
  'lepen', 'bardella', 'philippe', 'attal', 'retailleau', 'lisnard', 'melenchon',
  'glucksmann', 'roussel', 'zemmour', 'villepin', 'arthaud', 'riner', 'macron', 'merkel', 'merz',
  'hollande', 'poutou', 'boutin', 'lassalle', 'cheminade', 'washington',
  'royal', 'sarkozy', 'bayrou', 'pecresse', 'hamon', 'dupontaignan', 'tondelier', 'joly',
  'bove', 'besancenot', 'laguiller', 'cope', 'hue', 'taubira', 'durif', 'jmlepen',
  'coluche', 'balladur', 'degaulle', 'chirac', 'giscard', 'mitterrand', 'trump',
];
/** Budget kart + pilote (DESIGN §8 révisé pour les visages : ≤ ~4,5 k). */
const TRI_BUDGET = 4500;

function countNonWheelMeshes(root: Object3D): number {
  let n = 0;
  root.traverse((o) => {
    if (o instanceof Mesh && o.name !== 'wheel') n++;
  });
  return n;
}

function isDescendant(child: Object3D, ancestor: Object3D): boolean {
  for (let p: Object3D | null = child.parent; p; p = p.parent) if (p === ancestor) return true;
  return false;
}

describe('modèles pilotes + karts (M3.6)', () => {
  it('chaque id du roster a un kart et un pilote dédiés', () => {
    for (const id of IDS) {
      expect(KART_BUILDERS[id], id).toBeTypeOf('function');
      expect(DRIVER_SPECS[id], id).toBeDefined();
      expect(CHARACTERS.find((c) => c.id === id), id).toBeDefined();
    }
  });

  for (const id of IDS) {
    it(`${id} : construit, budget triangles, 4 roues, pilote et tête`, () => {
      const def = CHARACTERS.find((c) => c.id === id);
      if (!def) throw new Error(id);
      const k = buildCharacterKart(def);
      expect(k.triangles).toBeGreaterThan(300);
      expect(k.triangles).toBeLessThanOrEqual(TRI_BUDGET);
      expect(k.wheels).toHaveLength(4);
      expect(k.frontWheels).toHaveLength(2);
      for (const w of k.wheels) expect(isDescendant(w, k.root)).toBe(true);
      expect(isDescendant(k.driver, k.root)).toBe(true);
      expect(isDescendant(k.head, k.driver)).toBe(true);
      // Roues avant = pivots portant un pneu
      for (const f of k.frontWheels) expect(k.wheels.some((w) => w.parent === f)).toBe(true);
      // Draw calls hors roues : kart, corps, tête, visage (+3 contours)
      expect(countNonWheelMeshes(k.root)).toBe(4);
      expect(k.drawCalls).toBe(4);
      const withOutline = buildCharacterKart(def, { outline: true });
      expect(countNonWheelMeshes(withOutline.root)).toBeLessThanOrEqual(7);
      expect(withOutline.drawCalls).toBe(7);
      // Visage peint sous le pivot du regard, lui-même enfant de la tête
      expect(k.headLook.parent).toBe(k.head);
      expect(k.headLook.getObjectByName('driver-face')).toBeDefined();
      expect(k.headLook.getObjectByName('driver-head')).toBeDefined();
      // Tête au-dessus du volant (pilote visible), pas de géométrie dégénérée
      k.root.updateMatrixWorld(true);
      const hp = k.head.getWorldPosition(k.head.position.clone());
      expect(hp.y).toBeGreaterThan(0.9);
      expect(Number.isFinite(k.triangles)).toBe(true);
    });
  }

  it('lineup : tous les karts alignés', () => {
    const g = buildRosterLineup(CHARACTERS.filter((c) => IDS.includes(c.id)));
    expect(g.children).toHaveLength(IDS.length);
    const xs = g.children.map((c) => c.position.x);
    for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThan(xs[i - 1]);
  });

  it('lots 1 à 3 : vue de la caméra de course, rien devant la tête ; côté droit libre pour les pouvoirs', () => {
    for (const id of ['hollande', 'poutou', 'boutin', 'lassalle', 'cheminade', 'washington', 'royal', 'sarkozy', 'bayrou', 'pecresse', 'hamon', 'dupontaignan', 'tondelier', 'joly', 'bove', 'besancenot', 'laguiller', 'cope', 'hue', 'taubira', 'durif', 'jmlepen', 'coluche', 'balladur', 'degaulle', 'chirac', 'giscard', 'mitterrand', 'trump']) {
      const k = buildCharacterKart(CHARACTERS.find((c) => c.id === id)!);
      k.root.updateMatrixWorld(true);
      const kart = k.root.getObjectByName('kart-body') as Mesh;
      const cam = new Vector3(0, CAMERA_HEIGHT, -CAMERA_DISTANCE);
      const head = k.head.getWorldPosition(new Vector3());
      // Centre et haut du crâne, un peu à gauche et à droite.
      for (const [x, y] of [[-0.22, 0.32], [0.22, 0.32], [-0.1, 0.5], [0.1, 0.5]]) {
        const to = new Vector3(head.x + x, head.y + y, head.z);
        const ray = new Raycaster(cam, to.clone().sub(cam).normalize(), 0, cam.distanceTo(to));
        expect(ray.intersectObject(kart, false).length, `${id} (${x}, ${y})`).toBe(0);
      }
      // Droite du pilote = −X : le graphique, la Lune et la jauge commencent à 1,1 m.
      expect(new Box3().setFromObject(kart).min.x, id).toBeGreaterThan(-1.1);
    }
  });

  it('retouches PO : Glucksmann (cheveux ras, barbe de quelques jours, veste marine), Philippe sans barbe, lunettes', () => {
    expect(DRIVER_SPECS.glucksmann.hairStyle).toBe('buzz');
    expect(DRIVER_SPECS.glucksmann.suit).toBeDefined();
    expect(DRIVER_SPECS.glucksmann.suit).not.toBe(CHARACTERS.find((c) => c.id === 'glucksmann')?.colors.driver);
    expect(FACE_SPECS.glucksmann.beard?.kind).toBe('stubble');
    for (const id of ['philippe', 'hamon', 'poutou']) expect(FACE_SPECS[id].beard, id).toBeUndefined();
    expect(DRIVER_SPECS.lisnard.glasses).toBeUndefined();
    expect(DRIVER_SPECS.zemmour.glasses).toBeDefined();
    expect(DRIVER_SPECS.arthaud.glasses).toBeDefined();
    // Les lunettes ajoutent de la géométrie à la tête, sans changer les draw calls
    for (const id of ['zemmour', 'arthaud']) {
      const def = CHARACTERS.find((c) => c.id === id);
      if (!def) throw new Error(id);
      const k = buildCharacterKart(def);
      expect(k.drawCalls).toBe(4);
      expect(k.triangles).toBeLessThanOrEqual(TRI_BUDGET);
    }
  });

  it('écologistes : Tondelier sans lunettes, cheveux longs, veste verte ; Joly cheveux courts, petites lunettes vertes portées bas', () => {
    expect(DRIVER_SPECS.tondelier.glasses).toBeUndefined();
    expect(DRIVER_SPECS.tondelier.hairStyle).toBe('longStraight');
    expect(CHARACTERS.find((c) => c.id === 'tondelier')?.colors.driver).toBe(0x1fa34a);
    expect(DRIVER_SPECS.joly).toMatchObject({ glasses: 'round', glassesColor: 0x19d24b });
    expect(DRIVER_SPECS.joly.glassesDrop).toBeGreaterThan(0.1);
    expect(DRIVER_SPECS.joly.glassesScale).toBeLessThan(1);
    // Réglage facultatif : les autres pilotes à lunettes ne changent pas.
    for (const [id, d] of Object.entries(DRIVER_SPECS)) if (id !== 'joly') expect(d.glassesDrop ?? d.glassesScale, id).toBeUndefined();
  });

  it('bertrand retiré : ni kart ni pilote dédiés', () => {
    expect(KART_BUILDERS.bertrand).toBeUndefined();
    expect(DRIVER_SPECS.bertrand).toBeUndefined();
  });

  it('accessoires visuels : bracelet + éolienne (Le Pen), judogi/ceinture/médailles (Riner) ajoutent de la géométrie', () => {
    for (const id of ['lepen', 'riner']) {
      const def = CHARACTERS.find((c) => c.id === id);
      if (!def) throw new Error(id);
      for (const a of def.accessories ?? []) expect(ACCESSORY_BUILDERS[a] ?? KART_ACCESSORY_BUILDERS[a], a).toBeTypeOf('function');
      const withAcc = buildCharacterKart(def).triangles;
      const without = buildCharacterKart({ ...def, accessories: [] }).triangles;
      expect(withAcc).toBeGreaterThan(without);
    }
    expect(CHARACTERS.find((c) => c.id === 'lepen')?.accessories).toContain('bracelet');
  });

  it('éolienne démontée sur le toit de Le Pen : ≤ 300 triangles, fusionnée (draw calls inchangés)', () => {
    const def = CHARACTERS.find((c) => c.id === 'lepen');
    if (!def) throw new Error('lepen');
    expect(def.accessories).toEqual(expect.arrayContaining(['bracelet', 'windTurbineRoof']));
    const withTurbine = buildCharacterKart(def);
    const without = buildCharacterKart({ ...def, accessories: def.accessories?.filter((a) => a !== 'windTurbineRoof') });
    const delta = withTurbine.triangles - without.triangles;
    expect(delta).toBeGreaterThan(50);
    expect(delta).toBeLessThanOrEqual(300);
    expect(withTurbine.drawCalls).toBe(4);
    expect(buildCharacterKart(def, { outline: true }).drawCalls).toBe(7);
    expect(withTurbine.triangles).toBeLessThanOrEqual(TRI_BUDGET);
  });

  it('id inconnu : repli générique sans erreur', () => {
    const base = CHARACTERS[0];
    const k = buildCharacterKart({ ...base, id: 'inconnu', kartShape: 'bizarre' });
    expect(k.wheels).toHaveLength(4);
    expect(k.triangles).toBeLessThanOrEqual(TRI_BUDGET);
  });
});
