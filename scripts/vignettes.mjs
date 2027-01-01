#!/usr/bin/env node
/**
 * Vignettes et tracés de l'écran « Choisis ton circuit », pris dans le jeu lui-même.
 * Écrit `src/ui/vignettes/<id>.webp` et `src/ui/trackPaths.ts` (tracés pré-calculés), affiche les mesures de chaque
 * circuit (elles justifient `TrackMeta.level`).
 *
 * Usage : npm run build && npx vite preview --port 4410 &
 *         node scripts/vignettes.mjs [--url http://127.0.0.1:4410] [--only lyon,paris] [--planche fichier.jpg]
 *         --essai "lyon:0.8,20,8;paris:0.7"  une planche de cadrages (u,yaw,h,fov,pitch), sans rien écrire d'autre
 */
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const W = 320;
const H = 200;
const QUALITY = 0.72;
/** Cadrage : u = place sur le tracé (0..1), yaw = degrés vers la droite, h = hauteur (m), fov et pitch en degrés. */
const VIEWS = {
  test: [0.2, 0, 8],
  lyon: [0.98, -14, 9, 60, -3],
  hambourg: [0, -30, 7],
  monistrol: [0.8, 0, 6, 45],
  lille: [0.65, 3, 8, 60, 3],
  paris: [0.38, -15, 7],
  rome: [0.98, -22, 7],
  berlin: [0.977, 0, 6, 55],
  marseille: [0.7, -15, 7],
  bruxelles: [0.7, 0, 7, 50],
  londres: [0.42, -10, 7],
  venise: [0.99, 8, 7, 65, 0],
  repas: [0.6, 8, 9],
  chambre: [0.42, 4, 9],
  caventou: [0, 0, 7],
  stadtpark: [0.45, 0, 7],
  musee: [0.97, 0, 7],
  stade: [0.5, -10, 9],
  saintquentin: [0.6, 20, 8, 72, 6],
  saintefoy: [0.3, -30, 6, 66, 0],
  marches: [0.7, 0, 9],
};

const arg = (n) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const essai = arg('essai');
const shots = essai
  ? essai.split(';').map((s) => [s.split(':')[0], s.split(':')[1].split(',').map(Number)])
  : Object.entries(VIEWS).filter(([id]) => !arg('only') || arg('only').split(',').includes(id));

const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: W * 3, height: H * 3 }, locale: 'fr-FR' })).newPage();
page.on('pageerror', (e) => console.error(e.message));
await page.clock.setFixedTime(new Date('2026-06-10T12:00:00')); // hors des fêtes : pas de décor de saison
await page.goto(`${arg('url') ?? 'http://127.0.0.1:4410'}/?nosw=1`);
await page.waitForFunction(() => window.__game?.stats.fps > 0, null, { timeout: 60_000 });

/** Dans la page : une image sans kart, pièce ni affichage, réduite trois fois pour lisser les bords. */
const shoot = ([[u, yaw = 0, h = 7, fov = 60, pitch = -6], w, hh, q]) => {
  const { game: g, track: t } = window.__game;
  const cam = g.cameraRig.camera.clone();
  cam.fov = fov;
  cam.aspect = w / hh;
  cam.far = Math.max(cam.far, 1500);
  cam.updateProjectionMatrix();
  const hide = [...g.models.map((m) => m.root), g.coinView?.mesh, g.particles.root, g.speedLines.mesh, g.statusIcons.root, g.telegraph.mesh, ...(g.tags ?? []).map((x) => x?.root ?? x?.sprite ?? x?.mesh)].filter(Boolean);
  const was = hide.map((o) => o.visible);
  hide.forEach((o) => (o.visible = false));
  const p = t.centerline.getPointAt(u);
  const d = t.centerline.getPointAt((u + 22 / t.length) % 1).sub(p);
  const a = Math.atan2(d.x, d.z) - (yaw * Math.PI) / 180;
  const b = (pitch * Math.PI) / 180;
  cam.position.set(p.x, p.y + h, p.z);
  const at = cam.position.clone();
  at.x += Math.sin(a) * Math.cos(b) * 40;
  at.y += Math.sin(b) * 40;
  at.z += Math.cos(a) * Math.cos(b) * 40;
  cam.lookAt(at);
  cam.updateMatrixWorld();
  const move = at.clone().sub(g.sun.target.position).setY(0); // les ombres suivent la caméra
  g.sun.target.position.add(move);
  g.sun.position.add(move);
  g.sun.target.updateMatrixWorld();
  g.renderer.shadowMap.needsUpdate = true;
  g.renderer.render(g.scene, cam);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = hh;
  const x = c.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.filter = 'saturate(1.12) contrast(1.04)';
  x.drawImage(g.renderer.domElement, 0, 0, w, hh);
  hide.forEach((o, i) => (o.visible = was[i]));
  return c.toDataURL('image/webp', q);
};

/** Dans la page : tracé simplifié (carré de 100, nord en haut) et mesures. */
const measure = () => {
  const t = window.__game.track;
  const c = t.centerline;
  const n = Math.round(t.length / 2);
  const pts = Array.from({ length: 73 }, (_, i) => c.getPointAt((i % 72) / 72));
  const xs = pts.map((p) => p.x);
  const zs = pts.map((p) => p.z);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const k = 88 / Math.max(x1 - x0, z1 - z0);
  const path = pts.slice(0, 72).flatMap((p) => [Math.round(50 + (p.x - (x0 + x1) / 2) * k), Math.round(50 + (p.z - (z0 + z1) / 2) * k)]);
  const tan = Array.from({ length: n }, (_, i) => c.getTangentAt(i / n));
  const half = (i) => (t.halfWidthAt ? t.halfWidthAt(i / n) : t.roadHalfWidth);
  let tight = 0;
  let inside = false;
  let hole = 0;
  let turn = 0;
  let min = Infinity;
  for (let i = 0; i < n; i++) {
    const [a, b] = [tan[i], tan[(i + 5) % n]];
    const radius = 10 / Math.max(1e-4, Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z)));
    turn += 2 / radius;
    if (radius < 18 && !inside) tight++;
    inside = radius < 18 || (inside && radius <= 26);
    min = Math.min(min, half(i));
    const p = c.getPointAt(i / n);
    const l = Math.hypot(a.x, a.z);
    for (const s of [-1, 1]) if (!t.sampleGround(p.x - (s * a.z * (half(i) + 1.5)) / l, p.z + (s * a.x * (half(i) + 1.5)) / l)) hole++;
  }
  return { path, longueur: Math.round(t.length), largeur: +(2 * t.roadHalfWidth).toFixed(1), mini: +(2 * min).toFixed(1), serres: tight, virages: `${Math.round((57.3 * turn * 1000) / t.length)} °/km`, vide: `${Math.round((50 * hole) / n)} %` };
};

const images = [];
const paths = {};
let loaded = '';
let bytes = 0;
for (const [id, view] of shots) {
  if (loaded !== id) {
    await page.evaluate((trackId) => window.__game.startRace({ trackId, characterId: 'macron', skipCountdown: true, laps: 3 }), id);
    await page.waitForTimeout(1500); // décors animés en place, programmes compilés
    loaded = id;
  }
  const url = await page.evaluate(shoot, [view, W, H, QUALITY]);
  images.push([`${id} ${essai ? view.join(' ') : ''}`, url]);
  if (essai) continue;
  const buf = Buffer.from(url.split(',')[1], 'base64');
  bytes += buf.length;
  writeFileSync(file(`src/ui/vignettes/${id}.webp`), buf);
  const { path, ...m } = await page.evaluate(measure);
  paths[id] = path;
  console.log(id.padEnd(13), `${(buf.length / 1024).toFixed(1)} Ko`, JSON.stringify(m));
}
if (!essai && !arg('only')) {
  const lines = Object.entries(paths).map(([id, p]) => `  ${id}: [${p.join(', ')}],`);
  writeFileSync(
    file('src/ui/trackPaths.ts'),
    `/** Tracés des circuits pour le menu : x, y alternés dans un carré de 100, départ en premier. Écrit par \`scripts/vignettes.mjs\`. */\nexport const TRACK_PATHS: Readonly<Record<string, readonly number[]>> = {\n${lines.join('\n')}\n};\n`,
  );
}
if (!essai) console.log(`total ${(bytes / 1024).toFixed(0)} Ko`);
const planche = arg('planche');
if (planche) {
  const cols = 5;
  await page.setViewportSize({ width: cols * W, height: Math.ceil(images.length / cols) * (H + 18) });
  await page.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${W}px);font:14px/18px sans-serif;background:#fff">${images.map(([n, u]) => `<div>${n}<br><img src="${u}" style="display:block"></div>`).join('')}`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: planche, type: 'jpeg', quality: 80 });
}
await browser.close();
