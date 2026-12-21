#!/usr/bin/env node
/**
 * Rendu hors ligne des effets sonores (SFX) en WAV, pour écoute et analyse.
 * Chrome headless (Playwright, Chrome installé) + OfflineAudioContext : le VRAI AudioEngine du jeu est exécuté,
 * cadencé par `OfflineAudioContext.suspend()` toutes les 20 ms (update() comme une boucle de rendu à 50 FPS).
 * Le contexte est enveloppé dans un Proxy qui annonce `state === 'running'` (sinon l'AudioEngine reste muet).
 *
 * Usage :
 *   node docs/audio/render-sfx.mjs [--src <racine contenant audio/ et coins/>] [--out <dossier>] [--demo <fichier.wav>] [--raw] [ids…]
 * Défauts : --src src  --out docs/audio/sfx-apres
 * --raw : remplace compresseur/limiteur par des gains unitaires (mesure du niveau AVANT dynamique, rien n'est écrit).
 * Serveur Vite temporaire sur un port libre (≠ 4173/4180/4182/4183), arrêté à la fin.
 */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as netServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from 'playwright';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  if (i < 0) return def;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const flag = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return false;
  args.splice(i, 1);
  return true;
};
const SRC = resolve(opt('--src', join(ROOT, 'src')));
const OUT = resolve(opt('--out', join(ROOT, 'docs', 'audio', 'sfx-apres')));
const DEMO = opt('--demo', null);
const RAW = flag('--raw');
const WANT = args;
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

const PAGE = `<!doctype html><meta charset="utf-8"><title>render-sfx</title>
<script type="module">
import { AudioEngine } from '/@fs${SRC}/audio/AudioEngine.ts';
import { playCoinSound } from '/@fs${SRC}/coins/coinSound.ts';
const SR = ${SR};
const RAW = ${RAW};
const TICK = 0.02;

/** Proxy : l'AudioEngine voit un contexte « running » ; --raw neutralise compresseurs et limiteurs. */
function wrap(ctx) {
  return new Proxy(ctx, {
    get(t, k) {
      if (k === 'state') return 'running';
      if (RAW && k === 'createDynamicsCompressor') {
        return () => Object.assign(t.createGain(), { threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 1 }, attack: { value: 0 }, release: { value: 0 }, reduction: 0 });
      }
      if (RAW && k === 'createWaveShaper') return () => Object.assign(t.createGain(), { curve: null, oversample: 'none' });
      const v = Reflect.get(t, k, t);
      return typeof v === 'function' ? v.bind(t) : v;
    },
  });
}

const coin = (a, loss) => (typeof a.playCoin === 'function' ? a.playCoin(loss) : playCoinSound(a, loss));
const L = { position: { x: 0, y: 1, z: 0 }, forward: { x: 0, y: 0, z: 1 } };
const P = () => ({ speed: 0, maxSpeed: 30, throttle: 0, drifting: false, driftLevel: 0, airborne: false, boosting: false, onSurface: 'road', roulette: false });
const ev = (type, extra = {}) => ({ type, racerId: 0, ...extra });

/**
 * Scénario : { dur, race (thème de course lancé → moteur actif), music (volume musique, défaut 0),
 *   engine (volume moteur, défaut 0 pour isoler les SFX), voice ('off' | 'babble'),
 *   at: [[t, (a) => …]], state(t, p) : met à jour l'état joueur à chaque tick, bots(t) }.
 */
const S = {};
const once = (fn, dur = 2) => ({ dur, at: [[0.05, fn]] });
S['moteur-acceleration'] = { dur: 9, race: true, engine: 0.35, state(t, p) {
  if (t < 5) { p.throttle = 1; p.speed = 30 * (t / 5); }
  else if (t < 6.2) { p.throttle = 1; p.boosting = true; p.speed = 34; }
  else { p.boosting = false; p.throttle = 0; p.speed = Math.max(0, 30 - (t - 6.2) * 12); }
} };
S['moteur-bots'] = { dur: 6, race: true, engine: 0.35, bots: (t) => [0, 1, 2, 3].map((i) => ({ position: { x: -3 + i * 2, y: 1, z: -40 + (t * 14) + i * 6 }, speed: 26, maxSpeed: 30 })) };
S['drift-niveaux'] = { dur: 6, race: true, state(t, p) {
  p.speed = 24; p.throttle = 1; p.drifting = t > 0.3 && t < 4.6; p.driftLevel = t < 1.3 ? 0 : t < 2.3 ? 1 : t < 3.4 ? 2 : 3;
}, at: [[4.62, (a) => a.onEvent({ type: 'miniturbo', level: 3 })], [4.62, (a) => a.onEvent(ev('boost'))]] };
S['vent-saut'] = { dur: 3.5, race: true, state(t, p) { p.speed = 26; p.throttle = 1; p.airborne = t > 0.2 && t < 2.2; },
  at: [[0.25, (a) => a.onEvent({ type: 'trick' })], [2.22, (a) => a.onEvent({ type: 'landing', level: 1 })]] };
S['surfaces'] = { dur: 6.5, race: true, state(t, p) {
  p.speed = 24; p.throttle = 1; p.onSurface = ['road', 'offroad', 'cobbles', 'dirt', 'water'][Math.min(4, Math.floor(t / 1.3))];
} };
S['miniturbo-1'] = once((a) => a.onEvent({ type: 'miniturbo', level: 1 }), 1.5);
S['miniturbo-2'] = once((a) => a.onEvent({ type: 'miniturbo', level: 2 }), 1.5);
S['miniturbo-3'] = once((a) => a.onEvent({ type: 'miniturbo', level: 3 }), 1.5);
S['boost'] = once((a) => a.onEvent(ev('boost')), 1.6);
S['figure'] = once((a) => a.onEvent({ type: 'trick' }), 1.2);
S['atterrissage'] = once((a) => a.onEvent({ type: 'landing', level: 1 }), 1);
S['atterrissage-leger'] = once((a) => a.onEvent({ type: 'landing', level: 0.2 }), 1);
S['mur'] = once((a) => a.onEvent({ type: 'wallHit', level: 1 }), 1);
S['mur-rafale'] = { dur: 1.6, at: Array.from({ length: 14 }, (_, i) => [0.05 + i * 0.04, (a) => a.onEvent({ type: 'wallHit', level: 1 })]) };
S['feux-depart'] = { dur: 4.5, at: [[0.05, (a) => a.onEvent({ type: 'countdownBeep' })], [1.05, (a) => a.onEvent({ type: 'countdownBeep' })], [2.05, (a) => a.onEvent({ type: 'countdownBeep' })], [3.05, (a) => a.onEvent({ type: 'countdownGo' })]] };
S['menu-deplacement'] = { dur: 1.6, at: Array.from({ length: 6 }, (_, i) => [0.05 + i * 0.12, (a) => a.onEvent({ type: 'menuMove' })]).concat(Array.from({ length: 8 }, (_, i) => [0.9 + i * 0.03, (a) => a.onEvent({ type: 'menuMove' })])) };
S['menu-validation'] = once((a) => a.onEvent({ type: 'menuSelect' }), 1);
S['boite-roulette'] = { dur: 2.6, state(t, p) { p.roulette = t > 0.05 && t < 1.2; }, at: [[1.22, (a) => a.onEvent(ev('itemGet'))]] };
for (const item of ['tract', 'sondageExpress', 'sondageGuide', 'tripleSondage', 'coalition', 'bouclier', 'censure', 'langueDeBois', 'promesse', 'referendum', 'greve', 'remaniement']) {
  S['objet-' + item] = once((a) => a.onEvent(ev('itemUse', { item })), 2.6);
}
S['touche-subi'] = once((a) => a.onEvent(ev('hit', { racerId: 3, targetId: 0 })), 1.6);
S['touche-donne'] = once((a) => a.onEvent(ev('hit', { racerId: 0, targetId: 3 })), 1);
S['bouclier-bloque'] = once((a) => a.onEvent(ev('shieldBlock')), 1.2);
S['signature'] = once((a) => a.onEvent(ev('signature')), 1.5);
S['tour'] = once((a) => a.onEvent(ev('lap', { label: 'TOUR 2/3' })), 1.3);
S['piece'] = once((a) => coin(a, false), 0.8);
S['piece-perte'] = once((a) => coin(a, true), 1);
S['pieces-rafale'] = { dur: 1.5, at: Array.from({ length: 10 }, (_, i) => [0.05 + i * 0.06, (a) => coin(a, false)]) };
S['voix-babillage-musique'] = { dur: 7, music: 0.7, voice: 'babble', theme: 'menu',
  at: [[2.0, (a) => a.voice.sayText('announcer', 'Mesdames et messieurs, le grand prix de l’Élysée va commencer ! Attachez vos ceintures !', { priority: 4, lang: 'fr-FR' })]] };
S['musique-et-effets'] = { dur: 8, music: 0.7, engine: 0.35, race: true, theme: 'paris', state(t, p) { p.throttle = 1; p.speed = Math.min(28, t * 8); },
  at: [[0.1, (a) => a.onEvent({ type: 'countdownGo' })], [2, (a) => a.onEvent(ev('itemUse', { item: 'coalition' }))], [3.5, (a) => a.onEvent(ev('hit', { racerId: 3, targetId: 0 }))], [5, (a) => coin(a, false)], [6, (a) => a.onEvent({ type: 'wallHit', level: 1 })]] };

/** Planche de démonstration (~30 s) : enchaîne les principaux effets dans un ordre « course ». */
function demo() {
  const at = [];
  const T = (t, fn) => at.push([t, fn]);
  for (let i = 0; i < 4; i++) T(0.2 + i * 0.22, (a) => a.onEvent({ type: 'menuMove' }));
  T(1.2, (a) => a.onEvent({ type: 'menuSelect' }));
  T(2.2, (a) => a.onEvent({ type: 'countdownBeep' }));
  T(3.0, (a) => a.onEvent({ type: 'countdownBeep' }));
  T(3.8, (a) => a.onEvent({ type: 'countdownBeep' }));
  T(4.6, (a) => a.onEvent({ type: 'countdownGo' }));
  T(4.65, (a) => a.onEvent(ev('boost')));
  T(9.95, (a) => a.onEvent({ type: 'miniturbo', level: 3 }));
  T(10.0, (a) => a.onEvent(ev('boost')));
  T(11.3, (a) => a.onEvent({ type: 'trick' }));
  T(12.6, (a) => a.onEvent({ type: 'landing', level: 1 }));
  T(14.4, (a) => a.onEvent(ev('itemGet')));
  T(15.0, (a) => a.onEvent(ev('itemUse', { item: 'sondageExpress' })));
  T(15.9, (a) => a.onEvent(ev('hit', { racerId: 0, targetId: 3 })));
  for (let i = 0; i < 5; i++) T(16.8 + i * 0.09, (a) => coin(a, false));
  T(18.0, (a) => a.onEvent(ev('itemUse', { item: 'tract' })));
  T(18.9, (a) => a.onEvent(ev('itemUse', { item: 'coalition' })));
  T(20.0, (a) => a.onEvent(ev('itemUse', { item: 'bouclier' })));
  T(21.0, (a) => a.onEvent(ev('shieldBlock')));
  T(22.0, (a) => a.onEvent(ev('itemUse', { item: 'censure' })));
  T(24.0, (a) => a.onEvent(ev('hit', { racerId: 3, targetId: 0 })));
  T(25.0, (a) => coin(a, true));
  T(25.8, (a) => a.onEvent({ type: 'wallHit', level: 0.8 }));
  T(26.6, (a) => a.onEvent(ev('itemUse', { item: 'greve' })));
  T(28.0, (a) => a.onEvent(ev('lap', { label: 'DERNIER TOUR !' })));
  T(29.0, (a) => a.onEvent(ev('signature')));
  return {
    dur: 31, race: true, engine: 0.35, at,
    state(t, p) {
      // menu / grille : moteur coupé, puis départ, drift (13 → bleu, orange, violet), saut, roulette, ligne droite.
      if (t < 4.6) { p.speed = 0; p.throttle = t > 3.2 ? 1 : 0; return; }
      p.throttle = 1;
      p.speed = Math.min(26, (t - 4.6) * 9);
      p.drifting = t > 6.6 && t < 9.9; p.driftLevel = t < 7.4 ? 0 : t < 8.2 ? 1 : t < 9.1 ? 2 : 3;
      p.boosting = (t > 4.65 && t < 5.6) || (t > 10 && t < 11);
      p.airborne = t > 11.3 && t < 12.6;
      p.roulette = t > 13.4 && t < 14.4;
      p.onSurface = t > 23 && t < 25.5 ? 'cobbles' : 'road';
      if (t > 30) { p.throttle = 0; p.speed = Math.max(0, 26 - (t - 30) * 20); }
    },
  };
}

async function render(sc) {
  const raw = new OfflineAudioContext(2, Math.ceil(SR * sc.dur), SR);
  const ctx = wrap(raw);
  const a = new AudioEngine({ contextFactory: () => ctx, voice: { mode: sc.voice ?? 'off', speech: null, storage: null } });
  a.setMasterVolume(0.8);
  a.setMusicVolume(sc.music ?? 0);
  a.setEngineVolume(sc.engine ?? 0);
  if (sc.race || sc.theme) a.playMusic(sc.theme ?? (sc.race ? 'paris' : 'menu'));
  await a.unlock();
  const g = a.g;
  let dropped = 0;
  for (const b of [g?.sfx?.budget, g?.sfxBus?.budget].filter(Boolean)) {
    const acq = b.acquire.bind(b);
    b.acquire = (n) => { const ok = acq(n); if (!ok) dropped++; return ok; };
  }
  const p = P();
  const bots = [];
  a.setBotEngines(bots);
  const events = [...(sc.at ?? [])].sort((x, y) => x[0] - y[0]);
  let ei = 0;
  const step = (t) => {
    if (sc.state) sc.state(t, p);
    if (sc.bots) { const b = sc.bots(t); bots.length = 0; bots.push(...b); }
    while (ei < events.length && events[ei][0] <= t + 1e-6) events[ei++][1](a);
    a.update(TICK, L, p);
  };
  for (let t = TICK; t < sc.dur - TICK; t += TICK) {
    const at = Math.round((t * SR) / 128) * 128 / SR;
    raw.suspend(at).then(() => { step(at); raw.resume(); });
  }
  step(0);
  const buf = await raw.startRendering();
  const Ld = buf.getChannelData(0), Rd = buf.getChannelData(1);
  const pcm = new Int16Array(Ld.length * 2);
  let peak = 0;
  for (let i = 0; i < Ld.length; i++) {
    peak = Math.max(peak, Math.abs(Ld[i]), Math.abs(Rd[i]));
    const l = Math.max(-1, Math.min(1, Ld[i])), r = Math.max(-1, Math.min(1, Rd[i]));
    pcm[2 * i] = l * 32767; pcm[2 * i + 1] = r * 32767;
  }
  const bytes = new Uint8Array(pcm.buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return { b64: btoa(bin), peak, dropped };
}

/** Thèmes musicaux seuls (non rendus par défaut : ids « musique-<thème> » à demander explicitement). */
function musicOnly(id) {
  const theme = id.slice('musique-'.length);
  return { dur: 16, music: 0.7, theme, race: theme !== 'menu', at: [[0.1, (a) => a.onEvent({ type: 'countdownGo' })], [8, (a) => a.setFinalLap(true)]] };
}
window.ids = () => Object.keys(S);
window.renderId = (id) => render(id === '__demo' ? demo() : id.startsWith('musique-') && !S[id] ? musicOnly(id) : S[id]);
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

const tmp = mkdtempSync(join(tmpdir(), 'ek-sfx-'));
writeFileSync(join(tmp, 'index.html'), PAGE);
const port = await freePort();
const server = await createServer({
  root: tmp,
  configFile: false,
  logLevel: 'warn',
  // pas de HMR ni de surveillance : une modification de src/ pendant le rendu ne recharge pas la page
  server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: { ignored: ['**/*'] }, fs: { strict: false, allow: [ROOT, SRC, tmp] } },
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('[page]', e.message));
  page.on('console', (m) => m.type() === 'error' && console.error('[console]', m.text()));
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.ready === true, null, { timeout: 60_000 });
  const all = await page.evaluate(() => window.ids());
  const ids = DEMO ? ['__demo'] : WANT.length ? WANT : all;
  if (!RAW) mkdirSync(OUT, { recursive: true });
  for (const id of ids) {
    const r = await page.evaluate((i) => window.renderId(i), id);
    const db = (20 * Math.log10(r.peak || 1e-9)).toFixed(1);
    if (RAW) {
      console.log(`${id.padEnd(26)} crête AVANT dynamique ${db} dBFS  voix refusées ${r.dropped}`);
      continue;
    }
    const file = DEMO ? resolve(DEMO) : join(OUT, `${id}.wav`);
    writeFileSync(file, wav(r.b64));
    console.log(`${file.replace(ROOT + '/', '')}  crête ${db} dBFS  voix refusées ${r.dropped}`);
  }
} finally {
  await browser?.close();
  await server.close();
  rmSync(tmp, { recursive: true, force: true });
}
