/**
 * Génère le service worker (`dist/sw.js`) au build (plugin de `vite.config.ts`).
 * - Pré-cache de tous les fichiers du build (chemins relatifs au SW → marche dans un sous-dossier, ex. /elysee-kart/).
 * - Navigation / index.html : network-first sans cache HTTP (`cache: 'no-cache'`), repli sur le cache hors ligne.
 * - Autres requêtes même origine : cache-first (les assets Vite sont hachés, donc immuables).
 * - Le nom du cache contient la version du build : un nouveau build purge les anciens caches.
 */
export function buildServiceWorker(version: string, files: readonly string[]): string {
  const rel = files.filter((f) => f !== 'sw.js').map((f) => './' + f.replace(/^\.?\//, ''));
  // index.html est émis par Vite après generateBundle : on l'ajoute explicitement.
  const list = [...new Set(['./', './index.html', ...rel])];
  return `/* Élysée Kart — service worker généré au build (${version}) */
const CACHE = 'elysee-kart-${version}';
const PRECACHE = ${JSON.stringify(list)};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('elysee-kart-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const isPage = req.mode === 'navigate' || req.url.endsWith('/index.html') || req.url.endsWith('/');
  if (isPage) {
    // no-cache : GitHub Pages sert index.html avec max-age=600 ; on revalide pour prendre tout de suite un nouveau déploiement.
    e.respondWith(
      fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')).then((r) => r || caches.match('./'))),
    );
    return;
  }
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
`;
}
