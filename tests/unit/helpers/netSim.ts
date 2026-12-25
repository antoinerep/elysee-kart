/**
 * Banc de fluidité en ligne : un vrai `HostRaceDriver` et un vrai `ClientRaceDriver` reliés par un réseau simulé, en
 * temps virtuel (aucune dépendance à la charge de la machine). Chaque poste a sa cadence d'images, ses images longues et
 * son horloge ; la boucle est celle de `Game.runFrame`. On mesure ce que l'invité VOIT : la position interpolée à chaque image.
 */
import { Scene } from 'three';
import { RaceManager } from '../../../src/core/RaceManager';
import type { KartInput, TrackData } from '../../../src/core/types';
import { createBotBrain } from '../../../src/ai/BotDriver';
import { createItemSystem } from '../../../src/items/ItemSystem';
import { ClientRaceDriver, HostRaceDriver, type NetLink } from '../../../src/net/NetRace';
import { neutralInput } from '../../../src/net/protocol';
import { COUNTDOWN_LIGHTS, COUNTDOWN_STEP, FIXED_DT, KART_COLLISION_RADIUS, NET_CATCHUP_MAX } from '../../../src/physics/tuning';

export interface NetProfile {
  name: string;
  /** Latence aller (ms) : minimum, puis part aléatoire (le plus souvent courte, parfois toute la plage). */
  base: number;
  jitter: number;
  loss?: number;
  /** Radio bloquée : toutes les `every` s environ, tout est retenu `min..max` ms puis livré d'un coup. */
  stall?: { every: number; min: number; max: number };
  /** Relais : un envoi regroupé toutes les `gap` ms. */
  relayGap?: number;
  hostFps?: number;
  guestFps?: number;
  /** Images longues : toutes les `every` s, une image de `ms`. */
  hostHitch?: { every: number; ms: number };
  guestHitch?: { every: number; ms: number };
  /** Dérive de l'horloge de l'invité (1e-4 = 100 ppm). */
  drift?: number;
}

export interface NetReport {
  /** Par minute de course : images où le kart du joueur (ou un autre kart proche) change de pas de plus de 5 cm. */
  jerks: number;
  maxJerk: number;
  /** Référence : la même mesure, chez l'hôte, sur ce même kart (chocs, murs et bosses : ce qui est normal). */
  refJerks: number;
  otherJerks: number;
  otherMaxJerk: number;
  /** Par minute : chemin parcouru par les corrections (m), corrections entamées, sauts. */
  pulled: number;
  corrections: number;
  snaps: number;
  /** Par minute : temps (ms) où un autre kart proche, censé rouler, ne bouge plus. */
  frozen: number;
  /** Par minute : temps (ms) où le kart du joueur en traverse visiblement un autre. */
  overlap: number;
  /** Écart d'instantané (m) : 95e centile. */
  err95: number;
  /** Chez l'hôte : retard moyen des entrées (ticks en attente) ; ticks simulés sans entrée, par minute. */
  queue: number;
  empty: number;
  delay: number;
}

export function rng(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

interface Station {
  acc: number;
  last: number;
  next: number;
  hitchAt: number;
}

export interface SimOptions {
  track: () => TrackData;
  seed: number;
  /** Durée de course mesurée (s). */
  seconds: number;
  bots?: number;
  items?: boolean;
  /** Le chemin change en course (relais ↔ direct) après `at` s de mesure. */
  change?: { at: number; to: NetProfile };
  /** Liaison coupée après `at` s de mesure, pendant `ms` : tout est perdu (`lost`) ou livré d'un coup au retour, dans un sens ou les deux. */
  outage?: { at: number; ms: number; way: 'both' | 'toHost' | 'toGuest'; lost: boolean };
  /** Appelé à chaque image de l'invité. */
  onFrame?: (sim: { t: number; host: RaceManager; client: RaceManager; hd: HostRaceDriver; cd: ClientRaceDriver }) => void;
}

const JERK = 0.05;
const NEAR = 45;
const CHARS = ['philippe', 'bardella'];
/** Adversaires fixes selon la graine : le tirage du jeu change à chaque pilote ajouté, et la mesure avec lui. */
const BOTS: Readonly<Record<number, string[]>> = {
  1: ['hue', 'joly', 'dupontaignan', 'glucksmann', 'merkel', 'melenchon'],
  2: ['sarkozy', 'merz', 'riner', 'poutou', 'lassalle', 'lepen'],
  // Graines qui faisaient sauter le kart de l'invité (chocs en peloton).
  5: ['melenchon', 'joly', 'lisnard', 'attal', 'arthaud', 'glucksmann'],
  7: ['taubira', 'pecresse', 'degaulle', 'hollande', 'tondelier', 'merz'],
  17: ['arthaud', 'durif', 'bayrou', 'pecresse', 'giscard', 'sarkozy'],
  24: ['macron', 'chirac', 'glucksmann', 'pecresse', 'riner', 'roussel'],
  38: ['attal', 'coluche', 'poutou', 'lepen', 'cope', 'melenchon'],
};

export function simulate(start: NetProfile, o: SimOptions): NetReport {
  let p = start;
  const rand = rng(o.seed);
  const bots = o.bots ?? 6;
  const deps = o.items ? { createBotBrain, createItemSystem: (ctx: Parameters<typeof createItemSystem>[0]) => createItemSystem(ctx, { seed: o.seed }) } : { createBotBrain };
  const make = (a: string, b: string): RaceManager => new RaceManager(new Scene(), o.track(), { playerCharacterId: a, coPlayerCharacterIds: [b], difficulty: '150cc', bots, opponentIds: BOTS[o.seed], seed: o.seed, laps: 9 }, deps);
  const host = make(CHARS[0], CHARS[1]);
  const client = make(CHARS[1], CHARS[0]);

  let t = 0;
  const drift = 1 + (p.drift ?? 0);
  const guestNow = (): number => t * drift;
  type Packet = { at: number; seq: number; run: () => void };
  const wire: Packet[] = [];
  let seq = 0;
  let stallFrom = Infinity;
  let stallTo = 0;
  const nextStall = (from: number): void => {
    if (!p.stall) return;
    stallFrom = from + p.stall.every * 1000 * (0.6 + rand() * 0.8);
    stallTo = stallFrom + p.stall.min + rand() * (p.stall.max - p.stall.min);
  };
  nextStall(1000);
  const START = 300;
  const begin = START + (COUNTDOWN_LIGHTS * COUNTDOWN_STEP + 1) * 1000;
  const relAt = [0, 0];
  const travel = (sentAt: number): number => {
    // Gigue Wi-Fi : presque toujours courte, avec une longue traîne.
    const r = rand();
    let at = sentAt + p.base + p.jitter * (r < 0.8 ? (r * 0.25) / 0.8 : 0.25 + ((r - 0.8) / 0.2) * 0.75);
    if (at >= stallFrom && at < stallTo) at = stallTo + rand() * 2;
    return at;
  };
  /** Fin de la coupure en cours dans ce sens (0 = hôte, 1 = invité) ; 0 = liaison intacte. */
  const cutUntil = (way: 0 | 1): number => {
    const c = o.outage;
    if (!c || c.way === (way === 0 ? 'toGuest' : 'toHost')) return 0;
    const from = begin + c.at * 1000;
    return t >= from && t < from + c.ms ? from + c.ms : 0;
  };
  const post = (way: 0 | 1, sentAt: number, run: () => void): void => {
    if (rand() < (p.loss ?? 0)) return;
    const cut = cutUntil(way);
    if (cut > 0 && o.outage!.lost) return;
    wire.push({ at: Math.max(travel(sentAt), cut), seq: seq++, run });
  };
  const postRel = (way: 0 | 1, run: () => void): void => {
    let at = travel(t);
    if (rand() < (p.loss ?? 0)) at += 60 + 2 * p.base;
    relAt[way] = at = Math.max(at, relAt[way], cutUntil(way === 1 ? 1 : 0));
    wire.push({ at, seq: seq++, run });
  };
  // Relais : envois regroupés (toutes les entrées ; le dernier instantané).
  let inBatch: ArrayBuffer[] = [];
  let outLast: ArrayBuffer | null = null;
  const flushAt = [0, 0];
  const relayFlush = (): void => {
    const gap = p.relayGap ?? 0;
    if (!gap) return;
    if (inBatch.length && t >= flushAt[0]) {
      flushAt[0] = t + gap;
      const b = inBatch;
      inBatch = [];
      post(0, t, () => b.forEach((x) => hd.onInput('B', x)));
    }
    if (outLast && t >= flushAt[1]) {
      flushAt[1] = t + gap;
      const b = outLast;
      outLast = null;
      post(1, t, () => cd.onSnapshot(b));
    }
  };
  const rtt = (): number => 2 * (p.base + p.jitter * 0.2);
  const hostLink: NetLink = {
    sendFast: (_peer, buf, len) => {
      const b = buf.slice(0, len);
      if (p.relayGap) outLast = b;
      else post(1, t, () => cd.onSnapshot(b));
    },
    sendJson: (_peer, m) => {
      const s = JSON.stringify(m);
      postRel(1, () => cd.onJson(JSON.parse(s)));
    },
    rtt,
    rttOf: () => (p.relayGap ? 0 : rtt()),
    relayGap: () => p.relayGap ?? 0,
    now: () => t,
  };
  const guestLink: NetLink = {
    sendFast: (_peer, buf, len) => {
      const b = buf.slice(0, len);
      if (p.relayGap) inBatch.push(b);
      else post(0, t, () => hd.onInput('B', b));
    },
    sendJson: () => {},
    rtt,
    relayGap: () => p.relayGap ?? 0,
    now: guestNow,
  };
  const hd: HostRaceDriver = new HostRaceDriver(host, [{ peerId: null, name: 'H' }, { peerId: 'B', name: 'B' }], hostLink, START, createBotBrain);
  const cd: ClientRaceDriver = new ClientRaceDriver(client, 1, guestLink, START * drift + 3 * (rand() - 0.5));
  cd.applyPoses(host.karts.map((k) => [k.position.x, k.position.y, k.position.z, k.yaw]));

  const brainH = createBotBrain({ difficulty: '150cc', lineOffset: -1, seed: o.seed + 1, skill: 0.8 });
  const brainC = createBotBrain({ difficulty: '150cc', lineOffset: 1, seed: o.seed + 2, skill: 0.8 });
  const inH = neutralInput();
  const inC = neutralInput();
  const think = (brain: ReturnType<typeof createBotBrain>, race: RaceManager, out: KartInput): KartInput => {
    brain.update(FIXED_DT, race.racers[0], race.ctx);
    Object.assign(out, race.racers[0].input);
    // Comme sur le fil : un volant de clavier ou de manette quantifié.
    return out;
  };

  const H: Station = { acc: 0, last: 0, next: 0, hitchAt: p.hostHitch ? p.hostHitch.every * 1000 : Infinity };
  const G: Station = { acc: 0, last: 0, next: 5, hitchAt: p.guestHitch ? p.guestHitch.every * 1000 : Infinity };
  /** Avance un poste d'une image (Game.runFrame). */
  const frame = (s: Station, drv: HostRaceDriver | ClientRaceDriver, race: RaceManager, page: number, now: number, fps: number, hitch: { every: number; ms: number } | undefined, rate: () => number, step: () => void): void => {
    const raw = (now - s.last) / 1000;
    s.last = now;
    s.acc += Math.min(raw, NET_CATCHUP_MAX) * rate();
    // Obstacles de la ville : à l'heure de la course, ou (avant) sur l'horloge de la page.
    if ('moveTrack' in drv) drv.moveTrack();
    else (race as RaceManager).track.update?.(raw, page + now / 1000);
    while (s.acc >= FIXED_DT) {
      step();
      s.acc -= FIXED_DT;
    }
    s.next += 1000 / fps;
    if (hitch && t >= s.hitchAt) {
      s.hitchAt += hitch.every * 1000;
      s.next += hitch.ms;
    }
  };

  const n = client.karts.length;
  const shown = new Float64Array(n * 3);
  const step0 = new Float64Array(n * 3);
  const seen = new Uint8Array(n);
  const rep: NetReport = { jerks: 0, maxJerk: 0, refJerks: 0, otherJerks: 0, otherMaxJerk: 0, pulled: 0, corrections: 0, snaps: 0, frozen: 0, overlap: 0, err95: 0, queue: 0, empty: 0, delay: 0 };
  const errs: number[] = [];
  const end = begin + o.seconds * 1000;
  const rec = cd.reconcilers[0] as unknown as { pending: { x: number; y: number; z: number }; correcting: boolean; snaps: number };
  let correcting = false;
  let last = { x: 0, z: 0 };
  let snapsAt = -1;
  let prevDt = 0;
  let frames = 0;
  let ticks = 0;
  let lastAck = 0;
  let queue = 0;
  const cum = cd.reconcilers[0] as unknown as { cx: number; cz: number };
  const remote = (hd as unknown as { remotes: { queue: unknown[]; ack: number }[] }).remotes[0];
  const ref = { x: 0, z: 0, sx: 0, sz: 0, n: 0, last: 0 };
  /** Le kart de l'invité tel que l'hôte le voit, ramené à la cadence de l'invité. */
  const measureHost = (): void => {
    const k = host.karts[1];
    const dt = 1000 / (p.guestFps ?? 60);
    if (t - ref.last < dt * 0.9) return;
    const a = Math.min(1, H.acc / FIXED_DT);
    const x = k.prevPosition.x + (k.position.x - k.prevPosition.x) * a;
    const z = k.prevPosition.z + (k.position.z - k.prevPosition.z) * a;
    if (ref.n > 1 && k.respawnTime <= 0 && t - ref.last < dt * 1.5 && Math.hypot(x - ref.x - ref.sx, z - ref.z - ref.sz) > JERK) rep.refJerks++;
    ref.sx = x - ref.x;
    ref.sz = z - ref.z;
    ref.x = x;
    ref.z = z;
    ref.last = t;
    ref.n++;
  };
  const measure = (dt: number): void => {
    const alpha = Math.min(1, G.acc / FIXED_DT);
    const ok = prevDt > 0 && Math.abs(dt - prevDt) < 0.004;
    const me = client.karts[0];
    for (let i = 0; i < n; i++) {
      const k = client.karts[i];
      const j = i * 3;
      const x = k.prevPosition.x + (k.position.x - k.prevPosition.x) * alpha;
      const y = k.prevPosition.y + (k.position.y - k.prevPosition.y) * alpha;
      const z = k.prevPosition.z + (k.position.z - k.prevPosition.z) * alpha;
      const sx = x - shown[j];
      const sy = y - shown[j + 1];
      const sz = z - shown[j + 2];
      if (seen[i] === 2 && ok && k.respawnTime <= 0) {
        const d = Math.hypot(sx - step0[j], sz - step0[j + 2]);
        if (i === 0) {
          if (d > JERK) rep.jerks++;
          rep.maxJerk = Math.max(rep.maxJerk, d);
        } else if (Math.hypot(k.position.x - me.position.x, k.position.z - me.position.z) < 1.3 * KART_COLLISION_RADIUS && !k.untouchable && !me.untouchable && Math.abs(k.position.y - me.position.y) < 1) {
          rep.overlap += dt * 1000;
        } else if (Math.hypot(k.position.x - me.position.x, k.position.z - me.position.z) < NEAR) {
          if (d > JERK) rep.otherJerks++;
          rep.otherMaxJerk = Math.max(rep.otherMaxJerk, d);
          const v = Math.hypot(k.velocity.x, k.velocity.z);
          if (v > 8 && Math.hypot(sx, sz) < v * dt * 0.2) rep.frozen += dt * 1000;
        }
      }
      if (seen[i] < 2) seen[i]++;
      shown[j] = x;
      shown[j + 1] = y;
      shown[j + 2] = z;
      step0[j] = sx;
      step0[j + 1] = sy;
      step0[j + 2] = sz;
    }
    prevDt = dt;
    frames++;
    if (snapsAt < 0) snapsAt = rec.snaps;
    else rep.pulled += Math.hypot(cum.cx - last.x, cum.cz - last.z);
    last = { x: cum.cx, z: cum.cz };
    if (rec.correcting && !correcting) rep.corrections++;
    correcting = rec.correcting;
    rep.delay += cd.debug.interpDelay ?? 0;
    errs.push(cd.debug.reconcileError);
  };

  while (t < end) {
    let at = Math.min(H.next, G.next);
    let first = -1;
    for (let i = 0; i < wire.length; i++) if (wire[i].at < at || (first >= 0 && wire[i].at === at && wire[i].seq < wire[first].seq)) (first = i), (at = wire[i].at);
    t = at;
    if (stallTo > 0 && t > stallTo) nextStall(t);
    if (first >= 0) {
      const [pk] = wire.splice(first, 1);
      pk.run();
      continue;
    }
    if (H.next <= G.next) {
      frame(H, hd, host, 47, t, p.hostFps ?? 60, p.hostHitch, () => 1, () => {
        hd.step(FIXED_DT, think(brainH, host, inH));
      });
      host.drainEvents((e) => hd.onRaceEvent(e));
      hd.frame();
      if (t >= begin) {
        measureHost();
        ticks++;
        queue += remote.queue.length;
        lastAck = remote.ack;
      }
    } else {
      const before = G.last;
      const now = guestNow();
      frame(G, cd, client, 21, now, p.guestFps ?? 60, p.guestHitch, () => (cd as { rate?: number }).rate ?? 1, () => {
        cd.step(FIXED_DT, think(brainC, client, inC));
      });
      client.drainEvents(() => {});
      cd.frame();
      if (t >= begin) measure((now - before) / 1000);
      o.onFrame?.({ t, host, client, hd, cd });
    }
    if (o.change && p === start && t > begin + o.change.at * 1000) p = o.change.to;
    relayFlush();
  }
  void lastAck;
  const perMin = 60 / o.seconds;
  rep.snaps = rec.snaps - snapsAt;
  errs.sort((a, b) => a - b);
  rep.err95 = errs[Math.floor(errs.length * 0.95)] ?? 0;
  rep.queue = queue / Math.max(1, ticks);
  rep.empty = ((hd.debug as { inputsMissing?: number }).inputsMissing ?? 0) * perMin;
  rep.delay = (rep.delay / Math.max(1, frames)) * 1000;
  for (const k of ['jerks', 'refJerks', 'otherJerks', 'pulled', 'corrections', 'snaps', 'frozen', 'overlap'] as const) rep[k] *= perMin;
  return rep;
}

/** Profils de la plainte : deux ordinateurs sur le même Wi-Fi, du meilleur au pire, et le relais. */
export const PROFILES: readonly NetProfile[] = [
  { name: 'parfait (0 ms)', base: 0.5, jitter: 0 },
  { name: 'Wi-Fi propre', base: 2, jitter: 2 },
  { name: 'Wi-Fi ordinaire', base: 4, jitter: 36, loss: 0.01 },
  { name: 'Wi-Fi à rafales', base: 4, jitter: 20, loss: 0.01, stall: { every: 4, min: 100, max: 250 } },
  { name: 'relais', base: 75, jitter: 125, loss: 0.01, relayGap: 90 },
  { name: 'hôte 60 / invité 120', base: 3, jitter: 10, guestFps: 120 },
  { name: 'hôte 120 / invité 45', base: 3, jitter: 10, hostFps: 120, guestFps: 45 },
  { name: 'dérive 200 ppm', base: 3, jitter: 5, drift: 2e-4 },
  { name: 'hôte : image de 120 ms / 5 s', base: 3, jitter: 5, hostHitch: { every: 5, ms: 120 } },
  { name: 'invité : image de 120 ms / 5 s', base: 3, jitter: 5, guestHitch: { every: 5, ms: 120 } },
];
