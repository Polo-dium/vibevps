# Références voitures : sportive et hypersportive

Images fournies par Polo le 23/12/2026 (générées par IA, prompts sans aucune
marque). Elles servent d'entrée à un générateur image → 3D (Meshy) pour deux
voitures du jeu. Rien n'est encore modélisé ni intégré.

| Vue | Sportive (bleu pétrole, filets cuivre) | Hypersportive (blanc nacré, carbone, filets orange) |
|---|---|---|
| Trois-quarts avant | `sportive-trois-quarts-avant.jpg` | `hypersportive-trois-quarts-avant.jpg` (V2) |
| Face | manque | `hypersportive-face.jpg` |
| Profil gauche | `sportive-profil.jpg` (anciens feux) | `hypersportive-profil.jpg` (V2) |
| Arrière | `sportive-arriere.jpg` (V2) | `hypersportive-arriere.jpg` |

## Règles

- Dessin inventé : aucun logo, nom ou modèle de marque, ni dans les prompts ni
  dans les textures (le jeu vise une sortie commerciale sur Steam).
- Licence Meshy : l'offre gratuite donne du CC BY 4.0 (Meshy à créditer),
  l'offre payante donne la propriété des modèles. Noter ici l'offre utilisée.

## Corrigé (V2, 23/12/2026)

- Sportive : feux arrière en L, à la place des barres verticales.
- Hypersportive : ouïes avant symétriques et fermées, rétroviseurs ajoutés.

## À corriger ou surveiller

- Sportive : le profil montre encore les anciens feux ; ne pas le donner au
  générateur avec la vue arrière V2 tant qu'il n'est pas refait.
- Sportive : vue de face manquante ; pseudo-texte sur les étriers à effacer.
- Hypersportive : jeu de quatre vues complet, prêt pour le premier essai 3D.

## Modèle attendu

- GLB, environ 30 000 triangles, textures 2048 px au plus, 1 à 3 Mo compressé.
- Échelle réelle (1 unité = 1 m), roues séparées de la caisse pour tourner.
- Chargement après l'entrée en jeu, la voiture procédurale restant affichée en
  attendant ; version allégée de loin.
