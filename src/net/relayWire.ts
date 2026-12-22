/**
 * Briques sans réseau du relais de secours : lecture/écriture binaire bornée, canal fiable (numéros de séquence,
 * acquittement cumulé, réémission, déduplication, remise dans l'ordre) et regroupement des entrées.
 */
import type { KartInput } from '../core/types';
import {
  NET_INPUT_REDUNDANCY,
  NET_LOCAL_PLAYERS_MAX,
  NET_RELAY_FRAME_TARGET,
  NET_RELAY_INPUT_SPAN,
  NET_RELAY_MSG_MAX,
  NET_RELAY_RTO_MAX_MS,
  NET_RELAY_RTO_MS,
  NET_RELAY_UNACKED_MAX,
} from '../physics/tuning';
import { createDecodedInputs, decodeInputs, encodeInputs, inputPacketBytes, neutralInput, readInput, writeInput } from './protocol';
import type { Bytes } from './relayCrypto';

export class Writer {
  private buf = new Uint8Array(1024);
  private dv = new DataView(this.buf.buffer);
  len = 0;

  private room(n: number): void {
    if (this.len + n <= this.buf.length) return;
    const b = new Uint8Array(Math.max(this.buf.length * 2, this.len + n));
    b.set(this.buf.subarray(0, this.len));
    this.buf = b;
    this.dv = new DataView(b.buffer);
  }
  u8(v: number): this {
    this.room(1);
    this.dv.setUint8(this.len++, v);
    return this;
  }
  u16(v: number): this {
    this.room(2);
    this.dv.setUint16(this.len, v);
    this.len += 2;
    return this;
  }
  u32(v: number): this {
    this.room(4);
    this.dv.setUint32(this.len, v >>> 0);
    this.len += 4;
    return this;
  }
  bytes(b: Uint8Array): this {
    this.room(b.length);
    this.buf.set(b, this.len);
    this.len += b.length;
    return this;
  }
  done(): Bytes {
    return this.buf.slice(0, this.len);
  }
}

/** Lecture bornée : lève une erreur si la trame est tronquée (l'appelant ignore alors la trame). */
export class Reader {
  o = 0;
  private readonly dv: DataView;
  constructor(private readonly b: Bytes) {
    this.dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  }
  u8(): number {
    return this.dv.getUint8(this.o++);
  }
  u16(): number {
    this.o += 2;
    return this.dv.getUint16(this.o - 2);
  }
  u32(): number {
    this.o += 4;
    return this.dv.getUint32(this.o - 4);
  }
  bytes(n: number): Bytes {
    if (this.o + n > this.b.length) throw new RangeError('trame tronquée');
    this.o += n;
    return this.b.slice(this.o - n, this.o);
  }
}

/* ───────────────────────── Canal fiable ───────────────────────── */

export interface Segment {
  seq: number;
  /** Destinataire (index attribué par l'hôte) ; 0 = tous. */
  target: number;
  data: Bytes;
  sentAt: number;
  tries: number;
}

/**
 * Émetteur d'un flux unique lu par un ou plusieurs destinataires : un message pour tous n'est envoyé qu'une fois.
 * Un segment reste en mémoire jusqu'à ce que TOUS les destinataires l'aient acquitté.
 */
export class ReliableSender {
  private seq = 0;
  private log: Segment[] = [];
  private readonly acked = new Map<string, number>();

  /** Ajoute un destinataire ; renvoie le dernier numéro déjà émis (il lira à partir du suivant). */
  add(key: string): number {
    this.acked.set(key, this.seq);
    return this.seq;
  }
  remove(key: string): void {
    this.acked.delete(key);
    this.trim();
  }
  push(target: number, data: Bytes): boolean {
    if (data.length > NET_RELAY_MSG_MAX || this.acked.size === 0) return false;
    this.log.push({ seq: ++this.seq, target, data, sentAt: 0, tries: 0 });
    return true;
  }
  ack(key: string, n: number): void {
    const cur = this.acked.get(key);
    if (cur === undefined || n <= cur || n > this.seq) return;
    this.acked.set(key, n);
    this.trim();
  }
  private trim(): void {
    let min = this.seq;
    for (const a of this.acked.values()) min = Math.min(min, a);
    let i = 0;
    while (i < this.log.length && this.log[i].seq <= min) i++;
    if (i > 0) this.log.splice(0, i);
  }

  /** Le destinataire a tout reçu ? */
  drained(key: string): boolean {
    return (this.acked.get(key) ?? this.seq) >= this.seq;
  }
  /** File bloquée : un destinataire n'acquitte plus rien. */
  get stuck(): boolean {
    return this.log.length > NET_RELAY_UNACKED_MAX;
  }
  get pending(): number {
    return this.log.length;
  }
  /** Messages non acquittés, dans l'ordre (reprise dans un nouveau flux). */
  unacked(): Segment[] {
    return this.log;
  }

  private dueAt(s: Segment): number {
    return s.tries === 0 ? 0 : s.sentAt + Math.min(NET_RELAY_RTO_MAX_MS, NET_RELAY_RTO_MS * 2 ** (s.tries - 1));
  }
  /** Prochaine échéance (ms) : 0 = segment neuf à envoyer, Infinity = rien. */
  nextDue(): number {
    let t = Infinity;
    for (const s of this.log) t = Math.min(t, this.dueAt(s));
    return t;
  }
  /** Segments à (ré)émettre maintenant, sans dépasser la taille visée d'une trame (au moins un). */
  take(now: number, room = NET_RELAY_FRAME_TARGET): Segment[] {
    const out: Segment[] = [];
    let size = 0;
    for (const s of this.log) {
      if (this.dueAt(s) > now) continue;
      if (out.length >= 255 || (out.length > 0 && size + s.data.length > room)) break;
      size += s.data.length + 7;
      s.sentAt = now;
      s.tries++;
      out.push(s);
    }
    return out;
  }
  resendAll(): void {
    for (const s of this.log) s.tries = 0;
  }
}

/** Récepteur : remet les segments dans l'ordre, une seule fois chacun. */
export class ReliableReceiver {
  private readonly ahead = new Map<number, { target: number; data: Bytes }>();
  /** Dernier numéro remis (acquittement cumulé). */
  constructor(public last = 0) {}

  push(seq: number, target: number, data: Bytes, deliver: (target: number, data: Bytes) => void): void {
    if (seq <= this.last || seq > this.last + NET_RELAY_UNACKED_MAX || this.ahead.has(seq)) return;
    this.ahead.set(seq, { target, data });
    for (;;) {
      const s = this.ahead.get(this.last + 1);
      if (!s) return;
      this.last++;
      this.ahead.delete(this.last);
      deliver(s.target, s.data);
    }
  }
}

/* ───────────────────────── Entrées regroupées ───────────────────────── */

/**
 * Entrées d'un poste (60 Hz) → une trame toutes les ~90 ms : tick le plus récent, puis des suites
 * [répétitions u8][4 o par kart], du plus récent au plus ancien, sur NET_RELAY_INPUT_SPAN ticks.
 */
export class InputBatcher {
  private readonly dec = createDecodedInputs();
  private readonly ring: { tick: number; bytes: Bytes }[] = [];
  private tick = 0;
  private slots = 0;
  private readonly ids: number[] = [];
  /** De nouveaux ticks attendent d'être envoyés. */
  fresh = false;

  constructor() {
    for (let i = 0; i < NET_RELAY_INPUT_SPAN; i++) this.ring.push({ tick: 0, bytes: new Uint8Array(4 * NET_LOCAL_PLAYERS_MAX) });
  }

  /** Paquet INPUT ordinaire produit par le pilote de course. */
  add(packet: ArrayBuffer): void {
    const d = this.dec;
    if (!decodeInputs(packet, d) || d.count === 0) return;
    if (d.tick < this.tick) for (const r of this.ring) r.tick = 0; // nouvelle course
    this.tick = d.tick;
    this.slots = d.slots;
    const r = this.ring[d.tick % NET_RELAY_INPUT_SPAN];
    r.tick = d.tick;
    const dv = new DataView(r.bytes.buffer);
    for (let s = 0; s < d.slots; s++) {
      this.ids[s] = d.kartIds[s];
      writeInput(dv, 4 * s, d.inputs[s][0]);
    }
    this.fresh = true;
  }

  write(w: Writer): void {
    this.fresh = false;
    const n = 4 * this.slots;
    w.u32(this.tick).u8(this.slots);
    for (let s = 0; s < this.slots; s++) w.u8(this.ids[s]);
    const runs: { c: number; b: Bytes }[] = [];
    for (let i = 0; i < NET_RELAY_INPUT_SPAN && this.tick - i > 0; i++) {
      const r = this.ring[(this.tick - i) % NET_RELAY_INPUT_SPAN];
      if (r.tick !== this.tick - i) break;
      const last = runs[runs.length - 1];
      let same = !!last;
      for (let j = 0; same && j < n; j++) same = last.b[j] === r.bytes[j];
      if (same) last.c++;
      else runs.push({ c: 1, b: r.bytes });
    }
    w.u8(runs.length);
    for (const r of runs) w.u8(r.c).bytes(r.b.subarray(0, n));
  }
}

/** Côté hôte : retraduit une trame d'entrées en paquets INPUT ordinaires (≤ NET_INPUT_REDUNDANCY ticks), sans doublon. */
export class InputUnbatcher {
  private last = 0;

  read(r: Reader, deliver: (packet: ArrayBuffer) => void): void {
    const newest = r.u32();
    const slots = r.u8();
    if (slots < 1 || slots > NET_LOCAL_PLAYERS_MAX) throw new RangeError('slots');
    const ids: number[] = [];
    for (let s = 0; s < slots; s++) ids.push(r.u8());
    const nr = r.u8();
    /** ticks[i] = entrées du tick `newest − i`. */
    const ticks: KartInput[][] = [];
    for (let k = 0; k < nr; k++) {
      const c = r.u8();
      const b = r.bytes(4 * slots);
      const dv = new DataView(b.buffer);
      const row: KartInput[] = [];
      for (let s = 0; s < slots; s++) {
        const inp = neutralInput();
        readInput(dv, 4 * s, inp);
        row.push(inp);
      }
      if (ticks.length + c > NET_RELAY_INPUT_SPAN) throw new RangeError('entrées');
      for (let i = 0; i < c; i++) ticks.push(row);
    }
    if (newest < this.last) this.last = 0; // nouvelle course (les trames périmées sont écartées avant)
    let t = Math.max(this.last + 1, newest - ticks.length + 1);
    while (t <= newest) {
      const top = Math.min(newest, t + NET_INPUT_REDUNDANCY - 1);
      const oldest = t;
      const buf = new ArrayBuffer(inputPacketBytes(slots));
      const len = encodeInputs(buf, top, ids, slots, (s, i) => (top - i >= oldest ? (ticks[newest - top + i]?.[s] ?? null) : null));
      deliver(buf.slice(0, len));
      t = top + 1;
    }
    this.last = newest;
  }
}
