/** Saisie en mobile : pavé du code de salon (logique) et bande de rappel du texte. */
import { describe, expect, it } from 'vitest';
import { PAD_ROWS, codeFromPaste, sanitizeCode } from '../../src/net/CodePad';
import { NET_ROOM_ALPHABET } from '../../src/physics/tuning';
import { echoParts, keyboardHeight, opensKeyboard } from '../../src/mobile/textEcho';

describe('pavé de code', () => {
  it('chaque langue a son clavier, avec toutes les lettres des codes une seule fois', () => {
    expect([PAD_ROWS.fr[0], PAD_ROWS.en[0], PAD_ROWS.de[0]].map((r) => r.slice(0, 6))).toEqual(['AZERTY', 'QWERTY', 'QWERTZ']);
    for (const rows of Object.values(PAD_ROWS)) {
      const all = [...rows.join('')].sort().join('');
      expect(all).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
      expect([...all].filter((c) => NET_ROOM_ALPHABET.includes(c)).join('')).toBe(NET_ROOM_ALPHABET);
      for (const r of rows) expect(r.length).toBeLessThanOrEqual(10);
    }
  });

  it('ne garde que les lettres des codes, 5 au plus', () => {
    expect(sanitizeCode('ab-c d')).toBe('ABCD');
    expect(sanitizeCode('AIOB1C')).toBe('ABC');
    expect(sanitizeCode('ABCDEFGH')).toBe('ABCDE');
  });
  it('trouve le code dans un texte collé', () => {
    expect(codeFromPaste('abcde')).toBe('ABCDE');
    expect(codeFromPaste('https://exemple.fr/jeu/?room=KLMNP')).toBe('KLMNP');
    expect(codeFromPaste('Viens jouer : https://exemple.fr/#/salon/QRSTU !')).toBe('QRSTU');
    expect(codeFromPaste('Rejoins-moi, code VWXYZ')).toBe('VWXYZ');
    expect(codeFromPaste('rien à voir ici')).toBeNull();
    expect(codeFromPaste('ÉLYSÉE KART')).toBeNull();
    expect(codeFromPaste('')).toBeNull();
  });
});

describe('bande de rappel du texte', () => {
  it('ne concerne que les champs qui ouvrent le clavier', () => {
    expect(opensKeyboard({ tagName: 'INPUT', type: 'text' })).toBe(true);
    expect(opensKeyboard({ tagName: 'TEXTAREA' })).toBe(true);
    expect(opensKeyboard({ tagName: 'INPUT', type: 'range' })).toBe(false);
    expect(opensKeyboard({ tagName: 'INPUT', type: 'text', readOnly: true })).toBe(false);
    expect(opensKeyboard({ tagName: 'INPUT', type: 'text', inputMode: 'none' })).toBe(false);
    expect(opensKeyboard({ tagName: 'BUTTON' })).toBe(false);
  });
  it('hauteur du clavier : le zoom seul ne compte pas', () => {
    expect(keyboardHeight(390, 390, 1)).toBe(0);
    expect(keyboardHeight(390, 195, 2)).toBe(0);
    expect(keyboardHeight(390, 150, 1)).toBe(240);
  });
  it('texte autour du curseur, mot de passe masqué', () => {
    expect(echoParts('Marianne', 3, false)).toEqual(['Mar', 'ianne']);
    expect(echoParts('Marianne', null, false)).toEqual(['Marianne', '']);
    expect(echoParts('secret', 6, true)).toEqual(['••••••', '']);
  });
});
