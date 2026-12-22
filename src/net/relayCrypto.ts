/**
 * Chiffrement du relais de secours (docs/ONLINE.md § Confidentialité) — Web Crypto uniquement.
 *
 *  - Code du salon → PBKDF2 → HKDF : une clé AES-GCM 256 (contenu) et le sujet du broker (non devinable sans le code).
 *  - Chaque poste tire une paire ECDSA P-256 éphémère : toute trame est signée, donc un participant qui connaît la clé
 *    commune ne peut pas se faire passer pour l'hôte ou pour un autre joueur. `sid` = début du SHA-256 de la clé publique.
 *  - IV = sid (6 o) + compteur (6 o) : jamais réutilisé ; le compteur sert aussi à rejeter les trames rejouées.
 *
 * Trame : [version u8][iv 12 o][AES-GCM( corps ‖ signature 64 o )].
 */
import { NET_RELAY_FRAME_MAX } from '../physics/tuning';

export type Bytes = Uint8Array<ArrayBuffer>;

const FRAME_VERSION = 1;
const HEAD = 13;
const SIG = 64;
const TAG = 16;
export const PUB_BYTES = 65;
export const SID_BYTES = 6;
/** Compteur de la trame d'adieu : au-delà de toute trame ordinaire. */
export const LAST_COUNTER = 2 ** 47;
const PBKDF2_ITERATIONS = 200_000;
const EC = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const SIGN = { name: 'ECDSA', hash: 'SHA-256' } as const;
const utf8 = (s: string): Bytes => new TextEncoder().encode(s) as Bytes;

export function hex(b: Uint8Array): string {
  let s = '';
  for (const v of b) s += v.toString(16).padStart(2, '0');
  return s;
}

export function randomBytes(n: number): Bytes {
  return crypto.getRandomValues(new Uint8Array(n));
}

export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

export interface RoomKeys {
  aes: CryptoKey;
  /** Racine des sujets : aucune donnée personnelle ni code de salon lisible. */
  topic: string;
}

export async function deriveRoomKeys(roomId: string): Promise<RoomKeys> {
  const base = await crypto.subtle.importKey('raw', utf8(roomId), 'PBKDF2', false, ['deriveBits']);
  const master = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: utf8('elysee-kart/relay/1'), iterations: PBKDF2_ITERATIONS }, base, 256);
  const hk = await crypto.subtle.importKey('raw', master, 'HKDF', false, ['deriveBits', 'deriveKey']);
  const params = (info: string): HkdfParams => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: utf8(info) });
  const aes = await crypto.subtle.deriveKey(params('aes'), hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const topic = await crypto.subtle.deriveBits(params('topic'), hk, 128);
  return { aes, topic: `ek1/${hex(new Uint8Array(topic))}` };
}

export async function sidOf(pub: Bytes): Promise<Bytes> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', pub)).slice(0, SID_BYTES);
}

export function importPeerKey(pub: Bytes): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', pub, EC, false, ['verify']);
}

/** Identité éphémère du poste (une par transport). */
export class RelayIdentity {
  private counter = 0;
  private constructor(
    private readonly key: CryptoKey,
    readonly pub: Bytes,
    readonly sid: Bytes,
  ) {}

  static async create(): Promise<RelayIdentity> {
    const kp = await crypto.subtle.generateKey(EC, false, ['sign', 'verify']);
    const pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
    return new RelayIdentity(kp.privateKey, pub, await sidOf(pub));
  }

  /** `counter` : réservé à la trame d'adieu, préparée d'avance (elle doit rester la plus récente). */
  async seal(keys: RoomKeys, body: Bytes, counter?: number): Promise<Bytes> {
    const head = new Uint8Array(HEAD);
    head[0] = FRAME_VERSION;
    head.set(this.sid, 1);
    const c = counter ?? ++this.counter;
    const dv = new DataView(head.buffer);
    dv.setUint16(7, Math.floor(c / 2 ** 32));
    dv.setUint32(9, c >>> 0);
    const plain = new Uint8Array(body.length + SIG);
    plain.set(body);
    plain.set(new Uint8Array(await crypto.subtle.sign(SIGN, this.key, signed(keys, head, body))), body.length);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: head.subarray(1), additionalData: head }, keys.aes, plain));
    const out = new Uint8Array(HEAD + ct.length);
    out.set(head);
    out.set(ct, HEAD);
    return out;
  }
}

/** Octets signés : salon + en-tête + corps (une trame ne vaut que dans son salon et à sa place). */
function signed(keys: RoomKeys, head: Uint8Array, body: Uint8Array): Bytes {
  const t = utf8(keys.topic);
  const m = new Uint8Array(t.length + HEAD + body.length);
  m.set(t);
  m.set(head, t.length);
  m.set(body, t.length + HEAD);
  return m;
}

export interface OpenedFrame {
  sid: string;
  counter: number;
  body: Bytes;
  verify(key: CryptoKey): Promise<boolean>;
}

/** Déchiffre ; null si la trame est trop grosse, malformée ou chiffrée avec une autre clé. La signature reste à vérifier. */
export async function openFrame(keys: RoomKeys, frame: Bytes): Promise<OpenedFrame | null> {
  if (frame.length > NET_RELAY_FRAME_MAX || frame.length < HEAD + TAG + SIG + 1 || frame[0] !== FRAME_VERSION) return null;
  const head = frame.slice(0, HEAD);
  let plain: Bytes;
  try {
    plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: head.subarray(1), additionalData: head }, keys.aes, frame.slice(HEAD)));
  } catch {
    return null;
  }
  const dv = new DataView(head.buffer);
  const body = plain.slice(0, plain.length - SIG);
  const sig = plain.slice(plain.length - SIG);
  return {
    sid: hex(head.subarray(1, 1 + SID_BYTES)),
    counter: dv.getUint16(7) * 2 ** 32 + dv.getUint32(9),
    body,
    verify: (key) => crypto.subtle.verify(SIGN, key, sig, signed(keys, head, body)),
  };
}

/** Fenêtre anti-rejeu : accepte chaque compteur une seule fois, et rien de plus vieux que 32 trames. */
export class ReplayWindow {
  private max = 0;
  private bits = 0;

  accept(c: number): boolean {
    if (!(c > 0)) return false;
    if (c > this.max) {
      const d = c - this.max;
      this.bits = d >= 32 ? 1 : (this.bits << d) | 1;
      this.max = c;
      return true;
    }
    const d = this.max - c;
    if (d >= 32 || (this.bits >>> d) & 1) return false;
    this.bits |= 1 << d;
    return true;
  }

  /** `c` est-elle la trame la plus récente acceptée ? (sinon ses données « fast » sont périmées) */
  isNewest(c: number): boolean {
    return c === this.max;
  }
}
