# Bilans réseau des parties en ligne

Écrit par `scripts/net-reports.mjs` à partir de `net-reports.jsonl`. Bilans anonymes, envoyés avec l’accord des joueurs, pour les 10 premières parties de chaque version (docs/FEEDBACK.md). Ils viennent de postes inconnus : ce sont des indices, pas des preuves.

Joueurs : humains + bots. Gêne : secondes gênées par le réseau / l’appareil / l’hôte. Latence, gigue : moyenne (pire), en ms. Silence : le plus long, en ms (nombre de blocages). Images : par seconde (la plus longue, en ms).

## 0.13.0+85fa70d

**Synthèse** : 1 partie(s), 1 bilan(s). Causes : rien d’anormal 1. Par relais : 1 sur 1. Médianes, hôtes : – images/s, image la plus longue – ms, silence – ms ; invités : 30 images/s, image la plus longue 50 ms, silence 877 ms, latence 208 ms, gigue 67 ms.

| Partie | Circuit | Joueurs | Rôle | Appareil | Liaison | Cause | Gêne (s) | Latence | Gigue | Silence | Images | Corrections |
|---:|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | chambre 150cc | 2 + 6 | invité | téléphone chrome | relais | rien d’anormal | 1 / 0 / 5 sur 166 | 208 (555) | 67 (733) | 877 (1) | 30 (50) | 0.7/min, 0 sauts |

## 0.11.0+a9daf5d

**Synthèse** : 1 partie(s), 1 bilan(s). Causes : rien d’anormal 1. Par relais : 1 sur 1. Médianes, hôtes : – images/s, image la plus longue – ms, silence – ms ; invités : 59 images/s, image la plus longue 53 ms, silence 401 ms, latence 154 ms, gigue 49 ms.

| Partie | Circuit | Joueurs | Rôle | Appareil | Liaison | Cause | Gêne (s) | Latence | Gigue | Silence | Images | Corrections |
|---:|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | caventou 150cc | 4 + 4 | invité | téléphone safari | relais | rien d’anormal | 0 / 0 / 4 sur 215 | 154 (236) | 49 (151) | 401 (0) | 59 (53) | 8.9/min, 1 sauts |
