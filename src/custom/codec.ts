/**
 * Atelier — encodage binaire compact et de TAILLE FIXE d'un pilote perso (partage par code, future synchro en ligne).
 *
 * Disposition (v2, `CUSTOM_CODE_BYTES` = 36 octets, bits de poids fort d'abord) :
 *   octet 0      : version du format (CUSTOM_CODE_VERSION)
 *   octets 1..4  : id (8 chiffres hexadécimaux de `perso-xxxxxxxx`)
 *   champs       : un champ indexé = FIELD_BITS bits (4, `decalNumber` 7, `signature` 6), ordre `INDEXED_FIELDS`
 *   stats        : 4 × 3 bits (vitesse, accélération, maniabilité, poids)
 *   nom          : 16 × 7 bits (indice dans NAME_ALPHABET + 1 ; 0 = fin de chaîne)
 *   bourrage     : zéros jusqu'à l'avant-dernier octet
 *   dernier octet: CRC-8 (polynôme 0x07) des octets précédents
 * Chaîne de partage : base64url sans remplissage (48 caractères).
 * Les largeurs de champ laissent de la marge (16 options, 64 pouvoirs) : ajouter une option ne change pas le format.
 * v1 (jusqu'en décembre 2026) : `signature` sur 4 bits, même taille. Toujours lue (codes partagés, pilotes enregistrés) ;
 * on n'écrit que la v2.
 */
import type { CustomDriverData, KartStats } from '../core/types';
import { CUSTOM_NAME_MAX } from '../physics/tuning';
import { INDEXED_FIELDS, type IndexedField } from './options';
import { cloneCustomDriver, CUSTOM_ID_PREFIX, STAT_KEYS, validateCustomDriver } from './model';
import { checkCustomName, DEFAULT_CUSTOM_NAME, NAME_ALPHABET } from './nameFilter';

export const CUSTOM_CODE_VERSION = 2;
/** Bits par champ indexé, par version du format. */
const FIELD_BITS: Readonly<Record<number, Readonly<Partial<Record<IndexedField, number>>>>> = {
  1: { decalNumber: 7 },
  2: { decalNumber: 7, signature: 6 },
};
const DEFAULT_FIELD_BITS = 4;
const fieldBits = (version: number, f: IndexedField): number => FIELD_BITS[version]?.[f] ?? DEFAULT_FIELD_BITS;
/** Nombre de pouvoirs que le format peut désigner. */
export const CUSTOM_SIGNATURE_CAPACITY = 1 << fieldBits(CUSTOM_CODE_VERSION, 'signature');
const STAT_BITS = 3;
const NAME_CHAR_BITS = 7;
const ID_BYTES = 4;

const PAYLOAD_BITS =
  8 + ID_BYTES * 8 + INDEXED_FIELDS.reduce((a, f) => a + fieldBits(CUSTOM_CODE_VERSION, f), 0) + STAT_KEYS.length * STAT_BITS + CUSTOM_NAME_MAX * NAME_CHAR_BITS;
/** Taille fixe d'un pilote encodé (octets, CRC compris), identique en v1 et v2. */
export const CUSTOM_CODE_BYTES = Math.ceil(PAYLOAD_BITS / 8) + 1;

const NAME_CHARS = [...NAME_ALPHABET];

class BitWriter {
  private bit = 0;
  constructor(readonly bytes: Uint8Array) {}
  write(value: number, bits: number): void {
    for (let i = bits - 1; i >= 0; i--) {
      if ((value >> i) & 1) this.bytes[this.bit >> 3] |= 0x80 >> (this.bit & 7);
      this.bit++;
    }
  }
}

class BitReader {
  private bit = 0;
  constructor(private readonly bytes: Uint8Array) {}
  read(bits: number): number {
    let v = 0;
    for (let i = 0; i < bits; i++) {
      v = (v << 1) | ((this.bytes[this.bit >> 3] >> (7 - (this.bit & 7))) & 1);
      this.bit++;
    }
    return v;
  }
}

/** CRC-8 (poly 0x07, init 0). */
export function crc8(bytes: Uint8Array, len = bytes.length): number {
  let c = 0;
  for (let i = 0; i < len; i++) {
    c ^= bytes[i];
    for (let k = 0; k < 8; k++) c = c & 0x80 ? ((c << 1) ^ 0x07) & 0xff : (c << 1) & 0xff;
  }
  return c;
}

/**
 * Encode un pilote VALIDE en `CUSTOM_CODE_BYTES` octets. Lève une erreur si les données sont invalides
 * (validez d'abord avec `validateCustomDriver`).
 */
export function encodeCustomDriver(d: CustomDriverData): Uint8Array {
  const v = validateCustomDriver(d);
  if (!v.ok) throw new Error(`Pilote perso invalide : ${v.errors.join(', ')}`);
  const out = new Uint8Array(CUSTOM_CODE_BYTES);
  const w = new BitWriter(out);
  w.write(CUSTOM_CODE_VERSION, 8);
  const hex = d.id.slice(CUSTOM_ID_PREFIX.length);
  for (let i = 0; i < ID_BYTES; i++) w.write(parseInt(hex.slice(i * 2, i * 2 + 2), 16), 8);
  for (const f of INDEXED_FIELDS) w.write(d[f], fieldBits(CUSTOM_CODE_VERSION, f));
  for (const k of STAT_KEYS) w.write(d.stats[k], STAT_BITS);
  const chars = [...d.name];
  for (let i = 0; i < CUSTOM_NAME_MAX; i++) w.write(i < chars.length ? NAME_CHARS.indexOf(chars[i]) + 1 : 0, NAME_CHAR_BITS);
  out[CUSTOM_CODE_BYTES - 1] = crc8(out, CUSTOM_CODE_BYTES - 1);
  return out;
}

/**
 * Décode `CUSTOM_CODE_BYTES` octets. null si taille, version, CRC, indices ou stats invalides.
 * Un nom refusé par le filtre (liste de mots modifiée depuis l'encodage…) est remplacé par le nom par défaut.
 */
export function decodeCustomDriver(bytes: Uint8Array): CustomDriverData | null {
  if (!(bytes instanceof Uint8Array) || bytes.length !== CUSTOM_CODE_BYTES) return null;
  if (crc8(bytes, CUSTOM_CODE_BYTES - 1) !== bytes[CUSTOM_CODE_BYTES - 1]) return null;
  const r = new BitReader(bytes);
  const version = r.read(8);
  if (!(version in FIELD_BITS)) return null;
  let hex = '';
  for (let i = 0; i < ID_BYTES; i++) hex += r.read(8).toString(16).padStart(2, '0');
  const d = { id: CUSTOM_ID_PREFIX + hex, name: '' } as CustomDriverData;
  for (const f of INDEXED_FIELDS) d[f] = r.read(fieldBits(version, f));
  const stats = {} as KartStats;
  for (const k of STAT_KEYS) stats[k] = r.read(STAT_BITS);
  d.stats = stats;
  let name = '';
  let ended = false;
  for (let i = 0; i < CUSTOM_NAME_MAX; i++) {
    const c = r.read(NAME_CHAR_BITS);
    if (c === 0) ended = true;
    else if (ended || c > NAME_CHARS.length) return null; // caractère après la fin ou hors alphabet
    else name += NAME_CHARS[c - 1];
  }
  d.name = checkCustomName(name) === null ? name : DEFAULT_CUSTOM_NAME;
  return validateCustomDriver(d).ok ? cloneCustomDriver(d) : null;
}

// ───────────────────────────── Base64url ─────────────────────────────

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function toBase64Url(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const chars = i + 2 < bytes.length ? 4 : i + 1 < bytes.length ? 3 : 2;
    for (let k = 0; k < chars; k++) s += B64[(n >> (18 - 6 * k)) & 63];
  }
  return s;
}

export function fromBase64Url(s: string): Uint8Array | null {
  const clean = s.trim();
  if (!/^[A-Za-z0-9_-]*$/.test(clean) || clean.length % 4 === 1) return null;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const chunk = clean.slice(i, i + 4);
    let n = 0;
    for (let k = 0; k < 4; k++) n = (n << 6) | (k < chunk.length ? B64.indexOf(chunk[k]) : 0);
    out.push((n >> 16) & 255);
    if (chunk.length > 2) out.push((n >> 8) & 255);
    if (chunk.length > 3) out.push(n & 255);
  }
  return new Uint8Array(out);
}

/** Préfixe lisible des codes de partage. À l'import, « EK1. » (v1) ou l'absence de préfixe sont acceptés : l'octet 0 fait foi. */
export const SHARE_CODE_PREFIX = `EK${CUSTOM_CODE_VERSION}.`;
const ANY_PREFIX = /^EK\d\./i;

/** Code de partage (≈ 52 caractères). */
export function customDriverToCode(d: CustomDriverData): string {
  return SHARE_CODE_PREFIX + toBase64Url(encodeCustomDriver(d));
}

/** Pilote depuis un code de partage (null si invalide). Espaces / retours à la ligne ignorés. */
export function customDriverFromCode(code: string): CustomDriverData | null {
  const s = code.replace(/\s+/g, '').replace(ANY_PREFIX, '');
  const bytes = fromBase64Url(s);
  return bytes ? decodeCustomDriver(bytes) : null;
}
