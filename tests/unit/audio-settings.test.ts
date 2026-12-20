import { describe, expect, it } from 'vitest';
import { AUDIO_PREFS_KEY, DEFAULT_AUDIO_PREFS, loadAudioPrefs } from '../../src/ui/AudioSettings';

function store(v: string | null): Pick<Storage, 'getItem'> {
  return { getItem: (k: string) => (k === AUDIO_PREFS_KEY ? v : null) };
}

describe('préférences audio (localStorage)', () => {
  it('valeurs par défaut : Musique 70 %, Effets 80 %, Voix 80 %, Moteur 35 %', () => {
    const d = { v: 2, muted: false, music: 0.7, sfx: 0.8, engine: 0.35, voice: 0.8 };
    expect(DEFAULT_AUDIO_PREFS).toEqual(d);
    expect(loadAudioPrefs(null)).toEqual(d);
    expect(loadAudioPrefs(store('{oops'))).toEqual(d);
  });
  it('relit et borne les valeurs (format v2)', () => {
    expect(loadAudioPrefs(store('{"v":2,"muted":true,"music":1.7,"sfx":-2,"engine":0.9,"voice":0.1}'))).toEqual({
      v: 2,
      muted: true,
      music: 1,
      sfx: 0,
      engine: 0.9,
      voice: 0.1,
    });
  });
  it('migration v1 : moteur ramené à 35 %, musique au défaut d’alors → 70 %, choix explicites conservés', () => {
    expect(loadAudioPrefs(store('{"muted":false,"music":0.5,"sfx":0.8}'))).toEqual({ ...DEFAULT_AUDIO_PREFS });
    const p = loadAudioPrefs(store('{"muted":true,"music":0.3,"sfx":1,"engine":0.9}'));
    expect(p).toEqual({ v: 2, muted: true, music: 0.3, sfx: 1, engine: 0.35, voice: 0.8 });
  });
});
