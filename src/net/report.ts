/**
 * Bilan réseau d'une course, sur ce poste : de quoi dire d'où viennent les saccades (réseau, appareil, hôte) quand un
 * joueur s'en plaint. Uniquement des mesures : ni pseudo, ni adresse, ni code de salon. Le joueur copie le texte s'il le
 * veut ; l'envoi, avec son accord seulement, est l'affaire de `reports/`. Une mesure par image et par paquet, sans
 * allocation ; le reste une fois par seconde.
 */
import { fmtFixed, t } from '../i18n';
import { NET_REPORT_FRAME, NET_REPORT_GAP, NET_REPORT_GAP_RELAY, NET_REPORT_SHARE } from '../physics/tuning';
import type { LagCause } from './health';
import type { NetRaceDebug } from './NetRace';
import type { PeerPath } from './transport';

export interface ReportSecond {
  /** Durée écoulée depuis la mesure précédente (s). */
  dt: number;
  rtt: number;
  /** Gigue (s). */
  jitter: number;
  path: PeerPath;
  /** Cause relevée par `LagMonitor` pour cette seconde. */
  cause: LagCause;
}

export type Verdict = 'ok' | 'network' | 'device' | 'host';

/** Mesures chiffrées d'une course (`reports/model.ts` en fixe les bornes). */
export interface Measures {
  cause: Verdict;
  seconds: number;
  directPct: number;
  turnPct: number;
  relayPct: number;
  badNetworkS: number;
  badDeviceS: number;
  badHostS: number;
  latencyMs: number;
  latencyMaxMs: number;
  jitterMs: number;
  jitterMaxMs: number;
  silenceMs: number;
  stalls: number;
  fps: number;
  longestFrameMs: number;
  fixesPerMin: number;
  jumps: number;
  lateInputs: number;
  skippedInputs: number;
  resyncs: number;
}

export class RaceReport {
  private seconds = 0;
  private count = 0;
  private rttSum = 0;
  private rttMax = 0;
  private jitterSum = 0;
  private jitterMax = 0;
  private readonly paths: Record<PeerPath, number> = { direct: 0, turn: 0, relay: 0 };
  private readonly causes: Record<Exclude<LagCause, ''>, number> = { network: 0, device: 0, host: 0 };
  /** Images et leur durée (ms) : seconde en cours, puis total. */
  private fresh = 0;
  private freshMs = 0;
  private frames = 0;
  private framesMs = 0;
  private longest = 0;
  private secondLongest = 0;
  private silence = 0;
  private secondSilence = 0;
  private blocks = 0;
  private readonly heard = new Map<string, number>();
  private debug: NetRaceDebug | null = null;

  /** Un autre poste a participé : seul contre les bots, il n'y a pas de réseau à mesurer. */
  linked = false;

  constructor(readonly host: boolean) {}

  get empty(): boolean {
    return this.count === 0;
  }

  frame(ms: number): void {
    this.fresh++;
    this.freshMs += ms;
    if (ms > this.secondLongest) this.secondLongest = ms;
  }

  /** Entrées (hôte) ou instantané (invité) reçus de `peer`. */
  packet(peer: string, now: number): void {
    this.linked = true;
    const last = this.heard.get(peer);
    this.heard.set(peer, now);
    if (last !== undefined && now - last > this.secondSilence) this.secondSilence = now - last;
  }

  /** Pause, chargement, arrivée : ce temps ne compte pas. */
  idle(): void {
    this.heard.clear();
    this.fresh = this.freshMs = 0;
    this.secondLongest = this.secondSilence = 0;
  }

  second(s: ReportSecond, debug: NetRaceDebug): void {
    this.debug = debug;
    // Arrivé, au tableau final pendant que les autres roulent : plus aucune image de course, rien à mesurer.
    if (this.fresh === 0) return this.idle();
    this.frames += this.fresh;
    this.framesMs += this.freshMs;
    this.fresh = this.freshMs = 0;
    this.seconds += s.dt;
    this.count++;
    this.rttSum += s.rtt;
    this.rttMax = Math.max(this.rttMax, s.rtt);
    this.jitterSum += s.jitter;
    this.jitterMax = Math.max(this.jitterMax, s.jitter);
    this.paths[s.path]++;
    this.longest = Math.max(this.longest, this.secondLongest);
    this.silence = Math.max(this.silence, this.secondSilence);
    let cause = s.cause;
    if (this.secondLongest > NET_REPORT_FRAME) cause ||= 'device';
    if (this.secondSilence > (s.path === 'relay' ? NET_REPORT_GAP_RELAY : NET_REPORT_GAP)) {
      // Silence pendant une de nos images figées : c'est elle qui a retardé la lecture.
      if (this.secondLongest < this.secondSilence * 0.7) {
        this.blocks++;
        cause ||= 'network';
      } else cause ||= 'device';
    }
    if (cause) this.causes[cause]++;
    this.secondLongest = this.secondSilence = 0;
  }

  /** Cause la plus fréquente, si elle a gêné une part notable de la course. */
  get verdict(): Verdict {
    const c = this.causes;
    const worst = c.device >= c.host && c.device >= c.network ? 'device' : c.host >= c.network ? 'host' : 'network';
    return c[worst] >= Math.max(2, this.count * NET_REPORT_SHARE) ? worst : 'ok';
  }

  measures(): Measures {
    const n = Math.max(1, this.count);
    const d = this.debug;
    const pct = (k: PeerPath): number => Math.round((100 * this.paths[k]) / n);
    return {
      cause: this.verdict,
      seconds: this.seconds,
      directPct: pct('direct'),
      turnPct: pct('turn'),
      relayPct: pct('relay'),
      badNetworkS: this.causes.network,
      badDeviceS: this.causes.device,
      badHostS: this.causes.host,
      latencyMs: this.rttSum / n,
      latencyMaxMs: this.rttMax,
      jitterMs: (this.jitterSum / n) * 1000,
      jitterMaxMs: this.jitterMax * 1000,
      silenceMs: this.silence,
      stalls: this.blocks,
      fps: (1000 * this.frames) / Math.max(1, this.framesMs),
      longestFrameMs: this.longest,
      fixesPerMin: (d?.corrections ?? 0) / Math.max(1 / 60, this.seconds / 60),
      jumps: d?.snaps ?? 0,
      lateInputs: d?.inputsMissing ?? 0,
      skippedInputs: d?.inputsDropped ?? 0,
      resyncs: d?.inputResyncs ?? 0,
    };
  }

  /** Lignes affichées et copiées. */
  lines(): string[] {
    const n = Math.max(1, this.count);
    const d = this.debug;
    const min = Math.max(1 / 60, this.seconds / 60);
    const share = (v: number): number => Math.round((100 * v) / n);
    const link = (['direct', 'turn', 'relay'] as const).filter((k) => this.paths[k] > 0).map((k) => t(`net.report.${k}`) + (this.paths[k] < n ? ` ${share(this.paths[k])} %` : ''));
    const bad = (['network', 'device', 'host'] as const).filter((k) => this.causes[k] > 0).map((k) => `${t(`net.report.in.${k}`)} ${this.causes[k]} s`);
    const out = [
      t(`net.report.verdict.${this.verdict}`),
      t('net.report.link', { x: link.join(' + ') }),
      t('net.report.latency', { ms: Math.round(this.rttSum / n), max: Math.round(this.rttMax) }),
      t('net.report.silence', { ms: Math.round(this.silence), n: this.blocks }),
      t('net.report.frames', { fps: fmtFixed((1000 * this.frames) / Math.max(1, this.framesMs), 0), ms: Math.round(this.longest) }),
      t('net.report.trouble', { x: bad.join(' · ') || '0 s', s: Math.round(this.seconds) }),
    ];
    if (this.host) {
      out.push(t('net.report.inputs', { late: d?.inputsMissing ?? 0, cut: d?.inputsDropped ?? 0, sync: d?.inputResyncs ?? 0 }));
    } else {
      out.splice(3, 0, t('net.report.jitter', { ms: Math.round((this.jitterSum / n) * 1000), max: Math.round(this.jitterMax * 1000) }));
      out.push(t('net.report.fixes', { n: fmtFixed((d?.corrections ?? 0) / min, 1), snaps: d?.snaps ?? 0 }));
    }
    return out;
  }

  text(): string {
    return [t(this.host ? 'net.report.titleHost' : 'net.report.titleGuest'), ...this.lines()].join('\n');
  }
}
