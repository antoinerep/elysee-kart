# Élysée Kart

Jeu de course arcade 3D satirique, jouable gratuitement dans le navigateur : **https://antoinerep.github.io/elysee-kart/**

Drifts à mini-turbo, figures sur les tremplins, pouvoirs « politiques » (49.3 Turbo, Motion de Censure, En même temps…), 20 circuits (de vraies villes, un banquet, une chambre d'enfant…), multijoueur à 2 sur le même écran et en ligne sans serveur.

## Qui sommes-nous ?

Élysée Kart est un projet personnel, fait pour rire, par **[antoinerep](https://github.com/antoinerep)**.

Co-créateurs, direction artistique, game design et bêta-testeurs : **Sam**, **Pab**, **Jojo** et leur correspondant **Juju**. Merci à eux !

## Que du second degré

Élysée Kart est une **œuvre satirique et parodique**. Les personnalités publiques qui y apparaissent sont des **caricatures** de leur rôle public, dans l'esprit des marionnettes et des dessins de presse. Rien n'y est sérieux :
- les répliques inventées sont des blagues de jeu, pas des citations ;
- seules quelques phrases publiques, connues et vérifiées, sont reprises telles quelles ;
- le jeu ne soutient ni ne combat aucun parti ou candidat : tout le monde en prend pour son grade, avec bienveillance.

Le jeu est gratuit, sans publicité et sans revenu. Si une personne représentée, ou son équipe, souhaite qu'un élément la concernant soit modifié ou retiré, il suffit de le demander (voir *Contact*) : ce sera fait rapidement.

## Architecture

**Un site statique, sans serveur de jeu.** Tout tourne dans le navigateur des joueurs ; l'hébergement et le multijoueur reposent sur des services gratuits.

```mermaid
flowchart LR
  subgraph Publication
    D[Dépôt GitHub] --> A[GitHub Actions<br/>compilation et tests] --> P[GitHub Pages]
  end
  P -- télécharge le jeu --> H[Hôte<br/>fait référence]
  P -- télécharge le jeu --> I[Invités]
  H <-- course en direct : WebRTC --> I
  R[Relais publics<br/>Nostr et MQTT]
  H -. mise en relation, secours chiffré .- R
  I -. mise en relation, secours chiffré .- R
```

### Le jeu

| Rôle | Outil |
|---|---|
| Langage | TypeScript |
| 3D | [Three.js](https://threejs.org) |
| Compilation | [Vite](https://vite.dev) |
| Son | Web Audio : bruitages et musique synthétisés |
| Tests | Vitest (unitaires), Playwright (dans un vrai navigateur) |

Décors, karts et personnages sont construits par le code, sans modèle 3D importé. La physique avance à pas fixe, 120 fois par seconde, quelle que soit la vitesse d'affichage.

### L'hébergement

- **GitHub** stocke le code.
- **GitHub Actions** compile le jeu et lance les tests unitaires à chaque publication : si l'un d'eux échoue, rien n'est mis en ligne.
- **GitHub Pages** sert le site.

### Le multijoueur en ligne

Jusqu'à 12 joueurs par salon (8 si l'hôte est sur téléphone).

1. **Mise en relation.** L'hôte crée un salon avec un code. Les navigateurs se trouvent grâce à [Trystero](https://github.com/dmotz/trystero), par des relais publics Nostr et MQTT.
2. **Connexion directe.** Les données de course passent ensuite d'un navigateur à l'autre en WebRTC. Des serveurs STUN de Google et Cloudflare aident seulement chacun à trouver son adresse publique.
3. **Course.** La machine de l'hôte fait référence : les invités lui envoient leurs commandes, elle leur renvoie l'état de la course 20 à 30 fois par seconde. Si l'hôte part, un autre joueur prend la suite.
4. **Secours.** Si un réseau bloque la connexion directe, les données passent chiffrées par des relais publics, avec plus de décalage.

À deux sur le même écran, aucune donnée de course ne passe par internet.

### Les limites assumées

- Les relais publics sont gratuits et sans garantie ; le jeu en utilise plusieurs pour tenir si l'un tombe.
- La partie dépend de la machine et de la connexion de l'hôte.
- Aucun serveur neutre ne vérifie la course : la triche reste possible.
- Une connexion directe suppose que les navigateurs des joueurs échangent leurs adresses IP.

## Contact

GitHub n'a pas de messagerie privée. Pour me joindre :
- **Discussions** du dépôt : https://github.com/antoinerep/elysee-kart/discussions (idées, questions, demandes de retrait) ;
- **Issues** du dépôt : https://github.com/antoinerep/elysee-kart/issues (bugs) ;
- dans le jeu, le bouton **Donner son avis** ;
- et je suis joignable sur les réseaux si besoin, via mon profil GitHub.

## Licences

- **Code source** : [PolyForm Noncommercial 1.0.0](LICENSE.md) — utilisation, modification et fork libres, **sans usage commercial**.
- **Contenus** (personnages, textes, musique, décors) : [CC BY-NC-SA 4.0](LICENSE-CONTENT.md) — crédit obligatoire, pas d'usage commercial, partage dans les mêmes conditions.
- Ces licences ne donnent aucun droit sur le nom ou l'image des personnes réelles caricaturées.
- Plans des circuits Caventou, Stadtpark et Sainte-Foy-lès-Lyon : © [contributeurs OpenStreetMap](https://www.openstreetmap.org/copyright), licence ODbL.
- Les dépendances (three.js, trystero, nostr-tools…) restent sous leur propre licence.

Forks bienvenus, tant que ça reste gratuit, crédité et drôle.

## Mentions légales

- **Éditeur** : antoinerep (particulier, site non professionnel) — contact ci-dessus.
- **Hébergeur** : GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, États-Unis.
- **Mesure d'audience** : Google Tag Manager / Google Analytics, uniquement après acceptation du bandeau cookies (durée du choix : 13 mois). Détails dans le jeu (« Cookies ») et dans [docs/ANALYTICS.md](docs/ANALYTICS.md).
- **Retours des joueurs** : publiés volontairement, signés par pseudo, sur des relais publics Nostr ; ils ne peuvent plus être modifiés ni supprimés. N'y mettez aucune donnée personnelle. Voir [docs/FEEDBACK.md](docs/FEEDBACK.md).

## Lancer le jeu en local

```bash
npm install
npm run dev
```
