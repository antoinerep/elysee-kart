/**
 * Atelier — pilotes personnels (personnage fictif + kart + stats + signature réutilisée).
 * API publique : modèle / validation (`model.ts`), filtre du nom (`nameFilter.ts`), encodage binaire compact
 * (`codec.ts` : `encodeCustomDriver` / `decodeCustomDriver`, codes de partage), apparence 3D (`look.ts`),
 * sauvegarde et enregistrement dans le jeu (`store.ts`). Interface : src/ui/Workshop.ts.
 */
export * from './model';
export * from './nameFilter';
export * from './codec';
export * from './options';
export { buildCustomLook } from './look';
export {
  CUSTOM_STORAGE_KEY,
  DRAFT_PREVIEW_ID,
  loadCustomDrivers,
  previewCharacterDef,
  registerCustomDrivers,
  registeredCustomDrivers,
  saveCustomDrivers,
} from './store';
