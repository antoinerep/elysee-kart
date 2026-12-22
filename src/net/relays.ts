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

/** Service public qui transporte les données de jeu chiffrées quand WebRTC échoue (docs/ONLINE.md § Relais). */
export interface RelayEndpoint {
  kind: 'mqtt' | 'nostr';
  /** Nom court affiché dans le diagnostic. */
  name: string;
  url: string;
  /** Identifiants PUBLICS publiés par l'exploitant pour son instance ouverte (aucun compte). */
  username?: string;
  password?: string;
}

/**
 * Par ordre de préférence. Essais réels du 2026-12-22 (docs/ONLINE.md) : shiftr.io est le seul broker MQTT public
 * joignable en 443 ce jour-là (accès `public:public` affiché sur https://www.shiftr.io/try) ; les relais Nostr (443)
 * ne servent qu'en dernier recours, à débit réduit.
 */
export const RELAY_ENDPOINTS: readonly RelayEndpoint[] = [
  { kind: 'mqtt', name: 'shiftr', url: 'wss://public.cloud.shiftr.io:443/mqtt', username: 'public', password: 'public' },
  { kind: 'mqtt', name: 'hivemq', url: 'wss://broker.hivemq.com:8884/mqtt' },
  { kind: 'mqtt', name: 'emqx', url: 'wss://broker.emqx.io:8084/mqtt' },
  { kind: 'nostr', name: 'nostr-primal', url: 'wss://relay.primal.net' },
  { kind: 'nostr', name: 'nostr-nos', url: 'wss://nos.lol' },
];
