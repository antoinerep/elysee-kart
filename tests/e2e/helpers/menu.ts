/** Aller à une fonction du jeu depuis le titre : titre → sous-menu → bouton. */
import { CHARACTERS } from '../../../src/data/characters';
import { driverGroup, type DriverGroup } from '../../../src/data/driverGroups';
import { expect, type Locator, type Page } from '@playwright/test';

const PLAY = '.play-btn';
const PARTY = '.party-btn';
const OPTIONS = '.options-btn';

/** Entrée du titre à ouvrir ('' = la fonction est sur le titre), puis bouton de la fonction. */
export const FEATURES = {
  race: [PLAY, '.solo-btn'],
  gp: [PLAY, '.gp-btn'],
  timeTrial: [PLAY, '.tt-btn'],
  battle: [PLAY, '.battle-btn'],
  teams: [PLAY, '.teams-btn'],
  relais: [PLAY, '.relais-btn'],
  conjugaison: [PLAY, '.conj-btn'],
  tutorial: [PLAY, '.tutorial-btn'],
  duo: [PARTY, '.duo-btn'],
  teamsDuo: [PARTY, '.teams-duo-btn'],
  relaisDuo: [PARTY, '.relais-duo-btn'],
  online: [PARTY, '.online-btn'],
  workshop: ['', '.workshop-btn'],
  keys: [OPTIONS, '.keys-btn'],
  audio: [OPTIONS, '.audio-btn'],
  graphics: [OPTIONS, '.gfx-btn'],
  a11y: [OPTIONS, '.a11y-btn'],
  powers: [OPTIONS, '.powers-btn'],
  records: [OPTIONS, '.records-btn'],
  stats: [OPTIONS, '.stats-btn'],
  backup: [OPTIONS, '.backup-btn'],
  cookies: [OPTIONS, '.cookies-btn'],
  about: ['', '.about-btn'],
  feedback: ['', '.feedback-btn'],
} as const satisfies Record<string, readonly [string, string]>;
export type Feature = keyof typeof FEATURES;

/** Ouvre la fonction à la souris ou au doigt, depuis le titre ou le sous-menu déjà affiché. */
export async function openFeature(page: Page, f: Feature, how: 'click' | 'tap' = 'click'): Promise<void> {
  const [entry, button] = FEATURES[f];
  const b = page.locator(button);
  if (entry && !(await b.isVisible())) await page.locator(`.overlay.title ${entry}`)[how]();
  if (f === 'online' && (await page.evaluate(() => document.documentElement.classList.contains('mk-mobile')))) return; // au doigt, « À plusieurs » ouvre le jeu en ligne
  await b[how]();
}

/** Bouton sélectionné de l'écran de menu affiché. */
export const selectedEntry = (page: Page): Locator => page.locator('.overlay:is(.title, .hub):not(.hidden) .selected');

/** Flèche répétée jusqu'à la sélection de `button`, puis Entrée. */
async function reach(page: Page, button: string, key: string): Promise<void> {
  const target = page.locator(button);
  await expect(target).toBeVisible();
  for (let i = 0; i < 12; i++) {
    if (/(^| )selected( |$)/.test((await target.getAttribute('class')) ?? '')) break;
    const before = await selectedEntry(page).getAttribute('class');
    await page.keyboard.press(key);
    await expect.poll(() => selectedEntry(page).getAttribute('class')).not.toBe(before); // file de menu : traitée à l'image suivante
  }
  await expect(target).toHaveClass(/(^| )selected( |$)/);
  await page.keyboard.press('Enter');
}

/** Ouvre la fonction au clavier seul. */
export async function openFeatureByKeys(page: Page, f: Feature, key = 'ArrowRight'): Promise<void> {
  const [entry, button] = FEATURES[f];
  if (entry) await reach(page, `.overlay.title ${entry}`, key);
  await reach(page, button, key);
}

/** Groupe (onglet) d'un pilote du jeu à l'écran de choix. */
export const groupOf = (id: string): DriverGroup => driverGroup(CHARACTERS.find((c) => c.id === id)!);

/** À deux sur un écran : la liste du joueur 1 (à gauche) ou 2 (à droite). */
export const duoGrid = (player: 1 | 2): string => `.char-box .driver-picker:nth-child(${player})`;

/** Carte d'un pilote, après avoir ouvert l'onglet de son groupe s'il est caché. `root` : la grille voulue. */
export async function driverCard(page: Page, id: string, how: 'click' | 'tap' = 'click', root = '.char-box'): Promise<Locator> {
  const card = page.locator(`${root} [data-char="${id}"]`);
  await expect(card).toBeAttached();
  if (!(await card.isVisible())) await page.locator(`${root} [data-tab=${groupOf(id)}]`)[how]();
  await expect(card).toBeVisible();
  return card;
}
