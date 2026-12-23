# Références voitures : sportive et hypersportive

Images fournies par Polo le 23/12/2026 (générées par IA, prompts sans aucune
marque). Elles servent d'entrée à un générateur image → 3D (Meshy) pour deux
voitures du jeu. Rien n'est encore modélisé ni intégré.

| Voiture | Trois-quarts avant | Profil gauche | Arrière |
|---|---|---|---|
| Sportive (bleu pétrole, filets cuivre) | `sportive-trois-quarts-avant.jpg` | `sportive-profil.jpg` | `sportive-arriere.jpg` |
| Hypersportive (blanc nacré, carbone, filets orange) | `hypersportive-trois-quarts-avant.jpg` | `hypersportive-profil.jpg` | `hypersportive-arriere.jpg` |

## Règles

- Dessin inventé : aucun logo, nom ou modèle de marque, ni dans les prompts ni
  dans les textures (le jeu vise une sortie commerciale sur Steam).
- Licence Meshy : l'offre gratuite donne du CC BY 4.0 (Meshy à créditer),
  l'offre payante donne la propriété des modèles. Noter ici l'offre utilisée.

## À corriger ou surveiller

- Sportive : les feux arrière à barres verticales peuvent rappeler un modèle
  existant ; à redessiner avant la 3D.
- Sportive : étriers de frein avec un pseudo-texte, à effacer.
- Hypersportive : les ouïes des ailes avant ne sont pas symétriques sur le
  trois-quarts (d'un côté on voit le pneu, de l'autre une fente).
- Hypersportive : rétroviseurs visibles de l'arrière, absents des autres vues.
- Il manque une vraie vue de face pour les deux.

## Modèle attendu

- GLB, environ 30 000 triangles, textures 2048 px au plus, 1 à 3 Mo compressé.
- Échelle réelle (1 unité = 1 m), roues séparées de la caisse pour tourner.
- Chargement après l'entrée en jeu, la voiture procédurale restant affichée en
  attendant ; version allégée de loin.
