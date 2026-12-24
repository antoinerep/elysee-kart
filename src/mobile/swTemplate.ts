/**
 * Génère le service worker (`dist/sw.js`) au build (plugin de `vite.config.ts`).
 * - Enregistré après l'écran titre (`mobile/index.ts`) : il met alors tout le jeu en cache, deux fichiers à la fois,
 *   sans rien télécharger deux fois (cache du navigateur, fichiers inchangés de la version précédente).
 * - Un cache par version, rempli seulement par les fichiers de cette version : jamais de mélange. L'installation échoue
 *   (et sera retentée) si une publication en cours sert déjà une autre page.
 * - Navigation : réseau d'abord, sans cache HTTP ; hors ligne, la page de SA version.
 * - Autres requêtes même origine : cache d'abord. Le cache de la version précédente est gardé, pour qu'un onglet encore
 *   ouvert sur elle trouve ses fichiers.
 * Chemins relatifs au SW → marche dans un sous-dossier (/elysee-kart/).
 */
export function buildServiceWorker(version: string, files: readonly string[], entry = ''): string {
  const rel = files.filter((f) => f !== 'sw.js').map((f) => './' + f.replace(/^\.?\//, ''));
  // index.html est émis par Vite après generateBundle : on l'ajoute explicitement.
  const list = [...new Set(['./', './index.html', ...rel])];
  return `/* Élysée Kart — service worker généré au build (${version}) */
const PREFIX = 'elysee-kart-';
const CACHE = PREFIX + '${version}';
const ENTRY = ${JSON.stringify(entry)};
const PRECACHE = ${JSON.stringify(list)};
const OWN = new Set(PRECACHE.map((f) => new URL(f, self.location.href).href));
// Certains serveurs répondent « Vary: Origin » : le fichier est pourtant le même pour la page et pour le SW.
const ANY = { ignoreVary: true };
async function store(cache, file) {
  const url = new URL(file, self.location.href).href;
  const hashed = file.startsWith('./assets/');
  let res = hashed ? await caches.match(url, ANY) : undefined;
  if (!res) res = await fetch(url, hashed ? undefined : { cache: 'no-cache' });
  if (!res.ok) throw new Error(file + ' : ' + res.status);
  if (ENTRY && (file === './' || file === './index.html') && !(await res.clone().text()).includes(ENTRY)) throw new Error('autre version en ligne');
  await cache.put(url, res);
}
async function precache() {
  const cache = await caches.open(CACHE);
  const todo = PRECACHE.slice();
  const worker = async () => {
    for (let f = todo.shift(); f; f = todo.shift()) await store(cache, f);
  };
  await Promise.all([worker(), worker()]);
}
self.addEventListener('install', (e) => {
  e.waitUntil(precache().then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).slice(0, -1))
      .then((old) => Promise.all(old.map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
const own = (req, opts) => caches.open(CACHE).then((c) => c.match(req, { ...ANY, ...opts }));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const isPage = req.mode === 'navigate' || req.url.endsWith('/index.html') || req.url.endsWith('/');
  if (isPage) {
    // no-cache : GitHub Pages sert index.html avec max-age=600 ; on revalide pour prendre tout de suite un nouveau déploiement.
    e.respondWith(
      fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
        .catch(() => own(req, { ignoreSearch: true }).then((r) => r || own('./index.html')).then((r) => r || Response.error())),
    );
    return;
  }
  e.respondWith(
    own(req).then((r) => r || caches.match(req, ANY)).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && OWN.has(req.url)) {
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
