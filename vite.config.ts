import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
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
      const files = [...Object.keys(bundle), ...listPublic('public')].filter((f) => !f.endsWith('.map') && !f.startsWith('.')).sort();
      const version = createHash('sha1').update(files.join('|')).digest('hex').slice(0, 10);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: buildServiceWorker(version, files) });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [serviceWorkerPlugin()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' },
} as any);
