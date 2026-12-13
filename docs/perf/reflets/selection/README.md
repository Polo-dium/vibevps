# Coût des reflets dans Lyon de nuit

Banc de la revue #31, ville complète à partir de cfbf160, Moyen, SwiftShader, 640 × 360. Chaque paire présente la même image avec toutes les sources à gauche, puis avec la sélection à droite. Le script restaure les intervalles [0,1] et la largeur entière pour la référence. La mesure de remplissage additionne les fragments sans test de profondeur dans une cible flottante de 480 × 270. Les 5 891 sources réelles remplacent la constante 5 855 du script initial.

| Vue | Fragments/pixel avant → après | Foyers retenus | Pic de couches avant → après |
|---|---:|---:|---:|
| [Bonaparte](bonaparte.jpg) | 4,035 → 0,930 | 149 | 39 → 19 |
| [Pasteur](pasteur.jpg) | 1,190 → 0,018 | 67 | 42 → 18 |
| [Guillotière](guillotiere.jpg) | 6,354 → 0,841 | 400 | 135 → 30 |
| [Palais de Justice](justice.jpg) | 4,764 → 0,810 | 190 | 44 → 22 |

![Bonaparte](bonaparte.jpg)
![Guillotière](guillotiere.jpg)
![Palais de Justice](justice.jpg)

[Premier essai](essai-initial.json) — le tri seul et une coupure commune réduisaient trop la longueur des traînées. La version retenue décale le début selon la source et affine les rubans en fonction de leur surface projetée avec compensation de luminosité. Les traînées restent plus fines, surtout au premier plan. Le carré clair dans le ciel à Bonaparte apparaît dans les deux rendus et reste à examiner séparément.

[Relevés complets](stats.json) — Bonaparte, six passages de 10 s minimum dans l’ordre éteint, allumé, allumé, éteint, éteint, allumé. Le banc force la fin du rendu par lecture d’un pixel. Médiane des trois moyennes par état, **1 027,14 → 1 053,70 ms par image (+2,59 %)**. Le seuil de 5 % est respecté sur cette série. Rendu seul à pose fixe, pas le coût CPU du tri en mouvement. Aucune extrapolation à un GPU mobile. Les vues retenues ne garantissent pas la même couverture à toute position.

```sh
CHROME_BIN=/chemin/chromium node tools/banc-photos.mjs --reflets --pas-fixe --size=640x360 --frames=8 --palier=moyen --heures=nuit --lieux=pasteur,guillotiere,justice,bonaparte
```
