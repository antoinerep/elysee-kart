/**
 * `RTCPeerConnection` observée : quand ICE échoue, le journal dit quels types de candidats existaient de chaque côté
 * et si les deux postes sortent par la même adresse publique (même réseau). Aucune adresse n'est écrite.
 */
interface Seen {
  mdns: number;
  host: number;
  srflx: number;
  relay: number;
  ips: Set<string>;
}

const LOGS_MAX = 3;

/** Compte les candidats d'un SDP (ou de lignes `candidate:`). */
export function scanCandidates(sdp: string): Seen {
  const s: Seen = { mdns: 0, host: 0, srflx: 0, relay: 0, ips: new Set() };
  for (const m of sdp.matchAll(/candidate:\S+ \d+ \S+ \d+ (\S+) \d+ typ (host|srflx|prflx|relay)/g)) {
    if (m[2] === 'host') {
      if (m[1].endsWith('.local')) s.mdns++;
      else s.host++;
    } else if (m[2] === 'relay') s.relay++;
    else {
      s.srflx++;
      s.ips.add(m[1]);
    }
  }
  return s;
}

/** Phrase de diagnostic d'un échec ICE. */
export function describeIceFailure(local: string, remote: string): string {
  const a = scanCandidates(local);
  const b = scanCandidates(remote);
  const side = (s: Seen): string => `local ${s.host}${s.mdns ? ` + ${s.mdns} masqué(s) mDNS` : ''}, public ${s.srflx}, TURN ${s.relay}`;
  const same = [...a.ips].some((ip) => b.ips.has(ip));
  const why = same
    ? 'même adresse publique : postes du même réseau qui ne se voient pas (isolation Wi-Fi, mDNS bloqué ou NAT sans retour)'
    : a.srflx === 0 || b.srflx === 0
      ? 'pas d’adresse publique d’un côté : UDP sortant sans doute bloqué'
      : 'réseaux différents : NAT ou pare-feu strict';
  return `ICE échoué — ici : ${side(a)} ; en face : ${side(b)} — ${why}`;
}

export function probedPeerConnection(log: (line: string) => void): typeof RTCPeerConnection {
  if (typeof RTCPeerConnection === 'undefined') throw new Error('WebRTC indisponible dans ce navigateur');
  let logs = 0;
  return class extends RTCPeerConnection {
    constructor(cfg?: RTCConfiguration) {
      super(cfg);
      let remote = '';
      const add = this.addIceCandidate.bind(this);
      this.addIceCandidate = ((c?: RTCIceCandidateInit) => {
        remote += `\n${c?.candidate ?? ''}`;
        return add(c);
      }) as RTCPeerConnection['addIceCandidate'];
      this.addEventListener('iceconnectionstatechange', () => {
        if (this.iceConnectionState !== 'failed' || logs >= LOGS_MAX) return;
        logs++;
        log(describeIceFailure(this.localDescription?.sdp ?? '', `${this.remoteDescription?.sdp ?? ''}${remote}`));
      });
    }
  };
}

/** Test du relais : sans serveur et en `relay` seulement, aucun candidat n'est collecté, ICE ne peut pas aboutir. */
export function blockedPeerConnection(): typeof RTCPeerConnection {
  return class extends RTCPeerConnection {
    constructor() {
      super({ iceServers: [], iceTransportPolicy: 'relay' });
    }
  };
}
