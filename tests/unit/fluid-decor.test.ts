/** Mode Fluide : le décor s'allège, la piste et ce qui compte pour jouer restent. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FluidDecor, fluidRule, type FluidTier } from '../../src/render/FluidDecor';
import { TRACK_REGISTRY, trackVariants } from '../../src/track/registry';

const triangles = (root: THREE.Object3D): number => {
  let n = 0;
  root.traverse((o) => {
    const m = o as THREE.InstancedMesh;
    if (!m.isMesh || o.layers.mask === 0 || o.name.endsWith(':suite')) return; // `:suite` : géométrie partagée, déjà comptée
    n += ((m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3) * (m.isInstancedMesh ? m.count : 1);
  });
  return n;
};

describe('règles', () => {
  it('ce qui compte pour jouer n’est jamais retiré', () => {
    for (const n of ['lille:braderie:tas', 'venise:carnaval:tas', 'chambre:noel:cadeaux', 'chambre:noel:cadeaux:lueur', 'chambre:noel:sapin:boules', 'etoileTraffic', 'parisGround', 'paves', 'scooters', 'berlinTram', 'bxlTram', 'fiat500', 'vespa', 'drawbridge-deck', 'towerBridgeLeaf', 'marseille:water', 'veniseWater', 'terrain', 'structures', 'houses', 'straddle-carriers', 'chambreToys', 'monistrol:conscrits:roulants', 'monistrol:conscrits:roulant:plateau:0', 'monistrol:conscrits:roulant:danseurs:1', 'monistrol:conscrits:roulant:barrieres'])
      expect(fluidRule(n), n).toBe('keep');
    expect(fluidRule('passants:kiez')).toBe('everywhere');
    expect(fluidRule('paris:cortege')).toBe('crowd');
    expect(fluidRule('lille:braderie:etals:4')).toBe('sector');
    for (const n of ['paris:strike', 'lille:braderie:tas', 'flag', 'terrain']) expect(fluidRule(`${n}:suite`), n).toBe(fluidRule(n));
    for (const n of ['foule:3', 'confettis', 'confettis:tapis', 'guirlandes']) expect(fluidRule(`monistrol:conscrits:${n}`), n).toBe('everywhere');
    for (const n of ['foule:place0:dame', 'confettis', 'confettis:tapis', 'lanternes']) expect(fluidRule(`venise:carnaval:${n}`), n).toBe('everywhere');
    for (const n of ['guirlandes', 'neige', 'flocons']) expect(fluidRule(`chambre:noel:${n}`), n).toBe('everywhere');
    for (const n of ['ballons:3', 'confettis', 'clouds']) expect(fluidRule(`londres:couronnement:${n}`), n).toBe('everywhere');
    for (const n of ['gardes:0', 'chevaux', 'carrosse-chiens', 'vedettes']) expect(fluidRule(`londres:couronnement:${n}`), n).toBe('crowd');
    for (const n of ['the:pots', 'the:flaques', 'the:filets']) expect(fluidRule(`londres:couronnement:${n}`), n).toBe('keep');
    for (const [n, rule] of [['foule:start', 'everywhere'], ['foulards:ulmen', 'everywhere'], ['fanions', 'everywhere'], ['drapeaux', 'everywhere'], ['fumigenes', 'everywhere'], ['jazz', 'crowd'], ['famille', 'crowd'], ['stands:tour', 'sector'], ['paille', 'detail'], ['chiffres', 'keep'], ['aiguilles', 'keep']] as const) expect(fluidRule(`stadtpark:oldtimer:${n}`), n).toBe(rule);
    for (const [n, rule] of [['foule:arene:0', 'everywhere'], ['etendards', 'everywhere'], ['petales', 'everywhere'], ['chars', 'crowd'], ['tortue', 'crowd'], ['senateurs', 'crowd'], ['obstacle:0', 'keep']] as const) expect(fluidRule(`rome:antique:${n}`), n).toBe(rule);
    for (const [n, rule] of [['etincelles', 'everywhere'], ['serpentins', 'everywhere'], ['confettis', 'everywhere'], ['serveurs:0', 'crowd'], ['chariot', 'crowd'], ['souris', 'crowd'], ['chantilly', 'keep'], ['piece-montee', 'keep'], ['chef', 'keep']] as const) expect(fluidRule(`repas:dessert:${n}`), n).toBe(rule);
    for (const [n, rule] of [['foule:3', 'everywhere'], ['lumignons', 'everywhere'], ['lampPools', 'everywhere'], ['faisceaux', 'everywhere'], ['confettis', 'everywhere'], ['voitures:0', 'crowd'], ['pan:1', 'keep'], ['vague', 'keep'], ['monuments', 'keep']] as const) expect(fluidRule(`berlin:nuit89:${n}`), n).toBe(rule);
    expect(fluidRule('londres:couronnement:fete')).toBe('sector');
    for (const n of ['foule:ecole', 'foule:jeux', 'fanions', 'avions', 'confettis']) expect(fluidRule(`caventou:ecole:${n}`), n).toBe('everywhere');
    for (const n of ['jeux', 'canetons', 'cerfs-volants']) expect(fluidRule(`caventou:ecole:${n}`), n).toBe('crowd');
    for (const n of ['dessins', 'avion-geant']) expect(fluidRule(`caventou:ecole:${n}`), n).toBe('detail');
    for (const n of ['foule:rive', 'eau', 'poissons', 'gulls']) expect(fluidRule(`marseille:sardine:${n}`), n).toBe('everywhere');
    for (const n of ['foule:est', 'eau', 'petales', 'abeilles', 'ballons']) expect(fluidRule(`bruxelles:fleurs:${n}`), n).toBe('everywhere');
    for (const n of ['geants', 'outils:brouette']) expect(fluidRule(`bruxelles:fleurs:${n}`), n).toBe('crowd');
    expect(fluidRule('bruxelles:fleurs:arrosoirs')).toBe('detail');
    for (const n of ['tapis', 'massifs', 'gag', 'jardinier']) expect(fluidRule(`bruxelles:fleurs:${n}`), n).toBe('keep');
    for (const n of ['remorqueur', 'grue', 'hamecon']) expect(fluidRule(`marseille:sardine:${n}`), n).toBe('detail');
    expect(fluidRule('londres:couronnement:balcon')).toBe('detail');
    for (const [n, rule] of [['foule:loin:0', 'everywhere'], ['halos:parvis', 'everywhere'], ['gradins:loin:0', 'keep'], ['demi-pelouse', 'keep'], ['toit-mobile', 'keep'], ['ballon', 'keep'], ['tondeuse', 'keep'], ['bati:tribune-basse', 'keep'], ['tableau', 'keep'], ['basses', 'keep'], ['membranes', 'keep'], ['groupe', 'keep'], ['ecrans', 'keep']] as const) expect(fluidRule(`stade:${n}`), n).toBe(rule);
    for (const [n, rule] of [['halos:hall', 'everywhere'], ['cambrioleur:0', 'detail'], ['salle:hall', 'keep'], ['tableaux:galerie', 'keep'], ['ronde:gardien', 'keep'], ['ronde:alarme', 'keep']] as const) expect(fluidRule(`musee:${n}`), n).toBe(rule);
    for (const [n, rule] of [['poudrerie', 'everywhere'], ['trainees', 'everywhere'], ['fumees', 'everywhere'], ['nuages', 'everywhere'], ['habitants', 'crowd'], ['verglas', 'keep'], ['tas', 'keep'], ['jalons', 'keep'], ['manches', 'keep']] as const) expect(fluidRule(`monistrol:burle:${n}`), n).toBe(rule);
    expect(fluidRule('monistrol:conscrits:danseurs:0')).toBe('crowd');
    expect(fluidRule('monistrol:conscrits:chars:0')).toBe('sector');
  });
});

describe('sur les vrais circuits', () => {
  for (const [id, variant, target] of [['paris', 'strike', 0.45], ['lille', 'braderie', 0.55], ['hambourg', 'hafenfest', 0.8], ['monistrol', 'conscrits', 0.7], ['venise', 'carnaval', 0.8], ['chambre', 'noel', 0.9], ['londres', 'couronnement', 0.75], ['caventou', 'ecole', 0.85], ['stadtpark', 'oldtimer', 0.75], ['marseille', 'sardine', 0.9], ['rome', 'antique', 0.75], ['bruxelles', 'fleurs', 0.9], ['repas', 'dessert', 0.95], ['berlin', 'nuit89', 0.75]] as const)
    it(`${id}:${variant} : le dernier palier garde au plus ${target * 100} % des triangles, puis tout revient`, () => {
      const e = TRACK_REGISTRY.find((x) => x.meta.id === id)!;
      const track = e.create!({ variant });
      const f = new FluidDecor(track.root);
      const full = triangles(track.root);
      const fixed = triangles(track.root) - triangles(track.root.getObjectByName('decor')!);
      const at = (t: FluidTier): number => {
        f.setTier(t);
        f.update(track.spawn.position);
        return triangles(track.root);
      };
      const n = [at(1), at(2), at(3)];
      expect(n[0]).toBeLessThan(full);
      expect(n[1]).toBeLessThan(n[0]);
      expect(n[2]).toBeLessThanOrEqual(n[1]);
      expect(n[2] / full).toBeLessThan(target);
      expect(triangles(track.root) - triangles(track.root.getObjectByName('decor')!)).toBe(fixed);
      f.setTier(0);
      expect(triangles(track.root)).toBe(full);
    }, 60_000);

  it('chaque ville a un groupe `decor` que le mode peut alléger', () => {
    for (const e of TRACK_REGISTRY) {
      if (!e.create || e.meta.id === 'test') continue;
      expect(trackVariants(e.meta).length).toBeGreaterThan(0);
      expect(new FluidDecor(e.create().root).size, e.meta.id).toBeGreaterThan(0);
    }
  }, 120_000);
});
