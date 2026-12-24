import { describe, expect, it } from 'vitest';
import { hasBadWord, hasInsult } from '../../src/text/wordFilter';
import { sanitizeDuoName, sanitizeName } from '../../src/net/NetSession';
import { validateNick, validateText } from '../../src/feedback/model';
import { checkCustomName } from '../../src/custom/nameFilter';

describe('filtre de mots commun', () => {
  it('refuse les gros mots et insultes dans les noms, même déguisés', () => {
    for (const n of ['merde', 'Gros Connard', 'C0nn4rd', 'p u t a i n', 'F.D.P', 'S A L O P E', 'meeerde', 'connnnard', 'Con!', 'Nazi Kart', 'Hitler2', 'fuck it', 'Arschloch', 'Scheiße', 'ENCULÉ', 'sale arabe', 'n1gger'])
      expect(hasBadWord(n), n).toBe(true);
  });
  it('laisse passer les vrais prénoms, lieux et mots voisins', () => {
    for (const n of ['Véronique', 'Monique', 'Dominique', 'Nazim', 'Nazira', 'Yoshitaka', 'Conrad', 'Constance', 'Macron', 'Hercule', 'Zoé 55', 'Léo 455', 'Député·e n°577', 'Marianne (J2)', 'Salopette', 'Culotte', 'Niger', 'Scunthorpe', 'Cassandra', 'Jihad', 'Sam Pab', 'Juju', 'Jojo', 'Tag', 'Bosch', 'Pédale douce'])
      expect(hasBadWord(n), n).toBe(false);
  });
  it('avis : insultes et haine refusées, simple gros mot permis', () => {
    for (const t of ['Le créateur est un connard fini', 'ce jeu est fait par des pd', 'ta gueule avec tes bots']) expect(validateText(t), t).not.toBeNull();
    for (const t of ['C’est trop dur, merde !', 'La pédale de frein est trop forte', 'Ça va te faire gagner du temps', 'Mort aux bots trop rapides', 'Je suis toujours en retard au départ', 'Putain, génial ce circuit !', 'La salopette de Bové est top'])
      expect(validateText(t), t).toBeNull();
    expect(hasInsult('nazi')).toBe(false);
  });
  it('branché sur les pseudos en ligne, les avis et l’Atelier ; les noms de politiques restent permis en ligne', () => {
    expect(sanitizeName('Connard')).toMatch(/^Député·e n°\d+$/);
    expect(sanitizeDuoName('Connard', 'Zoé')).toBe('Zoé (J2)');
    expect(sanitizeName('Macron')).toBe('Macron');
    expect(validateNick('Véronique')).toBeNull();
    expect(validateNick('Connard')).not.toBeNull();
    expect(validateNick('Connard', false)).toBeNull(); // avis publié avant le filtre
    expect(checkCustomName('Connard')).toBe('banned');
    expect(checkCustomName('Véronique')).toBeNull();
  });
});
