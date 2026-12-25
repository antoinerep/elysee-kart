import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildServiceWorker } from './src/mobile/swTemplate.ts';

/** Liste récursive des fichiers de `public/` (copiés tels quels dans dist/). */
function listPublic(dir: string, root = dir): string[] {
  let out: string[] = [];
  try {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) out = out.concat(listPublic(p, root));
      else out.push(relative(root, p).split('\\').join('/'));
    }
  } catch {
    /* pas de public/ */
  }
  return out;
}

/** Émet `sw.js` (PWA) avec la liste des fichiers du build et une version = hash de cette liste. */
function serviceWorkerPlugin(): Plugin {
  return {
    name: 'elysee-kart-sw',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const files = [...Object.keys(bundle), ...listPublic('public')].filter((f) => !f.endsWith('.map') && !f.startsWith('.') && f !== 'share.jpg' /* aperçu des liens : inutile hors ligne */).sort();
      const version = createHash('sha1').update(files.join('|')).digest('hex').slice(0, 10);
      const entry = Object.values(bundle).find((c) => c.type === 'chunk' && c.isEntry && c.name === 'main')?.fileName;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: buildServiceWorker(version, files, entry) });
    },
  };
}

/**
 * Le jeu est importé dynamiquement après le choix de la langue (`src/boot.ts`) : on le précharge depuis le HTML pour
 * ne pas ajouter un aller-retour réseau.
 */
function preloadGamePlugin(): Plugin {
  const entries: Record<string, string> = { 'index.html': 'src/main.ts', 'feedback.html': 'src/feedback/page.ts' };
  return {
    name: 'elysee-kart-preload',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const entry = entries[ctx.path.replace(/^\//, '')];
        const chunks = Object.values(ctx.bundle ?? {}).filter((c) => c.type === 'chunk');
        const main = chunks.find((c) => entry && c.facadeModuleId?.endsWith(entry));
        if (!main) return [];
        const files = new Set([main.fileName, ...main.imports]);
        const css = (main as { viteMetadata?: { importedCss?: Set<string> } }).viteMetadata?.importedCss ?? [];
        return [
          ...[...css].map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'style', crossorigin: true, href: `./${f}` }, injectTo: 'head' as const })),
          ...[...files].map((f) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `./${f}` }, injectTo: 'head' as const })),
        ];
      },
    },
  };
}

/** Version jointe aux retours des joueurs (src/feedback) : `package.json` + commit court (CI ou git local). */
function gameVersion(): string {
  let v = '0.0.0';
  try {
    v = (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version;
  } catch {
    /* package.json illisible */
  }
  let sha = (process.env.GITHUB_SHA ?? '').slice(0, 7);
  if (!sha)
    try {
      sha = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    } catch {
      /* pas de git */
    }
  return sha ? `${v}+${sha}` : v;
}

export default defineConfig({
  base: './',
  plugins: [serviceWorkerPlugin(), preloadGamePlugin()],
  define: { __EK_VERSION__: JSON.stringify(gameVersion()) },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    // Deux pages : le jeu et la page publique des retours des joueurs (docs/FEEDBACK.md).
    rolldownOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        feedback: fileURLToPath(new URL('./feedback.html', import.meta.url)),
      },
      output: {
        codeSplitting: {
          groups: [
            // three.js seul : son fichier garde le même nom, donc reste en cache, d'une publication à l'autre.
            { name: 'three', test: /node_modules[\\/]three[\\/]/, priority: 3 },
            // Ce que les villes partagent avec le jeu : elles ne dépendent pas du fichier principal, qui change à chaque publication.
            { name: 'circuit', test: /src[\\/](track[\\/](?!registry|testTrack)\w+|track[\\/]variants[\\/]\w+|physics[\\/]tuning|core[\\/](chunks|steps))\.ts$/, priority: 2 },
            // Décors communs à plusieurs villes : un seul fichier au lieu d'une dizaine de petits.
            { name: 'decors', test: /src[\\/]track[\\/]/, minShareCount: 3, priority: 1 },
          ],
        },
      },
    },
  },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node', testTimeout: 60_000 /* courses complètes simulées : la machine de publication est lente */ },
} as any);
