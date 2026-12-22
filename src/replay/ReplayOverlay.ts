/**
 * Replay / photo — couche DOM : invite discrète « R : revoir » (cliquable / tactile), bandes noires cinéma,
 * « REPLAY » clignotant, zone de tap pour quitter, et masquage des autres éléments du HUD pendant le replay/photo
 * (classes posées sur la racine du HUD : `rp-hide-all` = tout sauf `.rp-ui`, `rp-hide-overlays` = menus/pause).
 */

const STYLE_ID = 'rp-style';
const CSS = `
.rp-hide-all > :not(.rp-ui) { visibility: hidden !important; }
.rp-hide-overlays > .overlay { visibility: hidden !important; }
.rp-ui { position: absolute; inset: 0; pointer-events: none; z-index: 40; font-family: system-ui, sans-serif; }
.rp-prompt { position: absolute; right: 22px; bottom: 120px; padding: 8px 16px; border-radius: 999px; pointer-events: auto;
  background: rgba(10,14,30,.72); color: #fff; font: 700 17px/1.2 system-ui, sans-serif; border: 2px solid rgba(255,255,255,.35);
  cursor: pointer; opacity: 0; transform: translateY(8px); transition: opacity .25s, transform .25s; user-select: none; }
.rp-prompt.show { opacity: 1; transform: none; }
.rp-prompt:not(.show) { pointer-events: none; } /* invisible : ne capte pas les clics des menus */
.rp-prompt kbd { background: #ffd23f; color: #222; border-radius: 6px; padding: 1px 7px; margin-right: 6px; font: 800 15px/1.3 system-ui; }
.rp-cine { position: absolute; inset: 0; pointer-events: auto; display: none; cursor: pointer; }
.rp-cine.on { display: block; }
.rp-bar { position: absolute; left: 0; right: 0; height: 0; background: #000; transition: height .45s ease-out; }
.rp-bar.top { top: 0; } .rp-bar.bottom { bottom: 0; }
.rp-cine.on .rp-bar { height: 11vh; }
.rp-label { position: absolute; top: calc(11vh + 14px); left: 26px; color: #ff3b3b; font: 900 30px/1 system-ui, sans-serif; letter-spacing: 3px;
  text-shadow: 0 2px 6px rgba(0,0,0,.7); animation: rp-blink 1s steps(2, start) infinite; }
.rp-label::before { content: ''; display: inline-block; width: 16px; height: 16px; border-radius: 50%; background: #ff3b3b; margin-right: 10px; vertical-align: 2px; }
.rp-slow { position: absolute; top: calc(11vh + 18px); right: 26px; color: #fff; font: 800 18px/1 system-ui; opacity: 0; transition: opacity .2s; text-shadow: 0 2px 4px #000; }
.rp-slow.on { opacity: .9; }
.rp-hint { position: absolute; bottom: calc(11vh + 12px); left: 50%; transform: translateX(-50%); color: rgba(255,255,255,.8); font: 600 14px/1 system-ui; text-shadow: 0 1px 3px #000; }
.rp-sub { position: absolute; bottom: 3.5vh; left: 0; right: 0; text-align: center; color: #ddd; font: 600 16px/1 system-ui; letter-spacing: 1px; }
@keyframes rp-blink { to { visibility: hidden; } }
`;

function ensureStyle(): void {
  if (document.getElementById(STYLE_ID)) return;
  const s = document.createElement('style');
  s.id = STYLE_ID;
  s.textContent = CSS;
  document.head.appendChild(s);
}

function div(cls: string, parent: HTMLElement, html = ''): HTMLElement {
  const e = document.createElement('div');
  e.className = cls;
  if (html) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

export class ReplayOverlay {
  readonly root: HTMLElement;
  private readonly hudRoot: HTMLElement;
  private readonly prompt: HTMLElement;
  private readonly cine: HTMLElement;
  private readonly slow: HTMLElement;
  private readonly sub: HTMLElement;
  private promptTime = 0;
  private slowShown = false;
  /** Clic / tap sur l'invite. */
  onPrompt: (() => void) | null = null;
  /** Clic / tap pendant le replay (quitter). */
  onTapExit: (() => void) | null = null;

  constructor(hudRoot: HTMLElement) {
    ensureStyle();
    this.hudRoot = hudRoot;
    this.root = div('rp-ui', hudRoot);
    this.prompt = div('rp-prompt', this.root, '<kbd class="kb-only">R</kbd>revoir');
    this.prompt.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.promptActive) this.onPrompt?.();
    });
    this.cine = div('rp-cine', this.root);
    div('rp-bar top', this.cine);
    div('rp-bar bottom', this.cine);
    div('rp-label', this.cine, 'REPLAY');
    this.slow = div('rp-slow', this.cine, 'RALENTI ×0.4');
    div('rp-hint', this.cine, '<span class="kb-only"><b>Échap</b> / tap : quitter · <b>F</b> : photo</span><span class="touch-only">Touche l’écran pour quitter</span>');
    this.sub = div('rp-sub', this.cine);
    this.cine.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.onTapExit?.();
    });
  }

  get promptActive(): boolean {
    return this.promptTime > 0;
  }

  /** Invite « R : revoir » pendant `dur` secondes. */
  showPrompt(text: string, dur: number): void {
    this.prompt.innerHTML = `<kbd class="kb-only">R</kbd>${text}`;
    this.promptTime = dur;
    this.prompt.classList.add('show');
  }

  hidePrompt(): void {
    this.promptTime = 0;
    this.prompt.classList.remove('show');
  }

  /** Décompte de l'invite (dt réel). */
  update(dt: number): void {
    if (this.promptTime > 0) {
      this.promptTime -= dt;
      if (this.promptTime <= 0) this.hidePrompt();
    }
  }

  /** Bandes cinéma + « REPLAY » ; masque le reste du HUD. */
  showCinema(v: boolean, subtitle = ''): void {
    this.cine.classList.toggle('on', v);
    this.sub.textContent = subtitle;
    this.hideHud(v ? 'all' : 'none');
    if (v) this.hidePrompt();
  }

  setSlowMo(v: boolean): void {
    if (v === this.slowShown) return;
    this.slowShown = v;
    this.slow.classList.toggle('on', v);
  }

  /** 'all' = tout le HUD sauf la couche replay ; 'overlays' = menus / pause seulement ; 'none' = rien. */
  hideHud(mode: 'all' | 'overlays' | 'none'): void {
    this.hudRoot.classList.toggle('rp-hide-all', mode === 'all');
    this.hudRoot.classList.toggle('rp-hide-overlays', mode === 'overlays');
  }

  get cinemaVisible(): boolean {
    return this.cine.classList.contains('on');
  }
}
