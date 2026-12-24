/**
 * Mode Relais : les visuels du pilote qui attend (modèle, étiquette, bulle), construits au chargement et masqués.
 * Au passage de témoin on échange des références et la visibilité : aucun objet 3D n'est créé.
 */
import type { RacerState } from '../core/types';
import type { KartModel } from './KartModel';
import type { NameTag } from './NameTag';
import type { SpeechBubble } from './SpeechBubble';

export interface KartLook {
  model: KartModel;
  tag: NameTag | null;
  bubble: SpeechBubble;
}

export class RelaisCast {
  /** Visuels en réserve, par kart, et pilote (0 ou 1) actuellement montré. */
  private readonly spare: KartLook[] = [];
  private readonly shown: number[] = [];

  add(look: KartLook): void {
    look.model.root.visible = false;
    this.spare.push(look);
    this.shown.push(0);
  }

  /** Modèles en réserve (lot de rendu, préchauffage). */
  get models(): KartModel[] {
    return this.spare.map((l) => l.model);
  }

  /** Étiquettes en réserve (texture commune). */
  get tags(): (NameTag | null)[] {
    return this.spare.map((l) => l.tag);
  }

  /** Le kart `i` montre-t-il encore l'ancien pilote ? Si oui, l'échange est fait dans `models`, `tags`, `bubbles`. */
  sync(i: number, r: RacerState, models: KartModel[], tags: (NameTag | null)[], bubbles: SpeechBubble[]): boolean {
    const active = r.relais?.active ?? 0;
    const s = this.spare[i];
    if (!s || active === this.shown[i]) return false;
    this.shown[i] = active;
    const old = models[i];
    s.model.takeOver(old);
    if (tags[i] && s.tag) s.tag.sprite.visible = tags[i]!.sprite.visible;
    bubbles[i].say(NOTHING);
    models[i] = s.model;
    s.model = old;
    const tag = tags[i];
    tags[i] = s.tag;
    s.tag = tag;
    const bubble = bubbles[i];
    bubbles[i] = s.bubble;
    s.bubble = bubble;
    return true;
  }

  dispose(): void {
    for (const l of this.spare) {
      l.model.dispose();
      l.bubble.dispose();
    }
    this.spare.length = 0;
  }
}

const NOTHING: readonly string[] = [];
