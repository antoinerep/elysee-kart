/**
 * Tests unitaires : la configuration de `vite.config.ts`, plus un découpage en lots équilibrés pour la publication.
 *
 * `vitest run --shard=i/n` répartit d'ordinaire les fichiers au hasard de leur nom : un lot peut durer le double d'un
 * autre, et la publication attend le plus lent. Ici chaque fichier, du plus long au plus court, rejoint le lot le moins
 * chargé. Chaque fichier va dans un lot et un seul, qu'il figure ou non dans la liste ci-dessous.
 */
import { defineConfig, mergeConfig } from 'vitest/config';
import { BaseSequencer, type TestSpecification } from 'vitest/node';
import viteConfig from './vite.config';

/** Durées relatives (s) des seuls fichiers longs, mesurées sur un Mac à 2 fils (décembre 2026). À revoir si un lot traîne. */
const WEIGHTS: Readonly<Record<string, number>> = {
  'ai-marches': 72,
  'conjugaison-piste': 72,
  'signatures-net': 60,
  'track-marches': 60,
  'bots-pack': 59,
  'ai-bench': 58,
  'coup': 52,
  'track-bateaux': 40,
  'track-memory': 36,
  'track-variants': 35,
  'ai-bench-courses': 34,
  'ai-glide': 29,
  'cadeaux': 26,
  'ai-shortcuts': 25,
  'teams-allies': 23,
  'douze-karts': 22,
  'poids-circuits': 20,
  'ai-stuck': 17,
  'net-relay': 15,
  'valise-net': 15,
  'news-tracks': 14,
  'track-londres-couronnement': 14,
  'track-stadtpark': 14,
  'track-venise-carnaval': 14,
  'valise': 14,
  'revolution': 13,
  'track-chambre-noel': 13,
  'track-shortcut-turbos': 13,
  'fluid-decor': 12,
  'track-repas-dessert': 12,
  'coup-net': 11,
  'revolution-net': 11,
  'track-chambre': 10,
  'track-villes-legeres': 10,
  'track-lille-braderie': 9,
  'minimap': 8,
  'net-reports': 8,
  'conjugaison': 7,
  'track-bank': 7,
  'track-caventou': 7,
  'track-monistrol-conscrits': 7,
  'cadeaux-net': 6,
  'coins': 6,
  'net-fluidite': 6,
};
/** Poids d'un fichier absent de la liste (chargement compris). */
const DEFAULT_WEIGHT = 3;

const weight = (f: TestSpecification): number => WEIGHTS[f.moduleId.slice(f.moduleId.lastIndexOf('/') + 1).replace('.test.ts', '')] ?? DEFAULT_WEIGHT;
/** Les plus longs d'abord ; à poids égal, l'ordre des noms (le même sur toutes les machines). */
const heaviestFirst = (files: TestSpecification[]): TestSpecification[] => [...files].sort((a, b) => weight(b) - weight(a) || (a.moduleId < b.moduleId ? -1 : 1));

class BalancedSequencer extends BaseSequencer {
  override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { index, count } = this.ctx.config.shard!;
    const lots = Array.from({ length: count }, () => ({ load: 0, files: [] as TestSpecification[] }));
    for (const f of heaviestFirst(files)) {
      const lot = lots.reduce((a, b) => (b.load < a.load ? b : a));
      lot.files.push(f);
      lot.load += weight(f);
    }
    return lots[index - 1].files;
  }

  override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    return heaviestFirst(files);
  }
}

export default mergeConfig(viteConfig, defineConfig({ test: { sequence: { sequencer: BalancedSequencer } } }));
