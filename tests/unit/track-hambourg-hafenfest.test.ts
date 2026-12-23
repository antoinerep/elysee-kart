/**
 * Hambourg, Hafengeburtstag : tracé et sol inchangés, spectacle déterministe, rien sur la piste ni dessus sous 8 m,
 * flotte sur l'eau, feu d'artifice au dernier tour seulement et sans flash.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack, WATER_RECTS } from '../../src/track/cities/hambourg';
import { TALL_SHIPS } from '../../src/track/props/hambourg/hafenfest';
import { BALLETT, tugPose } from '../../src/track/props/hambourg/hafenfestBallett';
import { LAUNCHERS, launcherOn, SHELL, shellAt, shellGlow, SHELLS_PER_SECOND, showPhase } from '../../src/track/props/hambourg/hafenfestSky';
import { HAFEN_SIGNS } from '../../src/track/props/hambourg/hafenfestTexts';

const normal = createTrack();
const track = createTrack({ variant: 'hafenfest' });
const W = track.wallHalfWidth;
const sp = track.spline;
const wet = (x: number, z: number): boolean => Object.values(WATER_RECTS).some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);

/** État visible du spectacle : matrices et uniformes. */
function state(t: typeof track): string {
  const { ballett, sky } = t.hafenfest!;
  const u = (sky.fire.material as THREE.ShaderMaterial).uniforms;
  const rides = t.root.getObjectByName('hafenfest:karussells') as THREE.InstancedMesh;
  return JSON.stringify([[...ballett.tugs.instanceMatrix.array], [...rides.instanceMatrix.array], sky.fire.visible && [u.uAt.value, u.uHue.value, [...u.uAge.value], u.uGain.value], (sky.dome.material as THREE.ShaderMaterial).uniforms.uDusk.value]);
}

describe('Hambourg — Hafengeburtstag', { timeout: 120000 }, () => {
  it('même tracé, même sol, mêmes éléments de jeu ; Hambourg normal sans la fête', () => {
    expect(track.variant).toBe('hafenfest');
    for (const k of ['length', 'itemBoxes', 'checkpoints', 'ramps', 'gridSlots', 'boostPads', 'shortcuts'] as const) expect(track[k], k).toEqual(normal[k]);
    expect(track.movingObstacles!.length).toBe(normal.movingObstacles!.length);
    let n = 0;
    for (let x = -440; x < 175; x += 6) for (let z = -35; z < 395; z += 6) {
      const a = normal.sampleGround(x, z);
      const h = a && { y: a.height, s: a.surface, g: a.grip, v: a.speedMult };
      const b = track.sampleGround(x, z);
      expect(b && { y: b.height, s: b.surface, g: b.grip, v: b.speedMult }).toEqual(h);
      if (h) n++;
    }
    expect(n).toBeGreaterThan(500);
    expect(normal.hafenfest).toBeUndefined();
    expect(normal.updateShow).toBeUndefined();
    normal.root.traverse((o) => expect(o.name).not.toContain('hafenfest'));
  });

  it('déterministe : le spectacle ne dépend que du temps de course et du tour du meneur', () => {
    const other = createTrack({ variant: 'hafenfest' });
    for (let i = 0; i < 40; i++) other.updateShow!(i * 1.7, i / 15, 3); // autre histoire
    for (const [t, lead] of [[12.5, 0.3], [70, 1.6], [101.3, 2.2], [130, 3]]) {
      track.updateShow!(t, lead, 3);
      other.updateShow!(t, lead, 3);
      expect(state(other)).toBe(state(track));
    }
  });

  it('feu d’artifice au dernier tour seulement ; le ciel s’assombrit avant, sans retour', () => {
    const { fire } = track.hafenfest!.sky;
    for (const [lead, on] of [[0, false], [1.99, false], [2.05, true], [3, true]] as const) {
      track.updateShow!(100, lead, 3);
      expect(fire.visible).toBe(on);
    }
    const p = { dusk: 0, fire: 0 };
    let last = 0;
    for (let l = 0; l <= 3; l += 0.01) {
      showPhase(l, 3, p);
      expect(p.dusk).toBeGreaterThanOrEqual(last);
      expect(p.dusk - last).toBeLessThan(0.05);
      last = p.dusk;
    }
    showPhase(1.2, 3, p);
    expect(p.dusk).toBe(0);
    showPhase(2, 3, p);
    expect(p.dusk).toBe(1);
  });

  it('rythme lumineux : moins de 3 variations par seconde, ouvertures douces, plus calme en mouvements réduits', () => {
    expect(SHELLS_PER_SECOND).toBeLessThan(1.5);
    const dt = 0.02;
    const run = (calm: boolean): { worst: number; jump: number; sum: number } => {
      const turns: number[] = [];
      let prev = -1;
      let dir = 0;
      let jump = 0;
      let sum = 0;
      for (let t = 0; t < 120; t += dt) {
        let light = 0;
        LAUNCHERS.forEach((_, i) => {
          if (launcherOn(i, calm)) light += shellGlow(shellAt(i, t).age, calm);
        });
        if (prev >= 0) {
          const d = Math.sign(light - prev);
          if (d && dir && d !== dir) turns.push(t);
          if (d) dir = d;
          jump = Math.max(jump, Math.abs(light - prev) / dt);
        }
        prev = light;
        sum += light * dt;
      }
      let worst = 0;
      for (const t of turns) worst = Math.max(worst, turns.filter((q) => q >= t && q < t + 1).length);
      return { worst, jump, sum };
    };
    const full = run(false);
    const calm = run(true);
    console.info(`[hafenfest] ${SHELLS_PER_SECOND.toFixed(2)} gerbes/s ; variations par seconde au pire : ${full.worst} (mouvements réduits : ${calm.worst})`);
    expect(full.worst).toBeLessThan(3);
    expect(calm.worst).toBeLessThanOrEqual(full.worst);
    expect(calm.jump).toBeLessThan(full.jump);
    expect(calm.sum).toBeLessThan(full.sum * 0.6);
    // une gerbe seule : un seul maximum, éteinte avant la suivante
    expect(shellGlow(SHELL.rise, false)).toBe(0);
    expect(shellGlow(SHELL.period, false)).toBe(0);
  });

  it('ballet : sur l’eau, sans collision, en mouvement', () => {
    const P = Array.from({ length: BALLETT.count }, () => ({ x: 0, z: 0, yaw: 0, roll: 0, bob: 0 }));
    let near = Infinity;
    for (let t = -4; t < 400; t += 0.5) {
      P.forEach((p, i) => tugPose(i, t, 1, p));
      for (const [i, p] of P.entries()) {
        for (const u of [-8, 0, 8]) for (const v of [-2.9, 2.9]) {
          const x = p.x + (Math.sin(p.yaw) * u + Math.cos(p.yaw) * v) * BALLETT.scale;
          const z = p.z + (Math.cos(p.yaw) * u - Math.sin(p.yaw) * v) * BALLETT.scale;
          expect(wet(x, z)).toBe(true);
        }
        for (let j = 0; j < i; j++) near = Math.min(near, Math.hypot(p.x - P[j].x, p.z - P[j].z));
      }
    }
    expect(near).toBeGreaterThan(12);
  });

  it('flotte : au moins huit grands voiliers, entiers sur l’eau, sans se toucher', () => {
    expect(TALL_SHIPS.length).toBeGreaterThanOrEqual(8);
    const pts = TALL_SHIPS.map((s) => [-0.5, -0.25, 0, 0.25, 0.5].map((u) => [s.x + Math.sin(s.yaw) * u * s.len, s.z + Math.cos(s.yaw) * u * s.len] as const));
    pts.forEach((a, i) => {
      for (const [x, z] of a) expect(wet(x, z) || x < -424, `voilier ${i}`).toBe(true);
      for (let j = 0; j < i; j++) for (const p of a) for (const q of pts[j]) expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeGreaterThan(9);
    });
  });

  it('dégagement : rien de nouveau entre 0 et 8 m au-dessus de la chaussée, personne sur la piste', () => {
    const v = new THREE.Vector3();
    const m = new THREE.Matrix4();
    /** Triangles du décor fixe au-dessus de la piste, entre 0,3 et 8 m. */
    const above = (t: typeof track): Set<string> => {
      const out = new Set<string>();
      t.root.traverse((o) => {
        const mesh = o as THREE.InstancedMesh;
        if (!mesh.isMesh || mesh.isInstancedMesh || o.name === 'hafenfest:himmel') return;
        const pos = mesh.geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i);
          if (v.x < -440 || v.x > 175 || v.z < -40 || v.z > 400 || Math.abs(sp.lateralOf(v.x, v.z)) >= W) continue;
          const y = v.y - (sp.sampleGround(v.x, v.z)?.height ?? 0);
          if (y > 0.3 && y < 8) out.add(`${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)}`);
        }
      });
      return out;
    };
    const before = above(normal);
    const added = [...above(track)].filter((k) => !before.has(k));
    expect(added).toEqual([]);
    let people = 0;
    track.root.traverse((o) => {
      const mesh = o as THREE.InstancedMesh;
      if (!mesh.isInstancedMesh || !/passants|shantychor|karussells/.test(o.name)) return;
      for (let i = 0; i < mesh.instanceMatrix.count; i++) {
        mesh.getMatrixAt(i, m);
        v.setFromMatrixPosition(m);
        expect(Math.abs(sp.lateralOf(v.x, v.z)), o.name).toBeGreaterThan(W + 0.5);
      }
      if (o.name.startsWith('passants')) people += mesh.instanceMatrix.count;
    });
    const f = track.hafenfest!.fest;
    console.info(`[hafenfest] ${f.stalls.length} stands, ${f.signs.count} enseignes, ${f.people} fêtards de plus (${people} passants), ${f.lines} guirlandes en travers, ${f.rides.length} manèges`);
    expect(f.people).toBeGreaterThan(200);
    expect(f.stalls.length).toBeGreaterThan(12);
  });

  it('enseignes : allemand avec umlauts et ß', () => {
    const all = Object.values(HAFEN_SIGNS).join(' ');
    for (const c of 'äöüßÄÖÜ') if ('äöüß'.includes(c)) expect(all).toContain(c);
    expect(HAFEN_SIGNS.fest).toBe('Hafengeburtstag');
    expect(Object.keys(HAFEN_SIGNS).length).toBeLessThanOrEqual(24);
  });
});
