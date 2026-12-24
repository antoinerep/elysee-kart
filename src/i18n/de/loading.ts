import type fr from '../fr/loading';

export default {
  'load.track': '{name} wird geladen…',
  'load.mode': 'Wird geladen…',
  'load.failed': 'Download fehlgeschlagen. Prüfe die Verbindung. Falls das Spiel gerade aktualisiert wurde, lade es neu.',
  'load.reload': 'Spiel neu laden',
  'load.close': 'Schließen',
  'load.waitCity': 'Warten auf ein Gerät, das die Strecke noch lädt…',
} satisfies Record<keyof typeof fr, string>;
