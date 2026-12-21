import { describe, expect, it } from 'vitest';
import type { InstancedMesh } from 'three';
import { VoiceEngine, type VoiceContext } from '../../src/audio/Voice';
import { CHARACTERS } from '../../src/data/characters';
import { VERIFIED_QUOTES, VOICE_LINES } from '../../src/data/voiceLines';
import { createItemSystem } from '../../src/items/ItemSystem';
import { BISTROT_SLATE_LINES, makeBistrotGeometry } from '../../src/items/itemVisuals';
import * as I from '../../src/items/itemTuning';
import { FIXED_DT } from '../../src/physics/tuning';
import { FakeKart, makeContext, makeRacer, straightTrack } from './aiHelpers';
import DOC from '../../docs/research-attal-riner.md?raw';
const apos = (s: string): string => s.replace(/[’]/g, "'");
/** Réplique → forme comparable : apostrophes droites, 1re lettre en minuscule, ponctuation finale retirée. */
const core = (s: string): string => {
  const t = apos(s).replace(/[\s.!?…]+$/u, '');
  return t.charAt(0).toLowerCase() + t.slice(1);
};

function allLines(id: string): string[] {
  const v = VOICE_LINES[id];
  return [...v.signature, ...v.overtake, ...v.hit, ...v.win, ...(v.hurt ?? [])];
}

describe('Citations vérifiées (docs/research-attal-riner.md)', () => {
  it('chaque citation vérifiée figure mot pour mot dans le document de recherche', () => {
    expect(VERIFIED_QUOTES.length).toBeGreaterThanOrEqual(4);
    for (const q of VERIFIED_QUOTES) {
      expect(DOC.includes(`« ${q.quote} »`) || DOC.includes(`« ${q.quote}`), q.quote).toBe(true);
      expect(q.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(q.source.length).toBeGreaterThan(5);
    }
  });

  it('chaque citation vérifiée est reprise telle quelle dans une réplique de son auteur', () => {
    for (const q of VERIFIED_QUOTES) {
      const want = core(q.quote);
      expect(allLines(q.speaker).some((l) => core(l) === want), q.quote).toBe(true);
    }
  });

  it('aucune citation écartée (porte-avions, Ukraine) ; répliques optionnelles ≤ 90 caractères', () => {
    for (const c of CHARACTERS) {
      for (const l of allLines(c.id)) {
        expect(l.length, l).toBeLessThanOrEqual(90);
        expect(/porte-avions|ukraine/i.test(l), l).toBe(false);
      }
      for (const l of VOICE_LINES[c.id].hurt ?? []) expect(l.trim().length).toBeGreaterThan(0);
    }
    expect(VOICE_LINES.attal.win).toContain('Un café pour moi… et pour personne d’autre ?');
    expect(VOICE_LINES.attal.signature.some((l) => /Tournée générale… il y a quelqu’un \?/.test(l))).toBe(true);
    expect(VOICE_LINES.riner.hurt).toContain('Le monde, il est méchant, le monde, il est dangereux !');
  });
});

describe('Riner réagit quand il se fait toucher', () => {
  function ctx(): VoiceContext {
    const ids = ['lepen', 'riner'];
    return {
      playerId: 0,
      racers: ids.map((id, i) => ({
        id: i,
        isPlayer: i === 0,
        rank: i + 1,
        character: { id, name: CHARACTERS.find((c) => c.id === id)?.name ?? id },
        kart: { position: { x: i * 5, y: 0, z: 0 } },
      })),
    };
  }

  it('touché par le joueur → réplique « hurt » de Riner (sous-titrée)', () => {
    const v = new VoiceEngine({ speech: null, makeUtterance: null, storage: null, random: () => 0, mode: 'off' });
    const subs: string[] = [];
    v.onSubtitle((_n, text) => subs.push(text));
    v.onEvent({ type: 'hit', racerId: 0, targetId: 1, label: 'Contrôle !' }, ctx());
    for (let t = 0; t < 8; t += 0.05) v.update(0.05);
    expect(subs.some((s) => (VOICE_LINES.riner.hurt ?? []).includes(s))).toBe(true);
  });
});

describe('Attal — terrasse de bistrot vide (visuel seul)', () => {
  it('géométrie : 2 groupes (corps + ardoise), ardoise neutre', () => {
    const g = makeBistrotGeometry();
    expect(g.groups).toHaveLength(2);
    expect(g.getAttribute('position').count).toBeGreaterThan(100);
    expect(BISTROT_SLATE_LINES[0]).toBe('1 000 BISTROTS');
    g.dispose();
  });

  it('apparaît au bord de la route quand Attal lance Turbo Jeunesse, puis disparaît ; gameplay inchangé', () => {
    const track = straightTrack();
    const k = new FakeKart().place(0, 100, 0, 0);
    const racers = [makeRacer(0, k, 'attal')];
    const ctx = makeContext(track, racers, '100cc');
    ctx.raceTime = 60;
    const sys = createItemSystem(ctx, { seed: 1 });
    const bistrots = (): InstancedMesh =>
      ctx.scene.getObjectByName('attalBistrots') as InstancedMesh;
    sys.render?.(1, 0);
    expect(bistrots().count).toBe(0);
    racers[0].signatureCharge = 1;
    racers[0].input.useSignature = true;
    sys.update(FIXED_DT, ctx);
    expect(k.log).toEqual([`boost:${I.SIG_ATTAL_TIME.toFixed(2)}:${I.SIG_ATTAL_MULT.toFixed(2)}`]);
    sys.render?.(1, 0.1);
    expect(bistrots().count).toBe(1);
    expect(bistrots().visible).toBe(true);
    const steps = Math.ceil((I.SIG_ATTAL_BISTROT_TIME + 0.1) / FIXED_DT);
    for (let i = 0; i < steps; i++) sys.update(FIXED_DT, ctx);
    sys.render?.(1, 3);
    expect(bistrots().count).toBe(0);
    expect(bistrots().visible).toBe(false);
    expect(ctx.events.filter((e) => e.type === 'hit')).toHaveLength(0);
    sys.dispose();
  });
});
