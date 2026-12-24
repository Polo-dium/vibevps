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

## Hypersportive : modèle prêt (23/12/2026), PAS ENCORE BRANCHÉ DANS LE JEU

- `client/public/voitures/hypersportive.glb` (2,6 Mo) : nœuds `caisse`
  (42 000 triangles), `roueAv`, `roueAr` (7 000 chacun). Mètres, avant en -z,
  sol à y = 0, 4,60 × 2,02 × 1,16 m. Roues centrées sur leur moyeu, jante vers
  +x : demi-tour en y pour l'autre côté.
- Essieux : avant z = -1,228, y = 0,386 ; arrière z = 1,439, y = 0,378.
- `client/public/voitures/hypersportive-loin.glb` (0,7 Mo) : ~12 900 triangles,
  d'un seul bloc. Encore lourd pour le trafic.
- Compression meshopt : `MeshoptDecoder` à donner au `GLTFLoader`.
- À faire au branchement : passages de roue noirs, habitacle, phares et feux
  allumés la nuit, carrosserie teintable, chargement après l'entrée en jeu.
- Source : Meshy, fichiers de Polo du 23/12/2026 (2,9 M triangles, 108 Mo, non
  versionnés). Recette : `tools/voitures/`. Meshy Pro, confirmé par Polo le 23/12/2026.

## Sportive (« Midnight Velocity ») : la GT du jeu (24/12/2026)

- Deux fichiers Meshy de Polo (45 et 43 Mo, 1 266 750 triangles) : la MÊME forme, deux
  textures. Retenu : « (2) » (feux en L dessinés, étriers cuivrés, vitres nettes).
- Recette : `python3 tools/voitures/gt.py <modele> <dossier>` puis `assembler.mjs … --gt` →
  `public/voitures/gt.glb` (1,6 Mo : caisse 40 000 triangles, roue 9 000, vitres,
  garniture) et `gt-loin.glb` (0,4 Mo, 7 000 triangles).
- Les modèles d'origine ne sont pas versionnés (Drive de Polo).
