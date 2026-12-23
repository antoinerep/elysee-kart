/** Mode en ligne : émotes (textes, anti-spam), relais TURN (config, réponses d'API), étiquettes humains / bots. */
import { describe, it, expect } from 'vitest';
import { Scene } from 'three';
import { EMOTE_COUNT, EmoteLimiter, GENERIC_EMOTES, emoteLabels, emoteText, pilotEmotes } from '../../src/net/emotes';
import { parseTurnEnv, resolveTurnServers, sanitizeIceList, staticTurnServers } from '../../src/net/turn';
import { VOICE_LINES, subtitleFor } from '../../src/data/voiceLines';
import { CHARACTERS } from '../../src/data/characters';
import { RaceManager } from '../../src/core/RaceManager';
import { HUMAN_COLORS } from '../../src/core/humans';
import { NET_EMOTE_GAP, NET_EMOTE_MAX, NET_EMOTE_WINDOW, NET_RETURN_DELAY } from '../../src/physics/tuning';
import { ringTrack } from './helpers/ringTrack';

describe('Émotes en ligne', () => {
  it('4 émotes : 2 répliques vérifiées du pilote + 2 génériques, pour chaque pilote', () => {
    for (const c of CHARACTERS) {
      const labels = emoteLabels(c.id);
      expect(labels).toHaveLength(EMOTE_COUNT);
      const [a, b] = pilotEmotes(c.id);
      expect(a).not.toBe(b);
      const v = VOICE_LINES[c.id];
      if (v) {
        const shown = [...v.overtake, ...v.win].map((l) => subtitleFor(c.id, l));
        expect(shown).toContain(a);
        expect(shown).toContain(b);
      }
      expect(labels.slice(2)).toEqual([...GENERIC_EMOTES]);
    }
    expect(pilotEmotes('washington')).toEqual(['Je passe, et sans carte routière !', 'Premier. J’ai l’habitude.']); // affichées en français
    expect(emoteText('macron', 4)).toBe('');
    expect(emoteText('macron', -1)).toBe('');
    expect(emoteText('macron', 1.5)).toBe('');
  });

  it('anti-spam : 1 toutes les 3 s, 3 max par 15 s', () => {
    expect([NET_EMOTE_GAP, NET_EMOTE_MAX, NET_EMOTE_WINDOW]).toEqual([3, 3, 15]);
    const l = new EmoteLimiter();
    expect(l.allow(0)).toBe(true);
    expect(l.allow(1)).toBe(false); // < 3 s
    expect(l.wait(1)).toBeCloseTo(2);
    expect(l.allow(3)).toBe(true);
    expect(l.allow(6)).toBe(true);
    expect(l.allow(9.5)).toBe(false); // 3 dans la fenêtre de 15 s
    expect(l.wait(9.5)).toBeCloseTo(5.5);
    expect(l.allow(15)).toBe(true); // la 1re (t=0) est sortie de la fenêtre
  });

  it('retour automatique au salon : 12 s', () => {
    expect(NET_RETURN_DELAY).toBe(12);
  });
});

describe('Relais TURN (configuration de build)', () => {
  it('sans variable : pas de TURN', () => {
    expect(parseTurnEnv({})).toBeNull();
    expect(parseTurnEnv(undefined)).toBeNull();
    expect(parseTurnEnv({ VITE_TURN_URLS: 'stun:x:3478', VITE_TURN_API_URL: 'http://pas-https' })).toBeNull();
  });

  it('URLs statiques + identifiants, mode fallback par défaut, always possible', () => {
    const c = parseTurnEnv({ VITE_TURN_URLS: 'turn:a.example:3478, turns:a.example:443?transport=tcp', VITE_TURN_USERNAME: 'u', VITE_TURN_CREDENTIAL: 'p' })!;
    expect(c.mode).toBe('fallback');
    expect(staticTurnServers(c)).toEqual([{ urls: ['turn:a.example:3478', 'turns:a.example:443?transport=tcp'], username: 'u', credential: 'p' }]);
    expect(parseTurnEnv({ VITE_TURN_URLS: 'turn:b:3478', VITE_TURN_MODE: 'ALWAYS' })!.mode).toBe('always');
  });

  it("réponse d'API : liste filtrée (TURN/STUN seulement, champs texte)", async () => {
    const list = sanitizeIceList([
      { urls: 'turn:r.example:80', username: 'x', credential: 'y' },
      { urls: ['javascript:alert(1)'] },
      { urls: 42 },
      'n/a',
      { urls: ['stun:s.example:3478', 'turns:r.example:443?transport=tcp'] },
    ]);
    expect(list).toHaveLength(2);
    expect(sanitizeIceList({ iceServers: [{ urls: 'turn:z:3478' }] })).toHaveLength(1);
    const cfg = parseTurnEnv({ VITE_TURN_API_URL: 'https://app.example/api/v1/turn/credentials?apiKey=k' })!;
    const fake = (async () => new Response(JSON.stringify([{ urls: 'turn:r.example:80', username: 'a', credential: 'b' }]), { status: 200 })) as unknown as typeof fetch;
    expect(await resolveTurnServers(cfg, fake)).toEqual([{ urls: 'turn:r.example:80', username: 'a', credential: 'b' }]);
    const broken = (async () => {
      throw new Error('hors ligne');
    }) as unknown as typeof fetch;
    expect(await resolveTurnServers(cfg, broken)).toEqual([]);
  });
});

describe('Humains / bots', () => {
  it('2 humains locaux : « J1 » jaune, « J2 » cyan ; bots sans étiquette joueur', () => {
    const race = new RaceManager(new Scene(), ringTrack(), { playerCharacterId: 'philippe', coPlayerCharacterIds: ['macron'], difficulty: '150cc' });
    expect(race.racers[0].displayName).toBe('J1');
    expect(race.racers[1].displayName).toBe('J2');
    expect(race.racers[0].displayColor).toBe(HUMAN_COLORS[0]);
    expect(race.racers[1].displayColor).toBe(HUMAN_COLORS[1]);
    for (const r of race.racers.slice(2)) expect(r.displayName).toBeUndefined();
  });

  it('en ligne : pseudos et couleurs fournis par le salon', () => {
    const race = new RaceManager(new Scene(), ringTrack(), {
      playerCharacterId: 'philippe',
      coPlayerCharacterIds: ['macron', 'attal'],
      humanLabels: [
        { name: 'Hôtesse', color: HUMAN_COLORS[0] },
        { name: 'Bob', color: HUMAN_COLORS[1] },
        { name: 'Zoé', color: HUMAN_COLORS[2] },
      ],
      difficulty: '150cc',
    });
    expect(race.racers.slice(0, 3).map((r) => r.displayName)).toEqual(['Hôtesse', 'Bob', 'Zoé']);
    expect(race.racers[3].displayName).toBeUndefined();
  });

  it('solo : aucune étiquette joueur', () => {
    const race = new RaceManager(new Scene(), ringTrack(), { playerCharacterId: 'philippe', difficulty: '150cc' });
    expect(race.racers[0].displayName).toBeUndefined();
  });
});
