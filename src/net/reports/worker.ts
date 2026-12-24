/** Tout l'envoi hors du fil principal : lecture des relais, preuve de travail, signature et publication. */
import { deliver, type DeliverJob } from './deliver';

self.addEventListener('message', (e: MessageEvent<DeliverJob>) => {
  const post = (m: unknown): void => self.postMessage(m);
  deliver(e.data, (signed) => post({ signed })).then(
    (result) => post({ result }),
    () => post({ result: 'offline' }),
  );
});
