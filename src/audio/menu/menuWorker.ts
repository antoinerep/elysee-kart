/** Calcule les notes du menu hors du fil d'affichage : une demande (liste de notes), une réponse par note, puis `null`. */
import { renderNote, type NoteSpec } from './menuInstruments';

const port = globalThis as unknown as { onmessage: ((e: MessageEvent<NoteSpec[]>) => void) | null; postMessage(m: Float32Array | null, transfer?: Transferable[]): void };

port.onmessage = (e) => {
  for (const s of e.data) {
    const d = renderNote(s.inst, s.midi, s.sec, s.rate);
    port.postMessage(d, [d.buffer]);
  }
  port.postMessage(null);
};
