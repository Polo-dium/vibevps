# VibeLyon · Silhouettes du jeu

![Mur de l’arène après la retouche](apres/presentoir.jpg)

## Comparatif des neuf modèles

Même éclairage, même caméra orthographique, cadrage adapté à la boîte de chaque modèle. Chaque profil est rendu par le jeu, sans modèle externe. La [planche fournie par Claude](https://github.com/Polo-dium/vibevps/tree/607559cf9a2a5884a1b50a28a3138943962eb6c2/docs/refs/armes) et les exemples CC0 de Quaternius ont servi de références visuelles. Les contours sont dessinés à la main. Le FAMAS et le MP5 restent des interprétations stylisées.

| Modèle | Avant | Après |
|---|---|---|
| AK | ![AK avant](avant/ak.png) | ![AK après](apres/ak.png) |
| M4 | ![M4 avant](avant/m4.png) | ![M4 après](apres/m4.png) |
| M16 | ![M16 avant](avant/m16.png) | ![M16 après](apres/m16.png) |
| FAMAS | ![FAMAS avant](avant/famas.png) | ![FAMAS après](apres/famas.png) |
| MP5 | ![MP5 avant](avant/mp5.png) | ![MP5 après](apres/mp5.png) |
| Pompe | ![Pompe avant](avant/pompe.png) | ![Pompe après](apres/pompe.png) |
| Kar98k | ![Kar98k avant](avant/kar98k.png) | ![Kar98k après](apres/kar98k.png) |
| Kar98k à lunette | ![Kar98k à lunette avant](avant/kar98ks.png) | ![Kar98k à lunette après](apres/kar98ks.png) |
| Sniper | ![Sniper avant](avant/sniper.png) | ![Sniper après](apres/sniper.png) |

## Coût du profil isolé

[Mesures avant](avant/stats.json) · [Mesures après](apres/stats.json)

| Modèle | Triangles avant | Triangles après | Écart | Appels avant et après | Écart écran maximal après |
|---|---:|---:|---:|---:|---:|
| AK | 7624 | 7764 | +140 | 6 | 0,124 px |
| M4 | 9762 | 9878 | +116 | 8 | 0,245 px |
| M16 | 5656 | 5984 | +328 | 6 | 0,643 px |
| FAMAS | 4752 | 4756 | +4 | 7 | 0,347 px |
| MP5 | 5068 | 5180 | +112 | 6 | 0,438 px |
| Pompe | 1824 | 2256 | +432 | 5 | — |
| Kar98k | 2732 | 2992 | +260 | 5 | 0,244 px |
| Kar98k à lunette | 3668 | 3928 | +260 | 7 | — |
| Sniper | 2316 | 2732 | +416 | 5 | — |

Chaque modèle garde son nombre d’appels de rendu. L’écart écran indique la distance maximale des deux repères de caméra au centre dans la pose animée à 960 × 540. Les trois variantes sans paire de repères utilisent les autres modes de présentation du jeu. Le test vérifie les métadonnées projetées, sans analyse automatique des pixels de la silhouette.

## Vues subjectives

Ces captures utilisent la caméra, le modèle et les bras du client dans un décor de studio. Pour le Kar98k à lunette, le client masque le modèle et le banc reproduit la surcouche avec les styles du jeu. Les effets transitoires de l’animation sont isolés du décor.

| Pose | Avant | Après |
|---|---|---|
| AK · hanche | ![AK · hanche avant](avant/ak-hanche.png) | ![AK · hanche après](apres/ak-hanche.png) |
| AK · épaule | ![AK · épaule avant](avant/ak-epaule.png) | ![AK · épaule après](apres/ak-epaule.png) |
| M4 · hanche | ![M4 · hanche avant](avant/m4-hanche.png) | ![M4 · hanche après](apres/m4-hanche.png) |
| M4 · épaule | ![M4 · épaule avant](avant/m4-epaule.png) | ![M4 · épaule après](apres/m4-epaule.png) |
| Kar98k à lunette · hanche | ![Kar98k à lunette · hanche avant](avant/kar98ks-hanche.png) | ![Kar98k à lunette · hanche après](apres/kar98ks-hanche.png) |
| Kar98k à lunette · épaule | ![Kar98k à lunette · épaule avant](avant/kar98ks-epaule.png) | ![Kar98k à lunette · épaule après](apres/kar98ks-epaule.png) |

## Présentoir de l’arène

| Avant | Après |
|---|---|
| ![Présentation initiale](avant/presentoir.jpg) | ![Nouvelle présentation](apres/presentoir.jpg) |

## Reproduire

Dans deux copies du dépôt, utiliser le client de `67e50ee` puis le client de cette PR avec le même script de cette PR. Lancer Vite depuis la racine avec `npm run dev -w client`. Installer Playwright et Chromium pour le banc. La variable `CHROME_BIN` accepte un exécutable local. Utiliser un dossier de sortie distinct pour chaque version.

```sh
node tools/banc-silhouettes.mjs banc
node --test tools/test-*.mjs
npm run build
```

Le test Node vérifie la géométrie, les sous-groupes animés et les repères dans la boîte englobante. Le banc WebGL vérifie les matrices d’un avatar et échantillonne les animations des sous-groupes mobiles. Les vérifications de matrices détectent les valeurs invalides, sans garantir l’absence de toute intersection en mouvement. Les essais ont été faits sous Chromium avec SwiftShader, hors partie multijoueur.
