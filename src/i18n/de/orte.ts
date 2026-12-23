/**
 * Lieux des sept circuits que le bandeau d'info ne connaît pas encore (`NEWS_TRACKS` n'a pas d'entrée pour eux : il y
 * annonce le « rond-point de la République »). Propositions [français, allemand] dans l'ordre du tour, à brancher avec
 * les positions `t` ; les autres circuits sont dans `newsPlaces` (`../content/de.ts`).
 */
export interface OrteVorschlag {
  city: readonly [string, string];
  zones: readonly (readonly [string, string])[];
}

export const orte: Readonly<Record<string, OrteVorschlag>> = {
  berlin: {
    city: ['à Berlin', 'in Berlin'],
    zones: [
      ['devant la Porte de Brandebourg', 'vor dem Brandenburger Tor'],
      ['devant le Reichstag', 'vor dem Reichstag'],
      ['dans le Tiergarten', 'im Tiergarten'],
      ['autour de la Colonne de la Victoire', 'rund um die Siegessäule'],
      ['sur la Potsdamer Platz', 'am Potsdamer Platz'],
      ['à Checkpoint Charlie', 'am Checkpoint Charlie'],
      ['le long de l’East Side Gallery', 'an der East Side Gallery'],
      ['sur l’Oberbaumbrücke', 'auf der Oberbaumbrücke'],
      ['au pied de la tour de télévision', 'am Fuß des Fernsehturms'],
      ['sur l’île aux Musées', 'auf der Museumsinsel'],
      ['sur Unter den Linden', 'Unter den Linden'],
    ],
  },
  marseille: {
    city: ['à Marseille', 'in Marseille'],
    zones: [
      ['sur le quai des Belges', 'am Quai des Belges'],
      ['sur le Vieux-Port', 'am Alten Hafen'],
      ['dans la montée de la Bonne Mère', 'im Anstieg zur Bonne Mère'],
      ['sur la Corniche', 'auf der Corniche'],
      ['au-dessus du vallon des Auffes', 'über dem Vallon des Auffes'],
      ['devant le Mucem', 'vor dem Mucem'],
      ['dans le Panier', 'im Panier-Viertel'],
    ],
  },
  bruxelles: {
    city: ['à Bruxelles', 'in Brüssel'],
    zones: [
      ['sur la Grand-Place', 'auf der Grand-Place'],
      ['près des Galeries Saint-Hubert', 'an den Galeries Saint-Hubert'],
      ['au mont des Arts', 'am Kunstberg'],
      ['au rond-point Schuman', 'am Schuman-Kreisel'],
      ['sous les arcades du Cinquantenaire', 'unter dem Triumphbogen im Jubelpark'],
      ['face à l’Atomium', 'vor dem Atomium'],
      ['devant le Manneken-Pis', 'vor dem Manneken Pis'],
    ],
  },
  londres: {
    city: ['à Londres', 'in London'],
    zones: [
      ['devant Big Ben', 'vor Big Ben'],
      ['sur le pont de Westminster', 'auf der Westminster Bridge'],
      ['sur la South Bank', 'an der South Bank'],
      ['sur Tower Bridge', 'auf der Tower Bridge'],
      ['dans la City', 'in der City'],
      ['à Piccadilly Circus', 'am Piccadilly Circus'],
    ],
  },
  venise: {
    city: ['à Venise', 'in Venedig'],
    zones: [
      ['sur la place Saint-Marc', 'auf dem Markusplatz'],
      ['sur la Riva degli Schiavoni', 'auf der Riva degli Schiavoni'],
      ['dans les ruelles', 'in den Gassen'],
      ['sur le pont du Rialto', 'auf der Rialtobrücke'],
      ['le long du Grand Canal', 'am Canal Grande'],
    ],
  },
  repas: {
    city: ['à la table de l’Élysée', 'an der Élysée-Tafel'],
    zones: [
      ['entre les assiettes', 'zwischen den Tellern'],
      ['sur la serviette pliée', 'auf der gefalteten Serviette'],
      ['sous les lustres', 'unter den Kronleuchtern'],
      ['près du plateau de fromages', 'bei der Käseplatte'],
      ['entre les verres', 'zwischen den Gläsern'],
    ],
  },
  chambre: {
    city: ['dans la chambre d’enfant', 'im Kinderzimmer'],
    zones: [
      ['sur la règle graduée', 'auf dem Lineal'],
      ['sur le bureau', 'auf dem Schreibtisch'],
      ['entre le bureau et le lit', 'zwischen Schreibtisch und Bett'],
      ['sur l’oreiller', 'auf dem Kopfkissen'],
      ['sur la couette', 'auf der Bettdecke'],
      ['sur l’étagère', 'auf dem Regal'],
      ['sous le lit', 'unter dem Bett'],
      ['sur le tapis', 'auf dem Teppich'],
    ],
  },
};
