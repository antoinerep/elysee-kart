/**
 * Relais publics utilisés par le mode en ligne (signalisation Trystero ET liste publique des salons).
 * Liste vérifiée le 2026-12-20 par un smoke test réel (connexion wss + publication kind 30078 + relecture) :
 * voir docs/ONLINE.md. Les relais injoignables ce jour-là (nostr.mom, offchain.pub, relay.nostr.net,
 * nostr-pub.wellorder.net) sont exclus.
 */
export const NOSTR_RELAYS: readonly string[] = [
  'wss://nos.lol',
  'wss://relay.primal.net',
  'wss://relay.snort.social',
  'wss://relay.damus.io',
  'wss://nostr.data.haus',
  'wss://relay.mostro.network',
];

/** Brokers MQTT publics (stratégie de secours Trystero, sans compte). */
export const MQTT_BROKERS: readonly string[] = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];

/** Identifiant d'application Trystero (doit être identique chez tous les joueurs). */
export const TRYSTERO_APP_ID = 'antoinerep/elysee-kart';
