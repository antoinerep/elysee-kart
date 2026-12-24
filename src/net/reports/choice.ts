/**
 * Accord du joueur pour envoyer le bilan technique de ses courses en ligne (docs/FEEDBACK.md § Bilans réseau). Propre à
 * cet envoi : l'accord aux statistiques ne vaut pas ici. Pas de réponse = non.
 */
export const REPORTS_KEY = 'elysee-kart.net.reports';

/** `asked` : question vue, sans réponse. Elle n'est plus reposée. */
export type ReportChoice = '' | 'asked' | 'yes' | 'no';

export function reportChoice(): ReportChoice {
  try {
    const v = localStorage.getItem(REPORTS_KEY);
    return v === 'yes' || v === 'no' || v === 'asked' ? v : '';
  } catch {
    return 'no'; // stockage refusé : la question reviendrait à chaque visite
  }
}

const listeners = new Set<() => void>();

export function setReportChoice(v: 'asked' | 'yes' | 'no'): void {
  try {
    localStorage.setItem(REPORTS_KEY, v);
  } catch {
    /* rien n'est retenu, donc rien ne part */
  }
  for (const f of listeners) f();
}

/** Prévient quand le choix change (salon ou réglages). */
export function onReportChoice(f: () => void): void {
  listeners.add(f);
}
