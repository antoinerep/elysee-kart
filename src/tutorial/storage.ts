/**
 * Tutoriel — mémorisation de la proposition « Première fois ? » (localStorage `elysee-kart.tutorial.v1`).
 * Valeurs : 'started' (lancé), 'done' (terminé), 'later' (« Plus tard »). Absent = jamais proposé.
 */
export const TUTORIAL_STORAGE_KEY = 'elysee-kart.tutorial.v1';
export type TutorialMark = 'started' | 'done' | 'later';

export function getTutorialMark(storage: Pick<Storage, 'getItem'> | null = safeStorage()): TutorialMark | null {
  try {
    const v = storage?.getItem(TUTORIAL_STORAGE_KEY);
    return v === 'started' || v === 'done' || v === 'later' ? v : null;
  } catch {
    return null;
  }
}

export function setTutorialMark(v: TutorialMark, storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try {
    storage?.setItem(TUTORIAL_STORAGE_KEY, v);
  } catch {
    /* stockage indisponible : la proposition reviendra, sans gravité */
  }
}

/**
 * Proposer le tutoriel au titre ? Seulement à la toute première visite. Sous automatisation (Playwright), pas de
 * proposition (elle décalerait les écrans des autres tests) sauf `?tutoprompt=1`.
 */
export function shouldPromptTutorial(search: string, webdriver: boolean, storage: Pick<Storage, 'getItem'> | null = safeStorage()): boolean {
  const force = new URLSearchParams(search).get('tutoprompt');
  if (force === '0') return false;
  if (webdriver && force !== '1') return false;
  return getTutorialMark(storage) === null;
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}
