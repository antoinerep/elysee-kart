/**
 * Conducteurs des bots et objets : téléchargés juste après l'écran titre (`main.ts`), indispensables à toute course.
 * D'ici là, la démo derrière le menu roule avec les suppléants de `fallbacks.ts`.
 */
export { createBotBrain } from '../ai/BotDriver';
export { createItemSystem } from '../items/ItemSystem';
