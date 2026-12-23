/** Langues : parité des dictionnaires, formats, choix initial, fiches, répliques, textes du réseau, textes en dur. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LANGS, LANG_KEY, fmtFixed, fmtPercent, format, getLang, ordinal, resolveLang, setMessages, t, type Messages } from '../../src/i18n';
import { fr } from '../../src/i18n/fr';
import { en } from '../../src/i18n/en';
import hudFr from '../../src/i18n/fr/hud';
import hudEn from '../../src/i18n/en/hud';
import { content as contentEn } from '../../src/i18n/content/en';
import { initLang } from '../../src/i18n/load';
import { bubbleText, isRealQuote, quoted, subtitleText } from '../../src/i18n/lines';
import { eventLabel } from '../../src/i18n/labels';
import { playerName, roomName, wireText } from '../../src/i18n/wire';
import { generateRoomName } from '../../src/net/lobbyAnnounce';
import { GENERIC_EMOTES } from '../../src/net/emotes';
import { TEAM_LOBBY_TEXTS, provisionalLine } from '../../src/ui/teamTexts';
import { VERIFIED_QUOTES, VOICE_LINES } from '../../src/data/voiceLines';
import { NEWS_LINES, NEWS_TRACKS, SIGNATURE_LINES, SIG_NAME_HIDDEN } from '../../src/data/newsLines';
import { CHARACTERS } from '../../src/data/characters';
import { ITEM_LABELS } from '../../src/items/itemTuning';
import { TRACK_REGISTRY } from '../../src/track/registry';

const FR: Readonly<Record<string, string>> = { ...fr, ...hudFr };
const EN: Readonly<Record<string, string>> = { ...en, ...hudEn };
const KEYS = Object.keys(FR).sort();
const params = (s: string): string[] => [...new Set([...s.matchAll(/\{(\w+)/g)].map((m) => m[1]))].sort();
const english = (): void => setMessages('en', en as Messages, contentEn);

afterEach(() => setMessages('fr'));

describe('dictionnaires', () => {
  it('mêmes clés et mêmes paramètres en français et en anglais, aucune valeur vide', () => {
    expect(LANGS).toEqual(['fr', 'en']); // l'allemand n'est pas proposé
    expect(Object.keys(EN).sort()).toEqual(KEYS);
    for (const k of KEYS) {
      expect(EN[k].trim(), k).not.toBe('');
      expect(params(EN[k]), k).toEqual(params(FR[k]));
    }
  });

  it('mêmes balises HTML (un texte traduit ne casse pas la page)', () => {
    const tags = (s: string): string[] => [...s.matchAll(/<\/?[a-z]+/g)].map((m) => m[0]).sort();
    for (const k of KEYS) expect(tags(EN[k]), k).toEqual(tags(FR[k]));
  });

  it('anglais : ni guillemets français, ni espace avant « ! ? : »', () => {
    for (const k of KEYS) expect(EN[k], k).not.toMatch(/[«»]|\w [!?:](?!\w)/);
  });

  it('chaque circuit a un nom dans les deux langues', () => {
    for (const e of TRACK_REGISTRY)
      expect(EN[`city.${e.meta.id}`], e.meta.id).toBeTruthy(); // `track.*` absent : nom propre gardé tel quel
    // Le français des écrans est celui des circuits, au caractère près.
    for (const e of TRACK_REGISTRY) expect([FR[`city.${e.meta.id}`], FR[`track.${e.meta.id}`] ?? e.meta.name]).toEqual([e.meta.city, e.meta.name]);
  });
});

describe('formats', () => {
  it('ordinaux, décimales, pourcentages', () => {
    expect([1, 2, 3].map((n) => ordinal(n, 'fr'))).toEqual(['1er', '2e', '3e']);
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map((n) => ordinal(n, 'en'))).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd']);
    expect([fmtFixed(1.5, 2, 'fr'), fmtFixed(1.5, 2, 'en')]).toEqual(['1,50', '1.50']);
    expect([fmtPercent(40, 'fr'), fmtPercent(40, 'en')]).toEqual(['40 %', '40%']);
  });

  it('pluriels : 0 au singulier en français seulement', () => {
    const s = '{n} {n#one|many}';
    expect([0, 1, 2].map((n) => format(s, { n }, 'fr'))).toEqual(['0 one', '1 one', '2 many']);
    expect([0, 1, 2].map((n) => format(s, { n }, 'en'))).toEqual(['0 many', '1 one', '2 many']);
  });
});

describe('langue initiale', () => {
  it('mémorisée, sinon ?lang=, sinon navigateur (français pour fr*, anglais pour tout le reste)', () => {
    expect(resolveLang('en', '?lang=fr', 'fr')).toBe('en');
    expect(resolveLang(null, '?lang=en', 'fr-FR')).toBe('en');
    expect(resolveLang('xx', '?lang=xx', 'fr-CA')).toBe('fr');
    expect(resolveLang('de', '?lang=de', 'de-AT')).toBe('en');
    for (const l of ['en-US', 'de-DE', 'es-ES', 'ja', 'fro', '']) expect(resolveLang(null, '', l), l).toBe('en');
  });

  it('démarrage : langue mémorisée chargée, <html lang> et titre suivent', async () => {
    expect(getLang()).toBe('fr'); // sans navigateur (tests, scripts)
    const doc = { documentElement: { lang: 'fr' }, title: '', querySelector: () => null };
    vi.stubGlobal('document', doc);
    vi.stubGlobal('localStorage', { getItem: (k: string) => (k === LANG_KEY ? 'en' : null) });
    await initLang('game');
    vi.unstubAllGlobals();
    expect([getLang(), doc.documentElement.lang, t('title.play')]).toEqual(['en', 'en', en['title.play']]);
  });
});

describe('fiches des pilotes', () => {
  it('chaque pilote est traduit, avec les mêmes valeurs chiffrées', () => {
    // Un nombre écrit avec virgule ou point, « 15 € » ou « €15 » : seule la valeur compte.
    const nums = (s: string): string[] => [...s.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => m[0].replace(',', '.')).filter((n) => n !== '49.3').sort(); // 49.3 : article expliqué en anglais
    expect(Object.keys(contentEn.roster).sort()).toEqual(CHARACTERS.map((c) => c.id).sort());
    for (const c of CHARACTERS) {
      const r = contentEn.roster[c.signature.id];
      expect(nums(r.description), c.id).toEqual(nums(c.signature.description));
      expect(nums(r.short), c.id).toEqual(nums(c.signature.short ?? ''));
      expect(r.short.startsWith(`${r.sig} — `), c.id).toBe(true);
    }
  });
});

describe('répliques', () => {
  const lines = Object.values(VOICE_LINES).flatMap((v) => [...v.signature, ...v.overtake, ...v.hit, ...v.win, ...(v.hurt ?? [])]);

  it('phrases des fiches et émotes traduites (répliques de course : étape 2)', () => {
    // Pilote anglophone : ses répliques sont déjà en anglais.
    const spoken = Object.values(VOICE_LINES).flatMap((v) => Object.keys(v.subtitles ?? {}));
    const shown = [...CHARACTERS.flatMap((x) => x.catchphrase ?? []), ...Object.values(VOICE_LINES).flatMap((v) => [v.overtake[0], ...v.win]), ...GENERIC_EMOTES];
    expect(shown.filter((l) => !contentEn.subtitles[l]?.trim() && !spoken.includes(l))).toEqual([]);
  });

  it('une vraie citation garde l’original, la traduction est signalée', () => {
    expect(VERIFIED_QUOTES.every((q) => isRealQuote(q.quote))).toBe(true);
    {
      english();
      const word = 'translation:';
      const real = lines.filter(isRealQuote);
      expect(real.length).toBeGreaterThan(20);
      for (const q of real) {
        const shown = subtitleText(q);
        const same = shown.replace(/[\s!]/g, '') === q.replace(/[\s!]/g, '');
        if (!same) expect(shown).toContain(q);
        if (!same) expect(shown).toContain(word);
        expect(quoted(q)).toContain(same ? shown : q);
      }
      expect(bubbleText('La République, c’est moi !')).toBe('La République, c’est moi !');
      expect(subtitleText('Contrôle !')).not.toContain('Contrôle !');
    }
  });

  it('les citations restent intactes en français', () => {
    for (const l of lines) expect(subtitleText(l)).toBe(l);
    expect(quoted('For Sure !')).toBe('« For Sure ! »');
  });
});

describe('dépêches', () => {
  it('mêmes types, mêmes jetons disponibles, mêmes zones', () => {
    const tokens = (a: readonly string[]): string[] => params(a.join(' '));
    for (const c of [contentEn]) {
      expect(Object.keys(c.newsLines).sort()).toEqual(Object.keys(NEWS_LINES).sort());
      for (const [k, v] of Object.entries(NEWS_LINES)) {
        const mine = c.newsLines[k as keyof typeof NEWS_LINES];
        expect(mine.length, k).toBe(v.length);
        for (const x of tokens(mine)) expect(tokens(v), `${k} {${x}}`).toContain(x);
      }
      expect(Object.keys(c.signatureLines).sort()).toEqual(Object.keys(SIGNATURE_LINES).sort());
      for (const [k, v] of Object.entries(SIGNATURE_LINES)) for (const x of tokens(c.signatureLines[k])) expect(tokens(v)).toContain(x);
      for (const [k, v] of Object.entries(NEWS_TRACKS)) expect(c.newsPlaces[k].zones.length, k).toBe(v.zones.length);
    }
  });

  it('garde-fous : sujets exclus, pas de pronom genré, mesure de Le Pen jamais nommée', () => {
    const all = [contentEn].flatMap((c) => [...Object.values(c.newsLines).flat(), ...Object.values(c.signatureLines).flat()]);
    for (const l of all) {
      expect(l).not.toMatch(/(?<!\p{L})(he|she|his|her|him|er|seine?[nmrs]?|ihre?[nmrs]?)(?!\p{L})/iu);
      expect(l).not.toMatch(/customs|border|migra|church|mosque|\bcourt\b|prison|\bzoll|\bgrenz|kirche|gericht|gefängnis|religio|famil|krank/i);
    }
    for (const id of SIG_NAME_HIDDEN) for (const c of [contentEn]) for (const l of c.signatureLines[id]) expect(l).not.toContain('{sig}');
  });
});

describe('identifiants échangés → texte affiché', () => {
  it('libellés d’événements', () => {
    english();
    expect(eventLabel('Tract Glissant (lancé)')).toBe('Slippery Leaflet (thrown)');
    expect(eventLabel('Coalition Boost ×3')).toBe('Coalition Boost ×3');
    expect(eventLabel('Triple Sondage (2/3)')).toBe('Triple Poll (2/3)');
    expect(eventLabel('Référendum : 2 touchés')).toBe('Referendum: 2 hit');
    expect(eventLabel('TOUR 2/3')).toBe('LAP 2/3');
    expect(eventLabel("Étoiles d'Europe !")).toBe('Stars of Europe!');
    expect(eventLabel('3')).toBe('3');
    for (const l of Object.values(ITEM_LABELS)) expect(eventLabel(`${l} !`)).toMatch(/\w!$/);
  });

  it('avis de l’hôte et noms de salons', () => {
    expect(wireText('Vous avez été exclu du salon.')).toBe('Vous avez été exclu du salon.');
    english();
    expect(wireText('Léa a quitté le salon (délai dépassé)')).toBe('Léa has left the room (timed out)');
    expect(wireText('Député·e n°12 est de retour et reprend le volant')).toBe('MP 12 is back and takes the wheel again');
    expect(wireText('Salon complet (8 députés maximum).')).toBe('Room full (8 members at most).');
    for (const s of [TEAM_LOBBY_TEXTS.swapped, TEAM_LOBBY_TEXTS.toAuto]) expect(wireText(s)).toMatch(/^Side full: /);
    expect(wireText(`Dissolution ! Le Président de séance a quitté la partie. ${provisionalLine(12, 24)}`)).toBe('Parliament dissolved! The host has left the game. Provisional score: ‹ Left 12 – 24 Right ›, neither side is declared the winner.');
    expect(wireText('texte inconnu')).toBe('texte inconnu');
    expect(roomName('Commission du Fromage 42')).toBe('Commission of Cheese 42');
    for (let i = 0; i < 200; i++) expect(roomName(generateRoomName())).toMatch(/ of /);
    expect(playerName('Député·e n°12 (J2)')).toBe('MP 12 (P2)');
    expect(playerName('Dédé')).toBe('Dédé');
  });
});

// ───────────────────────── Textes français encore en dur ─────────────────────────

/** Affichage en course (étape 2), données françaises traduites à l'affichage, ou fichiers sans texte d'interface. */
const PENDING = [
  // étape 2 : textes de la course, tutoriel, bandeau d'info, bataille
  'ui/Hud.ts', 'ui/PowerHud.ts', 'ui/NewsTicker.ts', 'ui/BattleHud.ts', 'ui/TeamHud.ts', 'core/Game.ts', 'core/RaceManager.ts', 'tutorial/', 'battle/', 'ghost/', 'replay/', 'render/', 'items/', 'glide/', 'coins/', 'main.ts',
  // sources françaises (traduites par `content/` et `names.ts`) et sorties publiques en français
  'data/', 'net/NetSession.ts', 'net/NetRace.ts', 'net/hybridTransport.ts', 'net/lobbyAnnounce.ts', 'net/lobbyDirectory.ts', 'net/relayLeg.ts', 'net/relayLinks.ts', 'net/relayWire.ts', 'net/rtcProbe.ts', 'net/transport.ts', 'net/trysteroTransport.ts', 'net/turn.ts',
  'feedback/digest.ts', 'mobile/swTemplate.ts',
  'track/', 'ai/', 'audio/', 'physics/', 'i18n/', 'core/types.ts',
];

/** Identifiants, noms propres et données volontairement français. */
const ALLOWED: readonly RegExp[] = [
  /^(léger|moyen|lourd)$/,
  /^(Amélie|Comète|Pétanque|Cassoulet)$/, // voix système, noms aléatoires
  /^[ÉÈÇÀ]$/, // touches du clavier
  /^(La République, c’est moi|Ce t-shirt, je le mets|Je vais les attaquer|Ça porte bonheur|J’en ai encore sous|Je ne suis que la petite voix)/, // vraies répliques, traduites par `quoted`
  /^ ?ABCDEFGHIJKLMNOPQRSTUVWXYZ/,
  /^annulé$/, // erreur interne, jamais affichée
  /^(Retour de joueur|Modération des retours) Élysée Kart$/, // champ technique `alt` des événements publics
  /^(Bravo|Hein \?! Ha ha|Allez|Et voilà) !$/, // émotes : sources françaises, traduites par `subtitleText`
  /^Rive complète : /, // messages de l'hôte, traduits par `wireText`
  /^Score provisoire : /,
  /^Député·e n°/, // pseudo par défaut, traduit par `playerName`
  /À moi de jouer|Place aux nouveaux|^(Pardon, je passe|Coucou, c’est moi|On ne m’attendait pas|Oups, pas fait exprès|Bien visé|C’est la campagne|Élu·e au premier tour|Merci, merci|Aïe|Même pas mal)/, // voix des pilotes perso
  /^(Impossible de joindre l'hémicycle — réessayez\.)/, // passe par `setStatus` → `wireText`
];

/** Contenu des chaînes d'un fichier TypeScript, commentaires et expressions régulières exclus. */
function literals(src: string): string[] {
  const out: string[] = [];
  let i = 0;
  let prev = '';
  const template = (): void => {
    let s = '';
    i++;
    while (i < src.length && src[i] !== '`') {
      if (src[i] === '\\') {
        s += src[i + 1];
        i += 2;
      } else if (src[i] === '$' && src[i + 1] === '{') {
        i += 2;
        code(true);
        s += '…';
      } else s += src[i++];
    }
    i++;
    out.push(s);
  };
  const code = (nested: boolean): void => {
    let depth = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === '/' && src[i + 1] === '/') {
        while (i < src.length && src[i] !== '\n') i++;
        continue;
      }
      if (c === '/' && src[i + 1] === '*') {
        i = src.indexOf('*/', i + 2) + 2;
        continue;
      }
      if (c === '/' && /[=(,:!&|?{;[>]$/.test(prev)) {
        let cls = false;
        i++;
        while (i < src.length && (src[i] !== '/' || cls)) {
          if (src[i] === '\\') i++;
          else if (src[i] === '[') cls = true;
          else if (src[i] === ']') cls = false;
          i++;
        }
        i++;
        prev = '/';
        continue;
      }
      if (c === "'" || c === '"') {
        let s = '';
        i++;
        while (i < src.length && src[i] !== c) {
          if (src[i] === '\\') i++;
          s += src[i++];
        }
        i++;
        out.push(s);
        prev = c;
        continue;
      }
      if (c === '`') {
        template();
        prev = '`';
        continue;
      }
      if (c === '{') depth++;
      if (c === '}') {
        if (nested && depth === 0) {
          i++;
          return;
        }
        depth--;
      }
      if (!/\s/.test(c)) prev = c;
      i++;
    }
  };
  code(false);
  return out;
}

const FRENCH = /[àâçéèêëîïôùûœÀÂÇÉÈÊÎÔÛŒ«»]|\b(le|la|les|une|des|du|pour|avec|dans|sur|ton|ta|tes|votre|joueurs?|tours?|pilotes?|Fermer|Retour|Menu|Annuler|Jouer|Course)\b/;

const SOURCES = import.meta.glob<string>('../../src/**/*.ts', { query: '?raw', import: 'default', eager: true });

describe('textes en dur', () => {
  it('aucun texte français hors dictionnaire dans les fichiers traités', () => {
    const left: string[] = [];
    expect(Object.keys(SOURCES).length).toBeGreaterThan(100);
    for (const [f, src] of Object.entries(SOURCES)) {
      const rel = f.replace(/^.*\/src\//, '');
      if (PENDING.some((p) => (p.endsWith('/') ? rel.startsWith(p) : rel === p))) continue;
      for (const s of literals(src)) {
        const text = s.replace(/<[^>]*>/g, ' ').replace(/…|Élysée Kart|ÉLYSÉE INFO/g, ' ').trim();
        // clés, classes CSS, chemins et sélecteurs : ni espace ni accent
        if (/^[\w.\-/:#@?=[\]>*+, ]*$/.test(text) && !/ /.test(text) && !/^(Fermer|Retour|Menu|Annuler|Jouer|Course)$/.test(text)) continue;
        if (FRENCH.test(text) && !ALLOWED.some((re) => re.test(s.trim()))) left.push(`${rel} : ${s}`);
      }
    }
    expect(left).toEqual([]);
  });

  it('tous les états du réseau sont traduits à l’affichage', () => {
    english();
    const files = ['NetSession', 'hybridTransport', 'lobbyDirectory', 'relayLeg', 'rtcProbe', 'transport', 'trysteroTransport', 'turn'];
    const left: string[] = [];
    for (const f of files)
      for (const s of literals(SOURCES[`../../src/net/${f}.ts`])) {
        const text = s.replace(/…(?=[^\s]|$)|…/g, (m, at: number) => (s.slice(at + 1).trim() === '' && /[\p{L})]$/u.test(s.slice(0, at)) ? m : 'x'));
        if (!/ /.test(text) || !FRENCH.test(text)) continue;
        // Morceaux d'une phrase assemblée : la phrase entière est couverte par `enWire.ts`.
        if (/^Député·e n°|^x du salon x| \(course en cours|^Invité x : |^Annonce publique x sur|^ \+ x masqué/.test(text)) continue;
        if (wireText(text) === text) left.push(`${f} : ${s}`);
      }
    expect(left).toEqual([]);
  });
});
