import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { EV_FINISH, EV_HIT, F, REPLAY_HZ, REPLAY_SECONDS, ReplayBuffer, STRIDE } from '../../src/replay/ReplayBuffer';
import { ReplayKartView, writeSample, type ReplaySource } from '../../src/replay/ReplayKartView';
import { REPLAY_CAM, ReplayDirector } from '../../src/replay/ReplayDirector';
import { isBigHit } from '../../src/replay/ReplaySystem';
import { TIRADES, makeSlogan, sloganText } from '../../src/replay/slogans';
import { applyFilterPixels } from '../../src/replay/PhotoMode';

/** Écrit une image où chaque kart k est en (t·10 + k, 0, 0), cap = t. */
function pushFrame(b: ReplayBuffer, t: number, yaw = t): void {
  const slot = b.beginFrame(t);
  for (let k = 0; k < b.kartCount; k++) {
    const o = b.offset(slot, k);
    b.data[o + F.PX] = t * 10 + k;
    b.data[o + F.PY] = 0;
    b.data[o + F.PZ] = 0;
    b.data[o + F.QW] = 1;
    b.data[o + F.YAW] = yaw;
    b.data[o + F.SPEED] = t;
    b.data[o + F.HITS] = Math.floor(t);
  }
}

function heapUsed(): number {
  const p = (globalThis as { process?: { memoryUsage(): { heapUsed: number } } }).process;
  return p ? p.memoryUsage().heapUsed : 0;
}

describe('ReplayBuffer — tampon circulaire', () => {
  it('10 s à 30 Hz, ordre du plus ancien au plus récent', () => {
    const b = new ReplayBuffer();
    expect(b.capacity).toBe(REPLAY_SECONDS * REPLAY_HZ + 1);
    b.clear(8);
    for (let i = 0; i < 10; i++) pushFrame(b, i / REPLAY_HZ);
    expect(b.count).toBe(10);
    for (let i = 0; i < 10; i++) expect(b.timeAt(i)).toBeCloseTo(i / REPLAY_HZ, 9);
    expect(b.oldestTime).toBe(0);
    expect(b.newestTime).toBeCloseTo(9 / REPLAY_HZ, 9);
  });

  it('wrap : au-delà de la capacité, les plus anciennes images sont écrasées dans l’ordre', () => {
    const b = new ReplayBuffer(1, 10, 2); // 11 images
    b.clear(2);
    const n = b.capacity + 7;
    for (let i = 0; i < n; i++) pushFrame(b, i);
    expect(b.count).toBe(b.capacity);
    expect(b.oldestTime).toBe(n - b.capacity);
    expect(b.newestTime).toBe(n - 1);
    for (let i = 1; i < b.count; i++) expect(b.timeAt(i)).toBe(b.timeAt(i - 1) + 1);
    // données du kart 1 de l'image la plus ancienne
    const o = b.offset(b.slotOf(0), 1);
    expect(b.data[o + F.PX]).toBe((n - b.capacity) * 10 + 1);
  });

  it('zéro allocation : tableaux stables et tas quasi constant sur 200 000 écritures / lectures', () => {
    const b = new ReplayBuffer();
    b.clear(8);
    const data = b.data;
    const times = b.times;
    const out = new Float32Array(STRIDE);
    const run = (t0: number, n: number): void => {
      for (let i = 0; i < n; i++) {
        pushFrame(b, t0 + i / 30);
        b.sample(t0 + i / 30 - 0.017, i & 7, out);
        if ((i & 63) === 0) b.pushEvent(i, EV_HIT, 1, 0);
      }
    };
    run(0, 100_000); // chauffe : la compilation JIT alloue elle-même sur le tas
    // Plus petit écart sur 8 tours : ignore le bruit (JIT, GC, autres tâches du worker). Une allocation à chaque image
    // grossirait le tas à tous les tours ; 3 tours ne suffisaient pas toujours (3 Mo de bruit mesurés une fois).
    let best = Infinity;
    for (let r = 0; r < 8; r++) {
      const a = heapUsed();
      run(10_000 + r * 10_000, 200_000);
      best = Math.min(best, heapUsed() - a);
    }
    expect(b.data).toBe(data);
    expect(b.times).toBe(times);
    // 200 000 itérations × ne serait-ce que 16 octets alloués = 3,2 Mo : on exige bien moins.
    if (heapUsed() > 0) expect(best).toBeLessThan(1_500_000);
  });
});

describe('ReplayBuffer — interpolation', () => {
  it('positions / scalaires linéaires, discrets côté passé, borné à la fenêtre', () => {
    const b = new ReplayBuffer();
    b.clear(2);
    pushFrame(b, 0);
    pushFrame(b, 1);
    pushFrame(b, 2);
    const out = new Float32Array(STRIDE);
    expect(b.sample(1.25, 1, out)).toBe(true);
    expect(out[F.PX]).toBeCloseTo(12.5 + 1, 4);
    expect(out[F.SPEED]).toBeCloseTo(1.25, 5);
    expect(out[F.HITS]).toBe(1);
    b.sample(-5, 0, out);
    expect(out[F.PX]).toBe(0);
    b.sample(99, 0, out);
    expect(out[F.PX]).toBe(20);
  });

  it('cap par le plus court chemin à travers ±π, quaternion normalisé', () => {
    const b = new ReplayBuffer();
    b.clear(1);
    pushFrame(b, 0, Math.PI - 0.1);
    pushFrame(b, 1, -Math.PI + 0.1);
    const out = new Float32Array(STRIDE);
    b.sample(0.5, 0, out);
    expect(Math.abs(Math.abs(out[F.YAW]) - Math.PI)).toBeLessThan(1e-3);
    expect(Math.hypot(out[F.QX], out[F.QY], out[F.QZ], out[F.QW])).toBeCloseTo(1, 5);
  });

  it('pas d’interpolation sur un téléport (respawn)', () => {
    const b = new ReplayBuffer();
    b.clear(1);
    let slot = b.beginFrame(0);
    b.data[b.offset(slot, 0) + F.PX] = 0;
    b.data[b.offset(slot, 0) + F.QW] = 1;
    slot = b.beginFrame(1);
    b.data[b.offset(slot, 0) + F.PX] = 100;
    b.data[b.offset(slot, 0) + F.QW] = 1;
    const out = new Float32Array(STRIDE);
    b.sample(0.3, 0, out);
    expect(out[F.PX]).toBe(0);
    b.sample(0.7, 0, out);
    expect(out[F.PX]).toBe(100);
  });

  it('événements : dernier coup reçu / arrivée retrouvés', () => {
    const b = new ReplayBuffer();
    b.clear(8);
    b.pushEvent(1, EV_HIT, 2, 0);
    b.pushEvent(2, EV_HIT, 3, 4);
    b.pushEvent(3, EV_FINISH, 0, 0);
    expect(b.lastEventTime(EV_HIT, 0)).toBe(1);
    expect(b.lastEventTime(EV_HIT)).toBe(2);
    expect(b.lastEventTime(EV_FINISH, 0)).toBe(3);
    expect(Number.isNaN(b.lastEventTime(EV_FINISH, 5))).toBe(true);
  });
});

function fakeKart(over: Partial<Record<keyof ReplaySource, unknown>> = {}): ReplaySource {
  const base = {
    position: new Vector3(1, 2, 3),
    velocity: new Vector3(4, 0, 5),
    visualUp: new Vector3(0.2, 0.95, -0.1).normalize(),
    yaw: 0.7,
    driftVisualYaw: 0.3,
    spinAngle: 0,
    steer: -0.5,
    driftDir: 1,
    driftLevel: 2,
    trickProgress: 0.4,
    trickActive: true,
    trickKind: 'backflip',
    wobbleTime: 0,
    slipTime: 0,
    speed: 22,
    boostTime: 0.5,
    drifting: true,
    airborne: true,
    slipstreamActive: false,
    onSurface: 'offroad',
    miniTurboCount: 3,
    lastMiniTurboLevel: 2,
    landingBoostCount: 1,
    boostPadCount: 4,
    hitCount: 2,
    bumpCount: 5,
    slipstreamBoostCount: 0,
    spinoutTime: 0,
    slowTime: 0,
  };
  return { ...base, ...over } as ReplaySource;
}

describe('Échantillon → vue de replay', () => {
  it('aller-retour : up visuel reconstruit depuis le quaternion, drapeaux et compteurs', () => {
    const b = new ReplayBuffer();
    b.clear(1);
    const k = fakeKart();
    writeSample(b.data, b.offset(b.beginFrame(0), 0), k, 1.5);
    const v = new ReplayKartView();
    b.sample(0, 0, v.sample);
    v.apply(0);
    expect(v.position.toArray()).toEqual([1, 2, 3]);
    expect(v.visualUp.x).toBeCloseTo(k.visualUp.x, 4);
    expect(v.visualUp.y).toBeCloseTo(k.visualUp.y, 4);
    expect(v.visualUp.z).toBeCloseTo(k.visualUp.z, 4);
    expect(v.yaw).toBeCloseTo(0.7, 5);
    expect(v.drifting).toBe(true);
    expect(v.grounded).toBe(false);
    expect(v.trickActive).toBe(true);
    expect(v.trickKind).toBe('backflip');
    expect(v.onSurface).toBe('offroad');
    expect(v.driftLevel).toBe(2);
    expect(v.miniTurboCount).toBe(3);
    expect(v.hitCount).toBe(2);
    expect(v.shieldTime).toBeCloseTo(1.5, 5);
  });
});

describe('Réalisateur du replay', () => {
  it('ralenti ×0.4 autour du moment clé seulement', () => {
    const d = new ReplayDirector();
    d.begin(0, 10, 6, 0, 'trackside');
    expect(d.targetScale(6.2)).toBe(REPLAY_CAM.SLOWMO);
    expect(d.targetScale(2)).toBe(1);
    let s = 1;
    for (let i = 0; i < 120; i++) s = d.updateScale(6, 1 / 60);
    expect(s).toBeCloseTo(REPLAY_CAM.SLOWMO, 2);
  });

  it('plan voulu au moment clé, enchaînement des 3 plans', () => {
    const d = new ReplayDirector();
    d.begin(0, 10, 6, 0, 'trackside');
    expect(d.shotAt(6).kind).toBe('trackside');
    const kinds = new Set([0, 3, 6, 9].map((t) => d.shotAt(t).kind));
    expect(kinds.size).toBe(3);
    d.begin(0, 6, 4, 0, 'orbit');
    expect(d.shotAt(4).kind).toBe('orbit');
  });
});

describe('Gros coups & photo', () => {
  it('isBigHit : culbute, Ippon, Douane — pas un simple ralentissement', () => {
    expect(isBigHit({ type: 'hit', racerId: 1, targetId: 0, effect: { kind: 'spinout', duration: 1 } })).toBe(true);
    expect(isBigHit({ type: 'hit', racerId: 1, targetId: 0, power: 'sig:riner' })).toBe(true);
    expect(isBigHit({ type: 'hit', racerId: 1, targetId: 0, power: 'sig:lepen' })).toBe(true);
    expect(isBigHit({ type: 'hit', racerId: 1, targetId: 0, effect: { kind: 'slow', duration: 1 } })).toBe(false);
    expect(isBigHit({ type: 'itemUse', racerId: 1 })).toBe(false);
  });

  it('slogan « VOTEZ <PILOTE> — tirade », réplique du pilote possible', () => {
    const s = makeSlogan('Jean Test', null, 3);
    expect(s.title).toBe('VOTEZ JEAN TEST');
    expect(TIRADES).toContain(s.tirade);
    expect(sloganText(s)).toBe(`VOTEZ JEAN TEST — ${s.tirade}`);
    expect(makeSlogan('X', 'For Sure !', TIRADES.length).tirade).toBe('For Sure !');
  });

  it('filtres d’export : N&B neutre, sépia chaud, saturé', () => {
    const px = new Uint8ClampedArray([200, 50, 30, 255]);
    const bw = px.slice();
    applyFilterPixels(bw, 'bw');
    expect(bw[0]).toBe(bw[1]);
    expect(bw[1]).toBe(bw[2]);
    const sep = new Uint8ClampedArray([90, 90, 90, 255]);
    applyFilterPixels(sep, 'sepia');
    expect(sep[0]).toBeGreaterThan(sep[2]);
    const sat = px.slice();
    applyFilterPixels(sat, 'sat');
    expect(sat[0] - sat[2]).toBeGreaterThan(px[0] - px[2]);
    const keep = px.slice();
    applyFilterPixels(keep, 'normal');
    expect(Array.from(keep)).toEqual(Array.from(px));
  });
});
