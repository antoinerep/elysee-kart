/** Réglage du salon en un clic : tous les choix sont visibles côte à côte, celui en cours est allumé. */
export class ChoiceRow extends EventTarget {
  readonly root: HTMLElement;
  private readonly box: HTMLElement;
  private current = '';

  constructor(parent: HTMLElement, label: string, testid: string) {
    super();
    this.root = document.createElement('div');
    this.root.className = 'net-opt';
    const name = document.createElement('span');
    name.textContent = label;
    this.box = document.createElement('div');
    this.box.className = 'net-choices';
    this.box.dataset.testid = testid;
    this.box.setAttribute('role', 'radiogroup');
    this.box.setAttribute('aria-label', label);
    this.root.append(name, this.box);
    parent.append(this.root);
  }

  /** `tag` : précision en petit, seule affichée quand la place manque. */
  setOptions(options: readonly { value: string; text: string; tag?: string }[]): void {
    this.box.replaceChildren(
      ...options.map((o) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'net-choice';
        b.dataset.value = o.value;
        b.setAttribute('role', 'radio');
        const main = document.createElement('span');
        main.textContent = o.text;
        b.append(main);
        if (o.tag) {
          const small = document.createElement('small');
          small.textContent = o.tag;
          b.classList.add('tagged');
          b.setAttribute('aria-label', `${o.text} (${o.tag})`);
          b.append(small);
        }
        b.addEventListener('click', () => {
          if (this.current === o.value) return;
          this.value = o.value;
          this.dispatchEvent(new Event('change'));
        });
        return b;
      }),
    );
    this.value = this.current;
  }

  get value(): string {
    return this.current;
  }

  set value(v: string) {
    this.current = v;
    for (const b of this.box.children as Iterable<HTMLElement> & HTMLCollection) {
      const on = (b as HTMLElement).dataset.value === v;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
    }
  }
}
