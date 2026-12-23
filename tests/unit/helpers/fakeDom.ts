/**
 * DOM minimal pour tester le HUD sous Node : compte les écritures (textContent, innerHTML, style, classes
 * effectivement modifiées, attributs). Pas de layout. Installé via `installFakeDom()` (globalThis.document/window).
 */
export interface DomCounter {
  writes: number;
  log: string[];
}

export const counter: DomCounter = { writes: 0, log: [] };

function bump(what: string): void {
  counter.writes++;
  if (counter.log.length < 200) counter.log.push(what);
}

class FakeClassList {
  private readonly set = new Set<string>();
  constructor(private readonly owner: FakeElement) {}
  add(...c: string[]): void {
    for (const x of c) if (!this.set.has(x)) {
      this.set.add(x);
      bump(`class+ ${x} on ${this.owner.className0}`);
    }
  }
  remove(...c: string[]): void {
    for (const x of c) if (this.set.delete(x)) bump(`class- ${x} on ${this.owner.className0}`);
  }
  toggle(c: string, force?: boolean): boolean {
    const on = force ?? !this.set.has(c);
    if (on) this.add(c);
    else this.remove(c);
    return on;
  }
  contains(c: string): boolean {
    return this.set.has(c);
  }
  reset(s: string): void {
    this.set.clear();
    for (const x of s.split(/\s+/)) if (x) this.set.add(x);
  }
  toString(): string {
    return [...this.set].join(' ');
  }
}

function fakeStyle(owner: FakeElement): CSSStyleDeclaration {
  const store: Record<string, string> = {};
  const target = {
    setProperty(k: string, v: string) {
      if (store[k] !== v) {
        store[k] = v;
        bump(`style ${k} on ${owner.className0}`);
      }
    },
    getPropertyValue: (k: string) => store[k] ?? '',
    removeProperty: (k: string) => {
      delete store[k];
      return '';
    },
  };
  return new Proxy(target, {
    get: (t, k: string) => (k in t ? (t as Record<string, unknown>)[k] : (store[k] ?? '')),
    set: (_t, k: string, v: string) => {
      // une écriture de style déclenche un recalcul même si la valeur est identique : on compte tout
      store[k] = v;
      bump(`style.${k} on ${owner.className0}`);
      return true;
    },
  }) as unknown as CSSStyleDeclaration;
}

export class FakeElement {
  readonly tagName: string;
  readonly children: FakeElement[] = [];
  parentNode: FakeElement | null = null;
  readonly classList = new FakeClassList(this);
  readonly style = fakeStyle(this);
  readonly dataset: Record<string, string> = {};
  private _text = '';
  private _html = '';
  className0 = '';
  value = '';
  checked = false;
  disabled = false;
  width = 0;
  height = 0;
  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }
  get className(): string {
    return this.classList.toString();
  }
  set className(v: string) {
    this.className0 = v;
    this.classList.reset(v);
  }
  get textContent(): string {
    return this._text;
  }
  set textContent(v: string) {
    this._text = String(v);
    bump(`text "${v}" on ${this.className0}`);
  }
  get innerHTML(): string {
    return this._html;
  }
  set innerHTML(v: string) {
    this._html = v;
    this.children.length = 0;
    bump(`html on ${this.className0}`);
  }
  get firstElementChild(): FakeElement | null {
    return this.children[0] ?? new FakeElement('div');
  }
  get lastElementChild(): FakeElement | null {
    return this.children[this.children.length - 1] ?? new FakeElement('div');
  }
  get isConnected(): boolean {
    return true;
  }
  appendChild<T extends FakeElement>(c: T): T {
    c.parentNode = this;
    this.children.push(c);
    return c;
  }
  append(...c: FakeElement[]): void {
    for (const x of c) this.appendChild(x);
  }
  insertBefore<T extends FakeElement>(c: T): T {
    return this.appendChild(c);
  }
  removeChild<T extends FakeElement>(c: T): T {
    const i = this.children.indexOf(c);
    if (i >= 0) this.children.splice(i, 1);
    return c;
  }
  remove(): void {
    this.parentNode?.removeChild(this);
    this.parentNode = null;
  }
  replaceChildren(): void {
    this.children.length = 0;
  }
  insertAdjacentHTML(): void {
    bump(`html+ on ${this.className0}`);
  }
  setAttribute(): void {
    bump(`attr on ${this.className0}`);
  }
  removeAttribute(): void {}
  getAttribute(): string | null {
    return null;
  }
  addEventListener(): void {}
  removeEventListener(): void {}
  querySelector(): FakeElement {
    return new FakeElement('div');
  }
  querySelectorAll(): FakeElement[] {
    return [];
  }
  animate(): { cancel(): void; finished: Promise<void> } {
    return { cancel() {}, finished: Promise.resolve() };
  }
  getAnimations(): { cancel(): void }[] {
    return [];
  }
  getContext(): null {
    return null;
  }
  getBoundingClientRect(): { width: number; height: number; left: number; top: number } {
    return { width: 0, height: 0, left: 0, top: 0 };
  }
  focus(): void {}
  click(): void {}
}

/** Installe document/window factices (idempotent). */
export function installFakeDom(): void {
  const g = globalThis as Record<string, unknown>;
  if (g.__fakeDom) return;
  g.__fakeDom = true;
  const body = new FakeElement('body');
  g.document = {
    body,
    documentElement: new FakeElement('html'),
    createElement: (t: string) => new FakeElement(t),
    createElementNS: (_ns: string, t: string) => new FakeElement(t),
    getElementById: () => null,
    addEventListener() {},
    removeEventListener() {},
    querySelector: () => null,
  };
  if (!g.window) g.window = g;
  const w = g.window as Record<string, unknown>;
  w.addEventListener ??= () => {};
  w.removeEventListener ??= () => {};
  w.innerWidth ??= 1280;
  w.innerHeight ??= 720;
  w.devicePixelRatio ??= 1;
}
