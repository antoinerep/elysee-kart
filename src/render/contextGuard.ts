/**
 * Contexte WebGL perdu : le système reprend la carte graphique (mémoire, veille, trop d'onglets). three redemande le
 * contexte et recharge ses ressources s'il revient ; ici, on fige la course et on explique, au lieu d'un écran noir.
 */
import './contextGuard.css';
import { t } from '../i18n';

export interface ContextGuardHooks {
  /** Fige la course (sans effet dans les menus). */
  onLost(): void;
  /** Remet sur la carte graphique ce que three ne peut pas refaire seul. Faux : il faut recharger la page. */
  onRestored(): boolean;
}

/** Attente avant de proposer de recharger (ms) : le contexte revient souvent tout de suite. */
const RELOAD_AFTER_MS = 2500;

export function guardContext(canvas: HTMLCanvasElement, parent: HTMLElement, hooks: ContextGuardHooks): void {
  let box: HTMLElement | null = null;
  let timer = 0;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // sans cela, le navigateur ne rend jamais le contexte
    hooks.onLost();
    if (box) return;
    box = document.createElement('div');
    box.className = 'gl-lost';
    box.dataset.testid = 'gl-lost';
    box.setAttribute('role', 'alert');
    const text = document.createElement('p');
    text.textContent = t('hud.glLost');
    const reload = document.createElement('button');
    reload.type = 'button';
    reload.textContent = t('hud.glReload');
    reload.hidden = true;
    reload.addEventListener('click', () => location.reload());
    box.append(text, reload);
    parent.appendChild(box);
    timer = window.setTimeout(() => {
      reload.hidden = false;
      reload.focus();
    }, RELOAD_AFTER_MS);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    if (!hooks.onRestored()) return; // le message et son bouton « recharger » restent
    clearTimeout(timer);
    box?.remove();
    box = null;
  });
}
