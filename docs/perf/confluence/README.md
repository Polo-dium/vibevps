# Lyon à la Confluence · palier Moyen

Les colonnes « scène » incluent le rendu principal, les ombres forcées et le composeur. Les deux dernières isolent la contribution brute des quatre nouveaux groupes sur la même image, avant déduction des anciens bâtiments retirés. Le compteur ne mesure ni les FPS sur téléphone ni les mises à jour séparées de la vue panoramique lointaine.

[Mesures avant](avant/stats.json) · [Mesures après](apres/stats.json)

| Vue | Appels scène avant → après | Triangles scène avant → après | Appels ajoutés par les modèles | Triangles des modèles |
|---|---:|---:|---:|---:|
| Pont Raymond-Barre · jour | 184 → 179 | 864 803 → 899 247 | 6 | 34 224 |
| Pont Pasteur · jour | 190 → 192 | 977 593 → 999 848 | 3 | 11 604 |
| Cube Orange · jour | 228 → 202 | 1 055 400 → 1 065 544 | 9 | 35 286 |
| Cube Vert · jour | 190 → 163 | 903 272 → 927 772 | 7 | 35 124 |
| Darse · jour | 157 → 159 | 1 028 804 → 1 040 415 | 4 | 12 192 |
| Bellecour · jour | 370 → 365 | 1 566 237 → 1 560 701 | 0 | 0 |
| Tête d’Or · jour | 115 → 115 | 884 368 → 877 468 | 0 | 0 |
| Part-Dieu · jour | 160 → 161 | 1 147 687 → 1 149 673 | 0 | 0 |
| Pont Raymond-Barre · nuit | 143 → 135 | 693 395 → 716 987 | 5 | 23 364 |
| Pont Pasteur · nuit | 133 → 151 | 724 372 → 771 991 | 3 | 11 604 |
| Cube Orange · nuit | 193 → 173 | 858 887 → 879 666 | 7 | 29 325 |
| Cube Vert · nuit | 152 → 151 | 724 632 → 773 260 | 5 | 23 364 |
| Darse · nuit | 111 → 113 | 813 997 → 825 728 | 4 | 12 192 |
| Bellecour · nuit | 340 → 349 | 1 156 462 → 1 169 404 | 0 | 0 |
| Tête d’Or · nuit | 90 → 90 | 641 841 → 638 401 | 0 | 0 |
| Part-Dieu · nuit | 109 → 105 | 874 635 → 875 029 | 0 | 0 |

Au palier Moyen, le maximum mesuré pour les nouveaux groupes est de **9 appels et 35 286 triangles**. En additionnant toutes leurs géométries et leurs ombres possibles, le test donne 11 appels et 40 962 triangles.

**Un dépassement sur les dix vues du quartier pour la scène entière.** De nuit, au pont Pasteur, le total passe de 133 à 151 appels (+18 pour une cible de +12). Les modèles comptent pour 3. L’origine des 15 appels nets restants reste à déterminer. Le plus grand écart de triangles est de +48 628 au Cube Vert, sous la limite de +80 000. Sur les six vues témoins, aucun nouvel objet ne dessine de géométrie dans la passe mesurée. Les totaux varient de −5 à +9 appels malgré le pas fixe.

## Reproduction

Comparer le client de `4504297` au client de `da77746` avec **le même script** de `da77746` dans les deux copies. Utiliser le fichier `lyon-osm.json` de la branche `osm-data` au commit `3fa4d43b32cd5b00d361e2c85f554428cf9469f7` dans `client/public`. Après avoir démarré le serveur et Vite dans chaque copie, exécuter avec Playwright et Chromium sous SwiftShader.

```sh
node tools/banc-photos.mjs --heures=jour,nuit --lieux=barre,pasteur,orange,vert,darse,bellecour,tetedor,partdieu --palier=moyen --size=960x540 --frames=13 --pas-fixe --out=banc
node --test tools/test-confluence.mjs tools/test-tile-batches.mjs
```

Le mode `--pas-fixe` est réservé au banc sous Vite. Les deux simulations utilisent une graine commune, une portée de 850 m et 13 étapes de 50 ms par vue. Seule la dernière étape compose l’image avant la mesure. À cadence libre, deux passages peuvent différer de plus de 150 000 triangles, y compris à Part-Dieu, loin des modèles. Les captures ci-dessous permettent de comparer les mêmes poses dans le même ordre.

## Repères et limites

- Le [musée depuis le pont](https://wall.alphacoders.com/big.php?i=1092290) et les [photos du musée](https://museedesconfluences.fr/fr/espace-presse/images-darchitecture) ont guidé la silhouette. Huit sections forment le Nuage. Des facettes opaques bleutées et des montants simulent le Cristal. Le jardin est stylisé.
- Les ouvertures du [Cube Orange](https://jakobmacfarlane.com/en/projects/architecture/orange-cube) et du [Cube Vert](https://www.routard.com/photos/lyon/1517072-le_cube_vert_siege_d_euronews.htm) sont découpées dans les façades. Elles se terminent sur un vitrage simulé. La résille est dessinée sur un canevas. Les intérieurs ne sont pas visitables.
- Le bassin figure déjà dans les polygones d’eau OSM et dans le masque du jeu. Les pontons et les six voiliers sont décoratifs. Aucune photo de référence n’est embarquée.

## Comparaisons

### Pont Raymond-Barre

| Avant | Après |
|---|---|
| ![Pont Raymond-Barre de jour avant](avant/barre-jour.jpg) | ![Pont Raymond-Barre de jour apres](apres/barre-jour.jpg) |
| ![Pont Raymond-Barre de nuit avant](avant/barre-nuit.jpg) | ![Pont Raymond-Barre de nuit apres](apres/barre-nuit.jpg) |

### Pont Pasteur

| Avant | Après |
|---|---|
| ![Pont Pasteur de jour avant](avant/pasteur-jour.jpg) | ![Pont Pasteur de jour apres](apres/pasteur-jour.jpg) |
| ![Pont Pasteur de nuit avant](avant/pasteur-nuit.jpg) | ![Pont Pasteur de nuit apres](apres/pasteur-nuit.jpg) |

### Cube Orange

| Avant | Après |
|---|---|
| ![Cube Orange de jour avant](avant/orange-jour.jpg) | ![Cube Orange de jour apres](apres/orange-jour.jpg) |
| ![Cube Orange de nuit avant](avant/orange-nuit.jpg) | ![Cube Orange de nuit apres](apres/orange-nuit.jpg) |

### Cube Vert

| Avant | Après |
|---|---|
| ![Cube Vert de jour avant](avant/vert-jour.jpg) | ![Cube Vert de jour apres](apres/vert-jour.jpg) |
| ![Cube Vert de nuit avant](avant/vert-nuit.jpg) | ![Cube Vert de nuit apres](apres/vert-nuit.jpg) |

### Darse

| Avant | Après |
|---|---|
| ![Darse de jour avant](avant/darse-jour.jpg) | ![Darse de jour apres](apres/darse-jour.jpg) |
| ![Darse de nuit avant](avant/darse-nuit.jpg) | ![Darse de nuit apres](apres/darse-nuit.jpg) |

### Bellecour

| Avant | Après |
|---|---|
| ![Bellecour de jour avant](avant/bellecour-jour.jpg) | ![Bellecour de jour apres](apres/bellecour-jour.jpg) |
| ![Bellecour de nuit avant](avant/bellecour-nuit.jpg) | ![Bellecour de nuit apres](apres/bellecour-nuit.jpg) |

### Tête d’Or

| Avant | Après |
|---|---|
| ![Tête d’Or de jour avant](avant/tetedor-jour.jpg) | ![Tête d’Or de jour apres](apres/tetedor-jour.jpg) |
| ![Tête d’Or de nuit avant](avant/tetedor-nuit.jpg) | ![Tête d’Or de nuit apres](apres/tetedor-nuit.jpg) |

### Part-Dieu

| Avant | Après |
|---|---|
| ![Part-Dieu de jour avant](avant/partdieu-jour.jpg) | ![Part-Dieu de jour apres](apres/partdieu-jour.jpg) |
| ![Part-Dieu de nuit avant](avant/partdieu-nuit.jpg) | ![Part-Dieu de nuit apres](apres/partdieu-nuit.jpg) |
