/**
 * Merkel et Merz parlent allemand : réplique du jeu (clé exacte de `VOICE_LINES`) → texte à PRONONCER en allemand.
 * Le branchement audio reste à faire. Les sous-titres allemands sont dans `../content/de.ts`.
 *
 * `status` (sources : docs/voice-lines.md) :
 *   - 'zitat'  : vraie citation, original sourcé repris tel quel ;
 *   - 'pruefen': vraie formule, original à vérifier (date ou source primaire non confirmée dans docs/) ;
 *   - 'witz'   : blague de jeu inventée, jamais présentée comme une citation.
 */
export type StimmenStatus = 'zitat' | 'pruefen' | 'witz';

export interface DeutscheStimme {
  text: string;
  status: StimmenStatus;
  /** Langue de synthèse si ce n'est pas l'allemand. */
  lang?: 'en-US';
  note?: string;
}

export const deutscheStimmen: Readonly<Record<'merkel' | 'merz', Readonly<Record<string, DeutscheStimme>>>> = {
  merkel: {
    'Raute ! Bouclier en losange : le premier tir repart à l’envoyeur !': { text: 'Raute! Mein Rautenschild: Der erste Schuss geht zurück an den Absender!', status: 'witz' },
    'Raute ! Le premier tir retourne à son expéditeur !': { text: 'Raute! Der erste Schuss kehrt zum Absender zurück!', status: 'witz' },
    'Wir schaffen das !': { text: 'Wir schaffen das!', status: 'zitat', note: '31/08/2015, conférence de presse d’été (germanhistorydocs.org)' },
    'Gute Fahrt !': { text: 'Gute Fahrt!', status: 'witz' },
    'Das Internet ist für uns alle Neuland !': { text: 'Das Internet ist für uns alle Neuland!', status: 'pruefen', note: 'original à vérifier : 19/06/2013, statut P, aucune source liée dans docs/voice-lines.md' },
    'Zurück zum Absender !': { text: 'Zurück zum Absender!', status: 'witz' },
    'Ordnung !': { text: 'Ordnung!', status: 'witz' },
    'Alternativlos !': { text: 'Alternativlos!', status: 'pruefen', note: 'original à vérifier : usage documenté (taz), date et phrase d’origine non confirmées' },
    'Sie kennen mich !': { text: 'Sie kennen mich!', status: 'zitat', note: 'débat télévisé du 1/09/2013 (aerzteblatt.de)' },
  },
  merz: {
    'Coucou du Sauerland ! Mon avion largue une caisse sur la piste devant moi !': { text: 'Sauerland-Kiste! Mein Flieger wirft eine Kiste vor mir auf die Strecke!', status: 'witz' },
    'Achtung, Coucou ! Un colis tombe sur la piste, juste devant !': { text: 'Achtung, Kiste von oben! Direkt vor mir landet ein Paket auf der Strecke!', status: 'witz' },
    'Überholt !': { text: 'Überholt!', status: 'witz' },
    'Vollgas !': { text: 'Vollgas!', status: 'witz' },
    'Paket zugestellt !': { text: 'Paket zugestellt!', status: 'witz' },
    'Achtung !': { text: 'Achtung!', status: 'witz' },
    'Germany is back !': {
      text: 'Germany is back!',
      status: 'zitat',
      lang: 'en-US',
      note: 'citation sourcée en anglais (The Spectator) : gardée en anglais ; la version « Deutschland ist zurück » est notée « à vérifier » dans docs/voice-lines.md',
    },
    'Ausgezeichnet !': { text: 'Ausgezeichnet!', status: 'witz' },
  },
};
