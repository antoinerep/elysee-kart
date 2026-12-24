import { expect, type Page } from '@playwright/test';

/** Réglages du salon en un clic (`net-mode`, `net-variant`, `net-laps`, `net-difficulty`). */
export const choice = (p: Page, id: string, value: string) => p.locator(`[data-testid=${id}] [data-value="${value}"]`);
export const pick = (p: Page, id: string, value: string): Promise<void> => choice(p, id, value).click();
export const expectPicked = (p: Page, id: string, value: string): Promise<void> => expect(choice(p, id, value)).toHaveAttribute('aria-checked', 'true');
