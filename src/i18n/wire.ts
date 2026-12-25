/**
 * Textes français qui circulent déjà sur le réseau (avis et refus de l'hôte, noms de salons publics) : le protocole ne
 * change pas, ils servent d'identifiants et sont traduits à l'affichage, dans la langue de chaque joueur.
 */
import { format, getLang, langContent, t, tIf } from './core';

let patterns: { re: RegExp; names: string[]; out: string }[] | null = null;
/** Derniers textes traduits : le journal de connexion est réaffiché deux fois par seconde. */
const seen = new Map<string, string>();
const SEEN_MAX = 200;

function build(): NonNullable<typeof patterns> {
  return Object.entries(langContent()?.wire ?? {}).map(([fr, out]) => {
    const names: string[] = [];
    const src = fr
      .split(/(\{\w+\})/)
      .map((p) => {
        const m = /^\{(\w+)\}$/.exec(p);
        if (m) names.push(m[1]);
        return m ? '(.+)' : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      })
      .join('');
    return { re: new RegExp(`^${src}$`), names, out };
  });
}

const STOPPED = ['Dissolution ! Le Président de séance a quitté la partie.', 'Liaison perdue avec la partie. Revenez avec le même code.'];

function translate(text: string): string {
  patterns ??= build();
  // Coalitions interrompues : le score provisoire suit l'avis de départ.
  for (const s of STOPPED) if (text.startsWith(`${s} `)) return `${translate(s)} ${translate(text.slice(s.length + 1))}`;
  for (const p of patterns) {
    const m = p.re.exec(text);
    if (!m) continue;
    const params: Record<string, string> = {};
    p.names.forEach((n, i) => (params[n] = translate(m[i + 1])));
    return format(p.out, params);
  }
  return roomName(playerName(text));
}

/** Avis reçu de l'hôte dans la langue affichée ; texte inconnu : rendu tel quel. */
export function wireText(text: string): string {
  if (getLang() === 'fr' || !text) return text;
  let out = seen.get(text);
  if (out === undefined) {
    out = translate(text);
    if (seen.size >= SEEN_MAX) seen.clear();
    seen.set(text, out);
  }
  return out;
}

/** « Commission du Fromage 42 » (nom généré par `lobbyAnnounce`) dans la langue affichée. */
export function roomName(name: string): string {
  const m = /^(\S+) (.+?)( \d+)?$/.exec(name);
  const a = m ? tIf(`room.${m[1]}`) : null;
  const b = m ? tIf(`room.${m[2]}`) : null;
  return m && a && b ? `${a} ${b}${m[3] ?? ''}` : name;
}

/** Pseudo par défaut (« Député·e n°12 », « Sam (J2) ») dans la langue affichée ; un pseudo choisi est gardé. */
export function playerName(name: string): string {
  const duo = / \(J2\)$/.test(name);
  const base = duo ? name.slice(0, -5) : name;
  const m = /^Député·e n°(\d+)$/.exec(base);
  const shown = m ? t('net.defaultName', { n: m[1] }) : base;
  return duo ? `${shown} (${t('player.short2')})` : shown;
}
