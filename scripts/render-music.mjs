#!/usr/bin/env node
/**
 * Rendu hors-ligne de la bande-son en WAV (docs/audio/) pour écoute par le PO.
 * Chrome headless (Playwright, Chrome installé) + OfflineAudioContext : le VRAI code du jeu
 * (src/audio/Music.ts + synth + partitions) est exécuté, le séquenceur étant cadencé par
 * `OfflineAudioContext.suspend()` toutes les 50 ms (comme une boucle de rendu à 20 FPS).
 *
 * Usage : node scripts/render-music.mjs [secondes=20] [id…]   (`<id>:finalLap` = dernier tour de ce thème)
 *         `menu` = la musique du menu active ; `menu:cafe`, `menu:jardin` = l'une ou l'autre proposition ;
 *         `menu:jardin:harp` = un seul instrument (contrôle du mixage).
 * Dossier de sortie : variable d'environnement OUT_DIR (défaut docs/audio/) ; FINAL_AT : seconde de la bascule (défaut 8).
 * Serveur Vite temporaire sur un port libre (≠ 4173/4180/4182/4183), arrêté à la fin.
 */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as netServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.OUT_DIR ? resolve(process.env.OUT_DIR) : join(ROOT, 'docs', 'audio');
const SECONDS = Number(process.argv[2]) || 20;
const ALL = ['menu', 'campaign', 'lyon', 'hamburg', 'monistrol', 'lille', 'paris', 'rome', 'berlin', 'banquet', 'chambre', 'musee', 'stade', 'saintquentin', 'saintefoy', 'braderie', 'hafenfest', 'conscrits', 'burle', 'concert', 'ecole', 'oldtimer', 'finalLap', 'jingles'];
const WANT = process.argv.slice(3).length ? process.argv.slice(3) : ALL;
const SR = 44100;

function freePort() {
  return new Promise((ok, ko) => {
    const s = netServer();
    s.once('error', ko);
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => ok(p));
    });
  });
}

const PAGE = `<!doctype html><meta charset="utf-8"><title>render</title>
<script type="module">
import { Music } from '/@fs${ROOT}/src/audio/Music.ts';
import { VoiceBudget, volumeToGain } from '/@fs${ROOT}/src/audio/audioMath.ts';
import { MENU_PIECES } from '/@fs${ROOT}/src/audio/score/menu.ts';
import { DESKS } from '/@fs${ROOT}/src/audio/menu/MenuMusic.ts';
import { JINGLES, jingleSeconds } from '/@fs${ROOT}/src/audio/themes.ts';

/** Rend \`seconds\` s ; \`script(music, t)\` est appelé à chaque tick (50 ms). Renvoie du PCM 16 bits stéréo en base64. */
async function render(seconds, script, prepare) {
  const ctx = new OfflineAudioContext(2, Math.ceil(${SR} * seconds), ${SR});
  // Même chaîne de sortie que le jeu : bus musique (70 %) → compresseur → limiteur.
  const lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -2; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
  lim.connect(ctx.destination);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18; comp.knee.value = 8; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
  comp.connect(lim);
  const bus = ctx.createGain();
  bus.gain.value = volumeToGain(0.7);
  bus.connect(comp);
  const budgets = [new VoiceBudget(16), new VoiceBudget(10)];
  let dropped = 0;
  for (const b of budgets) {
    const acq = b.acquire.bind(b);
    b.acquire = (n) => { const ok = acq(n); if (!ok) dropped++; return ok; };
  }
  const music = new Music(ctx, bus, budgets[0], budgets[1]);
  const TICK = 0.05;
  let busy = 0, most = 0, ticks = 0, mostMenu = 0; // voix réservées (notes planifiées comprises)
  for (let t = TICK; t < seconds - TICK; t += TICK) {
    const at = Math.round(t * ${SR}) / ${SR};
    ctx.suspend(at).then(() => { script(music, at); music.update(); busy += budgets[0].active; most = Math.max(most, budgets[0].active); mostMenu = Math.max(mostMenu, music.menu.voices); ticks++; ctx.resume(); });
  }
  if (prepare) await prepare(music);
  script(music, 0);
  music.update();
  const buf = await ctx.startRendering();
  const L = buf.getChannelData(0), R = buf.getChannelData(1);
  const pcm = new Int16Array(L.length * 2);
  let peak = 0;
  for (let i = 0; i < L.length; i++) {
    const l = Math.max(-1, Math.min(1, L[i])), r = Math.max(-1, Math.min(1, R[i]));
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
    pcm[2 * i] = l * 32767; pcm[2 * i + 1] = r * 32767;
  }
  const bytes = new Uint8Array(pcm.buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return { b64: btoa(bin), peak, dropped, menu: music.menu.cost, most: Math.max(most, mostMenu), mean: busy / Math.max(1, ticks) };
}

const GAINS = {};
window.renderTheme = (id, seconds) => {
  const [base, piece, solo] = id.split(':');
  if (base !== 'menu') return render(seconds, (m, t) => { if (t === 0) m.play(id); });
  for (const k in DESKS) { GAINS[k] ??= DESKS[k].gain; DESKS[k].gain = solo && k !== solo ? 0 : GAINS[k]; }
  return render(seconds, () => {}, async (m) => { if (piece) m.menu.piece = MENU_PIECES[piece]; m.play('menu'); await m.menu.ready; });
};
// Dernier tour : 8 s normales puis bascule (saut au refrain, +8 % tempo, +1 demi-ton à la barre suivante).
window.renderFinalLap = (id, seconds, at = 8) => render(seconds, (m, t) => {
  if (t === 0) m.play(id);
  if (Math.abs(t - at) < 0.025) m.setFinalLap(true);
});
// Jingles enchaînés : départ, victoire, arrivée, podium (1 s de silence entre deux).
window.renderJingles = () => {
  const ids = ['start', 'victory', 'finish', 'podium'];
  const at = [];
  let t = 0.2;
  for (const id of ids) { at.push([t, id]); t += jingleSeconds(JINGLES[id]) + 1; }
  return render(t, (m, now) => { for (const [s, id] of at) if (Math.abs(now - s) < 0.025 || (s < 0.05 && now === 0)) m.playJingle(id); });
};
window.ready = true;
</script>`;

function wav(b64) {
  const data = Buffer.from(b64, 'base64');
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(2, 22);
  h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * 4, 28);
  h.writeUInt16LE(4, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

const tmp = mkdtempSync(join(tmpdir(), 'ek-render-'));
writeFileSync(join(tmp, 'index.html'), PAGE);
const port = await freePort();
const server = await createServer({
  root: tmp,
  configFile: false,
  logLevel: 'warn',
  server: { host: '127.0.0.1', port, strictPort: true, fs: { allow: [ROOT, tmp] } },
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--disable-speech-synthesis-api'] });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('[page]', e.message));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.ready === true, null, { timeout: 60_000 });
  mkdirSync(OUT, { recursive: true });
  for (const id of WANT) {
    const t0 = Date.now();
    const r =
      id === 'jingles'
        ? await page.evaluate(() => window.renderJingles())
        : id.endsWith('finalLap')
          ? await page.evaluate(([i, s, a]) => window.renderFinalLap(i, s, a), [id.split(':')[1] ? id.split(':')[0] : 'paris', SECONDS, Number(process.env.FINAL_AT) || 8])
          : await page.evaluate(([i, s]) => window.renderTheme(i, s), [id, SECONDS]);
    const file = join(OUT, `${id === 'finalLap' ? 'paris-dernier-tour' : id.replace(':finalLap', '-dernier-tour').replaceAll(':', '-')}.wav`);
    writeFileSync(file, wav(r.b64));
    console.log(`${file.replace(ROOT + '/', '')}  crête ${(20 * Math.log10(r.peak || 1e-9)).toFixed(1)} dBFS  notes ignorées (polyphonie) : ${r.dropped}  voix : ${r.mean.toFixed(1)} en moyenne, ${r.most} au plus${r.menu.bytes ? `  notes du menu : ${Math.round(r.menu.ms)} ms, ${(r.menu.bytes / 1e6).toFixed(1)} Mo` : ''}  (${Date.now() - t0} ms)`);
  }
} finally {
  await browser?.close();
  await server.close();
  rmSync(tmp, { recursive: true, force: true });
}
