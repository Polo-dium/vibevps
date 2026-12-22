# Combien de joueurs le serveur tient-il ? (22/12/2026)

Mesuré avec `tools/charge/lancer.mjs` sur la machine de développement (2 cœurs Xeon 2,1 GHz, un pour le
serveur, un pour les faux joueurs), sur une COPIE isolée du serveur, IA coupée. **Ce n'est pas le VPS** : les
rapports avant / après et l'ordre dans lequel les choses lâchent se transposent, les nombres exacts non.
À refaire sur le VPS, serveur de jeu calme : `node tools/charge/lancer.mjs`.

## Réponse courte

| | Avant | Après corrections |
|---|---|---|
| Joueurs répartis dans la ville, sans ralentir | 200 sûrs, 500 limite (14,3 Hz) | **500** (35 % d'un cœur), 1 000 dégradé (13,9 Hz) |
| Tous au même endroit (concert), sans ralentir | 200, lâche à 300 | **400**, lâche à 500 |
| Vingt personnes chargent la carte ensemble | 7 s d'attente chacune | **0,3 s** |

La latence d'une position (envoyée → reçue par le voisin) reste à 64-66 ms au p95 tant que le serveur suit :
c'est le rythme du tick (15 Hz), pas une surcharge. Aucune erreur, aucune déconnexion à aucun palier.
La mémoire ne bouge presque pas (~100 Mo à 10 joueurs, ~160 Mo à 1 000).

## Mesures

Joueurs répartis (un tiers à Bellecour, un sur dix dans l'arène, 16 au plus) :

| Joueurs | Tick p95 avant → après (ms) | Processeur, % d'un cœur | Sortie totale (Mbit/s) | Par joueur (kbit/s) |
|---|---|---|---|---|
| 50 | 2,9 → 1,4 | 7 → 5 | 2,9 → 1,4 | 57 → 28 |
| 100 | 3,9 → 2,2 | 11 → 8 | 9,7 → 5,1 | 97 → 51 |
| 200 | 8,2 → 4,3 | 19 → 13 | 36,7 → 19,5 | 183 → 97 |
| 500 | 32,4 → 12,7 | 58 → 35 | 220 → 121 | 440 → 242 |
| 1 000 | 131 → 30,7 | 99 → 83 | (saturé) → 452 | (saturé) → 452 |

Tous dans un rayon de 70 m :

| Joueurs | Tick p95 avant → après (ms) | Processeur, % d'un cœur | Sortie totale (Mbit/s) | Par joueur (kbit/s) |
|---|---|---|---|---|
| 50 | 3,4 → 1,3 | 9 → 6 | 16 → 6 | 319 → 124 |
| 100 | 9,3 → 2,7 | 19 → 10 | 62 → 24 | 621 → 244 |
| 200 | 29,0 → 6,5 | 50 → 23 | 248 → 102 | 1 241 → 508 |
| 300 | 67,1 → 10,5 | 92 → 35 | (saturé) → 237 | (saturé) → 790 |

## Ce qui lâchait en premier, et ce qui a été corrigé

1. **Les positions étaient réécrites en texte pour chaque destinataire.** Écrites une fois par tick (`server/src/etats.js`).
2. **Les joueurs immobiles étaient renvoyés 15 fois par seconde.** Une ligne inchangée ne part plus (rappel
   toutes les 2 s ; état complet au nouveau venu ; l'arène répète toujours, pour la killcam).
3. **Champs vides envoyés.** Zéros de fin omis, le client les lisait déjà ainsi.
4. **La carte (5 Mo) était recompressée à chaque visite.** Compressée une fois, gardée en mémoire
   (`server/src/fichiersGz.js`), ainsi que les toits, Chamonix, les arbres et le code du jeu.
5. **Un téléphone coupé net laissait un joueur fantôme** jusqu'à l'abandon de TCP. Ping toutes les 25 s, coupé
   s'il reste muet (relevé : 41 s) ; le vrai client se reconnecte seul.
6. **Garde-fous** : message entrant limité à 256 Ko (100 Mo avant) ; une connexion qui ne suit plus saute des
   positions au lieu de gonfler la mémoire.

## Ce qui lâchera ensuite

- **Le débit de sortie**, sans doute avant le processeur : 200 personnes au même concert = ~100 Mbit/s. Le
  débit réel du VPS n'est pas connu ici. Prochain levier si besoin : positions à 5 Hz au-delà de ~80 m.
- **Le processeur, sur un seul cœur** (Node). Inutile de changer de VPS ou de découper la ville avant d'approcher
  la moitié d'un cœur en conditions réelles.

## Pas mesuré

Images par seconde d'une tablette entourée de 50 avatars (le vrai plafond d'une foule est peut-être là),
réseau mobile réel, endurance sur plusieurs heures, pose de tags en masse, dialogues IA et voix (whisper et
Piper partagent le processeur du VPS avec le jeu).
