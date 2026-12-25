import { describe, expect, it } from 'vitest';
import type { InstancedMesh } from 'three';
import { VoiceEngine, type VoiceContext } from '../../src/audio/Voice';
import { bubbleLines, CHARACTERS, cheerCatchphrase } from '../../src/data/characters';
import { VERIFIED_QUOTES, VOICE_LINES, VOICE_PROFILES } from '../../src/data/voiceLines';
import { createItemSystem } from '../../src/items/ItemSystem';
import { BISTROT_SLATE_LINES, makeBistrotGeometry } from '../../src/items/itemVisuals';
import * as I from '../../src/items/itemTuning';
import { FIXED_DT } from '../../src/physics/tuning';
import { FakeKart, makeContext, makeRacer, straightTrack } from './aiHelpers';
import { signaturePower } from '../../src/ui/powers';
import DOC from '../../docs/research-attal-riner.md?raw';
import DOC2 from '../../docs/research-pilotes-2.md?raw';
import DOC3 from '../../docs/research-ecologistes.md?raw';
import DOC4 from '../../docs/pilotes-4.md?raw';
import DOC5 from '../../docs/pilotes-5.md?raw';
import DOC6 from '../../docs/pilotes-6.md?raw';

/** Pilotes sourcés dans docs/research-pilotes-2.md, et leur section. */
const LOT1: Record<string, string> = {
  hollande: '## 1. François Hollande', poutou: '## 2. Philippe Poutou', boutin: '## 3. Christine Boutin',
  lassalle: '## 4. Jean Lassalle', cheminade: '## 5. Jacques Cheminade', washington: '## 6. George Washington',
};
/** Pilotes sourcés dans docs/research-ecologistes.md. */
const ECOLOS: Record<string, string> = { tondelier: '## 1. Marine Tondelier', joly: '## 1 bis. Eva Joly' };
/** Pilotes sourcés dans docs/pilotes-4.md. */
const LOT4: Record<string, string> = {
  bove: '## 2. José Bové', besancenot: '## 3. Olivier Besancenot', laguiller: '## 5. Arlette Laguiller',
  cope: '## 6. Jean-François Copé', hue: '## 7. Robert Hue', taubira: '## 8. Christiane Taubira',
};
/** Pilotes sourcés dans docs/pilotes-6.md. */
const LOT6: Record<string, string> = {
  coluche: '## 2. Coluche', balladur: '## 3. Édouard Balladur', degaulle: '## 4. Charles de Gaulle',
  chirac: '## 5. Jacques Chirac', giscard: '## 6. Valéry Giscard', mitterrand: '## 7. François Mitterrand',
};
/** Pilotes sans aucune citation [L] (docs/research-pilotes-2.md §7) : blagues de jeu seulement. */
const LOT2 = ['royal', 'sarkozy', 'bayrou', 'pecresse', 'hamon', 'dupontaignan'];
/** Lignes de la section d'un pilote dans la recherche. */
const section = (id: string): string[] => DOC2.slice(DOC2.indexOf(LOT1[id])).split(/\n(?=---|## \d)/)[0].split('\n');
const section3 = (id: string): string[] => DOC3.slice(DOC3.indexOf(ECOLOS[id])).split(/\n(?=---|## \d)/)[0].split('\n');
const section4 = (id: string): string => DOC4.slice(DOC4.indexOf(LOT4[id])).split(/\n(?=---|## \d)/)[0];
const apos = (s: string): string => s.replace(/[’]/g, "'");
/** Réplique → forme comparable : apostrophes droites, 1re lettre en minuscule, ponctuation finale retirée. */
const core = (s: string): string => {
  const t = apos(s).replace(/^…\s*/u, '').replace(/[\s.!?…]+$/u, '');
  return t.charAt(0).toLowerCase() + t.slice(1);
};

function allLines(id: string): string[] {
  const v = VOICE_LINES[id];
  return [...v.signature, ...v.overtake, ...v.hit, ...v.win, ...(v.hurt ?? []), ...(v.start ?? []), ...Object.values(v.versus ?? {})];
}

describe('Citations vérifiées (docs/research-attal-riner.md, docs/research-pilotes-2.md, docs/research-ecologistes.md)', () => {
  it('chaque citation vérifiée figure mot pour mot dans le document de recherche', () => {
    expect(VERIFIED_QUOTES.length).toBeGreaterThanOrEqual(4);
    for (const q of VERIFIED_QUOTES) {
      if (LOT1[q.speaker] || ECOLOS[q.speaker] || LOT4[q.speaker] || LOT6[q.speaker] || q.speaker === 'jmlepen' || q.speaker === 'trump') continue; // Trump : trump.test.ts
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

  it('lot 1 : mot pour mot, dans la section de son auteur, lue à la source ([L]) ; coupure signalée par « … »', () => {
    for (const q of VERIFIED_QUOTES) {
      if (!LOT1[q.speaker]) continue;
      const [open, close] = q.speaker === 'washington' ? ['| "', '"'] : ['« ', ' »'];
      const row = section(q.speaker).find((l) => l.startsWith('|') && l.includes(open + q.quote));
      expect(row, q.quote).toBeDefined();
      expect(row, q.quote).toContain('[L]');
      expect(row, q.quote).not.toMatch(/\[(R|P|NV)\]/);
      expect(q.date).toMatch(/^\d{4}(-\d{2}){0,2}$/);
      expect(q.source.length).toBeGreaterThan(5);
      const rest = row!.slice(row!.indexOf(open + q.quote) + open.length + q.quote.length);
      const line = allLines(q.speaker).find((l) => core(l) === core(q.quote))!;
      const whole = rest.startsWith(close) && !/début de phrase/.test(rest);
      expect(line.endsWith('…'), line).toBe(!whole);
      // Jamais au milieu d'un mot.
      if (!whole) expect(rest, q.quote).toMatch(/^[\s,;»"]/);
    }
    for (const id of Object.keys(LOT1)) expect(VERIFIED_QUOTES.some((q) => q.speaker === id), id).toBe(true);
  });

  it('écologistes : citations mot pour mot, lues à la source ([L]) ; tout le reste est absent de la recherche', () => {
    for (const id of Object.keys(ECOLOS)) {
      const c = CHARACTERS.find((x) => x.id === id)!;
      const quotes = VERIFIED_QUOTES.filter((q) => q.speaker === id);
      expect(quotes.length, id).toBeGreaterThanOrEqual(3);
      for (const q of quotes) {
        const row = section3(id).find((l) => l.startsWith('|') && l.includes(`« ${q.quote}`));
        expect(row, q.quote).toBeDefined();
        expect(row, q.quote).toContain('[L]');
        expect(q.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        const rest = row!.slice(row!.indexOf(`« ${q.quote}`) + 2 + q.quote.length);
        const line = allLines(id).find((l) => core(l) === core(q.quote))!;
        expect(line.endsWith('…'), line).toBe(!rest.startsWith(' »'));
        if (!rest.startsWith(' »')) expect(rest, q.quote).toMatch(/^[\s,;.]/);
      }
      const known = (t: string): boolean => quotes.some((q) => core(q.quote) === core(t));
      expect(known(c.catchphrase!), id).toBe(true);
      expect(known(/^« (.+) »$/.exec(signaturePower(c).tirade)![1]), id).toBe(true);
      // Une blague de jeu ne se présente jamais comme une citation.
      for (const l of allLines(id)) if (!known(l)) expect(l, id).not.toMatch(/[«»"“”]/);
      expect(c.group, id).toBe('ancien');
    }
  });

  it('écologistes : sujets et phrases exclus', () => {
    const text = (id: string): string => {
      const c = CHARACTERS.find((x) => x.id === id)!;
      return [...allLines(id), c.status, c.catchphrase ?? '', c.signature.name, c.signature.description, signaturePower(c).tirade, signaturePower(c).action].join(' ').toLowerCase();
    };
    expect(text('tondelier')).not.toMatch(/enceinte|grossesse|enfant|le pen|twitter|sexis|vélo|terril|candidate/);
    expect(text('joly')).not.toMatch(/juge|tribunal|marteau|dossier|perquisition|saisie|norv|accent|alcool|\bœil|\byeux|rouge|14 juillet|je suis la candidate/);
    expect(VOICE_PROFILES.joly.lang).toBe('fr-FR');
  });

  it('lot 4 : citations mot pour mot dans la fiche de leur auteur, coupures signalées, blagues sans guillemets', () => {
    for (const id of Object.keys(LOT4)) {
      const c = CHARACTERS.find((x) => x.id === id)!;
      const quotes = VERIFIED_QUOTES.filter((q) => q.speaker === id);
      expect(quotes.length, id).toBeGreaterThanOrEqual(2); // Copé : une citation retirée, non confirmée
      expect(DOC4.indexOf(LOT4[id]), id).toBeGreaterThan(0);
      for (const q of quotes) {
        expect(apos(section4(id)), q.quote).toContain(apos(q.quote));
        expect(q.date).toMatch(/^\d{4}(-\d{2}){0,2}$/);
        expect(q.source.length).toBeGreaterThan(5);
        const line = allLines(id).find((l) => core(l) === core(q.quote))!;
        // Début ou fin de phrase coupés : « … ».
        if (/début de phrase coupé/.test(q.source)) expect(line.startsWith('…'), line).toBe(true);
        else if (!/[.!?]$/.test(q.quote)) expect(line.endsWith('…'), line).toBe(true);
      }
      const known = (t: string): boolean => quotes.some((q) => core(q.quote) === core(t));
      expect(known(c.catchphrase!), id).toBe(true);
      const quoted = /^« (.+) »$/.exec(signaturePower(c).tirade);
      if (quoted) expect(known(quoted[1]), id).toBe(true);
      for (const l of allLines(id)) if (!known(l)) expect(l, id).not.toMatch(/[«»"“”]/);
      expect(c.group, id).toBe('ancien');
    }
  });

  it('lot 4 : sujets et phrases exclus', () => {
    const text = (id: string): string => {
      const c = CHARACTERS.find((x) => x.id === id)!;
      return [...allLines(id), ...Object.values(VOICE_LINES[id].subtitles ?? {}), c.status, c.catchphrase ?? '', c.signature.name, c.signature.description, signaturePower(c).tirade, signaturePower(c).action].join(' ').toLowerCase();
    };
    for (const id of Object.keys(LOT4)) expect(text(id), id).not.toMatch(/2027|juge|procès|prison|tribunal|relig/);
    expect(text('bove')).not.toMatch(/mcdo|millau|ogm|fauch|démont|hamburger|pipe/);
    expect(text('besancenot')).not.toMatch(/la poste|jaune/);
    expect(text('cope')).not.toMatch(/pain au chocolat|recompt|musul|ramadan|bygmalion|fillon/);
    expect(text('taubira')).not.toMatch(/guyan|couleur|origine|singe|mariage|homosex/);
  });

  it('lot 5 : Durif sans aucune citation ; Jean-Marie Le Pen, une seule, quand il est touché', () => {
    const text = (id: string): string => {
      const c = CHARACTERS.find((x) => x.id === id)!;
      return [...allLines(id), c.status, c.catchphrase ?? '', c.signature.name, c.signature.description, c.signature.short ?? '', signaturePower(c).tirade, signaturePower(c).action].join(' ').toLowerCase();
    };
    const [durif, jm] = ['durif', 'jmlepen'].map((id) => CHARACTERS.find((c) => c.id === id)!);
    expect(durif.catchphrase).toBeUndefined();
    expect(VERIFIED_QUOTES.some((q) => q.speaker === 'durif')).toBe(false);
    for (const why of ['signature', 'overtake', 'finish'] as const) for (const l of bubbleLines(durif, why)) expect(l).toBe(durif.signature.name);
    expect(text('durif')).not.toMatch(/[«»"“”]|christ|dieu|messie|prophète|cosmi|extraterrestre|alien|ovni|soucoupe|complot|soin|guéri|fou|2027|dieudonné|lalanne|ascension/);
    const quote = 'Jeanne, au secours !';
    expect(VERIFIED_QUOTES.filter((q) => q.speaker === 'jmlepen').map((q) => [q.quote, q.date])).toEqual([[quote, '2015-05-01']]);
    expect(DOC5).toContain(`« ${quote} »`);
    expect(jm.catchphrase).toBe(quote);
    const v = VOICE_LINES.jmlepen;
    expect(v.hurt![0]).toBe(quote);
    for (const k of ['start', 'signature', 'overtake', 'hit', 'win'] as const) expect(v[k]).not.toContain(quote);
    // Tic de langage : environ une réplique inventée sur deux, jamais accolé à la citation.
    const made = allLines('jmlepen').filter((l) => l !== quote && l !== v.versus!.lepen);
    const tic = made.filter((l) => l.includes('n’est-ce pas')).length / made.length;
    expect(tic).toBeGreaterThanOrEqual(0.4);
    expect(tic).toBeLessThanOrEqual(0.6);
    // Réservée aux coups reçus : ni bulle, ni victoire, ni pouvoir, ni photo.
    expect(cheerCatchphrase(jm)).toBeNull();
    for (const why of ['signature', 'overtake', 'finish'] as const) expect(bubbleLines(jm, why)).not.toContain(quote);
    expect(signaturePower(jm).tirade).not.toMatch(/Jeanne|[«»]/);
    expect(text('jmlepen')).not.toMatch(/détail|chambre|flamme|drapeau|béret|patrie|français|étranger|immigr|race|juif|musul|œil|mort|statue|revenant|me revoilà|2027|papa/);
    for (const id of ['durif', 'jmlepen']) for (const k of ['start', 'signature', 'overtake', 'hit', 'win', 'hurt'] as const) expect(VOICE_LINES[id][k]?.length, `${id} ${k}`).toBeGreaterThan(0);
  });

  it('lot 6 : citations mot pour mot, « vérifiées » dans la fiche de leur auteur, coupures signalées, blagues sans guillemets', () => {
    for (const id of Object.keys(LOT6)) {
      const c = CHARACTERS.find((x) => x.id === id)!;
      const from = DOC6.indexOf(LOT6[id]);
      expect(from, id).toBeGreaterThan(0);
      // Le tableau « Vraies citations » seulement : ni les phrases écartées, ni les blagues.
      const rows = DOC6.slice(from).split(/\n(?=---|## \d)/)[0].split(/\n\*\*(?:Répliques|Pas des|Écartées|Non retenues)/)[0].split('\n').filter((l) => l.startsWith('|') && l.includes('vérifié'));
      const quotes = VERIFIED_QUOTES.filter((q) => q.speaker === id);
      expect(quotes.length, id).toBeGreaterThanOrEqual(1);
      for (const q of quotes) {
        expect(rows.some((r) => apos(r).includes(apos(q.quote))), q.quote).toBe(true);
        expect(q.date).toMatch(/^\d{4}(-\d{2}){0,2}$/);
        const line = allLines(id).find((l) => core(l) === core(q.quote))!;
        expect(line.startsWith('…'), line).toBe(/début de phrase coupé/.test(q.source));
        expect(line.endsWith('…'), line).toBe(/fin de phrase coupée/.test(q.source));
      }
      const known = (t: string): boolean => quotes.some((q) => core(q.quote) === core(t) || core(q.quote).endsWith(core(t)));
      if (id === 'degaulle') expect(c.catchphrase).toBeUndefined();
      else expect(known(c.catchphrase!), id).toBe(true);
      const quoted = /^« (.+) »$/.exec(signaturePower(c).tirade);
      if (quoted) expect(known(quoted[1]), id).toBe(true);
      for (const l of allLines(id)) if (!known(l)) expect(l, id).not.toMatch(/[«»"“”]/);
      for (const k of ['start', 'signature', 'overtake', 'hit', 'win', 'hurt'] as const) expect(VOICE_LINES[id][k]?.length, `${id} ${k}`).toBeGreaterThan(0);
    }
    // Slogan d'affiche : dit comme tel dans les données.
    expect(VERIFIED_QUOTES.find((q) => q.speaker === 'mitterrand' && q.quote === 'La force tranquille')!.source).toMatch(/SLOGAN/);
    // Phrases adressées à un rival : seulement quand il est doublé.
    for (const id of ['chirac', 'giscard', 'mitterrand']) {
      const v = VOICE_LINES[id];
      const said = [...v.start!, ...v.signature, ...v.overtake, ...v.hit, ...v.win, ...v.hurt!];
      for (const l of Object.values(v.versus!)) expect(said, l).not.toContain(l);
    }
    // Climat : jamais pour une victoire, un pouvoir ou une bulle.
    const chirac = CHARACTERS.find((c) => c.id === 'chirac')!;
    expect(cheerCatchphrase(chirac)).toBeNull();
    for (const why of ['signature', 'overtake', 'finish'] as const) expect(bubbleLines(chirac, why)).not.toContain(chirac.catchphrase);
  });

  it('lot 6 : sujets et phrases exclus', () => {
    const text = (id: string): string => {
      const c = CHARACTERS.find((x) => x.id === id)!;
      return [...allLines(id), c.status, c.catchphrase ?? '', c.signature.name, c.signature.description, c.signature.short ?? '', signaturePower(c).tirade, signaturePower(c).action].join(' ').toLowerCase();
    };
    for (const id of Object.keys(LOT6))
      expect(text(id), id).not.toMatch(/\bmort|décès|disparu|tombe\b|malad|santé|hôpital|vieux|vieill|\bâge|famille|fille|\bfils|femme|épou|mariage|juge|justice|procès|tribunal|affaire|argent|million|fantôme|revenant|me revoilà|je reviendrai|2027|relig|dieu/);
    expect(text('coluche')).not.toMatch(/drogue|alcool|moto|accident|restos?|cœur|imbécile|merde|\bcon\b|tous ensemble/);
    expect(text('balladur')).not.toMatch(/financ|trahi|perruque|turc|smyrne/);
    expect(text('degaulle')).not.toMatch(/guerre|algér|compris|chienlit|18 juin|résistance|képi|soldat|général|québec|mai 68/);
    expect(text('chirac')).not.toMatch(/bruit|odeur|abracada|mangez|bière|guignol/);
    expect(text('giscard')).not.toMatch(/diamant|noble|chasse|afrique/);
    expect(text('mitterrand')).not.toMatch(/vichy|francisque|observatoire|écoute|esprit|laisser du temps/);
  });

  it('Jean-Marie Le Pen touché : la citation sort environ trois fois sur quatre', () => {
    let seed = 1;
    const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const v = new VoiceEngine({ speech: null, makeUtterance: null, storage: null, random, mode: 'off' });
    const said: Record<string, number> = {};
    v.onSubtitle((_n, t) => (said[t] = (said[t] ?? 0) + 1));
    for (let n = 0; n < 400; n++) {
      v.say('jmlepen', 'hurt');
      for (let t = 0; t < 30; t += 0.25) v.update(0.25);
    }
    const [quote, joke] = VOICE_LINES.jmlepen.hurt!;
    expect(said[quote] + said[joke]).toBe(400);
    expect(said[quote] / 400).toBeGreaterThan(0.68);
    expect(said[quote] / 400).toBeLessThan(0.82);
  });

  it('lot 1 : entre guillemets à l’écran (bulle, fiche, tirade), seulement une citation vérifiée', () => {
    const known = (id: string, t: string): boolean => VERIFIED_QUOTES.some((q) => q.speaker === id && core(q.quote) === core(t));
    for (const id of Object.keys(LOT1)) {
      const c = CHARACTERS.find((x) => x.id === id)!;
      if (c.catchphrase) expect(known(id, c.catchphrase), c.catchphrase).toBe(true);
      const quoted = /^« (.+) »$/.exec(signaturePower(c).tirade);
      if (quoted) expect(known(id, quoted[1]), quoted[1]).toBe(true);
    }
    expect(CHARACTERS.find((c) => c.id === 'washington')!.catchphrase).toBeUndefined();
  });

  it('lot 2 : aucune citation lue à la source ([L]), donc aucune phrase présentée comme telle', () => {
    const seen = ['« ', '"', '”', '“'];
    for (const id of LOT2) {
      const c = CHARACTERS.find((x) => x.id === id)!;
      expect(VERIFIED_QUOTES.some((q) => q.speaker === id), id).toBe(false);
      expect(c.catchphrase, id).toBeUndefined();
      for (const t of [...allLines(id), signaturePower(c).tirade]) for (const s of seen) expect(t, id).not.toContain(s);
      for (const k of ['start', 'signature', 'overtake', 'hit', 'win', 'hurt'] as const) expect(VOICE_LINES[id][k]?.length, `${id} ${k}`).toBeGreaterThan(0);
      expect(VOICE_LINES[id].signature[0].startsWith(c.signature.name), id).toBe(true);
    }
  });

  it('lot 2 : phrases en attente et sujets exclus', () => {
    const text = (id: string): string => {
      const c = CHARACTERS.find((x) => x.id === id)!;
      return [...allLines(id), c.name, c.status, c.signature.name, c.signature.description, signaturePower(c).tirade, signaturePower(c).action].join(' ').toLowerCase();
    };
    for (const id of LOT2) expect(text(id), id).not.toMatch(/muraille|travailler plus|toutes nos forces|merkel|thatcher|cœur de la france|2027|kärcher|\btf1\b/);
    expect(text('sarkozy')).not.toMatch(/prison|bracelet|juge|justice|tribunal|procès|condamn|argent|valise|libye|affaire|\bpetite? homme|taille|talonnette|casse-toi/);
    expect(text('royal')).not.toMatch(/hollande|couple|mari\b|compagn/);
    expect(text('bayrou')).not.toMatch(/bég|gifle|enfant|école|collège/);
    expect(text('pecresse')).not.toMatch(/voix|meeting|dons?\b/);
    expect(text('hamon')).not.toMatch(/6,36|score/);
    expect(text('dupontaignan')).not.toMatch(/chaîne|vaccin|le pen|covid/);
  });

  it('lot 1 : sujets et phrases exclus', () => {
    const text = (id: string): string => {
      const c = CHARACTERS.find((x) => x.id === id)!;
      return [...allLines(id), ...Object.values(VOICE_LINES[id].subtitles ?? {}), c.status, c.catchphrase ?? '', c.signature.description, signaturePower(c).tirade, signaturePower(c).action].join(' ').toLowerCase();
    };
    expect(text('boutin')).not.toMatch(/homosex|mariage|pacs|avort|relig|dieu|église|croix|bible|atomique|différée|leçon|convictions/);
    expect(text('cheminade')).not.toMatch(/coloni|larouche|secte|complot|wall street|city|occupation|tsunami/);
    expect(text('washington')).not.toMatch(/cerisier|\bdents?\b|cherry|teeth|lie\b|esclav|slave|perruque/);
    expect(text('hollande')).not.toMatch(/scooter|casque|pédalo|2027/);
    expect(text('lassalle')).not.toMatch(/maman|flinguer|alcool/);
    expect(text('poutou')).not.toMatch(/immunité|police|ford/);
    // « Je veux coloniser la planète Mars » : probable sketch, jamais une citation.
    expect(VERIFIED_QUOTES.some((q) => /mars|coloni/i.test(q.quote))).toBe(false);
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
