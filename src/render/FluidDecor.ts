/**
 * Mode Fluide (course en ligne sur un appareil qui peine) : retire du décor ce qui ne compte pas pour jouer.
 *
 * Seul le groupe `decor` du circuit est concerné, et seulement les objets nommés ci-dessous : route, murs, tremplins,
 * pads, sols, eau, obstacles mobiles (voitures, trams, scooters) et tas de la chaussée ne sont jamais touchés.
 * Un objet est masqué par ses couches (`layers`), pas par `visible`, que les circuits et les LOD pilotent eux-mêmes.
 * Coupures, dans l'ordre de leur poids mesuré : foules, étals et coquilles lointains, puis petits décors.
 */
import * as THREE from 'three';

/** 0 = décor complet ; 1 à 3 = de plus en plus léger. */
export type FluidTier = 0 | 1 | 2 | 3;

/** Foules et animations répandues sur tout le circuit : retirées dès le premier palier. */
const EVERYWHERE = /^passants|coquilles|gulls|pigeons|clouds|fumigenes|pancartes|confett|^flag$|ballons(:\d+)?$|chambreDust|lumignons|faisceaux|lampPools|feuerwerk|fontaenen|conscrits:foule|burle:(poudrerie|trainees|fumees|nuages)|ecole:(foule|fanions|avions)|sardine:(foule|eau|poissons)|fleurs:(foule|eau|petales|abeilles)|conscrits:guirlandes|carnaval:foule|carnaval:lanternes|acqua:chats|noel:guirlandes|noel:neige|noel:flocons|oldtimer:(foule|foulards|fanions|drapeaux)|antique:(foule|etendards|petales)|dessert:(etincelles|serpentins)|nuit89:foule|musee:halos|stade:(foule|halos)|tempete:tracts|variant:rain|Drizzle|^foam$|brume/i;
/** Foules regroupées par endroit : visibles de près seulement, puis plus du tout au deuxième palier. */
const CROWDS = /cortege|trottoirs|chineurs|crs$|orchestre|fanfare|shantychor|instrumente|sono$|couronnement:(gardes|chiens|chevaux|carrosse|vedettes)|conscrits:danseurs|burle:habitants|ecole:(jeux|canetons|cerfs-volants)|oldtimer:(famille|jazz)|antique:(chars|anes|roues|tortue|messager|senateurs|marchands|trompettes)|fleurs:(geants|outils)|dessert:(serveurs|chariot|souris)|nuit89:voitures|musee:invites/i;
/** Gros décor de fête, découpé par secteurs : visible de près à tous les paliers. */
const SECTORS = /etals|couronnement:fete|conscrits:chars|oldtimer:stands|hafenfest:karussells|paris:strike$|venise:relief/i;
/** Petits décors et finitions : retirés au deuxième palier. */
const DETAILS = /details|outline|oldtimer:(paille|lunette|jambes)|couronnement:(balcon|roi-geant)|ecole:(dessins|avion-geant)|sardine:(remorqueur|grue|hamecon)|fleurs:arrosoirs|musee:(cambrioleur|plateaux)|enseignes|strikeTexts|schilder|himmel|sailboats|boat|bateau|peniche|gondol|vaporetti|barkassen|flames|neon|lights|glow|parisProps|rocks|repasForks|repasSpoons|repasKnives/i;
/** Jamais retirés, même si un mot ci-dessus correspond (`conscrits:roulant` : les chars sur la route sont des obstacles). */
const KEEP = /traffic|:tas$|noel:cadeaux|noel:sapin|couronnement:the:|antique:obstacle|dessert:chantilly|conscrits:roulant|ground|water|paves|scooter|tram|fiat|vespa|carrier|schlepper|bridge|pontoon/i;

/** Distance (m) au bord d'un secteur au-delà de laquelle il disparaît, par palier. */
export const FLUID_NEAR: readonly number[] = [Infinity, 70, 50, 35];
/** Figurants mobiles : leur sphère est mesurée au départ, on l'élargit (m). */
const CROWD_SLACK = 12;

export type FluidRule = 'keep' | 'everywhere' | 'crowd' | 'sector' | 'detail';

export function fluidRule(meshName: string): FluidRule {
  const name = meshName.replace(/:suite$/, ''); // seconde plage d'un maillage découpé (`cullByRange`) : même sort que la première
  if (KEEP.test(name)) return 'keep';
  if (EVERYWHERE.test(name)) return 'everywhere';
  if (CROWDS.test(name)) return 'crowd';
  if (SECTORS.test(name)) return 'sector';
  if (DETAILS.test(name)) return 'detail';
  return 'keep';
}

interface Item {
  mesh: THREE.Object3D;
  mask: number;
  rule: FluidRule;
  center: THREE.Vector3;
  radius: number;
}

export class FluidDecor {
  private readonly items: Item[] = [];
  private tier: FluidTier = 0;

  constructor(track: THREE.Object3D) {
    const decor = track.getObjectByName('decor');
    if (decor) for (const o of decor.children) this.scan(o, 'keep');
  }

  /** Objets que ce mode peut retirer (tests). */
  get size(): number {
    return this.items.length;
  }

  private scan(o: THREE.Object3D, inherited: FluidRule): void {
    const own = o.name ? fluidRule(o.name) : 'keep';
    const rule = o.name && KEEP.test(o.name) ? 'keep' : own === 'keep' ? inherited : own;
    const mesh = o as THREE.InstancedMesh;
    if (rule !== 'keep' && mesh.geometry && mesh.material) {
      const center = new THREE.Vector3();
      let radius = Infinity;
      if (rule === 'crowd' || rule === 'sector') {
        o.updateWorldMatrix(true, false);
        if (mesh.isInstancedMesh && !mesh.boundingSphere) mesh.computeBoundingSphere();
        if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
        const s = mesh.isInstancedMesh ? mesh.boundingSphere : mesh.geometry.boundingSphere;
        if (s && s.radius > 0) {
          center.copy(s.center).applyMatrix4(o.matrixWorld);
          radius = s.radius + (rule === 'crowd' ? CROWD_SLACK : 0);
        }
      }
      this.items.push({ mesh: o, mask: o.layers.mask, rule, center, radius });
    }
    for (const c of o.children) this.scan(c, rule);
  }

  setTier(tier: FluidTier): void {
    if (tier === this.tier) return;
    this.tier = tier;
    for (const it of this.items) it.mesh.layers.mask = this.gone(it.rule) ? 0 : it.mask;
  }

  private gone(rule: FluidRule): boolean {
    const t = this.tier;
    if (rule === 'everywhere') return t >= 1;
    return t >= 2 && (rule === 'crowd' || rule === 'detail');
  }

  /** À chaque image : secteurs proches d'une des caméras (`b` : écran partagé). */
  update(a: THREE.Vector3, b: THREE.Vector3 | null = null): void {
    if (this.tier === 0) return;
    const far = FLUID_NEAR[this.tier];
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if ((it.rule !== 'crowd' && it.rule !== 'sector') || this.gone(it.rule)) continue;
      const d = far + it.radius;
      const near = it.center.distanceToSquared(a) < d * d || (b !== null && it.center.distanceToSquared(b) < d * d);
      it.mesh.layers.mask = near ? it.mask : 0;
    }
  }
}
