# Jouer en ligne (sans serveur)

1. Publiez le site statique (`npm run build` → `dist/` sur GitHub/GitLab Pages). Aucun serveur de jeu : les navigateurs se parlent en direct (WebRTC) ; la mise en relation passe par des relais publics Nostr (bibliothèque **Trystero**, sans compte).
2. L'hôte ouvre le jeu → titre → **En ligne** → pseudo → **Créer un salon** : un code de 5 lettres s'affiche, **Copier le lien** donne `…/?room=ABCDE` (le format `#/salon/ABCDE` marche aussi).
3. Les amis ouvrent le lien (ou saisissent le code puis **Rejoindre**), choisissent un pilote libre et cochent **Prêt**. L'hôte règle circuit / tours (1–3) / difficulté / bots puis **Ouvrir la séance** (jusqu'à 8 humains, bots pour compléter).
4. En course : pas de pause (Échap → retour au salon), émotes touches 1–4, ping affiché en haut à droite.

**Limites.** L'hôte simule toute la course : s'il quitte ou ferme l'onglet, la partie est dissoute (« Dissolution ! »), et son onglet doit rester au premier plan. Un client déconnecté est remplacé par un bot « stagiaire ». Sans TURN, ~10–20 % des connexions échouent (réseaux d'entreprise, 4G/5G à NAT symétrique) : renseignez un serveur TURN dans **En ligne → Réseau (avancé)** (ex. clé personnelle Metered Open Relay ; STUN Google/Cloudflare par défaut). Le départ turbo d'un client est évalué par l'hôte avec la latence (peut être manqué au-delà de ~100 ms de ping).
**Plans B** (même interface `NetTransport`, `src/net/transport.ts`) : stratégie Trystero MQTT (`@trystero-p2p/mqtt`) ou PeerJS (cloud `0.peerjs.com`, id de pair = code du salon). **Tests hors ligne** : `?net=loopback` (BroadcastChannel entre onglets) et `?net=loopback-rtc` (vrai WebRTC signalé localement) ; options `&lag=80&loss=0.05`.
